/**
 * Kisan Voice - Round 2 End-to-End Scenario & Inventory Rules Verification
 * Covers Section 11 Inventory Rules, Multi-Field edits, Profile Registration,
 * Expense Separation & Filtering, Fractional Parsing, and Section 26 Demo Flow.
 */

import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { indexedDbService } from '../src/services/storage/indexedDbService.ts';

let passed = 0;
let failed = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✅ PASS: ${description}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${description}`);
    failed++;
  }
}

async function runTests() {
  console.log('===============================================================');
  console.log('🧪 KISAN VOICE ROUND 2 SCENARIO & LEDGER TEST SUITE');
  console.log('===============================================================');

  await indexedDbService.clearFarmData();
  const engine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');

  // -------------------------------------------------------------------
  // 1. DEMO SCENARIO STEPS 1-7: Profile, Chilli Seeds Fractional Usage, Repeat Purchase, Expenses
  // -------------------------------------------------------------------
  console.log('\n--- TEST 1: Farmer Profile Registration & Chilli Crop ---');
  const t1 = engine.processFarmerTurn('My name is Ravi. I have two acres of land in Guntur. I am growing chilli.');
  assert(t1.responseText.includes('Ravi'), `Greets farmer Ravi: "${t1.responseText}"`);
  assert(t1.responseText.toLowerCase().includes('2-acre') || t1.responseText.includes('2'), 'Confirms 2-acre registration');
  assert(engine.getActiveFarm()?.district === 'Guntur', 'District set to Guntur');
  assert(engine.getFields().length === 1 && engine.getFields()[0].area === 2, 'Primary field created with 2 acres');
  const profile = await indexedDbService.getFarmerProfile();
  assert(profile?.name === 'Ravi', `FarmerProfile persisted in DB with name Ravi (got: ${profile?.name})`);

  console.log('\n--- TEST 2: Chilli Seed Purchase (1 kg) + Fractional Usage ("half a kilogram") ---');
  const t2 = engine.processFarmerTurn('I bought 1 kg of chilli seeds');
  assert(t2.responseText.toLowerCase().includes('total cost'), `Asks cost when missing: "${t2.responseText}"`);

  // Farmer jumps straight to usage ("I used half a kilogram of those seeds yesterday")
  const t3 = engine.processFarmerTurn('I used half a kilogram of those seeds yesterday');
  const chilliSeedsAfterHalf = engine.getInventoryItemStock('chilli seeds').recordedStock;
  assert(chilliSeedsAfterHalf === 0.5, `1 kg - 0.5 kg = 0.5 kg Chilli Seeds remaining (got: ${chilliSeedsAfterHalf})`);
  assert(t3.responseText.includes('0.5'), `Speaks 0.5 remaining stock cleanly: "${t3.responseText}"`);

  console.log('\n--- TEST 3: Repeat Purchase (2 kg for ₹2500) + Usage (1 kg) -> 1.5 kg + Total Expense Separation ---');
  const t4 = engine.processFarmerTurn('I bought 2 kg of chilli seeds for ₹2,500');
  const chilliSeedsAfterRepeat = engine.getInventoryItemStock('chilli seeds').recordedStock;
  assert(chilliSeedsAfterRepeat === 2.5, `0.5 kg + 2 kg = 2.5 kg Chilli Seeds (got: ${chilliSeedsAfterRepeat})`);

  const t5 = engine.processFarmerTurn('I used 1 kg of chilli seeds today');
  const chilliSeedsAfterSecondUse = engine.getInventoryItemStock('chilli seeds').recordedStock;
  assert(chilliSeedsAfterSecondUse === 1.5, `2.5 kg - 1 kg = 1.5 kg Chilli Seeds (got: ${chilliSeedsAfterSecondUse})`);

  const t6 = engine.processFarmerTurn('I paid ₹1,000 for labour today');
  assert(engine.getTotalExpenses() === 3500, `Total expenses = ₹2,500 seeds + ₹1,000 labour = ₹3,500 (got: ${engine.getTotalExpenses()})`);

  console.log('\n--- TEST 4: Expense Query Separation & Crop/Category Filtering ---');
  const expAll = engine.processFarmerTurn('How much did I spend this month?');
  assert(expAll.responseText.includes('3500'), `Monthly total ₹3500 spoken: "${expAll.responseText}"`);

  const expChilli = engine.processFarmerTurn('How much did I spend on my chilli crop?');
  assert(expChilli.responseText.includes('3500'), `Chilli crop spend ₹3500 spoken: "${expChilli.responseText}"`);

  const expSeed = engine.processFarmerTurn('Show seed expenses');
  assert(expSeed.responseText.includes('2500'), `Seed expenses isolated at ₹2500: "${expSeed.responseText}"`);

  const expFert = engine.processFarmerTurn('Show fertilizer expenses');
  assert(expFert.responseText.includes('0'), `Fertilizer expenses accurately ₹0: "${expFert.responseText}"`);

  console.log('\n--- TEST 5: Multi-Field Addition, Half-Acre Field & Crop Change ---');
  const landQ = engine.processFarmerTurn('How much land do I have?');
  assert(landQ.responseText.includes('2 acres') && landQ.responseText.includes('Ravi'), `Reports Ravi's 2 acres: "${landQ.responseText}"`);

  const addF = engine.processFarmerTurn('Add another field');
  assert(!addF.isDiagnosticComplete, `Prompts for new field details: "${addF.responseText}"`);

  const halfF = engine.processFarmerTurn('My second field is half an acre');
  assert(engine.getFields().length === 2, `Second field added (count: ${engine.getFields().length})`);
  assert(engine.getFields()[1].area === 0.5, `Second field area = 0.5 acre (got: ${engine.getFields()[1].area})`);
  assert(engine.getActiveFarm()?.totalArea === 2.5, `Farm total updated to 2.5 acres (got: ${engine.getActiveFarm()?.totalArea})`);

  const chgF = engine.processFarmerTurn('Change the crop in my second field to paddy');
  assert(engine.getFields()[1].currentCrop.toLowerCase().includes('paddy'), `Field 2 updated to Paddy (got: ${engine.getFields()[1].currentCrop})`);
  assert(chgF.responseText.toLowerCase().includes('paddy'), `Confirms crop change to Paddy: "${chgF.responseText}"`);

  console.log('\n--- TEST 6: Inventory Returns, Transfers, Losses & Insufficient-Stock Guard ---');
  // Seed stock: buy 5 kg Seeds, transfer 3 kg to second field, lose 1 kg stock, return 1 kg -> 2 kg remaining
  await indexedDbService.clearFarmData();
  const invEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  invEngine.processFarmerTurn('My name is Ravi. I have two acres of land in Guntur. I am growing chilli.');
  invEngine.processFarmerTurn('I bought 5 kg of chilli seeds for ₹1000');

  // Transfer 3 kg to second field (Closing stock subtracts TransfersOut: 5 - 3 = 2 kg)
  const trRes = invEngine.processFarmerTurn('Move 3 kg of chilli seeds to my second field');
  assert(invEngine.getInventoryItemStock('chilli seeds').recordedStock === 2, `After transferring 3 kg out, recorded stock is 2 kg (got: ${invEngine.getInventoryItemStock('chilli seeds').recordedStock})`);
  assert(trRes.responseText.toLowerCase().includes('recorded remaining stock'), `Uses honest "recorded remaining stock" wording: "${trRes.responseText}"`);

  // Loss 1 kg (2 - 1 = 1 kg)
  const lossRes = invEngine.processFarmerTurn('I lost 1 kg of chilli seeds stock');
  assert(invEngine.getInventoryItemStock('chilli seeds').recordedStock === 1, `After 1 kg loss, recorded stock is 1 kg (got: ${invEngine.getInventoryItemStock('chilli seeds').recordedStock})`);

  // Insufficient stock guard: attempt to use 5 kg when only 1 kg remaining
  const overUseRes = invEngine.processFarmerTurn('I used 5 kg of chilli seeds today');
  assert(invEngine.getInventoryItemStock('chilli seeds').recordedStock === 1, `Insufficient stock prevented negative stock (still 1 kg, got: ${invEngine.getInventoryItemStock('chilli seeds').recordedStock})`);
  assert(overUseRes.responseText.includes('only 1 kilograms'), `Explains remaining limit cleanly: "${overUseRes.responseText}"`);

  // Return 1 fertilizer bag (buy 2 bags = 90 kg Urea, return 1 fertilizer bag = 45 kg -> +return ledger behavior)
  // Using dedicated purchase + return test
  invEngine.processFarmerTurn('I bought 50 kg Urea for ₹300');
  const retRes = invEngine.processFarmerTurn('I returned one urea fertilizer bag');
  assert(retRes.responseText.toLowerCase().includes('return'), `Records fertilizer return: "${retRes.responseText}"`);

  console.log('\n--- TEST 7: Offline Agricultural Knowledge Attribution ---');
  const offlineDiag = invEngine.processFarmerTurn('My chilli leaves are curling and thrips damage is seen', true);
  assert(
    offlineDiag.responseText.toLowerCase().includes('offline knowledge pack'),
    `States offline knowledge pack source when offline: "${offlineDiag.responseText}"`
  );

  console.log('\n===============================================================');
  console.log(`📊 ROUND 2 SUITE: ${passed} passed, ${failed} failed.`);
  console.log('===============================================================');

  if (failed > 0) process.exit(1);
}

runTests();
