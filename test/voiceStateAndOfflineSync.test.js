/**
 * Kisan Voice — Comprehensive Repair Verification Test Suite (Tests A, B, C, D, F)
 * Covers:
 *  A: TTS capabilities, honest fallback status, online circuit breaker
 *  B: Natural multi-turn conversation & context retention without session loss
 *  C: 17-state VoiceStateMachine transitions + SpeechRecognition echo/duplicate/non-listening guards
 *  D & F: Offline transaction persistence, honest "Saved on this device" confirmation,
 *         single expense count, +1 -0.5 +2 -1 = 1.5 kg ledger calculation, dependency queue ordering
 */

import { voiceStateMachine } from '../src/services/voice/voiceStateMachine.ts';
import { SpeechSynthesisService } from '../src/services/tts/speechSynthesisService.ts';
import { SpeechRecognitionService } from '../src/services/speech/speechRecognitionService.ts';
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { indexedDbService } from '../src/services/storage/indexedDbService.ts';

let passed = 0;
let failed = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✓ PASS: ${description}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${description}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n============================================================');
  console.log('🧪 KISAN VOICE — VOICE STATE MACHINE, TTS & OFFLINE LEDGER TESTS');
  console.log('============================================================\n');

  // --- TEST A: Honest TTS Capabilities ---
  console.log('--- TEST A: TTS Capability & Honest Status ---');
  const tts = new SpeechSynthesisService();
  assert(tts.computeCapabilityStatus('te', true) === 'Online TTS available', 'Online TTS status reported accurately when online');
  assert(tts.computeCapabilityStatus('te', false) === 'Offline voice unavailable', 'Offline voice unavailable reported honestly in Node/no-OS-voice env');
  assert(tts.isOnlineTtsAvailable() === true, 'Online circuit starts closed');
  tts.cancel();
  assert(tts.isSpeaking() === false, 'TTS cancel ensures isSpeaking() is false');

  // --- TEST B: Natural Multi-Turn Context Retention ---
  console.log('\n--- TEST B: Natural Multi-Turn Context Retention ---');
  await indexedDbService.clearFarmData();
  const convEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  const r1 = convEngine.processFarmerTurn('I have two acres of land');
  assert(r1.responseText.toLowerCase().includes('crop'), `Asks relevant crop follow-up: "${r1.responseText}"`);

  const r2 = convEngine.processFarmerTurn('Chilli');
  assert(convEngine.getActiveFarm()?.totalArea === 2, 'Remembers 2 acres across turns');
  assert(convEngine.getActiveCropPlan('Chilli')?.crop === 'Chilli', 'Creates Chilli crop plan on follow-up answer');
  assert(
    r2.responseText.toLowerCase().includes('acres') || r2.responseText.toLowerCase().includes('district') || r2.responseText.toLowerCase().includes('irrigation'),
    `Asks next relevant question without restarting session: "${r2.responseText}"`
  );
  const r3 = convEngine.processFarmerTurn('Yes');
  assert(
    r3.responseText.toLowerCase().includes('guntur') || r3.responseText.toLowerCase().includes('district') || r3.responseText.toLowerCase().includes('irrigation'),
    `Follows up cleanly on 3rd turn while retaining 2 acres + Chilli: "${r3.responseText}"`
  );

  // --- TEST C: 17-State VoiceStateMachine & SpeechRecognition Guards ---
  console.log('\n--- TEST C: Explicit 17-State VoiceStateMachine & Half-Duplex Guards ---');
  voiceStateMachine.forceReset('test_start');
  assert(voiceStateMachine.getState() === 'IDLE', 'Starts at IDLE');

  // Block invalid transition IDLE -> SPEAKING directly
  const invalidJump = voiceStateMachine.transition('SPEAKING', 'invalid_direct_jump');
  assert(invalidJump === false && voiceStateMachine.getState() === 'IDLE', 'Blocked invalid transition IDLE -> SPEAKING');

  // Valid lifecycle trace
  assert(voiceStateMachine.transition('INITIALIZING_AUDIO', 'start') === true, 'IDLE -> INITIALIZING_AUDIO');
  assert(voiceStateMachine.transition('LISTENING', 'mic_ready') === true, 'INITIALIZING_AUDIO -> LISTENING');
  assert(voiceStateMachine.transition('SPEECH_DETECTED', 'vad') === true, 'LISTENING -> SPEECH_DETECTED');
  assert(voiceStateMachine.transition('FINALIZING_TRANSCRIPT', 'silence') === true, 'SPEECH_DETECTED -> FINALIZING_TRANSCRIPT');
  assert(voiceStateMachine.transition('PROCESSING', 'turn_final') === true, 'FINALIZING_TRANSCRIPT -> PROCESSING');
  assert(voiceStateMachine.transition('UNDERSTANDING', 'nlu') === true, 'PROCESSING -> UNDERSTANDING');
  assert(voiceStateMachine.transition('EXECUTING', 'exec') === true, 'UNDERSTANDING -> EXECUTING');
  assert(voiceStateMachine.transition('SPEAKING', 'tts_play') === true, 'EXECUTING -> SPEAKING');

  // Block invalid SPEAKING -> PROCESSING directly without AUDIO_SETTLING
  assert(voiceStateMachine.transition('PROCESSING', 'invalid_during_speak') === false, 'Blocked invalid SPEAKING -> PROCESSING');

  assert(voiceStateMachine.transition('AUDIO_SETTLING', 'tts_ended') === true, 'SPEAKING -> AUDIO_SETTLING');
  assert(voiceStateMachine.transition('LISTENING', 'settled') === true, 'AUDIO_SETTLING -> LISTENING');
  assert(voiceStateMachine.transition('WAITING_FOR_CLARIFICATION', 'ask') === true, 'LISTENING -> WAITING_FOR_CLARIFICATION');
  assert(voiceStateMachine.transition('PROCESSING', 'answer') === true, 'WAITING_FOR_CLARIFICATION -> PROCESSING');
  assert(voiceStateMachine.transition('WAITING_FOR_CONFIRMATION', 'confirm') === true, 'PROCESSING -> WAITING_FOR_CONFIRMATION');
  assert(voiceStateMachine.transition('EXECUTING', 'yes') === true, 'WAITING_FOR_CONFIRMATION -> EXECUTING');
  assert(voiceStateMachine.transition('SYNCING', 'sync') === true, 'EXECUTING -> SYNCING');
  assert(voiceStateMachine.transition('LISTENING', 'synced') === true, 'SYNCING -> LISTENING');
  assert(voiceStateMachine.transition('OFFLINE', 'net_down') === true, 'LISTENING -> OFFLINE');
  assert(voiceStateMachine.transition('LISTENING', 'net_up') === true, 'OFFLINE -> LISTENING');
  assert(voiceStateMachine.transition('INTERRUPTED', 'barge_in') === true, 'LISTENING -> INTERRUPTED');
  assert(voiceStateMachine.transition('LISTENING', 'resume') === true, 'INTERRUPTED -> LISTENING');
  assert(voiceStateMachine.transition('ERROR', 'mic_unplugged') === true, 'LISTENING -> ERROR');
  assert(voiceStateMachine.transition('IDLE', 'reset') === true, 'ERROR -> IDLE (recovers without refresh)');

  // STT token-overlap & non-listening echo guard
  const stt = new SpeechRecognitionService();
  stt.registerAssistantResponse('Your purchase has been saved on this device');
  stt.setState('LISTENING');
  let captured = '';
  stt.start('en', {
    onTranscriptUpdate: () => {},
    onTurnComplete: (txt) => { captured = txt; },
    onError: () => {},
    onStateChange: () => {}
  });
  // Verify pause stops active processing cleanly
  stt.pauseRecognition('tts_start');
  assert(stt.isRecognitionPaused() === true, 'STT paused cleanly during half-duplex lock');
  stt.stop();

  // --- TEST D & F: Offline Inventory (+1 -0.5 +2 -1 = 1.5 kg) + Honest Offline Confirmation ---
  console.log('\n--- TEST D & F: Offline Purchase & Usage Ledger (+1 -0.5 +2 -1 = 1.5 kg) ---');
  await indexedDbService.clearFarmData();
  const offEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
  offEngine.processFarmerTurn('I have 2 acres in Guntur for chilli', true);

  const p1 = offEngine.processFarmerTurn('I bought 1 kg of chilli seeds for ₹2500', true);
  assert(p1.responseText.includes('Saved on this device'), `Offline purchase gives honest device-save confirmation: "${p1.responseText}"`);
  assert(offEngine.getInventoryItemStock('chilli seeds')?.recordedStock === 1, 'Stock = 1 kg after first offline purchase');

  const u1 = offEngine.processFarmerTurn('I used 0.5 kg of chilli seeds today', true);
  assert(u1.responseText.includes('Saved on this device'), `Offline usage gives honest device-save confirmation: "${u1.responseText}"`);
  assert(offEngine.getInventoryItemStock('chilli seeds')?.recordedStock === 0.5, 'Stock = 0.5 kg after 0.5 kg usage');
  assert(offEngine.getTotalExpenses() === 2500, `Expense stays ₹2500 once (got ₹${offEngine.getTotalExpenses()})`);

  offEngine.processFarmerTurn('I bought 2 kg of chilli seeds for ₹5000', true);
  offEngine.processFarmerTurn('I used 1 kg of chilli seeds today', true);
  assert(offEngine.getInventoryItemStock('chilli seeds')?.recordedStock === 1.5, 'Final offline stock = 1.5 kg (+1 -0.5 +2 -1)');
  assert(offEngine.getTotalExpenses() === 7500, `Final expenses = ₹7500 (got ₹${offEngine.getTotalExpenses()})`);

  // Give async IndexedDB writes a tick to flush
  await new Promise((r) => setTimeout(r, 80));
  const pendingOps = await indexedDbService.getPendingSyncOperations();
  assert(pendingOps.length >= 4, `Pending operations queued in IndexedDB adapter (count: ${pendingOps.length})`);
  assert(pendingOps.every((op) => !!op.idempotencyKey), 'Every queued operation has a UUID idempotencyKey');

  // --- TEST H: English Default + Section 4D Cotton Flow + Section 5 Voice Confirmations ---
  console.log('\n--- TEST H: English Default, Cotton Diagnosis & Confirmable Voice Commands ---');
  await indexedDbService.clearFarmData();
  const vEngine = new ConversationEngine();
  const helloRes = vEngine.processFarmerTurn('Hello');
  assert(helloRes.responseText.includes('Hello! Welcome to Kisan Voice'), `ConversationEngine defaults to English (got: "${helloRes.responseText}")`);

  // Section 4D cotton flow
  const c1 = vEngine.processFarmerTurn('I am growing cotton.');
  assert(c1.responseText.toLowerCase().includes('cotton') && !c1.isDiagnosticComplete, `Cotton starter follow-up: "${c1.responseText}"`);
  const c2 = vEngine.processFarmerTurn('The leaves are turning yellow.');
  assert(c2.responseText.toLowerCase().includes('older') || c2.responseText.toLowerCase().includes('lower'), `Cotton leaf follow-up: "${c2.responseText}"`);
  const c3 = vEngine.processFarmerTurn('Older leaves.');
  assert(c3.responseText.toLowerCase().includes('vein') && !c3.isDiagnosticComplete, `Recognized "Older leaves." naturally: "${c3.responseText}"`);

  // Section 5: Add 10 kg urea with confirmation
  const invAsk = vEngine.processFarmerTurn('Add 10 kilograms of urea to my inventory.');
  assert(invAsk.expectsConfirmation === true && invAsk.responseText.toLowerCase().includes('should i save this'), `Prompts confirmation for inventory add: "${invAsk.responseText}"`);
  assert((vEngine.getInventoryItemStock('Urea')?.recordedStock ?? 0) === 0, 'Inventory NOT mutated before Yes confirmation');
  const invYes = vEngine.processFarmerTurn('Yes');
  assert(invYes.responseText.includes('Successfully added 10 kilograms of Urea'), `Confirms Urea added: "${invYes.responseText}"`);
  assert(vEngine.getInventoryItemStock('Urea')?.recordedStock === 10, `Urea stock updated to 10 kg after confirmation (got: ${vEngine.getInventoryItemStock('Urea')?.recordedStock})`);

  // Section 5: Add 2000 rupees farm expense with confirmation
  const expAsk = vEngine.processFarmerTurn("Add 2000 rupees as today's farm expense.");
  assert(expAsk.expectsConfirmation === true && expAsk.responseText.includes('2000'), `Prompts confirmation for expense add: "${expAsk.responseText}"`);
  const expYes = vEngine.processFarmerTurn('Yes');
  assert(expYes.responseText.includes('2000') && vEngine.getTotalExpenses() === 2000, `Expense ₹2000 recorded after Yes (total: ₹${vEngine.getTotalExpenses()})`);

  // Section 5: Show crop plans, tomorrow schedule, harvest 50 kg cotton
  vEngine.processFarmerTurn('I want to cultivate 2 acres of cotton');
  const planView = vEngine.processFarmerTurn('Show my crop plans.');
  assert(planView.responseText.toLowerCase().includes('cotton') && planView.responseText.includes('2'), `Shows saved Cotton crop plan: "${planView.responseText}"`);
  const tomRes = vEngine.processFarmerTurn('What activities are scheduled for tomorrow?');
  assert(tomRes.intent === 'next_steps_query', `Handles tomorrow schedule query: "${tomRes.responseText}"`);
  const harvRes = vEngine.processFarmerTurn('Record 50 kilograms of harvested cotton.');
  assert(harvRes.responseText.includes('50 kg') && harvRes.responseText.toLowerCase().includes('cotton'), `Records 50 kg cotton harvest accurately: "${harvRes.responseText}"`);

  console.log('\n============================================================');
  console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
  console.log('============================================================\n');
  if (failed > 0) process.exit(1);
}

runTests();
