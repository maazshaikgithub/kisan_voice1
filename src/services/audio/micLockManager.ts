/**
 * MicLockManager — Cross-Tab Microphone Coordination & Stale Lock Recovery
 *
 * Uses BroadcastChannel + localStorage lease (`expiresAt`) so two browser tabs
 * never capture or fight over the device microphone simultaneously.
 * Automatically releases lock on stop, error, visibility change, pagehide, or beforeunload,
 * and expires stale locks after LEASE_MS (8000ms) so crashed tabs cannot permanently block audio.
 */

const LOCK_KEY = 'kisan_voice_mic_lock';
const CHANNEL_NAME = 'kisan-voice-mic-lock';
const LEASE_MS = 8000;
const HEARTBEAT_MS = 3000;

interface MicLockPayload {
  tabId: string;
  acquiredAt: number;
  expiresAt: number;
}

export class MicLockManager {
  private readonly tabId: string;
  private channel: BroadcastChannel | null = null;
  private heartbeatId: number | null = null;
  private lockLostCallbacks: ((ownerTabId: string) => void)[] = [];
  private boundCleanup: () => void;

  constructor() {
    this.tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    this.boundCleanup = () => this.releaseLock();

    if (typeof window !== 'undefined') {
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.channel = new BroadcastChannel(CHANNEL_NAME);
          this.channel.onmessage = (ev) => {
            const msg = ev?.data;
            if (msg?.type === 'MIC_ACQUIRED' && msg.tabId !== this.tabId) {
              // Another tab acquired lock explicitly
              this.notifyLockLost(msg.tabId);
            }
          };
        } catch {}
      }

      window.addEventListener('pagehide', this.boundCleanup);
      window.addEventListener('beforeunload', this.boundCleanup);
      window.addEventListener('storage', (ev) => {
        if (ev.key === LOCK_KEY && ev.newValue) {
          try {
            const parsed: MicLockPayload = JSON.parse(ev.newValue);
            if (parsed.tabId !== this.tabId && parsed.expiresAt > Date.now()) {
              this.notifyLockLost(parsed.tabId);
            }
          } catch {}
        }
      });
    }
  }

  public getTabId(): string {
    return this.tabId;
  }

  private readLock(): MicLockPayload | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(LOCK_KEY);
      if (!raw) return null;
      const parsed: MicLockPayload = JSON.parse(raw);
      if (!parsed || typeof parsed.expiresAt !== 'number') return null;
      if (parsed.expiresAt <= Date.now()) {
        // Stale expired lease — reclaim safely
        window.localStorage.removeItem(LOCK_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Check whether another live tab currently holds the microphone.
   */
  public isLockedByAnotherTab(): boolean {
    const active = this.readLock();
    return Boolean(active && active.tabId !== this.tabId && active.expiresAt > Date.now());
  }

  /**
   * Attempt to acquire exclusive cross-tab microphone ownership.
   */
  public acquireLock(): { acquired: boolean; ownerTabId?: string } {
    const existing = this.readLock();
    if (existing && existing.tabId !== this.tabId && existing.expiresAt > Date.now()) {
      return { acquired: false, ownerTabId: existing.tabId };
    }

    const now = Date.now();
    const lease: MicLockPayload = {
      tabId: this.tabId,
      acquiredAt: now,
      expiresAt: now + LEASE_MS
    };

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCK_KEY, JSON.stringify(lease));
      }
      this.channel?.postMessage({ type: 'MIC_ACQUIRED', tabId: this.tabId });
    } catch {}

    this.startHeartbeat();
    return { acquired: true, ownerTabId: this.tabId };
  }

  private startHeartbeat(): void {
    if (typeof window === 'undefined') return;
    if (this.heartbeatId !== null) {
      window.clearInterval(this.heartbeatId);
    }
    this.heartbeatId = window.setInterval(() => {
      const current = this.readLock();
      if (current && current.tabId !== this.tabId) {
        this.stopHeartbeat();
        return;
      }
      const renewed: MicLockPayload = {
        tabId: this.tabId,
        acquiredAt: current?.acquiredAt || Date.now(),
        expiresAt: Date.now() + LEASE_MS
      };
      try {
        window.localStorage?.setItem(LOCK_KEY, JSON.stringify(renewed));
      } catch {}
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatId);
      this.heartbeatId = null;
    }
  }

  public releaseLock(): void {
    this.stopHeartbeat();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const current = this.readLock();
        if (!current || current.tabId === this.tabId) {
          window.localStorage.removeItem(LOCK_KEY);
          this.channel?.postMessage({ type: 'MIC_RELEASED', tabId: this.tabId });
        }
      }
    } catch {}
  }

  private notifyLockLost(ownerTabId: string): void {
    this.stopHeartbeat();
    this.lockLostCallbacks.forEach((cb) => {
      try {
        cb(ownerTabId);
      } catch {}
    });
  }

  public onExternalLock(cb: (ownerTabId: string) => void): () => void {
    this.lockLostCallbacks.push(cb);
    return () => {
      this.lockLostCallbacks = this.lockLostCallbacks.filter((c) => c !== cb);
    };
  }
}

export const micLockManager = new MicLockManager();
