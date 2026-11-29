import {
  ConversationContext,
  ConversationIntent,
  ConversationTurn,
  CropPlan,
  Farm,
  FarmerProfile,
  Field,
  LanguageCode
} from '../../types';

export interface ActivePendingQuestion {
  type:
    | 'crop'
    | 'crop_recommendation_choice'
    | 'confirm_crop_area'
    | 'district'
    | 'irrigation'
    | 'variety'
    | 'add_field_details'
    | 'add_field_crop'
    | 'purchase_item'
    | 'purchase_quantity'
    | 'purchase_cost'
    | 'usage_product'
    | 'usage_field'
    | 'inventory_scope';
  data?: Record<string, any>;
}

/**
 * ConversationContextManager:
 * Tracks long-lived & turn-level conversation context cleanly so topic switches
 * never discard farm, field, crop, or pending transaction state.
 */
export class ConversationContextManager {
  public sessionId: string;
  public currentLanguage: LanguageCode;
  public history: ConversationTurn[] = [];

  // Active Farm Memory
  public farmerProfile: FarmerProfile | null = null;
  public activeFarm: Farm | null = null;
  public fields: Field[] = [];
  public activeField: Field | null = null;
  public activePlan: CropPlan | null = null;
  public lastTurnOffline = false;

  // Turn Context & Dialog Tracking
  public context: ConversationContext;
  public pendingQuestion: ActivePendingQuestion | null = null;
  public lastOperation: {
    type: 'purchase' | 'activity' | 'harvest' | 'sale' | 'farm' | 'field';
    id: string;
    originalQuantity?: number;
    description?: string;
  } | null = null;
  public currentIntent: ConversationIntent = 'unclear';
  public lastTopicCrop: string | null = null;
  public lastTopicItem: string | null = null;

  constructor(language: LanguageCode = 'en', state = 'Andhra Pradesh', district = 'Guntur') {
    this.sessionId = `kv-sess-${Date.now()}`;
    this.currentLanguage = language;
    this.context = this.createInitialContext(state, district);
  }

  public createInitialContext(state: string, district: string): ConversationContext {
    return {
      activeCrop: null,
      cropVariety: null,
      detectedProblem: null,
      symptomsConfirmed: [],
      symptomsDenied: [],
      state,
      district,
      season: 'Kharif',
      questionsAsked: [],
      pendingClarification: null,
      possibleRecordIds: [],
      turnCount: 0
    };
  }

  public resetSessionOnly(): void {
    this.sessionId = `kv-sess-${Date.now()}`;
    this.history = [];
    this.pendingQuestion = null;
    this.context = this.createInitialContext(
      this.activeFarm?.state || this.context.state,
      this.activeFarm?.district || this.context.district
    );
    // Preserve long-term farm & crop memory!
    if (this.activePlan) {
      this.context.activeCrop = this.activePlan.crop;
      this.context.cropVariety = this.activePlan.variety;
    } else if (this.activeField) {
      this.context.activeCrop = this.activeField.currentCrop;
    }
  }

  /**
   * Resolve anaphora / coreferences like "that crop", "both acres", "those seeds", "the other field"
   */
  public resolveFieldReference(textLower: string): Field | null {
    if (this.fields.length === 0) return null;

    // Explicit crop name in utterance matches specific field
    for (const f of this.fields) {
      if (f.currentCrop && textLower.includes(f.currentCrop.toLowerCase())) {
        return f;
      }
      if (f.name && textLower.includes(f.name.toLowerCase())) {
        return f;
      }
    }

    // "the other field" -> pick a field different from currently activeField
    if (textLower.includes('other field') || textLower.includes('another field') || textLower.includes('second field')) {
      const other = this.fields.find((f) => f.id !== this.activeField?.id);
      if (other) return other;
    }

    return this.activeField || this.fields[0];
  }

  public resolveCropReference(textLower: string): string | null {
    if (textLower.includes('that crop') || textLower.includes('this crop') || textLower.includes('same crop')) {
      return this.lastTopicCrop || this.context.activeCrop || this.activeField?.currentCrop || this.activePlan?.crop || null;
    }
    return this.context.activeCrop || this.activeField?.currentCrop || this.activePlan?.crop || null;
  }
}
