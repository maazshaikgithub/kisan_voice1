import { ConnectivityState, ConnectivityStatus } from '../../types';

export class ConnectivityService {
  private isOnline: boolean = 
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' 
      ? navigator.onLine 
      : true;
  private isSimulatedOffline: boolean = false;
  private isChecking: boolean = false;
  private status: ConnectivityStatus = 'connecting';
  private apiServerReachable: boolean = true;
  private internetReachable: boolean = true;
  private lastChecked: string = new Date().toISOString();
  private consecutiveFailures: number = 0;
  private listeners: ((state: ConnectivityState) => void)[] = [];
  private checkIntervalId: number | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      // 1. Browser network events
      window.addEventListener('online', () => {
        console.log('[Connectivity] Browser online event detected. Verifying connectivity...');
        this.consecutiveFailures = 0;
        this.verifyRealConnectivity(true);
      });

      window.addEventListener('offline', () => {
        console.log('[Connectivity] Browser offline event detected.');
        this.handleOfflineEvent();
      });

      // 2. Visibility change event: recheck when user switches back to app tab
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.verifyRealConnectivity();
        }
      });

      // 3. Initial check
      this.verifyRealConnectivity();

      // 4. Periodic lightweight check every 25 seconds
      this.checkIntervalId = window.setInterval(() => {
        this.verifyRealConnectivity();
      }, 25000);
    }
  }

  private handleOfflineEvent(): void {
    if (this.isSimulatedOffline) return;

    this.isOnline = false;
    this.internetReachable = false;
    this.apiServerReachable = false;
    this.status = 'offline';
    this.lastChecked = new Date().toISOString();
    this.notify();
  }

  /**
   * Real multi-layered connectivity verification:
   * Checks both local backend health and public internet reachability.
   */
  public async verifyRealConnectivity(isImmediate = false): Promise<ConnectivityState> {
    if (this.isSimulatedOffline) {
      this.notify();
      return this.getState();
    }

    this.isChecking = true;
    if (isImmediate) {
      this.notify();
    }

    let backendOk = false;
    const isBrowserOnline = 
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' 
        ? navigator.onLine 
        : true;
    let internetOk = isBrowserOnline;

    try {
      // Step 1: Probe local backend endpoint (/api/health)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      try {
        const response = await fetch('/api/health', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        backendOk = response.ok;
      } catch (backendErr) {
        clearTimeout(timeoutId);
        backendOk = false;
      }

      // Step 2: Probe general internet reachability if backend failed
      if (!backendOk) {
        if (navigator.onLine) {
          try {
            // Quick ping to public endpoint
            const inetController = new AbortController();
            const inetTimeoutId = setTimeout(() => inetController.abort(), 2500);

            const inetRes = await fetch('https://api.open-meteo.com/v1/forecast?latitude=20&longitude=78&current=temperature_2m', {
              method: 'HEAD',
              cache: 'no-store',
              mode: 'no-cors',
              signal: inetController.signal
            }).catch(() => null);

            clearTimeout(inetTimeoutId);
            internetOk = inetRes !== null || navigator.onLine;
          } catch {
            internetOk = navigator.onLine;
          }
        } else {
          internetOk = false;
        }
      } else {
        internetOk = true;
      }

      // Step 3: Determine accurate status
      this.apiServerReachable = backendOk;
      this.internetReachable = internetOk;

      if (backendOk) {
        this.consecutiveFailures = 0;
        this.status = 'online';
        this.isOnline = true;
      } else if (internetOk) {
        // Internet is up, but backend is unreachable
        this.consecutiveFailures = 0;
        this.status = 'server_unavailable';
        this.isOnline = true; // Still allow internet features like Web Speech & Weather!
      } else {
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= 2 || !navigator.onLine) {
          this.status = 'offline';
          this.isOnline = false;
        } else {
          this.status = 'limited';
        }
      }
    } catch (err) {
      console.warn('[Connectivity] Check encountered error:', err);
      this.status = navigator.onLine ? 'limited' : 'offline';
      this.isOnline = navigator.onLine;
    } finally {
      this.isChecking = false;
      this.lastChecked = new Date().toISOString();
      this.notify();
    }

    return this.getState();
  }

  public toggleSimulatedOffline(forceOffline?: boolean): boolean {
    this.isSimulatedOffline = forceOffline !== undefined ? forceOffline : !this.isSimulatedOffline;

    if (this.isSimulatedOffline) {
      this.isOnline = false;
      this.status = 'offline';
      this.apiServerReachable = false;
      this.internetReachable = false;
    } else {
      this.verifyRealConnectivity(true);
    }

    this.lastChecked = new Date().toISOString();
    this.notify();
    return this.isSimulatedOffline;
  }

  public getStatusLabel(): string {
    if (this.isSimulatedOffline) return 'Offline (Simulated)';
    switch (this.status) {
      case 'online':
        return 'Online';
      case 'connecting':
        return 'Connecting...';
      case 'limited':
        return 'Limited Network';
      case 'server_unavailable':
        return 'Online (API Server Offline)';
      case 'offline':
        return 'Offline';
      default:
        return this.isOnline ? 'Online' : 'Offline';
    }
  }

  public getState(): ConnectivityState {
    const isOnlineNow = this.isSimulatedOffline ? false : !!this.isOnline;
    return {
      status: this.isSimulatedOffline ? 'offline' : this.status,
      isOnline: isOnlineNow,
      isChecking: this.isChecking,
      lastChecked: this.lastChecked,
      apiServerReachable: this.isSimulatedOffline ? false : this.apiServerReachable,
      internetReachable: this.isSimulatedOffline ? false : this.internetReachable,
      statusLabel: this.getStatusLabel()
    };
  }

  public subscribe(callback: (state: ConnectivityState) => void): () => void {
    this.listeners.push(callback);
    callback(this.getState());

    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private notify(): void {
    const state = this.getState();
    this.listeners.forEach((callback) => callback(state));
  }

  public destroy(): void {
    if (this.checkIntervalId !== null) {
      clearInterval(this.checkIntervalId);
      this.checkIntervalId = null;
    }
  }
}

export const connectivityService = new ConnectivityService();
