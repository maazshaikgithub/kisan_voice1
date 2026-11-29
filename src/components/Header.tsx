import React from 'react';
import {
  Wifi,
  WifiOff,
  Globe,
  MapPin,
  Database,
  Settings,
  RefreshCw,
  AlertCircle,
  Tractor,
  CheckCircle2,
  CloudUpload,
  AlertTriangle
} from 'lucide-react';
import { ConnectivityState, LanguageCode, SyncStateSummary } from '../types';
import { getLanguageInfo } from '../data/languages';

interface HeaderProps {
  connectivity: ConnectivityState;
  syncState: SyncStateSummary;
  currentLanguage: LanguageCode;
  selectedState: string;
  selectedDistrict: string;
  onOpenLanguageModal: () => void;
  onOpenLocationModal: () => void;
  onOpenPacksModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenFarmDashboardModal: () => void;
  onToggleSimulatedOffline: () => void;
  onTriggerSync: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  connectivity,
  syncState,
  currentLanguage,
  selectedState: _selectedState,
  selectedDistrict,
  onOpenLanguageModal,
  onOpenLocationModal,
  onOpenPacksModal,
  onOpenSettingsModal,
  onOpenFarmDashboardModal,
  onToggleSimulatedOffline,
  onTriggerSync
}) => {
  const langInfo = getLanguageInfo(currentLanguage);

  const getConnectivityBadge = () => {
    if (connectivity.isChecking) {
      return {
        bg: 'bg-blue-100 text-blue-900 border-blue-300',
        icon: <RefreshCw className="w-3 h-3 animate-spin text-blue-700" />,
        text: 'Checking...'
      };
    }

    switch (connectivity.status) {
      case 'online':
        return {
          bg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          icon: <Wifi className="w-3 h-3 text-emerald-700" />,
          text: 'Online'
        };
      case 'server_unavailable':
        return {
          bg: 'bg-teal-100 text-teal-900 border-teal-300',
          icon: <Wifi className="w-3 h-3 text-teal-700" />,
          text: 'Online (Local DB)'
        };
      case 'limited':
        return {
          bg: 'bg-amber-100 text-amber-900 border-amber-300',
          icon: <AlertCircle className="w-3 h-3 text-amber-700" />,
          text: 'Limited'
        };
      case 'offline':
      default:
        return {
          bg: 'bg-amber-100 text-amber-900 border-amber-300',
          icon: <WifiOff className="w-3 h-3 text-amber-700" />,
          text: 'Offline'
        };
    }
  };

  const getSyncBadge = () => {
    switch (syncState.globalStatus) {
      case 'conflict_requires_attention':
        return {
          bg: 'bg-red-100 text-red-900 border-red-300',
          icon: <AlertTriangle className="w-3 h-3 text-red-700" />,
          text: `Conflict (${syncState.conflictCount})`
        };
      case 'synchronizing':
        return {
          bg: 'bg-blue-100 text-blue-900 border-blue-300',
          icon: <RefreshCw className="w-3 h-3 animate-spin text-blue-700" />,
          text: 'Synchronizing...'
        };
      case 'sync_failed':
        return {
          bg: 'bg-rose-100 text-rose-900 border-rose-300',
          icon: <AlertCircle className="w-3 h-3 text-rose-700" />,
          text: `Sync Failed (${syncState.failedCount})`
        };
      case 'saved_on_device':
        return {
          bg: 'bg-amber-50 text-amber-900 border-amber-300',
          icon: <CloudUpload className="w-3 h-3 text-amber-700" />,
          text: `Saved Locally (${syncState.pendingCount})`
        };
      case 'pending_sync':
        return {
          bg: 'bg-amber-100 text-amber-900 border-amber-300',
          icon: <CloudUpload className="w-3 h-3 text-amber-700" />,
          text: `Pending (${syncState.pendingCount})`
        };
      case 'synchronized':
        return {
          bg: 'bg-emerald-50 text-emerald-900 border-emerald-300',
          icon: <CheckCircle2 className="w-3 h-3 text-emerald-700" />,
          text: 'Synchronized'
        };
      default:
        return null;
    }
  };

  const badge = getConnectivityBadge();
  const syncBadge = getSyncBadge();

  return (
    <header className="sticky top-0 z-30 bg-[#f7faf5]/95 backdrop-blur-md border-b border-emerald-900/10 px-3 sm:px-4 py-2 transition-all">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Logo & Name */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-900 flex items-center justify-center shadow-md shadow-emerald-900/20 text-white font-bold text-base sm:text-lg shrink-0">
            🌾
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-emerald-950 font-serif leading-none truncate">
                Kisan Voice
              </h1>
              <span className="hidden sm:inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                Offline-First
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-emerald-800/80 font-medium truncate">
              {currentLanguage === 'te'
                ? 'మీ పొలం. మీ గొంతు. మీ వ్యవసాయ భాగస్వామి.'
                : currentLanguage === 'hi'
                ? 'आपकी खेती. आपकी आवाज. आपका कृषि साथी।'
                : 'Your Farm. Your Voice. Your Intelligent Farming Partner.'}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Location Badge */}
          <button
            onClick={onOpenLocationModal}
            className="flex items-center gap-1 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-emerald-900 text-xs font-medium transition"
            title="Change State & District"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="hidden md:inline truncate max-w-[90px]">{selectedDistrict}</span>
          </button>

          {/* Language Switcher Badge */}
          <button
            onClick={onOpenLanguageModal}
            className="flex items-center gap-1 px-2 py-1.5 sm:px-2.5 rounded-lg bg-white shadow-xs border border-emerald-200 hover:border-emerald-400 text-emerald-900 text-xs font-semibold transition"
            title="Select Language"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="sm:hidden text-[11px] font-bold uppercase">{langInfo.code}</span>
            <span className="hidden sm:inline text-xs">{langInfo.nativeName}</span>
          </button>

          {/* Sync Status Pill */}
          {syncBadge && (
            <button
              onClick={onTriggerSync}
              className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold border transition ${syncBadge.bg}`}
              title={
                syncState.lastSyncTimestamp
                  ? `Last synced: ${new Date(syncState.lastSyncTimestamp).toLocaleTimeString()}. Click to sync now.`
                  : 'Click to synchronize pending local changes'
              }
            >
              {syncBadge.icon}
              <span>{syncBadge.text}</span>
            </button>
          )}

          {/* Offline Packs Button */}
          <button
            onClick={onOpenPacksModal}
            className="hidden sm:flex p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-100/60 border border-transparent hover:border-emerald-200 transition"
            title="Manage Downloaded Offline Knowledge Packs"
          >
            <Database className="w-4 h-4" />
          </button>

          {/* Connectivity Status & Simulated Toggle */}
          <button
            onClick={onToggleSimulatedOffline}
            className={`flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-bold transition shadow-xs border ${badge.bg}`}
            title={`Status: ${connectivity.statusLabel}. Tap to simulate offline/online transition.`}
          >
            {badge.icon}
            <span className="sm:hidden">
              {connectivity.isChecking ? '...' : connectivity.isOnline ? 'Online' : 'Offline'}
            </span>
            <span className="hidden sm:inline">{badge.text}</span>
          </button>

          {/* Farm Dashboard Button */}
          <button
            onClick={onOpenFarmDashboardModal}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold transition shadow-xs"
            title="Open Farm Manager Dashboard"
          >
            <Tractor className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="hidden sm:inline">
              {currentLanguage === 'te'
                ? 'ఫామ్ మేనేజర్'
                : currentLanguage === 'hi'
                ? 'फार्म मैनेजर'
                : 'Farm Manager'}
            </span>
          </button>

          {/* Settings */}
          <button
            onClick={onOpenSettingsModal}
            className="p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-100/60 transition"
            title="Settings & Privacy"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
