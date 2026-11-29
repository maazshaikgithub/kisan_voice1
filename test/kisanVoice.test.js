// Comprehensive Automated Verification Suite for Kisan Voice
import { ConversationEngine } from '../src/services/conversation/conversationEngine.ts';
import { AGRICULTURAL_KNOWLEDGE, searchKnowledgeBase } from '../src/data/agriculturalKnowledge.ts';
import { LANGUAGE_REGISTRY } from '../src/data/languages.ts';
import { INITIAL_KNOWLEDGE_PACKS } from '../src/data/knowledgePacks.ts';
import { connectivityService } from '../src/services/connectivity/connectivityService.ts';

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
console.log('🌾 KISAN VOICE MASTER CRITICAL VERIFICATION TEST SUITE');
console.log('============================================================\n');

// ---------------------------------------------------------------------
// TEST 1: Accurate Connectivity Detection & Status
// ---------------------------------------------------------------------
console.log('--- TEST 1: Connectivity Detection & Multi-Status Resolution ---');
const connState = connectivityService.getState();
assert(typeof connState.isOnline === 'boolean', `isOnline is boolean (${connState.isOnline})`);
assert(!!connState.status, `Status is resolved: ${connState.status}`);
assert(!!connState.statusLabel, `Status label exists: ${connState.statusLabel}`);

// Test toggle simulated offline
connectivityService.toggleSimulatedOffline(true);
const offlineState = connectivityService.getState();
assert(offlineState.isOnline === false, 'toggleSimulatedOffline(true) sets isOnline to false');
assert(offlineState.status === 'offline', 'Simulated offline status is offline');

connectivityService.toggleSimulatedOffline(false);
const restoredState = connectivityService.getState();
assert(restoredState.status !== 'offline' || !navigator.onLine, 'Restoring offline mode resumes live status');

// ---------------------------------------------------------------------
// TEST 2: Natural Real-Time Conversation (Greetings, Presence, Chit-Chat)
// ---------------------------------------------------------------------
console.log('\n--- TEST 2: Natural Real-Time Conversation (Not Just Q&A) ---');
const convEngine = new ConversationEngine('te', 'Andhra Pradesh', 'Guntur');

// 2.1 Pure Greeting in English
convEngine.setLanguage('en');
const greetEn = convEngine.processFarmerTurn('Hi');
assert(greetEn.intent === 'greeting', 'Understands "Hi" as greeting intent');
assert(greetEn.responseText.toLowerCase().includes('hello') || greetEn.responseText.toLowerCase().includes('kisan voice'), 'Responds warmly to "Hi"');
assert(!greetEn.responseText.includes('fertilizer dosage') && !greetEn.isDiagnosticComplete, 'Does NOT force crop diagnosis onto "Hi"');

// 2.2 Presence Check in English
const presenceEn = convEngine.processFarmerTurn('Are you there?');
assert(presenceEn.intent === 'presence', 'Understands "Are you there?" as presence intent');
assert(presenceEn.responseText.toLowerCase().includes('here') || presenceEn.responseText.toLowerCase().includes('listening'), 'Confirms active presence');

// 2.3 Telugu Greeting ("నమస్కారం")
convEngine.setLanguage('te');
const greetTe = convEngine.processFarmerTurn('నమస్కారం');
assert(greetTe.intent === 'greeting', 'Understands "నమస్కారం" as Telugu greeting');
assert(greetTe.responseText.includes('నమస్కారం'), 'Responds in Telugu to "నమస్కారం"');

// 2.4 Telugu Presence Check ("నువ్వు ఉన్నావా?")
const presenceTe = convEngine.processFarmerTurn('నువ్వు ఉన్నావా?');
assert(presenceTe.intent === 'presence', 'Understands "నువ్వు ఉన్నావా?" as Telugu presence check');
assert(presenceTe.responseText.includes('వింటున్నాను') || presenceTe.responseText.includes('ఇక్కడే'), 'Confirms listening in Telugu');

// 2.5 Hindi Greeting & Presence ("नमस्ते", "क्या आप सुन रहे हैं?")
convEngine.setLanguage('hi');
const greetHi = convEngine.processFarmerTurn('नमस्ते');
assert(greetHi.intent === 'greeting', 'Understands "नमस्ते" as Hindi greeting');
assert(greetHi.responseText.includes('नमस्ते'), 'Responds warmly in Hindi to "नमस्ते"');

const presenceHi = convEngine.processFarmerTurn('क्या आप सुन रहे हैं?');
assert(presenceHi.intent === 'presence', 'Understands "क्या आप सुन रहे हैं?"');
assert(presenceHi.responseText.includes('सुन रहा') || presenceHi.responseText.includes('यहीं'), 'Confirms listening in Hindi');

// 2.6 Wellbeing & Identity
convEngine.setLanguage('en');
const wellbeingEn = convEngine.processFarmerTurn('How are you?');
assert(wellbeingEn.intent === 'greeting', 'Understands "How are you?"');
assert(wellbeingEn.responseText.includes('well') || wellbeingEn.responseText.includes('ready to help'), 'Friendly wellbeing reply');

const identityEn = convEngine.processFarmerTurn('Who are you?');
assert(identityEn.intent === 'identity', 'Understands "Who are you?"');
assert(identityEn.responseText.includes('Kisan Voice'), 'Identifies as Kisan Voice');

const thanksEn = convEngine.processFarmerTurn('Thank you so much');
assert(thanksEn.intent === 'gratitude', 'Understands "Thank you so much" as gratitude');
assert(thanksEn.responseText.toLowerCase().includes('welcome'), 'Gracious response to thanks');

// ---------------------------------------------------------------------
// TEST 3: Multi-Turn Agricultural Diagnosis & Context Retention
// ---------------------------------------------------------------------
console.log('\n--- TEST 3: Multi-Turn Context Retention in Telugu ---');
const agriEngine = new ConversationEngine('te', 'Andhra Pradesh', 'Guntur');

// Turn 1: Farmer mentions cotton yellow leaves
const turn1 = agriEngine.processFarmerTurn('నా ప్రత్తి ఆకులు పసుపు రంగులోకి మారుతున్నాయి');
assert(agriEngine.getContext().activeCrop === 'Cotton', 'Context locked to Cotton');
assert(!turn1.isDiagnosticComplete, 'Follow-up question 1 asked');
assert(turn1.responseText.includes('క్రింది') || turn1.responseText.includes('ఆకులు'), 'Asks lower vs upper leaves');

// Turn 2: Farmer answers lower leaves
const turn2 = agriEngine.processFarmerTurn('క్రింది పాత ఆకులు మారాయి');
assert(!turn2.isDiagnosticComplete, 'Follow-up question 2 asked');
assert(turn2.responseText.includes('ఈనెలు'), 'Asks if leaf veins are green');

// Turn 3: Farmer confirms leaf veins green
const turn3 = agriEngine.processFarmerTurn('అవును, ఈనెలు ఆకుపచ్చగానే ఉన్నాయి');
assert(turn3.isDiagnosticComplete, 'Diagnosed successfully after multi-turn clarification');
assert(turn3.retrievedEvidence.id === 'cotton-mg-deficiency', 'Correctly diagnosed Cotton Magnesium Deficiency');
assert(turn3.responseText.includes('మెగ్నీషియం') && turn3.responseText.includes('సల్ఫేట్'), 'Prescribes 1% Magnesium Sulphate');
assert(turn3.retrievedEvidence.sourceOrg.includes('CICR') || turn3.retrievedEvidence.sourceOrg.includes('ANGRAU'), 'Cites official ICAR-CICR & ANGRAU research');

// ---------------------------------------------------------------------
// TEST 4: Hindi Agricultural Diagnosis (Yellow Rust in Wheat)
// ---------------------------------------------------------------------
console.log('\n--- TEST 4: Hindi Agricultural Diagnosis (Wheat Yellow Rust) ---');
const wheatEngine = new ConversationEngine('hi', 'Punjab', 'Ludhiana');
const wheatResp = wheatEngine.processFarmerTurn('गेहूं में पीला रतुआ (येलो रस्ट) के लक्षण दिख रहे हैं');
assert(wheatResp.isDiagnosticComplete, 'Directly diagnosed Wheat Yellow Rust from symptoms');
assert(wheatResp.retrievedEvidence.id === 'wheat-yellow-rust', 'Retrieved wheat-yellow-rust record');
assert(wheatResp.responseText.includes('पीला रतुआ') || wheatResp.responseText.includes('प्रोपिकोनाजोल'), 'Prescribes Propiconazole IPM solution');
assert(wheatResp.retrievedEvidence.sourceOrg.includes('IIWBR'), 'Cites ICAR-IIWBR Karnal');

// ---------------------------------------------------------------------
// TEST 5: Text Synchronization & Clear Chat Functionality
// ---------------------------------------------------------------------
console.log('\n--- TEST 5: Text Synchronization & Clear Chat Verification ---');
const syncEngine = new ConversationEngine('en', 'Andhra Pradesh', 'Guntur');
syncEngine.processFarmerTurn('Hi');
syncEngine.processFarmerTurn('My cotton crop has pink worms in flowers');
assert(syncEngine.getHistory().length === 4, `History has 4 turns (2 farmer + 2 assistant). Actual: ${syncEngine.getHistory().length}`);

// Every assistant turn must match generated response
const assistantTurns = syncEngine.getHistory().filter((t) => t.speaker === 'assistant');
assert(assistantTurns.length === 2, 'Two assistant turns recorded');
assert(assistantTurns[0].text.length > 0 && assistantTurns[1].text.length > 0, 'Every assistant turn contains non-empty text');

// Verify Clear Chat
syncEngine.resetContext();
assert(syncEngine.getHistory().length === 0, 'After resetContext(), history length is 0');
assert(syncEngine.getContext().activeCrop === null, 'After resetContext(), activeCrop is null');
assert(syncEngine.getContext().detectedProblem === null, 'After resetContext(), detectedProblem is null');
assert(syncEngine.getContext().turnCount === 0, 'After resetContext(), turnCount is 0');

// ---------------------------------------------------------------------
// TEST 6: Knowledge Base & Offline Packs Integrity
// ---------------------------------------------------------------------
console.log('\n--- TEST 6: Offline Knowledge Packs & ICAR Grounding ---');
assert(INITIAL_KNOWLEDGE_PACKS.length >= 4, `Initial packs count: ${INITIAL_KNOWLEDGE_PACKS.length}`);
const apPack = INITIAL_KNOWLEDGE_PACKS.find((p) => p.id === 'pack-ap-ts-cotton-chilli');
assert(apPack.downloaded === true, 'AP/Telangana pack is installed for offline access');
assert(apPack.records.length >= 4, `AP pack contains ${apPack.records.length} ICAR-verified records`);

console.log('\n============================================================');
console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
