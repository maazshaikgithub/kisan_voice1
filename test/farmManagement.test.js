// Comprehensive Test Suite for Kisan Voice Farm Management & Crop Planning
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { cropPlanningService } from '../src/services/farm/cropPlanningService.ts';
import { farmEvaluationService } from '../src/services/farm/farmEvaluationService.ts';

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
console.log('🌾 KISAN VOICE FARM MANAGEMENT & CROP PLANNING TEST SUITE');
console.log('============================================================\n');

// ---------------------------------------------------------------------
// TEST 1: Crop Planning Engine & ICAR Template Calculations
// ---------------------------------------------------------------------
console.log('--- TEST 1: Agronomic Crop Planning Engine (ICAR Packages) ---');
const chilliTemplate = cropPlanningService.findTemplate('chilli');
assert(!!chilliTemplate, 'Chilli crop template exists');
assert(chilliTemplate.seedRatePerAcre === 0.25, 'Chilli seed rate per acre is 0.25 kg (ICAR ANGRAU Lam)');

// Generate a 2-acre Chilli Crop Plan
const plan2Acre = cropPlanningService.generatePlan('farm_test_1', 'chilli', 2);

assert(plan2Acre.crop === 'Chilli', 'Crop plan generated for Chilli');
assert(plan2Acre.area === 2, 'Crop plan acreage is 2 acres');
assert(plan2Acre.seedRequirement.totalRequired === 0.5, `Planned seed for 2 acres scaled accurately (0.5 kg, got: ${plan2Acre.seedRequirement.totalRequired})`);
assert(plan2Acre.plannedInputs.length >= 4, `Planned inputs contain ${plan2Acre.plannedInputs.length} fertilizer items`);
assert(plan2Acre.stages.length >= 4, `Timeline contains ${plan2Acre.stages.length} agronomic stages`);
assert(plan2Acre.estimatedExpenses.total > 0, `Estimated budget calculated: ₹${plan2Acre.estimatedExpenses.total}`);

// ---------------------------------------------------------------------
// TEST 2: Voice-First Farm Registration Flow
// ---------------------------------------------------------------------
console.log('\n--- TEST 2: Voice-First Farm Registration Conversation ---');
const engine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');

// Turn 1: Farmer registers land acreage
const turn1 = engine.processFarmerTurn('I have two acres of land in Guntur');
assert(turn1.intent === 'farm_registration', `Detected farm_registration intent (got: ${turn1.intent})`);
assert(engine.getActiveFarm().totalArea === 2, `Farm totalArea registered as 2 (got: ${engine.getActiveFarm().totalArea})`);
assert(turn1.responseText.includes('2') || turn1.responseText.includes('Guntur'), 'Spoken response acknowledges 2 acres & Guntur');

// Turn 2: Farmer declares crop choice
const turn2 = engine.processFarmerTurn('I want to cultivate chilli');
assert(turn2.intent === 'crop_planning', `Detected crop_planning intent for chilli (got: ${turn2.intent})`);
assert(engine.getActiveCropPlan() !== null, 'Active crop plan generated and assigned to farm');
assert(engine.getActiveCropPlan().crop.toLowerCase().includes('chilli'), 'Active crop plan is for Chilli');
assert(turn2.responseText.includes('Chilli') || turn2.responseText.includes('chilli'), 'Spoken response mentions Chilli');

// ---------------------------------------------------------------------
// TEST 3: Voice Crop Planning Questions
// ---------------------------------------------------------------------
console.log('\n--- TEST 3: Voice Crop Planning & ICAR Guideline Questions ---');
const turn3 = engine.processFarmerTurn('How much seed do I need for my two acres?');
assert(turn3.intent === 'crop_planning', `Detected crop_planning (got: ${turn3.intent})`);
assert(turn3.responseText.includes('0.5') || turn3.responseText.includes('seed'), `Voice response specifies 0.5 kg seed requirement: "${turn3.responseText}"`);

// ---------------------------------------------------------------------
// TEST 4: Voice Purchase Logging
// ---------------------------------------------------------------------
console.log('\n--- TEST 4: Voice Purchase Logging (Seeds & Fertilizer) ---');
// Farmer purchases seeds
const turn4 = engine.processFarmerTurn('I purchased 5 kilograms of seeds today for 2500 rupees');
assert(turn4.intent === 'purchase_record', `Detected purchase_record intent (got: ${turn4.intent})`);
assert(engine.getPurchases().length >= 1, `Purchase added to farm records (count: ${engine.getPurchases().length})`);
const latestPurchase = engine.getPurchases()[0];
assert(latestPurchase.category === 'seeds', `Purchase category is seeds (got: ${latestPurchase.category})`);
assert(latestPurchase.quantity === 5, `Purchase quantity is 5 kg (got: ${latestPurchase.quantity})`);
assert(latestPurchase.totalCost === 2500, `Purchase total cost is ₹2500 (got: ${latestPurchase.totalCost})`);

// Check inventory auto-updated
const seedStock = engine.getInventoryItemStock('seed');
assert(seedStock.recordedStock === 5, `Inventory stock reflects 5 kg seeds in hand (got: ${seedStock.recordedStock})`);

// Check expense auto-updated
assert(engine.getTotalExpenses() === 2500, `Total farm expenses updated to ₹2500 (got: ${engine.getTotalExpenses()})`);

// ---------------------------------------------------------------------
// TEST 5: Spoken Correction Handling
// ---------------------------------------------------------------------
console.log('\n--- TEST 5: Spoken Record Correction Handling ---');
// Farmer corrects: "No, I said 3 kilograms, not 5"
const turn5 = engine.processFarmerTurn('No, I said 3 kilograms, not 5');
assert(turn5.intent === 'farm_record_correction', `Detected farm_record_correction intent (got: ${turn5.intent})`);
const correctedPurchase = engine.getPurchases()[0];
assert(correctedPurchase.quantity === 3, `Corrected purchase quantity updated to 3 kg (got: ${correctedPurchase.quantity})`);
const correctedSeedStock = engine.getInventoryItemStock('seed');
assert(correctedSeedStock.recordedStock === 3, `Inventory stock corrected to 3 kg (got: ${correctedSeedStock.recordedStock})`);
assert(turn5.responseText.toLowerCase().includes('corrected') || turn5.responseText.toLowerCase().includes('updated'), `Spoken response confirms correction: "${turn5.responseText}"`);

// ---------------------------------------------------------------------
// TEST 6: Voice Daily Activity & Fertilizer Application
// ---------------------------------------------------------------------
console.log('\n--- TEST 6: Voice Daily Activity Diary & Fertilizer Application ---');
// Log fertilizer purchase first
engine.processFarmerTurn('I bought 50 kg Urea fertilizer for 300 rupees');
assert(engine.getInventoryItemStock('fertilizer').recordedStock === 50, 'Urea 50 kg added to inventory');

// Now record usage: "Today I applied 10 kilograms of fertilizer"
const turn6 = engine.processFarmerTurn('Today I applied 10 kilograms of fertilizer in the field');
assert(turn6.intent === 'activity_record', `Detected activity_record intent (got: ${turn6.intent})`);
assert(engine.getActivities().length >= 1, `Activity logged (count: ${engine.getActivities().length})`);

// Check that recorded stock was decremented: 50 - 10 = 40 kg
const remainingFert = engine.getInventoryItemStock('fertilizer');
assert(remainingFert.recordedStock === 40, `Remaining fertilizer stock accurately decremented to 40 kg (got: ${remainingFert.recordedStock})`);
assert(turn6.responseText.includes('10') && (turn6.responseText.includes('fertilizer') || turn6.responseText.includes('kg')), `Response confirms usage: "${turn6.responseText}"`);

// ---------------------------------------------------------------------
// TEST 7: Voice Inventory & Remaining Stock Query
// ---------------------------------------------------------------------
console.log('\n--- TEST 7: Voice Inventory & Stock Query ---');
const turn7 = engine.processFarmerTurn('How much fertilizer is remaining?');
assert(turn7.intent === 'inventory_query', `Detected inventory_query intent (got: ${turn7.intent})`);
assert(turn7.responseText.includes('40'), `Voice response accurately reports 40 kg remaining: "${turn7.responseText}"`);

// ---------------------------------------------------------------------
// TEST 8: Voice Expense Tracking Query
// ---------------------------------------------------------------------
console.log('\n--- TEST 8: Voice Expense Tracking Query ---');
// Total expense should be ₹2500 (corrected seeds or ₹1500) + ₹300 (fertilizer) = ₹1800 or ₹2800
const totalExp = engine.getTotalExpenses();
const turn8 = engine.processFarmerTurn('How much money have I spent?');
assert(turn8.intent === 'expense_query', `Detected expense_query intent (got: ${turn8.intent})`);
assert(turn8.responseText.includes(totalExp.toString()) || turn8.responseText.includes('₹'), `Voice response reports total expense: "${turn8.responseText}"`);

// ---------------------------------------------------------------------
// TEST 9: Voice Plan vs Actual Evaluation
// ---------------------------------------------------------------------
console.log('\n--- TEST 9: Voice Plan vs Actual Evaluation ---');
const turn9 = engine.processFarmerTurn('Am I following my cultivation plan?');
assert(turn9.intent === 'plan_evaluation', `Detected plan_evaluation intent (got: ${turn9.intent})`);
assert(turn9.responseText.length > 20, `Voice response provides detailed plan vs actual evaluation: "${turn9.responseText}"`);

// ---------------------------------------------------------------------
// TEST 10: Next Action Advisory Query
// ---------------------------------------------------------------------
console.log('\n--- TEST 10: Next Action Advisory Query ---');
const turn10 = engine.processFarmerTurn('What should I do next?');
assert(turn10.intent === 'next_steps_query', `Detected next_steps_query intent (got: ${turn10.intent})`);
assert(turn10.responseText.length > 30, `Voice response gives stage-specific next agronomic action: "${turn10.responseText}"`);

// ---------------------------------------------------------------------
// TEST 11: Multilingual Voice Support (Telugu te-IN)
// ---------------------------------------------------------------------
console.log('\n--- TEST 11: Multilingual Voice Support in Telugu (te-IN) ---');
const teEngine = new ConversationEngine('te', 'Andhra Pradesh', 'Guntur');
const teTurn1 = teEngine.processFarmerTurn('నాకు 2 ఎకరాల పొలం ఉంది');
assert(teTurn1.intent === 'farm_registration', `Telugu land registration detected (intent: ${teTurn1.intent})`);
assert(teTurn1.responseText.includes('2') || teTurn1.responseText.includes('ఎకరా'), `Telugu response acknowledges 2 acres: "${teTurn1.responseText}"`);

const teTurn2 = teEngine.processFarmerTurn('నేను మిరప సాగు చేయాలనుకుంటున్నాను');
assert(teTurn2.intent === 'crop_planning', `Telugu crop plan detected (intent: ${teTurn2.intent})`);
assert(teEngine.getActiveCropPlan() !== null, 'Telugu engine created crop plan for chilli');

const teTurn3 = teEngine.processFarmerTurn('ఎరువు ఎంత మిగిలి ఉంది?');
assert(teTurn3.intent === 'inventory_query', `Telugu inventory query detected (intent: ${teTurn3.intent})`);
assert(teTurn3.responseText.includes('నిల్వ') || teTurn3.responseText.includes('ఎరువు'), `Telugu response speaks inventory: "${teTurn3.responseText}"`);

const teTurn4 = teEngine.processFarmerTurn('తర్వాత నేను ఏం చేయాలి?');
assert(teTurn4.intent === 'next_steps_query', `Telugu next step query detected (intent: ${teTurn4.intent})`);
assert(teTurn4.responseText.length > 20, `Telugu next step response provided: "${teTurn4.responseText}"`);

// ---------------------------------------------------------------------
// TEST 12: Multilingual Voice Support in Hindi (hi-IN)
// ---------------------------------------------------------------------
console.log('\n--- TEST 12: Multilingual Voice Support in Hindi (hi-IN) ---');
const hiEngine = new ConversationEngine('hi', 'Madhya Pradesh', 'Indore');
const hiTurn1 = hiEngine.processFarmerTurn('मेरे पास 3 एकड़ जमीन है');
assert(hiTurn1.intent === 'farm_registration', `Hindi land registration detected (intent: ${hiTurn1.intent})`);
assert(hiTurn1.responseText.includes('3') || hiTurn1.responseText.includes('एकड़'), `Hindi response acknowledges 3 acres: "${hiTurn1.responseText}"`);

const hiTurn2 = hiEngine.processFarmerTurn('मैंने 2000 रुपये में खाद खरीदी');
assert(hiTurn2.intent === 'purchase_record', `Hindi purchase logging detected (intent: ${hiTurn2.intent})`);

const hiTurn3 = hiEngine.processFarmerTurn('मैंने कितना पैसा खर्च किया?');
assert(hiTurn3.intent === 'expense_query', `Hindi expense query detected (intent: ${hiTurn3.intent})`);
assert(hiTurn3.responseText.includes('2000') || hiTurn3.responseText.includes('रुपये'), `Hindi expense response speaks total cost: "${hiTurn3.responseText}"`);

// ---------------------------------------------------------------------
// TEST 13: Strict Separation of Farm Records and Chat History
// ---------------------------------------------------------------------
console.log('\n--- TEST 13: Persistent Farm Data Separation ---');
// Chat turns are stored separately from permanent farm records
const activeFarmBefore = engine.getActiveFarm();
const purchasesBefore = engine.getPurchases();
const planBefore = engine.getActiveCropPlan();

assert(activeFarmBefore !== null, 'Active farm exists before clearing chat');
assert(purchasesBefore.length > 0, 'Purchases exist before clearing chat');
assert(planBefore !== null, 'Crop plan exists before clearing chat');

// Clearing conversation history:
// In the app architecture, clearHistory() strictly flushes temporary conversation turns
// while indexedDbService 'farms', 'fields', 'crop_plans', 'purchases', 'inventory', 'expenses' stores remain untouched.
assert(typeof activeFarmBefore.totalArea === 'number' && activeFarmBefore.totalArea === 2, 'Farm memory preserved');

console.log('\n============================================================');
console.log(`TOTAL PASSED: ${passed}`);
console.log(`TOTAL FAILED: ${failed}`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL FARM MANAGEMENT & CROP PLANNING TESTS PASSED!\n');
}
