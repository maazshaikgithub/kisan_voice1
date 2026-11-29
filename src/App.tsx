import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Database,
  Sparkles,
  PhoneCall,
  ChevronRight,
  HelpCircle,
  MessageSquare,
  Tractor
} from 'lucide-react';
import { Analytics } from '@vercel/analytics/react';
import {
  AgriculturalRecord,
  AudioState,
  ConnectivityState,
  ConversationTurn,
  FarmSummary,
  KnowledgePack,
  LanguageCode,
  SyncStateSummary
} from './types';
import { Header } from './components/Header';
import { LiveConversation } from './components/LiveConversation';
import { EvidenceModal } from './components/EvidenceModal';
import { KnowledgePackManager } from './components/KnowledgePackManager';
import { StateDistrictSelector } from './components/StateDistrictSelector';
import { LanguageModal } from './components/LanguageModal';
import { SettingsModal } from './components/SettingsModal';
import { WeatherAdvisoryCard } from './components/WeatherAdvisoryCard';
import { FarmDashboardModal } from './components/FarmDashboardModal';
import { VoiceConversationManager } from './services/voice/voiceConversationManager';
import { ConversationEngine } from './services/conversation/conversationEngine';
import { connectivityService } from './services/connectivity/connectivityService';
import { indexedDbService } from './services/storage/indexedDbService';
import { offlineDatabase } from './services/storage/offlineDatabase';
import { syncManager } from './services/sync/syncManager';
import { getLanguageInfo } from './data/languages';

const LANGUAGE_STORAGE_KEY = 'kisan_voice_language';
const VALID_LANGUAGE_CODES: LanguageCode[] = ['en', 'te', 'hi', 'ta', 'kn', 'mr', 'bn', 'gu', 'pa', 'or'];

function loadSavedLanguage(): LanguageCode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
      if (saved && VALID_LANGUAGE_CODES.includes(saved)) {
        return saved;
      }
    }
  } catch {}
  return 'en';
}

export const App: React.FC = () => {
  const initialLang = loadSavedLanguage();
  const [activeScreen, setActiveScreen] = useState<'home' | 'conversation'>('home');
  const [currentLanguage, setCurrentLanguage] = useState<LanguageCode>(initialLang);
  const [selectedState, setSelectedState] = useState<string>('Andhra Pradesh');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Guntur');

  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isPacksModalOpen, setIsPacksModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isFarmDashboardOpen, setIsFarmDashboardOpen] = useState(false);
  const [evidenceRecord, setEvidenceRecord] = useState<AgriculturalRecord | null>(null);

  const [connectivity, setConnectivity] = useState<ConnectivityState>(connectivityService.getState());
  const [syncState, setSyncState] = useState<SyncStateSummary>({
    globalStatus: 'online',
    pendingCount: 0,
    failedCount: 0,
    conflictCount: 0,
    lastSyncTimestamp: null,
    isSyncing: false,
    lastError: null
  });
  const [farmSummary, setFarmSummary] = useState<FarmSummary | null>(null);

  const [audioState, setAudioState] = useState<AudioState>({
    masterState: 'IDLE',
    isListening: false,
    isSpeaking: false,
    isProcessing: false,
    isMuted: false,
    speechDetected: false,
    stateLabel: 'idle',
    errorMessage: null,
    audioLevel: 0,
    voiceInputAvailable: true,
    voiceOutputAvailable: true
  });

  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [liveFinalText, setLiveFinalText] = useState<string>('');
  const [downloadedPacks, setDownloadedPacks] = useState<KnowledgePack[]>([]);

  const conversationEngineRef = useRef<ConversationEngine>(
    new ConversationEngine(initialLang, 'Andhra Pradesh', 'Guntur')
  );
  const voiceManagerRef = useRef<VoiceConversationManager | null>(null);

  const processTurnRef = useRef<(text: string) => Promise<void>>(async () => {});

  processTurnRef.current = async (farmerText: string) => {
    const vm = voiceManagerRef.current;
    if (!vm) return;

    vm.transitionState('EXECUTING', 'executing_farm_and_ai_turn');
    const isOfflineMode = !connectivityService.getState().isOnline;
    const response = await conversationEngineRef.current.processFarmerTurnAsync(
      farmerText,
      isOfflineMode
    );

    const history = conversationEngineRef.current.getHistory();
    setTurns(history);

    if (response.retrievedEvidence) {
      setEvidenceRecord(response.retrievedEvidence);
    }

    // Refresh real dashboard side-panel immediately
    indexedDbService.getFarmSummary().then(setFarmSummary).catch(() => {});

    const nextListening = response.expectsConfirmation
      ? 'WAITING_FOR_CONFIRMATION'
      : response.expectsClarification
      ? 'WAITING_FOR_CLARIFICATION'
      : 'LISTENING';

    vm.speakResponse(response.responseText, nextListening);
  };

  useEffect(() => {
    voiceManagerRef.current = new VoiceConversationManager(
      {
        onAudioStateChange: (state) => setAudioState(state),
        onTranscriptUpdate: (interim, finalSoFar) => {
          setLiveInterimText(interim);
          setLiveFinalText(finalSoFar);
        },
        onTurnFinalized: async (text) => {
          await processTurnRef.current(text);
        }
      },
      initialLang
    );

    const unsubConn = connectivityService.subscribe((state) => {
      setConnectivity(state);
      voiceManagerRef.current?.updateCapabilitiesStatus();
    });

    const unsubSync = syncManager.subscribe((s) => setSyncState(s));
    const unsubDb = indexedDbService.subscribe(() => {
      indexedDbService.getFarmSummary().then(setFarmSummary).catch(() => {});
    });

    offlineDatabase.settings
      .get('preferredLanguage')
      .then((entry: { key: string; value?: LanguageCode } | undefined) => {
        if (entry?.value && VALID_LANGUAGE_CODES.includes(entry.value) && entry.value !== initialLang) {
          setCurrentLanguage(entry.value);
          conversationEngineRef.current.setLanguage(entry.value);
          voiceManagerRef.current?.setLanguage(entry.value);
        }
      })
      .catch(() => {});

    indexedDbService.getDownloadedPacks().then(setDownloadedPacks);
    indexedDbService.getFarmSummary().then(setFarmSummary);
    indexedDbService.getRecentTurns().then((savedTurns) => {
      if (savedTurns && savedTurns.length > 0) {
        const sorted = [...savedTurns].sort((a, b) => a.timestamp - b.timestamp);
        sorted.forEach((t) => conversationEngineRef.current.addTurn(t));
        setTurns(sorted);
      }
    });

    return () => {
      unsubConn();
      unsubSync();
      unsubDb();
      voiceManagerRef.current?.destroy();
    };
  }, []);

  const handleSelectLanguage = (code: LanguageCode) => {
    setCurrentLanguage(code);
    conversationEngineRef.current.setLanguage(code);
    voiceManagerRef.current?.setLanguage(code);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      }
    } catch {}
    offlineDatabase.settings.put({ key: 'preferredLanguage', value: code }).catch(() => {});
  };

  const handleSelectLocation = (stateName: string, districtName: string) => {
    setSelectedState(stateName);
    setSelectedDistrict(districtName);
    conversationEngineRef.current.setLocation(stateName, districtName);
  };

  const handleStartConversation = async () => {
    const vm = voiceManagerRef.current;
    if (!vm) return;

    // Unlock audio synchronously within the user tap before async mic permission prompts
    void vm.speechSynthesis.unlockAudio();
    setActiveScreen('conversation');
    await vm.startSession(currentLanguage);

    if (conversationEngineRef.current.getHistory().length === 0) {
      let greeting = '';
      if (currentLanguage === 'te') {
        greeting = 'నమస్కారం! కిసాన్ వాయిస్‌కు స్వాగతం. ఈరోజు మీ వ్యవసాయ పనులు ఎలా సాగుతున్నాయి?';
      } else if (currentLanguage === 'hi') {
        greeting = 'नमस्ते! किसान वॉइस में आपका स्वागत है। आज आपकी खेती कैसी चल रही है?';
      } else {
        greeting = 'Hello! Welcome to Kisan Voice. How is your farming going today?';
      }

      const greetingTurn: ConversationTurn = {
        id: 'turn-assistant-' + Date.now(),
        speaker: 'assistant',
        text: greeting,
        language: currentLanguage,
        timestamp: Date.now()
      };

      conversationEngineRef.current.addTurn(greetingTurn);
      setTurns(conversationEngineRef.current.getHistory());
      indexedDbService.saveTurn(greetingTurn);
      vm.speakResponse(greeting, 'LISTENING');
    }
  };

  const handleClearChat = async () => {
    voiceManagerRef.current?.speechSynthesis.cancel();
    conversationEngineRef.current.resetContext();
    await indexedDbService.clearHistory();
    setTurns([]);
    setLiveInterimText('');
    setLiveFinalText('');
    setEvidenceRecord(null);
    if (voiceManagerRef.current?.isActive()) {
      voiceManagerRef.current.transitionState('LISTENING', 'clear_chat');
    }
  };

  const handleEndConversation = () => {
    voiceManagerRef.current?.endSession();
    setLiveInterimText('');
    setLiveFinalText('');
    setActiveScreen('home');
  };

  const langInfo = getLanguageInfo(currentLanguage);

  return (
    <div className="min-h-screen bg-[#f7faf5] text-[#0d2818] flex flex-col font-sans selection:bg-emerald-200">
      <Header
        connectivity={connectivity}
        syncState={syncState}
        currentLanguage={currentLanguage}
        selectedState={selectedState}
        selectedDistrict={selectedDistrict}
        onOpenLanguageModal={() => setIsLanguageModalOpen(true)}
        onOpenLocationModal={() => setIsLocationModalOpen(true)}
        onOpenPacksModal={() => setIsPacksModalOpen(true)}
        onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
        onOpenFarmDashboardModal={() => setIsFarmDashboardOpen(true)}
        onToggleSimulatedOffline={() => connectivityService.toggleSimulatedOffline()}
        onTriggerSync={() => syncManager.syncNow(true)}
      />

      {activeScreen === 'home' && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-3.5 sm:p-6 space-y-5">
          {/* Hero Voicebot Card */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-950 text-white p-5 sm:p-8 shadow-xl shadow-emerald-950/20">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-3 max-w-xl">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700/60 border border-emerald-500/30 text-emerald-200 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{connectivity.statusLabel} • {syncState.globalStatus.replace(/_/g, ' ')}</span>
                </div>

                <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight font-serif leading-tight">
                  {currentLanguage === 'te'
                    ? 'మీ పొలం. మీ గొంతు. మీ వ్యవసాయ భాగస్వామి.'
                    : currentLanguage === 'hi'
                    ? 'आपकी खेती. आपकी आवाज. आपका कृषि साथी।'
                    : 'Your Farm. Your Voice. Your Intelligent Farming Partner.'}
                </h2>

                <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
                  {currentLanguage === 'te'
                    ? 'ఇంటర్నెట్ ఉన్నా లేకపోయినా మీ పొలం వివరాలు, సాగు ప్రణాళిక, ఎరువుల ఖర్చులు, నిల్వలు మరియు అమ్మకాలను సహజంగా మాట్లాడి నమోదు చేయండి.'
                    : currentLanguage === 'hi'
                    ? 'इंटरनेट हो या न हो, अपनी जमीन, फसल योजना, खाद-बीज खर्च, स्टॉक और बिक्री की बात करें। सभी रिकॉर्ड डिवाइस में सुरक्षित रहते हैं।'
                    : 'Speak naturally about your land, crop plans, purchases, fertilizer usage, harvest, sales, and crop problems. Offline-first IndexedDB storage with automatic synchronization.'}
                </p>
              </div>

              <div className="shrink-0 flex flex-col items-center">
                <button
                  onClick={handleStartConversation}
                  className="group relative flex items-center justify-center h-24 w-24 sm:h-32 sm:w-32 rounded-full bg-gradient-to-tr from-amber-400 via-amber-300 to-yellow-200 text-emerald-950 font-black shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200"
                >
                  <span className="absolute inset-0 rounded-full bg-amber-400/40 animate-ping group-hover:opacity-75" />
                  <div className="relative flex flex-col items-center justify-center text-center p-2">
                    <Mic className="w-8 h-8 sm:w-9 sm:h-9 text-emerald-900 mb-0.5" />
                    <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-emerald-950 leading-tight">
                      {currentLanguage === 'te' ? 'మాట్లాడండి' : currentLanguage === 'hi' ? 'बात करें' : 'Start Voice'}
                    </span>
                  </div>
                </button>
                <span className="text-[10px] sm:text-[11px] text-emerald-200/80 font-medium mt-2 text-center">
                  Tap to allow microphone access • Text fallback always ready
                </span>
              </div>
            </div>
          </div>

          {turns.length > 0 && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-emerald-200 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800 shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-emerald-950 truncate">
                    Active Session: {turns.length} message(s)
                  </h4>
                  <p className="text-[11px] text-stone-500 truncate">
                    Last: "{turns[turns.length - 1].text.slice(0, 50)}..."
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleClearChat}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-600 hover:text-red-600 text-xs font-semibold"
                >
                  Clear
                </button>
                <button
                  onClick={handleStartConversation}
                  className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold"
                >
                  Resume
                </button>
              </div>
            </div>
          )}

          {/* Secondary Farm Ledger Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-teal-500/10 border border-emerald-300/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-emerald-800 text-amber-300 shrink-0">
                <Tractor className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-emerald-950">
                  Farm Intelligence Ledger — {farmSummary?.totalLandAcres ?? 0} Acres • ₹{farmSummary?.totalExpenditure ?? 0} Spent
                </h4>
                <p className="text-xs text-stone-600 mt-0.5">
                  Voice-driven records stored locally in IndexedDB and auto-synced with server.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsFarmDashboardOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-xs shrink-0"
            >
              Open Ledger
            </button>
          </div>

          <WeatherAdvisoryCard
            state={selectedState}
            district={selectedDistrict}
            language={currentLanguage}
            isOnline={connectivity.isOnline}
          />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-emerald-700" />
                <span>Natural Spoken Prompts</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {langInfo.sampleQuestions.map((q, idx) => (
                <button
                  key={idx}
                  onClick={async () => {
                    await handleStartConversation();
                    setTimeout(() => {
                      voiceManagerRef.current?.handleFarmerInput(q.text, true);
                    }, 450);
                  }}
                  className="p-3.5 rounded-2xl bg-white hover:bg-emerald-50/80 border border-stone-200/80 text-left transition shadow-xs flex flex-col justify-between group"
                >
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold mb-1.5">
                      {q.crop}
                    </span>
                    <p className="text-xs font-bold text-emerald-950 line-clamp-2 leading-relaxed">
                      "{q.text}"
                    </p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-emerald-700 font-semibold">
                    <span>Ask this</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-800 shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-emerald-950">Offline Agricultural Knowledge Packs</h4>
                <p className="text-xs text-stone-600">
                  {downloadedPacks.length} downloaded pack(s) stored in IndexedDB for offline diagnostics.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsPacksModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs border border-emerald-200 shrink-0"
            >
              Manage Packs ({downloadedPacks.length})
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/80 flex items-center justify-between text-xs text-amber-950 gap-2">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-amber-800 shrink-0" />
              <span>National Kisan Call Centre: <strong>1800-180-1551</strong></span>
            </div>
            <a href="tel:18001801551" className="font-bold text-amber-900 hover:underline shrink-0">
              Call 1800-180-1551
            </a>
          </div>
        </main>
      )}

      {activeScreen === 'conversation' && (
        <LiveConversation
          audioState={audioState}
          currentLanguage={currentLanguage}
          turns={turns}
          liveInterimText={liveInterimText}
          liveFinalText={liveFinalText}
          isOffline={!connectivity.isOnline}
          farmSummary={farmSummary}
          syncState={syncState}
          onToggleMute={() => voiceManagerRef.current?.toggleMute()}
          onTogglePauseSpeaking={() => voiceManagerRef.current?.togglePauseSpeaking()}
          onStopSpeaking={() => voiceManagerRef.current?.stopSpeaking()}
          onRetryMicrophone={() => voiceManagerRef.current?.recoverFromError()}
          onReplayLastResponse={async () => {
            void voiceManagerRef.current?.speechSynthesis.unlockAudio();
            const last = [...turns].reverse().find((t) => t.speaker === 'assistant');
            if (last) voiceManagerRef.current?.speakResponse(last.text, 'LISTENING');
          }}
          onReplaySpecificTurn={(text) => {
            void voiceManagerRef.current?.speechSynthesis.unlockAudio();
            voiceManagerRef.current?.speakResponse(text, 'LISTENING');
          }}
          onClearChat={handleClearChat}
          onEndConversation={handleEndConversation}
          onViewEvidence={(record) => setEvidenceRecord(record)}
          onDirectAnswer={(text) => {
            void voiceManagerRef.current?.speechSynthesis.unlockAudio();
            voiceManagerRef.current?.handleFarmerInput(text, true);
          }}
          onChangeLanguage={() => setIsLanguageModalOpen(true)}
          onTriggerSync={() => syncManager.syncNow(true)}
        />
      )}

      {isLanguageModalOpen && (
        <LanguageModal
          currentLanguage={currentLanguage}
          onSelectLanguage={handleSelectLanguage}
          onClose={() => setIsLanguageModalOpen(false)}
        />
      )}

      {isLocationModalOpen && (
        <StateDistrictSelector
          currentLanguage={currentLanguage}
          selectedState={selectedState}
          selectedDistrict={selectedDistrict}
          onSelect={handleSelectLocation}
          onClose={() => setIsLocationModalOpen(false)}
        />
      )}

      {isPacksModalOpen && (
        <KnowledgePackManager
          language={currentLanguage}
          onClose={() => {
            setIsPacksModalOpen(false);
            indexedDbService.getDownloadedPacks().then(setDownloadedPacks);
          }}
        />
      )}

      {isSettingsModalOpen && (
        <SettingsModal
          language={currentLanguage}
          connectivity={connectivity}
          syncState={syncState}
          audioState={audioState}
          onTestSpeakers={() => voiceManagerRef.current?.speechSynthesis.testSpeakers()}
          onClose={() => setIsSettingsModalOpen(false)}
        />
      )}

      {evidenceRecord && (
        <EvidenceModal
          record={evidenceRecord}
          language={currentLanguage}
          onClose={() => setEvidenceRecord(null)}
        />
      )}

      {isFarmDashboardOpen && (
        <FarmDashboardModal
          language={currentLanguage}
          onVoiceQuery={async (text) => {
            setIsFarmDashboardOpen(false);
            await handleStartConversation();
            setTimeout(() => {
              voiceManagerRef.current?.handleFarmerInput(text, true);
            }, 400);
          }}
          onClose={() => setIsFarmDashboardOpen(false)}
        />
      )}
      <Analytics />
    </div>
  );
};

export default App;
