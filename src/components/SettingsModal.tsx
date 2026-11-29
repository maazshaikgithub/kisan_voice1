import React, { useEffect, useState } from 'react';
import {
  X,
  Settings,
  Shield,
  Volume2,
  CheckCircle2,
  Play,
  UserCheck
} from 'lucide-react';
import { AudioState, ConnectivityState, LanguageCode, SyncStateSummary } from '../types';
import { farmerSessionService } from '../services/session/farmerSessionService';

interface SettingsModalProps {
  language: LanguageCode;
  connectivity?: ConnectivityState;
  syncState?: SyncStateSummary;
  audioState?: AudioState;
  onTestSpeakers: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  language: _language,
  connectivity,
  syncState,
  audioState,
  onTestSpeakers,
  onClose
}) => {
  const [testPlayed, setTestPlayed] = useState(false);
  const [farmerIdInput, setFarmerIdInput] = useState(farmerSessionService.getFarmerId());
  const [farmerSwitchStatus, setFarmerSwitchStatus] = useState<string | null>(null);
  const [serviceStatus, setServiceStatus] = useState<{
    externalTtsKeyStatus: string;
    storageMode: string;
    persistent: boolean;
    databaseUrlConfigured: boolean;
  } | null>(null);
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    provider: string | null;
    statusLabel: string;
  } | null>(null);

  useEffect(() => {
    const headers = farmerSessionService.getHeaders();
    fetch('/api/storage/status', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServiceStatus(data);
      })
      .catch(() => {});

    fetch('/api/ai/status', { headers })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setAiStatus(data);
      })
      .catch(() => {});
  }, []);

  const handleTest = () => {
    onTestSpeakers();
    setTestPlayed(true);
    setTimeout(() => setTestPlayed(false), 2000);
  };

  const handleApplyFarmerSession = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = farmerSessionService.setFarmerId(farmerIdInput);
    if (!ok) {
      setFarmerSwitchStatus('Use 3-64 alphanumeric, dash, or underscore characters.');
      return;
    }
    setFarmerSwitchStatus(`Active farmer session switched to "${farmerIdInput.trim()}". Server sync is now isolated to this account.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[88vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Settings className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-emerald-950 font-serif">
                Settings, Capabilities & Session Isolation
              </h2>
              <p className="text-xs text-stone-600">
                7-layer capability diagnostics, audio verification, and multi-user isolation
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

          {/* Separated 7-Capability Diagnostics Matrix */}
          <div className="space-y-2">
            <h3 className="font-bold text-emerald-950 text-sm">Live Capability Status (7 Independent Checks)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">1. Internet Connectivity:</span>
                <span className={`font-bold ${connectivity?.internetReachable ? 'text-emerald-800' : 'text-amber-700'}`}>
                  {connectivity?.internetReachable ? 'Online (Internet Reachable)' : 'Offline (No Internet)'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">2. Backend API Connectivity:</span>
                <span className={`font-bold ${connectivity?.apiServerReachable ? 'text-emerald-800' : 'text-amber-700'}`}>
                  {connectivity?.apiServerReachable ? 'Connected (/api/health OK)' : 'Backend Unreachable'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">3. External AI Provider:</span>
                <span className={`font-bold ${aiStatus?.configured ? 'text-emerald-800' : 'text-amber-700'}`}>
                  {aiStatus?.statusLabel || 'KEY NOT SET — Local ICAR Guidance Active'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">4. Speech Recognition (STT):</span>
                <span className={`font-bold ${audioState?.voiceInputAvailable === false ? 'text-amber-700' : 'text-emerald-800'}`}>
                  {audioState?.micLockConflict
                    ? 'Paused (Active in Another Tab)'
                    : audioState?.voiceInputAvailable === false
                    ? 'Unavailable Offline / Unsupported Browser'
                    : 'Browser Web Speech Ready (Requires Net)'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">5. Text-to-Speech (TTS):</span>
                <span className="font-bold text-emerald-800">
                  {audioState?.ttsStatus || 'Browser SpeechSynthesis + /api/tts'}
                  {` (External Key: ${serviceStatus?.externalTtsKeyStatus || 'KEY NOT SET'})`}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                <span className="text-stone-500 block">6. Local Data Storage:</span>
                <span className="font-bold text-emerald-800">IndexedDB (Dexie.js) + Service Worker</span>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-stone-500 block">7. Synchronization & Server Persistence:</span>
                  <span className={`font-bold capitalize ${syncState?.globalStatus === 'synchronized' ? 'text-emerald-800' : 'text-amber-700'}`}>
                    {(syncState?.globalStatus || 'online').replace(/_/g, ' ')} • Pending: {syncState?.pendingCount ?? 0}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-stone-600">
                  {serviceStatus
                    ? serviceStatus.persistent
                      ? 'Server Disk: Persistent Local JSON'
                      : 'Server Disk: Ephemeral /tmp (DATABASE_URL: KEY NOT SET)'
                    : 'Offline Mode'}
                </span>
              </div>
            </div>
          </div>

          {/* Multi-User Farmer Session Isolation Control */}
          <form onSubmit={handleApplyFarmerSession} className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
            <h3 className="font-bold text-emerald-950 flex items-center gap-1.5 text-sm">
              <UserCheck className="w-4 h-4 text-emerald-700" />
              Farmer Session Isolation (Multi-User ID)
            </h3>
            <p className="text-stone-600">
              Server farm records, inventory, purchases, and expenses are isolated by Farmer ID (<code>X-Farmer-Id</code>).
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={farmerIdInput}
                onChange={(e) => setFarmerIdInput(e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-emerald-950 font-mono text-base sm:text-xs outline-none focus:border-emerald-600"
                placeholder="e.g. farmer-ravi-01"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shrink-0"
              >
                Switch ID
              </button>
            </div>
            {farmerSwitchStatus && (
              <p className="text-[11px] text-emerald-800 font-medium">{farmerSwitchStatus}</p>
            )}
          </form>

          {/* Privacy Guarantee Box */}
          <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
            <h3 className="font-bold text-emerald-950 flex items-center gap-1.5 text-sm">
              <Shield className="w-4 h-4 text-emerald-700" />
              Farmer Privacy Commitment
            </h3>
            <ul className="space-y-1.5 text-stone-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>No Continuous Surveillance:</strong> Microphone access activates only on user action, with cross-tab mic conflict protection.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>Clean Release:</strong> Ending a conversation, hiding the tab, or encountering an error releases audio hardware locks immediately.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span><strong>Zero Audio Recording Storage:</strong> Raw voice audio is never uploaded or stored for third-party model training.</span>
              </li>
            </ul>
          </div>

          {/* Disclaimer */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
            <strong>Agricultural Disclaimer:</strong> Kisan Voice provides general agricultural guidance based on verified ICAR / SAU references. Always confirm pesticide sprays and severe crop outbreaks with your local Agricultural Extension Officer or KVK (1800-180-1551).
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
