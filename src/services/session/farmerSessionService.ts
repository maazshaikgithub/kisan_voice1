/**
 * FarmerSessionService:
 * Manages active farmer identity (`X-Farmer-Id`) so multiple farmers/accounts on shared devices
 * or backend servers keep completely isolated farm, inventory, expense, and conversation data.
 */
const FARMER_ID_KEY = 'kisan_voice_farmer_id';

export class FarmerSessionService {
  private farmerId: string;
  private listeners: ((id: string) => void)[] = [];

  constructor() {
    this.farmerId = this.loadOrInitFarmerId();
  }

  private loadOrInitFarmerId(): string {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(FARMER_ID_KEY);
        if (saved && /^[a-zA-Z0-9_-]{3,64}$/.test(saved)) {
          return saved;
        }
        const generated = `farmer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        window.localStorage.setItem(FARMER_ID_KEY, generated);
        return generated;
      }
    } catch {}
    return 'default-farmer';
  }

  public getFarmerId(): string {
    return this.farmerId;
  }

  public getHeaders(): Record<string, string> {
    return {
      'X-Farmer-Id': this.farmerId
    };
  }

  public setFarmerId(nextId: string): boolean {
    const clean = nextId.trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(clean)) {
      return false;
    }
    this.farmerId = clean;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(FARMER_ID_KEY, clean);
      }
    } catch {}
    this.listeners.forEach((cb) => {
      try {
        cb(clean);
      } catch {}
    });
    return true;
  }

  public subscribe(listener: (id: string) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
}

export const farmerSessionService = new FarmerSessionService();
