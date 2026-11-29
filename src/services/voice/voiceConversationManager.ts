import { AudioState, ConversationState, LanguageCode, MasterConversationState } from '../../types';
import { AudioManager } from '../audio/audioManager';
import { SpeechRecognitionService } from '../speech/speechRecognitionService';
import { SpeechSynthesisService } from '../tts/speechSynthesisService';
import { connectivityService } from '../connectivity/connectivityService';
import { voiceStateMachine, masterStateToLabel } from './voiceStateMachine';

export interface VoiceManagerCallbacks {
  onAudioStateChange: (state: AudioState) => void;
  onTranscriptUpdate: (interim: string, finalSoFar: string) => void;
  onTurnFinalized: (text: string) => Promise<void>;
}

/**
 * VoiceConversationManager:
 * Enforces the complete real-time half-duplex voice lifecycle:
 * IDLE -> AUDIO_INITIALIZATION -> LISTENING -> PROCESSING -> UNDERSTANDING ->
 * EXECUTING -> SPEAKING -> AUDIO_SETTLING -> LISTENING
 */
export class VoiceConversationManager {
  public audioManager: AudioManager;
  public speechRecognition: SpeechRecognitionService;
  public speechSynthesis: SpeechSynthesisService;

  private masterState: MasterConversationState = 'IDLE';
  private isSessionActive: boolean = false;
  private isProcessingTurn: boolean = false;
  private isMuted: boolean = false;
  private currentLanguage: LanguageCode = 'en';
  private settlingTimer: number | null = null;
  private vadDecayTimer: number | null = null;
  private callbacks: VoiceManagerCallbacks;

  private currentAudioState: AudioState = {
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
    voiceOutputAvailable: true,
    sttStatusMessage: null,
    ttsStatusMessage: null,
    ttsStatus: 'Online TTS available'
  };

  constructor(callbacks: VoiceManagerCallbacks, initialLang: LanguageCode = 'en') {
    this.callbacks = callbacks;
    this.currentLanguage = initialLang;
    this.audioManager = new AudioManager();
    this.speechRecognition = new SpeechRecognitionService();
    this.speechSynthesis = new SpeechSynthesisService();
    this.speechSynthesis.setStatusListener((ttsStatus) => {
      const isFailureOrUnavailable =
        ttsStatus === 'TTS provider unavailable' ||
        ttsStatus === 'Offline voice unavailable' ||
        ttsStatus === 'Speech failed';
      this.patchAudioState({
        ttsStatus,
        ttsStatusMessage: isFailureOrUnavailable ? ttsStatus : null
      });
    });
  }

  public getMasterState(): MasterConversationState {
    return this.masterState;
  }

  public getAudioState(): AudioState {
    return { ...this.currentAudioState };
  }

  public isActive(): boolean {
    return this.isSessionActive;
  }

  public setLanguage(lang: LanguageCode): void {
    this.currentLanguage = lang;
    this.speechRecognition.setLanguage(lang);
    this.updateCapabilitiesStatus();
  }

  public updateCapabilitiesStatus(): void {
    const conn = connectivityService.getState();
    if (conn.isOnline) {
      this.speechSynthesis.resetOnlineCircuit();
    }
    const sttSupported = this.speechRecognition.isSupported() && conn.isOnline;
    const ttsSupported = this.speechSynthesis.isLanguageSpeakable(this.currentLanguage, conn.isOnline);
    const ttsStatus = this.speechSynthesis.computeCapabilityStatus(this.currentLanguage, conn.isOnline);

    let sttMsg: string | null = null;
    if (!this.speechRecognition.isSupported()) {
      sttMsg = 'Browser speech recognition is unavailable here. Use text input below.';
    } else if (!conn.isOnline) {
      sttMsg = 'Offline mode: Browser microphone ASR needs internet. Use text input or quick commands.';
    }

    let ttsMsg: string | null = null;
    if (!ttsSupported) {
      ttsMsg = conn.isOnline
        ? 'TTS provider unavailable. Text responses work normally.'
        : 'Offline voice unavailable for this language. Text responses work normally.';
    }

    this.patchAudioState({
      voiceInputAvailable: sttSupported,
      voiceOutputAvailable: ttsSupported,
      sttStatusMessage: sttMsg,
      ttsStatus: ttsStatus,
      ttsStatusMessage: ttsMsg
    });

    // Keep voice state machine honest when connectivity changes mid-session
    if (this.isSessionActive && !this.isProcessingTurn && !this.speechSynthesis.isSpeaking()) {
      if (!conn.isOnline && this.masterState !== 'OFFLINE' && this.masterState !== 'ERROR') {
        this.speechRecognition.pauseRecognition('connectivity_offline');
        this.transitionState('OFFLINE', 'internet_disconnected');
      } else if (conn.isOnline && this.masterState === 'OFFLINE') {
        this.transitionState('LISTENING', 'internet_restored');
        if (this.speechRecognition.isSupported() && !this.isMuted) {
          this.speechRecognition.resumeRecognition('internet_restored');
        }
      }
    }
  }

  private patchAudioState(patch: Partial<AudioState>): void {
    this.currentAudioState = { ...this.currentAudioState, ...patch };
    this.callbacks.onAudioStateChange(this.currentAudioState);
  }

  public transitionState(nextState: MasterConversationState, reason: string = ''): void {
    const prev = this.masterState;
    this.masterState = nextState;
    console.log(`[VoiceConversationManager] STATE: ${prev} -> ${nextState} | Reason: "${reason}"`);

    // Drive the central 17-state machine
    voiceStateMachine.transition(nextState, reason);

    this.speechRecognition.setState(nextState);

    let label: ConversationState = 'idle';
    if (nextState === 'AUDIO_INITIALIZATION') label = 'initializing';
    else if (nextState === 'INITIALIZING_AUDIO') label = 'initializing';
    else if (nextState === 'LISTENING') label = 'listening';
    else if (nextState === 'SPEECH_DETECTED') label = 'speech_detected';
    else if (nextState === 'FINALIZING_TRANSCRIPT') label = 'transcribing';
    else if (nextState === 'PROCESSING') label = 'processing';
    else if (nextState === 'UNDERSTANDING') label = 'understanding';
    else if (nextState === 'EXECUTING') label = 'executing';
    else if (nextState === 'SPEAKING') label = 'speaking';
    else if (nextState === 'AUDIO_SETTLING') label = 'audio_settling';
    else if (nextState === 'WAITING_FOR_CONFIRMATION') label = 'waiting_for_confirmation';
    else if (nextState === 'WAITING_FOR_CLARIFICATION') label = 'waiting_for_clarification';
    else if (nextState === 'OFFLINE') label = 'offline_listening';
    else if (nextState === 'SYNCING') label = 'synchronizing';
    else if (nextState === 'INTERRUPTED') label = 'interrupted';
    else if (nextState === 'ERROR') label = 'error';

    const isListening =
      nextState === 'LISTENING' ||
      nextState === 'SPEECH_DETECTED' ||
      nextState === 'WAITING_FOR_CONFIRMATION' ||
      nextState === 'WAITING_FOR_CLARIFICATION';

    this.patchAudioState({
      masterState: nextState,
      isListening,
      isSpeaking: nextState === 'SPEAKING',
      isProcessing:
        nextState === 'PROCESSING' ||
        nextState === 'UNDERSTANDING' ||
        nextState === 'EXECUTING',
      stateLabel: this.isMuted ? 'muted' : label,
      errorMessage: nextState === 'ERROR' ? this.currentAudioState.errorMessage : null
    });
  }

  public async startSession(language: LanguageCode): Promise<void> {
    this.currentLanguage = language;
    this.isSessionActive = true;
    this.isMuted = false;
    this.transitionState('INITIALIZING_AUDIO', 'user_started_session');

    await this.speechSynthesis.unlockAudio();

    try {
      await this.audioManager.start(
        (level) => {
          this.patchAudioState({
            audioLevel: level,
            speechDetected: level > 15
          });
        },
        () => {
          if (this.masterState === 'LISTENING') {
            this.transitionState('SPEECH_DETECTED', 'vad_energy_detected');
            if (this.vadDecayTimer) window.clearTimeout(this.vadDecayTimer);
            this.vadDecayTimer = window.setTimeout(() => {
              if (this.isSessionActive && this.masterState === 'SPEECH_DETECTED' && !this.isProcessingTurn) {
                this.transitionState('LISTENING', 'vad_silence_decay');
              }
            }, 3200);
          }
        },
        (disconnectReason) => {
          this.patchAudioState({
            voiceInputAvailable: false,
            sttStatusMessage: disconnectReason,
            errorMessage: disconnectReason
          });
          this.transitionState('ERROR', 'audio_device_disconnected');
        }
      );
    } catch (micErr: any) {
      // Allow text-based conversation fallback even if microphone is missing/denied
      this.patchAudioState({
        voiceInputAvailable: false,
        sttStatusMessage: 'Microphone unavailable or denied. You can continue using text input below.',
        errorMessage: 'Microphone access denied or unavailable. Text fallback is active.'
      });
    }

    this.updateCapabilitiesStatus();

    const conn = connectivityService.getState();
    if (this.speechRecognition.isSupported() && conn.isOnline) {
      this.speechRecognition.start(language, {
        onTranscriptUpdate: (interim, finalSoFar) => {
          const st = this.masterState;
          if (
            st === 'LISTENING' ||
            st === 'SPEECH_DETECTED' ||
            st === 'WAITING_FOR_CONFIRMATION' ||
            st === 'WAITING_FOR_CLARIFICATION'
          ) {
            this.callbacks.onTranscriptUpdate(interim, finalSoFar);
          }
        },
        onFinalizingTranscript: () => {
          if (this.vadDecayTimer) {
            window.clearTimeout(this.vadDecayTimer);
            this.vadDecayTimer = null;
          }
          if (this.masterState === 'SPEECH_DETECTED' || this.masterState === 'LISTENING') {
            this.transitionState('FINALIZING_TRANSCRIPT', 'silence_threshold_reached');
          }
        },
        onTurnComplete: async (fullText, confidence) => {
          if (typeof confidence === 'number' && confidence > 0 && confidence < 0.52) {
            this.patchAudioState({
              sttStatusMessage: `Low speech confidence (${Math.round(confidence * 100)}%). Use "Correct transcript" if needed.`
            });
          } else {
            this.patchAudioState({ sttStatusMessage: null });
          }
          await this.handleFarmerInput(fullText);
        },
        onError: (errMsg, isFatal) => {
          if (isFatal) {
            this.transitionState('ERROR', `stt_fatal: ${errMsg}`);
            this.patchAudioState({ errorMessage: errMsg, voiceInputAvailable: false });
          } else {
            this.patchAudioState({ sttStatusMessage: errMsg });
          }
        },
        onStateChange: (subState) => {
          if (
            this.masterState === 'LISTENING' ||
            this.masterState === 'SPEECH_DETECTED' ||
            this.masterState === 'WAITING_FOR_CONFIRMATION' ||
            this.masterState === 'WAITING_FOR_CLARIFICATION'
          ) {
            this.patchAudioState({
              stateLabel: subState === 'transcribing' ? 'transcribing' : this.currentAudioState.stateLabel
            });
          }
        }
      });
    }

    if (conn.isOnline) {
      this.transitionState('LISTENING', 'audio_pipeline_ready');
    } else {
      this.transitionState('OFFLINE', 'started_offline_local_mode');
    }
  }

  public async handleFarmerInput(text: string): Promise<void> {
    if (
      this.isProcessingTurn ||
      this.masterState === 'PROCESSING' ||
      this.masterState === 'UNDERSTANDING' ||
      this.masterState === 'EXECUTING' ||
      this.masterState === 'SPEAKING'
    ) {
      console.warn('[VoiceConversationManager] Ignored overlapping input during active turn.');
      return;
    }

    this.isProcessingTurn = true;
    this.transitionState('PROCESSING', 'farmer_input_received');
    this.audioManager.setMicrophoneEnabled(false);
    this.speechRecognition.pauseRecognition('processing_turn');
    this.callbacks.onTranscriptUpdate('', '');

    try {
      this.transitionState('UNDERSTANDING', 'analyzing_intent_and_context');
      await this.callbacks.onTurnFinalized(text);
    } finally {
      this.isProcessingTurn = false;
    }
  }

  public speakResponse(
    text: string,
    nextListeningState: 'LISTENING' | 'WAITING_FOR_CONFIRMATION' | 'WAITING_FOR_CLARIFICATION' = 'LISTENING'
  ): void {
    const conn = connectivityService.getState();

    // Mute hardware mic and abort STT BEFORE speaking
    this.audioManager.setMicrophoneEnabled(false);
    this.speechRecognition.pauseRecognition('assistant_about_to_speak');
    this.speechRecognition.registerAssistantResponse(text);

    // Pre-emptively enter EXECUTING so UI doesn't stay stuck on UNDERSTANDING
    if (this.masterState === 'UNDERSTANDING' || this.masterState === 'EXECUTING') {
      this.transitionState('EXECUTING', 'preparing_tts_response');
    }

    this.speechSynthesis.speak(text, this.currentLanguage, {
      isOnline: conn.isOnline,
      onStart: () => {
        // Only transition to SPEAKING when actual audio playback has begun
        this.transitionState('SPEAKING', 'real_tts_playback_started');
        this.audioManager.setMicrophoneEnabled(false);
      },
      onEnd: () => {
        this.transitionState('AUDIO_SETTLING', 'tts_finished_settling');
        if (this.settlingTimer) {
          window.clearTimeout(this.settlingTimer);
          this.settlingTimer = null;
        }
        this.settlingTimer = window.setTimeout(() => {
          if (!this.isSessionActive) return;
          const onlineNow = connectivityService.getState().isOnline;
          const targetNext = onlineNow
            ? nextListeningState
            : nextListeningState === 'LISTENING'
            ? 'OFFLINE'
            : nextListeningState;
          if (!this.isMuted && onlineNow) {
            this.audioManager.setMicrophoneEnabled(true);
            this.transitionState(targetNext, 'audio_settled_auto_resume');
            if (this.speechRecognition.isSupported()) {
              this.speechRecognition.resumeRecognition('audio_settled');
            }
          } else {
            this.transitionState(
              targetNext,
              onlineNow ? 'audio_settled_staying_muted' : 'audio_settled_offline'
            );
          }
        }, 420);
      },
      onInterrupted: () => {
        if (this.settlingTimer) {
          window.clearTimeout(this.settlingTimer);
          this.settlingTimer = null;
        }
        const targetNext = connectivityService.getState().isOnline ? nextListeningState : 'OFFLINE';
        if (this.isSessionActive) {
          this.transitionState('INTERRUPTED', 'tts_interrupted');
          setTimeout(() => {
            if (!this.isSessionActive) return;
            if (!this.isMuted && targetNext !== 'OFFLINE') {
              this.audioManager.setMicrophoneEnabled(true);
              this.transitionState(targetNext, 'interrupted_then_resumed');
              if (this.speechRecognition.isSupported() && connectivityService.getState().isOnline) {
                this.speechRecognition.resumeRecognition('interrupted');
              }
            } else {
              this.transitionState(targetNext, 'interrupted_then_settled');
            }
          }, 250);
        }
      },
      onError: (errMsg) => {
        // TTS failed — still return cleanly so conversation can continue via text
        const targetNext = connectivityService.getState().isOnline ? nextListeningState : 'OFFLINE';
        this.patchAudioState({ ttsStatusMessage: errMsg, voiceOutputAvailable: false });
        if (this.isSessionActive) {
          if (targetNext !== 'OFFLINE' && !this.isMuted) {
            this.audioManager.setMicrophoneEnabled(true);
            this.transitionState(targetNext, 'tts_error_fallthrough');
            if (this.speechRecognition.isSupported() && connectivityService.getState().isOnline) {
              this.speechRecognition.resumeRecognition('tts_error_fallthrough');
            }
          } else {
            this.transitionState(targetNext, 'tts_error_offline_fallthrough');
          }
        }
      }
    });
  }

  public stopSpeaking(): void {
    if (this.settlingTimer) {
      window.clearTimeout(this.settlingTimer);
      this.settlingTimer = null;
    }
    this.patchAudioState({ isSpeechPaused: false });
    const wasSpeaking = this.speechSynthesis.isSpeaking();
    this.speechSynthesis.cancel();
    // onInterrupted handles transition -> INTERRUPTED -> LISTENING when wasSpeaking was true
    if (!wasSpeaking && this.isSessionActive) {
      const targetNext = connectivityService.getState().isOnline ? 'LISTENING' : 'OFFLINE';
      if (!this.isMuted && targetNext === 'LISTENING') {
        this.audioManager.setMicrophoneEnabled(true);
        this.transitionState('LISTENING', 'manual_stop_speaking');
        this.speechRecognition.resumeRecognition('manual_stop_speaking');
      } else {
        this.transitionState(targetNext, 'manual_stop_speaking_settled');
      }
    }
  }

  public togglePauseSpeaking(): boolean {
    if (!this.speechSynthesis.isSpeaking()) return false;
    if (this.speechSynthesis.isPaused()) {
      this.speechSynthesis.resume();
      this.patchAudioState({ isSpeechPaused: false, ttsStatus: 'Speaking' });
      return false;
    }
    this.speechSynthesis.pause();
    this.patchAudioState({ isSpeechPaused: true, ttsStatus: 'Speech paused' });
    return true;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.audioManager.setMicrophoneEnabled(false);
      this.speechRecognition.pauseRecognition('user_muted');
      this.patchAudioState({ isMuted: true, stateLabel: 'muted' });
    } else {
      this.audioManager.setMicrophoneEnabled(true);
      this.patchAudioState({ isMuted: false });
      if (
        this.masterState === 'LISTENING' ||
        this.masterState === 'WAITING_FOR_CONFIRMATION' ||
        this.masterState === 'WAITING_FOR_CLARIFICATION'
      ) {
        this.speechRecognition.resumeRecognition('user_unmuted');
      }
    }
    return this.isMuted;
  }

  /**
   * Recover safely from ERROR state without requiring a page refresh.
   */
  public async recoverFromError(): Promise<void> {
    this.patchAudioState({ errorMessage: null });
    this.speechSynthesis.resetOnlineCircuit();
    voiceStateMachine.forceReset('user_or_auto_error_recovery');
    await this.startSession(this.currentLanguage);
  }

  public endSession(): void {
    if (this.settlingTimer) {
      window.clearTimeout(this.settlingTimer);
      this.settlingTimer = null;
    }
    if (this.vadDecayTimer) {
      window.clearTimeout(this.vadDecayTimer);
      this.vadDecayTimer = null;
    }
    this.isSessionActive = false;
    this.isProcessingTurn = false;
    this.isMuted = false;
    this.audioManager.stop();
    this.speechRecognition.stop();
    this.speechSynthesis.cancel();
    this.transitionState('IDLE', 'session_ended');
  }
}
