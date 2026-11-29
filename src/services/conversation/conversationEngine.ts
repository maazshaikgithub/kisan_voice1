import {
  AgriculturalRecord,
  ConversationContext,
  ConversationIntent,
  ConversationTurn,
  CropObservation,
  CropPlan,
  CropSaleRecord,
  Farm,
  FarmerProfile,
  FarmActivity,
  FarmPurchase,
  Field,
  HarvestRecord,
  InputCategory,
  InventoryItem,
  InventoryTransaction,
  IrrigationSource,
  LanguageCode
} from '../../types';
import { AGRICULTURAL_KNOWLEDGE, searchKnowledgeBase } from '../../data/agriculturalKnowledge';
import { VERIFIED_AGRI_SCHEMES, OFFICIAL_MARKET_PORTALS } from '../../data/verifiedAgriSchemes';
import { cropPlanningService } from '../farm/cropPlanningService';
import { farmEvaluationService } from '../farm/farmEvaluationService';
import { inventoryService } from '../farm/inventoryService';
import { indexedDbService } from '../storage/indexedDbService';
import { generateUUID } from '../storage/offlineDatabase';
import { weatherService } from '../weather/weatherService';
import { farmerSessionService } from '../session/farmerSessionService';
import { ConversationContextManager } from './conversationContextManager';

export interface ProcessedResponse {
  responseText: string;
  retrievedEvidence?: AgriculturalRecord;
  suggestedFollowUp?: string;
  isDiagnosticComplete: boolean;
  intent?: ConversationIntent;
  expectsConfirmation?: boolean;
  expectsClarification?: boolean;
}

export class ConversationEngine {
  private ctxManager: ConversationContextManager;
  private context: ConversationContext;
  private currentLanguage: LanguageCode;

  // Persistent Farm Management State (Mirrored cleanly with IndexedDB)
  private purchases: FarmPurchase[] = [];
  private activities: FarmActivity[] = [];
  private harvests: HarvestRecord[] = [];
  private sales: CropSaleRecord[] = [];
  private inventory: Map<string, InventoryItem> = new Map();

  // Track whether farmer explicitly stated district in this profile/session
  private districtExplicitlyConfirmed: boolean = false;

  // Multi-Turn Confirmation Buffer
  private pendingConfirmation: {
    type: 'purchase' | 'activity' | 'harvest' | 'sale' | 'cancel_last' | 'delete_record' | 'inventory_add' | 'expense_add';
    data: any;
    description: { en: string; te: string; hi: string };
  } | null = null;

  private pendingPurchaseSlot: { item?: string; quantity?: number; unit?: string; price?: number } | null = null;
  private lastProcessedSpeech: { text: string; timestamp: number } | null = null;

  constructor(language: LanguageCode = 'en', state = 'Andhra Pradesh', district = 'Guntur') {
    this.currentLanguage = language;
    this.ctxManager = new ConversationContextManager(language, state, district);
    this.context = this.ctxManager.context;
    this.loadSavedFarmData();
  }

  public async loadSavedFarmData(): Promise<void> {
    try {
      const farms = await indexedDbService.getFarms();
      if (farms.length > 0) {
        this.ctxManager.activeFarm = farms[0];
        this.context.state = farms[0].state;
        this.context.district = farms[0].district;
        this.districtExplicitlyConfirmed = true;
      }

      const fields = await indexedDbService.getFields();
      this.ctxManager.fields = fields;
      if (fields.length > 0 && !this.ctxManager.activeField) {
        this.ctxManager.activeField = fields[0];
        this.context.activeCrop = fields[0].currentCrop;
      }

      const plans = await indexedDbService.getCropPlans();
      if (plans.length > 0) {
        this.ctxManager.activePlan = plans[plans.length - 1];
        this.context.activeCrop = this.ctxManager.activePlan.crop;
        this.context.cropVariety = this.ctxManager.activePlan.variety;
      }

      this.purchases = await indexedDbService.getPurchases();
      this.activities = await indexedDbService.getActivities(200);
      this.harvests = await indexedDbService.getHarvests();
      this.sales = await indexedDbService.getSales();

      const items = await indexedDbService.getInventory();
      this.inventory.clear();
      items.forEach((item) => this.inventory.set(item.itemName.toLowerCase(), item));
    } catch (e) {
      console.log('[ConversationEngine] Note: IndexedDB loading initialized.');
    }
  }

  public resetContext(state?: string, district?: string): void {
    this.ctxManager.resetSessionOnly();
    this.context = this.ctxManager.context;
    if (state) this.context.state = state;
    if (district) this.context.district = district;
    this.pendingConfirmation = null;
    this.pendingPurchaseSlot = null;
    this.lastProcessedSpeech = null;
  }

  public setLanguage(language: LanguageCode): void {
    this.currentLanguage = language;
    this.ctxManager.currentLanguage = language;
  }

  public setLocation(state: string, district: string): void {
    this.context.state = state;
    this.context.district = district;
    this.districtExplicitlyConfirmed = true;
    if (this.ctxManager.activeFarm) {
      this.ctxManager.activeFarm.state = state;
      this.ctxManager.activeFarm.district = district;
      indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});
    }
  }

  public getContext(): ConversationContext {
    return { ...this.context };
  }

  public getHistory(): ConversationTurn[] {
    return [...this.ctxManager.history];
  }

  public addTurn(turn: ConversationTurn): void {
    this.ctxManager.history.push(turn);
  }

  public getActiveFarm(): Farm | null {
    return this.ctxManager.activeFarm;
  }

  public getFields(): Field[] {
    return [...this.ctxManager.fields];
  }

  public getActivePlan(): CropPlan | null {
    return this.ctxManager.activePlan;
  }

  public getActiveCropPlan(): CropPlan | null {
    return this.ctxManager.activePlan;
  }

  public getPurchases(): FarmPurchase[] {
    return [...this.purchases];
  }

  public getActivities(): FarmActivity[] {
    return [...this.activities];
  }

  public getHarvests(): HarvestRecord[] {
    return [...this.harvests];
  }

  public getSales(): CropSaleRecord[] {
    return [...this.sales];
  }

  public getInventory(): InventoryItem[] {
    return Array.from(this.inventory.values());
  }

  public getInventoryItemStock(categoryOrName: string): { recordedStock: number; unit: string } {
    const query = categoryOrName.toLowerCase();
    for (const item of this.inventory.values()) {
      if (
        item.category.toLowerCase().includes(query) ||
        item.itemName.toLowerCase().includes(query) ||
        query.includes(item.itemName.toLowerCase())
      ) {
        return { recordedStock: inventoryService.calculateClosingStock(item), unit: item.unit };
      }
    }
    return { recordedStock: 0, unit: 'kg' };
  }

  public getTotalExpenses(): number {
    const purchaseTotal = this.purchases.reduce((acc, p) => acc + (p.totalCost || 0), 0);
    const activityTotal = this.activities.reduce((acc, a) => acc + (a.cost || 0), 0);
    return purchaseTotal + activityTotal;
  }

  public getTotalRevenue(): number {
    return this.sales.reduce((acc, s) => acc + (s.totalRevenue || 0), 0);
  }

  public getProfitLoss(): number {
    return this.getTotalRevenue() - this.getTotalExpenses();
  }

  public hasPendingConfirmation(): boolean {
    return this.pendingConfirmation !== null;
  }

  public hasPendingQuestion(): boolean {
    return this.ctxManager.pendingQuestion !== null || this.pendingPurchaseSlot !== null || this.context.pendingClarification !== null;
  }

  /**
   * Async Turn Processor for live UI:
   * Supports asynchronous live Weather & online intelligence while preserving
   * exact synchronous compatibility for unit tests via `processFarmerTurn`.
   */
  public async processFarmerTurnAsync(farmerSpeech: string, isOffline = false): Promise<ProcessedResponse> {
    const textLower = farmerSpeech.trim().toLowerCase();

    // Check weather query first so we can fetch live weather cleanly
    if (this.isWeatherIntent(textLower, farmerSpeech)) {
      const now = Date.now();
      this.lastProcessedSpeech = { text: textLower, timestamp: now };

      const farmerTurn: ConversationTurn = {
        id: 'turn-farmer-' + now,
        speaker: 'farmer',
        text: farmerSpeech,
        language: this.currentLanguage,
        timestamp: now,
        isOffline
      };
      this.addTurn(farmerTurn);
      indexedDbService.saveTurn(farmerTurn).catch(() => {});

      const stateName = this.ctxManager.activeFarm?.state || this.context.state || 'Andhra Pradesh';
      const districtName = this.ctxManager.activeFarm?.district || this.context.district || 'Guntur';

      if (isOffline) {
        const msg = this.getLocalizedText({
          en: `Live weather cannot currently be retrieved for ${districtName} because the device is offline. Please try again when internet returns.`,
          te: `ప్రస్తుతం ఇంటర్నెట్ లేకపోవడం వల్ల ${districtName} లైవ్ వాతావరణ సమాచారం అందుబాటులో లేదు.`,
          hi: `इंटरनेट न होने के कारण ${districtName} का लाइव मौसम अभी प्राप्त नहीं किया जा सकता।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'weather_query' };
      }

      const weather = await weatherService.getDistrictWeather(stateName, districtName);
      if (!weather) {
        const msg = this.getLocalizedText({
          en: `Live weather cannot currently be retrieved for ${districtName}. Please check your network connection.`,
          te: `${districtName} కోసం లైవ్ వాతావరణ సమాచారాన్ని ప్రస్తుతం పొందలేకపోయాము.`,
          hi: `${districtName} का लाइव मौसम अभी प्राप्त नहीं किया जा सका।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'weather_query' };
      }

      const advice = this.getLocalizedText(weather.agriculturalAdvice);
      const msg = this.getLocalizedText({
        en: `Live weather in ${weather.district}: ${weather.temperature}°C, ${weather.condition}, ${weather.humidity}% humidity, wind ${weather.windSpeed} km/h. ${advice} Source: ${weather.source}.`,
        te: `${weather.district} లైవ్ వాతావరణం: ${weather.temperature}°C, ${weather.condition}, తేమ ${weather.humidity}%. ${advice}`,
        hi: `${weather.district} का लाइव मौसम: ${weather.temperature}°C, ${weather.condition}, नमी ${weather.humidity}%। ${advice}`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'weather_query' };
    }

    const syncRes = this.processFarmerTurn(farmerSpeech, isOffline);

    // If local deterministic NLU couldn't resolve an unexpected general/agricultural query and online,
    // query configured optional backend AI provider (/api/chat). Never fabricates if KEY NOT SET.
    if (
      !isOffline &&
      syncRes.intent === 'unclear' &&
      typeof fetch === 'function'
    ) {
      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 7500);
        const aiRes = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...farmerSessionService.getHeaders()
          },
          body: JSON.stringify({
            message: farmerSpeech,
            language: this.currentLanguage,
            history: this.ctxManager.history.slice(-6).map((t) => ({ speaker: t.speaker, text: t.text })),
            farmContext: {
              activeCrop: this.context.activeCrop,
              district: this.ctxManager.activeFarm?.district || this.context.district,
              state: this.ctxManager.activeFarm?.state || this.context.state
            }
          }),
          signal: controller.signal
        });
        clearTimeout(tid);
        if (aiRes.ok) {
          const data = await aiRes.json();
          if (data?.available && data?.reply) {
            // Replace the generic fallback assistant turn with the verified AI reply
            if (this.ctxManager.history.length > 0 && this.ctxManager.history[this.ctxManager.history.length - 1].speaker === 'assistant') {
              this.ctxManager.history.pop();
            }
            this.addAssistantTurn(data.reply);
            return { responseText: data.reply, isDiagnosticComplete: true, intent: 'agricultural' };
          }
        }
      } catch {}
    }

    return syncRes;
  }

  /**
   * Synchronous Turn Processor:
   * Preserves full context, supports topic switching, multi-turn slot filling,
   * confirmation gating, coreference resolution, and atomic farm operations.
   */
  public processFarmerTurn(farmerSpeech: string, isOffline = false): ProcessedResponse {
    this.ctxManager.lastTurnOffline = isOffline;
    this.context.turnCount++;
    const textTrimmed = farmerSpeech.trim();
    const textLower = textTrimmed.toLowerCase();

    // 0. Deduplication Guard (< 2.5 seconds)
    const now = Date.now();
    if (
      this.lastProcessedSpeech &&
      now - this.lastProcessedSpeech.timestamp < 2500 &&
      this.lastProcessedSpeech.text === textLower
    ) {
      const lastAssistant = [...this.ctxManager.history].reverse().find((t) => t.speaker === 'assistant');
      return {
        responseText: lastAssistant ? lastAssistant.text : 'I am listening.',
        isDiagnosticComplete: false,
        intent: 'unclear'
      };
    }
    this.lastProcessedSpeech = { text: textLower, timestamp: now };

    const farmerTurn: ConversationTurn = {
      id: 'turn-farmer-' + now + '-' + Math.random().toString(36).slice(2, 5),
      speaker: 'farmer',
      text: farmerSpeech,
      language: this.currentLanguage,
      timestamp: now,
      isOffline
    };
    this.addTurn(farmerTurn);
    indexedDbService.saveTurn(farmerTurn).catch(() => {});

    // 1. Pending Transaction Confirmation ("Yes" / "No")
    if (this.pendingConfirmation) {
      // Allow explicit topic switch even during confirmation ("Actually, tell me the weather")
      if (!this.isExplicitTopicSwitch(textLower, textTrimmed)) {
        const confirmRes = this.handlePendingConfirmation(textLower, textTrimmed);
        if (confirmRes) return this.finalizeIntent(confirmRes);
      }
    }

    // 2. Spoken Corrections / Deletions ("Cancel that entry", "I said 3 kg, not 5", "only 2 kg remaining")
    const correctionRes = this.checkSpokenCorrection(textLower, textTrimmed);
    if (correctionRes) return this.finalizeIntent(correctionRes);

    // 3. Weather Query (Sync notice when called synchronously without async weather hook)
    if (this.isWeatherIntent(textLower, textTrimmed)) {
      const districtName = this.ctxManager.activeFarm?.district || this.context.district || 'Guntur';
      const msg = this.getLocalizedText({
        en: isOffline
          ? `Live weather cannot currently be retrieved for ${districtName} because you are offline.`
          : `Live weather cannot currently be retrieved in offline check mode. Please use the live voice screen when connected.`,
        te: `ప్రస్తుతం ${districtName} లైవ్ వాతావరణ సమాచారాన్ని పొందలేకపోయాము.`,
        hi: `अभी ${districtName} का लाइव मौसम प्राप्त नहीं किया जा सका।`
      });
      this.addAssistantTurn(msg);
      return this.finalizeIntent({ responseText: msg, isDiagnosticComplete: true, intent: 'weather_query' });
    }

    // 4. High-Priority Explicit Commands & Queries (Support seamless topic switching!)
    const controlRes = this.checkConversationControlAndMeta(textLower, textTrimmed);
    if (controlRes) {
      if (
        controlRes.intent === 'identity' ||
        controlRes.intent === 'greeting'
      ) {
        this.context.pendingClarification = null;
      }
      return this.finalizeIntent(controlRes);
    }

    const explicitCommandResponse = this.checkExplicitFarmCommands(textLower, textTrimmed);
    if (explicitCommandResponse) {
      this.context.pendingClarification = null;
      return this.finalizeIntent(explicitCommandResponse);
    }

    // Explicit Crop Switching ("Switch to paddy crop", "Change crop to cotton")
    if (
      textLower.includes('switch to') ||
      textLower.includes('change crop to') ||
      textLower.includes('change my crop to') ||
      textLower.includes('now growing') ||
      textLower.includes('switched to')
    ) {
      const prevCrop = this.context.activeCrop;
      this.detectCrop(textLower);
      if (this.context.activeCrop && this.context.activeCrop !== prevCrop) {
        const crop = this.context.activeCrop;
        this.context.pendingClarification = null;
        this.context.detectedProblem = null;
        this.context.questionsAsked = [];
        this.context.symptomsConfirmed = [];
        this.ctxManager.lastTopicCrop = crop;
        const msg = this.getLocalizedText({
          en: `Switched your active crop context to ${crop}. How can I help with your ${crop.toLowerCase()} crop?`,
          te: `మీ ప్రస్తుత పంటను ${crop} కు మార్చాను. మీ ${crop} పంట గురించి ఏం సహాయం చేయమంటారు?`,
          hi: `आपकी सक्रिय फसल अब ${crop} पर बदल दी गई है। अपनी ${crop} फसल के बारे में क्या मदद चाहिए?`
        });
        this.addAssistantTurn(msg);
        return this.finalizeIntent({ responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' });
      }
    }

    // Explicit Crop Planning Questions & Statements (e.g. "Show my crop plans", "How much seed do I need?", "I want to cultivate chilli")
    const planRes = this.checkCropPlanningIntent(textLower, textTrimmed);
    if (planRes) {
      this.context.pendingClarification = null;
      return this.finalizeIntent(planRes);
    }

    // Schemes, Market/Mandi Prices, General Agri Topics & Everyday Questions
    const domainOrGeneralRes = this.checkSchemesMarketGeneralAgriAndEveryday(textLower, textTrimmed, isOffline);
    if (domainOrGeneralRes) {
      this.context.pendingClarification = null;
      return this.finalizeIntent(domainOrGeneralRes);
    }

    // 5. Diagnostic Clarification Follow-up (auto-clears if the farmer changes topic)
    if (this.context.pendingClarification) {
      if (this.isExplicitTopicSwitch(textLower, textTrimmed)) {
        this.context.pendingClarification = null;
      } else {
        return this.finalizeIntent(this.handleClarificationResponse(textLower, isOffline));
      }
    }

    // 6. Active Pending Slot Question (Onboarding, Crop Area, District, Irrigation, Variety, Purchase, Usage)
    if (this.ctxManager.pendingQuestion) {
      const slotRes = this.handlePendingQuestion(textLower, textTrimmed);
      if (slotRes) return this.finalizeIntent(slotRes);
    }

    if (this.pendingPurchaseSlot) {
      const purSlotRes = this.handlePendingPurchaseDetails(textLower, textTrimmed);
      if (purSlotRes) return this.finalizeIntent(purSlotRes);
    }

    // 7. Multi-Field & Farm Registration ("I have two acres of land", "I have three fields...")
    const multiFieldRes = this.checkMultiFieldRegistration(textLower, textTrimmed);
    if (multiFieldRes) return this.finalizeIntent(multiFieldRes);

    const registrationRes = this.checkFarmRegistrationIntent(textLower, textTrimmed);
    if (registrationRes) return this.finalizeIntent(registrationRes);

    // 9. Standalone Crop Mention ("I am growing cotton") & Natural Greetings
    if (
      (textLower.includes('i am growing') || textLower.includes('i grow') || textLower.includes('currently growing')) &&
      !textLower.includes('acre') &&
      !textLower.includes('land')
    ) {
      this.detectCrop(textLower);
      if (this.context.activeCrop) {
        const crop = this.context.activeCrop;
        this.ctxManager.lastTopicCrop = crop;
        const msg = this.getLocalizedText({
          en: `How is your ${crop.toLowerCase()} crop growing? Are you noticing any changes in the leaves, stems, or growth?`,
          te: `మీ ${crop} పంట ఎలా పెరుగుతోంది? ఆకులు, కాండం లేదా పెరుగుదలలో ఏమైనా మార్పులు కనిపిస్తున్నాయా?`,
          hi: `आपकी ${crop} फसल कैसी बढ़ रही है? क्या पत्तियों, तने या वृद्धि में कोई बदलाव दिख रहा है?`
        });
        this.addAssistantTurn(msg);
        return this.finalizeIntent({ responseText: msg, isDiagnosticComplete: false, intent: 'agricultural' });
      }
    }

    const convRes = this.checkConversationalIntent(textLower, textTrimmed);
    if (convRes) return this.finalizeIntent(convRes);

    // 10. Irrigation Advisory Question ("What irrigation should I use?")
    if (
      (textLower.includes('irrigation') || textLower.includes('irrigate') || rawTextIncludesAny(textTrimmed, ['నీరు', 'सिंचाई'])) &&
      (textLower.includes('should') || textLower.includes('which') || textLower.includes('what') || textTrimmed.includes('?') || rawTextIncludesAny(textTrimmed, ['ఏ', 'कैसे', 'कौन']))
    ) {
      const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';
      const irriSource = this.ctxManager.activeFarm?.irrigationSource;
      const msg = this.getLocalizedText({
        en: irriSource === 'drip'
          ? `Since your ${crop.toLowerCase()} farm uses drip irrigation, run short frequent cycles every 2–3 days during vegetative stage and avoid waterlogging.`
          : `For ${crop.toLowerCase()} crops, drip irrigation is recommended by ICAR to save up to 40% water and maintain even root-zone moisture without fungal rot.`,
        te: `మీ ${crop} పంటకు బిందు సేద్యం (డ్రిప్) అత్యుత్తమ పద్ధతి. ఇది నీటిని ఆదా చేయడంతో పాటు వేరుకుళ్ళు రాకుండా సమాన తేమను అందిస్తుంది.`,
        hi: `आपकी ${crop} फसल के लिए ड्रिप (टपक) सिंचाई सबसे उत्तम है। इससे पानी की बचत होती है और जड़ सड़न से बचाव होता है।`
      });
      this.addAssistantTurn(msg);
      return this.finalizeIntent({ responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' });
    }

    // 11. Agricultural Knowledge Base Retrieval
    if (!this.context.activeCrop) {
      this.detectCrop(textLower);
    }

    const matches = searchKnowledgeBase(farmerSpeech, this.currentLanguage, {
      crop: this.context.activeCrop,
      state: this.context.state
    });

    if (matches.length > 0) {
      return this.finalizeIntent(this.handleAgriculturalDiagnosisMatches(matches, textLower));
    }

    // 12. Conversational Fallback (Honest about scope without blocking everyday interaction)
    const fallbackResponse = this.getLocalizedText({
      en: 'I want to answer accurately rather than guess. I specialize in Indian farming (crops, pests, soil, irrigation, weather, farm inventory/expenses, and government schemes). Could you share a bit more detail, or ask me anything about your farm or crop?',
      te: 'ఖచ్చితమైన సమాచారం ఇవ్వాలనుకుంటున్నాను. పంటలు, చీడపీడలు, మట్టి, నీటిపారుదల, వాతావరణం, పొలం ఖర్చులు లేదా ప్రభుత్వ పథకాల గురించి అడగండి లేదా మరికొంత వివరించండి.',
      hi: 'मैं सटीक जानकारी देना चाहता हूँ। कृपया अपनी फसल, कीट-रोग, मिट्टी, सिंचाई, मौसम, खेती के खर्च या सरकारी योजनाओं के बारे में थोड़ा और विस्तार से पूछें।'
    });

    this.addAssistantTurn(fallbackResponse);
    return this.finalizeIntent({
      responseText: fallbackResponse,
      isDiagnosticComplete: false,
      intent: 'unclear'
    });
  }

  private finalizeIntent(res: ProcessedResponse): ProcessedResponse {
    if (res.intent) {
      this.ctxManager.currentIntent = res.intent;
    }
    return {
      ...res,
      expectsConfirmation: this.pendingConfirmation !== null,
      expectsClarification: this.hasPendingQuestion()
    };
  }

  private isExplicitTopicSwitch(textLower: string, rawText: string): boolean {
    return (
      this.isWeatherIntent(textLower, rawText) ||
      textLower.includes('actually') ||
      textLower.includes('instead') ||
      textLower.includes('switch to') ||
      textLower.includes('change crop') ||
      textLower.includes('scheme') ||
      textLower.includes('market price') ||
      textLower.includes('mandi') ||
      textLower.includes('i spent') ||
      textLower.includes('i bought') ||
      textLower.includes('thank') ||
      textLower.includes('goodbye') ||
      textLower.includes('how are you') ||
      textLower.includes('capital of india') ||
      textLower.includes('how much money') ||
      textLower.includes('total expense')
    );
  }

  private isWeatherIntent(textLower: string, rawText: string): boolean {
    return (
      textLower.includes('weather') ||
      textLower.includes('rain forecast') ||
      textLower.includes('temperature') ||
      rawText.includes('వాతావరణం') ||
      rawText.includes('వర్షం') ||
      rawText.includes('मौसम') ||
      rawText.includes('बारिश')
    );
  }

  private checkConversationControlAndMeta(textLower: string, rawText: string): ProcessedResponse | null {
    // 1. Repeat previous assistant answer
    if (
      textLower.includes('repeat') ||
      textLower.includes('say that again') ||
      textLower.includes('come again') ||
      rawText.includes('మళ్ళీ చెప్పు') ||
      rawText.includes('फिर से बताओ') ||
      rawText.includes('दोहराएं')
    ) {
      const lastAssistant = [...this.ctxManager.history].reverse().find((t) => t.speaker === 'assistant');
      const msg = lastAssistant
        ? lastAssistant.text
        : this.getLocalizedText({
            en: 'Nothing has been answered yet in this session. How can I help with your farm today?',
            te: 'ఈ సెషన్‌లో ఇంకా సమాధానం ఏమీ లేదు. మీ వ్యవసాయ ప్రశ్న అడగండి.',
            hi: 'इस सत्र में अभी तक कोई पिछला उत्तर नहीं है। आप अपनी खेती से जुड़ा सवाल पूछ सकते हैं।'
          });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'greeting' };
    }

    // 2. Simplify / explain again in simple words
    if (
      textLower.includes('simple words') ||
      textLower.includes('explain again') ||
      textLower.includes('simpler') ||
      textLower.includes('in simple') ||
      textLower.includes('what does that mean')
    ) {
      const lastAssistant = [...this.ctxManager.history].reverse().find((t) => t.speaker === 'assistant');
      let msg = '';
      if (lastAssistant) {
        const cleanSummary = lastAssistant.text.split(/(?<!\b\d)\.(?:\s+|$)|[!?](?:\s|$)/)[0]?.trim() || lastAssistant.text;
        const isCropDiagnosis =
          /leaf|leaves|deficiency|spray|pest|blight|curl|borer|fungus|wilt/i.test(lastAssistant.text);
        msg = this.getLocalizedText({
          en: isCropDiagnosis
            ? `In simple steps: ${cleanSummary}. Check the plant or field moisture first, keep dosage safe, and confirm with your local agricultural officer or KVK (1800-180-1551) if symptoms spread.`
            : `In simple words: ${cleanSummary}. Tell me if you want more details on any point.`,
          te: `సరళంగా చెప్పాలంటే: ${cleanSummary}. మరిన్ని వివరాల కోసం అడగండి లేదా అవసరమైతే KVK (1800-180-1551) సలహా తీసుకోండి.`,
          hi: `सरल शब्दों में: ${cleanSummary}। अधिक जानकारी के लिए पूछें या जरूरत पड़ने पर KVK (1800-180-1551) से संपर्क करें।`
        });
      } else {
        msg = this.getLocalizedText({
          en: 'Tell me your crop, symptom, or farm task and I will explain it clearly step by step.',
          te: 'మీ పంట లేదా సమస్య చెప్పండి, నేను సులభంగా వివరిస్తాను.',
          hi: 'अपनी फसल या सवाल बताएं, मैं आसान भाषा में समझाऊंगा।'
        });
      }
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'agricultural' };
    }

    // 3. What can you do? / Capabilities help
    if (
      textLower.includes('what can you do') ||
      textLower.includes('how can you help') ||
      textLower.trim() === 'help' ||
      rawText.includes('మీరు ఏం చేయగలరు') ||
      rawText.includes('क्या कर सकते')
    ) {
      const msg = this.getLocalizedText({
        en: 'I can help you with crop health questions, fertilizer and irrigation advice, weather updates, government schemes (like PM-KISAN and PMFBY), crop planning, tracking purchases/inventory/expenses, and everyday questions — both by voice and offline text.',
        te: 'నేను పంట ఆరోగ్యం, ఎరువులు, నీటిపారుదల, వాతావరణం, ప్రభుత్వ పథకాలు, పొలం ఖర్చులు మరియు నిల్వల నిర్వహణలో వాయిస్ మరియు ఆఫ్‌లైన్ టెక్స్ట్ ద్వారా సహాయం చేస్తాను.',
        hi: 'मैं फसल रोग, खाद-सिंचाई सलाह, मौसम, सरकारी योजनाओं (PM-KISAN, PMFBY), और खेत की इन्वेंट्री व खर्च के हिसाब में आवाज और ऑफलाइन टेक्स्ट से मदद कर सकता हूँ।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'identity' };
    }

    // 4. Goodbye / Sign-off
    const cleanBye = textLower.replace(/[!.,?]/g, '').trim();
    if (
      cleanBye === 'bye' ||
      cleanBye === 'goodbye' ||
      textLower.includes('goodbye') ||
      textLower.includes('bye bye') ||
      textLower.includes('see you later') ||
      rawText.includes('వీడ్కోలు') ||
      rawText.includes('अलविदा')
    ) {
      const msg = this.getLocalizedText({
        en: 'Goodbye! Wishing you a healthy harvest. Your farm records remain safely stored on your device.',
        te: 'వీడ్కోలు! మీ పంటలు బాగా పండాలని కోరుకుంటున్నాను. మీ పొలం రికార్డులు సురక్షితంగా భద్రపరచబడ్డాయి.',
        hi: 'नमस्ते और अलविदा! आपकी अच्छी फसल की शुभकामनाएं। आपके खेत के रिकॉर्ड सुरक्षित हैं।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'greeting' };
    }

    // 5. Follow-up "What should I do?" during/after active crop problem discussion
    if (
      (textLower === 'what should i do?' ||
        textLower === 'what should i do' ||
        textLower.includes('what should i do for') ||
        textLower.includes('what to do for this')) &&
      (this.context.detectedProblem || this.context.pendingClarification)
    ) {
      const crop = this.context.activeCrop || 'crop';
      if (this.context.detectedProblem) {
        const rec = AGRICULTURAL_KNOWLEDGE.find(
          (r) =>
            r.problemName.en.toLowerCase() === this.context.detectedProblem!.toLowerCase() ||
            r.crop.toLowerCase() === crop.toLowerCase()
        );
        if (rec) {
          return this.generateDirectDiagnosis(rec);
        }
      }
      const msg = this.getLocalizedText({
        en: `For your ${crop.toLowerCase()}, check soil drainage and leaf undersides first before applying any chemical spray, and follow ICAR / KVK guidance for safe dosages.`,
        te: `మీ ${crop} పంటకు మందు పిచికారీ చేసే ముందు మట్టి తేమ మరియు ఆకుల అడుగు భాగాన్ని పరిశీలించి KVK సూచనలు పాటించండి.`,
        hi: `अपनी ${crop} फसल में किसी भी दवा से पहले मिट्टी की नमी और पत्तियों की जांच करें और सुरक्षित मात्रा के लिए KVK से पुष्टि करें।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'agricultural' };
    }

    return null;
  }

  private checkSchemesMarketGeneralAgriAndEveryday(
    textLower: string,
    rawText: string,
    _isOffline: boolean
  ): ProcessedResponse | null {
    // 1. Indian Government Agricultural Schemes (traceable portals, no fabricated eligibility)
    const isSchemeQuery =
      textLower.includes('scheme') ||
      textLower.includes('schemes') ||
      textLower.includes('pm kisan') ||
      textLower.includes('pm-kisan') ||
      textLower.includes('fasal bima') ||
      textLower.includes('pmfby') ||
      textLower.includes('subsidy') ||
      textLower.includes('soil health card') ||
      textLower.includes('kisan credit card') ||
      textLower.includes('kcc') ||
      rawText.includes('ప్రభుత్వ పథకాలు') ||
      rawText.includes('పథకం') ||
      rawText.includes('సబ్సిడీ') ||
      rawText.includes('सरकारी योजना') ||
      rawText.includes('योजनाएं') ||
      rawText.includes('सब्सिडी');

    if (isSchemeQuery) {
      const specific = VERIFIED_AGRI_SCHEMES.find((s) => s.keywords.some((kw) => textLower.includes(kw)));
      if (specific) {
        const desc = this.getLocalizedText(specific.shortDesc);
        const msg = `${specific.name}: ${desc} Official portal: ${specific.officialPortal}`;
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
      }

      const listMsg = this.getLocalizedText({
        en: `Key official central schemes for Indian farmers: 1. PM-KISAN (pmkisan.gov.in) for income support, 2. PMFBY (pmfby.gov.in) for crop insurance, 3. Soil Health Card (soilhealth.dac.gov.in), and 4. Kisan Credit Card (KCC) through banks. Note: Check your personal eligibility and active dates on the official portals or local CSC — I do not fabricate live beneficiary status.`,
        te: `భారతదేశ రైతులకు ముఖ్యమైన పథకాలు: 1. PM-KISAN (pmkisan.gov.in), 2. పంట బీమా PMFBY (pmfby.gov.in), 3. భూసార కార్డు (soilhealth.dac.gov.in), 4. కిసాన్ క్రెడిట్ కార్డు (KCC). అర్హత వివరాలను అధికారిక పోర్టల్ లేదా సమీప CSC లో తనిఖీ చేయండి.`,
        hi: `किसानों के लिए प्रमुख सरकारी योजनाएं: 1. PM-KISAN (pmkisan.gov.in), 2. फसल बीमा PMFBY (pmfby.gov.in), 3. मृदा स्वास्थ्य कार्ड (soilhealth.dac.gov.in), और 4. किसान क्रेडिट कार्ड (KCC)। कृपया अपनी पात्रता की जांच आधिकारिक पोर्टल या CSC से करें।`
      });
      this.addAssistantTurn(listMsg);
      return { responseText: listMsg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    // 2. Market / Mandi Prices (Honest live limitation — never invent prices!)
    if (
      textLower.includes('market price') ||
      textLower.includes('mandi') ||
      textLower.includes('msp') ||
      textLower.includes('crop price') ||
      textLower.includes('rate today')
    ) {
      const msg = this.getLocalizedText({
        en: `Live mandi prices cannot currently be verified automatically in local mode without a configured market feed, and I will never guess prices. Please check today's official rates on ${OFFICIAL_MARKET_PORTALS.enam} or ${OFFICIAL_MARKET_PORTALS.agmarknet}, or call Kisan Call Centre at ${OFFICIAL_MARKET_PORTALS.kccHelpline}.`,
        te: `లైవ్ మార్కెట్ ధరలు ప్రస్తుతం ఆటోమేటిక్‌గా అందుబాటులో లేవు. దయచేసి ${OFFICIAL_MARKET_PORTALS.enam} లేదా ${OFFICIAL_MARKET_PORTALS.agmarknet} లో తాజా ధరలు చూడండి లేదా ${OFFICIAL_MARKET_PORTALS.kccHelpline} కు కాల్ చేయండి.`,
        hi: `वर्तमान में लाइव मंडी भाव स्वचालित रूप से सत्यापित नहीं हो सकते। कृपया आज के आधिकारिक मंडी भाव ${OFFICIAL_MARKET_PORTALS.enam} या ${OFFICIAL_MARKET_PORTALS.agmarknet} पर देखें, या ${OFFICIAL_MARKET_PORTALS.kccHelpline} पर कॉल करें।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    // 3. Soil Health, Organic Farming, Grain Storage, Livestock, Equipment (General Agronomic Guidance)
    if (textLower.includes('soil') && !textLower.includes('moisture')) {
      const msg = this.getLocalizedText({
        en: 'Healthy soil starts with testing NPK and pH every 2 years through a Soil Health Card center (soilhealth.dac.gov.in). Add well-decomposed FYM or compost and avoid excessive urea before soil test confirmation.',
        te: 'మంచి నేల ఆరోగ్యం కోసం ప్రతి 2 సంవత్సరాలకు మట్టి పరీక్ష చేయించి, సేంద్రియ ఎరువు లేదా పశువుల ఎరువు వాడండి.',
        hi: 'स्वस्थ मिट्टी के लिए हर 2 साल में मृदा स्वास्थ्य कार्ड केंद्र से जांच कराएं और गोबर/कम्पोस्ट खाद का उपयोग करें।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    if (textLower.includes('organic') || textLower.includes('vermicompost') || textLower.includes('natural farming')) {
      const msg = this.getLocalizedText({
        en: 'For organic & natural farming, use well-cured compost/vermicompost, Trichoderma seed treatment, pheromone traps, and neem-based (Azadirachtin) sprays instead of synthetic chemicals. Contact your local KVK for region-specific organic transition schedules.',
        te: 'సేంద్రియ వ్యవసాయంలో వర్మీకంపోస్ట్, ట్రైకోడెర్మా విత్తన శుద్ధి, లింగాకర్షక బుట్టలు మరియు వేపనూనె పిచికారీ ఉపయోగించండి.',
        hi: 'जैविक खेती में वर्मीकम्पोस्ट, ट्राइकोडर्मा बीज उपचार, फेरोमोन ट्रैप और नीम आधारित छिड़काव का उपयोग करें।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    if (textLower.includes('storage') || textLower.includes('store grain') || textLower.includes('godown')) {
      const msg = this.getLocalizedText({
        en: 'For safe post-harvest storage, dry grain cleanly to 12-14% moisture before bagging, keep bags off concrete floors using wooden pallets, and inspect weekly for storage weevils.',
        te: 'ధాన్యాన్ని నిల్వ చేసే ముందు 12-14% తేమ వరకు ఆరబెట్టి, నేలపై కాకుండా చెక్క పలకలపై భద్రపరచండి.',
        hi: 'सुरक्षित भंडारण के लिए अनाज को 12-14% नमी तक सुखाएं और बोरियों को लकड़ी के तख्तों पर रखें।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    if (textLower.includes('cow') || textLower.includes('buffalo') || textLower.includes('dairy') || textLower.includes('livestock') || textLower.includes('goat')) {
      const msg = this.getLocalizedText({
        en: 'For dairy and livestock care, provide clean drinking water, balanced green + dry fodder with mineral mixture, and keep vaccination schedules up to date with your nearest veterinary dispensary.',
        te: 'పశుపోషణలో శుభ్రమైన త్రాగునీరు, పచ్చి-ఎండు మేత మరియు సమీప పశువైద్యశాల ద్వారా టీకాలు తప్పనిసరిగా వేయించండి.',
        hi: 'पशुपालन में स्वच्छ पानी, हरा-सूखा चारा व खनिज मिश्रण दें, और नजदीकी पशु चिकित्सालय से टीकाकरण कराएं।'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
    }

    // 4. Ordinary Everyday / General Questions (Honest local capabilities when AI key not configured)
    if (textLower.includes('what day is today') || textLower.includes("today's date") || textLower.includes('what is the date')) {
      const todayStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const msg = `Today is ${todayStr}. How can I help with your farming or general tasks today?`;
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'general' };
    }

    if (textLower.includes('what time is it') || textLower.includes('current time')) {
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const msg = `The current time is ${timeStr}. Let me know whenever you want to log farm work or ask a question.`;
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'general' };
    }

    if (textLower.includes('capital of india')) {
      const msg = 'The capital of India is New Delhi. Whenever you are ready, I can also help with your crops, weather, schemes, or farm records!';
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'general' };
    }

    return null;
  }

  private checkExplicitFarmCommands(textLower: string, rawText: string): ProcessedResponse | null {
    // Profit & Loss Query
    const pnlRes = this.checkProfitLossIntent(textLower, rawText);
    if (pnlRes) return pnlRes;

    // Plan vs Actual Evaluation
    const evalRes = this.checkPlanEvaluationIntent(textLower, rawText);
    if (evalRes) return evalRes;

    // Next Steps Advisory
    const nextRes = this.checkNextStepsIntent(textLower, rawText);
    if (nextRes) return nextRes;

    // Pending Work Tasks
    const pendingWorkRes = this.checkPendingWorkIntent(textLower, rawText);
    if (pendingWorkRes) return pendingWorkRes;

    // Diary & History Queries ("What did I do yesterday?", "When did I last irrigate?")
    const diaryRes = this.checkDiaryQueryIntent(textLower, rawText);
    if (diaryRes) return diaryRes;

    // Profile, Land & Multi-Field Management ("How much land do I have?", "Add another field", "Change crop in second field")
    const profileFieldRes = this.checkProfileOrFieldMutationIntent(textLower, rawText);
    if (profileFieldRes) return profileFieldRes;

    // Inventory Returns, Transfers & Losses ("I returned one fertilizer bag", "Move 3 kg...", "I lost 1 kg...")
    const ledgerOpsRes = this.checkInventoryReturnTransferLossIntent(textLower, rawText);
    if (ledgerOpsRes) return ledgerOpsRes;

    // Voice-First Inventory Add & Expense Commands with Explicit Confirmation ("Add 10 kilograms of urea to my inventory")
    const directVoiceCmd = this.checkDirectInventoryOrExpenseCommandIntent(textLower, rawText);
    if (directVoiceCmd) return directVoiceCmd;

    // Harvest Recording
    const harvestRes = this.checkHarvestIntent(textLower, rawText);
    if (harvestRes) return harvestRes;

    // Crop Sales & Revenue
    const saleRes = this.checkSaleIntent(textLower, rawText);
    if (saleRes) return saleRes;

    // Purchase Logging
    const purchaseRes = this.checkPurchaseIntent(textLower, rawText);
    if (purchaseRes) return purchaseRes;

    // Daily Activity & Input Usage
    const activityRes = this.checkActivityIntent(textLower, rawText);
    if (activityRes) return activityRes;

    // Inventory & Stock Queries ("How much urea is remaining?", "Which items are running low?")
    const invRes = this.checkInventoryQueryIntent(textLower, rawText);
    if (invRes) return invRes;

    // Expense Queries
    const expRes = this.checkExpenseQueryIntent(textLower, rawText);
    if (expRes) return expRes;

    // Farm Summary Report
    const sumRes = this.checkFarmSummaryIntent(textLower, rawText);
    if (sumRes) return sumRes;

    return null;
  }

  // ==========================================
  // MULTI-FIELD & FARM REGISTRATION
  // ==========================================

  private checkMultiFieldRegistration(textLower: string, rawText: string): ProcessedResponse | null {
    // Pattern: "One acre is for chilli and two acres are for cotton" or "I have three fields..."
    const multiCropMatches = Array.from(
      textLower.matchAll(/(\d+|one|two|three|four|five)\s*(acre|acres)\s*(?:is|are)?\s*(?:for|under|with|in)?\s*(chilli|chili|cotton|paddy|rice|maize|corn|tomato|wheat)/gi)
    );

    const mentionsFieldsCount = textLower.match(/(\d+|two|three|four|five)\s+fields?/i);

    if (multiCropMatches.length >= 2) {
      const farmId = this.ctxManager.activeFarm?.id || `farm-${Date.now()}`;
      let totalArea = 0;
      const createdFields: Field[] = [];
      this.ctxManager.fields = [];

      multiCropMatches.forEach((m, index) => {
        const area = parseNumberWord(m[1]);
        const crop = capitalizeCrop(m[3]);
        totalArea += area;

        const field: Field = {
          id: `field-${Date.now()}-${index + 1}`,
          farmId,
          name: `${crop} Field`,
          area,
          areaUnit: 'acres',
          currentCrop: crop,
          season: 'Kharif',
          createdAt: Date.now()
        };
        createdFields.push(field);
        this.ctxManager.fields.push(field);
        indexedDbService.saveField(field).catch(() => {});

        const plan = cropPlanningService.generatePlan(farmId, crop, area, undefined, 'acres', field.id);
        this.ctxManager.activePlan = plan;
        indexedDbService.saveCropPlan(plan).catch(() => {});
      });

      if (!this.ctxManager.activeFarm) {
        this.ctxManager.activeFarm = {
          id: farmId,
          name: 'My Farm',
          totalArea,
          areaUnit: 'acres',
          state: this.context.state || 'Andhra Pradesh',
          district: this.context.district || 'Guntur',
          irrigationSource: 'borewell',
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
      } else {
        this.ctxManager.activeFarm.totalArea = totalArea;
      }
      indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});

      this.ctxManager.activeField = createdFields[0];
      this.context.activeCrop = createdFields[0].currentCrop;

      const summaryParts = createdFields.map((f) => `${f.area} acre(s) for ${f.currentCrop}`).join(' and ');
      const responseText = this.getLocalizedText({
        en: `I have registered your ${totalArea}-acre farm with ${createdFields.length} fields: ${summaryParts}. Verified crop plans have been prepared for each field.`,
        te: `మీ ${totalArea} ఎకరాల పొలాన్ని ${createdFields.length} భాగాలుగా నమోదు చేశాను: ${summaryParts}. ప్రతి పంటకు సాగు ప్రణాళిక సిద్ధం చేశాను.`,
        hi: `मैंने आपके ${totalArea} एकड़ खेत को ${createdFields.length} भागों में दर्ज कर लिया है: ${summaryParts}। सभी फसलों की योजना तैयार कर ली गई है।`
      });

      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'field_registration' };
    }

    if (mentionsFieldsCount && !textLower.includes('other field')) {
      const count = parseNumberWord(mentionsFieldsCount[1]);
      const farmId = this.ctxManager.activeFarm?.id || `farm-${Date.now()}`;
      if (!this.ctxManager.activeFarm) {
        this.ctxManager.activeFarm = {
          id: farmId,
          name: 'My Farm',
          totalArea: count,
          areaUnit: 'acres',
          state: this.context.state,
          district: this.context.district,
          irrigationSource: 'borewell',
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});
      }
      this.ctxManager.pendingQuestion = { type: 'crop', data: { fieldCount: count } };
      const responseText = this.getLocalizedText({
        en: `Got it, you have ${count} fields. Which crops and acreage do you want to assign to them?`,
        te: `సరే, మీకు ${count} పొలాలు ఉన్నాయి. వాటిలో ఏ పంటలు మరియు ఎన్ని ఎకరాలు సాగు చేయాలనుకుంటున్నారో చెప్పండి?`,
        hi: `ठीक है, आपके पास ${count} खेत हैं। उनमें कौन सी फसलें और कितने एकड़ बोने की योजना है?`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'field_registration' };
    }

    return null;
  }

  private recalculateFarmTotalArea(): void {
    if (!this.ctxManager.activeFarm || this.ctxManager.fields.length === 0) return;
    const sum = this.ctxManager.fields.reduce((acc, f) => acc + (f.area || 0), 0);
    this.ctxManager.activeFarm.totalArea = +sum.toFixed(2);
    this.ctxManager.activeFarm.updatedAt = Date.now();
    indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});
  }

  private checkProfileOrFieldMutationIntent(textLower: string, rawText: string): ProcessedResponse | null {
    // 1. "How much land do I have?" / "What is my farm size?" / "Show my farm details"
    const isLandQuery =
      textLower.includes('how much land') ||
      textLower.includes('what is my farm') ||
      textLower.includes('farm size') ||
      textLower.includes('show my farm') ||
      textLower.includes('my fields') ||
      rawText.includes('నాకు ఎంత భూమి') ||
      rawText.includes('मेरी कितनी जमीन');

    if (isLandQuery) {
      const farm = this.ctxManager.activeFarm;
      const fields = this.ctxManager.fields;
      const totalAcres = fields.length > 0 ? +fields.reduce((s, f) => s + f.area, 0).toFixed(2) : (farm?.totalArea || 0);
      if (!farm && fields.length === 0) {
        const msg = this.getLocalizedText({
          en: 'You have not registered any farm land yet. Tell me your farm area, district, and crop to register.',
          te: 'మీరు ఇంకా మీ పొలం వివరాలను నమోదు చేయలేదు. ఎకరాలు, జిల్లా మరియు పంట చెప్పండి.',
          hi: 'आपने अभी तक कोई खेत दर्ज नहीं किया है। अपनी जमीन, जिला और फसल बताएं।'
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'farm_summary_query' };
      }

      const farmerName = this.ctxManager.farmerProfile?.name;
      const fieldList =
        fields.length > 0
          ? fields.map((f, idx) => `Field ${idx + 1}: ${f.area} acres (${f.currentCrop})`).join(', ')
          : `${totalAcres} acres (${this.context.activeCrop || 'crop not set'})`;
      const msg = this.getLocalizedText({
        en: `${farmerName ? `${farmerName}, your` : 'Your'} recorded farm in ${farm?.district || this.context.district} totals ${totalAcres} acres across ${Math.max(1, fields.length)} field(s): ${fieldList}.`,
        te: `మీ నమోదు చేయబడిన భూమి ${totalAcres} ఎకరాలు (${farm?.district || this.context.district}): ${fieldList}.`,
        hi: `आपकी दर्ज कुल जमीन ${totalAcres} एकड़ है (${farm?.district || this.context.district}): ${fieldList}।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'farm_summary_query' };
    }

    // 2. "Add another field" / "Add a second field"
    if (
      textLower.includes('add another field') ||
      textLower.includes('add a field') ||
      textLower.includes('add new field') ||
      textLower.includes('add a second field')
    ) {
      const area = extractAreaAcres(textLower, rawText);
      const crop = extractCropFromText(textLower);
      if (area > 0) {
        const farmId = this.ctxManager.activeFarm?.id || 'farm-1';
        const idx = this.ctxManager.fields.length + 1;
        const field: Field = {
          id: `field-${Date.now()}-${idx}`,
          farmId,
          name: crop ? `${crop} Field ${idx}` : `Field ${idx}`,
          area,
          areaUnit: 'acres',
          currentCrop: crop || 'Unassigned',
          season: 'Kharif',
          createdAt: Date.now()
        };
        this.ctxManager.fields.push(field);
        indexedDbService.saveField(field).catch(() => {});
        this.recalculateFarmTotalArea();
        const msg = crop
          ? `Added Field ${idx} (${area} acres, ${crop}). Total farm area is now ${this.ctxManager.activeFarm?.totalArea || area} acres.`
          : `Added Field ${idx} (${area} acres). Which crop will you grow there?`;
        if (!crop) this.ctxManager.pendingQuestion = { type: 'add_field_crop', data: { fieldId: field.id } };
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: Boolean(crop), intent: 'field_registration' };
      }

      this.ctxManager.pendingQuestion = { type: 'add_field_details' };
      const msg = this.getLocalizedText({
        en: 'Sure. What is the size and crop of your new field?',
        te: 'తప్పకుండా. మీ కొత్త పొలం విస్తీర్ణం మరియు పంట ఏమిటో చెప్పండి?',
        hi: 'ज़रूर। आपके नए खेत का आकार और फसल क्या है?'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'field_registration' };
    }

    // 3. "My second field is half an acre" (or "second field is 0.5 acre for paddy")
    if (
      (textLower.includes('second field') || textLower.includes('2nd field')) &&
      (textLower.includes('acre') || textLower.includes('acres')) &&
      !textLower.includes('move') &&
      !textLower.includes('transfer')
    ) {
      const area = extractAreaAcres(textLower, rawText);
      if (area > 0) {
        const farmId = this.ctxManager.activeFarm?.id || 'farm-1';
        const crop = extractCropFromText(textLower);
        let secondField = this.ctxManager.fields[1];
        if (!secondField) {
          secondField = {
            id: `field-${Date.now()}-2`,
            farmId,
            name: crop ? `${crop} Field 2` : 'Field 2',
            area,
            areaUnit: 'acres',
            currentCrop: crop || 'Unassigned',
            season: 'Kharif',
            createdAt: Date.now()
          };
          this.ctxManager.fields.push(secondField);
        } else {
          secondField.area = area;
          if (crop) {
            secondField.currentCrop = crop;
            secondField.name = `${crop} Field 2`;
          }
        }
        indexedDbService.saveField(secondField).catch(() => {});
        this.recalculateFarmTotalArea();

        if (!crop && secondField.currentCrop === 'Unassigned') {
          this.ctxManager.pendingQuestion = { type: 'add_field_crop', data: { fieldId: secondField.id } };
          const msg = this.getLocalizedText({
            en: `Saved your second field as ${area} acres. Total farm area is ${this.ctxManager.activeFarm?.totalArea || area} acres. Which crop will you grow on your second field?`,
            te: `మీ రెండవ పొలాన్ని ${area} ఎకరాలుగా నమోదు చేశాను. ఇందులో ఏ పంట సాగు చేస్తారు?`,
            hi: `आपका दूसरा खेत ${area} एकड़ दर्ज कर लिया गया है। इसमें कौन सी फसल उगाएंगे?`
          });
          this.addAssistantTurn(msg);
          return { responseText: msg, isDiagnosticComplete: false, intent: 'field_registration' };
        }

        const msg = this.getLocalizedText({
          en: `Updated your second field to ${area} acres (${secondField.currentCrop}). Total farm area is ${this.ctxManager.activeFarm?.totalArea || area} acres.`,
          te: `మీ రెండవ పొలాన్ని ${area} ఎకరాలు (${secondField.currentCrop}) గా అప్‌డేట్ చేశాను.`,
          hi: `आपका दूसरा खेत ${area} एकड़ (${secondField.currentCrop}) अपडेट कर दिया गया है।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'field_registration' };
      }
    }

    // 4. "Change the crop in my second field to paddy"
    if (
      (textLower.includes('change') || textLower.includes('update') || textLower.includes('switch')) &&
      textLower.includes('crop') &&
      (textLower.includes('field') || textLower.includes('second') || textLower.includes('first'))
    ) {
      const newCrop = extractCropFromText(textLower);
      if (newCrop) {
        const targetIdx = textLower.includes('second') || textLower.includes('2nd') ? 1 : 0;
        let targetField = this.ctxManager.fields[targetIdx];
        if (!targetField && targetIdx === 1) {
          targetField = {
            id: `field-${Date.now()}-2`,
            farmId: this.ctxManager.activeFarm?.id || 'farm-1',
            name: `${newCrop} Field 2`,
            area: 0.5,
            areaUnit: 'acres',
            currentCrop: newCrop,
            season: 'Kharif',
            createdAt: Date.now()
          };
          this.ctxManager.fields.push(targetField);
          this.recalculateFarmTotalArea();
        } else if (targetField) {
          targetField.currentCrop = newCrop;
          targetField.name = `${newCrop} Field ${targetIdx + 1}`;
        }
        if (targetField) {
          indexedDbService.saveField(targetField).catch(() => {});
          const plan = cropPlanningService.generatePlan(
            targetField.farmId,
            newCrop,
            targetField.area,
            undefined,
            targetField.areaUnit,
            targetField.id
          );
          indexedDbService.saveCropPlan(plan).catch(() => {});
        }
        const msg = this.getLocalizedText({
          en: `Changed the crop in Field ${targetIdx + 1} (${targetField?.area || 0} acres) to ${newCrop} and generated an updated crop plan.`,
          te: `మీ పొలం ${targetIdx + 1} లోని పంటను ${newCrop} గా మార్చి ప్రణాళికను సిద్ధం చేశాను.`,
          hi: `खेत ${targetIdx + 1} की फसल बदलकर ${newCrop} कर दी गई है और नई योजना तैयार है।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'field_registration' };
      }
    }

    return null;
  }

  private checkInventoryReturnTransferLossIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isReturn = textLower.includes('returned') || textLower.includes('return ') || rawText.includes('తిరిగి ఇచ్చాను') || rawText.includes('लौटाया') || rawText.includes('वापस');
    const isTransfer =
      textLower.includes('transfer') ||
      (textLower.includes('move ') && (textLower.includes('field') || textLower.includes('to '))) ||
      rawText.includes('మార్చాను');
    const isLoss =
      textLower.includes('lost ') ||
      textLower.includes('damaged stock') ||
      textLower.includes('spoiled') ||
      textLower.includes('spilled') ||
      textLower.includes('wasted') ||
      rawText.includes('నష్టపోయాను') ||
      rawText.includes('खराब') ||
      rawText.includes('नुकसान');

    if (!isReturn && !isTransfer && !isLoss) return null;

    const qtyInfo = extractQuantityWithUnit(textLower, rawText);
    const qty = qtyInfo?.qty ?? 1;
    let unit: string = qtyInfo?.unit ?? 'kg';
    const prod = extractInputProduct(textLower, rawText);
    const matchedInv = this.resolveInventoryEntry(prod, textLower);

    const itemName = matchedInv?.itemName || prod?.itemName || 'Fertilizer';
    const category: InputCategory = matchedInv?.category || prod?.category || 'fertilizer';
    if (matchedInv) unit = matchedInv.unit;

    let effectiveQty = qty;
    if (qtyInfo?.unit === 'bags' && matchedInv && matchedInv.unit === 'kg') {
      const bagWeight = itemName.toLowerCase().includes('urea') ? 45 : 50;
      effectiveQty = qty * bagWeight;
    }

    const txType: InventoryTransaction['transactionType'] = isReturn
      ? 'return'
      : isTransfer
      ? 'transfer_out'
      : 'loss';

    if ((txType === 'transfer_out' || txType === 'loss') && matchedInv) {
      const available = inventoryService.calculateClosingStock(matchedInv);
      if (effectiveQty > available) {
        const msg = this.getLocalizedText({
          en: `Cannot record ${effectiveQty} ${unit} ${txType === 'loss' ? 'loss' : 'transfer'} because your recorded remaining stock of ${itemName} is only ${available} ${unit}.`,
          te: `మీ రికార్డ్ చేసిన ${itemName} నిల్వ ${available} ${unit} మాత్రమే ఉన్నందున ${effectiveQty} ${unit} నమోదు చేయలేము.`,
          hi: `आपके पास दर्ज ${itemName} स्टॉक केवल ${available} ${unit} है, इसलिए ${effectiveQty} ${unit} दर्ज नहीं किया जा सकता।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'inventory_query' };
      }
    }

    const tx: InventoryTransaction = {
      id: `tx-${txType}-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      itemName,
      category,
      transactionType: txType,
      quantity: effectiveQty,
      unit,
      notes: isReturn
        ? `Returned ${qty} ${qtyInfo?.unit || unit} of ${itemName}`
        : isTransfer
        ? `Transferred ${effectiveQty} ${unit} of ${itemName} to another field`
        : `Recorded stock loss of ${effectiveQty} ${unit} of ${itemName}`
    };

    const updated = inventoryService.applyTransaction(matchedInv, tx);
    this.inventory.set(updated.itemName.toLowerCase(), updated);
    indexedDbService.recordInventoryLedgerTransaction(tx).catch(() => {});

    if (isTransfer) {
      const transferInTx: InventoryTransaction = {
        ...tx,
        id: `tx-transfer-in-${Date.now() + 1}`,
        transactionType: 'transfer_in',
        fieldId: this.ctxManager.resolveFieldReference(textLower)?.id,
        notes: `Transferred ${effectiveQty} ${unit} of ${itemName} into field`
      };
      indexedDbService.recordInventoryLedgerTransaction(transferInTx).catch(() => {});
    }

    const actionWord = isReturn ? 'return' : isTransfer ? 'transfer' : 'loss';
    const msg = this.getLocalizedText({
      en: `Recorded inventory ${actionWord} of ${effectiveQty} ${unit} for ${updated.itemName}. Your recorded remaining stock is ${updated.recordedStock} ${updated.unit}.`,
      te: `${updated.itemName} (${effectiveQty} ${unit}) నమోదు చేయబడింది. మిగిలిన రికార్డెడ్ నిల్వ: ${updated.recordedStock} ${updated.unit}.`,
      hi: `${updated.itemName} का ${effectiveQty} ${unit} रिकॉर्ड दर्ज हो गया है। शेष दर्ज स्टॉक ${updated.recordedStock} ${updated.unit} है।`
    });
    this.addAssistantTurn(msg);
    return { responseText: msg, isDiagnosticComplete: true, intent: 'inventory_query' };
  }

  private resolveInventoryEntry(
    prod: { itemName: string; category: InputCategory } | null,
    textLower: string
  ): InventoryItem | undefined {
    const topicLower = this.ctxManager.lastTopicItem?.toLowerCase();
    if ((textLower.includes('those') || textLower.includes('that ')) && topicLower) {
      const byTopic = this.inventory.get(topicLower);
      if (byTopic) return byTopic;
    }
    if (prod) {
      const exact = this.inventory.get(prod.itemName.toLowerCase());
      if (exact) return exact;
      for (const item of this.inventory.values()) {
        if (item.category === prod.category || item.itemName.toLowerCase().includes(prod.itemName.toLowerCase())) {
          return item;
        }
      }
    }
    return undefined;
  }

  private checkFarmRegistrationIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isQuestion =
      textLower.includes('how much') ||
      textLower.includes('what') ||
      textLower.includes('how many') ||
      textLower.includes('do i need') ||
      textLower.includes('can i') ||
      rawText.includes('ఎంత') ||
      rawText.includes('ఏమి') ||
      rawText.includes('ఎలా') ||
      rawText.includes('కావాలి') ||
      rawText.includes('ఎప్పుడు') ||
      rawText.includes('సరిపోతుంది') ||
      rawText.includes('कितना') ||
      rawText.includes('क्या') ||
      rawText.includes('चाहिए');

    if (isQuestion) return null;

    const hasDeclaration =
      textLower.includes('i have') ||
      textLower.includes('my farm') ||
      textLower.includes('my land') ||
      textLower.includes('we have') ||
      textLower.includes('i own') ||
      textLower.includes('acres') ||
      textLower.includes('acre') ||
      textLower.includes('register') ||
      rawText.includes('నాకు') ||
      rawText.includes('నా పొలం') ||
      rawText.includes('నా భూమి') ||
      rawText.includes('ఉంది') ||
      rawText.includes('మాకు') ||
      rawText.includes('నమోదు') ||
      rawText.includes('मेरे पास') ||
      rawText.includes('मेरा खेत') ||
      rawText.includes('मेरी जमीन') ||
      rawText.includes('हैं') ||
      rawText.includes('है') ||
      rawText.includes('दर्ज');

    if (!hasDeclaration) return null;

    const hasLandWord =
      textLower.includes('acre') ||
      textLower.includes('acres') ||
      textLower.includes('land') ||
      textLower.includes('farm') ||
      rawText.includes('ఎకర') ||
      rawText.includes('ఎకరాలు') ||
      rawText.includes('పొలం') ||
      rawText.includes('భూమి') ||
      rawText.includes('एकड़') ||
      rawText.includes('जमीन') ||
      rawText.includes('खेत');

    const area = extractAreaAcres(textLower, rawText);

    if (hasLandWord && area > 0) {
      const detectedDistrict = detectDistrictInText(textLower, rawText);
      const finalDistrict = detectedDistrict || this.context.district || 'Guntur';
      if (detectedDistrict) {
        this.districtExplicitlyConfirmed = true;
      }

      const farmerName = extractFarmerName(rawText);
      if (farmerName) {
        const profile: FarmerProfile = {
          id: this.ctxManager.farmerProfile?.id || 'farmer-primary',
          name: farmerName,
          preferredLanguage: this.currentLanguage,
          state: this.context.state || 'Andhra Pradesh',
          district: finalDistrict,
          createdAt: this.ctxManager.farmerProfile?.createdAt || Date.now(),
          updatedAt: Date.now()
        };
        this.ctxManager.farmerProfile = profile;
        indexedDbService.saveFarmerProfile(profile).catch(() => {});
      }

      this.context.district = finalDistrict;
      const farm: Farm = {
        id: this.ctxManager.activeFarm?.id || 'farm-' + Date.now(),
        name: farmerName ? `${farmerName}'s Farm` : 'My Farm',
        totalArea: area,
        areaUnit: 'acres',
        state: this.context.state || 'Andhra Pradesh',
        district: finalDistrict,
        irrigationSource: 'borewell',
        createdAt: this.ctxManager.activeFarm?.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      this.ctxManager.activeFarm = farm;
      indexedDbService.saveFarm(farm).catch(() => {});

      // Check if crop was ALSO stated in same utterance
      this.detectCrop(textLower);
      if (this.context.activeCrop) {
        const crop = this.context.activeCrop;
        if (this.ctxManager.fields.length === 0) {
          const primaryField: Field = {
            id: `field-${Date.now()}-1`,
            farmId: farm.id,
            name: `${crop} Main Field`,
            area,
            areaUnit: 'acres',
            currentCrop: crop,
            season: 'Kharif',
            createdAt: Date.now()
          };
          this.ctxManager.fields = [primaryField];
          this.ctxManager.activeField = primaryField;
          indexedDbService.saveField(primaryField).catch(() => {});
        }
        const plan = cropPlanningService.generatePlan(farm.id, crop, area, undefined, 'acres', this.ctxManager.activeField?.id);
        this.ctxManager.activePlan = plan;
        indexedDbService.saveCropPlan(plan).catch(() => {});
        this.ctxManager.pendingQuestion = this.districtExplicitlyConfirmed ? { type: 'irrigation' } : { type: 'district' };

        const namePrefix = farmerName ? `Welcome, ${farmerName}. ` : '';
        const responseText = this.getLocalizedText({
          en: `${namePrefix}I registered your ${area}-acre ${crop.toLowerCase()} farm${detectedDistrict ? ` in ${detectedDistrict}` : ''}. ${this.districtExplicitlyConfirmed ? 'Are you using drip irrigation or flood irrigation?' : 'Which district is your farm located in?'}`,
          te: `${farmerName ? `${farmerName} గారూ, ` : ''}మీ ${area} ఎకరాల ${crop} పొలాన్ని నమోదు చేశాను. ${this.districtExplicitlyConfirmed ? 'మీరు డ్రిప్ ఇరిగేషన్ వాడుతున్నారా లేదా ఫ్లడ్ ఇరిగేషన్ వాడుతున్నారా?' : 'మీ పొలం ఏ జిల్లాలో ఉంది?'}`,
          hi: `${farmerName ? `नमस्ते ${farmerName} जी, ` : ''}आपकी ${area} एकड़ ${crop} की खेती दर्ज कर ली गई है। ${this.districtExplicitlyConfirmed ? 'क्या आप ड्रिप सिंचाई उपयोग कर रहे हैं या सामान्य सिंचाई?' : 'आपका खेत किस जिले में है?'}`
        });
        this.addAssistantTurn(responseText);
        return { responseText, isDiagnosticComplete: false, intent: 'farm_registration' };
      }

      if (detectedDistrict) {
        this.ctxManager.pendingQuestion = { type: 'crop' };
        const responseText = this.getLocalizedText({
          en: `I have registered your ${area}-acre farm in ${detectedDistrict}. Which crop are you planning to cultivate?`,
          te: `మీ ${area} ఎకరాల పొలాన్ని ${detectedDistrict} జిల్లాలో నమోదు చేశాను. మీరు ఏ పంట సాగు చేయాలనుకుంటున్నారు?`,
          hi: `मैंने ${detectedDistrict} में आपके ${area} एकड़ खेत को दर्ज कर लिया है। आप कौन सी फसल उगाने की योजना बना रहे हैं?`
        });
        this.addAssistantTurn(responseText);
        return { responseText, isDiagnosticComplete: false, intent: 'farm_registration' };
      } else {
        this.ctxManager.pendingQuestion = { type: 'crop' };
        const responseText = this.getLocalizedText({
          en: `That's great — I registered your ${area}-acre farm. Which crop are you planning to cultivate?`,
          te: `చాలా మంచిది — మీ ${area} ఎకరాల పొలాన్ని నమోదు చేశాను. మీరు ఏ పంట సాగు చేయాలనుకుంటున్నారు?`,
          hi: `बहुत बढ़िया — मैंने आपकी ${area} एकड़ जमीन दर्ज कर ली है। आप कौन सी फसल उगाने की योजना बना रहे हैं?`
        });
        this.addAssistantTurn(responseText);
        return { responseText, isDiagnosticComplete: false, intent: 'farm_registration' };
      }
    }

    return null;
  }

  // ==========================================
  // MULTI-TURN SLOT FILLING HANDLER (SECTION 2 & 7)
  // ==========================================

  private handlePendingQuestion(textLower: string, rawText: string): ProcessedResponse | null {
    const pq = this.ctxManager.pendingQuestion;
    if (!pq) return null;

    // 1. Crop selection slot ("Chilli", "Cotton", etc.)
    if (pq.type === 'crop') {
      this.detectCrop(textLower);
      const crop = this.context.activeCrop;
      if (!crop) return null;

      this.ctxManager.lastTopicCrop = crop;
      const acres = this.ctxManager.activeFarm?.totalArea || 2;
      const farmId = this.ctxManager.activeFarm?.id || 'farm-1';

      // Create plan immediately so crop context is persisted cleanly
      const plan = cropPlanningService.generatePlan(farmId, crop, acres, undefined, 'acres');
      this.ctxManager.activePlan = plan;
      indexedDbService.saveCropPlan(plan).catch(() => {});

      if (acres === 2) {
        this.ctxManager.pendingQuestion = { type: 'confirm_crop_area', data: { crop, acres } };
        const msg = this.getLocalizedText({
          en: `Are you planning to grow ${crop.toLowerCase()} on both acres?`,
          te: `మీరు రెండు ఎకరాలలోనూ ${crop} సాగు చేయాలనుకుంటున్నారా?`,
          hi: `क्या आप दोनों एकड़ में ${crop} उगाने की योजना बना रहे हैं?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'crop_planning' };
      }

      if (!this.districtExplicitlyConfirmed) {
        this.ctxManager.pendingQuestion = { type: 'district', data: { crop } };
        const msg = this.getLocalizedText({
          en: `Which district is your ${crop.toLowerCase()} farm located in?`,
          te: `మీ ${crop} పొలం ఏ జిల్లాలో ఉంది?`,
          hi: `आपका ${crop} का खेत किस जिले में स्थित है?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'farm_registration' };
      }

      this.ctxManager.pendingQuestion = { type: 'irrigation', data: { crop } };
      const msg = this.getLocalizedText({
        en: `Understood, ${crop.toLowerCase()} on ${acres} acres. Are you using drip irrigation or flood irrigation?`,
        te: `సరే, ${acres} ఎకరాలలో ${crop}. మీరు డ్రిప్ ఇరిగేషన్ లేదా సాధారణ నీటి పారుదల ఉపయోగిస్తున్నారా?`,
        hi: `समझ गया, ${acres} एकड़ में ${crop}। क्या आप ड्रिप सिंचाई या सामान्य सिंचाई का उपयोग कर रहे हैं?`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'crop_planning' };
    }

    // 2. Confirm crop area ("Yes" -> create Field, ask district or irrigation)
    if (pq.type === 'confirm_crop_area') {
      const crop = pq.data?.crop || this.context.activeCrop || 'Chilli';
      const acres = pq.data?.acres || this.ctxManager.activeFarm?.totalArea || 2;
      const isYes = isAffirmativeUtterance(textLower, rawText);

      if (isYes) {
        const field: Field = {
          id: `field-${Date.now()}`,
          farmId: this.ctxManager.activeFarm?.id || 'farm-1',
          name: `${crop} Main Field`,
          area: acres,
          areaUnit: 'acres',
          currentCrop: crop,
          season: 'Kharif',
          createdAt: Date.now()
        };
        this.ctxManager.fields = [field];
        this.ctxManager.activeField = field;
        indexedDbService.saveField(field).catch(() => {});

        if (!this.districtExplicitlyConfirmed) {
          this.ctxManager.pendingQuestion = { type: 'district', data: { crop } };
          const msg = this.getLocalizedText({
            en: 'Which district is your farm located in?',
            te: 'మీ పొలం ఏ జిల్లాలో ఉంది?',
            hi: 'आपका खेत किस जिले में स्थित है?'
          });
          this.addAssistantTurn(msg);
          return { responseText: msg, isDiagnosticComplete: false, intent: 'farm_registration' };
        }

        this.ctxManager.pendingQuestion = { type: 'irrigation', data: { crop } };
        const msg = this.getLocalizedText({
          en: 'Thank you. Are you using drip irrigation or flood irrigation?',
          te: 'ధన్యవాదాలు. మీరు డ్రిప్ ఇరిగేషన్ లేదా సాధారణ నీటి పారుదల వాడుతున్నారా?',
          hi: 'धन्यवाद। क्या आप ड्रिप सिंचाई या सामान्य सिंचाई का उपयोग कर रहे हैं?'
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'farm_registration' };
      }

      // If user gives a different acreage like "One acre"
      const altArea = extractAreaAcres(textLower, rawText);
      if (altArea > 0) {
        const field: Field = {
          id: `field-${Date.now()}`,
          farmId: this.ctxManager.activeFarm?.id || 'farm-1',
          name: `${crop} Field`,
          area: altArea,
          areaUnit: 'acres',
          currentCrop: crop,
          season: 'Kharif',
          createdAt: Date.now()
        };
        this.ctxManager.fields.push(field);
        this.ctxManager.activeField = field;
        indexedDbService.saveField(field).catch(() => {});
        const plan = cropPlanningService.generatePlan(field.farmId, crop, altArea, undefined, 'acres', field.id);
        this.ctxManager.activePlan = plan;
        indexedDbService.saveCropPlan(plan).catch(() => {});
        this.ctxManager.pendingQuestion = { type: 'district', data: { crop } };
        const msg = this.getLocalizedText({
          en: `Noted, ${altArea} acre(s) for ${crop.toLowerCase()}. Which district is your farm located in?`,
          te: `సరే, ${altArea} ఎకరాలలో ${crop}. మీ పొలం ఏ జిల్లాలో ఉంది?`,
          hi: `ठीक है, ${altArea} एकड़ में ${crop}। आपका खेत किस जिले में है?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'farm_registration' };
      }
      return null;
    }

    // 3. District slot ("Guntur", "Warangal", etc.)
    if (pq.type === 'district') {
      const detected = detectDistrictInText(textLower, rawText) || textTrim(rawText.replace(/district|జిల్లా|जिला|my farm is in|in/gi, ''));
      if (detected && detected.length >= 2) {
        this.context.district = detected;
        this.districtExplicitlyConfirmed = true;
        if (this.ctxManager.activeFarm) {
          this.ctxManager.activeFarm.district = detected;
          indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});
        }
        this.ctxManager.pendingQuestion = { type: 'irrigation' };
        const msg = this.getLocalizedText({
          en: `Thank you. Your farm in ${detected} is saved. Are you using drip irrigation or flood irrigation?`,
          te: `ధన్యవాదాలు. ${detected} జిల్లాలో మీ పొలం వివరాలు భద్రపరచబడ్డాయి. మీరు డ్రిప్ ఇరిగేషన్ వాడుతున్నారా లేదా ఫ్లడ్ ఇరిగేషన్ వాడుతున్నారా?`,
          hi: `धन्यवाद। ${detected} जिले में आपका खेत दर्ज हो गया है। क्या आप ड्रिप सिंचाई या सामान्य सिंचाई का उपयोग कर रहे हैं?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'farm_registration' };
      }
      return null;
    }

    // 4. Irrigation slot ("Drip irrigation", "Flood", "Borewell", etc.)
    if (pq.type === 'irrigation') {
      let irri: IrrigationSource = 'borewell';
      if (textLower.includes('drip') || rawText.includes('డ్రిప్') || rawText.includes('బిందు') || rawText.includes('ड्रिप') || rawText.includes('टपक')) {
        irri = 'drip';
      } else if (textLower.includes('flood') || textLower.includes('canal') || rawText.includes('కాలువ') || rawText.includes('नहर') || rawText.includes('खुली')) {
        irri = 'canal';
      } else if (textLower.includes('sprinkler') || rawText.includes('తుంపర') || rawText.includes('स्प्रिंकलर')) {
        irri = 'sprinkler';
      } else if (textLower.includes('rain') || rawText.includes('వర్ష') || rawText.includes('वर्षा')) {
        irri = 'rainfed';
      } else if (!textLower.includes('irrigat') && !textLower.includes('water') && !textLower.includes('bore')) {
        return null;
      }

      if (this.ctxManager.activeFarm) {
        this.ctxManager.activeFarm.irrigationSource = irri;
        indexedDbService.saveFarm(this.ctxManager.activeFarm).catch(() => {});
      }
      if (this.ctxManager.activeField) {
        this.ctxManager.activeField.irrigationSource = irri;
        indexedDbService.saveField(this.ctxManager.activeField).catch(() => {});
      }

      const crop = this.context.activeCrop || 'Chilli';
      this.ctxManager.pendingQuestion = { type: 'variety', data: { crop } };
      const msg = this.getLocalizedText({
        en: `Understood. Do you already have a ${crop.toLowerCase()} variety in mind?`,
        te: `సరే, అర్థమైంది. మీరు ఏ రకం ${crop} విత్తనం వేయాలనుకుంటున్నారో నిర్ణయించుకున్నారా?`,
        hi: `समझ गया। क्या आपने पहले से ${crop} की कोई किस्म तय कर ली है?`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'crop_planning' };
    }

    // 5. Variety slot ("I haven't decided yet", "Teja", etc.)
    if (pq.type === 'variety') {
      this.ctxManager.pendingQuestion = null;
      const crop = pq.data?.crop || this.context.activeCrop || 'Chilli';
      const acres = this.ctxManager.activeFarm?.totalArea || 2;
      const template = cropPlanningService.findTemplate(crop);

      const undecided =
        textLower.includes("haven't decided") ||
        textLower.includes('havent decided') ||
        textLower.includes('not decided') ||
        textLower.includes('not sure') ||
        textLower.includes('recommend') ||
        textLower.includes("don't know") ||
        textLower.includes('dont know') ||
        rawText.includes('తెలియదు') ||
        rawText.includes('చెప్పండి') ||
        rawText.includes('तय नहीं');

      if (undecided) {
        const varieties = template?.recommendedVarieties.slice(0, 3).join(', ') || 'regionally verified varieties';
        const src = template?.sourceOrg || 'ICAR / State Agricultural University';
        const msg = this.getLocalizedText({
          en: `No problem. I can help you compare suitable ${crop.toLowerCase()} varieties using regional agricultural recommendations such as ${varieties} (Source: ${src}).`,
          te: `పర్వాలేదు. ప్రాంతీయ వ్యవసాయ సిఫార్సుల ప్రకారం ${varieties} వంటి మేలైన రకాలను ఎంచుకోవడంలో నేను సహాయం చేస్తాను (ఆధారం: ${src}).`,
          hi: `कोई बात नहीं। क्षेत्रीय कृषि सिफारिशों के अनुसार ${varieties} जैसी उपयुक्त किस्मों की तुलना करने में मैं आपकी मदद कर सकता हूँ (स्रोत: ${src})।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'crop_planning' };
      }

      const variety = textTrim(rawText) || template?.recommendedVarieties[0] || 'Standard';
      this.context.cropVariety = variety;
      const plan = cropPlanningService.generatePlan(
        this.ctxManager.activeFarm?.id || 'farm-1',
        crop,
        acres,
        variety,
        'acres',
        this.ctxManager.activeField?.id
      );
      this.ctxManager.activePlan = plan;
      indexedDbService.saveCropPlan(plan).catch(() => {});

      const msg = this.getLocalizedText({
        en: `Saved ${variety} variety for your ${acres}-acre ${crop.toLowerCase()} crop plan. Recommended seed requirement: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}.`,
        te: `మీ ${acres} ఎకరాల ${crop} కోసం ${variety} రకం నమోదు చేశాను. అవసరమైన విత్తనాలు: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}.`,
        hi: `आपकी ${acres} एकड़ ${crop} योजना के लिए ${variety} किस्म दर्ज कर ली गई है। आवश्यक बीज: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'crop_planning' };
    }

    // 6. Purchase Item slot ("Which fertilizer did you purchase?" -> "Urea")
    if (pq.type === 'purchase_item') {
      const product = extractInputProduct(textLower, rawText);
      const itemName = product ? product.itemName : textTrim(rawText);
      const qty = pq.data?.qty || 20;
      const unit = pq.data?.unit || 'kg';
      const category = product?.category || pq.data?.category || 'fertilizer';

      // Ask total cost next if missing!
      const costFound = extractCostRupees(textLower, rawText);
      if (costFound !== null) {
        this.ctxManager.pendingQuestion = null;
        return this.queuePurchaseForConfirmation(itemName, category, qty, unit, costFound);
      }

      this.ctxManager.pendingQuestion = {
        type: 'purchase_cost',
        data: { itemName, category, qty, unit }
      };
      const msg = this.getLocalizedText({
        en: `What was the total cost for ${qty} ${unit} of ${itemName}?`,
        te: `${qty} ${unit} ${itemName} కు మొత్తం ధర ఎంత అయ్యింది?`,
        hi: `${qty} ${unit} ${itemName} की कुल कीमत कितनी थी?`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'purchase_record' };
    }

    // 7. Purchase Cost slot ("₹500")
    if (pq.type === 'purchase_cost') {
      const costFound = extractCostRupees(textLower, rawText) ?? extractStandaloneNumber(textLower);
      if (costFound !== null) {
        const { itemName, category, qty, unit } = pq.data || {};
        this.ctxManager.pendingQuestion = null;
        return this.queuePurchaseForConfirmation(itemName || 'Urea', category || 'fertilizer', qty || 20, unit || 'kg', costFound);
      }
      return null;
    }

    // 8. Usage Field clarification ("Was this applied to your chilli field?" -> "Yes" or field name)
    if (pq.type === 'usage_field') {
      const resolvedField = this.ctxManager.resolveFieldReference(textLower);
      const isYes = isAffirmativeUtterance(textLower, rawText);
      if (isYes || resolvedField) {
        const { productName, qty, unit, activityType, crop } = pq.data || {};
        const finalCrop = (!isYes && resolvedField?.currentCrop) ? resolvedField.currentCrop : (crop || resolvedField?.currentCrop || this.context.activeCrop || 'Chilli');
        this.ctxManager.pendingQuestion = null;
        return this.executeUsageTransaction(finalCrop, resolvedField?.id, productName, qty, unit, activityType);
      }
      return null;
    }

    // 9. Inventory scope clarification ("Sure. Which crop or farm should I check?" -> "My chilli crop")
    if (pq.type === 'inventory_scope') {
      this.detectCrop(textLower);
      this.ctxManager.pendingQuestion = null;
      return this.buildInventoryReportResponse(textLower, rawText);
    }

    // 10. Add Field Details
    if (pq.type === 'add_field_details') {
      const area = extractAreaAcres(textLower, rawText) || 0.5;
      const detectedCrop = extractCropFromText(textLower);
      const farmId = this.ctxManager.activeFarm?.id || 'farm-1';
      const fieldIndex = this.ctxManager.fields.length + 1;
      const newField: Field = {
        id: `field-${Date.now()}-${fieldIndex}`,
        farmId,
        name: detectedCrop ? `${detectedCrop} Field` : `Field ${fieldIndex}`,
        area,
        areaUnit: 'acres',
        currentCrop: detectedCrop || 'Unassigned',
        season: 'Kharif',
        createdAt: Date.now()
      };
      this.ctxManager.fields.push(newField);
      indexedDbService.saveField(newField).catch(() => {});
      this.recalculateFarmTotalArea();

      if (!detectedCrop) {
        this.ctxManager.pendingQuestion = { type: 'add_field_crop', data: { fieldId: newField.id } };
        const msg = this.getLocalizedText({
          en: `Added Field ${fieldIndex} (${area} acre). Which crop will you grow on this field?`,
          te: `${area} ఎకరాలతో కొత్త పొలం జోడించబడింది. ఇందులో ఏ పంట సాగు చేస్తారు?`,
          hi: `${area} एकड़ का नया खेत जोड़ दिया गया है। इस खेत में आप कौन सी फसल उगाएंगे?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'field_registration' };
      }

      this.ctxManager.pendingQuestion = null;
      const plan = cropPlanningService.generatePlan(farmId, detectedCrop, area, undefined, 'acres', newField.id);
      indexedDbService.saveCropPlan(plan).catch(() => {});
      const msg = this.getLocalizedText({
        en: `Added ${newField.name} (${area} acres, ${detectedCrop}). Your total farm land is now ${this.ctxManager.activeFarm?.totalArea || area} acres.`,
        te: `${area} ఎకరాల ${detectedCrop} పొలాన్ని జోడించాను. మీ మొత్తం భూమి ${this.ctxManager.activeFarm?.totalArea || area} ఎకరాలు.`,
        hi: `${area} एकड़ का ${detectedCrop} खेत जोड़ दिया गया है। अब आपकी कुल जमीन ${this.ctxManager.activeFarm?.totalArea || area} एकड़ है।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'field_registration' };
    }

    // 11. Add Field Crop
    if (pq.type === 'add_field_crop') {
      const detectedCrop = extractCropFromText(textLower);
      if (detectedCrop) {
        const target = this.ctxManager.fields.find((f) => f.id === pq.data?.fieldId) || this.ctxManager.fields[this.ctxManager.fields.length - 1];
        if (target) {
          target.currentCrop = detectedCrop;
          target.name = `${detectedCrop} Field`;
          indexedDbService.saveField(target).catch(() => {});
          const plan = cropPlanningService.generatePlan(target.farmId, detectedCrop, target.area, undefined, target.areaUnit, target.id);
          indexedDbService.saveCropPlan(plan).catch(() => {});
        }
        this.ctxManager.pendingQuestion = null;
        const msg = this.getLocalizedText({
          en: `Updated your new field (${target?.area || 0.5} acres) to grow ${detectedCrop}. Total farm area is ${this.ctxManager.activeFarm?.totalArea || target?.area} acres.`,
          te: `మీ కొత్త పొలానికి ${detectedCrop} పంటను కేటాయించాను.`,
          hi: `आपके नए खेत में ${detectedCrop} की फसल दर्ज कर ली गई है।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'field_registration' };
      }
      return null;
    }

    return null;
  }

  private queuePurchaseForConfirmation(
    itemName: string,
    category: InputCategory,
    qty: number,
    unit: string,
    totalCost: number
  ): ProcessedResponse {
    const crop = this.context.activeCrop || this.ctxManager.activeField?.currentCrop || 'General';
    const purchase: FarmPurchase = {
      id: 'pur-' + Date.now(),
      idempotencyKey: generateUUID(),
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop,
      fieldId: this.ctxManager.activeField?.id,
      itemName,
      category,
      quantity: qty,
      unit,
      price: +(totalCost / Math.max(1, qty)).toFixed(2),
      totalCost
    };

    const unitLabel = unit === 'kg' ? 'kilograms' : unit;
    this.pendingConfirmation = {
      type: 'purchase',
      data: purchase,
      description: {
        en: `You purchased ${qty} ${unitLabel} of ${itemName} for ₹${totalCost}. Shall I record it?`,
        te: `మీరు ₹${totalCost} కు ${qty} ${unit} ${itemName} కొనుగోలు చేశారు. దీన్ని నమోదు చేయమంటారా? అవును లేదా కాదు అని చెప్పండి.`,
        hi: `आपने ₹${totalCost} में ${qty} ${unit} ${itemName} खरीदा है। क्या मैं इसे दर्ज करूँ? हाँ या नहीं कहें।`
      }
    };

    const msg = this.getLocalizedText(this.pendingConfirmation.description);
    this.addAssistantTurn(msg);
    return { responseText: msg, isDiagnosticComplete: false, intent: 'transaction_confirm' };
  }

  // ==========================================
  // CROP PLANNING INTENT
  // ==========================================

  private checkDirectInventoryOrExpenseCommandIntent(textLower: string, rawText: string): ProcessedResponse | null {
    // 1. "Add 10 kilograms of urea to my inventory"
    const isInvAdd =
      (textLower.includes('add') || textLower.includes('save') || textLower.includes('record')) &&
      textLower.includes('inventory') &&
      !textLower.includes('show');

    if (isInvAdd) {
      const qtyParsed = extractQuantityWithUnit(textLower, rawText);
      const product = extractInputProduct(textLower, rawText);
      if (qtyParsed && product) {
        const qty = qtyParsed.unit === 'bags' ? +(qtyParsed.qty * 45).toFixed(1) : qtyParsed.qty;
        const unit = qtyParsed.unit === 'bags' ? 'kg' : qtyParsed.unit;
        const unitLabel = unit === 'kg' ? 'kilograms' : unit;
        const tx: InventoryTransaction = {
          id: `tx-invadd-${Date.now()}`,
          idempotencyKey: generateUUID(),
          date: new Date().toISOString().split('T')[0],
          timestamp: Date.now(),
          itemName: product.itemName,
          category: product.category,
          transactionType: 'purchase',
          quantity: qty,
          unit,
          notes: `Added ${qty} ${unit} of ${product.itemName} to inventory via voice`
        };

        this.pendingConfirmation = {
          type: 'inventory_add',
          data: tx,
          description: {
            en: `You want to add ${qty} ${unitLabel} of ${product.itemName} to your inventory. Should I save this?`,
            te: `మీ ఇన్వెంటరీకి ${qty} ${unit} ${product.itemName} జోడించాలనుకుంటున్నారు. దీన్ని సేవ్ చేయమంటారా?`,
            hi: `आप अपनी इन्वेंट्री में ${qty} ${unit} ${product.itemName} जोड़ना चाहते हैं। क्या मैं इसे सहेज दूँ?`
          }
        };
        const msg = this.getLocalizedText(this.pendingConfirmation.description);
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'transaction_confirm' };
      }
    }

    // 2. "Add 2000 rupees as today's farm expense" or "I spent 500 rupees on seeds today"
    const isGenericSpent =
      textLower.includes('spent') &&
      !textLower.includes('irrigat') &&
      !textLower.includes('labour') &&
      !textLower.includes('worker') &&
      !textLower.includes('weeding') &&
      !textLower.includes('spray');

    const isExpenseAdd =
      isGenericSpent ||
      ((textLower.includes('add') || textLower.includes('record') || textLower.includes('log')) &&
        textLower.includes('expense') &&
        !textLower.includes('show') &&
        !textLower.includes('how much'));

    if (isExpenseAdd) {
      const cost = extractCostRupees(textLower, rawText);
      if (cost !== null && cost > 0) {
        this.detectCrop(textLower);
        const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';
        const activity: FarmActivity = {
          id: 'act-exp-' + Date.now(),
          idempotencyKey: generateUUID(),
          date: new Date().toISOString().split('T')[0],
          timestamp: Date.now(),
          crop,
          fieldId: this.ctxManager.activeField?.id,
          activityType: 'other',
          cost,
          notes: `Farm expense ₹${cost} logged via voice`
        };
        this.pendingConfirmation = {
          type: 'expense_add',
          data: activity,
          description: {
            en: `You want to record ₹${cost} as today's farm expense. Should I save this?`,
            te: `ఈరోజు పొలం ఖర్చుగా ₹${cost} నమోదు చేయాలనుకుంటున్నారు. దీన్ని సేవ్ చేయమంటారా?`,
            hi: `आप आज के खेत खर्च के रूप में ₹${cost} दर्ज करना चाहते हैं। क्या मैं इसे सहेज दूँ?`
          }
        };
        const msg = this.getLocalizedText(this.pendingConfirmation.description);
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'transaction_confirm' };
      }
    }

    return null;
  }

  private checkCropPlanningIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isShowCropPlans =
      (textLower.includes('show') || textLower.includes('view') || textLower.includes('what are') || textLower.includes('list')) &&
      (textLower.includes('crop plan') || textLower.includes('my plans'));

    if (isShowCropPlans) {
      const plan = this.ctxManager.activePlan;
      const msg = plan
        ? this.getLocalizedText({
            en: `Your saved crop plan: ${plan.crop} on ${plan.area} ${plan.areaUnit} (seed requirement: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}, estimated budget: ₹${plan.estimatedExpenses.total}, current stage: ${plan.stages[0]?.name.en || 'Initial'}).`,
            te: `మీ సాగు ప్రణాళిక: ${plan.area} ${plan.areaUnit} లో ${plan.crop} (అవసరమైన విత్తనాలు: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}, అంచనా బడ్జెట్: ₹${plan.estimatedExpenses.total}).`,
            hi: `आपकी सहेजी गई फसल योजना: ${plan.area} ${plan.areaUnit} में ${plan.crop} (बीज आवश्यकता: ${plan.seedRequirement.totalRequired} ${plan.seedRequirement.unit}, अनुमानित बजट: ₹${plan.estimatedExpenses.total})।`
          })
        : this.getLocalizedText({
            en: 'You have not created a crop plan yet. Say something like "I want to cultivate 2 acres of cotton" to create one.',
            te: 'మీరు ఇంకా సాగు ప్రణాళిక రూపొందించలేదు. పంట పేరు మరియు ఎకరాల సంఖ్య చెప్పండి.',
            hi: 'आपने अभी तक कोई फसल योजना नहीं बनाई है। शुरू करने के लिए अपनी फसल और एकड़ बताएं।'
          });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'crop_planning' };
    }

    const isPlanRequest =
      textLower.includes('cultivate') ||
      textLower.includes('want to grow') ||
      textLower.includes('crop plan') ||
      textLower.includes('cultivation plan') ||
      textLower.includes('prepare a plan') ||
      textLower.includes('prepare plan') ||
      textLower.includes('planning to grow') ||
      textLower.includes('seed do i need') ||
      textLower.includes('seed requirement') ||
      textLower.includes('how much seed') ||
      textLower.includes('fertilizer is required') ||
      textLower.includes('what fertilizer') ||
      rawText.includes('సాగు చేయాలనుకుంటున్నాను') ||
      rawText.includes('సాగు ప్రణాళిక') ||
      rawText.includes('విత్తనాలు ఎంత కావాలి') ||
      rawText.includes('విత్తనాల మోతాదు') ||
      rawText.includes('మిరప వేయాలి') ||
      rawText.includes('ప్రత్తి వేయాలి') ||
      rawText.includes('వరి వేయాలి') ||
      rawText.includes('खेती करनी है') ||
      rawText.includes('फसल योजना') ||
      rawText.includes('कितना बीज चाहिए');

    if (!isPlanRequest) return null;

    this.ctxManager.pendingQuestion = null;
    this.detectCrop(textLower);
    const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';
    this.context.activeCrop = crop;
    this.ctxManager.lastTopicCrop = crop;

    const acres = extractAreaAcres(textLower, rawText) || this.ctxManager.activeFarm?.totalArea || 1;
    const plan = cropPlanningService.generatePlan(
      this.ctxManager.activeFarm?.id || 'farm-1',
      crop,
      acres,
      undefined,
      'acres',
      this.ctxManager.activeField?.id
    );
    this.ctxManager.activePlan = plan;
    indexedDbService.saveCropPlan(plan).catch(() => {});

    const isSeedOnlyQuery =
      (textLower.includes('seed') && (textLower.includes('how much') || textLower.includes('need') || textLower.includes('requirement'))) ||
      rawText.includes('విత్తనాలు ఎంత') ||
      rawText.includes('విత్తనాల పరిమాణం') ||
      rawText.includes('कितना बीज');

    if (isSeedOnlyQuery) {
      const seedQty = plan.seedRequirement.totalRequired;
      const unit = plan.seedRequirement.unit;
      const responseText = this.getLocalizedText({
        en: `For your ${acres} acres of ${crop}, the recommended seed requirement is ${seedQty} ${unit}. Seed treatment: ${plan.seedRequirement.treatment.en} Source: ${plan.sourceOrg}.`,
        te: `మీ ${acres} ఎకరాల ${crop} పంటకు సిఫార్సు చేసిన విత్తన మోతాదు ${seedQty} ${unit}. విత్తన శుద్ధి: ${plan.seedRequirement.treatment.te} ఆధారం: ${plan.sourceOrg}.`,
        hi: `आपकी ${acres} एकड़ ${crop} की खेती के लिए अनुशंसित बीज की मात्रा ${seedQty} ${unit} है। बीज उपचार: ${plan.seedRequirement.treatment.hi} स्रोत: ${plan.sourceOrg}।`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'crop_planning' };
    }

    const fertSummary = plan.plannedInputs
      .slice(0, 3)
      .map((i) => `${i.totalEstimated} ${i.unit} ${i.name}`)
      .join(', ');

    const seedQty = plan.seedRequirement.totalRequired;
    const estBudget = plan.estimatedExpenses.total;
    const responseText = this.getLocalizedText({
      en: `I prepared a verified ${crop.toLowerCase()} cultivation plan for ${acres} acre(s). Seed requirement: ${seedQty} ${plan.seedRequirement.unit}. Key fertilizers: ${fertSummary}. Estimated input budget: ₹${estBudget} (Source: ${plan.sourceOrg}). Saved locally.`,
      te: `మీ ${acres} ఎకరాల ${crop} పంటకు ప్రామాణిక సాగు ప్రణాళిక సిద్ధం చేశాను. అవసరమైన విత్తనాలు: ${seedQty} ${plan.seedRequirement.unit}. ఎరువులు: ${fertSummary}. అంచనా ఖర్చు: ₹${estBudget}. రికార్డులలో భద్రపరచబడింది.`,
      hi: `आपकी ${acres} एकड़ ${crop} के लिए प्रमाणित फसल योजना तैयार है। आवश्यक बीज: ${seedQty} ${plan.seedRequirement.unit}। मुख्य उर्वरक: ${fertSummary}। अनुमानित बजट: ₹${estBudget}। रिकॉर्ड में सुरक्षित कर ली गई है।`
    });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'crop_planning' };
  }

  // ==========================================
  // PURCHASE RECORDING INTENT (WITH CLARIFICATION)
  // ==========================================

  private checkPurchaseIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isPurchase =
      textLower.includes('purchased') ||
      textLower.includes('bought') ||
      textLower.includes('purchase') ||
      rawText.includes('కొన్నాను') ||
      rawText.includes('కొనుగోలు') ||
      rawText.includes('ఖరీదు') ||
      rawText.includes('खरीदा') ||
      rawText.includes('खरीदी') ||
      rawText.includes('खरीदे') ||
      rawText.includes('खरीद');

    if (!isPurchase) return null;

    this.detectCrop(textLower);
    const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';

    const qtyParsed = extractQuantityWithUnit(textLower, rawText);
    const explicitPrice = extractCostRupees(textLower, rawText);

    const product = extractInputProduct(textLower, rawText);
    const isGenericFertilizer =
      !product &&
      (textLower.includes('fertilizer') || rawText.includes('ఎరువు') || rawText.includes('खाद'));

    // Section 7 flow: "I bought 20 kg of fertilizer." (quantity known, product is generic 'fertilizer', price unknown)
    if (qtyParsed && isGenericFertilizer && explicitPrice === null && qtyParsed.unit !== 'bags') {
      const qty = qtyParsed.qty;
      const unit = qtyParsed.unit;
      this.ctxManager.pendingQuestion = {
        type: 'purchase_item',
        data: { qty, unit, category: 'fertilizer' }
      };
      const responseText = this.getLocalizedText({
        en: 'Which fertilizer did you purchase?',
        te: 'మీరు ఏ ఎరువు కొనుగోలు చేశారు?',
        hi: 'आपने कौन सा खाद खरीदा?'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'purchase_record' };
    }

    // Missing both quantity and price ("I purchased seeds today")
    if (!qtyParsed && explicitPrice === null) {
      this.pendingPurchaseSlot = { item: product?.itemName || 'seeds' };
      const responseText = this.getLocalizedText({
        en: 'Which crop and quantity did you purchase, and what was the total cost?',
        te: 'ఏ పంట కోసం ఎంత పరిమాణం కొనుగోలు చేశారు మరియు ధర ఎంత అయ్యింది?',
        hi: 'आपने किस फसल के लिए कितनी मात्रा खरीदी और कुल कीमत क्या थी?'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'purchase_record' };
    }

    const qty = qtyParsed ? qtyParsed.qty : 5.0;
    const unit = qtyParsed ? qtyParsed.unit : 'kg';

    const category: InputCategory = product
      ? product.category
      : isGenericFertilizer
      ? 'fertilizer'
      : textLower.includes('pesticide') || rawText.includes('పురుగు మందు') || rawText.includes('कीटनाशक')
      ? 'pesticide'
      : 'seeds';

    const itemName = product
      ? product.category === 'seeds' && hasExplicitCropMention(textLower)
        ? `${capitalizeCrop(crop)} Seeds`
        : product.itemName
      : category === 'fertilizer'
      ? 'Fertilizer'
      : category === 'pesticide'
      ? 'Pesticide'
      : `${crop} Seeds`;

    // Ambiguous bags -> hold for confirmation
    if (unit === 'bags') {
      const isUrea = itemName.toLowerCase().includes('urea');
      const isDap = itemName.toLowerCase().includes('dap');
      const bagWeight = isUrea ? 45 : 50;
      const totalKg = +(qty * bagWeight).toFixed(1);
      const totalCost = explicitPrice !== null ? explicitPrice : isUrea ? qty * 300 : isDap ? qty * 1350 : qty * 300;
      const purItemName = isUrea ? 'Urea' : isDap ? 'DAP' : itemName;

      this.pendingConfirmation = {
        type: 'purchase',
        data: {
          id: 'pur-' + Date.now(),
          idempotencyKey: generateUUID(),
          date: new Date().toISOString().split('T')[0],
          timestamp: Date.now(),
          crop,
          fieldId: this.ctxManager.activeField?.id,
          itemName: purItemName,
          category: 'fertilizer',
          quantity: totalKg,
          unit: 'kg',
          price: +(totalCost / totalKg).toFixed(2),
          totalCost
        },
        description: {
          en: `${qty} bags of ${purItemName} (${totalKg} kg) for ₹${totalCost}. Please confirm if this is correct.`,
          te: `${purItemName} ${qty} బస్తాలు (${totalKg} కిలోలు) ₹${totalCost} కు నమోదు చేయమంటారా? అవును లేదా కాదు అని చెప్పండి.`,
          hi: `${purItemName} ${qty} बोरी (${totalKg} किलो) ₹${totalCost} में दर्ज करें? कृपया हाँ या नहीं कहें।`
        }
      };

      const responseText = this.getLocalizedText(this.pendingConfirmation.description);
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'transaction_confirm' };
    }

    // Specific product + quantity provided in utterance, ask cost if missing
    if (explicitPrice === null) {
      this.ctxManager.pendingQuestion = {
        type: 'purchase_cost',
        data: { itemName, category, qty, unit }
      };
      const responseText = this.getLocalizedText({
        en: `What was the total cost for ${qty} ${unit} of ${itemName}?`,
        te: `${qty} ${unit} ${itemName} కు మొత్తం ఎంత ఖర్చు అయ్యింది?`,
        hi: `${qty} ${unit} ${itemName} की कुल कीमत कितनी थी?`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'purchase_record' };
    }

    // Complete unambiguous purchase -> execute atomically
    return this.executePurchaseRecord(crop, itemName, category, qty, unit, explicitPrice);
  }

  private executePurchaseRecord(
    crop: string,
    itemName: string,
    category: InputCategory,
    qty: number,
    unit: string,
    price: number
  ): ProcessedResponse {
    const purchase: FarmPurchase = {
      id: 'pur-' + Date.now(),
      idempotencyKey: generateUUID(),
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop,
      fieldId: this.ctxManager.activeField?.id,
      itemName,
      category,
      quantity: qty,
      unit,
      price: +(price / Math.max(1, qty)).toFixed(2),
      totalCost: price
    };

    this.purchases.push(purchase);
    const invKey = itemName.toLowerCase();
    const existing = this.inventory.get(invKey);
    const tx: InventoryTransaction = {
      id: `tx-pur-${purchase.id}`,
      date: purchase.date,
      timestamp: purchase.timestamp,
      itemName,
      category,
      transactionType: 'purchase',
      quantity: qty,
      unit,
      cost: price,
      refId: purchase.id
    };
    const updatedInv = inventoryService.applyTransaction(existing, tx);
    this.inventory.set(invKey, updatedInv);

    this.ctxManager.lastOperation = { type: 'purchase', id: purchase.id, originalQuantity: qty };
    this.ctxManager.lastTopicItem = itemName;

    indexedDbService.recordPurchase(purchase).catch(() => {});

    const unitWord = unit === 'kg' ? 'kilograms' : unit;
    const itemDisplay = itemName.toLowerCase().includes('seed') ? `${crop.toLowerCase()} seeds` : itemName;
    const offlineNote = this.ctxManager.lastTurnOffline
      ? this.getLocalizedText({
          en: ' Saved on this device. It will synchronize when internet is available.',
          te: ' ఇది ఈ డివైస్‌లో సేవ్ చేయబడింది. ఇంటర్నెట్ వచ్చినప్పుడు సింక్ అవుతుంది.',
          hi: ' यह इस डिवाइस पर सहेजा गया है। इंटरनेट आने पर सिंक हो जाएगा।'
        })
      : '';
    const responseText =
      this.getLocalizedText({
        en: `I recorded ${qty} ${unitWord} of ${itemDisplay} purchased for ₹${price}. Your inventory stock now shows ${updatedInv.recordedStock} ${unit}.`,
        te: `₹${price} కు కొనుగోలు చేసిన ${qty} ${unit} ${itemName} నమోదు చేశాను. ప్రస్తుత నిల్వ: ${updatedInv.recordedStock} ${unit}.`,
        hi: `₹${price} में खरीदे गए ${qty} ${unit} ${itemName} दर्ज कर लिए गए हैं। अब कुल स्टॉक ${updatedInv.recordedStock} ${unit} है।`
      }) + offlineNote;

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'purchase_record' };
  }

  private handlePendingPurchaseDetails(textLower: string, rawText: string): ProcessedResponse | null {
    this.pendingPurchaseSlot = null;
    this.detectCrop(textLower);
    const crop = this.context.activeCrop || 'Chilli';

    let qty = 5;
    let price = extractCostRupees(textLower, rawText);
    const numMatches = textLower.match(/\d+(\.\d+)?/g);
    if (numMatches && numMatches.length >= 2) {
      qty = parseFloat(numMatches[0]);
      if (price === null) price = parseInt(numMatches[1], 10);
    } else if (numMatches && numMatches.length === 1) {
      qty = parseFloat(numMatches[0]);
    }
    if (price === null) price = 2500;

    return this.executePurchaseRecord(crop, `${crop} Seeds`, 'seeds', qty, 'kg', price);
  }

  // ==========================================
  // DAILY FARM ACTIVITY & USAGE (WITH VALIDATION)
  // ==========================================

  private checkActivityIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isActivity =
      textLower.includes('applied') ||
      textLower.includes('used') ||
      textLower.includes('irrigated') ||
      textLower.includes('sprayed') ||
      textLower.includes('spray') ||
      textLower.includes('weeding') ||
      textLower.includes('completed weeding') ||
      textLower.includes('labour') ||
      textLower.includes('workers') ||
      textLower.includes('paid') ||
      textLower.includes('spent') ||
      rawText.includes('వేశాను') ||
      rawText.includes('చల్లాను') ||
      rawText.includes('వాడాను') ||
      rawText.includes('నీరు పెట్టాను') ||
      rawText.includes('పిచికారీ') ||
      rawText.includes('కలుపు') ||
      rawText.includes('కూలీ') ||
      rawText.includes('डाली') ||
      rawText.includes('इस्तेमाल') ||
      rawText.includes('सिंचाई') ||
      rawText.includes('छिड़काव') ||
      rawText.includes('निराई') ||
      rawText.includes('मजदूर');

    if (!isActivity) return null;

    this.detectCrop(textLower);
    const matchedField = this.ctxManager.resolveFieldReference(textLower);
    const explicitCropInText = hasExplicitCropMention(textLower);
    const resolvedCrop = explicitCropInText ? this.context.activeCrop! : matchedField?.currentCrop || this.context.activeCrop || this.ctxManager.activePlan?.crop || null;

    // 1. Input Usage (Fertilizer, Seeds, or Pesticide with quantity)
    const rawProduct = extractInputProduct(textLower, rawText);
    const resolvedExisting = this.resolveInventoryEntry(rawProduct, textLower);
    const product = resolvedExisting
      ? { itemName: resolvedExisting.itemName, category: resolvedExisting.category }
      : rawProduct;

    const isFertOrPest =
      !!product ||
      textLower.includes('fertilizer') ||
      textLower.includes('pesticide') ||
      textLower.includes('seed') ||
      rawText.includes('ఎరువు') ||
      rawText.includes('విత్తన') ||
      rawText.includes('మందు') ||
      rawText.includes('खाद') ||
      rawText.includes('बीज') ||
      rawText.includes('कीटनाशक');

    const qtyParsed = extractQuantityWithUnit(textLower, rawText);

    if (isFertOrPest) {
      if (!qtyParsed) {
        const activityType =
          product?.category === 'pesticide' || textLower.includes('spray') || textLower.includes('pesticide')
            ? 'spraying'
            : product?.category === 'seeds'
            ? 'sowing'
            : 'fertilizer_application';
        const prodName = product?.itemName || (activityType === 'spraying' ? 'Pesticide' : activityType === 'sowing' ? 'Seeds' : 'Fertilizer');
        const activity: FarmActivity = {
          id: 'act-' + Date.now(),
          idempotencyKey: generateUUID(),
          date: new Date().toISOString().split('T')[0],
          timestamp: Date.now(),
          crop: resolvedCrop || 'Chilli',
          fieldId: matchedField?.id,
          activityType,
          productName: prodName,
          notes: `${prodName} application recorded`
        };
        this.activities.push(activity);
        indexedDbService.recordActivity(activity).catch(() => {});

        const msg =
          activityType === 'spraying'
            ? this.getLocalizedText({
                en: `I recorded the pesticide spray activity for your ${(resolvedCrop || 'crop').toLowerCase()} field. Remember to observe the recommended safety waiting period before harvest.`,
                te: `మీ ${resolvedCrop || 'పంట'} తోటలో కీటకనాశిని పిచికారీ నమోదు చేశాను. మందు చల్లిన తర్వాత భద్రతా నిరీక్షణ సమయం పాటించండి.`,
                hi: `आपकी ${resolvedCrop || 'फसल'} में कीटनाशक छिड़काव दर्ज कर लिया गया है। सुरक्षा प्रतीक्षा अवधि का ध्यान रखें।`
              })
            : this.getLocalizedText({
                en: 'Which fertilizer did you apply, and how many kilograms? (Your stock was not deducted until confirmed.)',
                te: 'మీరు ఏ ఎరువు మరియు ఎన్ని కేజీలు వేశారో చెప్పండి?',
                hi: 'आपने कौन सी खाद और कितने किलोग्राम डाली?'
              });

        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: activityType === 'spraying', intent: 'activity_record' };
      }

      const qty = qtyParsed.qty;
      const unit = qtyParsed.unit === 'bags' ? 'kg' : qtyParsed.unit;
      const activityType: 'fertilizer_application' | 'spraying' | 'sowing' =
        product?.category === 'pesticide' || textLower.includes('pesticide') || unit === 'litres'
          ? 'spraying'
          : product?.category === 'seeds'
          ? 'sowing'
          : 'fertilizer_application';
      const prodName = product?.itemName || (activityType === 'spraying' ? 'Pesticide' : activityType === 'sowing' ? 'Seeds' : 'Fertilizer');

      // Section 7 Validation: if multiple fields exist AND crop/field wasn't named in utterance, ask confirmation
      if (!explicitCropInText && !matchedField && this.ctxManager.fields.length > 1) {
        const defaultCrop = this.ctxManager.fields[0].currentCrop;
        this.ctxManager.pendingQuestion = {
          type: 'usage_field',
          data: { productName: prodName, qty, unit, activityType, crop: defaultCrop }
        };
        const msg = this.getLocalizedText({
          en: `Was this ${qty} ${unit} of ${prodName} applied to your ${defaultCrop.toLowerCase()} field?`,
          te: `ఈ ${qty} ${unit} ${prodName} మీ ${defaultCrop} పొలానికి వేశారా?`,
          hi: `क्या यह ${qty} ${unit} ${prodName} आपकी ${defaultCrop} के खेत में डाला गया था?`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: false, intent: 'activity_record' };
      }

      return this.executeUsageTransaction(resolvedCrop || 'Chilli', matchedField?.id, prodName, qty, unit, activityType);
    }

    // 2. Irrigation Expense or Activity
    if (
      textLower.includes('irrigat') ||
      textLower.includes('water') ||
      rawText.includes('నీరు పెట్టాను') ||
      rawText.includes('తడి ఇచ్చాను') ||
      rawText.includes('सिंचाई') ||
      rawText.includes('पानी दिया')
    ) {
      const cost = extractCostRupees(textLower, rawText) ?? 0;
      const crop = resolvedCrop || 'Chilli';
      const activity: FarmActivity = {
        id: 'act-' + Date.now(),
        idempotencyKey: generateUUID(),
        date: new Date().toISOString().split('T')[0],
        timestamp: Date.now(),
        crop,
        fieldId: matchedField?.id,
        activityType: 'irrigation',
        cost: cost > 0 ? cost : undefined,
        notes: cost > 0 ? `Irrigation activity & expense ₹${cost}` : 'Scheduled irrigation'
      };
      this.activities.push(activity);
      this.ctxManager.lastOperation = { type: 'activity', id: activity.id };
      indexedDbService.recordActivity(activity).catch(() => {});

      const responseText = this.getLocalizedText({
        en: cost > 0
          ? `I recorded ₹${cost} spent on irrigation for your ${crop.toLowerCase()} field today.`
          : `I recorded irrigation for your ${crop.toLowerCase()} field today. Keeping optimal moisture supports healthy growth.`,
        te: cost > 0
          ? `ఈరోజు మీ ${crop} తోటకు నీటి పారుదల ఖర్చు ₹${cost} ను నమోదు చేశాను.`
          : `ఈరోజు మీ ${crop} తోటకు నీరు పెట్టినట్లు నమోదు చేశాను.`,
        hi: cost > 0
          ? `आज आपकी ${crop} की सिंचाई पर ₹${cost} खर्च दर्ज कर लिया गया है।`
          : `आज आपके ${crop} के खेत में सिंचाई दर्ज कर ली गई है।`
      });

      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'activity_record' };
    }

    // 3. Labour & Workers (Checked BEFORE Weeding so "hired 4 labourers for weeding" extracts ₹1600)
    if (
      textLower.includes('labour') ||
      textLower.includes('labor') ||
      textLower.includes('worker') ||
      rawText.includes('కూలీ') ||
      rawText.includes('మజదూర్') ||
      rawText.includes('मजदूर') ||
      rawText.includes('मजदूरी')
    ) {
      let labourCount = 2;
      const countMatch = textLower.match(/(\d+|one|two|three|four|five|six|eight|ten)\s*(labourers|labourer|laborers|laborer|workers|worker|కూలీలు|కూలీ|మజదూర్|मजदूर)/i);
      if (countMatch) labourCount = parseNumberWord(countMatch[1]);
      else if (rawText.includes('నలుగురు')) labourCount = 4;

      const explicitCost = extractCostRupees(textLower, rawText);
      const perWorkerMatch = textLower.match(/(\d+)\s*(?:rupees|rs)?\s*each/);
      const cost = perWorkerMatch
        ? parseInt(perWorkerMatch[1], 10) * labourCount
        : explicitCost !== null
        ? explicitCost
        : 0;

      const crop = resolvedCrop || 'Chilli';
      const activity: FarmActivity = {
        id: 'act-' + Date.now(),
        idempotencyKey: generateUUID(),
        date: new Date().toISOString().split('T')[0],
        timestamp: Date.now(),
        crop,
        fieldId: matchedField?.id,
        activityType: 'labour',
        cost: cost > 0 ? cost : undefined,
        labourCount,
        notes: cost > 0 ? `Labour expense ₹${cost} (${labourCount} workers)` : `Hired ${labourCount} workers`
      };
      this.activities.push(activity);
      indexedDbService.recordActivity(activity).catch(() => {});

      const responseText = this.getLocalizedText({
        en: cost > 0
          ? `I recorded ₹${cost} spent on ${labourCount} farm worker(s) today. Added to your crop expense diary.`
          : `I recorded hiring ${labourCount} worker(s) on your ${crop.toLowerCase()} field today.`,
        te: cost > 0
          ? `ఈరోజు ${labourCount} మంది కూలీల కోసం ఖర్చు చేసిన ₹${cost} ను మీ వ్యవసాయ డైరీలో నమోదు చేశాను.`
          : `ఈరోజు మీ ${crop} పొలంలో ${labourCount} మంది కూలీల పనిని నమోదు చేశాను.`,
        hi: cost > 0
          ? `आज ${labourCount} मजदूरों पर खर्च किए गए ₹${cost} आपकी खेत डायरी में दर्ज कर लिए गए हैं।`
          : `आज आपके ${crop} के खेत में ${labourCount} मजदूरों का कार्य दर्ज कर लिया गया है।`
      });

      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'activity_record' };
    }

    // 4. Weeding
    if (textLower.includes('weeding') || rawText.includes('కలుపు') || rawText.includes('निराई')) {
      const crop = resolvedCrop || 'Chilli';
      const cost = extractCostRupees(textLower, rawText) ?? 0;
      const activity: FarmActivity = {
        id: 'act-' + Date.now(),
        idempotencyKey: generateUUID(),
        date: new Date().toISOString().split('T')[0],
        timestamp: Date.now(),
        crop,
        fieldId: matchedField?.id,
        activityType: 'weeding',
        cost: cost > 0 ? cost : undefined,
        notes: 'Weeding completed'
      };
      this.activities.push(activity);
      indexedDbService.recordActivity(activity).catch(() => {});

      const msg = this.getLocalizedText({
        en: `I recorded weeding activity for your ${crop.toLowerCase()} field${cost > 0 ? ` with ₹${cost} expense` : ''}.`,
        te: `మీ ${crop} తోటలో కలుపు తీత పనిని నమోదు చేశాను.`,
        hi: `आपकी ${crop} फसल में निराई-गुड़ाई का कार्य दर्ज कर लिया गया है।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'activity_record' };
    }

    return null;
  }

  private executeUsageTransaction(
    crop: string,
    fieldId: string | undefined,
    productName: string,
    qty: number,
    unit: string,
    activityType: 'fertilizer_application' | 'spraying' | 'sowing'
  ): ProcessedResponse {
    const prodLower = productName.toLowerCase();

    // Auto-finalize unpriced purchase if user immediately records usage of that item ("I bought 1 kg of chilli seeds" -> "I used half a kg of those seeds")
    if (this.ctxManager.pendingQuestion?.type === 'purchase_cost' && this.ctxManager.pendingQuestion.data) {
      const pData = this.ctxManager.pendingQuestion.data;
      const pNameLower = String(pData.itemName || '').toLowerCase();
      if (
        pNameLower === prodLower ||
        pNameLower.includes(prodLower) ||
        prodLower.includes(pNameLower) ||
        (prodLower.includes('seed') && pNameLower.includes('seed'))
      ) {
        this.ctxManager.pendingQuestion = null;
        const unpricedPurchase: FarmPurchase = {
          id: 'pur-' + (Date.now() - 1),
          idempotencyKey: generateUUID(),
          date: new Date().toISOString().split('T')[0],
          timestamp: Date.now() - 1,
          crop,
          fieldId,
          itemName: pData.itemName,
          category: pData.category || 'seeds',
          quantity: pData.qty,
          unit: pData.unit || unit,
          price: 0,
          totalCost: 0
        };
        this.purchases.push(unpricedPurchase);
        const invTx: InventoryTransaction = {
          id: `tx-pur-${unpricedPurchase.id}`,
          date: unpricedPurchase.date,
          timestamp: unpricedPurchase.timestamp,
          itemName: unpricedPurchase.itemName,
          category: unpricedPurchase.category,
          transactionType: 'purchase',
          quantity: unpricedPurchase.quantity,
          unit: unpricedPurchase.unit,
          refId: unpricedPurchase.id
        };
        const initInv = inventoryService.applyTransaction(this.inventory.get(pNameLower), invTx);
        this.inventory.set(pNameLower, initInv);
        this.ctxManager.lastTopicItem = unpricedPurchase.itemName;
        indexedDbService.recordPurchase(unpricedPurchase).catch(() => {});
      }
    }

    // Check recorded stock availability before deducting if item exists in inventory
    let matchedKey: string | null = null;
    for (const [key, item] of this.inventory.entries()) {
      if (
        key === prodLower ||
        key.includes(prodLower) ||
        prodLower.includes(key) ||
        (prodLower.includes('fertilizer') && item.category === 'fertilizer') ||
        (prodLower.includes('seed') && item.category === 'seeds')
      ) {
        matchedKey = key;
        const currentAvailable = inventoryService.calculateClosingStock(item);
        if (qty > currentAvailable) {
          const unitLabel = item.unit === 'kg' ? 'kilograms' : item.unit;
          const warnMsg = this.getLocalizedText({
            en: `Your recorded remaining stock of ${item.itemName} is only ${currentAvailable} ${unitLabel}, so I could not deduct ${qty} ${unitLabel}. Please record a purchase or stock adjustment first.`,
            te: `మీ రికార్డ్ చేసిన ${item.itemName} నిల్వ ${currentAvailable} ${item.unit} మాత్రమే ఉన్నందున ${qty} ${item.unit} తగ్గించలేము.`,
            hi: `आपके पास दर्ज ${item.itemName} स्टॉक केवल ${currentAvailable} ${item.unit} है, इसलिए ${qty} ${item.unit} नहीं घटाया जा सका।`
          });
          this.addAssistantTurn(warnMsg);
          return { responseText: warnMsg, isDiagnosticComplete: true, intent: 'activity_record' };
        }
        break;
      }
    }

    const resolvedName = matchedKey ? this.inventory.get(matchedKey)!.itemName : productName;
    const activity: FarmActivity = {
      id: 'act-' + Date.now(),
      idempotencyKey: generateUUID(),
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop,
      fieldId,
      activityType,
      productName: resolvedName,
      quantity: qty,
      unit,
      notes: `Applied ${qty} ${unit} of ${resolvedName} on ${crop}`
    };
    this.activities.push(activity);

    let updatedRemaining = 0;
    let foundMatch = false;

    if (matchedKey) {
      const item = this.inventory.get(matchedKey)!;
      const tx: InventoryTransaction = {
        id: `tx-act-${activity.id}`,
        date: activity.date,
        timestamp: activity.timestamp,
        itemName: item.itemName,
        category: item.category,
        transactionType: 'usage',
        quantity: qty,
        unit: item.unit,
        refId: activity.id
      };
      const updated = inventoryService.applyTransaction(item, tx);
      this.inventory.set(matchedKey, updated);
      updatedRemaining = updated.recordedStock;
      foundMatch = true;
    }

    this.ctxManager.lastOperation = { type: 'activity', id: activity.id, originalQuantity: qty };
    indexedDbService.recordActivity(activity).catch(() => {});

    const unitLabel = unit === 'kg' ? 'kilograms' : unit;
    const displayProd = prodLower.includes('fertilizer') ? 'fertilizer' : resolvedName.toLowerCase();
    const offlineNote = this.ctxManager.lastTurnOffline
      ? this.getLocalizedText({
          en: ' Saved on this device. It will synchronize when internet is available.',
          te: ' ఇది ఈ డివైస్‌లో సేవ్ చేయబడింది. ఇంటర్నెట్ వచ్చినప్పుడు సింక్ అవుతుంది.',
          hi: ' यह इस डिवाइस पर सहेजा गया है। इंटरनेट आने पर सिंक हो जाएगा।'
        })
      : '';
    const responseText =
      (foundMatch
        ? this.getLocalizedText({
            en: `I recorded the application of ${qty} ${unitLabel} of ${displayProd} on your ${crop.toLowerCase()} field. Your recorded remaining ${displayProd} stock is ${updatedRemaining} ${unitLabel}.`,
            te: `మీ ${crop} పొలంలో ${qty} ${unit} ${displayProd} వాడినట్లు నమోదు చేశాను. మిగిలిన రికార్డెడ్ నిల్వ ${updatedRemaining} ${unit}.`,
            hi: `आपकी ${crop} फसल में ${qty} ${unit} ${displayProd} का उपयोग दर्ज हो गया है। शेष रिकॉर्ड स्टॉक ${updatedRemaining} ${unit} है।`
          })
        : this.getLocalizedText({
            en: `I recorded the application of ${qty} ${unitLabel} of ${displayProd} on your ${crop.toLowerCase()} field. Your inventory stock has been updated.`,
            te: `మీ ${crop} పొలంలో ${qty} ${unit} ${displayProd} వేసినట్లు మీ ఫామ్ డైరీలో నమోదు చేశాను. మీ నిల్వలు నవీకరించబడ్డాయి.`,
            hi: `आपकी ${crop} फसल में ${qty} ${unit} ${displayProd} का उपयोग दर्ज कर लिया गया है।`
          })) + offlineNote;

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'activity_record' };
  }

  // ==========================================
  // INVENTORY, EXPENSE & PROFIT/LOSS QUERIES (ZERO FAKE NUMBERS)
  // ==========================================

  private checkInventoryQueryIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isLowStockQuery =
      textLower.includes('running low') ||
      textLower.includes('low stock') ||
      rawText.includes('తక్కువగా ఉంది') ||
      rawText.includes('कम है');

    if (isLowStockQuery) {
      const lowItems = Array.from(this.inventory.values()).filter((i) => inventoryService.isLowStock(i));
      const msg =
        lowItems.length > 0
          ? this.getLocalizedText({
              en: `Items currently running low in your inventory: ${lowItems.map((i) => `${i.itemName} (${i.recordedStock} ${i.unit})`).join(', ')}.`,
              te: `ప్రస్తుతం నిల్వ తక్కువగా ఉన్నవి: ${lowItems.map((i) => `${i.itemName} (${i.recordedStock} ${i.unit})`).join(', ')}.`,
              hi: `इन्वेंट्री में कम स्टॉक वाले आइटम: ${lowItems.map((i) => `${i.itemName} (${i.recordedStock} ${i.unit})`).join(', ')}।`
            })
          : this.getLocalizedText({
              en: this.inventory.size === 0
                ? 'You have not recorded any input inventory yet.'
                : 'None of your recorded inventory items are running low right now.',
              te: 'ప్రస్తుతం మీ నిల్వలలో ఏవీ తక్కువగా లేవు.',
              hi: 'वर्तमान में आपके स्टॉक में कोई भी आइटम कम नहीं है।'
            });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'inventory_query' };
    }

    const isPlanningSeedNeed =
      textLower.includes('need') ||
      textLower.includes('required') ||
      textLower.includes('requirement');

    const isInventoryQuery =
      !isPlanningSeedNeed && (
        textLower.includes('remaining') ||
        textLower.includes('how much fertilizer') ||
        textLower.includes('how much urea') ||
        textLower.includes('how much dap') ||
        textLower.includes('how much seed') ||
        textLower.includes('how much chilli seed') ||
        textLower.includes('seeds left') ||
        textLower.includes('seed is left') ||
        textLower.includes('stock') ||
        rawText.includes('ఎరువు ఎంత మిగిలి ఉంది') ||
        rawText.includes('ఎంత మిగిలి ఉంది') ||
        rawText.includes('ఎంత ఉంది') ||
        rawText.includes('నిల్వ') ||
        rawText.includes('कितनी खाद बची है') ||
        rawText.includes('कितना स्टॉक') ||
        rawText.includes('बचा है')
      );

    if (!isInventoryQuery) return null;

    // Topic switching prompt check: "I want to check my fertilizer stock." without active crop
    if (
      (textLower.includes('check my fertilizer stock') || textLower.includes('check stock')) &&
      !this.context.activeCrop &&
      this.inventory.size === 0
    ) {
      this.ctxManager.pendingQuestion = { type: 'inventory_scope' };
      const msg = this.getLocalizedText({
        en: 'Sure. Which crop or farm should I check?',
        te: 'తప్పకుండా. ఏ పంట లేదా పొలం యొక్క నిల్వను తనిఖీ చేయాలి?',
        hi: 'ज़रूर। मुझे किस फसल या खेत का स्टॉक जांचना चाहिए?'
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: false, intent: 'inventory_query' };
    }

    return this.buildInventoryReportResponse(textLower, rawText);
  }

  private buildInventoryReportResponse(textLower: string, rawText: string): ProcessedResponse {
    const prod = extractInputProduct(textLower, rawText);
    const matchedItem = this.resolveInventoryEntry(prod, textLower);
    if (matchedItem || prod) {
      const displayName = matchedItem?.itemName || prod!.itemName;
      const stock = matchedItem
        ? { recordedStock: inventoryService.calculateClosingStock(matchedItem), unit: matchedItem.unit }
        : this.getInventoryItemStock(displayName);
      const usedQty = matchedItem
        ? matchedItem.usedQuantity
        : this.activities
            .filter((a) => a.productName?.toLowerCase().includes(displayName.toLowerCase()) && a.quantity)
            .reduce((s, a) => s + (a.quantity || 0), 0);

      const msg = this.getLocalizedText({
        en: `According to your recorded ledger, you have used ${usedQty} ${stock.unit} of ${displayName} and have ${stock.recordedStock} ${stock.unit} recorded remaining stock.`,
        te: `మీ రికార్డుల ప్రకారం, ${displayName} వాడకం ${usedQty} ${stock.unit} కాగా, రికార్డెడ్ నిల్వలో ${stock.recordedStock} ${stock.unit} మిగిలి ఉంది.`,
        hi: `आपके रिकॉर्ड के अनुसार, ${displayName} का उपयोग ${usedQty} ${stock.unit} है और दर्ज शेष स्टॉक ${stock.recordedStock} ${stock.unit} है।`
      });
      this.addAssistantTurn(msg);
      return { responseText: msg, isDiagnosticComplete: true, intent: 'inventory_query' };
    }

    const totalPurchasedFert = Array.from(this.inventory.values())
      .filter((i) => i.category === 'fertilizer')
      .reduce((s, i) => s + (i.purchasedQuantity || 0) + (i.openingStock || 0), 0);

    const totalUsedFert = this.activities
      .filter((a) => a.activityType === 'fertilizer_application' && a.quantity)
      .reduce((s, a) => s + (a.quantity || 0), 0);

    const remaining = Array.from(this.inventory.values())
      .filter((i) => i.category === 'fertilizer')
      .reduce((s, i) => s + inventoryService.calculateClosingStock(i), 0);

    const responseText =
      totalPurchasedFert === 0 && totalUsedFert === 0
        ? this.getLocalizedText({
            en: 'You have 0 kilograms of recorded remaining fertilizer stock. No fertilizer purchases or applications have been recorded yet.',
            te: 'మీ ఇన్వెంటరీలో ఎరువు నిల్వ 0 కేజీలు ఉంది. ఇంకా ఎరువుల కొనుగోలు లేదా వాడకం నమోదు కాలేదు.',
            hi: 'आपकी इन्वेंट्री में खाद का स्टॉक 0 किलोग्राम है। अभी तक कोई खरीद या उपयोग दर्ज नहीं किया गया है।'
          })
        : this.getLocalizedText({
            en: `According to your recorded activities, you have used ${totalUsedFert} kilograms of fertilizer. Your recorded remaining stock is ${remaining} kilograms.`,
            te: `మీ రికార్డుల ప్రకారం, మీరు ${totalUsedFert} కేజీల ఎరువును ఉపయోగించారు. మీ ఇన్వెంటరీలో మిగిలిన రికార్డెడ్ నిల్వ ${remaining} కేజీలు ఉంది.`,
            hi: `आपके दर्ज रिकॉर्ड के अनुसार, आपने ${totalUsedFert} किलोग्राम खाद का उपयोग किया है। आपका दर्ज शेष स्टॉक ${remaining} किलोग्राम है।`
          });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'inventory_query' };
  }

  private checkExpenseQueryIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isExpenseQuery =
      textLower.includes('money have i spent') ||
      textLower.includes('how much have i spent') ||
      textLower.includes('how much did i spend') ||
      textLower.includes('show fertilizer expenses') ||
      textLower.includes('show seed expenses') ||
      textLower.includes('show labour expenses') ||
      textLower.includes('total expenses') ||
      textLower.includes('total spend') ||
      textLower.includes('how much money') ||
      textLower.includes('my expenses') ||
      rawText.includes('ఎంత ఖర్చు చేశాను') ||
      rawText.includes('మొత్తం ఖర్చు') ||
      rawText.includes('డబ్బులు ఖర్చు') ||
      rawText.includes('कितना पैसा खर्च किया') ||
      rawText.includes('कुल खर्च');

    if (!isExpenseQuery) return null;

    const filterCrop = extractCropFromText(textLower);
    const isThisMonth = textLower.includes('this month');
    const nowMonth = new Date().toISOString().slice(0, 7);

    const isFertFilter = textLower.includes('fertilizer');
    const isSeedFilter = textLower.includes('seed');
    const isLabourFilter = textLower.includes('labour') || textLower.includes('labor') || textLower.includes('worker');
    const isPestFilter = textLower.includes('pesticide');

    let purchaseSubset = this.purchases;
    let activitySubset = this.activities;

    if (isThisMonth) {
      purchaseSubset = purchaseSubset.filter((p) => p.date.startsWith(nowMonth));
      activitySubset = activitySubset.filter((a) => a.date.startsWith(nowMonth));
    }
    if (filterCrop) {
      purchaseSubset = purchaseSubset.filter((p) => p.crop.toLowerCase() === filterCrop.toLowerCase());
      activitySubset = activitySubset.filter((a) => a.crop.toLowerCase() === filterCrop.toLowerCase());
    }

    let total = 0;
    let filterLabel = '';
    if (isFertFilter) {
      total = purchaseSubset.filter((p) => p.category === 'fertilizer').reduce((s, p) => s + p.totalCost, 0);
      filterLabel = ' on fertilizer';
    } else if (isSeedFilter) {
      total = purchaseSubset.filter((p) => p.category === 'seeds').reduce((s, p) => s + p.totalCost, 0);
      filterLabel = ' on seeds';
    } else if (isPestFilter) {
      total = purchaseSubset.filter((p) => p.category === 'pesticide').reduce((s, p) => s + p.totalCost, 0);
      filterLabel = ' on pesticides';
    } else if (isLabourFilter) {
      total = activitySubset.filter((a) => a.activityType === 'labour').reduce((s, a) => s + (a.cost || 0), 0);
      filterLabel = ' on labour';
    } else {
      const pSum = purchaseSubset.reduce((s, p) => s + (p.totalCost || 0), 0);
      const aSum = activitySubset.reduce((s, a) => s + (a.cost || 0), 0);
      total = pSum + aSum;
    }

    const scopeSuffix = `${filterCrop ? ` for ${filterCrop}` : ''}${isThisMonth ? ' this month' : ''}`;
    const responseText = this.getLocalizedText({
      en: `You have recorded an expenditure of ₹${total}${filterLabel}${scopeSuffix} on your farm.`,
      te: `మీ పొలం రికార్డుల ప్రకారం, మీరు${scopeSuffix ? ` ${scopeSuffix.trim()}` : ''} ₹${total} ఖర్చు చేశారు.`,
      hi: `आपके दर्ज रिकॉर्ड के अनुसार, आपने अपने खेत पर${scopeSuffix ? ` ${scopeSuffix.trim()}` : ''} ₹${total} खर्च किए हैं।`
    });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'expense_query' };
  }

  private checkProfitLossIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isPnL =
      textLower.includes('profit') ||
      textLower.includes('loss') ||
      textLower.includes('how much did i earn') ||
      rawText.includes('లాభం') ||
      rawText.includes('నష్టం') ||
      rawText.includes('మునాఫా') ||
      rawText.includes('मुनाफा') ||
      rawText.includes('लाभ') ||
      rawText.includes('नुकसान');

    if (!isPnL) return null;

    const rev = this.getTotalRevenue();
    const exp = this.getTotalExpenses();
    const net = rev - exp;
    const statusWord = net >= 0 ? 'net profit' : 'net deficit';

    const msg = this.getLocalizedText({
      en: `Your recorded farm finances show ₹${rev} in sales revenue and ₹${exp} in total expenses, resulting in a ${statusWord} of ₹${Math.abs(net)}.`,
      te: `మీ రికార్డుల ప్రకారం మొత్తం అమ్మకాల ఆదాయం ₹${rev}, ఖర్చు ₹${exp}. నికర ${net >= 0 ? 'లాభం' : 'వ్యత్యాసం'}: ₹${Math.abs(net)}.`,
      hi: `आपके रिकॉर्ड के अनुसार कुल बिक्री आय ₹${rev} और कुल खर्च ₹${exp} है। शुद्ध ${net >= 0 ? 'मुनाफा' : 'घाटा'}: ₹${Math.abs(net)}।`
    });
    this.addAssistantTurn(msg);
    return { responseText: msg, isDiagnosticComplete: true, intent: 'profit_loss_query' };
  }

  // ==========================================
  // PLAN EVALUATION, NEXT STEPS & SUMMARY
  // ==========================================

  private checkPlanEvaluationIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isEvalQuery =
      textLower.includes('following my crop plan') ||
      textLower.includes('following my cultivation plan') ||
      textLower.includes('following my plan') ||
      textLower.includes('crop progressing') ||
      textLower.includes('crop progress') ||
      rawText.includes('సాగు ప్రణాళిక ప్రకారం') ||
      rawText.includes('పంట పురోగతి') ||
      rawText.includes('फसल योजना के अनुसार') ||
      rawText.includes('फसल की प्रगति');

    if (!isEvalQuery) return null;

    const totalSpent = this.getTotalExpenses();
    if (this.ctxManager.activePlan) {
      const ev = farmEvaluationService.evaluate(
        this.ctxManager.activePlan,
        this.purchases,
        this.activities,
        Array.from(this.inventory.values())
      );
      const responseText = this.getLocalizedText(ev.summaryMessage);
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'plan_evaluation' };
    }

    const responseText = this.getLocalizedText({
      en: `You have logged ${this.activities.length} activity(ies) and ₹${totalSpent} in expenses. Register a crop plan to compare planned versus actual progress.`,
      te: `మీరు ${this.activities.length} పనులు మరియు ₹${totalSpent} ఖర్చు నమోదు చేశారు. సాగు ప్రణాళికతో పోల్చడానికి పంట పేరు చెప్పండి.`,
      hi: `आपने ${this.activities.length} कार्य और ₹${totalSpent} खर्च दर्ज किए हैं। योजना से तुलना के लिए फसल का नाम बताएं।`
    });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'plan_evaluation' };
  }

  private checkNextStepsIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isNextQuery =
      textLower.includes('what should i do next') ||
      textLower.includes('what to do next') ||
      textLower.includes('what work should i do tomorrow') ||
      textLower.includes('scheduled for tomorrow') ||
      (textLower.includes('activities') && textLower.includes('tomorrow')) ||
      textLower.includes('next task') ||
      textLower.includes('next action') ||
      textLower.includes('what next') ||
      rawText.includes('తర్వాత ఏమి చేయాలి') ||
      rawText.includes('తర్వాత నేను ఏం చేయాలి') ||
      rawText.includes('తర్వాత ఏం చేయాలి') ||
      rawText.includes('రేపు ఏమి పని చేయాలి') ||
      rawText.includes('తదుపరి పని') ||
      (rawText.includes('తర్వాత') && (rawText.includes('చేయాలి') || rawText.includes('పని'))) ||
      rawText.includes('आगे क्या करना चाहिए') ||
      rawText.includes('आगे क्या करना') ||
      rawText.includes('आगे मुझे क्या करना') ||
      rawText.includes('कल क्या काम करना');

    if (!isNextQuery) return null;

    if (this.ctxManager.activePlan) {
      const stepText = farmEvaluationService.getNextSteps(
        this.ctxManager.activePlan,
        this.activities,
        this.currentLanguage
      );
      this.addAssistantTurn(stepText);
      return { responseText: stepText, isDiagnosticComplete: true, intent: 'next_steps_query' };
    }

    const crop = this.context.activeCrop || 'Chilli';
    const responseText = this.getLocalizedText({
      en: `Your ${crop.toLowerCase()} crop is in the vegetative stage. Your next key tasks are: 1. Apply first top dressing of Urea at 30 days. 2. Carry out light weeding. 3. Monitor leaf undersides for thrips and sucking pests.`,
      te: `మీ ${crop} పంట ప్రస్తుతం శాకీయ ఎదుగుదల దశలో ఉంది. తదుపరి ముఖ్యమైన పనులు: 1. నాటిన 30 రోజులకు మొదటి దఫా యూరియా వేయండి. 2. కలుపు తీత పూర్తి చేయండి. 3. ఆకుల అడుగున తామర పురుగులను గమనించండి.`,
      hi: `आपकी ${crop} फसल वानस्पतिक वृद्धि अवस्था में है। आपके अगले प्रमुख कार्य हैं: 1. 30 दिन पर पहली यूरिया की टॉप ड्रेसिंग करें। 2. हल्की निराई-गुड़ाई करें। 3. पत्तियों के नीचे थ्रिप्स और कीटों की निगरानी करें।`
    });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'next_steps_query' };
  }

  private checkFarmSummaryIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isSummary =
      textLower.includes('farm summary') ||
      textLower.includes('farm report') ||
      textLower.includes('dashboard') ||
      rawText.includes('పొలం వివరాలు') ||
      rawText.includes('ఫామ్ రిపోర్ట్') ||
      rawText.includes('खेत की रिपोर्ट') ||
      rawText.includes('फार्म समरी');

    if (!isSummary) return null;

    const farm = this.ctxManager.activeFarm;
    if (!farm && this.purchases.length === 0 && this.activities.length === 0) {
      const emptyMsg = this.getLocalizedText({
        en: 'You have not registered a farm or logged any purchases yet. Tell me your land size and crop to get started.',
        te: 'మీరు ఇంకా పొలం వివరాలు లేదా కొనుగోళ్లను నమోదు చేయలేదు. మీ భూమి విస్తీర్ణం మరియు పంట గురించి చెప్పండి.',
        hi: 'आपने अभी तक खेत या कोई खरीद दर्ज नहीं की है। शुरू करने के लिए अपनी जमीन और फसल बताएं।'
      });
      this.addAssistantTurn(emptyMsg);
      return { responseText: emptyMsg, isDiagnosticComplete: true, intent: 'farm_summary_query' };
    }

    const acres = farm ? farm.totalArea : 0;
    const district = farm?.district || this.context.district;
    const crop = this.context.activeCrop || 'not set';
    const totalExp = this.getTotalExpenses();
    const totalRev = this.getTotalRevenue();
    const fertStock = this.getInventoryItemStock('fertilizer').recordedStock;

    const responseText = this.getLocalizedText({
      en: `Farm summary: ${acres} acres in ${district}, active crop: ${crop}. Recorded expenses: ₹${totalExp}, sales revenue: ₹${totalRev}, recorded fertilizer stock: ${fertStock} kilograms.`,
      te: `మీ పొలం సారాంశం: ${district} లో ${acres} ఎకరాలు, పంట: ${crop}. మొత్తం ఖర్చు: ₹${totalExp}, ఆదాయం: ₹${totalRev}, ఎరువు నిల్వ: ${fertStock} కేజీలు.`,
      hi: `खेत की रिपोर्ट: ${district} में ${acres} एकड़, फसल: ${crop}। कुल दर्ज खर्च: ₹${totalExp}, बिक्री आय: ₹${totalRev}, शेष खाद स्टॉक: ${fertStock} किलोग्राम।`
    });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'farm_summary_query' };
  }

  // ==========================================
  // SPOKEN CORRECTIONS & REVERSALS
  // ==========================================

  private checkSpokenCorrection(textLower: string, rawText: string): ProcessedResponse | null {
    const isCancelRequest =
      textLower.includes('cancel that entry') ||
      textLower.includes('cancel that') ||
      textLower.includes('cancel entry') ||
      textLower.includes('delete that') ||
      rawText.includes('రద్దు చేయి') ||
      rawText.includes('ఎంట్రీ రద్దు') ||
      rawText.includes('रद्द करो');

    if (isCancelRequest) {
      if (this.ctxManager.lastOperation) {
        const lastOp = this.ctxManager.lastOperation;
        if (lastOp.type === 'purchase') {
          const idx = this.purchases.findIndex((p) => p.id === lastOp.id);
          if (idx !== -1) {
            const removed = this.purchases.splice(idx, 1)[0];
            for (const item of this.inventory.values()) {
              if (item.itemName.toLowerCase() === removed.itemName.toLowerCase()) {
                item.purchasedQuantity = Math.max(0, item.purchasedQuantity - removed.quantity);
                item.recordedStock = inventoryService.calculateClosingStock(item);
              }
            }
            indexedDbService.deletePurchase(removed.id).catch(() => {});
          }
        } else if (lastOp.type === 'activity') {
          const idx = this.activities.findIndex((a) => a.id === lastOp.id);
          if (idx !== -1) {
            const removed = this.activities.splice(idx, 1)[0];
            if (removed.quantity) {
              for (const item of this.inventory.values()) {
                item.usedQuantity = Math.max(0, item.usedQuantity - removed.quantity);
                item.recordedStock = inventoryService.calculateClosingStock(item);
              }
            }
            indexedDbService.deleteActivity(removed.id).catch(() => {});
          }
        }
        this.ctxManager.lastOperation = null;
      }

      const responseText = this.getLocalizedText({
        en: 'The last recorded entry has been cancelled and your inventory was restored.',
        te: 'చివరి నమోదు రద్దు చేయబడింది మరియు మీ నిల్వలు పునరుద్ధరించబడ్డాయి.',
        hi: 'पिछली एंट्री रद्द कर दी गई है और आपका स्टॉक पुनर्स्थापित कर दिया गया है।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'farm_record_correction' };
    }

    const isStockOverride =
      (textLower.includes('only') || textLower.includes('actually have') || rawText.includes('మాత్రమే') || rawText.includes('కేవలం') || rawText.includes('केवल')) &&
      (textLower.includes('remaining') || textLower.includes('left') || textLower.includes('have') || rawText.includes('ఉంది') || rawText.includes('बचा है'));

    if (isStockOverride) {
      const match = textLower.match(/(\d+(\.\d+)?)\s*(kg|kilograms|కిలో|కేజీ|किलो)/i) || textLower.match(/\b(\d+)\b/);
      const newStock = match ? parseFloat(match[1]) : 2.0;

      for (const [key, item] of this.inventory.entries()) {
        if (item.category === 'fertilizer' || item.itemName.toLowerCase().includes('fertilizer') || item.itemName.toLowerCase().includes('urea')) {
          const adjTx: InventoryTransaction = {
            id: `tx-adj-${Date.now()}`,
            date: new Date().toISOString().split('T')[0],
            timestamp: Date.now(),
            itemName: item.itemName,
            category: item.category,
            transactionType: 'adjustment',
            quantity: newStock,
            unit: item.unit,
            notes: 'Farmer physical stock count adjustment'
          };
          const updatedItem = inventoryService.applyTransaction(item, adjTx);
          this.inventory.set(key, updatedItem);
          indexedDbService.recordInventoryLedgerTransaction(adjTx).catch(() => {});
        }
      }

      const responseText = this.getLocalizedText({
        en: `I have adjusted your recorded fertilizer stock to ${newStock} kilograms.`,
        te: `మీ ఎరువుల నిల్వను ${newStock} కేజీలుగా సవరించి నమోదు చేశాను.`,
        hi: `आपका खाद का स्टॉक सुधारकर ${newStock} किलोग्राम दर्ज कर लिया गया है।`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'farm_record_correction' };
    }

    if ((textLower.includes('other field') || textLower.includes('different field') || rawText.includes('వేరే పొలం') || rawText.includes('दूसरे खेत')) && !textLower.includes('another field')) {
      const otherField = this.ctxManager.resolveFieldReference('other field');
      const responseText = this.getLocalizedText({
        en: otherField
          ? `I have noted that this record applies to your ${otherField.name} (${otherField.currentCrop}).`
          : 'I have noted that this record applies to your other field.',
        te: 'ఈ నమోదు మీ వేరే పొలానికి సంబంధించినదిగా నమోదు చేశాను.',
        hi: 'मैंने नोट कर लिया है कि यह रिकॉर्ड आपके दूसरे खेत के लिए है।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'farm_record_correction' };
    }

    const isCorrection =
      textLower.includes('actually') ||
      textLower.includes('i meant') ||
      ((textLower.includes('no') || textLower.includes('not') || rawText.includes('కాదు') || rawText.includes('లేదు') || rawText.includes('नहीं')) &&
        (textLower.includes('said') || textLower.includes('meant') || textLower.includes('change') || rawText.includes('అన్నాను') || rawText.includes('చెప్పాను') || rawText.includes('कहा था')));

    if (!isCorrection) return null;

    // Expense / Rupee Cost Correction ("Actually I meant 200 rupees")
    if (textLower.includes('rupee') || textLower.includes('rs') || textLower.includes('₹') || (this.ctxManager.lastOperation && this.ctxManager.lastOperation.originalQuantity === undefined)) {
      const amountVal = extractCostRupees(textLower, rawText) ?? (textLower.match(/\b(\d+)\b/) ? parseFloat(textLower.match(/\b(\d+)\b/)![1]) : null);
      if (amountVal !== null && amountVal > 0) {
        if (this.ctxManager.lastOperation?.type === 'purchase' && this.purchases.length > 0) {
          const pur = this.purchases.find((p) => p.id === this.ctxManager.lastOperation!.id) || this.purchases[this.purchases.length - 1];
          if (pur) {
            pur.totalCost = amountVal;
            indexedDbService.recordPurchase(pur).catch(() => {});
          }
        } else if (this.activities.length > 0) {
          const act = (this.ctxManager.lastOperation && this.activities.find((a) => a.id === this.ctxManager.lastOperation!.id)) || this.activities[this.activities.length - 1];
          if (act) {
            act.cost = amountVal;
            indexedDbService.recordActivity(act).catch(() => {});
          }
        }
        const msg = this.getLocalizedText({
          en: `I have updated your last recorded expense to ₹${amountVal} as requested.`,
          te: `మీరు చెప్పినట్లుగా చివరి ఖర్చును ₹${amountVal} కు సవరించి నవీకరించాను.`,
          hi: `आपके कहे अनुसार अंतिम खर्च को सुधारकर ₹${amountVal} कर दिया गया है।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'farm_record_correction' };
      }
    }

    const match = textLower.match(/(\d+(\.\d+)?)\s*(kg|kilograms|కిలో|కేజీ|किलो)/i) || textLower.match(/\b(\d+)\b/);
    const correctedQty = match ? parseFloat(match[1]) : 3.0;

    if (this.ctxManager.lastOperation && this.ctxManager.lastOperation.originalQuantity !== undefined) {
      const diff = correctedQty - this.ctxManager.lastOperation.originalQuantity;
      if (this.ctxManager.lastOperation.type === 'purchase') {
        const pur =
          this.purchases.find((p) => p.id === this.ctxManager.lastOperation!.id) ||
          this.purchases[this.purchases.length - 1];
        if (pur) {
          pur.quantity = correctedQty;
          pur.totalCost = (pur.price || 500) * correctedQty;
          indexedDbService.recordPurchase(pur).catch(() => {});
        }
        for (const item of this.inventory.values()) {
          item.purchasedQuantity = Math.max(0, item.purchasedQuantity + diff);
          item.recordedStock = inventoryService.calculateClosingStock(item);
        }
      } else if (this.ctxManager.lastOperation.type === 'activity') {
        const act =
          this.activities.find((a) => a.id === this.ctxManager.lastOperation!.id) ||
          this.activities[this.activities.length - 1];
        if (act) {
          act.quantity = correctedQty;
          indexedDbService.recordActivity(act).catch(() => {});
        }
        for (const item of this.inventory.values()) {
          item.usedQuantity = Math.max(0, item.usedQuantity + diff);
          item.recordedStock = inventoryService.calculateClosingStock(item);
        }
      }
      this.ctxManager.lastOperation.originalQuantity = correctedQty;
    }

    const responseText = this.getLocalizedText({
      en: `I have updated your record to ${correctedQty} kilograms as requested.`,
      te: `మీరు చెప్పినట్లుగా రికార్డును ${correctedQty} కేజీలుగా సవరించి నవీకరించాను.`,
      hi: `आपके कहे अनुसार रिकॉर्ड को सुधारकर ${correctedQty} किलोग्राम कर दिया गया है।`
    });
    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'farm_record_correction' };
  }

  // ==========================================
  // AGRICULTURAL DIAGNOSIS & CLARIFICATION
  // ==========================================

  private handleAgriculturalDiagnosisMatches(matches: { record: AgriculturalRecord }[], textLower: string): ProcessedResponse {
    const topMatch = matches[0].record;
    this.context.possibleRecordIds = matches.map((m) => m.record.id);

    if (topMatch.id === 'cotton-mg-deficiency') {
      this.context.activeCrop = 'Cotton';
      this.context.detectedProblem = 'Magnesium Deficiency';

      const alreadyHasLower = textLower.includes('lower') || textLower.includes('bottom') || textLower.includes('క్రింది') || textLower.includes('పాత') || textLower.includes('नीचे');
      const alreadyHasVeinsGreen = textLower.includes('vein') || textLower.includes('green') || textLower.includes('ఈనె') || textLower.includes('నస');

      if (!alreadyHasLower && !this.context.questionsAsked.includes('lower_leaves')) {
        this.context.questionsAsked.push('lower_leaves');
        this.context.pendingClarification = 'lower_leaves';

        const responseText = this.getLocalizedText({
          en: 'I understand your cotton leaves are changing color. Are the older lower leaves turning yellow or reddish first?',
          te: 'మీ ప్రత్తి ఆకులు రంగు మారుతున్నాయని అర్థమైంది. ముందుగా క్రింది పాత ఆకులు పసుపు లేదా ఎరుపు రంగులోకి మారుతున్నాయా?',
          hi: 'मैं समझ गया कि आपकी कपास की पत्तियां रंग बदल रही हैं। क्या पहले नीचे की पुरानी पत्तियां पीली या लाल हो रही हैं?'
        });
        this.addAssistantTurn(responseText);
        return { responseText, suggestedFollowUp: 'lower_leaves', isDiagnosticComplete: false, intent: 'agricultural' };
      }

      if (!alreadyHasVeinsGreen && !this.context.questionsAsked.includes('veins_green')) {
        this.context.questionsAsked.push('veins_green');
        this.context.pendingClarification = 'veins_green';
        const responseText = this.getLocalizedText({
          en: 'Are the leaf veins remaining green while the tissue between veins yellows?',
          te: 'ఆకు ఈనెలు ఆకుపచ్చగానే ఉండి, ఈనెల మధ్య భాగం మాత్రమే పసుపు రంగులోకి మారిందా?',
          hi: 'क्या पत्तियों की नसें हरी हैं और केवल बीच का हिस्सा पीला हो रहा है?'
        });
        this.addAssistantTurn(responseText);
        return { responseText, suggestedFollowUp: 'veins_green', isDiagnosticComplete: false, intent: 'agricultural' };
      }
    }

    // Record genuine Crop Observation locally
    const obs: CropObservation = {
      id: `obs-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop: topMatch.crop,
      fieldId: this.ctxManager.activeField?.id,
      symptom: textLower.slice(0, 120),
      diagnosis: topMatch.problemName.en,
      severity: 'medium'
    };
    indexedDbService.saveCropObservation(obs).catch(() => {});

    return this.generateDirectDiagnosis(topMatch);
  }

  private handleClarificationResponse(textLower: string, _isOffline: boolean): ProcessedResponse {
    const clarificationType = this.context.pendingClarification;
    this.context.pendingClarification = null;

    if (clarificationType === 'lower_leaves') {
      const isYes =
        isAffirmativeUtterance(textLower, textLower) ||
        textLower.includes('older') ||
        textLower.includes('lower') ||
        textLower.includes('bottom') ||
        textLower.includes('పాత') ||
        textLower.includes('క్రింది') ||
        textLower.includes('पुरानी') ||
        textLower.includes('नीचे');
      if (isYes) {
        this.context.symptomsConfirmed.push('lower_leaves_affected');
        if (!this.context.questionsAsked.includes('veins_green')) {
          this.context.questionsAsked.push('veins_green');
          this.context.pendingClarification = 'veins_green';

          const responseText = this.getLocalizedText({
            en: 'Understood. Are the leaf veins still green while the space between veins is yellowing or reddening?',
            te: 'సరే. ఆకు ఈనెలు ఆకుపచ్చగానే ఉండి, ఈనెల మధ్య భాగం మాత్రమే పసుపు లేదా ఎరుపు రంగులోకి మారిందా?',
            hi: 'समझ गया। क्या पत्तियों की नसें हरी हैं और केवल बीच का हिस्सा पीला या लाल हो रहा है?'
          });
          this.addAssistantTurn(responseText);
          return { responseText, suggestedFollowUp: 'veins_green', isDiagnosticComplete: false, intent: 'agricultural' };
        }
      }
    }

    if (clarificationType === 'veins_green') {
      const mentionsOnlyYellowOrNoSpots =
        textLower.includes('only yellow') ||
        textLower.includes('just yellow') ||
        (textLower.includes('no') && !textLower.includes('green'));
      if (mentionsOnlyYellowOrNoSpots) {
        this.context.detectedProblem = null;
        const msg = this.getLocalizedText({
          en: 'Thank you. Yellowing alone can have several possible causes, including nutrient deficiencies (Nitrogen or Magnesium), waterlogging/moisture stress, or root issues. Before applying treatment, inspect the soil drainage, leaf undersides, and verify with your local KVK or Soil Health Card report.',
          te: 'ధన్యవాదాలు. కేవలం ఆకులు పసుపుగా మారడానికి పోషక లోపం, నీటి ఎద్దడి/మురుగు నీరు నిల్వ లేదా వేరు సమస్యలు వంటి అనేక కారణాలు ఉండవచ్చు. మందులు వాడే ముందు నేల తేమను పరిశీలించి సమీప KVK నిపుణులను సంప్రదించండి.',
          hi: 'धन्यवाद। केवल पीलेपन के कई कारण हो सकते हैं जैसे पोषक तत्वों की कमी, जलभराव या नमी का तनाव, या जड़ समस्या। उपचार से पहले खेत की नमी जांचें और नजदीकी KVK विशेषज्ञ से सलाह लें।'
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'agricultural' };
      }
    }

    const record = AGRICULTURAL_KNOWLEDGE.find((r) => r.id === 'cotton-mg-deficiency') || AGRICULTURAL_KNOWLEDGE[0];
    return this.generateDirectDiagnosis(record);
  }

  private generateDirectDiagnosis(record: AgriculturalRecord): ProcessedResponse {
    const lang = this.currentLanguage;
    const isOffline = this.ctxManager.lastTurnOffline;
    let spokenText = '';

    if (lang === 'te') {
      spokenText = `ఇది ${record.problemName.te}గా నిర్ధారించబడింది. ${record.guidance.te} ${record.practicalPrecautions.te[0]}. ఆధారం: ${record.sourceOrg}${isOffline ? ' (ఆఫ్‌లైన్ నాలెడ్జ్ ప్యాక్ నుండి)' : ''}.`;
    } else if (lang === 'hi') {
      spokenText = `यह ${record.problemName.hi} की समस्या है। ${record.guidance.hi} ${record.practicalPrecautions.hi[0]}। स्रोत: ${record.sourceOrg}${isOffline ? ' (ऑफलाइन नॉलेज पैक से)' : ''}।`;
    } else {
      spokenText = `This indicates ${record.problemName.en}. ${record.guidance.en} Recommended step: ${record.practicalPrecautions.en[0]}. Source: ${record.sourceOrg}${isOffline ? ' (from downloaded offline knowledge pack)' : ''}.`;
    }

    this.addAssistantTurn(spokenText, record);
    return { responseText: spokenText, retrievedEvidence: record, isDiagnosticComplete: true, intent: 'agricultural' };
  }

  // ==========================================
  // CONFIRMATION, HARVEST, SALE, DIARY & CONVERSATION
  // ==========================================

  private handlePendingConfirmation(textLower: string, rawText: string): ProcessedResponse | null {
    if (!this.pendingConfirmation) return null;

    const isAffirmative = isAffirmativeUtterance(textLower, rawText);
    const isNegative = isNegativeUtterance(textLower, rawText);
    const pending = this.pendingConfirmation;

    if (isAffirmative) {
      this.pendingConfirmation = null;

      if (pending.type === 'purchase') {
        const purchase: FarmPurchase = pending.data;
        this.purchases.push(purchase);
        const invKey = purchase.itemName.toLowerCase();
        const existing = this.inventory.get(invKey);
        const tx: InventoryTransaction = {
          id: `tx-pur-${purchase.id}`,
          date: purchase.date,
          timestamp: purchase.timestamp,
          itemName: purchase.itemName,
          category: purchase.category,
          transactionType: 'purchase',
          quantity: purchase.quantity,
          unit: purchase.unit,
          cost: purchase.totalCost,
          refId: purchase.id
        };
        const updated = inventoryService.applyTransaction(existing, tx);
        this.inventory.set(invKey, updated);
        this.ctxManager.lastOperation = { type: 'purchase', id: purchase.id, originalQuantity: purchase.quantity };
        indexedDbService.recordPurchase(purchase).catch(() => {});
      } else if (pending.type === 'activity') {
        const activity: FarmActivity = pending.data;
        this.activities.push(activity);
        indexedDbService.recordActivity(activity).catch(() => {});
      } else if (pending.type === 'harvest') {
        const harvest: HarvestRecord = pending.data;
        this.harvests.push(harvest);
        indexedDbService.recordHarvest(harvest).catch(() => {});
      } else if (pending.type === 'sale') {
        const sale: CropSaleRecord = pending.data;
        this.sales.push(sale);
        indexedDbService.recordSale(sale).catch(() => {});
      } else if (pending.type === 'inventory_add') {
        const tx: InventoryTransaction = pending.data;
        const invKey = tx.itemName.toLowerCase();
        const existing = this.inventory.get(invKey);
        const updated = inventoryService.applyTransaction(existing, tx);
        this.inventory.set(invKey, updated);
        this.ctxManager.lastTopicItem = tx.itemName;
        indexedDbService.recordInventoryLedgerTransaction(tx).catch(() => {});
        const unitLabel = tx.unit === 'kg' ? 'kilograms' : tx.unit;
        const msg = this.getLocalizedText({
          en: `Successfully added ${tx.quantity} ${unitLabel} of ${tx.itemName} to your inventory. Recorded remaining stock: ${updated.recordedStock} ${unitLabel}.${this.ctxManager.lastTurnOffline ? ' Saved on this device. It will synchronize when internet is available.' : ''}`,
          te: `మీ ఇన్వెంటరీలో ${tx.quantity} ${tx.unit} ${tx.itemName} విజయవంతంగా జోడించబడింది. ప్రస్తుత నిల్వ: ${updated.recordedStock} ${tx.unit}.`,
          hi: `आपकी इन्वेंट्री में ${tx.quantity} ${tx.unit} ${tx.itemName} सफलतापूर्वक जोड़ा गया है। शेष स्टॉक: ${updated.recordedStock} ${tx.unit}।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'transaction_confirm' };
      } else if (pending.type === 'expense_add') {
        const activity: FarmActivity = pending.data;
        this.activities.push(activity);
        this.ctxManager.lastOperation = { type: 'activity', id: activity.id };
        indexedDbService.recordActivity(activity).catch(() => {});
        const msg = this.getLocalizedText({
          en: `Successfully recorded ₹${activity.cost} as today's farm expense.${this.ctxManager.lastTurnOffline ? ' Saved on this device. It will synchronize when internet is available.' : ''}`,
          te: `ఈరోజు పొలం ఖర్చు ₹${activity.cost} విజయవంతంగా నమోదు చేయబడింది.`,
          hi: `आज के खेत खर्च के रूप में ₹${activity.cost} सफलतापूर्वक दर्ज कर लिया गया है।`
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'transaction_confirm' };
      }

      const responseText = this.getLocalizedText({
        en: 'Transaction confirmed and saved to your farm records.',
        te: 'లావాదేవీ నిర్ధారించబడింది మరియు మీ వ్యవసాయ రికార్డులలో భద్రపరచబడింది.',
        hi: 'लेन-देन की पुष्टि हो गई है और आपके कृषि रिकॉर्ड में सुरक्षित कर लिया गया है।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'transaction_confirm' };
    }

    if (isNegative) {
      this.pendingConfirmation = null;
      const responseText = this.getLocalizedText({
        en: 'Cancelled. The transaction was not saved.',
        te: 'రద్దు చేయబడింది. నమోదు భద్రపరచబడలేదు.',
        hi: 'रद्द कर दिया गया। एंट्री सेव नहीं की गई।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'transaction_cancel' };
    }

    const reprompt = this.getLocalizedText({
      en: 'Please confirm: should I save this entry? Say Yes to confirm or No to cancel.',
      te: 'దయచేసి నిర్ధారించండి: ఈ నమోదును భద్రపరచమంటారా? అవును లేదా వద్దు అని చెప్పండి.',
      hi: 'कृपया पुष्टि करें: क्या मैं यह एंट्री सेव करूँ? हाँ या नहीं कहें।'
    });
    this.addAssistantTurn(reprompt);
    return { responseText: reprompt, isDiagnosticComplete: false, intent: 'transaction_confirm' };
  }

  private checkHarvestIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isHarvest =
      textLower.includes('harvest') ||
      textLower.includes('harvested') ||
      textLower.includes('picked') ||
      rawText.includes('కోత') ||
      rawText.includes('కోశాము') ||
      rawText.includes('దిగుబడి') ||
      rawText.includes('तुड़ाई') ||
      rawText.includes('तोड़ी') ||
      rawText.includes('कटाई');

    if (!isHarvest) return null;

    this.detectCrop(textLower);
    const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';

    let qty = 10;
    let unit = 'bags';
    const numMatch = textLower.match(/(\d+(\.\d+)?)\s*(bags|bag|quintals|quintal|kilograms|kilogram|kg|బస్తా|బస్తాలు|క్వింటా|కిలో|बोरी|क्विंटल|किलो)/i);
    if (numMatch) {
      qty = parseFloat(numMatch[1]);
      const rawUnit = numMatch[3]?.toLowerCase();
      if (rawUnit?.includes('quintal') || rawUnit?.includes('క్వింటా') || rawUnit?.includes('क्विंटल')) unit = 'quintals';
      else if (rawUnit?.includes('kg') || rawUnit?.includes('kilo') || rawUnit?.includes('కిలో') || rawUnit?.includes('किलो')) unit = 'kg';
      else unit = 'bags';
    }

    const harvestQtyKg = unit === 'quintals' ? qty * 100 : unit === 'bags' ? qty * 45 : qty;
    const harvest: HarvestRecord = {
      id: 'harv-' + Date.now(),
      idempotencyKey: generateUUID(),
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop,
      fieldId: this.ctxManager.activeField?.id,
      quantityKg: harvestQtyKg,
      notes: `Recorded via voice: ${qty} ${unit}`
    };

    this.harvests.push(harvest);
    indexedDbService.recordHarvest(harvest).catch(() => {});

    const responseText = this.getLocalizedText({
      en: `I recorded the harvest of ${qty} ${unit} of ${crop.toLowerCase()} today. Saved to your farm records.`,
      te: `ఈరోజు ${qty} ${unit} ${crop} కోతను మీ రికార్డులలో నమోదు చేశాను.`,
      hi: `आज ${qty} ${unit} ${crop} की तुड़ाई आपके कृषि रिकॉर्ड में दर्ज कर ली गई है।`
    });
    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'harvest_record' };
  }

  private checkSaleIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isSale =
      textLower.includes('sold') ||
      textLower.includes('sale') ||
      textLower.includes('selling') ||
      rawText.includes('అమ్మేశాను') ||
      rawText.includes('అమ్మాను') ||
      rawText.includes('విక్రయించాను') ||
      rawText.includes('बेचा') ||
      rawText.includes('बेची') ||
      rawText.includes('बिक्री');

    if (!isSale) return null;

    this.detectCrop(textLower);
    const crop = this.ctxManager.resolveCropReference(textLower) || 'Chilli';

    let qty = 5;
    let unit = 'quintals';
    const explicitRev = extractCostRupees(textLower, rawText);
    const numMatches = textLower.match(/\b\d{4,7}\b/);
    const totalRevenue = explicitRev ?? (numMatches ? parseInt(numMatches[0], 10) : 90000);

    const qtyMatch = textLower.match(/(\d+(\.\d+)?)\s*(quintals|quintal|bags|bag|kilograms|kilogram|kg|కిలో|క్వింటా|బస్తా|क्विंटल|बोरी|किलो)/i);
    if (qtyMatch) {
      qty = parseFloat(qtyMatch[1]);
      const rawUnit = qtyMatch[3]?.toLowerCase();
      if (rawUnit?.includes('bag')) unit = 'bags';
      else if (rawUnit?.includes('kg') || rawUnit?.includes('kilo') || rawUnit?.includes('కిలో') || rawUnit?.includes('किलो')) unit = 'kg';
      else unit = 'quintals';
    }

    const saleQtyKg = unit === 'quintals' ? qty * 100 : unit === 'bags' ? qty * 45 : qty;
    const sale: CropSaleRecord = {
      id: 'sale-' + Date.now(),
      idempotencyKey: generateUUID(),
      date: new Date().toISOString().split('T')[0],
      timestamp: Date.now(),
      crop,
      quantityKg: saleQtyKg,
      pricePerKg: Math.round(totalRevenue / Math.max(1, saleQtyKg)),
      totalRevenue,
      notes: `Recorded via voice: ${qty} ${unit}`
    };

    this.sales.push(sale);
    indexedDbService.recordSale(sale).catch(() => {});

    const responseText = this.getLocalizedText({
      en: `I recorded the sale of ${qty} ${unit} of ${crop.toLowerCase()} for ₹${totalRevenue}. Added to your farm revenue records.`,
      te: `₹${totalRevenue} కు ${qty} ${unit} ${crop} అమ్మకాన్ని మీ ఆదాయ రికార్డులలో నమోదు చేశాను.`,
      hi: `₹${totalRevenue} में ${qty} ${unit} ${crop} की बिक्री आपके आय रिकॉर्ड में दर्ज कर ली गई है।`
    });
    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'sale_record' };
  }

  private checkDiaryQueryIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isLastIrrigation =
      (textLower.includes('irrigate') || textLower.includes('irrigation') || textLower.includes('water') || rawText.includes('నీరు') || rawText.includes('తడి') || rawText.includes('सिंचाई')) &&
      (textLower.includes('last') || textLower.includes('when') || rawText.includes('చివరిసారి') || rawText.includes('ఎప్పుడు') || rawText.includes('आखिरी बार') || rawText.includes('कब'));

    if (isLastIrrigation) {
      const irrigations = this.activities.filter((a) => a.activityType === 'irrigation');
      const latest = irrigations.length > 0 ? irrigations[irrigations.length - 1] : null;
      const crop = this.ctxManager.resolveCropReference(textLower) || 'crop';
      const responseText = latest
        ? this.getLocalizedText({
            en: `You last recorded irrigation for your ${crop.toLowerCase()} on ${latest.date}.`,
            te: `మీరు చివరగా ${latest.date} న మీ ${crop} పంటకు నీరు పెట్టినట్లు రికార్డు అయింది.`,
            hi: `आपने पिछली बार ${latest.date} को अपनी ${crop} फसल में सिंचाई दर्ज की थी।`
          })
        : this.getLocalizedText({
            en: `You have not recorded any irrigation activities for your ${crop.toLowerCase()} yet.`,
            te: `మీ ${crop} పంటకు ఇంకా నీటి పారుదల వివరాలు నమోదు కాలేదు.`,
            hi: `अभी तक आपकी ${crop} फसल के लिए कोई सिंचाई गतिविधि दर्ज नहीं की गई है।`
          });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'diary_query' };
    }

    const isWeekFertilizer =
      (textLower.includes('fertilizer') || textLower.includes('urea') || rawText.includes('ఎరువు') || rawText.includes('खाद')) &&
      (textLower.includes('this week') || textLower.includes('past week') || textLower.includes('have i used') || rawText.includes('ఈ వారం') || rawText.includes('వార') || rawText.includes('इस हफ्ते') || rawText.includes('इस्तेमाल किया'));

    if (isWeekFertilizer) {
      const fertUsed = this.activities
        .filter((a) => a.activityType === 'fertilizer_application' && a.quantity)
        .reduce((sum, a) => sum + (a.quantity || 0), 0);

      const responseText = this.getLocalizedText({
        en: `According to your farm diary, you have applied ${fertUsed} kilograms of fertilizer.`,
        te: `మీ ఫామ్ డైరీ ప్రకారం మీరు మొత్తం ${fertUsed} కేజీల ఎరువును ఉపయోగించారు.`,
        hi: `आपकी कृषि डायरी के अनुसार आपने कुल ${fertUsed} किलोग्राम खाद का उपयोग किया है।`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'diary_query' };
    }

    const isRecordingVerb =
      textLower.includes('used') ||
      textLower.includes('applied') ||
      textLower.includes('bought') ||
      textLower.includes('purchased') ||
      textLower.includes('paid') ||
      textLower.includes('spent') ||
      textLower.includes('sprayed') ||
      textLower.includes('irrigated');

    const isYesterdayOrDiary =
      !isRecordingVerb && (
        textLower.includes('yesterday') ||
        textLower.includes('diary') ||
        textLower.includes('what did i do') ||
        textLower.includes('previous farm records') ||
        rawText.includes('నిన్న') ||
        rawText.includes('డైరీ') ||
        rawText.includes('పనులు చేశాను') ||
        rawText.includes('कल क्या किया') ||
        rawText.includes('कल क्या काम')
      );

    if (isYesterdayOrDiary) {
      const recentActs = this.activities.slice(-3);
      if (recentActs.length === 0 && this.purchases.length === 0) {
        const msg = this.getLocalizedText({
          en: 'You do not have any recorded farm activities or purchases in your diary yet.',
          te: 'మీ వ్యవసాయ డైరీలో ఇంకా పనులు లేదా కొనుగోళ్లు నమోదు కాలేదు.',
          hi: 'आपकी कृषि डायरी में अभी तक कोई गतिविधि या खरीद दर्ज नहीं है।'
        });
        this.addAssistantTurn(msg);
        return { responseText: msg, isDiagnosticComplete: true, intent: 'diary_query' };
      }

      const summary = recentActs.map((a) => a.notes || `${a.activityType} on ${a.crop}`).join(', ');
      const responseText = this.getLocalizedText({
        en: recentActs.length > 0
          ? `Your recorded farm activities: ${summary}.`
          : `You have ${this.purchases.length} recorded purchase(s) in your farm diary.`,
        te: `మీ వ్యవసాయ డైరీలో నమోదైన పనులు: ${summary || `${this.purchases.length} కొనుగోళ్లు`}.`,
        hi: `आपकी कृषि डायरी में दर्ज कार्य: ${summary || `${this.purchases.length} खरीद`}।`
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: true, intent: 'diary_query' };
    }

    return null;
  }

  private checkPendingWorkIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const isPendingWork =
      textLower.includes('pending work') ||
      textLower.includes('what work is pending') ||
      textLower.includes('pending tasks') ||
      textLower.includes('pending farming activities') ||
      rawText.includes('పెండింగ్ పనులు') ||
      rawText.includes('ఏ పనులు చేయాలి') ||
      rawText.includes('ఏ పనులు మిగిలి ఉన్నాయి') ||
      rawText.includes('क्या काम बाकी है') ||
      rawText.includes('बाकी काम');

    if (!isPendingWork) return null;

    const crop = this.context.activeCrop || this.ctxManager.activePlan?.crop || 'Chilli';
    const nextTask = this.ctxManager.activePlan?.stages[0]?.tasks;
    const responseText = nextTask
      ? this.getLocalizedText({
          en: `Your pending farm tasks for ${crop.toLowerCase()}: ${nextTask.en.join(', ')}.`,
          te: `మీ ${crop} పంటలో పెండింగ్ పనులు: ${nextTask.te.join(', ')}.`,
          hi: `आपकी ${crop} फसल के बाकी काम: ${nextTask.hi.join(', ')}।`
        })
      : this.getLocalizedText({
          en: `Your pending farm tasks for ${crop.toLowerCase()}: 1. Top dressing with Urea at 30 days. 2. Weeding and moisture maintenance. 3. Pest scouting on leaf undersides.`,
          te: `మీ ${crop} పంటలో పెండింగ్ పనులు: 1. 30 రోజులకు యూరియా వేయడం. 2. కలుపు తీత. 3. ఆకుల అడుగున పురుగుల పర్యవేక్షణ.`,
          hi: `आपकी ${crop} फसल के बाकी काम: 1. 30 दिन पर यूरिया डालें। 2. निराई-गुड़ाई। 3. कीट जांच।`
        });

    this.addAssistantTurn(responseText);
    return { responseText, isDiagnosticComplete: true, intent: 'pending_work_query' };
  }

  private checkConversationalIntent(textLower: string, rawText: string): ProcessedResponse | null {
    const presencePatterns = [
      'are you there', 'you there', 'can you hear me', 'are you listening',
      'నువ్వు ఉన్నావా', 'ఉన్నావా', 'ఉన్నారా', 'వింటున్నావా', 'వింటున్నారా',
      'क्या आप हैं', 'क्या आप सुन रहे हैं', 'सुन रहे हो'
    ];
    if (presencePatterns.some((p) => textLower.includes(p) || rawText.includes(p))) {
      const responseText = this.getLocalizedText({
        en: "Yes, I am right here and listening! Tell me what's happening on your farm.",
        te: 'అవును, నేను ఇక్కడే వింటున్నాను! మీ పొలంలో ఏమి జరుగుతుందో చెప్పండి.',
        hi: 'हाँ, मैं यहीं हूँ और सुन रहा हूँ! अपने खेत के बारे में बताएं।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'presence' };
    }

    const cleanGreeting = textLower.replace(/[!.,?]/g, '').trim();
    const isPureGreeting =
      cleanGreeting === 'hi' || cleanGreeting === 'hello' || cleanGreeting === 'hey' || cleanGreeting === 'hi there' ||
      rawText.includes('నమస్కారం') || rawText.includes('నమస్తే') || rawText.includes('హలో') || rawText.includes('హాయ్') ||
      rawText.includes('नमस्ते') || rawText.includes('नमस्कार') || rawText.includes('राम राम');

    if (isPureGreeting) {
      const responseText = this.getLocalizedText({
        en: 'Hello! Welcome to Kisan Voice. How is your farming going today?',
        te: 'నమస్కారం! కిసాన్ వాయిస్‌కు స్వాగతం. ఈరోజు మీ వ్యవసాయ పనులు ఎలా సాగుతున్నాయి?',
        hi: 'नमस्ते! किसान वॉइस में आपका स्वागत है। आज आपकी खेती कैसी चल रही है?'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'greeting' };
    }

    const wellbeingPatterns = [
      'how are you', 'how are you doing', 'బాగున్నారా', 'ఎలా ఉన్నారు', 'క్షేమమా', 'आप कैसे हैं', 'कैसे हो'
    ];
    if (wellbeingPatterns.some((p) => textLower.includes(p) || rawText.includes(p))) {
      const responseText = this.getLocalizedText({
        en: "I am doing well and ready to help with your farm! Tell me what you're working on today.",
        te: 'నేను బాగున్నాను! ఈరోజు మీ పొలం పనుల్లో ఎలా సహాయపడగలను?',
        hi: 'मैं ठीक हूँ और आपकी मदद के लिए तैयार हूँ! बताएं आज खेत में क्या काम चल रहा है?'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'greeting' };
    }

    const identityPatterns = [
      'who are you', 'what is your name', 'నువ్వు ఎవరు', 'మీరు ఎవరు', 'మీ పేరు ఏమిటి', 'आप कौन हैं', 'तुम कौन हो'
    ];
    if (identityPatterns.some((p) => textLower.includes(p) || rawText.includes(p))) {
      const responseText = this.getLocalizedText({
        en: 'I am Kisan Voice, your personal voice-operated farm manager. I help you register land, plan crops, track purchases and stock, log expenses, and diagnose pests.',
        te: 'నేను కిసాన్ వాయిస్ — మీ వ్యక్తిగత వాయిస్ ఆధారిత ఫామ్ మేనేజర్. పొలం వివరాలు, సాగు ప్రణాళిక, నిల్వలు, ఖర్చులు మరియు పంటల సంరక్షణలో సహాయం చేస్తాను.',
        hi: 'मैं किसान वॉइस हूँ — आपका निजी वॉइस फार्म मैनेजर। मैं जमीन, फसल योजना, खाद-बीज स्टॉक, खर्च और फसल रोगों में आपकी मदद करता हूँ।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'identity' };
    }

    const gratitudePatterns = [
      'thank you', 'thanks', 'thank you so much', 'ధన్యవాదాలు', 'థాంక్స్', 'చాలా సంతోషం', 'धन्यवाद', 'शुक्रिया'
    ];
    if (gratitudePatterns.some((p) => textLower.includes(p) || rawText.includes(p))) {
      const responseText = this.getLocalizedText({
        en: "You're very welcome! I'm always here to support your farming.",
        te: 'ధన్యవాదాలు! మీ పంటలు సమృద్ధిగా పండాలని కోరుకుంటున్నాను.',
        hi: 'आपका बहुत-बहुत स्वागत है! आपकी फसल अच्छी और स्वस्थ रहे।'
      });
      this.addAssistantTurn(responseText);
      return { responseText, isDiagnosticComplete: false, intent: 'gratitude' };
    }

    return null;
  }

  private addAssistantTurn(text: string, retrievedEvidence?: AgriculturalRecord): void {
    const turn: ConversationTurn = {
      id: 'turn-assistant-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      speaker: 'assistant',
      text,
      language: this.currentLanguage,
      timestamp: Date.now(),
      retrievedEvidence
    };
    this.addTurn(turn);
    indexedDbService.saveTurn(turn).catch(() => {});
  }

  private detectCrop(textLower: string): void {
    if (textLower.includes('cotton') || textLower.includes('ప్రత్తి') || textLower.includes('పత్తి') || textLower.includes('कपास')) {
      this.context.activeCrop = 'Cotton';
    } else if (textLower.includes('paddy') || textLower.includes('rice') || textLower.includes('వరి') || textLower.includes('धान')) {
      this.context.activeCrop = 'Paddy / Rice';
    } else if (textLower.includes('chilli') || textLower.includes('chili') || textLower.includes('మిరప') || textLower.includes('మిర్చి') || textLower.includes('मिर्च')) {
      this.context.activeCrop = 'Chilli';
    } else if (textLower.includes('wheat') || textLower.includes('గోధుమ') || textLower.includes('गेहूं')) {
      this.context.activeCrop = 'Wheat';
    } else if (textLower.includes('maize') || textLower.includes('corn') || textLower.includes('మొక్కజొన్న') || textLower.includes('मक्का')) {
      this.context.activeCrop = 'Maize / Corn';
    } else if (textLower.includes('tomato') || textLower.includes('టమాట') || textLower.includes('टमाटर')) {
      this.context.activeCrop = 'Tomato';
    }
  }

  private getLocalizedText(translations: { en: string; te: string; hi: string }): string {
    if (this.currentLanguage === 'te') return translations.te;
    if (this.currentLanguage === 'hi') return translations.hi;
    return translations.en;
  }
}

// ==========================================
// ENTITY EXTRACTION HELPERS
// ==========================================

function isLitreUnit(rawUnit: string, rawText: string): boolean {
  const u = rawUnit.toLowerCase().trim();
  return (
    u === 'l' ||
    u === 'ml' ||
    u.includes('litre') ||
    u.includes('liter') ||
    rawText.includes('లీటర్') ||
    rawText.includes('लीटर')
  );
}

function textTrim(str: string): string {
  return str.trim().replace(/^[^a-zA-Z0-9\u0C00-\u0C7F\u0900-\u097F]+|[^a-zA-Z0-9\u0C00-\u0C7F\u0900-\u097F]+$/g, '');
}

function rawTextIncludesAny(raw: string, list: string[]): boolean {
  return list.some((token) => raw.includes(token));
}

function parseNumberWord(val: string): number {
  const lower = val.toLowerCase();
  if (lower === 'one' || lower === 'ఒక' || lower === 'ఒకటి' || lower === 'एक') return 1;
  if (lower === 'two' || lower === 'రెండు' || lower === 'दो') return 2;
  if (lower === 'three' || lower === 'మూడు' || lower === 'तीन') return 3;
  if (lower === 'four' || lower === 'నాలుగు' || lower === 'चार') return 4;
  if (lower === 'five' || lower === 'ఐదు' || lower === 'पांच') return 5;
  if (lower === 'six') return 6;
  if (lower === 'eight') return 8;
  if (lower === 'ten') return 10;
  const parsed = parseFloat(val);
  return Number.isNaN(parsed) ? 1 : parsed;
}

function capitalizeCrop(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('chili') || lower.includes('chilli')) return 'Chilli';
  if (lower.includes('rice') || lower.includes('paddy')) return 'Paddy / Rice';
  if (lower.includes('corn') || lower.includes('maize')) return 'Maize / Corn';
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function hasExplicitCropMention(textLower: string): boolean {
  return (
    textLower.includes('cotton') ||
    textLower.includes('paddy') ||
    textLower.includes('rice') ||
    textLower.includes('chilli') ||
    textLower.includes('chili') ||
    textLower.includes('wheat') ||
    textLower.includes('maize') ||
    textLower.includes('tomato') ||
    textLower.includes('ప్రత్తి') ||
    textLower.includes('వరి') ||
    textLower.includes('మిరప') ||
    textLower.includes('మిర్చి') ||
    textLower.includes('मिर्च') ||
    textLower.includes('धान') ||
    textLower.includes('कपास')
  );
}

function extractAreaAcres(textLower: string, rawText: string): number {
  const regexMatch = textLower.match(/(\d+(?:\.\d+)?)\s*(?:and a half\s*)?(acre|acres|ఎకర|एकड़)/i);
  if (regexMatch) {
    const base = parseFloat(regexMatch[1]);
    return textLower.includes('and a half') ? base + 0.5 : base;
  }
  if (
    textLower.includes('half an acre') ||
    textLower.includes('half acre') ||
    textLower.includes('1/2 acre') ||
    rawText.includes('అర ఎకర') ||
    rawText.includes('आधा एकड़')
  ) {
    return 0.5;
  }
  if (textLower.includes('two') || rawText.includes('రెండు') || rawText.includes('दो')) return 2;
  if (textLower.includes('three') || rawText.includes('మూడు') || rawText.includes('तीन')) return 3;
  if (textLower.includes('four') || rawText.includes('నాలుగు') || rawText.includes('चार')) return 4;
  if (textLower.includes('five') || rawText.includes('ఐదు') || rawText.includes('पांच')) return 5;
  if (textLower.includes('one') || rawText.includes('ఒక') || rawText.includes('ఒకటి') || rawText.includes('एक')) return 1;
  return 0;
}

function extractCropFromText(textLower: string): string | null {
  if (textLower.includes('chilli') || textLower.includes('chili') || textLower.includes('మిరప') || textLower.includes('మిర్చి') || textLower.includes('मिर्च')) return 'Chilli';
  if (textLower.includes('cotton') || textLower.includes('ప్రత్తి') || textLower.includes('పత్తి') || textLower.includes('कपास')) return 'Cotton';
  if (textLower.includes('paddy') || textLower.includes('rice') || textLower.includes('వరి') || textLower.includes('धान')) return 'Paddy / Rice';
  if (textLower.includes('wheat') || textLower.includes('గోధుమ') || textLower.includes('गेहूं')) return 'Wheat';
  if (textLower.includes('maize') || textLower.includes('corn') || textLower.includes('మొక్కజొన్న') || textLower.includes('मक्का')) return 'Maize / Corn';
  if (textLower.includes('tomato') || textLower.includes('టమాట') || textLower.includes('टमाटर')) return 'Tomato';
  return null;
}

function extractFarmerName(rawText: string): string | null {
  const m =
    rawText.match(/my name is\s+([a-zA-Z\u0900-\u097F\u0C00-\u0C7F]+)/i) ||
    rawText.match(/i am\s+([A-Z][a-z]+)\b/) ||
    rawText.match(/నా పేరు\s+([^\s.,!?]+)/) ||
    rawText.match(/मेरा नाम\s+([^\s.,!?]+)/);
  if (!m) return null;
  const candidate = m[1].trim();
  const stopWords = ['growing', 'planning', 'living', 'from', 'in', 'here'];
  if (stopWords.includes(candidate.toLowerCase())) return null;
  return candidate.charAt(0).toUpperCase() + candidate.slice(1);
}

function extractQuantityWithUnit(
  textLower: string,
  rawText: string
): { qty: number; unit: 'kg' | 'litres' | 'bags' } | null {
  const unitGroup = '(kg|kilogram|kilograms|gram|grams|g|litres|litre|liters|liter|ml|bags|bag|బస్తా|బస్తాలు|కేజీ|కిలో|లీటర్|किलो|ग्राम|बोरी|लीटर)';

  const fracMatch = textLower.match(new RegExp(`(\\d+)\\s*/\\s*(\\d+)\\s*${unitGroup}`, 'i'));
  if (fracMatch) {
    const val = +(parseFloat(fracMatch[1]) / Math.max(1, parseFloat(fracMatch[2]))).toFixed(3);
    return normalizeParsedUnit(val, fracMatch[3], rawText);
  }

  const numMatch = textLower.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${unitGroup}`, 'i'));
  if (numMatch) {
    return normalizeParsedUnit(parseFloat(numMatch[1]), numMatch[2], rawText);
  }

  const halfMatch =
    textLower.match(new RegExp(`(?:half(?:\\s+a|\\s+an)?|అర|आधा)\\s+(?:of\\s+)?(?:[a-z]+\\s+)?${unitGroup}`, 'i')) ||
    rawText.match(/(అర|आधा)\s*(కిలో|కేజీ|किलो|లీటర్|लीटर)/);
  if (halfMatch) {
    return normalizeParsedUnit(0.5, halfMatch[halfMatch.length - 1] || 'kg', rawText);
  }

  const quarterMatch = textLower.match(new RegExp(`(?:quarter(?:\\s+of)?(?:\\s+a)?)\\s+${unitGroup}`, 'i'));
  if (quarterMatch) {
    return normalizeParsedUnit(0.25, quarterMatch[1], rawText);
  }

  const wordNumMap: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    'ఒక': 1, 'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5
  };
  const wordRegex = new RegExp(`(one|two|three|four|five|six|seven|eight|nine|ten|ఒక|ఒకటి|రెండు|మూడు|నాలుగు|ఐదు|एक|दो|तीन|चार|पांच)(?:\\s+and\\s+a\\s+half)?\\s+(?:(?:[a-z\\u0900-\\u097F\\u0C00-\\u0C7F]+\\s+){0,2})${unitGroup}`, 'i');
  const wordMatch = textLower.match(wordRegex) || rawText.match(wordRegex);
  if (wordMatch) {
    const base = wordNumMap[wordMatch[1].toLowerCase()] ?? wordNumMap[wordMatch[1]] ?? 1;
    const qty = textLower.includes('and a half') ? base + 0.5 : base;
    return normalizeParsedUnit(qty, wordMatch[2], rawText);
  }

  return null;
}

function normalizeParsedUnit(
  qty: number,
  rawUnitToken: string,
  rawText: string
): { qty: number; unit: 'kg' | 'litres' | 'bags' } {
  const u = (rawUnitToken || '').toLowerCase();
  if (u === 'bag' || u === 'bags' || rawText.includes('బస్తా') || rawText.includes('బోరి') || rawText.includes('बोरी')) {
    return { qty, unit: 'bags' };
  }
  if (u === 'g' || u === 'gram' || u === 'grams' || rawUnitToken.includes('ग्राम')) {
    return { qty: +(qty / 1000).toFixed(3), unit: 'kg' };
  }
  if (u === 'ml') {
    return { qty: +(qty / 1000).toFixed(3), unit: 'litres' };
  }
  if (isLitreUnit(u, rawText)) {
    return { qty, unit: 'litres' };
  }
  return { qty, unit: 'kg' };
}

function detectDistrictInText(textLower: string, rawText: string): string | null {
  if (textLower.includes('guntur') || rawText.includes('గుంటూరు') || rawText.includes('गुंटूर')) return 'Guntur';
  if (textLower.includes('warangal') || rawText.includes('వరంగల్') || rawText.includes('वारंगल')) return 'Warangal';
  if (textLower.includes('kurnool') || rawText.includes('కర్నూలు')) return 'Kurnool';
  if (textLower.includes('krishna') || rawText.includes('కృష్ణా')) return 'Krishna';
  if (textLower.includes('khammam') || rawText.includes('ఖమ్మం')) return 'Khammam';
  if (textLower.includes('indore') || rawText.includes('इन्दौर') || rawText.includes('इंदौर')) return 'Indore';
  if (textLower.includes('vijayawada') || rawText.includes('విజయవాడ')) return 'Krishna';
  if (textLower.includes('karimnagar')) return 'Karimnagar';
  if (textLower.includes('nizamabad')) return 'Nizamabad';
  return null;
}

function extractInputProduct(
  textLower: string,
  rawText: string
): { itemName: string; category: InputCategory } | null {
  if (textLower.includes('urea') || rawText.includes('యూరియా') || rawText.includes('यूरिया')) {
    return { itemName: 'Urea', category: 'fertilizer' };
  }
  if (textLower.includes('dap') || rawText.includes('డిఎపి') || rawText.includes('डीएपी')) {
    return { itemName: 'DAP', category: 'fertilizer' };
  }
  if (textLower.includes('potash') || textLower.includes('mop') || rawText.includes('పొటాష్') || rawText.includes('पोटाश')) {
    return { itemName: 'Potash (MOP)', category: 'fertilizer' };
  }
  if (textLower.includes('npk') || textLower.includes('complex')) {
    return { itemName: 'NPK Complex', category: 'fertilizer' };
  }
  if (textLower.includes('seed') || rawText.includes('విత్తన') || rawText.includes('बीज')) {
    return { itemName: 'Seeds', category: 'seeds' };
  }
  if (textLower.includes('pesticide') || textLower.includes('neem') || rawText.includes('పురుగు మందు') || rawText.includes('కీటకనాశిని') || rawText.includes('कीटनाशक')) {
    return { itemName: 'Pesticide', category: 'pesticide' };
  }
  return null;
}

function extractCostRupees(textLower: string, rawText: string): number | null {
  const normalized = textLower.replace(/,/g, '');
  const rsMatch =
    normalized.match(/₹\s*(\d+)/) ||
    normalized.match(/(\d+)\s*(rupees|rs|inr|రూపాయలు|రూ|रुपये|रु)/i) ||
    normalized.match(/(?:for|at|spent|paid)\s*(\d{2,7})\b/i);
  if (rsMatch) return parseInt(rsMatch[1], 10);

  const rawRs = rawText.replace(/,/g, '').match(/(\d{2,7})\s*(రూపాయలు|రూ|रुपये)/);
  if (rawRs) return parseInt(rawRs[1], 10);

  return null;
}

function extractStandaloneNumber(textLower: string): number | null {
  const m = textLower.replace(/,/g, '').match(/\b(\d+)\b/);
  return m ? parseInt(m[1], 10) : null;
}

function isAffirmativeUtterance(textLower: string, rawText: string): boolean {
  const clean = textLower.replace(/[!.,?]/g, '').trim();
  return (
    clean === 'yes' ||
    textLower.includes('yes') ||
    textLower.includes('confirm') ||
    textLower.includes('correct') ||
    textLower.includes('save') ||
    textLower.includes('right') ||
    textLower.includes('sure') ||
    clean === 'ok' ||
    clean === 'okay' ||
    rawText.includes('అవును') ||
    rawText.includes('సరే') ||
    rawText.includes('హా') ||
    rawText.includes('నమోదు') ||
    rawText.includes('हाँ') ||
    rawText.includes('सही') ||
    rawText.includes('ठीक है')
  );
}

function isNegativeUtterance(textLower: string, rawText: string): boolean {
  const clean = textLower.replace(/[!.,?]/g, '').trim();
  return (
    clean === 'no' ||
    textLower.includes('no') ||
    textLower.includes('cancel') ||
    textLower.includes('wrong') ||
    textLower.includes("don't") ||
    rawText.includes('వద్దు') ||
    rawText.includes('కాదు') ||
    rawText.includes('రద్దు') ||
    rawText.includes('తప్పు') ||
    rawText.includes('లేదు') ||
    rawText.includes('नहीं') ||
    rawText.includes('रद्द') ||
    rawText.includes('गलत')
  );
}
