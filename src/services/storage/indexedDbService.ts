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
  FarmSummary,
  Field,
  HarvestRecord,
  InventoryItem,
  InventoryTransaction,
  KnowledgePack,
  PendingSyncOperation,
  PlanVsActualEvaluation,
  SyncRecordStatus
} from '../../types';
import { INITIAL_KNOWLEDGE_PACKS } from '../../data/knowledgePacks';
import { AGRICULTURAL_KNOWLEDGE } from '../../data/agriculturalKnowledge';
import { offlineDatabase, generateUUID } from './offlineDatabase';
import { inventoryService } from '../farm/inventoryService';
import { farmerSessionService } from '../session/farmerSessionService';

export class IndexedDbService {
  private listeners: (() => void)[] = [];
  private initPromise: Promise<void>;

  constructor() {
    this.initPromise = this.seedInitialPacks();
  }

  public async ensureReady(): Promise<void> {
    await this.initPromise;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch (e) {}
    });
  }

  // Helper: Create or update an operation in the sync queue atomically
  private async enqueueSyncOperation(
    entityType: PendingSyncOperation['entityType'],
    operation: 'upsert' | 'delete',
    entityId: string,
    payload: any,
    idempotencyKey: string
  ): Promise<void> {
    const now = Date.now();
    const existingOp = await offlineDatabase.pending_operations
      .where('idempotencyKey')
      .equals(idempotencyKey)
      .first();

    if (existingOp && existingOp.status === 'synced') {
      return;
    }

    const op: PendingSyncOperation = {
      id: existingOp ? existingOp.id : `sync-${entityType}-${entityId}`,
      idempotencyKey,
      entityType,
      operation,
      entityId,
      payload,
      status: 'pending',
      retryCount: 0,
      nextRetryAt: now,
      createdAt: existingOp ? existingOp.createdAt : now,
      updatedAt: now
    };
    await offlineDatabase.pending_operations.put(op);
  }

  // ==========================================
  // KNOWLEDGE PACKS & ADVISORIES
  // ==========================================

  public async seedInitialPacks(): Promise<void> {
    try {
      const existingCount = await offlineDatabase.packs.count();
      if (existingCount === 0) {
        await offlineDatabase.runTransaction('rw', ['packs', 'records'], async () => {
          await offlineDatabase.packs.bulkPut(INITIAL_KNOWLEDGE_PACKS);
          await offlineDatabase.records.bulkPut(AGRICULTURAL_KNOWLEDGE);
        });
        console.log('[Dexie] Initial knowledge packs seeded for offline intelligence.');
      }
    } catch (err) {
      console.warn('[Dexie] Knowledge pack seed warning:', err);
    }
  }

  public async getPacks(): Promise<KnowledgePack[]> {
    await this.ensureReady();
    return offlineDatabase.packs.toArray();
  }

  public async getDownloadedPacks(): Promise<KnowledgePack[]> {
    const packs = await this.getPacks();
    return packs.filter((p) => p.downloaded);
  }

  public async downloadPack(packId: string): Promise<void> {
    const pack = await offlineDatabase.packs.get(packId);
    if (pack) {
      pack.downloaded = true;
      pack.downloadDate = new Date().toISOString().split('T')[0];
      await offlineDatabase.runTransaction('rw', ['packs', 'records'], async () => {
        await offlineDatabase.packs.put(pack);
        if (pack.records && pack.records.length > 0) {
          await offlineDatabase.records.bulkPut(pack.records);
        }
      });
      this.notifyListeners();
    }
  }

  public async removePack(packId: string): Promise<void> {
    const pack = await offlineDatabase.packs.get(packId);
    if (pack) {
      pack.downloaded = false;
      pack.downloadDate = undefined;
      await offlineDatabase.packs.put(pack);
      this.notifyListeners();
    }
  }

  public async getAllRecords(): Promise<AgriculturalRecord[]> {
    await this.ensureReady();
    return offlineDatabase.records.toArray();
  }

  public async searchOfflineRecords(query: string, cropFilter?: string | null): Promise<AgriculturalRecord[]> {
    const allRecords = await this.getAllRecords();
    const queryLower = query.toLowerCase();

    return allRecords.filter((record) => {
      if (cropFilter && !record.crop.toLowerCase().includes(cropFilter.toLowerCase())) {
        return false;
      }
      const matchKeyword = record.keywords.some((k) => queryLower.includes(k.toLowerCase()));
      const matchProblem =
        record.problemName.en.toLowerCase().includes(queryLower) ||
        record.problemName.te.includes(query) ||
        record.problemName.hi.includes(query);

      return matchKeyword || matchProblem;
    });
  }

  // ==========================================
  // CONVERSATION HISTORY (TEMPORARY SESSION TURNS)
  // ==========================================

  public async saveTurn(turn: ConversationTurn): Promise<void> {
    await offlineDatabase.history.put(turn);
  }

  public async getRecentTurns(limit = 40): Promise<ConversationTurn[]> {
    const all = (await offlineDatabase.history.toArray()) as ConversationTurn[];
    return all.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  }

  /**
   * Clearing chat ONLY deletes temporary conversation turns.
   * Permanent farm records remain untouched!
   */
  public async clearHistory(): Promise<void> {
    await offlineDatabase.history.clear();
    console.log('[Dexie] Temporary conversation chat turns cleared. Farm records preserved.');
  }

  // ==========================================
  // FARMER PROFILE & FARM/FIELD MANAGEMENT
  // ==========================================

  public async saveFarmerProfile(profile: FarmerProfile): Promise<void> {
    const now = Date.now();
    const record: FarmerProfile = {
      ...profile,
      idempotencyKey: profile.idempotencyKey || generateUUID(),
      version: (profile.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['farmer_profiles', 'pending_operations'], async () => {
      await offlineDatabase.farmer_profiles.put(record);
      await this.enqueueSyncOperation('farmer_profile', 'upsert', record.id, record, record.idempotencyKey!);
    });
    this.notifyListeners();
  }

  public async getFarmerProfile(): Promise<FarmerProfile | undefined> {
    const list = (await offlineDatabase.farmer_profiles.toArray()) as FarmerProfile[];
    return list[0];
  }

  public async saveFarm(farm: Farm): Promise<void> {
    const now = Date.now();
    const existing = await offlineDatabase.farms.get(farm.id);
    const idempotencyKey = farm.idempotencyKey || existing?.idempotencyKey || generateUUID();
    const record: Farm = {
      ...farm,
      idempotencyKey,
      version: (existing?.version || farm.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['farms', 'pending_operations'], async () => {
      await offlineDatabase.farms.put(record);
      await this.enqueueSyncOperation('farm', 'upsert', record.id, record, idempotencyKey);
    });
    console.log(`[Dexie] Farm saved locally: "${record.name}", ${record.totalArea} ${record.areaUnit}`);
    this.notifyListeners();
  }

  public async getFarms(): Promise<Farm[]> {
    return offlineDatabase.farms.toArray();
  }

  public async getPrimaryFarm(): Promise<Farm | undefined> {
    const farms = await this.getFarms();
    return farms[0];
  }

  public async saveField(field: Field): Promise<void> {
    const now = Date.now();
    const existing = await offlineDatabase.fields.get(field.id);
    const idempotencyKey = field.idempotencyKey || existing?.idempotencyKey || generateUUID();
    const record: Field = {
      ...field,
      idempotencyKey,
      version: (existing?.version || field.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['fields', 'pending_operations'], async () => {
      await offlineDatabase.fields.put(record);
      await this.enqueueSyncOperation('field', 'upsert', record.id, record, idempotencyKey);
    });
    this.notifyListeners();
  }

  public async getFields(): Promise<Field[]> {
    return offlineDatabase.fields.toArray();
  }

  public async getFieldsByFarm(farmId: string): Promise<Field[]> {
    return offlineDatabase.fields.where('farmId').equals(farmId).toArray();
  }

  // ==========================================
  // CROP PLANS & OBSERVATIONS
  // ==========================================

  public async saveCropPlan(plan: CropPlan): Promise<void> {
    const now = Date.now();
    const existing = await offlineDatabase.crop_plans.get(plan.id);
    const idempotencyKey = plan.idempotencyKey || existing?.idempotencyKey || generateUUID();
    const record: CropPlan = {
      ...plan,
      idempotencyKey,
      version: (existing?.version || plan.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['crop_plans', 'pending_operations'], async () => {
      await offlineDatabase.crop_plans.put(record);
      await this.enqueueSyncOperation('crop_plan', 'upsert', record.id, record, idempotencyKey);
    });
    console.log(`[Dexie] Crop plan saved locally for ${record.crop} (${record.area} ${record.areaUnit})`);
    this.notifyListeners();
  }

  public async getCropPlans(): Promise<CropPlan[]> {
    return offlineDatabase.crop_plans.toArray();
  }

  public async getActiveCropPlan(cropName?: string): Promise<CropPlan | undefined> {
    const plans = await this.getCropPlans();
    if (plans.length === 0) return undefined;
    if (!cropName) return plans[plans.length - 1];
    const match = [...plans].reverse().find((p) => p.crop.toLowerCase().includes(cropName.toLowerCase()));
    return match || plans[plans.length - 1];
  }

  public async saveCropObservation(obs: CropObservation): Promise<void> {
    const now = Date.now();
    const idempotencyKey = obs.idempotencyKey || generateUUID();
    const record: CropObservation = {
      ...obs,
      idempotencyKey,
      version: (obs.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['crop_observations', 'pending_operations'], async () => {
      await offlineDatabase.crop_observations.put(record);
      await this.enqueueSyncOperation('crop_observation', 'upsert', record.id, record, idempotencyKey);
    });
    this.notifyListeners();
  }

  public async getCropObservations(): Promise<CropObservation[]> {
    const all = (await offlineDatabase.crop_observations.toArray()) as CropObservation[];
    return all.sort((a, b) => b.timestamp - a.timestamp);
  }

  // ==========================================
  // PURCHASES, INVENTORY LEDGER & EXPENSES (ATOMIC)
  // ==========================================

  public async recordPurchase(purchase: FarmPurchase): Promise<void> {
    const now = Date.now();
    const idempotencyKey = purchase.idempotencyKey || generateUUID();

    // Prevent duplicate local insertion by idempotencyKey
    const existingByKey = await offlineDatabase.purchases.where('idempotencyKey').equals(idempotencyKey).first();
    const existingById = await offlineDatabase.purchases.get(purchase.id);
    const isUpdate = !!(existingByKey || existingById);
    const prevPurchase = existingByKey || existingById;

    const record: FarmPurchase = {
      ...purchase,
      idempotencyKey,
      version: (prevPurchase?.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction(
      'rw',
      ['purchases', 'inventory', 'transactions', 'expenses', 'pending_operations'],
      async () => {
        await offlineDatabase.purchases.put(record);

        const invId = inventoryService.createCanonicalInventoryId(record.itemName, record.unit);
        const existingInv: InventoryItem | undefined = await offlineDatabase.inventory.get(invId);

        let deltaQty = record.quantity;
        if (isUpdate && prevPurchase) {
          deltaQty = record.quantity - prevPurchase.quantity;
        }

        let updatedInv: InventoryItem;
        if (isUpdate && existingInv) {
          existingInv.purchasedQuantity = Math.max(0, +(existingInv.purchasedQuantity + deltaQty).toFixed(2));
          existingInv.recordedStock = inventoryService.calculateClosingStock(existingInv);
          existingInv.lastUpdated = now;
          existingInv.updatedAt = now;
          existingInv.version = (existingInv.version || 0) + 1;
          existingInv.syncStatus = 'pending';
          updatedInv = existingInv;
        } else {
          const tx: InventoryTransaction = {
            id: `tx-pur-${record.id}`,
            idempotencyKey: `${idempotencyKey}-tx`,
            date: record.date,
            timestamp: record.timestamp,
            itemName: record.itemName,
            category: record.category,
            transactionType: 'purchase',
            quantity: record.quantity,
            unit: record.unit,
            cost: record.totalCost,
            refId: record.id,
            fieldId: record.fieldId,
            notes: `Purchased ${record.quantity} ${record.unit} of ${record.itemName}`,
            syncStatus: 'pending',
            updatedAt: now
          };
          await offlineDatabase.transactions.put(tx);
          updatedInv = inventoryService.applyTransaction(existingInv, tx);
        }

        await offlineDatabase.inventory.put(updatedInv);
        await this.enqueueSyncOperation(
          'inventory',
          'upsert',
          updatedInv.id,
          updatedInv,
          updatedInv.idempotencyKey || `${updatedInv.id}-v${updatedInv.version}`
        );

        const expense: FarmExpense = {
          id: `exp-pur-${record.id}`,
          date: record.date,
          timestamp: record.timestamp,
          category: record.category,
          amount: record.totalCost,
          crop: record.crop,
          fieldId: record.fieldId,
          description: `Purchase: ${record.itemName} (${record.quantity} ${record.unit})`,
          refPurchaseId: record.id,
          syncStatus: 'pending',
          updatedAt: now
        };
        await offlineDatabase.expenses.put(expense);

        await this.enqueueSyncOperation('purchase', 'upsert', record.id, record, idempotencyKey);
      }
    );

    console.log(`[Dexie] Purchase recorded: ${record.itemName} (${record.quantity} ${record.unit} for ₹${record.totalCost}).`);
    this.notifyListeners();
  }

  public async deletePurchase(purchaseId: string): Promise<boolean> {
    const purchase = (await offlineDatabase.purchases.get(purchaseId)) as FarmPurchase | undefined;
    if (!purchase) return false;

    const now = Date.now();
    await offlineDatabase.runTransaction(
      'rw',
      ['purchases', 'inventory', 'transactions', 'expenses', 'pending_operations'],
      async () => {
        await offlineDatabase.purchases.delete(purchaseId);
        await offlineDatabase.expenses.delete(`exp-pur-${purchaseId}`);

        const invId = inventoryService.createCanonicalInventoryId(purchase.itemName, purchase.unit);
        const existingInv: InventoryItem | undefined = await offlineDatabase.inventory.get(invId);
        if (existingInv) {
          existingInv.purchasedQuantity = Math.max(0, +(existingInv.purchasedQuantity - purchase.quantity).toFixed(2));
          existingInv.recordedStock = inventoryService.calculateClosingStock(existingInv);
          existingInv.lastUpdated = now;
          existingInv.updatedAt = now;
          existingInv.syncStatus = 'pending';
          await offlineDatabase.inventory.put(existingInv);
        }

        await this.enqueueSyncOperation(
          'purchase',
          'delete',
          purchase.id,
          { id: purchase.id, idempotencyKey: purchase.idempotencyKey },
          `${purchase.idempotencyKey || purchase.id}-delete-${now}`
        );
      }
    );
    this.notifyListeners();
    return true;
  }

  public async getPurchases(cropFilter?: string): Promise<FarmPurchase[]> {
    const all = (await offlineDatabase.purchases.toArray()) as FarmPurchase[];
    if (!cropFilter) return all.sort((a, b) => b.timestamp - a.timestamp);
    return all
      .filter((p) => p.crop.toLowerCase().includes(cropFilter.toLowerCase()))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  // ==========================================
  // DAILY FARM DIARY & INPUT USAGE (ATOMIC)
  // ==========================================

  public async recordActivity(activity: FarmActivity): Promise<void> {
    const now = Date.now();
    const idempotencyKey = activity.idempotencyKey || generateUUID();
    const prevActivity = await offlineDatabase.activities.get(activity.id);
    const isUpdate = !!prevActivity;

    const record: FarmActivity = {
      ...activity,
      idempotencyKey,
      version: (prevActivity?.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction(
      'rw',
      ['activities', 'inventory', 'transactions', 'expenses', 'pending_operations'],
      async () => {
        await offlineDatabase.activities.put(record);

        // Deduct from inventory ONLY for usage activities, NEVER duplicate purchase expense!
        if (record.productName && record.quantity && record.quantity > 0) {
          const allInv: InventoryItem[] = await offlineDatabase.inventory.toArray();
          const productLower = record.productName.toLowerCase();

          const matched = allInv.find(
            (i) =>
              i.itemName.toLowerCase() === productLower ||
              i.itemName.toLowerCase().includes(productLower) ||
              productLower.includes(i.itemName.toLowerCase()) ||
              (productLower.includes('fertilizer') && i.category === 'fertilizer')
          );

          if (matched) {
            if (isUpdate && prevActivity?.quantity) {
              const delta = record.quantity - prevActivity.quantity;
              matched.usedQuantity = Math.max(0, +(matched.usedQuantity + delta).toFixed(2));
              matched.recordedStock = inventoryService.calculateClosingStock(matched);
              matched.lastUpdated = now;
              matched.updatedAt = now;
              matched.syncStatus = 'pending';
              await offlineDatabase.inventory.put(matched);
              await this.enqueueSyncOperation(
                'inventory',
                'upsert',
                matched.id,
                matched,
                `${matched.id}-act-upd-${now}`
              );
            } else {
              const tx: InventoryTransaction = {
                id: `tx-act-${record.id}`,
                idempotencyKey: `${idempotencyKey}-tx`,
                date: record.date,
                timestamp: record.timestamp,
                itemName: matched.itemName,
                category: matched.category,
                transactionType: 'usage',
                quantity: record.quantity,
                unit: matched.unit,
                refId: record.id,
                fieldId: record.fieldId,
                notes: `Applied on ${record.crop}`,
                syncStatus: 'pending',
                updatedAt: now
              };
              await offlineDatabase.transactions.put(tx);
              const updatedInv = inventoryService.applyTransaction(matched, tx);
              await offlineDatabase.inventory.put(updatedInv);
              await this.enqueueSyncOperation(
                'inventory',
                'upsert',
                updatedInv.id,
                updatedInv,
                `${updatedInv.id}-act-${record.id}`
              );
            }
          }
        }

        // Only add direct activity expense if explicit labour/irrigation/equipment cost is present
        if (record.cost && record.cost > 0) {
          const expense: FarmExpense = {
            id: `exp-act-${record.id}`,
            date: record.date,
            timestamp: record.timestamp,
            category:
              record.activityType === 'labour'
                ? 'labour'
                : record.activityType === 'irrigation'
                ? 'irrigation'
                : 'other',
            amount: record.cost,
            crop: record.crop,
            fieldId: record.fieldId,
            description: record.notes || `Activity: ${record.activityType}`,
            refActivityId: record.id,
            syncStatus: 'pending',
            updatedAt: now
          };
          await offlineDatabase.expenses.put(expense);
        }

        await this.enqueueSyncOperation('activity', 'upsert', record.id, record, idempotencyKey);
      }
    );

    console.log(`[Dexie] Activity recorded: ${record.activityType} on ${record.crop}`);
    this.notifyListeners();
  }

  public async deleteActivity(activityId: string): Promise<boolean> {
    const activity = (await offlineDatabase.activities.get(activityId)) as FarmActivity | undefined;
    if (!activity) return false;

    const now = Date.now();
    await offlineDatabase.runTransaction(
      'rw',
      ['activities', 'inventory', 'expenses', 'pending_operations'],
      async () => {
        await offlineDatabase.activities.delete(activityId);
        await offlineDatabase.expenses.delete(`exp-act-${activityId}`);

        if (activity.productName && activity.quantity && activity.quantity > 0) {
          const allInv: InventoryItem[] = await offlineDatabase.inventory.toArray();
          const matched = allInv.find(
            (i) =>
              i.itemName.toLowerCase().includes(activity.productName!.toLowerCase()) ||
              (activity.productName!.toLowerCase().includes('fertilizer') && i.category === 'fertilizer')
          );
          if (matched) {
            matched.usedQuantity = Math.max(0, +(matched.usedQuantity - activity.quantity).toFixed(2));
            matched.recordedStock = inventoryService.calculateClosingStock(matched);
            matched.lastUpdated = now;
            matched.updatedAt = now;
            matched.syncStatus = 'pending';
            await offlineDatabase.inventory.put(matched);
          }
        }

        await this.enqueueSyncOperation(
          'activity',
          'delete',
          activity.id,
          { id: activity.id, idempotencyKey: activity.idempotencyKey },
          `${activity.idempotencyKey || activity.id}-delete-${now}`
        );
      }
    );
    this.notifyListeners();
    return true;
  }

  public async recordInventoryLedgerTransaction(tx: InventoryTransaction): Promise<InventoryItem> {
    const now = Date.now();
    const idempotencyKey = tx.idempotencyKey || generateUUID();
    const cleanTx: InventoryTransaction = {
      ...tx,
      idempotencyKey,
      updatedAt: now,
      syncStatus: 'pending'
    };

    let resultItem!: InventoryItem;

    await offlineDatabase.runTransaction(
      'rw',
      ['inventory', 'transactions', 'pending_operations'],
      async () => {
        await offlineDatabase.transactions.put(cleanTx);
        const allInv: InventoryItem[] = await offlineDatabase.inventory.toArray();
        const matched = allInv.find(
          (i) => i.itemName.toLowerCase() === cleanTx.itemName.toLowerCase()
        );
        resultItem = inventoryService.applyTransaction(matched, cleanTx);
        await offlineDatabase.inventory.put(resultItem);
        await this.enqueueSyncOperation(
          'inventory',
          'upsert',
          resultItem.id,
          resultItem,
          `${idempotencyKey}-inv`
        );
      }
    );

    this.notifyListeners();
    return resultItem;
  }

  public async getActivities(limit = 50, cropFilter?: string): Promise<FarmActivity[]> {
    const all = (await offlineDatabase.activities.toArray()) as FarmActivity[];
    let filtered = all;
    if (cropFilter) {
      filtered = all.filter((a) => a.crop.toLowerCase().includes(cropFilter.toLowerCase()));
    }
    return filtered.sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);
  }

  // ==========================================
  // INVENTORY, TRANSACTIONS & EXPENSES QUERIES
  // ==========================================

  public async getInventory(): Promise<InventoryItem[]> {
    return offlineDatabase.inventory.toArray();
  }

  public async getInventoryTransactions(): Promise<InventoryTransaction[]> {
    const all = (await offlineDatabase.transactions.toArray()) as InventoryTransaction[];
    return all.sort((a, b) => b.timestamp - a.timestamp);
  }

  public async getInventoryItem(productName: string): Promise<InventoryItem | undefined> {
    const all = await this.getInventory();
    const query = productName.toLowerCase();
    return all.find(
      (item) => item.itemName.toLowerCase().includes(query) || query.includes(item.itemName.toLowerCase())
    );
  }

  public async getExpenses(cropFilter?: string): Promise<FarmExpense[]> {
    const all = (await offlineDatabase.expenses.toArray()) as FarmExpense[];
    if (!cropFilter) return all.sort((a, b) => b.timestamp - a.timestamp);
    return all
      .filter((e) => e.crop && e.crop.toLowerCase().includes(cropFilter.toLowerCase()))
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  public async getTotalExpenses(cropFilter?: string): Promise<{
    total: number;
    byCategory: Record<string, number>;
  }> {
    const expenses = await this.getExpenses(cropFilter);
    let total = 0;
    const byCategory: Record<string, number> = {};
    for (const exp of expenses) {
      total += exp.amount;
      byCategory[exp.category] = (byCategory[exp.category] || 0) + exp.amount;
    }
    return { total, byCategory };
  }

  // ==========================================
  // HARVESTS & SALES
  // ==========================================

  public async recordHarvest(harvest: HarvestRecord): Promise<void> {
    const now = Date.now();
    const idempotencyKey = harvest.idempotencyKey || generateUUID();
    const record: HarvestRecord = {
      ...harvest,
      idempotencyKey,
      version: (harvest.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['harvests', 'inventory', 'transactions', 'pending_operations'], async () => {
      await offlineDatabase.harvests.put(record);
      const invId = inventoryService.createCanonicalInventoryId(`${record.crop} Produce`, 'kg');
      const existing = await offlineDatabase.inventory.get(invId);
      const tx: InventoryTransaction = {
        id: `tx-harv-${record.id}`,
        idempotencyKey: `${idempotencyKey}-tx`,
        date: record.date,
        timestamp: record.timestamp,
        itemName: `${record.crop} Produce`,
        category: 'harvesting',
        transactionType: 'purchase',
        quantity: record.quantityKg,
        unit: 'kg',
        refId: record.id,
        notes: 'Harvested produce'
      };
      await offlineDatabase.transactions.put(tx);
      const updated = inventoryService.applyTransaction(existing, tx);
      await offlineDatabase.inventory.put(updated);
      await this.enqueueSyncOperation('harvest', 'upsert', record.id, record, idempotencyKey);
    });
    this.notifyListeners();
  }

  public async getHarvests(): Promise<HarvestRecord[]> {
    const all = (await offlineDatabase.harvests.toArray()) as HarvestRecord[];
    return all.sort((a, b) => b.timestamp - a.timestamp);
  }

  public async recordSale(sale: CropSaleRecord): Promise<void> {
    const now = Date.now();
    const idempotencyKey = sale.idempotencyKey || generateUUID();
    const record: CropSaleRecord = {
      ...sale,
      idempotencyKey,
      version: (sale.version || 0) + 1,
      updatedAt: now,
      syncStatus: 'pending'
    };

    await offlineDatabase.runTransaction('rw', ['sales', 'inventory', 'transactions', 'pending_operations'], async () => {
      await offlineDatabase.sales.put(record);
      const invId = inventoryService.createCanonicalInventoryId(`${record.crop} Produce`, 'kg');
      const existing = await offlineDatabase.inventory.get(invId);
      if (existing) {
        const tx: InventoryTransaction = {
          id: `tx-sale-${record.id}`,
          idempotencyKey: `${idempotencyKey}-tx`,
          date: record.date,
          timestamp: record.timestamp,
          itemName: `${record.crop} Produce`,
          category: 'harvesting',
          transactionType: 'usage',
          quantity: record.quantityKg,
          unit: 'kg',
          refId: record.id,
          notes: `Sold for ₹${record.totalRevenue}`
        };
        await offlineDatabase.transactions.put(tx);
        const updated = inventoryService.applyTransaction(existing, tx);
        await offlineDatabase.inventory.put(updated);
      }
      await this.enqueueSyncOperation('sale', 'upsert', record.id, record, idempotencyKey);
    });
    this.notifyListeners();
  }

  public async getSales(): Promise<CropSaleRecord[]> {
    const all = (await offlineDatabase.sales.toArray()) as CropSaleRecord[];
    return all.sort((a, b) => b.timestamp - a.timestamp);
  }

  public async getTotalRevenue(): Promise<number> {
    const sales = await this.getSales();
    return sales.reduce((sum, s) => sum + (s.totalRevenue || 0), 0);
  }

  public async getDiaryEntries(filter?: { days?: number; crop?: string }): Promise<any[]> {
    const activities = await this.getActivities(100, filter?.crop);
    const purchases = await this.getPurchases(filter?.crop);
    const harvests = await this.getHarvests();
    const sales = await this.getSales();

    const combined = [
      ...activities.map((a) => ({ ...a, entryType: 'activity' })),
      ...purchases.map((p) => ({ ...p, entryType: 'purchase' })),
      ...harvests.map((h) => ({ ...h, entryType: 'harvest' })),
      ...sales.map((s) => ({ ...s, entryType: 'sale' }))
    ].sort((a, b) => b.timestamp - a.timestamp);

    if (filter?.days) {
      const cutoff = Date.now() - filter.days * 24 * 60 * 60 * 1000;
      return combined.filter((e) => e.timestamp >= cutoff);
    }
    return combined;
  }

  // ==========================================
  // SYNC QUEUE HELPERS
  // ==========================================

  public async getPendingSyncOperations(): Promise<PendingSyncOperation[]> {
    const ops = (await offlineDatabase.pending_operations.toArray()) as PendingSyncOperation[];
    return ops.filter((op) => op.status !== 'synced');
  }

  public async getSyncMetadata(key: string): Promise<any> {
    return offlineDatabase.sync_metadata.get(key);
  }

  public async setSyncMetadata(key: string, data: any): Promise<void> {
    await offlineDatabase.sync_metadata.put({ key, ...data });
  }

  public async updateEntitySyncStatus(
    entityType: PendingSyncOperation['entityType'],
    entityId: string,
    status: SyncRecordStatus,
    conflictData?: any
  ): Promise<void> {
    const tableMap: Record<string, any> = {
      farmer_profile: offlineDatabase.farmer_profiles,
      farm: offlineDatabase.farms,
      field: offlineDatabase.fields,
      crop_plan: offlineDatabase.crop_plans,
      purchase: offlineDatabase.purchases,
      activity: offlineDatabase.activities,
      inventory: offlineDatabase.inventory,
      harvest: offlineDatabase.harvests,
      sale: offlineDatabase.sales,
      crop_observation: offlineDatabase.crop_observations
    };
    const tbl = tableMap[entityType];
    if (!tbl) return;
    const item = await tbl.get(entityId);
    if (item) {
      item.syncStatus = status;
      if (status === 'synced') item.lastSyncedAt = Date.now();
      if (conflictData) item.conflictData = conflictData;
      await tbl.put(item);
      this.notifyListeners();
    }
  }

  public async syncWithServer(): Promise<boolean> {
    if (typeof fetch === 'undefined') return false;
    try {
      const farms = await this.getFarms();
      const fields = await this.getFields();
      const crop_plans = await this.getCropPlans();
      const purchases = await this.getPurchases();
      const activities = await this.getActivities();
      const inventory = await this.getInventory();
      const harvests = await this.getHarvests();
      const sales = await this.getSales();

      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...farmerSessionService.getHeaders()
        },
        body: JSON.stringify({ farms, fields, crop_plans, purchases, activities, inventory, harvests, sales })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // ==========================================
  // ZERO-FAKE-DATA REAL-TIME COMPREHENSIVE FARM SUMMARY
  // ==========================================

  public async getFarmSummary(): Promise<FarmSummary> {
    const farms = await this.getFarms();
    const fields = await this.getFields();
    const plans = await this.getCropPlans();
    const inventory = await this.getInventory();
    const expensesSummary = await this.getTotalExpenses();
    const recentActivities = await this.getActivities(25);
    const purchases = await this.getPurchases();
    const harvests = await this.getHarvests();
    const sales = await this.getSales();
    const totalRevenue = await this.getTotalRevenue();
    const pendingOps = await this.getPendingSyncOperations();
    const syncMeta = await this.getSyncMetadata('global');

    const totalLandAcres = farms.reduce((acc, f) => {
      let acres = f.totalArea;
      if (f.areaUnit === 'hectares') acres *= 2.471;
      else if (f.areaUnit === 'cents') acres *= 0.01;
      else if (f.areaUnit === 'guntha') acres *= 0.025;
      else if (f.areaUnit === 'bigha') acres *= 0.62;
      return acc + acres;
    }, 0);

    const cropsPlantedSet = new Set<string>();
    fields.forEach((f) => {
      if (f.currentCrop) cropsPlantedSet.add(f.currentCrop);
    });
    plans.forEach((p) => {
      if (p.crop) cropsPlantedSet.add(p.crop);
    });
    const cropsPlanted = Array.from(cropsPlantedSet);

    const inventoryStock = inventory.map((i) => ({
      id: i.id,
      itemName: i.itemName,
      category: i.category,
      openingStock: i.openingStock || 0,
      purchasedQuantity: i.purchasedQuantity || 0,
      usedQuantity: i.usedQuantity || 0,
      returnedQuantity: i.returnedQuantity || 0,
      transfersInQuantity: i.transfersInQuantity || 0,
      transfersOutQuantity: i.transfersOutQuantity ?? i.transferredQuantity ?? 0,
      lossesQuantity: i.lossesQuantity || 0,
      recordedStock: inventoryService.calculateClosingStock(i),
      unit: i.unit,
      isLowStock: inventoryService.isLowStock(i)
    }));

    const lowStockItems = inventoryStock.filter((i) => i.isLowStock).map((i) => i.itemName);

    const upcomingPlannedTasks: { crop: string; task: string; stage: string }[] = [];
    plans.forEach((plan) => {
      const activeStage = plan.stages.find((s) => s.status === 'in_progress' || s.status === 'pending');
      if (activeStage && activeStage.tasks.en.length > 0) {
        upcomingPlannedTasks.push({
          crop: plan.crop,
          task: activeStage.tasks.en[0],
          stage: activeStage.name.en
        });
      }
    });

    const allExpenses = await this.getExpenses();

    const evaluations: PlanVsActualEvaluation[] = plans.map((plan) => {
      const cropPurchases = purchases.filter((p) => p.crop.toLowerCase().includes(plan.crop.toLowerCase()));
      const cropActivities = recentActivities.filter((a) => a.crop.toLowerCase().includes(plan.crop.toLowerCase()));

      const seedPurchasedQty = cropPurchases
        .filter((p) => p.category === 'seeds')
        .reduce((sum, p) => sum + p.quantity, 0);

      const fertAppliedQty = cropActivities
        .filter((a) => a.activityType === 'fertilizer_application' && a.quantity)
        .reduce((sum, a) => sum + (a.quantity || 0), 0);

      const fertInventory = inventory.filter((i) => i.category === 'fertilizer');
      const fertRemaining = fertInventory.reduce((sum, i) => sum + inventoryService.calculateClosingStock(i), 0);

      const cropExpenses = allExpenses
        .filter((e) => e.crop && e.crop.toLowerCase().includes(plan.crop.toLowerCase()))
        .reduce((sum, e) => sum + e.amount, 0);

      const plannedFertTotal = plan.plannedInputs
        .filter((i) => i.category === 'fertilizer')
        .reduce((sum, i) => sum + i.totalEstimated, 0);

      const isSeedSufficient = seedPurchasedQty >= plan.seedRequirement.totalRequired;

      return {
        crop: plan.crop,
        area: plan.area,
        areaUnit: plan.areaUnit,
        plannedSeedQty: plan.seedRequirement.totalRequired,
        purchasedSeedQty: seedPurchasedQty,
        seedStatus: isSeedSufficient
          ? 'fully_purchased'
          : seedPurchasedQty > 0
          ? 'partially_purchased'
          : 'not_purchased',
        plannedFertilizerDoseTotal: plannedFertTotal,
        actualFertilizerApplied: fertAppliedQty,
        fertilizerStockRemaining: fertRemaining,
        fertilizerStatus: `${fertAppliedQty} kg applied of planned ${plannedFertTotal} kg. ${fertRemaining} kg remaining in recorded stock.`,
        budgetEstimated: plan.estimatedExpenses.total,
        actualSpent: cropExpenses,
        budgetStatus: `₹${cropExpenses} spent of estimated ₹${plan.estimatedExpenses.total} budget.`,
        completedActivitiesCount: cropActivities.length,
        pendingActivitiesCount: Math.max(0, plan.stages.length * 2 - cropActivities.length),
        currentCropStage: plan.stages[0]?.name.en || 'Initial',
        summaryMessage: {
          en: `For ${plan.crop} (${plan.area} ${plan.areaUnit}): Seed purchased ${seedPurchasedQty}/${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}. Fertilizer applied ${fertAppliedQty} kg with ${fertRemaining} kg in recorded stock. Total recorded expenditure is ₹${cropExpenses}.`,
          te: `${plan.crop} (${plan.area} ${plan.areaUnit}) కోసం: అవసరమైన విత్తనాలు ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}, కొనుగోలు చేసింది ${seedPurchasedQty} ${plan.seedRequirement.unit}. ఉపయోగించిన ఎరువు ${fertAppliedQty} కేజీలు, మిగిలిన నిల్వ ${fertRemaining} కేజీలు. ఇప్పటివరకు మొత్తం ఖర్చు ₹${cropExpenses}.`,
          hi: `${plan.crop} (${plan.area} ${plan.areaUnit}) के लिए: योजना अनुसार बीज ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}, खरीदा गया ${seedPurchasedQty} ${plan.seedRequirement.unit}. खाद का उपयोग ${fertAppliedQty} किलो, शेष स्टॉक ${fertRemaining} किलो. कुल दर्ज खर्च ₹${cropExpenses}.`
        }
      };
    });

    return {
      totalLandAcres: +totalLandAcres.toFixed(2),
      activeFarmsCount: farms.length,
      activeFieldsCount: fields.length,
      cropsPlanted,
      totalExpenditure: expensesSummary.total,
      totalRevenue,
      profitLoss: totalRevenue - expensesSummary.total,
      expenseByCategory: expensesSummary.byCategory,
      inventoryStock,
      lowStockItems,
      recentActivities,
      recentPurchases: purchases.slice(0, 15),
      harvests,
      sales,
      upcomingPlannedTasks,
      evaluations,
      pendingSyncCount: pendingOps.length,
      lastSyncTimestamp: syncMeta?.lastSyncTimestamp || null
    };
  }

  public async clearFarmData(): Promise<void> {
    await offlineDatabase.runTransaction(
      'rw',
      [
        'farmer_profiles',
        'farms',
        'fields',
        'crop_plans',
        'purchases',
        'activities',
        'inventory',
        'transactions',
        'expenses',
        'harvests',
        'sales',
        'crop_observations',
        'pending_operations'
      ],
      async () => {
        await offlineDatabase.farmer_profiles.clear();
        await offlineDatabase.farms.clear();
        await offlineDatabase.fields.clear();
        await offlineDatabase.crop_plans.clear();
        await offlineDatabase.purchases.clear();
        await offlineDatabase.activities.clear();
        await offlineDatabase.inventory.clear();
        await offlineDatabase.transactions.clear();
        await offlineDatabase.expenses.clear();
        await offlineDatabase.harvests.clear();
        await offlineDatabase.sales.clear();
        await offlineDatabase.crop_observations.clear();
        await offlineDatabase.pending_operations.clear();
      }
    );
    this.notifyListeners();
    console.log('[Dexie] All persistent farm management records cleared.');
  }
}

export const indexedDbService = new IndexedDbService();
