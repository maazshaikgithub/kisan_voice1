import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  RotateCcw,
  ShieldCheck,
  ChevronRight,
  Trash2,
  AlertTriangle,
  Send,
  Tractor,
  Package,
  DollarSign,
  CheckCircle2,
  CloudUpload,
  RefreshCw,
  PanelRightOpen,
  PanelRightClose,
  Pencil,
  Pause,
  Play
} from 'lucide-react';
import {
  AgriculturalRecord,
  AudioState,
  ConversationTurn,
  FarmSummary,
  LanguageCode,
  SyncStateSummary
} from '../types';
import { LiveVisualizer } from './LiveVisualizer';
import { getLanguageInfo } from '../data/languages';

interface LiveConversationProps {
  audioState: AudioState;
  currentLanguage: LanguageCode;
  turns: ConversationTurn[];
  liveInterimText: string;
  liveFinalText: string;
  isOffline: boolean;
  farmSummary: FarmSummary | null;
  syncState: SyncStateSummary;
  onToggleMute: () => void;
  onTogglePauseSpeaking?: () => void;
  onStopSpeaking: () => void;
  onRetryMicrophone?: () => void;
  onReplayLastResponse: () => void;
  onReplaySpecificTurn: (text: string) => void;
  onClearChat: () => void;
  onEndConversation: () => void;
  onViewEvidence: (record: AgriculturalRecord) => void;
  onDirectAnswer: (text: string) => void;
  onChangeLanguage: () => void;
  onTriggerSync: () => void;
}

export const LiveConversation: React.FC<LiveConversationProps> = ({
  audioState,
  currentLanguage,
  turns,
  liveInterimText,
  liveFinalText,
  isOffline,
  farmSummary,
  syncState,
  onToggleMute,
  onTogglePauseSpeaking,
  onStopSpeaking,
  onRetryMicrophone,
  onReplayLastResponse,
  onReplaySpecificTurn,
  onClearChat,
  onEndConversation,
  onViewEvidence,
  onDirectAnswer,
  onChangeLanguage,
  onTriggerSync
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [editedTurnText, setEditedTurnText] = useState('');
  const [showMobileFarmPanel, setShowMobileFarmPanel] = useState(false);
  const langInfo = getLanguageInfo(currentLanguage);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, liveInterimText, liveFinalText]);

  const latestTurnWithEvidence = [...turns].reverse().find((t) => t.retrievedEvidence);
  const latestEvidence = latestTurnWithEvidence?.retrievedEvidence;

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    setTextInput('');
    onDirectAnswer(cleaned);
  };

  const fertRemaining =
    farmSummary?.inventoryStock
      .filter((i) => i.category === 'fertilizer')
      .reduce((sum, i) => sum + i.recordedStock, 0) ?? 0;

  return (
    <div className="fixed inset-0 h-[100dvh] z-40 bg-[#f7faf5] flex flex-col justify-between overflow-hidden">
      {/* Top Session Bar */}
      <div className="bg-white/95 backdrop-blur-md border-b border-emerald-900/10 px-3 sm:px-5 py-2.5 flex items-center justify-between shadow-xs gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`h-2.5 w-2.5 rounded-full shrink-0 ${
              isOffline ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
            }`}
          />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-emerald-950 font-serif leading-tight truncate">
              Kisan Voice — Live Assistant
            </h2>
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-stone-600 truncate">
              <button onClick={onChangeLanguage} className="font-bold text-emerald-800 hover:underline">
                {langInfo.nativeName}
              </button>
              <span>•</span>
              <span className="truncate font-medium">
                {audioState.stateLabel === 'waiting_for_confirmation'
                  ? 'Waiting for confirmation'
                  : audioState.stateLabel === 'waiting_for_clarification'
                  ? 'Waiting for clarification'
                  : audioState.isSpeaking
                  ? 'Speaking response'
                  : audioState.isProcessing
                  ? 'Understanding...'
                  : isOffline
                  ? 'Offline Local Mode'
                  : 'Continuous Listening'}
              </span>
              {audioState.ttsStatus && (
                <>
                  <span>•</span>
                  <span
                    className={`truncate font-medium ${
                      audioState.ttsStatus.includes('unavailable') || audioState.ttsStatus.includes('failed')
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {audioState.ttsStatus}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowMobileFarmPanel(!showMobileFarmPanel)}
            className="md:hidden p-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1"
            title="Toggle Live Farm Summary"
          >
            {showMobileFarmPanel ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setShowClearConfirm(true)}
            className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl text-stone-600 hover:text-red-700 hover:bg-red-50 border border-stone-200 hover:border-red-200 text-xs font-semibold transition flex items-center gap-1"
            title="Clear chat history (farm records are preserved)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Chat</span>
          </button>

          <button
            onClick={onEndConversation}
            className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs border border-red-200 transition flex items-center gap-1 shadow-xs"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>End</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal for Clear Chat */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-stone-200 space-y-4">
            <div className="flex items-center gap-2.5 text-amber-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-stone-900 text-sm">Clear Chat Bubbles?</h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              This clears only the chat transcript on screen. Your permanent farm profile, crop plans, purchases, inventory, and expenses remain safely stored on this device.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setShowClearConfirm(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowClearConfirm(false);
                  onClearChat();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Split Workspace: Mobile Single Column, Tablet Hybrid, Desktop Wide Two-Pane */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 overflow-hidden">
        {/* Conversation Transcript + Audio Controls Column */}
        <div className="flex-1 min-h-0 md:col-span-7 lg:col-span-8 flex flex-col overflow-hidden">
          {/* Honest Voice Engine Limitation Notice (Never pretends offline ASR works) */}
          {(audioState.sttStatusMessage ||
            (audioState.ttsStatusMessage &&
              (audioState.ttsStatusMessage.includes('unavailable') ||
                audioState.ttsStatusMessage.includes('failed') ||
                audioState.ttsStatusMessage.includes('No offline')))) && (
            <div className="bg-amber-50 border-b border-amber-200 px-3 sm:px-5 py-1.5 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
              <span className="leading-snug">
                {audioState.sttStatusMessage || audioState.ttsStatusMessage}
              </span>
            </div>
          )}

          {/* Scrollable Transcript */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3.5 max-w-3xl w-full mx-auto"
          >
            {turns.length === 0 && !liveInterimText && (
              <div className="py-8 text-center space-y-2">
                <div className="inline-flex p-3 rounded-full bg-emerald-100/60 text-emerald-800">
                  <Mic className="w-6 h-6 animate-pulse" />
                </div>
                <h3 className="font-bold text-emerald-950 text-base">
                  {currentLanguage === 'te'
                    ? 'నేను వింటున్నాను... మాట్లాడండి'
                    : currentLanguage === 'hi'
                    ? 'मैं सुन रहा हूँ... बोलिए'
                    : 'I am listening... Speak naturally'}
                </h3>
                <p className="text-xs text-stone-600 max-w-md mx-auto leading-relaxed">
                  {currentLanguage === 'te'
                    ? 'మీ పొలం విస్తీర్ణం, పంట ప్రణాళిక, ఎరువుల కొనుగోలు, వాడకం, ఖర్చులు లేదా వాతావరణం గురించి మాట్లాడండి.'
                    : currentLanguage === 'hi'
                    ? 'अपनी जमीन, फसल योजना, खाद-बीज खरीद, उपयोग, खर्च या मौसम के बारे में बोलें।'
                    : 'Speak about your land, crop plans, purchases, fertilizer usage, stock, expenses, harvest, or weather.'}
                </p>
              </div>
            )}

            {turns.map((turn, idx) => {
              const isFarmer = turn.speaker === 'farmer';
              const isLatestFarmer =
                isFarmer && turns.slice(idx + 1).every((next) => next.speaker !== 'farmer');
              return (
                <div
                  key={turn.id}
                  className={`flex flex-col ${isFarmer ? 'items-end' : 'items-start'}`}
                >
                  <div className="text-[10px] font-semibold text-stone-500 mb-0.5 px-1">
                    {isFarmer ? 'Farmer (You)' : 'Kisan Voice Assistant'}
                  </div>
                  <div
                    className={`max-w-[90%] sm:max-w-[80%] rounded-2xl p-3.5 shadow-xs text-xs sm:text-sm leading-relaxed ${
                      isFarmer
                        ? 'bg-emerald-800 text-white rounded-br-xs'
                        : 'bg-white border border-emerald-900/10 text-emerald-950 rounded-bl-xs'
                    }`}
                  >
                    {editingTurnId === turn.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const corrected = editedTurnText.trim();
                          setEditingTurnId(null);
                          if (corrected) onDirectAnswer(corrected);
                        }}
                        className="flex flex-col gap-2 min-w-[210px]"
                      >
                        <input
                          type="text"
                          value={editedTurnText}
                          onChange={(e) => setEditedTurnText(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg bg-white text-emerald-950 text-base sm:text-xs font-medium outline-none"
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingTurnId(null)}
                            className="px-2 py-1 rounded text-[10px] bg-emerald-900 text-emerald-100"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-2.5 py-1 rounded text-[10px] font-bold bg-amber-300 text-emerald-950"
                          >
                            Send Correction
                          </button>
                        </div>
                      </form>
                    ) : (
                      <p className="whitespace-pre-wrap">{turn.text}</p>
                    )}

                    {isFarmer && isLatestFarmer && editingTurnId !== turn.id && (
                      <div className="mt-1.5 flex justify-end">
                        <button
                          onClick={() => {
                            setEditingTurnId(turn.id);
                            setEditedTurnText(turn.text);
                          }}
                          className="text-[10px] text-emerald-200 hover:text-white flex items-center gap-1 font-medium"
                          title="Correct last transcript"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Correct transcript</span>
                        </button>
                      </div>
                    )}

                    {!isFarmer && (
                      <div className="mt-2 pt-1.5 border-t border-emerald-900/10 flex items-center justify-between gap-2">
                        {turn.retrievedEvidence ? (
                          <span className="text-[10px] font-bold text-emerald-800 flex items-center gap-1 truncate">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="truncate">{turn.retrievedEvidence.sourceOrg}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-stone-400 font-medium">Voice & text</span>
                        )}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => onReplaySpecificTurn(turn.text)}
                            className="p-1 rounded-md text-emerald-700 hover:bg-emerald-50 transition"
                            title="Replay aloud"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          {turn.retrievedEvidence && (
                            <button
                              onClick={() => onViewEvidence(turn.retrievedEvidence!)}
                              className="text-[10px] font-bold text-emerald-700 hover:underline flex items-center gap-0.5"
                            >
                              <span>Advisory</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {(liveInterimText || liveFinalText) && (
              <div className="flex flex-col items-end">
                <div className="text-[10px] font-semibold text-emerald-700 mb-0.5 px-1 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  Listening...
                </div>
                <div className="max-w-[90%] sm:max-w-[80%] rounded-2xl p-3 bg-emerald-700/90 text-white rounded-br-xs shadow-md text-xs sm:text-sm">
                  <p className="italic">
                    {liveFinalText} <span className="opacity-75">{liveInterimText}</span>
                  </p>
                </div>
              </div>
            )}

            {audioState.isProcessing && (
              <div className="flex items-center gap-2 text-stone-500 text-xs italic py-1 px-1">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:0.4s]" />
                </div>
                <span>Understanding & updating farm records...</span>
              </div>
            )}

            {audioState.errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-2">
                <span>{audioState.errorMessage}</span>
                {onRetryMicrophone && (
                  <button
                    onClick={onRetryMicrophone}
                    className="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold text-[11px] shrink-0"
                  >
                    Retry Mic
                  </button>
                )}
              </div>
            )}
          </div>

          {latestEvidence && (
            <div className="max-w-3xl w-full mx-auto px-3 sm:px-5 pb-1.5">
              <button
                onClick={() => onViewEvidence(latestEvidence)}
                className="w-full p-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-950 text-xs font-semibold flex items-center justify-between shadow-xs transition"
              >
                <div className="flex items-center gap-2 truncate">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="truncate">
                    Verified: <strong>{latestEvidence.crop} — {latestEvidence.problemName.en}</strong>
                  </span>
                </div>
                <span className="text-emerald-800 font-bold shrink-0 text-xs">Advisory →</span>
              </button>
            </div>
          )}

          {/* Bottom Voice Controls + Text Fallback */}
          <div className="bg-white/95 backdrop-blur-md border-t border-emerald-900/10 p-2.5 sm:p-4 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-lg shrink-0">
            <div className="max-w-xl mx-auto flex flex-col items-center gap-1.5 sm:gap-2.5">
              <LiveVisualizer
                audioLevel={audioState.audioLevel}
                isListening={audioState.isListening}
                isSpeaking={audioState.isSpeaking}
                speechDetected={audioState.speechDetected}
                isMuted={audioState.isMuted}
                voiceInputAvailable={audioState.voiceInputAvailable}
              />

              {/* Voice Controls */}
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  onClick={onToggleMute}
                  className={`p-2.5 sm:p-3 rounded-full transition shadow-xs border ${
                    audioState.isMuted
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                  }`}
                  title={audioState.isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                >
                  {audioState.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>

                {onTogglePauseSpeaking && (
                  <button
                    onClick={onTogglePauseSpeaking}
                    disabled={!audioState.isSpeaking}
                    className={`p-2.5 sm:p-3 rounded-full transition shadow-xs border ${
                      audioState.isSpeaking
                        ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-300'
                        : 'bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed'
                    }`}
                    title={audioState.isSpeechPaused ? 'Resume Spoken Output' : 'Pause Spoken Output'}
                  >
                    {audioState.isSpeechPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                  </button>
                )}

                <button
                  onClick={onStopSpeaking}
                  disabled={!audioState.isSpeaking}
                  className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full font-bold text-xs transition flex items-center gap-1.5 shadow-xs border ${
                    audioState.isSpeaking
                      ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 animate-pulse'
                      : 'bg-stone-100 text-stone-400 border-stone-200 cursor-not-allowed'
                  }`}
                >
                  <VolumeX className="w-4 h-4" />
                  <span>Stop Speaking</span>
                </button>

                <button
                  onClick={onReplayLastResponse}
                  disabled={turns.length === 0}
                  className="p-2.5 sm:p-3 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 transition shadow-xs disabled:opacity-40"
                  title="Replay last spoken response"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>

              {/* Text Input Fallback Bar (Critical for Offline / Unsupported Browsers / Quiet Areas) */}
              <form onSubmit={handleTextSubmit} className="w-full flex items-center gap-2">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={
                    currentLanguage === 'te'
                      ? 'ఇక్కడ టైప్ చేసి పంపవచ్చు (ఆఫ్‌లైన్ లో కూడా పనిచేస్తుంది)...'
                      : currentLanguage === 'hi'
                      ? 'यहाँ लिखकर भी पूछ सकते हैं (ऑफलाइन भी काम करता है)...'
                      : 'Type a farm command or message (works offline too)...'
                  }
                  className="flex-1 min-w-0 px-3.5 py-2 sm:py-2.5 rounded-xl bg-stone-50 border border-stone-300 focus:border-emerald-600 focus:outline-none text-base sm:text-sm text-emerald-950"
                />
                <button
                  type="submit"
                  className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Tablet Hybrid & Desktop Live Farm Intelligence Side Panel */}
        <aside
          className={`${
            showMobileFarmPanel ? 'fixed inset-0 z-50 bg-white flex' : 'hidden'
          } md:flex md:col-span-5 lg:col-span-4 border-l border-emerald-900/10 bg-white/95 flex-col overflow-y-auto p-4 space-y-4`}
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
            <div className="flex items-center gap-2">
              <Tractor className="w-4 h-4 text-emerald-800" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                Live Farm Context
              </h3>
            </div>
            <button
              onClick={onTriggerSync}
              className="flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full border border-stone-200 hover:bg-stone-50 text-stone-700"
            >
              {syncState.isSyncing ? (
                <RefreshCw className="w-3 h-3 animate-spin text-blue-600" />
              ) : syncState.globalStatus === 'synchronized' ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
              ) : (
                <CloudUpload className="w-3 h-3 text-amber-700" />
              )}
              <span className="capitalize">{syncState.globalStatus.replace(/_/g, ' ')}</span>
            </button>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200/70">
              <span className="text-[10px] text-emerald-800 font-bold uppercase block">Land & Crops</span>
              <div className="text-base font-black text-emerald-950 mt-0.5">
                {farmSummary?.totalLandAcres ?? 0} Acres
              </div>
              <span className="text-[10px] text-stone-600 truncate block">
                {farmSummary && farmSummary.cropsPlanted.length > 0
                  ? farmSummary.cropsPlanted.join(', ')
                  : 'No crop set'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200/70">
              <span className="text-[10px] text-rose-800 font-bold uppercase block">Finances</span>
              <div className="text-base font-black text-rose-950 mt-0.5 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5" />
                {farmSummary?.totalExpenditure ?? 0}
              </div>
              <span className="text-[10px] text-stone-600 block">
                Rev: ₹{farmSummary?.totalRevenue ?? 0}
              </span>
            </div>
          </div>

          {/* Inventory Stock Mini-Ledger */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-stone-700 uppercase">
              <span className="flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-emerald-700" /> Recorded Inventory
              </span>
              <span className="text-emerald-800">Fert: {fertRemaining} kg</span>
            </div>
            {farmSummary && farmSummary.inventoryStock.length > 0 ? (
              <div className="space-y-1.5">
                {farmSummary.inventoryStock.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-emerald-950">{item.itemName}</span>
                      <span className="text-[10px] text-stone-500 block">
                        Used: {item.usedQuantity} {item.unit}
                      </span>
                    </div>
                    <span className="font-black text-emerald-800">
                      {item.recordedStock} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-500 italic">
                No inventory entries recorded yet.
              </div>
            )}
          </div>

          {/* Recent Farm Diary Entries */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-stone-700 uppercase block">Recent Diary</span>
            {farmSummary && farmSummary.recentActivities.length > 0 ? (
              <div className="space-y-1.5">
                {farmSummary.recentActivities.slice(0, 4).map((act) => (
                  <div key={act.id} className="p-2 rounded-xl bg-[#f7faf5] border border-emerald-900/10 text-[11px]">
                    <span className="font-bold text-emerald-900 capitalize">{act.activityType.replace('_', ' ')}</span>
                    <span className="text-stone-600"> — {act.crop} ({act.date})</span>
                    {act.notes && <p className="text-[10px] text-stone-500 truncate">{act.notes}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-500 italic">
                No farm activities logged yet.
              </div>
            )}
          </div>

          {showMobileFarmPanel && (
            <button
              onClick={() => setShowMobileFarmPanel(false)}
              className="md:hidden w-full py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs"
            >
              Back to Conversation
            </button>
          )}
        </aside>
      </div>
    </div>
  );
};
