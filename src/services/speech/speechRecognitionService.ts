import { LanguageCode, MasterConversationState } from '../../types';
import { getLanguageInfo } from '../../data/languages';

// TypeScript declaration for Web Speech API
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface WebkitSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (event: Event) => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: (event: Event) => void;
  onspeechstart?: (event: Event) => void;
  onspeechend?: (event: Event) => void;
  onaudioend?: (event: Event) => void;
}

declare global {
  interface Window {
    SpeechRecognition?: {
      new (): WebkitSpeechRecognition;
    };
    webkitSpeechRecognition?: {
      new (): WebkitSpeechRecognition;
    };
  }
}

export class SpeechRecognitionService {
  private recognition: WebkitSpeechRecognition | null = null;
  private isSessionActive: boolean = false;
  private isPaused: boolean = false;
  private isRunning: boolean = false;
  private currentLanguage: LanguageCode = 'en';
  private silenceTimer: number | null = null;
  private accumulatedFinalTranscript: string = '';
  private currentInterimTranscript: string = '';
  private isRestarting: boolean = false;
  private pendingResumeAfterEnd: boolean = false;
  private lastFinalChunkNormalized: string = '';

  // Strict Conversation State Machine Alignment
  private currentState: MasterConversationState = 'IDLE';
  private currentSessionId: number = 0;

  // Confidence & Turn Metrics
  private confidenceScores: number[] = [];

  // Duplicate & Acoustic Echo Prevention
  private lastProcessedTranscript: string = '';
  private lastProcessedTimestamp: number = 0;
  private recentAssistantResponses: string[] = [];

  // Callbacks
  private onTranscriptUpdate?: (interim: string, finalSoFar: string) => void;
  private onTurnComplete?: (fullText: string, confidence?: number) => void;
  private onFinalizingTranscript?: () => void;
  private onError?: (errorMessage: string, isFatal: boolean) => void;
  private onStateChange?: (state: 'listening' | 'transcribing' | 'idle') => void;

  constructor() {
    if (typeof window !== 'undefined') {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRec) {
        this.recognition = new SpeechRec();
        this.setupRecognition();
      }
    }
  }

  public isSupported(): boolean {
    return !!(typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition));
  }

  /**
   * Synchronize Master State:
   * When state is not LISTENING, recognition is strictly suspended.
   */
  private isListeningState(state: MasterConversationState): boolean {
    return (
      state === 'LISTENING' ||
      state === 'SPEECH_DETECTED' ||
      state === 'FINALIZING_TRANSCRIPT' ||
      state === 'WAITING_FOR_CONFIRMATION' ||
      state === 'WAITING_FOR_CLARIFICATION'
    );
  }

  public setState(state: MasterConversationState): void {
    const prevState = this.currentState;
    this.currentState = state;
    console.log(`[SpeechRecognition] State transition: ${prevState} -> ${state} (Session #${this.currentSessionId}, isPaused: ${this.isPaused})`);

    if (this.isListeningState(state)) {
      this.isPaused = false;
    } else {
      this.pauseRecognition(`state_${state.toLowerCase()}`);
    }
  }

  public getState(): MasterConversationState {
    return this.currentState;
  }

  public getCurrentSessionId(): number {
    return this.currentSessionId;
  }

  /**
   * Register Assistant Response:
   * Keeps track of what the assistant speaks to actively block acoustic echo from speakers.
   */
  public registerAssistantResponse(text: string): void {
    if (!text) return;
    const clean = text.trim().toLowerCase();
    this.recentAssistantResponses.push(clean);
    if (this.recentAssistantResponses.length > 8) {
      this.recentAssistantResponses.shift();
    }
    console.log(`[SpeechRecognition] Registered assistant response for echo filtering: "${text.slice(0, 50)}..."`);
  }

  /**
   * Check if transcript is an acoustic echo of assistant speaker output
   */
  private isEchoOfAssistant(text: string): boolean {
    const clean = text.trim().toLowerCase();
    if (clean.length < 3) return false;

    const cleanWords = clean.split(/\s+/).filter((w) => w.length > 2);

    for (const resp of this.recentAssistantResponses) {
      if (resp.includes(clean) || clean.includes(resp)) {
        return true;
      }
      // Substring check for partial sentences
      if (clean.length >= 10 && (resp.startsWith(clean) || clean.startsWith(resp.slice(0, clean.length)))) {
        return true;
      }
      // Token-overlap defense in case ASR mishears one word of assistant output
      if (cleanWords.length >= 4) {
        const respWords = new Set(resp.split(/\s+/).filter((w) => w.length > 2));
        const overlapCount = cleanWords.filter((w) => respWords.has(w)).length;
        if (overlapCount / cleanWords.length >= 0.75) {
          return true;
        }
      }
    }
    return false;
  }

  private isIOSDevice(): boolean {
    return typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  }

  /**
   * Deduplicate Android Chrome cumulative/repeated final chunks before accumulating.
   */
  private appendDeduplicatedFinal(existing: string, incoming: string): string {
    const cleanIncoming = incoming.trim();
    if (!cleanIncoming) return existing;
    const normIncoming = cleanIncoming.toLowerCase();
    const cleanExisting = existing.trim();
    if (!cleanExisting) {
      this.lastFinalChunkNormalized = normIncoming;
      return cleanIncoming;
    }
    const normExisting = cleanExisting.toLowerCase();
    if (normIncoming === this.lastFinalChunkNormalized || normExisting.endsWith(normIncoming)) {
      return cleanExisting;
    }
    if (normIncoming.startsWith(normExisting)) {
      this.lastFinalChunkNormalized = normIncoming;
      return cleanIncoming;
    }
    this.lastFinalChunkNormalized = normIncoming;
    return `${cleanExisting} ${cleanIncoming}`;
  }

  private setupRecognition(): void {
    if (!this.recognition) return;

    // iOS Safari WebKit struggles with continuous=true; single-utterance mode + auto-restart on onend is reliable.
    this.recognition.continuous = !this.isIOSDevice();
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;

    this.recognition.onstart = () => {
      this.isRunning = true;
      this.isRestarting = false;
      console.log(`[SpeechRecognition] onstart fired: session #${this.currentSessionId}, state: ${this.currentState}, isPaused: ${this.isPaused}`);

      // If recognition accidentally starts while assistant is processing or speaking, abort immediately!
      if (!this.isSessionActive || this.isPaused || !this.isListeningState(this.currentState)) {
        console.warn(`[SpeechRecognition] Unauthorized start during state [${this.currentState}], aborting immediately.`);
        try {
          this.recognition?.abort();
        } catch (e) {}
        this.isRunning = false;
        return;
      }

      if (this.onStateChange) this.onStateChange('listening');
    };

    this.recognition.onspeechstart = () => {
      if (!this.isSessionActive || this.isPaused || !this.isListeningState(this.currentState)) return;
      console.log('[SpeechRecognition] onspeechstart: farmer speech detected.');
      if (this.onStateChange) this.onStateChange('transcribing');
    };

    this.recognition.onspeechend = () => {
      if (!this.isSessionActive || this.isPaused || !this.isListeningState(this.currentState)) return;
      console.log('[SpeechRecognition] onspeechend: farmer paused/stopped speaking.');
      // If we already have a final transcript, allow a shorter settling window (1500ms) instead of cutting off mid-sentence
      if (this.accumulatedFinalTranscript.trim().length > 0 && !this.currentInterimTranscript.trim()) {
        this.resetSilenceTimer(1500);
      }
    };

    this.recognition.onresult = (event: SpeechRecognitionEvent) => {
      const activeSession = this.currentSessionId;

      // STALE/ECHO REJECTION GUARD:
      // Drop any audio recognized while state is PROCESSING, SPEAKING, or recognition is paused!
      if (!this.isSessionActive || this.isPaused || !this.isListeningState(this.currentState)) {
        console.warn(`[SpeechRecognition] DROPPED audio event during ${this.currentState} (Session #${activeSession}, isPaused: ${this.isPaused}). Discarding speaker feedback.`);
        return;
      }

      let interim = '';
      let hasNewFinal = false;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const alt = event.results[i][0];
        const transcriptPart = alt.transcript;
        if (event.results[i].isFinal) {
          this.accumulatedFinalTranscript = this.appendDeduplicatedFinal(
            this.accumulatedFinalTranscript,
            transcriptPart
          );
          if (typeof alt.confidence === 'number' && alt.confidence > 0) {
            this.confidenceScores.push(alt.confidence);
          }
          hasNewFinal = true;
        } else {
          interim += transcriptPart;
        }
      }

      this.currentInterimTranscript = interim;

      if (this.onTranscriptUpdate) {
        this.onTranscriptUpdate(this.currentInterimTranscript, this.accumulatedFinalTranscript.trim());
      }

      if (this.onStateChange) {
        this.onStateChange('transcribing');
      }

      // Reset turn silence timer: 2500ms for natural pauses between words, or 1800ms if Web Speech marked isFinal with no interim
      this.resetSilenceTimer(hasNewFinal && !interim.trim() ? 1800 : 2500);
    };

    this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.log(`[SpeechRecognition] error event: "${event.error}" (Session #${this.currentSessionId}, state: ${this.currentState})`);

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.isSessionActive = false;
        this.isPaused = true;
        this.isRunning = false;
        this.isRestarting = false;
        this.pendingResumeAfterEnd = false;
        if (this.onError) {
          this.onError('Microphone permission was denied. Please allow microphone access.', true);
        }
      } else if (event.error === 'audio-capture') {
        this.isRunning = false;
        this.isRestarting = false;
        if (this.onError) {
          this.onError('Microphone audio capture issue detected. Check your microphone or use text input.', false);
        }
      } else if (event.error === 'no-speech') {
        // Normal silence
        if (this.currentState === 'LISTENING' && this.onStateChange) {
          this.onStateChange('listening');
        }
      } else if (event.error === 'aborted') {
        // Expected when paused during assistant speech
        console.log('[SpeechRecognition] Recognition aborted as expected for half-duplex turn-taking.');
      } else if (event.error === 'network') {
        this.isPaused = true;
        this.isRunning = false;
        this.isRestarting = false;
        if (this.onError) {
          this.onError('Browser speech recognition requires internet connectivity. Offline local commands & chat are available via the text input box.', false);
        }
      }
    };

    this.recognition.onend = () => {
      this.isRunning = false;
      console.log(`[SpeechRecognition] onend fired (Session #${this.currentSessionId}, isSessionActive: ${this.isSessionActive}, isPaused: ${this.isPaused}, state: ${this.currentState})`);

      const canListen = this.isListeningState(this.currentState);
      // On mobile browsers (Android Chrome / iOS Safari), recognition often ends right after speech before silenceTimer fires.
      if (
        this.isSessionActive &&
        !this.isPaused &&
        canListen &&
        (this.accumulatedFinalTranscript + ' ' + this.currentInterimTranscript).trim().length > 0
      ) {
        this.finalizeTurn();
      }

      // STRICT GUARD: Do NOT auto-restart if paused, if session is inactive, or if NOT in listening state!
      const stillCanListenAfterFlush = this.isListeningState(this.currentState);
      if (!this.isSessionActive || this.isPaused || !stillCanListenAfterFlush) {
        this.pendingResumeAfterEnd = false;
        console.log(`[SpeechRecognition] onend: Skipped restart because state is [${this.currentState}], isPaused: ${this.isPaused}.`);
        if (this.onStateChange) this.onStateChange('idle');
        return;
      }

      // Honor queued resume after prior abort() or restart cleanly for continuous mobile/desktop turns
      if (this.pendingResumeAfterEnd || !this.isRestarting) {
        this.pendingResumeAfterEnd = false;
        this.isRestarting = true;
        setTimeout(() => {
          const stillCanListen = this.isListeningState(this.currentState);
          if (this.isSessionActive && !this.isPaused && stillCanListen) {
            this.safeStartRecognition();
          } else {
            this.isRestarting = false;
          }
        }, 120);
      }
    };
  }

  private resetSilenceTimer(durationMs: number = 2500): void {
    this.clearSilenceTimer();

    // When speaker pauses after speech, conclude current conversational turn
    this.silenceTimer = setTimeout(() => {
      this.finalizeTurn();
    }, durationMs) as unknown as number;
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer !== null) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  public finalizeTurn(): void {
    this.clearSilenceTimer();

    const fullText = (this.accumulatedFinalTranscript + ' ' + this.currentInterimTranscript).trim();
    const avgConfidence =
      this.confidenceScores.length > 0
        ? this.confidenceScores.reduce((a, b) => a + b, 0) / this.confidenceScores.length
        : 1.0;

    this.accumulatedFinalTranscript = '';
    this.currentInterimTranscript = '';
    this.lastFinalChunkNormalized = '';
    this.confidenceScores = [];

    if (this.onTranscriptUpdate) {
      this.onTranscriptUpdate('', '');
    }

    if (fullText.length === 0) return;

    // 1. REJECT if not in active listening state or paused
    const canAcceptTurn = this.isListeningState(this.currentState);
    if (!this.isSessionActive || this.isPaused || !canAcceptTurn) {
      console.warn(`[SpeechRecognition] finalizeTurn REJECTED transcript "${fullText}" because state is [${this.currentState}], isPaused: ${this.isPaused}`);
      return;
    }

    // 2. REJECT duplicate final transcripts within 2500ms
    const now = Date.now();
    if (fullText === this.lastProcessedTranscript && (now - this.lastProcessedTimestamp) < 2500) {
      console.warn(`[SpeechRecognition] finalizeTurn REJECTED duplicate transcript "${fullText}" (${now - this.lastProcessedTimestamp}ms since last)`);
      return;
    }

    // 3. REJECT acoustic echo of assistant's own recent spoken response
    if (this.isEchoOfAssistant(fullText)) {
      console.warn(`[SpeechRecognition] finalizeTurn REJECTED acoustic echo of assistant response: "${fullText}"`);
      return;
    }

    if (this.onFinalizingTranscript) {
      this.onFinalizingTranscript();
    }

    this.lastProcessedTranscript = fullText;
    this.lastProcessedTimestamp = now;

    console.log(`[SpeechRecognition] ACCEPTED farmer transcript (conf=${avgConfidence.toFixed(2)}): "${fullText}" (Session #${this.currentSessionId})`);

    // Conclude turn and dispatch to conversation engine
    if (this.onTurnComplete) {
      this.onTurnComplete(fullText, avgConfidence);
    }
  }

  public start(
    language: LanguageCode,
    callbacks: {
      onTranscriptUpdate: (interim: string, finalSoFar: string) => void;
      onTurnComplete: (fullText: string, confidence?: number) => void;
      onFinalizingTranscript?: () => void;
      onError: (message: string, isFatal: boolean) => void;
      onStateChange: (state: 'listening' | 'transcribing' | 'idle') => void;
    }
  ): void {
    this.currentLanguage = language;
    this.onTranscriptUpdate = callbacks.onTranscriptUpdate;
    this.onTurnComplete = callbacks.onTurnComplete;
    this.onFinalizingTranscript = callbacks.onFinalizingTranscript;
    this.onError = callbacks.onError;
    this.onStateChange = callbacks.onStateChange;

    this.accumulatedFinalTranscript = '';
    this.currentInterimTranscript = '';
    this.lastFinalChunkNormalized = '';
    this.confidenceScores = [];
    this.isSessionActive = true;
    this.isPaused = false;
    this.isRestarting = false;
    this.pendingResumeAfterEnd = false;
    this.currentState = 'LISTENING';
    this.currentSessionId++;

    if (!this.recognition) {
      callbacks.onError('Web Speech API is not natively supported in this browser. Please use Safari (iOS), Chrome (Android/Desktop), or text input.', false);
      return;
    }

    const langInfo = getLanguageInfo(language);
    this.recognition.lang = langInfo.speechCode;

    this.safeStartRecognition(1);
    console.log(`[SpeechRecognition] Started fresh listening session #${this.currentSessionId} in ${langInfo.speechCode}`);
  }

  public setLanguage(language: LanguageCode): void {
    this.currentLanguage = language;
    if (this.recognition) {
      const langInfo = getLanguageInfo(language);
      this.recognition.lang = langInfo.speechCode;
    }
  }

  /**
   * Pause Recognition (Half-Duplex Guard):
   * Immediately aborts recognition, flushes pending audio buffers, and increments session ID.
   */
  public pauseRecognition(reason: string = 'half_duplex_pause'): void {
    console.log(`[SpeechRecognition] Pausing recognition (Session #${this.currentSessionId}, Reason: ${reason})`);
    this.isPaused = true;
    this.isRestarting = false;
    this.pendingResumeAfterEnd = false;
    this.clearSilenceTimer();
    this.accumulatedFinalTranscript = '';
    this.currentInterimTranscript = '';
    this.lastFinalChunkNormalized = '';

    if (this.recognition) {
      try {
        // abort() discards all pending un-transcribed audio in the Web Speech buffer immediately
        this.recognition.abort();
      } catch (e) {
        this.isRunning = false;
        try {
          this.recognition.stop();
        } catch (err) {}
      }
    } else {
      this.isRunning = false;
    }
  }

  private safeStartRecognition(attempt = 1): void {
    if (!this.recognition || !this.isSessionActive || this.isPaused || !this.isListeningState(this.currentState)) {
      this.isRestarting = false;
      return;
    }

    if (this.isRunning) {
      this.pendingResumeAfterEnd = true;
      this.isRestarting = false;
      return;
    }

    try {
      this.recognition.start();
      this.isRunning = true;
      this.isRestarting = false;
      this.pendingResumeAfterEnd = false;
      console.log(`[SpeechRecognition] Recognition session #${this.currentSessionId} started (attempt ${attempt}).`);
    } catch (e: any) {
      const errStr = (e?.message || String(e)).toLowerCase();
      console.log(`[SpeechRecognition] start attempt ${attempt} notice:`, errStr);
      if (errStr.includes('already started')) {
        this.isRunning = true;
        this.isRestarting = false;
        this.pendingResumeAfterEnd = false;
        return;
      }
      if (attempt < 4) {
        setTimeout(() => {
          if (this.isSessionActive && !this.isPaused && this.isListeningState(this.currentState)) {
            this.safeStartRecognition(attempt + 1);
          } else {
            this.isRestarting = false;
          }
        }, 160 * attempt);
      } else {
        this.isRestarting = false;
      }
    }
  }

  /**
   * Resume Recognition:
   * Called only after audio playback has finished and settled.
   */
  public resumeRecognition(reason: string = 'playback_settled'): void {
    console.log(`[SpeechRecognition] Resuming recognition request (Reason: ${reason}, state: ${this.currentState}, isSessionActive: ${this.isSessionActive})`);

    if (!this.isSessionActive) {
      console.log('[SpeechRecognition] Cannot resume: session is not active.');
      return;
    }

    this.isPaused = false;
    this.currentState = 'LISTENING';
    this.currentSessionId++; // Invalidate any previous stale callbacks
    this.accumulatedFinalTranscript = '';
    this.currentInterimTranscript = '';
    this.lastFinalChunkNormalized = '';
    this.confidenceScores = [];

    if (this.isRunning) {
      this.pendingResumeAfterEnd = true;
      setTimeout(() => {
        if (this.pendingResumeAfterEnd && this.isSessionActive && !this.isPaused && this.isListeningState(this.currentState)) {
          this.pendingResumeAfterEnd = false;
          this.isRunning = false;
          this.safeStartRecognition(1);
        }
      }, 320);
      return;
    }

    this.safeStartRecognition(1);
  }

  public stop(): void {
    console.log(`[SpeechRecognition] Stopping session #${this.currentSessionId}`);
    this.isSessionActive = false;
    this.isPaused = true;
    this.isRunning = false;
    this.isRestarting = false;
    this.pendingResumeAfterEnd = false;
    this.currentState = 'IDLE';
    this.currentSessionId++;

    this.clearSilenceTimer();

    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (err) {
        try {
          this.recognition.stop();
        } catch (e) {}
      }
    }

    this.accumulatedFinalTranscript = '';
    this.currentInterimTranscript = '';
    this.lastFinalChunkNormalized = '';
  }

  public getSessionActive(): boolean {
    return this.isSessionActive;
  }

  public isRecognitionPaused(): boolean {
    return this.isPaused;
  }
}
