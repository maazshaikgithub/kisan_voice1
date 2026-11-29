import { ConnectivityState, GlobalSyncStatus, PendingSyncOperation, SyncStateSummary } from '../../types';
import { offlineDatabase } from '../storage/offlineDatabase';
import { indexedDbService } from '../storage/indexedDbService';
import { connectivityService } from '../connectivity/connectivityService';
import { farmerSessionService } from '../session/farmerSessionService';

/**
 * Robust Synchronization Engine:
 * - Processes `pending_operations` queue cleanly whenever backend becomes reachable
 * - Enforces UUID idempotency keys (no duplicates on double sync)
 * - Exponential backoff on failure (2s -> 4s -> 8s -> 16s -> max 60s)
 * - Conflict detection & review state (never silently overwrites newer server versions)
 * - Never marks "Synchronized" unless server explicitly confirms ACK
 */
export class SyncManager {
  private listeners: ((summary: SyncStateSummary) => void)[] = [];
  private isSyncing: boolean = false;
  private lastError: string | null = null;
  private lastSyncTimestamp: number | null = null;
  private retryTimer: any = null;
  private connectivityUnsubscribe: (() => void) | null = null;
  private dbUnsubscribe: (() => void) | null = null;

  constructor() {
    this.init();
  }

  private async init(): Promise<void> {
    const meta = await indexedDbService.getSyncMetadata('global');
    if (meta?.lastSyncTimestamp) {
      this.lastSyncTimestamp = meta.lastSyncTimestamp;
    }

    // Listen to connectivity restoration
    this.connectivityUnsubscribe = connectivityService.subscribe((state: ConnectivityState) => {
      if (state.isOnline && state.apiServerReachable) {
        this.syncNow().catch(() => {});
      } else {
        this.notify();
      }
    });

    // Listen to local database mutations to update pending count immediately
    this.dbUnsubscribe = indexedDbService.subscribe(() => {
      const conn = connectivityService.getState();
      if (conn.isOnline && conn.apiServerReachable && !this.isSyncing) {
        this.syncNow().catch(() => {});
      } else {
        this.notify();
      }
    });
  }

  public async getSummary(): Promise<SyncStateSummary> {
    const ops = (await offlineDatabase.pending_operations.toArray()) as PendingSyncOperation[];
    const pending = ops.filter((o) => o.status === 'pending' || o.status === 'syncing');
    const failed = ops.filter((o) => o.status === 'failed');
    const conflicts = ops.filter((o) => o.status === 'conflict');
    const conn = connectivityService.getState();

    let globalStatus: GlobalSyncStatus = 'online';
    if (conflicts.length > 0) {
      globalStatus = 'conflict_requires_attention';
    } else if (this.isSyncing) {
      globalStatus = 'synchronizing';
    } else if (!conn.isOnline || !conn.apiServerReachable) {
      globalStatus = pending.length > 0 || failed.length > 0 ? 'saved_on_device' : 'offline';
    } else if (failed.length > 0) {
      globalStatus = 'sync_failed';
    } else if (pending.length > 0) {
      globalStatus = 'pending_sync';
    } else if (this.lastSyncTimestamp) {
      globalStatus = 'synchronized';
    } else {
      globalStatus = 'online';
    }

    return {
      globalStatus,
      pendingCount: pending.length,
      failedCount: failed.length,
      conflictCount: conflicts.length,
      lastSyncTimestamp: this.lastSyncTimestamp,
      isSyncing: this.isSyncing,
      lastError: this.lastError
    };
  }

  public subscribe(listener: (summary: SyncStateSummary) => void): () => void {
    this.listeners.push(listener);
    this.getSummary().then((s) => listener(s));
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private async notify(): Promise<void> {
    const summary = await this.getSummary();
    this.listeners.forEach((cb) => {
      try {
        cb(summary);
      } catch (e) {}
    });
  }

  public async syncNow(force = false): Promise<{ synced: number; conflicts: number; failed: number }> {
    if (this.isSyncing) {
      return { synced: 0, conflicts: 0, failed: 0 };
    }

    const conn = connectivityService.getState();
    if (!conn.isOnline || !conn.apiServerReachable || typeof fetch === 'undefined') {
      await this.notify();
      return { synced: 0, conflicts: 0, failed: 0 };
    }

    const entityOrder: Record<PendingSyncOperation['entityType'], number> = {
      farmer_profile: 1,
      farm: 2,
      field: 3,
      crop_plan: 4,
      purchase: 5,
      activity: 6,
      harvest: 6,
      sale: 6,
      crop_observation: 6,
      inventory: 7
    };

    const allOps = (await offlineDatabase.pending_operations.toArray()) as PendingSyncOperation[];
    const now = Date.now();
    const eligibleOps = allOps
      .filter(
        (op) =>
          op.status !== 'synced' &&
          op.status !== 'conflict' &&
          (force || (op.nextRetryAt || 0) <= now)
      )
      .sort((a, b) => {
        const orderDiff = (entityOrder[a.entityType] || 99) - (entityOrder[b.entityType] || 99);
        if (orderDiff !== 0) return orderDiff;
        return a.createdAt - b.createdAt;
      });

    if (eligibleOps.length === 0) {
      await this.notify();
      return { synced: 0, conflicts: 0, failed: 0 };
    }

    this.isSyncing = true;
    this.lastError = null;
    await this.notify();

    let synced = 0;
    let conflicts = 0;
    let failed = 0;

    try {
      const response = await fetch('/api/sync/operations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...farmerSessionService.getHeaders()
        },
        body: JSON.stringify({ operations: eligibleOps })
      });

      if (!response.ok) {
        throw new Error(`Sync HTTP ${response.status}`);
      }

      const result = await response.json();
      const acks: Array<{
        opId: string;
        status: 'synced' | 'duplicate' | 'conflict' | 'error';
        serverRecord?: any;
        reason?: string;
      }> = result.results || [];

      for (const op of eligibleOps) {
        const ack = acks.find((a) => a.opId === op.id);
        if (!ack || ack.status === 'error') {
          const retryCount = (op.retryCount || 0) + 1;
          const backoffMs = Math.min(60000, 2000 * Math.pow(2, retryCount - 1));
          op.status = 'failed';
          op.retryCount = retryCount;
          op.nextRetryAt = Date.now() + backoffMs;
          op.lastError = ack?.reason || 'Server sync error';
          op.updatedAt = Date.now();
          await offlineDatabase.pending_operations.put(op);
          await indexedDbService.updateEntitySyncStatus(op.entityType, op.entityId, 'failed');
          failed++;
        } else if (ack.status === 'conflict') {
          op.status = 'conflict';
          op.conflictReason = ack.reason || 'Server has a newer conflicting version';
          op.updatedAt = Date.now();
          await offlineDatabase.pending_operations.put(op);
          await indexedDbService.updateEntitySyncStatus(
            op.entityType,
            op.entityId,
            'conflict',
            ack.serverRecord
          );
          conflicts++;
        } else {
          // Confirmed ACK ('synced' or idempotent 'duplicate')
          op.status = 'synced';
          op.updatedAt = Date.now();
          op.lastError = undefined;
          await offlineDatabase.pending_operations.put(op);
          await indexedDbService.updateEntitySyncStatus(op.entityType, op.entityId, 'synced');
          synced++;
        }
      }

      if (synced > 0) {
        this.lastSyncTimestamp = Date.now();
        await indexedDbService.setSyncMetadata('global', {
          lastSyncTimestamp: this.lastSyncTimestamp,
          lastError: null
        });
      }
    } catch (err: any) {
      this.lastError = err?.message || 'Network sync failure';
      for (const op of eligibleOps) {
        const retryCount = (op.retryCount || 0) + 1;
        const backoffMs = Math.min(60000, 2000 * Math.pow(2, retryCount - 1));
        op.status = 'failed';
        op.retryCount = retryCount;
        op.nextRetryAt = Date.now() + backoffMs;
        op.lastError = this.lastError || undefined;
        op.updatedAt = Date.now();
        await offlineDatabase.pending_operations.put(op);
        await indexedDbService.updateEntitySyncStatus(op.entityType, op.entityId, 'failed');
        failed++;
      }

      // Schedule automatic exponential backoff retry
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        this.syncNow().catch(() => {});
      }, 4000);
    } finally {
      this.isSyncing = false;
      await this.notify();
    }

    return { synced, conflicts, failed };
  }

  public async resolveConflictKeepLocal(opId: string): Promise<void> {
    const op = (await offlineDatabase.pending_operations.get(opId)) as PendingSyncOperation | undefined;
    if (!op) return;
    op.status = 'pending';
    op.retryCount = 0;
    op.nextRetryAt = Date.now();
    if (op.payload) {
      op.payload.forceOverwrite = true;
      op.payload.version = (op.payload.version || 1) + 10;
    }
    await offlineDatabase.pending_operations.put(op);
    await this.syncNow(true);
  }

  public destroy(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.connectivityUnsubscribe) this.connectivityUnsubscribe();
    if (this.dbUnsubscribe) this.dbUnsubscribe();
  }
}

export const syncManager = new SyncManager();
