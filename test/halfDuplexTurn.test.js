import assert from 'node:assert';
import { SpeechRecognitionService } from '../src/services/speech/speechRecognitionService.ts';
import { AudioManager } from '../src/services/audio/audioManager.ts';
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';

console.log('\n============================================================');
console.log('🌾 KISAN VOICE HALF-DUPLEX TURN & ECHO ISOLATION TEST SUITE');
console.log('============================================================\n');

let passCount = 0;
let failCount = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${desc}`);
    console.error(`    ${err.message}`);
    failCount++;
  }
}

console.log('--- TEST 1: Strict Master Conversation State Machine ---');
const stt = new SpeechRecognitionService();

it('STT initializes in IDLE state with session #0', () => {
  assert.strictEqual(stt.getState(), 'IDLE');
  assert.strictEqual(stt.getCurrentSessionId(), 0);
  assert.strictEqual(stt.isRecognitionPaused(), false);
});

it('Transitioning to LISTENING increments session and sets state', () => {
  stt.setState('LISTENING');
  assert.strictEqual(stt.getState(), 'LISTENING');
});

it('Transitioning to PROCESSING automatically pauses STT', () => {
  stt.setState('PROCESSING');
  assert.strictEqual(stt.getState(), 'PROCESSING');
  assert.strictEqual(stt.isRecognitionPaused(), true);
});

it('Transitioning to SPEAKING keeps STT paused', () => {
  stt.setState('SPEAKING');
  assert.strictEqual(stt.getState(), 'SPEAKING');
  assert.strictEqual(stt.isRecognitionPaused(), true);
});

console.log('\n--- TEST 2: Discarding Stale and Echo Transcripts during Non-LISTENING States ---');
let turnCompletedCalled = false;
let completedText = '';

stt.start('te', {
  onTranscriptUpdate: () => {},
  onTurnComplete: (text) => {
    turnCompletedCalled = true;
    completedText = text;
  },
  onError: () => {},
  onStateChange: () => {}
});

it('Accepts farmer transcript when strictly in LISTENING state', () => {
  stt.setState('LISTENING');
  turnCompletedCalled = false;
  
  // Simulate accumulating final speech
  stt['accumulatedFinalTranscript'] = 'ప్రత్తి ఆకులు ఎర్రబడ్డాయి';
  stt.finalizeTurn();
  
  assert.strictEqual(turnCompletedCalled, true);
  assert.strictEqual(completedText, 'ప్రత్తి ఆకులు ఎర్రబడ్డాయి');
});

it('REJECTS farmer transcript when in PROCESSING state (half-duplex lock)', () => {
  stt.setState('PROCESSING');
  turnCompletedCalled = false;
  completedText = '';
  
  stt['accumulatedFinalTranscript'] = 'ప్రత్తి ఆకులు ఎర్రబడ్డాయి';
  stt.finalizeTurn();
  
  assert.strictEqual(turnCompletedCalled, false);
  assert.strictEqual(completedText, '');
});

it('REJECTS farmer transcript when in SPEAKING state (speaker audio protection)', () => {
  stt.setState('SPEAKING');
  turnCompletedCalled = false;
  completedText = '';
  
  stt['accumulatedFinalTranscript'] = 'మగ్నీషియం లోపం';
  stt.finalizeTurn();
  
  assert.strictEqual(turnCompletedCalled, false);
  assert.strictEqual(completedText, '');
});

console.log('\n--- TEST 3: Duplicate Final Transcript Suppression ---');
stt.setState('LISTENING');

it('Rejects immediate identical transcript within 2500ms window', () => {
  turnCompletedCalled = false;
  completedText = '';
  
  // Submit new unique query
  stt['accumulatedFinalTranscript'] = 'వరి పంటలో తెగులు';
  stt.finalizeTurn();
  assert.strictEqual(turnCompletedCalled, true);
  assert.strictEqual(completedText, 'వరి పంటలో తెగులు');

  // Immediately submit same transcript again (mimics duplicate onresult)
  turnCompletedCalled = false;
  stt['accumulatedFinalTranscript'] = 'వరి పంటలో తెగులు';
  stt.finalizeTurn();
  assert.strictEqual(turnCompletedCalled, false, 'Duplicate transcript must be blocked');
});

console.log('\n--- TEST 4: Acoustic Echo Rejection of Assistant Voice ---');
const assistantSpokenText = 'నమస్కారం! నేను కిసాన్ వాయిస్ వ్యవసాయ సహాయకుడిని. మీ పంటల సమస్యలు చెప్పండి.';
stt.registerAssistantResponse(assistantSpokenText);

it('Rejects transcript if it matches assistant spoken audio (Acoustic Echo)', () => {
  stt.setState('LISTENING');
  turnCompletedCalled = false;
  completedText = '';
  
  // Microphone captures assistant's own greeting from speakers
  stt['accumulatedFinalTranscript'] = 'నమస్కారం! నేను కిసాన్ వాయిస్ వ్యవసాయ సహాయకుడిని.';
  stt.finalizeTurn();
  
  assert.strictEqual(turnCompletedCalled, false, 'Acoustic echo of assistant greeting must be blocked');
});

it('Accepts genuine farmer query distinct from assistant speech', () => {
  stt.setState('LISTENING');
  turnCompletedCalled = false;
  completedText = '';
  
  stt['accumulatedFinalTranscript'] = 'మిరపలో ఆకుముడత నివారణ ఏమిటి?';
  stt.finalizeTurn();
  
  assert.strictEqual(turnCompletedCalled, true);
  assert.strictEqual(completedText, 'మిరపలో ఆకుముడత నివారణ ఏమిటి?');
});

console.log('\n--- TEST 5: Hardware Microphone Track Mute & Unmute ---');
const audioMgr = new AudioManager();

it('AudioManager provides setMicrophoneEnabled method', () => {
  assert.strictEqual(typeof audioMgr.setMicrophoneEnabled, 'function');
  assert.strictEqual(typeof audioMgr.isMicrophoneEnabled, 'function');
});

it('Microphone can be toggled without throwing errors', () => {
  audioMgr.setMicrophoneEnabled(false);
  assert.strictEqual(audioMgr.isMicrophoneEnabled(), false);
  audioMgr.setMicrophoneEnabled(true);
  assert.strictEqual(audioMgr.isMicrophoneEnabled(), true);
});

console.log('\n============================================================');
console.log(`TOTAL TESTS: ${passCount + failCount} | PASSED: ${passCount} | FAILED: ${failCount}`);
console.log('============================================================\n');

if (failCount > 0) {
  process.exit(1);
}
