// Kisan Voice Type Definitions

export type LanguageCode = 'te' | 'hi' | 'en' | 'ta' | 'kn' | 'mr' | 'bn' | 'gu' | 'pa' | 'or';

export interface LanguageInfo {
  code: LanguageCode;
  name: string;
  nativeName: string;
  speechCode: string; // e.g. 'te-IN', 'hi-IN', 'en-IN'
  onlineASR: boolean;
  offlineASR: boolean;
  onlineTTS: boolean;
  offlineTTS: boolean;
  agriTerminology: boolean;
  testedStatus: 'fully_tested' | 'beta_tested' | 'ready_for_testing' | 'planned';
  sampleQuestions: {
    text: string;
    translation: string;
    crop: string;
  }[];
}

export type ProblemCategory = 
  | 'disease' 
  | 'pest' 
  | 'irrigation' 
  | 'fertilizer' 
  | 'soil' 
  | 'weather' 
  | 'cultivation' 
  | 'harvest' 
  | 'post-harvest';

export interface AgriculturalRecord {
  id: string;
  crop: string;
  variety?: string;
  state: string; // e.g. "Andhra Pradesh", "Telangana", "Punjab", "All India"
  district?: string; // e.g. "Guntur", "Warangal", "All"
  season: 'Kharif' | 'Rabi' | 'Zaid' | 'All';
  category: ProblemCategory;
  problemName: {
    en: string;
    te: string;
    hi: string;
  };
  symptoms: {
    en: string[];
    te: string[];
    hi: string[];
  };
  causes: {
    en: string;
    te: string;
    hi: string;
  };
  diagnosticChecks: {
    en: string[];
    te: string[];
    hi: string[];
  };
  practicalPrecautions: {
    en: string[];
    te: string[];
    hi: string[];
  };
  guidance: {
    en: string;
    te: string;
    hi: string;
  };
  sourceOrg: string; // e.g. "ICAR-CICR Nagpur", "ANGRAU Lam Guntur", "PJTSAU Hyderabad"
  sourceUrl: string;
  publicationDate: string;
  lastVerifiedDate: string;
  confidence: 'confirmed' | 'probable' | 'requires_kvk_referral';
  packId: string;
  keywords: string[];
}

export interface ConversationTurn {
  id: string;
  speaker: 'farmer' | 'assistant' | 'system';
  text: string;
  language: LanguageCode;
  timestamp: number;
  retrievedEvidence?: AgriculturalRecord;
  isInterrupted?: boolean;
  isOffline?: boolean;
}

export interface ConversationContext {
  activeCrop: string | null;
  cropVariety: string | null;
  detectedProblem: string | null;
  symptomsConfirmed: string[];
  symptomsDenied: string[];
  state: string;
  district: string;
  season: string;
  questionsAsked: string[];
  pendingClarification: string | null;
  possibleRecordIds: string[];
  turnCount: number;
}

export type MasterConversationState =
  | 'IDLE'
  | 'INITIALIZING_AUDIO'
  | 'AUDIO_INITIALIZATION'   // alias kept for backward compat
  | 'LISTENING'
  | 'SPEECH_DETECTED'
  | 'FINALIZING_TRANSCRIPT'
  | 'PROCESSING'
  | 'UNDERSTANDING'
  | 'EXECUTING'
  | 'WAITING_FOR_CLARIFICATION'
  | 'WAITING_FOR_CONFIRMATION'
  | 'SPEAKING'
  | 'AUDIO_SETTLING'
  | 'OFFLINE'
  | 'SYNCING'
  | 'INTERRUPTED'
  | 'ERROR';

export type ConversationState =
  | 'idle'
  | 'requesting_permission'
  | 'initializing'
  | 'listening'
  | 'speech_detected'
  | 'transcribing'
  | 'processing'
  | 'understanding'
  | 'executing'
  | 'retrieving'
  | 'speaking'
  | 'audio_settling'
  | 'waiting_for_clarification'
  | 'waiting_for_confirmation'
  | 'interrupted'
  | 'muted'
  | 'offline_listening'
  | 'offline_processing'
  | 'offline_speaking'
  | 'synchronizing'
  | 'error'
  | 'ended';

export interface AudioState {
  masterState: MasterConversationState;
  isListening: boolean;
  isSpeaking: boolean;
  isSpeechPaused?: boolean;
  isProcessing: boolean;
  isMuted: boolean;
  speechDetected: boolean;
  stateLabel: ConversationState;
  errorMessage: string | null;
  audioLevel: number; // 0 to 100 for visualizer
  voiceInputAvailable?: boolean;
  voiceOutputAvailable?: boolean;
  sttStatusMessage?: string | null;
  ttsStatusMessage?: string | null;
  ttsStatus?: string | null;
  micLockConflict?: boolean;
}

export type SyncRecordStatus = 'local_only' | 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

export type GlobalSyncStatus =
  | 'online'
  | 'offline'
  | 'saving_locally'
  | 'saved_on_device'
  | 'pending_sync'
  | 'synchronizing'
  | 'synchronized'
  | 'sync_failed'
  | 'conflict_requires_attention';

export interface SyncableRecord {
  idempotencyKey?: string;
  syncStatus?: SyncRecordStatus;
  version?: number;
  updatedAt?: number;
  lastSyncedAt?: number;
  syncError?: string;
  conflictData?: any;
}

export interface PendingSyncOperation {
  id: string;
  idempotencyKey: string;
  entityType:
    | 'farmer_profile'
    | 'farm'
    | 'field'
    | 'crop_plan'
    | 'purchase'
    | 'activity'
    | 'inventory'
    | 'harvest'
    | 'sale'
    | 'crop_observation';
  operation: 'upsert' | 'delete';
  entityId: string;
  payload: any;
  status: SyncRecordStatus;
  retryCount: number;
  nextRetryAt: number;
  createdAt: number;
  updatedAt: number;
  lastError?: string;
  conflictReason?: string;
}

export interface SyncStateSummary {
  globalStatus: GlobalSyncStatus;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncTimestamp: number | null;
  isSyncing: boolean;
  lastError: string | null;
}

export interface KnowledgePack {
  id: string;
  title: {
    en: string;
    te: string;
    hi: string;
  };
  description: {
    en: string;
    te: string;
    hi: string;
  };
  region: string;
  states: string[];
  crops: string[];
  version: string;
  sizeBytes: number;
  recordCount: number;
  downloaded: boolean;
  downloadDate?: string;
  lastUpdated: string;
  records: AgriculturalRecord[];
}

export interface WeatherData {
  district: string;
  state: string;
  temperature: number;
  humidity: number;
  condition: string;
  conditionCode: number;
  windSpeed: number;
  precipitation: number;
  forecast: {
    day: string;
    tempMax: number;
    tempMin: number;
    rainProb: number;
    condition: string;
  }[];
  agriculturalAdvice: {
    en: string;
    te: string;
    hi: string;
  };
  retrievalTime: string;
  source: string;
}

export type ConnectivityStatus =
  | 'online'
  | 'connecting'
  | 'limited'
  | 'offline'
  | 'server_unavailable';

export interface ConnectivityState {
  status: ConnectivityStatus;
  isOnline: boolean;
  isChecking: boolean;
  lastChecked: string;
  apiServerReachable: boolean;
  internetReachable: boolean;
  statusLabel: string;
  statusDetails?: string;
}

export type ConversationIntent =
  | 'greeting'
  | 'presence'
  | 'identity'
  | 'help'
  | 'gratitude'
  | 'agricultural'
  | 'general_advice'
  | 'general'
  | 'clarification'
  | 'farm_registration'
  | 'field_registration'
  | 'crop_planning'
  | 'purchase_record'
  | 'activity_record'
  | 'inventory_query'
  | 'expense_query'
  | 'profit_loss_query'
  | 'weather_query'
  | 'harvest_record'
  | 'sale_record'
  | 'diary_query'
  | 'pending_work_query'
  | 'crop_progress_query'
  | 'stock_adjustment'
  | 'record_deletion'
  | 'transaction_confirm'
  | 'transaction_cancel'
  | 'plan_evaluation'
  | 'next_steps_query'
  | 'farm_summary_query'
  | 'farm_record_correction'
  | 'unclear';

// ==========================================
// FARM MANAGEMENT & INTELLIGENCE DATA MODELS
// ==========================================

export type LandUnit = 'acres' | 'hectares' | 'cents' | 'bigha' | 'guntha';

export type IrrigationSource = 
  | 'borewell' 
  | 'canal' 
  | 'drip' 
  | 'sprinkler' 
  | 'rainfed' 
  | 'well';

export type FarmingMethod = 
  | 'conventional' 
  | 'organic' 
  | 'natural' 
  | 'integrated';

export type InputCategory =
  | 'seeds'
  | 'fertilizer'
  | 'manure'
  | 'pesticide'
  | 'irrigation'
  | 'labour'
  | 'equipment'
  | 'fuel'
  | 'land_prep'
  | 'harvesting'
  | 'other';

export interface FarmerProfile extends SyncableRecord {
  id: string;
  name?: string;
  preferredLanguage: LanguageCode;
  state: string;
  district: string;
  village?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Farm extends SyncableRecord {
  id: string;
  name: string;
  totalArea: number;
  areaUnit: LandUnit;
  state: string;
  district: string;
  mandal?: string;
  village?: string;
  soilType?: string;
  irrigationSource: IrrigationSource;
  waterAvailability?: string;
  farmingMethod?: FarmingMethod;
  createdAt: number;
  updatedAt: number;
}

export interface Field extends SyncableRecord {
  id: string;
  farmId: string;
  name: string;
  area: number;
  areaUnit: LandUnit;
  currentCrop: string;
  cropVariety?: string;
  irrigationSource?: IrrigationSource;
  season: 'Kharif' | 'Rabi' | 'Zaid' | 'Annual';
  sowingDate?: string;
  soilType?: string;
  createdAt: number;
}

export interface CropPlanInputRequirement {
  category: InputCategory;
  name: string;
  quantityPerAcre: number;
  totalEstimated: number;
  unit: string;
  timing: string;
  notes?: string;
}

export interface CropPlanStage {
  stageNumber: number;
  name: { en: string; te: string; hi: string };
  daysFromSowing: string; // e.g. "0-15", "15-40", "40-75"
  milestones: { en: string[]; te: string[]; hi: string[] };
  tasks: { en: string[]; te: string[]; hi: string[] };
  status: 'completed' | 'in_progress' | 'pending' | 'overdue';
}

export interface CropPlan extends SyncableRecord {
  id: string;
  farmId: string;
  fieldId?: string;
  crop: string;
  variety: string;
  area: number;
  areaUnit: LandUnit;
  season: string;
  sowingDate: string;
  expectedHarvestDate: string;
  seedRequirement: {
    ratePerAcre: number;
    totalRequired: number;
    unit: string;
    treatment: { en: string; te: string; hi: string };
  };
  plannedInputs: CropPlanInputRequirement[];
  stages: CropPlanStage[];
  estimatedExpenses: {
    seeds: number;
    fertilizers: number;
    cropProtection: number;
    labour: number;
    other: number;
    total: number;
  };
  sourceOrg: string;
  sourceUrl?: string;
  createdAt: number;
}

export interface FarmPurchase extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  crop: string;
  fieldId?: string;
  itemName: string;
  category: InputCategory;
  variety?: string;
  quantity: number;
  unit: string;
  price: number;
  totalCost: number;
  seller?: string;
  notes?: string;
}

export interface FarmActivity extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  crop: string;
  fieldId?: string;
  activityType:
    | 'sowing'
    | 'fertilizer_application'
    | 'irrigation'
    | 'spraying'
    | 'weeding'
    | 'labour'
    | 'harvesting'
    | 'land_prep'
    | 'observation'
    | 'other';
  productName?: string;
  quantity?: number;
  unit?: string;
  areaCovered?: number;
  cost?: number;
  labourCount?: number;
  observations?: string;
  notes?: string;
}

export interface CropObservation extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  crop: string;
  fieldId?: string;
  symptom: string;
  diagnosis?: string;
  severity?: 'low' | 'medium' | 'high';
  notes?: string;
}

export interface InventoryItem extends SyncableRecord {
  id: string;
  itemName: string;
  category: InputCategory;
  unit: string;
  openingStock?: number;
  plannedQuantity?: number;
  purchasedQuantity: number;
  usedQuantity: number;
  returnedQuantity?: number;
  transfersInQuantity?: number;
  transfersOutQuantity?: number;
  transferredQuantity?: number;
  lossesQuantity?: number;
  recordedStock: number;
  lowStockThreshold?: number;
  lastUpdated: number;
}

export interface InventoryTransaction extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  itemName: string;
  category: InputCategory;
  transactionType: 'purchase' | 'usage' | 'return' | 'transfer_in' | 'transfer_out' | 'loss' | 'adjustment';
  quantity: number;
  unit: string;
  cost?: number;
  refId?: string;
  fieldId?: string;
  notes?: string;
}

export interface HarvestRecord extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  crop: string;
  fieldId?: string;
  quantityKg: number;
  qualityGrade?: string;
  notes?: string;
}

export interface CropSaleRecord extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  crop: string;
  quantityKg: number;
  pricePerKg: number;
  totalRevenue: number;
  buyer?: string;
  notes?: string;
}

export interface PendingTransaction {
  id: string;
  type: 'purchase' | 'usage' | 'harvest' | 'sale' | 'labour' | 'irrigation';
  item?: string;
  category?: InputCategory;
  crop?: string;
  fieldId?: string;
  quantity?: number;
  unit?: string;
  price?: number;
  totalCost?: number;
  activityType?: string;
  missingSlot?: 'item' | 'quantity' | 'cost' | 'crop' | 'field' | 'confirmation';
  confirmationText?: string;
  idempotencyKey?: string;
  timestamp: number;
}

export interface FarmExpense extends SyncableRecord {
  id: string;
  date: string;
  timestamp: number;
  category: InputCategory;
  amount: number;
  crop?: string;
  fieldId?: string;
  description: string;
  refPurchaseId?: string;
  refActivityId?: string;
}

export interface PlanVsActualEvaluation {
  crop: string;
  area: number;
  areaUnit: string;
  plannedSeedQty: number;
  purchasedSeedQty: number;
  seedStatus: 'fully_purchased' | 'partially_purchased' | 'not_purchased';
  plannedFertilizerDoseTotal: number;
  actualFertilizerApplied: number;
  fertilizerStockRemaining: number;
  fertilizerStatus: string;
  budgetEstimated: number;
  actualSpent: number;
  budgetStatus: string;
  completedActivitiesCount: number;
  pendingActivitiesCount: number;
  currentCropStage: string;
  summaryMessage: { en: string; te: string; hi: string };
}

export interface FarmSummary {
  totalLandAcres: number;
  activeFarmsCount: number;
  activeFieldsCount: number;
  cropsPlanted: string[];
  totalExpenditure: number;
  totalRevenue: number;
  profitLoss: number;
  expenseByCategory: Record<string, number>;
  inventoryStock: {
    id?: string;
    itemName: string;
    category: string;
    openingStock: number;
    purchasedQuantity: number;
    usedQuantity: number;
    returnedQuantity: number;
    transfersInQuantity: number;
    transfersOutQuantity: number;
    lossesQuantity: number;
    recordedStock: number;
    unit: string;
    isLowStock?: boolean;
  }[];
  lowStockItems: string[];
  recentActivities: FarmActivity[];
  recentPurchases: FarmPurchase[];
  harvests: HarvestRecord[];
  sales: CropSaleRecord[];
  upcomingPlannedTasks: {
    crop: string;
    task: string;
    stage: string;
  }[];
  evaluations: PlanVsActualEvaluation[];
  pendingSyncCount: number;
  lastSyncTimestamp: number | null;
}


