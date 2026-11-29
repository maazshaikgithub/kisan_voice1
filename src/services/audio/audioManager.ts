// Real-Time Audio Manager with VAD, Hardware Track Control, and Echo Cancellation
export class AudioManager {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private animationFrameId: number | null = null;
  private isRunning: boolean = false;
  private microphoneEnabled: boolean = true;

  // VAD thresholds
  private vadThreshold: number = 0.04; // RMS threshold
  private consecutiveSpeechFrames: number = 0;
  private speechDetectedCallback?: (level: number) => void;
  private audioLevelCallback?: (level: number) => void;
  private deviceDisconnectedCallback?: (reason: string) => void;
  private deviceChangeHandler: (() => void) | null = null;

  public async start(
    onAudioLevel: (level: number) => void,
    onSpeechDetected?: (level: number) => void,
    onDeviceDisconnected?: (reason: string) => void
  ): Promise<MediaStream> {
    if (this.isRunning && this.mediaStream) {
      this.setMicrophoneEnabled(true);
      return this.mediaStream;
    }

    this.audioLevelCallback = onAudioLevel;
    this.speechDetectedCallback = onSpeechDetected;
    this.deviceDisconnectedCallback = onDeviceDisconnected;
    this.microphoneEnabled = true;

    try {
      // Check browser support for audio constraints
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getSupportedConstraints) {
        const supported = navigator.mediaDevices.getSupportedConstraints();
        console.log('[AudioManager] Browser supported audio constraints:', {
          echoCancellation: !!supported.echoCancellation,
          noiseSuppression: !!supported.noiseSuppression,
          autoGainControl: !!supported.autoGainControl
        });
      }

      // Configure hardware constraints for acoustic echo protection
      const constraints: MediaStreamConstraints = {
        audio: {
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.mediaStream = stream;

      // Listen for hardware microphone disconnection
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (this.isRunning && this.deviceDisconnectedCallback) {
            console.warn('[AudioManager] Audio track ended unexpectedly (device disconnected).');
            this.deviceDisconnectedCallback('Microphone disconnected. Please reconnect or use text input.');
          }
        };
      });

      if (navigator.mediaDevices?.addEventListener) {
        this.deviceChangeHandler = async () => {
          if (!this.isRunning) return;
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const hasMic = devices.some((d) => d.kind === 'audioinput');
            if (!hasMic && this.deviceDisconnectedCallback) {
              this.deviceDisconnectedCallback('No microphone input device detected.');
            }
          } catch {}
        };
        navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeHandler);
      }

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioContext = new AudioCtx();

      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.6;

      this.sourceNode = this.audioContext.createMediaStreamSource(stream);
      this.sourceNode.connect(this.analyser);

      this.isRunning = true;
      this.processAudio();
      console.log('[AudioManager] Audio pipeline initialized with active echoCancellation.');
      return stream;
    } catch (err) {
      console.error('[AudioManager] Microphone access failed:', err);
      throw err;
    }
  }

  /**
   * Hardware Track Gate:
   * Enables or disables microphone capture at the hardware track level.
   * Completely silences microphone buffers during assistant speech.
   */
  public setMicrophoneEnabled(enabled: boolean): void {
    this.microphoneEnabled = enabled;
    if (this.mediaStream) {
      this.mediaStream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
      console.log(`[AudioManager] Microphone hardware tracks ${enabled ? 'ENABLED' : 'MUTED (playback protection)'}`);
    }
    if (!enabled && this.audioLevelCallback) {
      this.audioLevelCallback(0);
    }
  }

  public isMicrophoneEnabled(): boolean {
    return this.microphoneEnabled;
  }

  private processAudio = () => {
    if (!this.isRunning || !this.analyser) return;

    // If microphone is gated/muted during assistant speech, do not process VAD or levels
    if (!this.microphoneEnabled) {
      if (this.audioLevelCallback) {
        this.audioLevelCallback(0);
      }
      this.consecutiveSpeechFrames = 0;
      this.animationFrameId = requestAnimationFrame(this.processAudio);
      return;
    }

    const buffer = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteTimeDomainData(buffer);

    // Calculate RMS volume level
    let sumSquares = 0;
    for (let i = 0; i < buffer.length; i++) {
      const norm = (buffer[i] - 128) / 128; // Normalize to -1.0 to 1.0
      sumSquares += norm * norm;
    }
    const rms = Math.sqrt(sumSquares / buffer.length);
    const normalizedLevel = Math.min(100, Math.round(rms * 250));

    if (this.audioLevelCallback) {
      this.audioLevelCallback(normalizedLevel);
    }

    // Voice Activity Detection (VAD)
    if (rms > this.vadThreshold) {
      this.consecutiveSpeechFrames++;
      if (this.consecutiveSpeechFrames >= 2) {
        if (this.speechDetectedCallback) {
          this.speechDetectedCallback(normalizedLevel);
        }
      }
    } else {
      this.consecutiveSpeechFrames = Math.max(0, this.consecutiveSpeechFrames - 1);
    }

    this.animationFrameId = requestAnimationFrame(this.processAudio);
  };

  public stop(): void {
    this.isRunning = false;
    this.microphoneEnabled = false;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close();
      this.audioContext = null;
    }

    if (this.deviceChangeHandler && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeHandler);
      this.deviceChangeHandler = null;
    }

    if (this.audioLevelCallback) {
      this.audioLevelCallback(0);
    }
  }

  public getStream(): MediaStream | null {
    return this.mediaStream;
  }
}
