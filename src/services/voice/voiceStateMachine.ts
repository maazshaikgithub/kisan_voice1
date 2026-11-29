/**
 * Kisan Voice — 17-State Voice State Machine
 *
 * Single authoritative state manager for the entire voice pipeline.
 * All state transitions MUST go through this machine.
 *
 * States:
 *  IDLE               — session not started / fully stopped
 *  INITIALIZING_AUDIO — requesting mic permission, warming AudioContext
 *  AUDIO_INITIALIZATION — alias kept for backward compat
 *  LISTENING          — actively capturing farmer speech
 *  SPEECH_DETECTED    — VAD confirmed voice energy above threshold
 *  FINALIZING_TRANSCRIPT — silence threshold crossed, waiting for final STT result
 *  PROCESSING         — farmer input received, beginning intent analysis
 *  UNDERSTANDING      — NLU engine running
 *  EXECUTING          — farm action being executed (save/query/sync)
 *  WAITING_FOR_CLARIFICATION — engine asked clarifying question
 *  WAITING_FOR_CONFIRMATION  — engine awaiting yes/no confirm
 *  SPEAKING           — TTS actively outputting audio
 *  AUDIO_SETTLING     — brief post-TTS buffer before re-enabling mic
 *  OFFLINE            — no internet; voice input blocked; local features only
 *  SYNCING            — offline data being flushed to server
 *  INTERRUPTED        — barge-in detected mid-TTS
 *  ERROR              — unrecoverable error; requires user action to reset
 */

import { MasterConversationState, ConversationState } from '../../types';

export type VSMListener = (state: MasterConversationState, prev: MasterConversationState, reason: string) => void;

// Valid transitions map (from -> Set<to>)
const VALID_TRANSITIONS: Partial<Record<MasterConversationState, MasterConversationState[]>> = {
  IDLE: ['INITIALIZING_AUDIO', 'AUDIO_INITIALIZATION', 'OFFLINE', 'ERROR'],
  INITIALIZING_AUDIO: ['LISTENING', 'OFFLINE', 'ERROR', 'IDLE'],
  AUDIO_INITIALIZATION: ['LISTENING', 'OFFLINE', 'ERROR', 'IDLE'],
  LISTENING: ['SPEECH_DETECTED', 'FINALIZING_TRANSCRIPT', 'PROCESSING', 'OFFLINE', 'INTERRUPTED', 'ERROR', 'IDLE', 'WAITING_FOR_CLARIFICATION', 'WAITING_FOR_CONFIRMATION'],
  SPEECH_DETECTED: ['LISTENING', 'FINALIZING_TRANSCRIPT', 'INTERRUPTED', 'ERROR'],
  FINALIZING_TRANSCRIPT: ['PROCESSING', 'LISTENING', 'ERROR'],
  PROCESSING: ['UNDERSTANDING', 'EXECUTING', 'SPEAKING', 'ERROR', 'LISTENING', 'WAITING_FOR_CLARIFICATION', 'WAITING_FOR_CONFIRMATION'],
  UNDERSTANDING: ['EXECUTING', 'SPEAKING', 'WAITING_FOR_CLARIFICATION', 'WAITING_FOR_CONFIRMATION', 'ERROR', 'LISTENING', 'OFFLINE'],
  EXECUTING: ['SPEAKING', 'WAITING_FOR_CLARIFICATION', 'WAITING_FOR_CONFIRMATION', 'SYNCING', 'ERROR', 'LISTENING', 'OFFLINE'],
  WAITING_FOR_CLARIFICATION: ['LISTENING', 'PROCESSING', 'SPEAKING', 'ERROR', 'IDLE', 'OFFLINE'],
  WAITING_FOR_CONFIRMATION: ['LISTENING', 'EXECUTING', 'SPEAKING', 'ERROR', 'IDLE', 'OFFLINE'],
  SPEAKING: ['AUDIO_SETTLING', 'LISTENING', 'INTERRUPTED', 'ERROR', 'IDLE'],
  AUDIO_SETTLING: ['LISTENING', 'WAITING_FOR_CLARIFICATION', 'WAITING_FOR_CONFIRMATION', 'OFFLINE', 'IDLE', 'ERROR'],
  OFFLINE: ['LISTENING', 'PROCESSING', 'UNDERSTANDING', 'EXECUTING', 'IDLE', 'ERROR', 'INITIALIZING_AUDIO', 'AUDIO_INITIALIZATION'],
  SYNCING: ['LISTENING', 'OFFLINE', 'IDLE', 'ERROR', 'EXECUTING'],
  INTERRUPTED: ['LISTENING', 'OFFLINE', 'IDLE', 'ERROR'],
  ERROR: ['IDLE', 'LISTENING', 'INITIALIZING_AUDIO', 'AUDIO_INITIALIZATION'],
};

/** Maps each master state to its UI conversation label */
export function masterStateToLabel(state: MasterConversationState): ConversationState {
  switch (state) {
    case 'IDLE': return 'idle';
    case 'INITIALIZING_AUDIO':
    case 'AUDIO_INITIALIZATION': return 'initializing';
    case 'LISTENING': return 'listening';
    case 'SPEECH_DETECTED': return 'speech_detected';
    case 'FINALIZING_TRANSCRIPT': return 'transcribing';
    case 'PROCESSING': return 'processing';
    case 'UNDERSTANDING': return 'understanding';
    case 'EXECUTING': return 'executing';
    case 'WAITING_FOR_CLARIFICATION': return 'waiting_for_clarification';
    case 'WAITING_FOR_CONFIRMATION': return 'waiting_for_confirmation';
    case 'SPEAKING': return 'speaking';
    case 'AUDIO_SETTLING': return 'audio_settling';
    case 'OFFLINE': return 'offline_listening';
    case 'SYNCING': return 'synchronizing';
    case 'INTERRUPTED': return 'interrupted';
    case 'ERROR': return 'error';
    default: return 'idle';
  }
}

export class VoiceStateMachine {
  private state: MasterConversationState = 'IDLE';
  private listeners: VSMListener[] = [];

  public getState(): MasterConversationState {
    return this.state;
  }

  public getLabel(): ConversationState {
    return masterStateToLabel(this.state);
  }

  /**
   * Transition to a new state.
   * Validates the transition against the allowed map.
   * Returns true if transition was applied, false if skipped (already in state or invalid).
   */
  public transition(next: MasterConversationState, reason: string = ''): boolean {
    if (this.state === next) return false;

    const allowed = VALID_TRANSITIONS[this.state];
    if (allowed && !allowed.includes(next)) {
      console.warn(
        `[VoiceStateMachine] BLOCKED invalid transition ${this.state} -> ${next} (reason: "${reason}"). Allowed: [${allowed.join(', ')}]`
      );
      return false;
    }

    const prev = this.state;
    this.state = next;
    console.log(`[VoiceStateMachine] ✅ ${prev} -> ${next} | "${reason}"`);
    this.listeners.forEach((cb) => {
      try {
        cb(next, prev, reason);
      } catch (e) {}
    });
    return true;
  }

  /**
   * Force-override state without validation.
   * Use only for emergency reset or session teardown.
   */
  public forceReset(reason: string = 'emergency_reset'): void {
    const prev = this.state;
    this.state = 'IDLE';
    console.warn(`[VoiceStateMachine] FORCE RESET ${prev} -> IDLE | "${reason}"`);
    this.listeners.forEach((cb) => {
      try {
        cb('IDLE', prev, reason);
      } catch (e) {}
    });
  }

  public isListening(): boolean {
    return (
      this.state === 'LISTENING' ||
      this.state === 'SPEECH_DETECTED' ||
      this.state === 'WAITING_FOR_CLARIFICATION' ||
      this.state === 'WAITING_FOR_CONFIRMATION'
    );
  }

  public isProcessingTurn(): boolean {
    return (
      this.state === 'FINALIZING_TRANSCRIPT' ||
      this.state === 'PROCESSING' ||
      this.state === 'UNDERSTANDING' ||
      this.state === 'EXECUTING' ||
      this.state === 'SYNCING'
    );
  }

  public isSpeakingOrSettling(): boolean {
    return this.state === 'SPEAKING' || this.state === 'AUDIO_SETTLING';
  }

  public isOffline(): boolean {
    return this.state === 'OFFLINE';
  }

  public isError(): boolean {
    return this.state === 'ERROR';
  }

  public subscribe(listener: VSMListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
}

/** Global singleton shared by all voice services */
export const voiceStateMachine = new VoiceStateMachine();
