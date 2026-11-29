import Dexie, { Table } from 'dexie';
import {
  AgriculturalRecord,
  ConversationTurn,
  CropObservation,
  CropPlan,
  CropSaleRecord,
  Farm,
  FarmActivity,
  FarmerProfile,
  FarmExpense,
  FarmPurchase,
  Field,
  HarvestRecord,
  InventoryItem,
  InventoryTransaction,
  KnowledgePack,
  PendingSyncOperation
} from '../../types';

export interface SettingEntry {
  key: string;
  value: any;
}

export interface SyncMetadataEntry {
  key: string;
  lastSyncTimestamp?: number | null;
  lastError?: string | null;
  value?: any;
}

export class KisanVoiceDexieDB extends Dexie {
  farmer_profiles!: Table<FarmerProfile, string>;
  farms!: Table<Farm, string>;
  fields!: Table<Field, string>;
  crop_plans!: Table<CropPlan, string>;
  purchases!: Table<FarmPurchase, string>;
  activities!: Table<FarmActivity, string>;
  inventory!: Table<InventoryItem, string>;
  transactions!: Table<InventoryTransaction, string>;
  expenses!: Table<FarmExpense, string>;
  harvests!: Table<HarvestRecord, string>;
  sales!: Table<CropSaleRecord, string>;
  crop_observations!: Table<CropObservation, string>;
  history!: Table<ConversationTurn, string>;
  packs!: Table<KnowledgePack, string>;
  records!: Table<AgriculturalRecord, string>;
  settings!: Table<SettingEntry, string>;
  pending_operations!: Table<PendingSyncOperation, string>;
  sync_metadata!: Table<SyncMetadataEntry, string>;

  constructor() {
    super('kisan-voice-dexie-db');

    this.version(1).stores({
      farmer_profiles: '&id, preferredLanguage, district, syncStatus',
      farms: '&id, state, district, syncStatus, updatedAt',
      fields: '&id, farmId, currentCrop, syncStatus',
      crop_plans: '&id, farmId, fieldId, crop, syncStatus',
      purchases: '&id, idempotencyKey, crop, fieldId, category, date, timestamp, syncStatus',
      activities: '&id, idempotencyKey, crop, fieldId, activityType, date, timestamp, syncStatus',
      inventory: '&id, itemName, category, syncStatus',
      transactions: '&id, idempotencyKey, itemName, transactionType, date, timestamp, syncStatus',
      expenses: '&id, category, crop, fieldId, date, timestamp, refPurchaseId, refActivityId, syncStatus',
      harvests: '&id, idempotencyKey, crop, fieldId, date, timestamp, syncStatus',
      sales: '&id, idempotencyKey, crop, date, timestamp, syncStatus',
      crop_observations: '&id, crop, fieldId, date, timestamp, syncStatus',
      history: '&id, speaker, timestamp',
      packs: '&id, region, downloaded',
      records: '&id, crop, packId',
      settings: '&key',
      pending_operations: '&id, idempotencyKey, entityType, entityId, status, nextRetryAt, createdAt',
      sync_metadata: '&key'
    });
  }
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * In-memory Dexie-compatible table shim for Node.js unit test environments
 * where global `indexedDB` does not exist.
 */
function createMemoryTable<T extends Record<string, any>>(keyField: string) {
  const store = new Map<string, T>();

  return {
    async toArray(): Promise<T[]> {
      return Array.from(store.values()).map((v) => ({ ...v }));
    },
    async get(key: string): Promise<T | undefined> {
      const val = store.get(key);
      return val ? { ...val } : undefined;
    },
    async put(item: T): Promise<string> {
      const key = String(item[keyField] ?? generateUUID());
      store.set(key, { ...item });
      return key;
    },
    async bulkPut(items: T[]): Promise<void> {
      for (const item of items) {
        const key = String(item[keyField] ?? generateUUID());
        store.set(key, { ...item });
      }
    },
    async delete(key: string): Promise<void> {
      store.delete(key);
    },
    async clear(): Promise<void> {
      store.clear();
    },
    async count(): Promise<number> {
      return store.size;
    },
    where(index: string) {
      return {
        equals(val: any) {
          return {
            async toArray(): Promise<T[]> {
              return Array.from(store.values())
                .filter((row) => row[index] === val)
                .map((v) => ({ ...v }));
            },
            async first(): Promise<T | undefined> {
              const found = Array.from(store.values()).find((row) => row[index] === val);
              return found ? { ...found } : undefined;
            },
            async delete(): Promise<number> {
              let deleted = 0;
              for (const [k, row] of store.entries()) {
                if (row[index] === val) {
                  store.delete(k);
                  deleted++;
                }
              }
              return deleted;
            }
          };
        }
      };
    }
  };
}

export interface OfflineDatabaseAdapter {
  isPersistentBrowserDB: boolean;
  farmer_profiles: any;
  farms: any;
  fields: any;
  crop_plans: any;
  purchases: any;
  activities: any;
  inventory: any;
  transactions: any;
  expenses: any;
  harvests: any;
  sales: any;
  crop_observations: any;
  history: any;
  packs: any;
  records: any;
  settings: any;
  pending_operations: any;
  sync_metadata: any;
  runTransaction: <R>(mode: 'r' | 'rw', tables: string[], fn: () => Promise<R>) => Promise<R>;
}

function createOfflineDatabaseAdapter(): OfflineDatabaseAdapter {
  const hasIndexedDB = typeof indexedDB !== 'undefined';

  if (hasIndexedDB) {
    const dexieDb = new KisanVoiceDexieDB();
    return {
      isPersistentBrowserDB: true,
      farmer_profiles: dexieDb.farmer_profiles,
      farms: dexieDb.farms,
      fields: dexieDb.fields,
      crop_plans: dexieDb.crop_plans,
      purchases: dexieDb.purchases,
      activities: dexieDb.activities,
      inventory: dexieDb.inventory,
      transactions: dexieDb.transactions,
      expenses: dexieDb.expenses,
      harvests: dexieDb.harvests,
      sales: dexieDb.sales,
      crop_observations: dexieDb.crop_observations,
      history: dexieDb.history,
      packs: dexieDb.packs,
      records: dexieDb.records,
      settings: dexieDb.settings,
      pending_operations: dexieDb.pending_operations,
      sync_metadata: dexieDb.sync_metadata,
      runTransaction: async <R>(mode: 'r' | 'rw', tableNames: string[], fn: () => Promise<R>) => {
        const selectedTables = tableNames.map((name) => (dexieDb as any)[name]);
        return dexieDb.transaction(mode, selectedTables, fn);
      }
    };
  }

  // Node.js / headless test fallback
  return {
    isPersistentBrowserDB: false,
    farmer_profiles: createMemoryTable<FarmerProfile>('id'),
    farms: createMemoryTable<Farm>('id'),
    fields: createMemoryTable<Field>('id'),
    crop_plans: createMemoryTable<CropPlan>('id'),
    purchases: createMemoryTable<FarmPurchase>('id'),
    activities: createMemoryTable<FarmActivity>('id'),
    inventory: createMemoryTable<InventoryItem>('id'),
    transactions: createMemoryTable<InventoryTransaction>('id'),
    expenses: createMemoryTable<FarmExpense>('id'),
    harvests: createMemoryTable<HarvestRecord>('id'),
    sales: createMemoryTable<CropSaleRecord>('id'),
    crop_observations: createMemoryTable<CropObservation>('id'),
    history: createMemoryTable<ConversationTurn>('id'),
    packs: createMemoryTable<KnowledgePack>('id'),
    records: createMemoryTable<AgriculturalRecord>('id'),
    settings: createMemoryTable<SettingEntry>('key'),
    pending_operations: createMemoryTable<PendingSyncOperation>('id'),
    sync_metadata: createMemoryTable<SyncMetadataEntry>('key'),
    runTransaction: async <R>(_mode: 'r' | 'rw', _tableNames: string[], fn: () => Promise<R>) => {
      return fn();
    }
  };
}

export const offlineDatabase = createOfflineDatabaseAdapter();
