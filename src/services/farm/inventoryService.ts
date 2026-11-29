import { InputCategory, InventoryItem, InventoryTransaction } from '../../types';

/**
 * Persistent Inventory Ledger Engine:
 * Strictly enforces:
 * Closing stock = Opening stock + Purchases + Returns + Transfers in − Usage − Transfers out − Recorded losses
 */
export class InventoryService {
  public calculateClosingStock(item: Partial<InventoryItem>): number {
    const opening = Number(item.openingStock || 0);
    const purchased = Number(item.purchasedQuantity || 0);
    const returned = Number(item.returnedQuantity || 0);
    const transfersIn = Number(item.transfersInQuantity || 0);
    const used = Number(item.usedQuantity || 0);
    const transfersOut = Number(item.transfersOutQuantity ?? item.transferredQuantity ?? 0);
    const losses = Number(item.lossesQuantity || 0);

    const closing = opening + purchased + returned + transfersIn - used - transfersOut - losses;
    return Math.max(0, +closing.toFixed(2));
  }

  public createCanonicalInventoryId(itemName: string, unit: string): string {
    const cleanName = itemName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const cleanUnit = unit.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return `inv-${cleanName}-${cleanUnit}`;
  }

  public getDefaultThreshold(category: InputCategory, unit: string): number {
    if (category === 'seeds') return unit === 'kg' ? 1 : 2;
    if (category === 'fertilizer') return 10;
    if (category === 'pesticide') return 1;
    return 2;
  }

  public isLowStock(item: InventoryItem): boolean {
    const threshold = item.lowStockThreshold ?? this.getDefaultThreshold(item.category, item.unit);
    return item.recordedStock > 0 && item.recordedStock <= threshold;
  }

  public applyTransaction(
    existing: InventoryItem | undefined,
    tx: InventoryTransaction
  ): InventoryItem {
    const now = Date.now();
    const qty = Math.max(0, Number(tx.quantity || 0));

    const base: InventoryItem = existing
      ? {
          ...existing,
          openingStock: existing.openingStock || 0,
          purchasedQuantity: existing.purchasedQuantity || 0,
          usedQuantity: existing.usedQuantity || 0,
          returnedQuantity: existing.returnedQuantity || 0,
          transfersInQuantity: existing.transfersInQuantity || 0,
          transfersOutQuantity: existing.transfersOutQuantity ?? existing.transferredQuantity ?? 0,
          lossesQuantity: existing.lossesQuantity || 0
        }
      : {
          id: this.createCanonicalInventoryId(tx.itemName, tx.unit),
          itemName: tx.itemName,
          category: tx.category,
          unit: tx.unit,
          openingStock: 0,
          purchasedQuantity: 0,
          usedQuantity: 0,
          returnedQuantity: 0,
          transfersInQuantity: 0,
          transfersOutQuantity: 0,
          lossesQuantity: 0,
          recordedStock: 0,
          lowStockThreshold: this.getDefaultThreshold(tx.category, tx.unit),
          lastUpdated: now,
          updatedAt: now,
          version: 1,
          syncStatus: 'pending'
        };

    switch (tx.transactionType) {
      case 'purchase':
        base.purchasedQuantity = +(base.purchasedQuantity + qty).toFixed(2);
        break;
      case 'usage':
        base.usedQuantity = +(base.usedQuantity + qty).toFixed(2);
        break;
      case 'return':
        base.returnedQuantity = +((base.returnedQuantity || 0) + qty).toFixed(2);
        break;
      case 'transfer_in':
        base.transfersInQuantity = +((base.transfersInQuantity || 0) + qty).toFixed(2);
        break;
      case 'transfer_out':
        base.transfersOutQuantity = +((base.transfersOutQuantity || 0) + qty).toFixed(2);
        break;
      case 'loss':
        base.lossesQuantity = +((base.lossesQuantity || 0) + qty).toFixed(2);
        break;
      case 'adjustment': {
        // Adjust recorded stock to exact target quantity via openingStock or losses audit
        const current = this.calculateClosingStock(base);
        const diff = qty - current;
        if (diff >= 0) {
          base.openingStock = +((base.openingStock || 0) + diff).toFixed(2);
        } else {
          base.lossesQuantity = +((base.lossesQuantity || 0) + Math.abs(diff)).toFixed(2);
        }
        break;
      }
    }

    base.transferredQuantity = base.transfersOutQuantity;
    base.recordedStock = this.calculateClosingStock(base);
    base.lastUpdated = now;
    base.updatedAt = now;
    base.version = (base.version || 0) + 1;
    base.syncStatus = 'pending';

    return base;
  }
}

export const inventoryService = new InventoryService();
