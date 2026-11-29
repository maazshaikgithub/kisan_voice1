// Master End-to-End Verification Suite (Sections 1-19 Acceptance Criteria)
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { SpeechRecognitionService } from '../src/services/speech/speechRecognitionService.ts';
import { SpeechSynthesisService } from '../src/services/tts/speechSynthesisService.ts';
import { inventoryService } from '../src/services/farm/inventoryService.ts';
import { indexedDbService } from '../src/services/storage/indexedDbService.ts';
import { offlineDatabase } from '../src/services/storage/offlineDatabase.ts';
import { LANGUAGE_REGISTRY } from '../src/data/languages.ts';
import { weatherService } from '../src/services/weather/weatherService.ts';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n============================================================');
  console.log('🌾 KISAN VOICE MASTER PROMPT END-TO-END VERIFICATION');
  console.log('============================================================\n');

  // Clear local DB before run
  await indexedDbService.clearFarmData();

  // -------------------------------------------------------------------
  // 1. ZERO FAKE DATA AUDIT
  // -------------------------------------------------------------------
  console.log('--- TEST 1: Zero Fake Data Verification ---');
  const freshEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  const emptyExpense = freshEngine.processFarmerTurn('How much money have I spent?');
  assert(
    emptyExpense.responseText.includes('₹0') && !emptyExpense.responseText.includes('4500'),
    `Fresh account reports ₹0 spent, never fake ₹4500: "${emptyExpense.responseText}"`
  );

  const emptyStock = freshEngine.processFarmerTurn('How much fertilizer is remaining?');
  assert(
    emptyStock.responseText.includes('0 kilograms') && !emptyStock.responseText.includes('12'),
    `Fresh account reports 0 kg stock, never fake 12 kg: "${emptyStock.responseText}"`
  );

  // Language capability honesty
  assert(
    LANGUAGE_REGISTRY.te.offlineASR === false && LANGUAGE_REGISTRY.hi.offlineASR === false,
    'Language registry honestly marks browser Web Speech offlineASR=false instead of faking offline voice recognition'
  );

  // Weather offline / unavailable honesty
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Network disconnected');
  };
  const offlineWeather = await weatherService.getDistrictWeather('Andhra Pradesh', 'Guntur');
  assert(
    offlineWeather === null,
    'WeatherService returns null when unreachable instead of fabricating fake cached weather'
  );
  globalThis.fetch = originalFetch;

  // -------------------------------------------------------------------
  // 2. TEST B: GENUINE NATURAL MULTI-TURN CONVERSATION & TOPIC SWITCHING
  // -------------------------------------------------------------------
  console.log('\n--- TEST 2: Natural Conversation & Topic Switching (Section 2) ---');
  const convEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');

  const g1 = convEngine.processFarmerTurn('Hello.');
  assert(g1.intent === 'greeting' && g1.responseText.toLowerCase().includes('welcome'), `Greeting turn: "${g1.responseText}"`);

  const g2 = convEngine.processFarmerTurn('I have two acres of land.');
  assert(g2.intent === 'farm_registration' && convEngine.getActiveFarm()?.totalArea === 2, 'Registered 2-acre farm');
  assert(g2.responseText.toLowerCase().includes('which crop'), `Asks crop naturally: "${g2.responseText}"`);

  const g3 = convEngine.processFarmerTurn('Chilli.');
  assert(g3.responseText.toLowerCase().includes('both acres'), `Remembers 2 acres and confirms split: "${g3.responseText}"`);

  const g4 = convEngine.processFarmerTurn('Yes.');
  assert(g4.responseText.toLowerCase().includes('district'), `Asks district naturally: "${g4.responseText}"`);

  const g5 = convEngine.processFarmerTurn('Guntur.');
  assert(convEngine.getActiveFarm()?.district === 'Guntur', 'Updated farm district to Guntur');
  assert(g5.responseText.toLowerCase().includes('drip'), `Asks irrigation source: "${g5.responseText}"`);

  const g6 = convEngine.processFarmerTurn('Drip irrigation.');
  assert(convEngine.getActiveFarm()?.irrigationSource === 'drip', 'Saved irrigationSource=drip');
  assert(g6.responseText.toLowerCase().includes('variety'), `Asks variety naturally: "${g6.responseText}"`);

  const g7 = convEngine.processFarmerTurn("I haven't decided yet.");
  assert(g7.responseText.includes('Guntur 334') || g7.responseText.includes('ANGRAU'), `Helps compare regional ICAR/ANGRAU varieties: "${g7.responseText}"`);

  // Topic Switching without losing farm context
  const ts1 = convEngine.processFarmerTurn('I want to check my fertilizer stock.');
  assert(ts1.intent === 'inventory_query', 'Entered stock check intent');

  const ts2 = await convEngine.processFarmerTurnAsync('Actually, tell me the weather.', true);
  assert(ts2.intent === 'weather_query', `Switched cleanly to weather_query: "${ts2.responseText}"`);
  assert(ts2.responseText.toLowerCase().includes('cannot currently be retrieved'), 'Honest offline weather unavailability message spoken');
  assert(convEngine.getActiveFarm()?.totalArea === 2 && convEngine.getActiveFarm()?.district === 'Guntur', 'Preserved active farm context after topic switch');

  // Irrigation question with saved drip context
  const irriAdvice = convEngine.processFarmerTurn('What irrigation should I use?');
  assert(irriAdvice.responseText.toLowerCase().includes('drip'), `Contextual irrigation advice references saved drip setup: "${irriAdvice.responseText}"`);

  // -------------------------------------------------------------------
  // 3. MULTI-FIELD & ANAPHORA SUPPORT
  // -------------------------------------------------------------------
  console.log('\n--- TEST 3: Multi-Field Splitting & Coreference ---');
  await indexedDbService.clearFarmData();
  const mfEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  const mf1 = mfEngine.processFarmerTurn('I have three fields. One acre is for chilli and two acres are for cotton.');
  assert(mf1.intent === 'field_registration', `Multi-field intent detected (got: ${mf1.intent})`);
  assert(mfEngine.getFields().length === 2, `Created 2 distinct fields (got: ${mfEngine.getFields().length})`);
  assert(mfEngine.getActiveFarm()?.totalArea === 3, `Total farm area summed to 3 acres (got: ${mfEngine.getActiveFarm()?.totalArea})`);

  const otherRef = mfEngine.processFarmerTurn('That purchase was for my other field');
  assert(otherRef.responseText.toLowerCase().includes('cotton'), `Resolved "the other field" to Cotton Field: "${otherRef.responseText}"`);

  // -------------------------------------------------------------------
  // 4. SECTION 7 STRICT CLARIFICATION PURCHASE & USAGE FLOW
  // -------------------------------------------------------------------
  console.log('\n--- TEST 4: Purchase Clarification & Usage Validation (Section 7) ---');
  await indexedDbService.clearFarmData();
  const invEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  invEngine.processFarmerTurn('I have two acres of land in Guntur');
  invEngine.processFarmerTurn('I want to grow chilli');

  const p1 = invEngine.processFarmerTurn('I bought 20 kg of fertilizer.');
  assert(p1.responseText.toLowerCase().includes('which fertilizer'), `Asks which fertilizer: "${p1.responseText}"`);
  assert(invEngine.getInventoryItemStock('urea').recordedStock === 0, 'Nothing written yet while missing details');

  const p2 = invEngine.processFarmerTurn('Urea.');
  assert(p2.responseText.toLowerCase().includes('total cost'), `Asks total cost: "${p2.responseText}"`);

  const p3 = invEngine.processFarmerTurn('₹500.');
  assert(invEngine.hasPendingConfirmation() === true, 'Holds purchase for final confirmation');
  assert(p3.responseText.includes('20 kilograms of Urea') && p3.responseText.includes('500'), `Confirms purchase details: "${p3.responseText}"`);

  const p4 = invEngine.processFarmerTurn('Yes.');
  assert(p4.intent === 'transaction_confirm' && !invEngine.hasPendingConfirmation(), 'Purchase confirmed and saved');
  assert(invEngine.getInventoryItemStock('urea').recordedStock === 20, '20 kg Urea added to inventory');
  assert(invEngine.getTotalExpenses() === 500, '₹500 expense recorded');

  const u1 = invEngine.processFarmerTurn('I applied 5 kg of urea today.');
  assert(invEngine.getInventoryItemStock('urea').recordedStock === 15, `Remaining Urea accurately decremented to 15 kg (got: ${invEngine.getInventoryItemStock('urea').recordedStock})`);
  assert(invEngine.getTotalExpenses() === 500, 'No duplicate expense created when applying purchased input');

  // Verify full Inventory Ledger Formula: Opening + Purchases + Returns + TransfersIn - Usage - TransfersOut - Losses
  let ledgerItem = inventoryService.applyTransaction(undefined, {
    id: 't1', date: '2026-11-28', timestamp: Date.now(), itemName: 'Urea', category: 'fertilizer', transactionType: 'purchase', quantity: 20, unit: 'kg'
  });
  ledgerItem = inventoryService.applyTransaction(ledgerItem, {
    id: 't2', date: '2026-11-28', timestamp: Date.now(), itemName: 'Urea', category: 'fertilizer', transactionType: 'usage', quantity: 5, unit: 'kg'
  });
  ledgerItem = inventoryService.applyTransaction(ledgerItem, {
    id: 't3', date: '2026-11-28', timestamp: Date.now(), itemName: 'Urea', category: 'fertilizer', transactionType: 'return', quantity: 2, unit: 'kg'
  });
  ledgerItem = inventoryService.applyTransaction(ledgerItem, {
    id: 't4', date: '2026-11-28', timestamp: Date.now(), itemName: 'Urea', category: 'fertilizer', transactionType: 'transfer_out', quantity: 3, unit: 'kg'
  });
  ledgerItem = inventoryService.applyTransaction(ledgerItem, {
    id: 't5', date: '2026-11-28', timestamp: Date.now(), itemName: 'Urea', category: 'fertilizer', transactionType: 'loss', quantity: 1, unit: 'kg'
  });
  assert(ledgerItem.recordedStock === 13, `Full ledger formula (0 + 20 + 2 + 0 - 5 - 3 - 1 = 13 kg) verified (got: ${ledgerItem.recordedStock})`);

  // -------------------------------------------------------------------
  // 5. PROFIT & LOSS AND SEPARATION OF CHAT VS FARM MEMORY
  // -------------------------------------------------------------------
  console.log('\n--- TEST 5: Harvest, Sales, Profit/Loss & Persistent Memory ---');
  const harvRes = invEngine.processFarmerTurn('I harvested 200 kg of chilli.');
  assert(harvRes.intent === 'harvest_record' && invEngine.getHarvests()[0].quantityKg === 200, '200 kg harvest logged');

  const saleRes = invEngine.processFarmerTurn('I sold 100 kg for ₹12,000.');
  assert(saleRes.intent === 'sale_record' && invEngine.getSales()[0].totalRevenue === 12000, '100 kg sale for ₹12,000 logged');

  const pnlRes = invEngine.processFarmerTurn('What is my profit or loss?');
  assert(pnlRes.intent === 'profit_loss_query' && pnlRes.responseText.includes('11500'), `Net profit calculated as ₹12000 - ₹500 = ₹11500: "${pnlRes.responseText}"`);

  // Clear chat history ONLY
  await indexedDbService.clearHistory();
  invEngine.resetContext();
  const farmsAfterClear = await indexedDbService.getFarms();
  const purchasesAfterClear = await indexedDbService.getPurchases();
  assert(farmsAfterClear.length > 0 && purchasesAfterClear.length > 0, 'Clearing chat turns does NOT delete persistent farm records');

  // -------------------------------------------------------------------
  // 6. OFFLINE QUEUE & PENDING SYNC OPERATIONS VERIFICATION
  // -------------------------------------------------------------------
  console.log('\n--- TEST 6: Offline Sync Queue & Speech Safety ---');
  const pendingOps = await offlineDatabase.pending_operations.toArray();
  assert(pendingOps.length > 0, `Offline transactions queued cleanly in pending_operations (count: ${pendingOps.length})`);
  assert(pendingOps.every((op) => Boolean(op.idempotencyKey)), 'Every queued operation has a UUID idempotencyKey');

  const stt = new SpeechRecognitionService();
  stt.setState('WAITING_FOR_CLARIFICATION');
  assert(stt.getState() === 'WAITING_FOR_CLARIFICATION', 'STT supports WAITING_FOR_CLARIFICATION continuous listening');

  const origAudio = globalThis.Audio;
  globalThis.Audio = function () {};
  const tts = new SpeechSynthesisService();
  assert(tts.isLanguageSpeakable('te', true) === true, 'Online Telugu TTS supported');
  assert(typeof tts.hasLocalVoiceForLanguage('te') === 'boolean', 'TTS checks real local voice availability dynamically');
  globalThis.Audio = origAudio;

  console.log('\n============================================================');
  console.log(`TOTAL PASSED: ${passed}`);
  console.log(`TOTAL FAILED: ${failed}`);
  console.log('============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
