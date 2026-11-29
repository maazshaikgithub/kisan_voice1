/**
 * Regression Test Suite: Crop Recommendation, Stale Crop Guard & Offline/Online Parity
 * Covers:
 *  - "I have 5 acres of land. Which kind of crop can I plant?" (online & offline)
 *  - Ensuring no false inventory addition or false Chilli/Mirchi default
 *  - Ensuring no false pest/disease diagnosis from searchKnowledgeBase
 *  - Follow-up crop selection ("Cotton" / "Mirchi") generating a 5-acre crop plan
 */

import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { searchKnowledgeBase } from '../src/data/agriculturalKnowledge.ts';
import { indexedDbService } from '../src/services/storage/indexedDbService.ts';

let passed = 0;
let failed = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  PASS: ${description}`);
    passed++;
  } else {
    console.error(`  FAIL: ${description}`);
    failed++;
  }
}

async function runTests() {
  // 1. Both online and offline crop recommendation without mutating inventory
  for (const isOffline of [false, true]) {
    await indexedDbService.clearFarmData();
    const engine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
    const res = await engine.processFarmerTurnAsync(
      'I have 5 acres of land. Which kind of crop can I plant?',
      isOffline
    );

    assert(
      !res.responseText.toLowerCase().includes('inventory'),
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Does not falsely add to inventory: "${res.responseText}"`
    );
    assert(
      engine.getInventory().length === 0,
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Inventory remains empty`
    );
    assert(
      res.intent === 'general_advice' && !res.retrievedEvidence,
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Returns general_advice without false disease evidence`
    );
    assert(
      res.responseText.includes('5') && res.responseText.includes('Guntur'),
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Mentions 5 acres and district Guntur`
    );

    const followUp = await engine.processFarmerTurnAsync('Cotton', isOffline);
    assert(
      followUp.intent === 'crop_planning' && engine.getActiveCropPlan()?.crop === 'Cotton',
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Follow-up "Cotton" creates Cotton crop plan`
    );
    assert(
      engine.getActiveCropPlan()?.area === 5,
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Crop plan preserves 5 acres`
    );
    assert(
      engine.getInventory().length === 0,
      `[${isOffline ? 'OFFLINE' : 'ONLINE'}] Inventory still untouched after crop plan creation`
    );
  }

  // 2. Stale activeCrop ('Chilli') must not leak into new farm registration or knowledge base
  await indexedDbService.clearFarmData();
  const staleEngine = new ConversationEngine('en', 'Telangana', 'Warangal');
  staleEngine.processFarmerTurn('I am growing chilli');
  const regRes = staleEngine.processFarmerTurn('I have 5 acres of land');
  assert(
    !regRes.responseText.toLowerCase().includes('chilli') && !regRes.responseText.toLowerCase().includes('mirchi'),
    `Stale Chilli context does not leak into "I have 5 acres of land": "${regRes.responseText}"`
  );

  // 3. searchKnowledgeBase must not match crop-recommendation queries even with activeCrop set
  const kbMatches = searchKnowledgeBase('I have 5 acres of land. Which kind of crop can I plant?', 'en', {
    crop: 'Chilli',
    state: 'Andhra Pradesh'
  });
  assert(kbMatches.length === 0, `searchKnowledgeBase returns 0 false disease matches (got ${kbMatches.length})`);

  console.log(`\nTOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  if (failed > 0) process.exit(1);
}

runTests();
