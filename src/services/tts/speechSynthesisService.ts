import { LanguageCode } from '../../types';
import { getLanguageInfo } from '../../data/languages';

export type TtsEngineStatus =
  | 'Online TTS available'
  | 'Local TTS available'
  | 'Browser speech available'
  | 'TTS provider unavailable'
  | 'Offline voice unavailable'
  | 'Speaking'
  | 'Speech completed'
  | 'Speech failed';

export class SpeechSynthesisService {
  private synth: SpeechSynthesis | null = null;
  private currentAudioElement: HTMLAudioElement | null = null;
  private sharedAudioElement: HTMLAudioElement | null = null;
  private audioContext: AudioContext | null = null;
  private isSpeakingActive: boolean = false;
  private isSpeechPaused: boolean = false;
  private queuedSegments: string[] = [];
  private currentLanguage: LanguageCode = 'en';
  private currentSegmentIndex: number = 0;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeFetchController: AbortController | null = null;
  private activeObjectUrl: string | null = null;
  private utteranceWatchdogId: ReturnType<typeof setTimeout> | null = null;
  private isAudioUnlocked: boolean = false;

  // Circuit breaker for /api/tts so failed endpoint is not called repeatedly
  private onlineCircuitOpenUntil: number = 0;
  private onlineConsecutiveFailures: number = 0;
  private currentStatus: TtsEngineStatus = 'Browser speech available';

  // Callbacks
  private onStartCallback?: () => void;
  private onEndCallback?: () => void;
  private onInterruptedCallback?: () => void;
  private onErrorCallback?: (errorMsg: string) => void;
  private onStatusChangeCallback?: (status: TtsEngineStatus) => void;

  constructor() {
    if (typeof window !== 'undefined') {
      if ('speechSynthesis' in window) {
        this.synth = window.speechSynthesis;
        // Warm up voices
        this.synth.getVoices();
        if (this.synth.onvoiceschanged !== undefined) {
          this.synth.onvoiceschanged = () => {
            const voices = this.synth?.getVoices() || [];
            console.log(`[Kisan Voice TTS] Browser voices loaded: ${voices.length} voices available`);
          };
        }
      }
    }
  }

  public isSupported(): boolean {
    return !!this.synth || typeof Audio !== 'undefined';
  }

  /**
   * Browser Autoplay Unlocker:
   * Called during a direct user activation (e.g. Start Conversation or tap).
   * Unlocks both AudioContext and HTML5 Audio permissions.
   */
  public async unlockAudio(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    console.log('[Kisan Voice Audio] Unlocking browser audio via user interaction...');
    try {
      // Trigger both Web Audio API and persistent HTMLAudioElement synchronously within user gesture
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      let resumePromise: Promise<void> | null = null;
      if (AudioCtx) {
        if (!this.audioContext || this.audioContext.state === 'closed') {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === 'suspended') {
          resumePromise = this.audioContext.resume();
        }
      }

      let audioUnlockPromise: Promise<void> | null = null;
      if (typeof Audio !== 'undefined') {
        if (!this.sharedAudioElement) {
          this.sharedAudioElement = new Audio();
          this.sharedAudioElement.setAttribute('playsinline', 'true');
          this.sharedAudioElement.preload = 'auto';
        }
        if (!this.isSpeakingActive) {
          this.sharedAudioElement.volume = 0.01;
          this.sharedAudioElement.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
          audioUnlockPromise = this.sharedAudioElement.play().then(() => {
            if (!this.isSpeakingActive && this.sharedAudioElement) {
              this.sharedAudioElement.pause();
              this.sharedAudioElement.volume = 1;
            }
          }).catch(() => {
            if (this.sharedAudioElement) this.sharedAudioElement.volume = 1;
          });
        }
      }

      if (resumePromise) await resumePromise.catch(() => {});
      if (audioUnlockPromise) await audioUnlockPromise;

      this.isAudioUnlocked = true;
      console.log('[Kisan Voice Audio] Audio output successfully unlocked for playback.');
      return true;
    } catch (err) {
      console.warn('[Kisan Voice Audio] Audio unlock notice:', err);
      return false;
    }
  }

  /**
   * Test Speakers:
   * Plays a clean, pleasant two-tone chime directly through the device speakers.
   */
  public async testSpeakers(): Promise<void> {
    await this.unlockAudio();
    if (!this.audioContext) return;

    try {
      const now = this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.15); // A5

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.45);
      console.log('[Kisan Voice Audio] Speaker test chime played successfully.');
    } catch (e) {
      console.error('[Kisan Voice Audio] Speaker test error:', e);
    }
  }

  /**
   * Get available browser voices for the language
   */
  public getAvailableVoicesForLanguage(language: LanguageCode): SpeechSynthesisVoice[] {
    if (!this.synth) return [];
    const allVoices = this.synth.getVoices();
    const langInfo = getLanguageInfo(language);
    const code = langInfo.code.toLowerCase();
    const speechCode = langInfo.speechCode.toLowerCase();

    // 1. Exact match e.g. 'te-IN' or 'hi-IN'
    const exact = allVoices.filter(
      (v) => v.lang.toLowerCase() === speechCode || v.lang.toLowerCase().replace('_', '-') === speechCode
    );
    if (exact.length > 0) return exact;

    // 2. Prefix match e.g. starts with 'te' or 'hi'
    const prefix = allVoices.filter((v) => v.lang.toLowerCase().startsWith(code));
    if (prefix.length > 0) return prefix;

    // 3. Name match e.g. 'Telugu' or 'Hindi' in voice name
    const byName = allVoices.filter(
      (v) => v.name.toLowerCase().includes(langInfo.name.toLowerCase()) ||
             v.name.toLowerCase().includes(langInfo.nativeName.toLowerCase())
    );
    return byName;
  }

  /**
   * Splits a long text into complete, natural sentences for sequential playback
   */
  private splitIntoSentences(text: string): string[] {
    if (!text || text.trim().length === 0) return [];

    const rawSegments = text.match(/[^.!?।\n]+[.!?।\n]*/g) || [text];
    const cleaned = rawSegments
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    return cleaned.length > 0 ? cleaned : [text];
  }

  public setStatusListener(cb: (status: TtsEngineStatus) => void): void {
    this.onStatusChangeCallback = cb;
  }

  public getStatus(): TtsEngineStatus {
    return this.currentStatus;
  }

  private setStatus(status: TtsEngineStatus): void {
    this.currentStatus = status;
    if (this.onStatusChangeCallback) {
      try {
        this.onStatusChangeCallback(status);
      } catch (e) {}
    }
  }

  public resetOnlineCircuit(): void {
    this.onlineCircuitOpenUntil = 0;
    this.onlineConsecutiveFailures = 0;
  }

  public isOnlineTtsAvailable(): boolean {
    return Date.now() >= this.onlineCircuitOpenUntil;
  }

  public hasLocalVoiceForLanguage(language: LanguageCode): boolean {
    return this.getAvailableVoicesForLanguage(language).length > 0;
  }

  public hasLocalInstalledVoiceForLanguage(language: LanguageCode): boolean {
    return this.getAvailableVoicesForLanguage(language).some((v) => v.localService);
  }

  public isLanguageSpeakable(language: LanguageCode, isOnline: boolean): boolean {
    if (isOnline && typeof Audio !== 'undefined' && this.isOnlineTtsAvailable()) return true;
    return this.hasLocalVoiceForLanguage(language);
  }

  public computeCapabilityStatus(language: LanguageCode, isOnline: boolean): TtsEngineStatus {
    if (isOnline && this.isOnlineTtsAvailable()) {
      return 'Online TTS available';
    }
    if (this.hasLocalInstalledVoiceForLanguage(language)) {
      return 'Local TTS available';
    }
    if (this.hasLocalVoiceForLanguage(language)) {
      return 'Browser speech available';
    }
    return isOnline ? 'TTS provider unavailable' : 'Offline voice unavailable';
  }

  /**
   * Main Speak Method:
   * Plays the complete response aloud without ever pretending Speaking if no voice is available.
   * Priority 1: Online Indic TTS (/api/tts) when online
   * Priority 2: Installed Browser SpeechSynthesis voice matching the language
   */
  public async speak(
    text: string,
    language: LanguageCode,
    options?: {
      onStart?: () => void;
      onEnd?: () => void;
      onInterrupted?: () => void;
      onError?: (error: string) => void;
      rate?: number;
      pitch?: number;
      isOnline?: boolean;
    }
  ): Promise<void> {
    console.log(`[Kisan Voice TTS] Request to speak in [${language}]: "${text.slice(0, 60)}..."`);

    if (!this.isAudioUnlocked) {
      await this.unlockAudio();
    }

    this.cancel();

    this.onStartCallback = options?.onStart;
    this.onEndCallback = options?.onEnd;
    this.onInterruptedCallback = options?.onInterrupted;
    this.onErrorCallback = options?.onError;
    this.currentLanguage = language;

    this.queuedSegments = this.splitIntoSentences(text);
    this.currentSegmentIndex = 0;
    this.isSpeechPaused = false;

    if (this.queuedSegments.length === 0) {
      if (this.onEndCallback) this.onEndCallback();
      return;
    }

    this.isSpeakingActive = true;
    this.playNextSegment(options?.rate || 0.95, options?.pitch || 1.0, options?.isOnline ?? true);
  }

  private async playNextSegment(rate: number, pitch: number, isOnline: boolean): Promise<void> {
    if (!this.isSpeakingActive) {
      return;
    }

    if (this.currentSegmentIndex >= this.queuedSegments.length) {
      console.log('[Kisan Voice TTS] All speech segments completed successfully.');
      this.isSpeakingActive = false;
      this.isSpeechPaused = false;
      this.queuedSegments = [];
      this.currentSegmentIndex = 0;
      this.setStatus('Speech completed');
      if (this.onEndCallback) this.onEndCallback();
      return;
    }

    const segmentText = this.queuedSegments[this.currentSegmentIndex];
    console.log(`[Kisan Voice TTS] Speaking segment ${this.currentSegmentIndex + 1}/${this.queuedSegments.length}: "${segmentText}"`);

    const matchingVoices = this.getAvailableVoicesForLanguage(this.currentLanguage);

    // PRIORITY 1 (Zero-Key Default when matching OS voice exists): Genuine Browser SpeechSynthesis voice
    if ((this.currentLanguage === 'en' && matchingVoices.length > 0) || (!isOnline && (matchingVoices.length > 0 || (this.currentLanguage === 'en' && this.synth)))) {
      const browserSuccess = this.tryPlayBrowserSpeechSynthesis(segmentText, this.currentLanguage, rate, pitch, isOnline);
      if (browserSuccess) {
        return;
      }
    }

    // PRIORITY 2: Online Indic TTS via /api/tts when online & circuit is closed (and optional fallback)
    if (isOnline && this.isOnlineTtsAvailable()) {
      const onlineSuccess = await this.tryPlayOnlineTTS(segmentText, this.currentLanguage, rate, isOnline);
      if (!this.isSpeakingActive) {
        return; // Cancelled mid-fetch/playback — do not fall through to browser speech
      }
      if (onlineSuccess) {
        return;
      }
    }

    if (!this.isSpeakingActive) return;

    // PRIORITY 3: Browser Native SpeechSynthesis voice fallback (including English when getVoices() was still loading)
    if (matchingVoices.length > 0 || (this.currentLanguage === 'en' && this.synth)) {
      const browserSuccess = this.tryPlayBrowserSpeechSynthesis(segmentText, this.currentLanguage, rate, pitch, isOnline);
      if (browserSuccess) {
        return;
      }
    }

    // Never pretend audio played when no TTS engine/voice is available
    console.warn(`[Kisan Voice TTS] No audio voice installed or reachable for "${this.currentLanguage}". Surfacing text notice.`);
    this.isSpeakingActive = false;
    this.queuedSegments = [];
    this.currentSegmentIndex = 0;
    const langName = getLanguageInfo(this.currentLanguage).name;
    this.setStatus(isOnline ? 'TTS provider unavailable' : 'Offline voice unavailable');
    if (this.onErrorCallback) {
      this.onErrorCallback(
        isOnline
          ? `Online TTS unavailable and no ${langName} browser voice installed. Response is shown in chat text.`
          : `No offline ${langName} TTS voice installed on this device. Response is shown in chat text.`
      );
    }
    if (this.onEndCallback) {
      this.onEndCallback();
    }
  }

  /**
   * Try playing online high-fidelity speech from /api/tts with AbortController request cancellation,
   * HTTP error classification, timeout, and circuit breaker
   */
  private async tryPlayOnlineTTS(text: string, language: LanguageCode, rate: number, isOnline: boolean): Promise<boolean> {
    if (typeof Audio === 'undefined' || !this.isOnlineTtsAvailable() || !this.isSpeakingActive) {
      return false;
    }

    const encodedText = encodeURIComponent(text);
    const url = `/api/tts?text=${encodedText}&lang=${language}`;
    let audioSrc = url;

    // Step 1: Fetch with AbortController cancellation & error classification when fetch + URL.createObjectURL are available
    if (typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const controller = new AbortController();
      this.activeFetchController = controller;
      const fetchTimeout = window.setTimeout(() => controller.abort(), 5000);

      try {
        const res = await fetch(url, { signal: controller.signal });
        window.clearTimeout(fetchTimeout);
        if (this.activeFetchController === controller) {
          this.activeFetchController = null;
        }

        if (!this.isSpeakingActive) {
          return false;
        }

        if (!res.ok) {
          let errBody: any = null;
          try {
            errBody = await res.json();
          } catch {}
          if (errBody?.error === 'TTS_CIRCUIT_OPEN' && errBody?.retryAfterMs) {
            this.onlineCircuitOpenUntil = Date.now() + Math.min(60000, Number(errBody.retryAfterMs));
          } else if (res.status >= 500) {
            this.recordOnlineFailure(errBody?.classification || `HTTP ${res.status}`);
          }
          console.warn(`[Kisan Voice TTS] Online TTS HTTP ${res.status} (${errBody?.classification || errBody?.error || 'unavailable'}), switching to local/browser voice.`);
          return false;
        }

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('audio')) {
          this.recordOnlineFailure(`Invalid content-type: ${contentType}`);
          return false;
        }

        const blob = await res.blob();
        if (!this.isSpeakingActive || blob.size < 200) {
          return false;
        }
        audioSrc = URL.createObjectURL(blob);
        this.activeObjectUrl = audioSrc;
      } catch (err: any) {
        window.clearTimeout(fetchTimeout);
        if (this.activeFetchController === controller) {
          this.activeFetchController = null;
        }
        if (err?.name === 'AbortError') {
          if (!this.isSpeakingActive) {
            return false; // Explicitly cancelled by user/barge-in
          }
          this.recordOnlineFailure('Online TTS request timed out');
          return false;
        }
        this.recordOnlineFailure(err?.message || 'Online TTS network fetch failed');
        return false;
      }
    }

    if (!this.isSpeakingActive) {
      if (this.activeObjectUrl) {
        try { URL.revokeObjectURL(this.activeObjectUrl); } catch {}
        this.activeObjectUrl = null;
      }
      return false;
    }

    // Step 2: Play fetched audio buffer through persistent unlocked HTML5 Audio element (critical for iOS/Android autoplay)
    return new Promise((resolve) => {
      const audio = this.sharedAudioElement || new Audio();
      audio.setAttribute('playsinline', 'true');
      audio.preload = 'auto';
      audio.volume = 1;
      audio.src = audioSrc;
      this.currentAudioElement = audio;

      let settled = false;
      const playTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          this.recordOnlineFailure('Audio playback timed out');
          resolve(false);
        }
      }, 6500);

      const cleanup = () => {
        clearTimeout(playTimeout);
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        if (this.currentAudioElement === audio) {
          this.currentAudioElement = null;
        }
        if (this.activeObjectUrl && audioSrc === this.activeObjectUrl) {
          try { URL.revokeObjectURL(this.activeObjectUrl); } catch {}
          this.activeObjectUrl = null;
        }
      };

      audio.onplay = () => {
        clearTimeout(playTimeout);
        this.onlineConsecutiveFailures = 0;
        this.setStatus('Speaking');
        console.log('[Kisan Voice TTS] Online audio playback started.');
        if (this.currentSegmentIndex === 0 && this.onStartCallback) {
          this.onStartCallback();
        }
      };

      audio.onended = () => {
        if (settled) return;
        settled = true;
        cleanup();
        console.log('[Kisan Voice TTS] Online audio segment finished.');
        this.currentSegmentIndex++;
        this.playNextSegment(rate, 1.0, isOnline);
        resolve(true);
      };

      audio.onerror = (e) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (this.isSpeakingActive) {
          this.recordOnlineFailure('Online TTS audio decode error');
          console.warn('[Kisan Voice TTS] Online TTS playback error, switching to local voice check:', e);
        }
        resolve(false);
      };

      audio.play().catch((err) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (this.isSpeakingActive) {
          this.recordOnlineFailure(err?.message || 'audio.play() prevented');
          console.warn('[Kisan Voice TTS] Online audio.play() prevented:', err.message);
        }
        resolve(false);
      });
    });
  }

  private recordOnlineFailure(reason: string): void {
    this.onlineConsecutiveFailures += 1;
    if (this.onlineConsecutiveFailures >= 2) {
      // Open circuit for 30s so we don't spam failed /api/tts requests
      this.onlineCircuitOpenUntil = Date.now() + 30000;
      console.warn(`[Kisan Voice TTS] Online TTS circuit opened for 30s (${reason}).`);
    }
  }

  private clearUtteranceTimers(): void {
    if (this.utteranceWatchdogId !== null) {
      clearTimeout(this.utteranceWatchdogId);
      this.utteranceWatchdogId = null;
    }
  }

  /**
   * Try playing through browser SpeechSynthesis
   */
  private tryPlayBrowserSpeechSynthesis(text: string, language: LanguageCode, rate: number, pitch: number, isOnline: boolean): boolean {
    if (!this.synth) {
      return false;
    }

    try {
      this.clearUtteranceTimers();
      const utterance = new SpeechSynthesisUtterance(text);
      const langInfo = getLanguageInfo(language);
      utterance.lang = langInfo.speechCode;
      utterance.rate = rate;
      utterance.pitch = pitch;

      const matchingVoices = this.getAvailableVoicesForLanguage(language);
      if (matchingVoices.length > 0) {
        const preferred = matchingVoices.find((v) => !v.localService || v.name.includes('Natural') || v.name.includes('Google'));
        utterance.voice = preferred || matchingVoices[0];
        console.log(`[Kisan Voice TTS] Browser voice selected: "${utterance.voice.name}" (${utterance.voice.lang})`);
      }

      this.activeUtterance = utterance;
      let finished = false;

      const startDeadlineMs = 3500;
      const maxDurationMs = Math.max(12000, text.length * 160);
      this.utteranceWatchdogId = setTimeout(() => {
        if (finished || !this.isSpeakingActive) return;
        finished = true;
        this.clearUtteranceTimers();
        this.activeUtterance = null;
        console.warn('[Kisan Voice TTS] Browser SpeechSynthesis start watchdog timeout — advancing cleanly.');
        try { this.synth?.cancel(); } catch {}
        this.currentSegmentIndex++;
        this.playNextSegment(rate, pitch, isOnline);
      }, startDeadlineMs);

      utterance.onstart = () => {
        if (finished || !this.isSpeakingActive) return;
        this.clearUtteranceTimers();
        this.utteranceWatchdogId = setTimeout(() => {
          if (finished || !this.isSpeakingActive) return;
          finished = true;
          this.clearUtteranceTimers();
          this.activeUtterance = null;
          console.warn('[Kisan Voice TTS] Browser SpeechSynthesis max duration reached — advancing cleanly.');
          try { this.synth?.cancel(); } catch {}
          this.currentSegmentIndex++;
          this.playNextSegment(rate, pitch, isOnline);
        }, maxDurationMs);

        this.setStatus('Speaking');
        console.log('[Kisan Voice TTS] Browser SpeechSynthesis started.');
        if (this.currentSegmentIndex === 0 && this.onStartCallback) {
          this.onStartCallback();
        }
      };

      utterance.onend = () => {
        if (finished) return;
        finished = true;
        this.clearUtteranceTimers();
        this.activeUtterance = null;
        console.log('[Kisan Voice TTS] Browser SpeechSynthesis finished segment.');
        this.currentSegmentIndex++;
        this.playNextSegment(rate, pitch, isOnline);
      };

      utterance.onerror = (event) => {
        if (finished) return;
        finished = true;
        this.clearUtteranceTimers();
        this.activeUtterance = null;
        if (event.error === 'canceled' || event.error === 'interrupted') {
          console.log('[Kisan Voice TTS] Utterance was interrupted or canceled.');
          return;
        }
        this.setStatus('Speech failed');
        console.warn('[Kisan Voice TTS] Utterance error:', event.error);
        this.currentSegmentIndex++;
        this.playNextSegment(rate, pitch, isOnline);
      };

      this.synth.speak(utterance);
      return true;
    } catch (err) {
      this.clearUtteranceTimers();
      console.error('[Kisan Voice TTS] SpeechSynthesis exception:', err);
      return false;
    }
  }

  /**
   * Barge-In Interruption:
   * Instantly stops audio playback from both HTML5 Audio and SpeechSynthesis.
   */
  public cancel(): void {
    const wasSpeaking = this.isSpeakingActive;
    this.isSpeakingActive = false;
    this.isSpeechPaused = false;
    this.queuedSegments = [];
    this.currentSegmentIndex = 0;
    this.clearUtteranceTimers();

    // 0. Abort any in-flight /api/tts HTTP request
    if (this.activeFetchController) {
      try {
        this.activeFetchController.abort();
      } catch (e) {}
      this.activeFetchController = null;
    }

    if (this.activeObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch (e) {}
      this.activeObjectUrl = null;
    }

    // 1. Stop HTML5 Audio without firing spurious onerror on shared element
    if (this.currentAudioElement) {
      try {
        this.currentAudioElement.onplay = null;
        this.currentAudioElement.onended = null;
        this.currentAudioElement.onerror = null;
        this.currentAudioElement.pause();
        this.currentAudioElement.currentTime = 0;
        this.currentAudioElement.removeAttribute('src');
      } catch (e) {}
      this.currentAudioElement = null;
    }

    // 2. Stop Browser SpeechSynthesis
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch (e) {}
      this.activeUtterance = null;
    }

    if (wasSpeaking) {
      console.log('[Kisan Voice TTS] Playback cancelled/interrupted.');
      if (this.onInterruptedCallback) {
        this.onInterruptedCallback();
      }
    }
  }

  public pause(): void {
    if (!this.isSpeaking()) return;
    this.isSpeechPaused = true;
    if (this.currentAudioElement && !this.currentAudioElement.paused) {
      try { this.currentAudioElement.pause(); } catch {}
    }
    if (this.synth && this.synth.speaking) {
      try { this.synth.pause(); } catch {}
    }
  }

  public resume(): void {
    if (!this.isSpeechPaused) return;
    this.isSpeechPaused = false;
    if (this.currentAudioElement && this.currentAudioElement.paused) {
      this.currentAudioElement.play().catch(() => {});
    }
    if (this.synth && this.synth.paused) {
      try { this.synth.resume(); } catch {}
    }
  }

  public isPaused(): boolean {
    return this.isSpeechPaused;
  }

  public isSpeaking(): boolean {
    return this.isSpeakingActive || (this.synth ? this.synth.speaking : false) || (this.currentAudioElement ? !this.currentAudioElement.paused : false);
  }
}
