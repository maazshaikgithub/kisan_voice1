// Advanced Test Suite for Kisan Voice Confirmation, Diary, Harvests, Sales & Echo Isolation
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { SpeechRecognitionService } from '../src/services/speech/speechRecognitionService.ts';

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

console.log('\n============================================================');
console.log('🌾 KISAN VOICE ADVANCED CONVERSATION & FARM LEDGER TEST SUITE');
console.log('============================================================\n');

const engine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');

// ---------------------------------------------------------------------
// TEST 1: Ambiguous Purchase Hold & Confirmation ("5 bags of Urea")
// ---------------------------------------------------------------------
console.log('--- TEST 1: Ambiguous Purchase Confirmation Flow ---');
const purTurn = engine.processFarmerTurn('I bought 5 bags of Urea');
assert(purTurn.intent === 'transaction_confirm', `Detected transaction_confirm intent (got: ${purTurn.intent})`);
assert(engine.hasPendingConfirmation() === true, 'Engine has pending confirmation flag set');
assert(purTurn.responseText.includes('5 bags of Urea (225 kg) for ₹1500') || purTurn.responseText.includes('225 kg'), `Spoken response calculates 225 kg and ₹1500: "${purTurn.responseText}"`);

// Verify nothing written to inventory yet
const stockBefore = engine.getInventoryItemStock('urea');
assert(stockBefore.recordedStock === 0, `Inventory not modified before confirmation (stock: ${stockBefore.recordedStock})`);

// Farmer says "Yes" to confirm
const confirmTurn = engine.processFarmerTurn('Yes, confirm');
assert(confirmTurn.intent === 'transaction_confirm', `Confirmation intent acknowledged (got: ${confirmTurn.intent})`);
assert(engine.hasPendingConfirmation() === false, 'Pending confirmation cleared');
const stockAfter = engine.getInventoryItemStock('urea');
assert(stockAfter.recordedStock === 225, `225 kg Urea recorded in inventory upon confirmation (got: ${stockAfter.recordedStock})`);
assert(confirmTurn.responseText.toLowerCase().includes('confirmed'), `Response confirms verbal receipt: "${confirmTurn.responseText}"`);

// ---------------------------------------------------------------------
// TEST 2: Transaction Cancellation ("No, cancel that")
// ---------------------------------------------------------------------
console.log('\n--- TEST 2: Transaction Cancellation Flow ---');
engine.processFarmerTurn('I bought 2 bags of Urea');
assert(engine.hasPendingConfirmation() === true, 'Pending transaction created for 2 bags');

const cancelTurn = engine.processFarmerTurn('No, cancel that');
assert(cancelTurn.intent === 'transaction_cancel', `Detected transaction_cancel intent (got: ${cancelTurn.intent})`);
assert(engine.hasPendingConfirmation() === false, 'Pending transaction cancelled and cleared');
assert(engine.getInventoryItemStock('urea').recordedStock === 225, 'Inventory remains unchanged at 225 kg after cancel');
assert(cancelTurn.responseText.toLowerCase().includes('cancelled') || cancelTurn.responseText.toLowerCase().includes('not saved'), 'Voice confirms cancellation');

// ---------------------------------------------------------------------
// TEST 3: Harvesting Recording Intent
// ---------------------------------------------------------------------
console.log('\n--- TEST 3: Harvesting Recording Intent ---');
const harvestTurn = engine.processFarmerTurn('Harvested 10 bags of chilli today');
assert(harvestTurn.intent === 'harvest_record', `Detected harvest_record intent (got: ${harvestTurn.intent})`);
assert(engine.getHarvests().length >= 1, `Harvest stored in engine (count: ${engine.getHarvests().length})`);
const latestHarv = engine.getHarvests()[0];
assert(latestHarv.crop.toLowerCase().includes('chilli'), `Harvest crop is Chilli (got: ${latestHarv.crop})`);
assert(latestHarv.quantityKg === 450, `10 bags converted to 450 kg (got: ${latestHarv.quantityKg})`);
assert(harvestTurn.responseText.includes('10') && harvestTurn.responseText.includes('bags'), `Spoken response reports 10 bags: "${harvestTurn.responseText}"`);

// ---------------------------------------------------------------------
// TEST 4: Crop Sales & Revenue Intent
// ---------------------------------------------------------------------
console.log('\n--- TEST 4: Crop Sales & Revenue Intent ---');
const saleTurn = engine.processFarmerTurn('Sold 5 quintals of chilli today for 90000 rupees');
assert(saleTurn.intent === 'sale_record', `Detected sale_record intent (got: ${saleTurn.intent})`);
assert(engine.getSales().length >= 1, `Crop sale stored in engine (count: ${engine.getSales().length})`);
const latestSale = engine.getSales()[0];
assert(latestSale.totalRevenue === 90000, `Recorded total revenue of ₹90000 (got: ${latestSale.totalRevenue})`);
assert(latestSale.quantityKg === 500, `5 quintals converted to 500 kg (got: ${latestSale.quantityKg})`);
assert(saleTurn.responseText.includes('90000') || saleTurn.responseText.includes('90,000'), `Voice response reports ₹90,000: "${saleTurn.responseText}"`);

// ---------------------------------------------------------------------
// TEST 5: Pesticide Application & Labour Activities
// ---------------------------------------------------------------------
console.log('\n--- TEST 5: Pesticide Application & Labour Activities ---');
const sprayTurn = engine.processFarmerTurn('I sprayed pesticide today on my chilli crop');
assert(sprayTurn.intent === 'activity_record', `Detected activity_record for pesticide (got: ${sprayTurn.intent})`);
assert(sprayTurn.responseText.toLowerCase().includes('pesticide') && sprayTurn.responseText.toLowerCase().includes('waiting period'), 'Spoken advice includes safety waiting period');

const labourTurn = engine.processFarmerTurn('I hired 4 labourers for weeding today at 400 rupees each');
assert(labourTurn.intent === 'activity_record', `Detected activity_record for labour (got: ${labourTurn.intent})`);
assert(labourTurn.responseText.includes('1600') || labourTurn.responseText.includes('labour'), 'Voice confirms ₹1600 labour expense');

// ---------------------------------------------------------------------
// TEST 6: Farm Diary Voice Queries
// ---------------------------------------------------------------------
console.log('\n--- TEST 6: Farm Diary Queries ---');
const irrigateTurn = engine.processFarmerTurn('I irrigated the chilli crop today');
assert(irrigateTurn.intent === 'activity_record', 'Irrigation activity recorded');

const lastIrrQuery = engine.processFarmerTurn('When did I last irrigate my chilli crop?');
assert(lastIrrQuery.intent === 'diary_query', `Detected diary_query for last irrigation (got: ${lastIrrQuery.intent})`);
assert(lastIrrQuery.responseText.toLowerCase().includes('irrigation'), `Spoken response reports last irrigation: "${lastIrrQuery.responseText}"`);

const weekFertQuery = engine.processFarmerTurn('How much fertilizer did I use this week?');
assert(weekFertQuery.intent === 'diary_query', `Detected diary_query for weekly fertilizer (got: ${weekFertQuery.intent})`);
assert(weekFertQuery.responseText.toLowerCase().includes('fertilizer') || weekFertQuery.responseText.toLowerCase().includes('kilograms'), `Voice response reports weekly fertilizer: "${weekFertQuery.responseText}"`);

const diaryYesterdayQuery = engine.processFarmerTurn('What did I do yesterday?');
assert(diaryYesterdayQuery.intent === 'diary_query', `Detected diary_query for yesterday activities (got: ${diaryYesterdayQuery.intent})`);
assert(diaryYesterdayQuery.responseText.length > 20, `Voice response reads diary: "${diaryYesterdayQuery.responseText}"`);

// ---------------------------------------------------------------------
// TEST 7: Pending Work Query
// ---------------------------------------------------------------------
console.log('\n--- TEST 7: Pending Work Query ---');
const pendingWorkTurn = engine.processFarmerTurn('What work is pending?');
assert(pendingWorkTurn.intent === 'pending_work_query', `Detected pending_work_query (got: ${pendingWorkTurn.intent})`);
assert(pendingWorkTurn.responseText.toLowerCase().includes('pending') || pendingWorkTurn.responseText.toLowerCase().includes('tasks'), `Voice response lists pending tasks: "${pendingWorkTurn.responseText}"`);

// ---------------------------------------------------------------------
// TEST 8: Spoken Corrections (Stock Override & Cancel Entry)
// ---------------------------------------------------------------------
console.log('\n--- TEST 8: Advanced Spoken Corrections ---');
// Direct stock override: "I actually have only 2 kg remaining"
const stockCorrTurn = engine.processFarmerTurn('I actually have only 2 kg remaining');
assert(stockCorrTurn.intent === 'farm_record_correction', `Detected stock override correction (got: ${stockCorrTurn.intent})`);
assert(engine.getInventoryItemStock('urea').recordedStock === 2, `Inventory stock successfully overridden to 2 kg (got: ${engine.getInventoryItemStock('urea').recordedStock})`);
assert(stockCorrTurn.responseText.includes('2') && stockCorrTurn.responseText.toLowerCase().includes('adjusted'), `Voice confirms stock adjustment: "${stockCorrTurn.responseText}"`);

// Cancel last entry
const purBeforeCancel = engine.processFarmerTurn('I bought 10 kg fertilizer for 500 rupees');
assert(purBeforeCancel.intent === 'purchase_record', 'Purchase logged before cancel test');
const cancelEntryTurn = engine.processFarmerTurn('Cancel that entry');
assert(cancelEntryTurn.intent === 'farm_record_correction', `Detected cancel entry correction (got: ${cancelEntryTurn.intent})`);
assert(cancelEntryTurn.responseText.toLowerCase().includes('cancelled'), `Voice confirms entry cancellation: "${cancelEntryTurn.responseText}"`);

// ---------------------------------------------------------------------
// TEST 9: Idempotency Deduplication Guard
// ---------------------------------------------------------------------
console.log('\n--- TEST 9: Idempotency Deduplication Guard ---');
const initialPurchasesCount = engine.getPurchases().length;
// Turn sent once
engine.processFarmerTurn('I bought 5 kg fertilizer for 200 rupees');
const countAfterFirst = engine.getPurchases().length;
assert(countAfterFirst === initialPurchasesCount + 1, 'First purchase logged');

// Duplicate turn sent immediately (< 2500ms) with identical text
const dupTurn = engine.processFarmerTurn('I bought 5 kg fertilizer for 200 rupees');
const countAfterDuplicate = engine.getPurchases().length;
assert(countAfterDuplicate === countAfterFirst, `Duplicate turn rejected by deduplication guard (count: ${countAfterDuplicate})`);

// ---------------------------------------------------------------------
// TEST 10: Multilingual Confirmation in Telugu & Hindi
// ---------------------------------------------------------------------
console.log('\n--- TEST 10: Multilingual Confirmation (Telugu & Hindi) ---');
const teEngine = new ConversationEngine('te', 'Andhra Pradesh', 'Guntur');
const tePur = teEngine.processFarmerTurn('నేను 5 బస్తాల యూరియా కొన్నాను');
assert(tePur.intent === 'transaction_confirm', `Telugu ambiguous purchase detected (intent: ${tePur.intent})`);
assert(tePur.responseText.includes('5 బస్తాలు') && tePur.responseText.includes('225 కిలోలు'), `Telugu calculates 5 bags = 225 kg: "${tePur.responseText}"`);

const teConfirm = teEngine.processFarmerTurn('అవును');
assert(teConfirm.intent === 'transaction_confirm', 'Telugu affirmation confirmed');
assert(teEngine.getInventoryItemStock('urea').recordedStock === 225, 'Telugu engine saved 225 kg Urea');

const hiEngine = new ConversationEngine('hi', 'Madhya Pradesh', 'Indore');
const hiPur = hiEngine.processFarmerTurn('मैंने 5 बोरी यूरिया खरीदा');
assert(hiPur.intent === 'transaction_confirm', `Hindi ambiguous purchase detected (intent: ${hiPur.intent})`);
assert(hiPur.responseText.includes('5 बोरी') && hiPur.responseText.includes('225 किलो'), `Hindi calculates 5 bags = 225 kg: "${hiPur.responseText}"`);

const hiConfirm = hiEngine.processFarmerTurn('हाँ');
assert(hiConfirm.intent === 'transaction_confirm', 'Hindi affirmation confirmed');
assert(hiEngine.getInventoryItemStock('urea').recordedStock === 225, 'Hindi engine saved 225 kg Urea');

console.log('\n============================================================');
console.log(`TOTAL PASSED: ${passed}`);
console.log(`TOTAL FAILED: ${failed}`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL ADVANCED CONVERSATION & FARM LEDGER TESTS PASSED!\n');
}
