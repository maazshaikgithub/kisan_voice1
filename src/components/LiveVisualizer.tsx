import React from 'react';

interface LiveVisualizerProps {
  audioLevel: number; // 0 to 100 from real Web Audio API AnalyserNode
  isListening: boolean;
  isSpeaking: boolean;
  speechDetected: boolean;
  isMuted?: boolean;
}

export const LiveVisualizer: React.FC<LiveVisualizerProps> = ({
  audioLevel,
  isListening,
  isSpeaking,
  speechDetected,
  isMuted = false
}) => {
  // Generate 24 animated visualizer bars
  const bars = Array.from({ length: 24 }).map((_, index) => {
    // Symmetrical bell-curve distribution multiplier around center
    const distFromCenter = Math.abs(index - 11.5) / 11.5;
    const factor = Math.cos(distFromCenter * (Math.PI / 2.3));

    let heightPercent = 15; // default base height

    if (isMuted) {
      heightPercent = 8;
    } else if (isSpeaking) {
      // Dynamic pulsating wave when assistant speaks
      const time = Date.now() / 200;
      const wave = Math.sin(time + index * 0.4) * 0.5 + 0.5;
      heightPercent = Math.max(15, Math.round(wave * 75 * factor));
    } else if (isListening) {
      // Driven directly by real microphone audio level
      const dynamicBoost = audioLevel * 1.2;
      const jitter = (index % 3 === 0 ? 1.15 : 0.85);
      heightPercent = Math.min(100, Math.max(12, Math.round(dynamicBoost * factor * jitter)));
    }

    return heightPercent;
  });

  return (
    <div className="relative flex flex-col items-center justify-center p-6 w-full max-w-md mx-auto">
      {/* Background glowing aura */}
      <div
        className={`absolute inset-0 rounded-full blur-3xl transition-opacity duration-300 pointer-events-none ${
          isSpeaking
            ? 'bg-amber-400/25 opacity-100 scale-110'
            : speechDetected
            ? 'bg-emerald-500/35 opacity-100 scale-125'
            : isListening
            ? 'bg-emerald-400/15 opacity-80'
            : 'bg-stone-300/10 opacity-30'
        }`}
      />

      {/* Visualizer bars container */}
      <div className="relative z-10 flex items-center justify-center gap-1.5 h-28 w-full px-4">
        {bars.map((height, i) => (
          <div
            key={i}
            style={{
              height: `${height}%`,
              transition: isSpeaking ? 'height 0.12s ease-in-out' : 'height 0.08s ease-out'
            }}
            className={`w-2 rounded-full transition-colors duration-150 ${
              isMuted
                ? 'bg-stone-300'
                : isSpeaking
                ? 'bg-gradient-to-t from-amber-600 via-amber-400 to-yellow-300 shadow-sm'
                : speechDetected
                ? 'bg-gradient-to-t from-emerald-700 via-emerald-500 to-emerald-300 shadow-sm'
                : 'bg-emerald-800/40'
            }`}
          />
        ))}
      </div>

      {/* Visual audio pulse ring */}
      <div className="mt-3 flex items-center gap-2">
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            isMuted
              ? 'bg-stone-400'
              : isSpeaking
              ? 'bg-amber-500 animate-pulse'
              : speechDetected
              ? 'bg-emerald-500 animate-ping'
              : isListening
              ? 'bg-emerald-600 animate-pulse'
              : 'bg-stone-400'
          }`}
        />
        <span className="text-xs font-semibold tracking-wide uppercase text-stone-600">
          {isMuted
            ? 'Microphone Muted'
            : isSpeaking
            ? 'Assistant Speaking (Barge-in Active)'
            : speechDetected
            ? 'Speech Detected — Listening'
            : isListening
            ? 'Listening for Farmer Speech'
            : 'Idle'}
        </span>
      </div>
    </div>
  );
};
