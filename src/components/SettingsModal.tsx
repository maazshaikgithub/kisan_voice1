import React, { useEffect, useState } from 'react';
import {
  X,
  Settings,
  Shield,
  Volume2,
  CheckCircle2,
  Play
} from 'lucide-react';
import { LanguageCode } from '../types';

interface SettingsModalProps {
  language: LanguageCode;
  onTestSpeakers: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  language: _language,
  onTestSpeakers,
  onClose
}) => {
  const [testPlayed, setTestPlayed] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<{
    externalTtsKeyStatus: string;
    storageMode: string;
    persistent: boolean;
    databaseUrlConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    fetch('/api/storage/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServiceStatus(data);
      })
      .catch(() => {});
  }, []);

  const handleTest = () => {
    onTestSpeakers();
    setTestPlayed(true);
    setTimeout(() => setTestPlayed(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Settings className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-emerald-950 font-serif">
                Settings & Farmer Privacy
              </h2>
              <p className="text-xs text-stone-600">
                Audio permissions, speaker verification and system info
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* Speaker Sound Test Card */}
          <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
                <Volume2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-emerald-950 text-sm">Speaker & Audio Output Test</h3>
                <p className="text-stone-600">
                  Verify that sound plays clearly through your device speakers or headphones.
                </p>
              </div>
            </div>
            <button
              onClick={handleTest}
              className={`px-3.5 py-2 rounded-xl font-bold text-xs shadow-xs transition flex items-center gap-1.5 shrink-0 ${
                testPlayed
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-800 hover:bg-emerald-900 text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{testPlayed ? 'Playing...' : 'Test Speakers'}</span>
            </button>
          </div>

          {/* Privacy Guarantee Box */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h3 className="font-bold text-emerald-950 flex items-center gap-1.5 text-sm">
              <Shield className="w-4 h-4 text-emerald-700" />
              Farmer Privacy Commitment
            </h3>
            <p className="text-stone-700 leading-relaxed">
              Kisan Voice is built with strict privacy standards for agricultural communities:
            </p>
            <ul className="space-y-1.5 text-stone-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>No Continuous Surveillance:</strong> Microphone access only activates when you explicitly tap Start Conversation.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>Clean Session Termination:</strong> Ending a conversation immediately releases and shuts down all audio tracks.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>Zero Audio Recording Storage:</strong> Raw voice audio is never stored on servers or sold to third parties.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>Offline Processing:</strong> In offline mode, no data leaves your mobile device.</span>
              </li>
            </ul>
          </div>

          {/* Technical Diagnostics */}
          <div className="space-y-2">
            <h3 className="font-bold text-emerald-950 text-sm">System Diagnostics</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Web Audio VAD:</span>
                <span className="font-bold text-emerald-800">Supported (24-band AnalyserNode)</span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Speech Output:</span>
                <span className="font-bold text-emerald-800">Browser SpeechSynthesis + /api/tts</span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Optional External TTS Key:</span>
                <span className={`font-bold ${serviceStatus?.externalTtsKeyStatus === 'CONFIGURED' ? 'text-emerald-800' : 'text-amber-700'}`}>
                  {serviceStatus?.externalTtsKeyStatus || 'KEY NOT SET'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Client Offline DB:</span>
                <span className="font-bold text-emerald-800">IndexedDB (Dexie.js) + SW</span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Backend Storage Mode:</span>
                <span className={`font-bold ${serviceStatus?.persistent === false ? 'text-amber-700' : 'text-emerald-800'}`}>
                  {serviceStatus
                    ? serviceStatus.persistent
                      ? 'Local Persistent JSON'
                      : 'Ephemeral /tmp (DATABASE_URL: KEY NOT SET)'
                    : 'Local JSON / Offline IndexedDB'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">Knowledge Engine:</span>
                <span className="font-bold text-emerald-800">ICAR / ANGRAU Grounded</span>
              </div>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
            <strong>Agricultural Disclaimer:</strong> Kisan Voice provides advisories based on certified government research institutions. In case of severe pest outbreaks or chemical safety queries, always consult your local Agricultural Extension Officer or KVK scientist.
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#f7faf5] border-t border-emerald-900/10 p-3 px-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg font-bold text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
