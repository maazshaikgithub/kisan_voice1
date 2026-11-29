import React, { useState, useEffect } from 'react';
import {
  X,
  Database,
  Download,
  Trash2,
  CheckCircle,
  HardDrive,
  RefreshCw,
  FolderDown,
  Sparkles
} from 'lucide-react';
import { KnowledgePack, LanguageCode } from '../types';
import { indexedDbService } from '../services/storage/indexedDbService';

interface KnowledgePackManagerProps {
  language: LanguageCode;
  onClose: () => void;
}

export const KnowledgePackManager: React.FC<KnowledgePackManagerProps> = ({
  language,
  onClose
}) => {
  const [packs, setPacks] = useState<KnowledgePack[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  const loadPacks = async () => {
    setLoading(true);
    try {
      const data = await indexedDbService.getPacks();
      setPacks(data);
    } catch (err) {
      console.error('Failed to load packs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPacks();
  }, []);

  const handleDownload = async (packId: string) => {
    setActionInProgress(packId);
    try {
      await indexedDbService.downloadPack(packId);
      await loadPacks();
    } finally {
      setActionInProgress(null);
    }
  };

  const handleRemove = async (packId: string) => {
    setActionInProgress(packId);
    try {
      await indexedDbService.removePack(packId);
      await loadPacks();
    } finally {
      setActionInProgress(null);
    }
  };

  const downloadedCount = packs.filter((p) => p.downloaded).length;
  const totalStorageKb = Math.round(
    packs.filter((p) => p.downloaded).reduce((acc, p) => acc + p.sizeBytes, 0) / 1024
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Database className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-emerald-950 font-serif">
                Offline Agricultural Knowledge Packs
              </h2>
              <p className="text-xs text-stone-600">
                Download verified regional advisories directly to IndexedDB for 100% offline access
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Storage Summary */}
        <div className="bg-emerald-50 px-6 py-2.5 border-b border-emerald-100 flex items-center justify-between text-xs font-medium text-emerald-900">
          <span className="flex items-center gap-1.5">
            <HardDrive className="w-4 h-4 text-emerald-700" />
            <span>Local Offline Storage Used: <strong>{totalStorageKb} KB</strong></span>
          </span>
          <span className="bg-emerald-200/80 px-2 py-0.5 rounded-full text-[11px] font-bold text-emerald-950">
            {downloadedCount} / {packs.length} Installed
          </span>
        </div>

        {/* Pack List */}
        <div className="p-6 overflow-y-auto space-y-3.5 flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-stone-400 gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="text-xs">Inspecting offline database...</span>
            </div>
          ) : (
            packs.map((pack) => {
              const title =
                language === 'te'
                  ? pack.title.te
                  : language === 'hi'
                  ? pack.title.hi
                  : pack.title.en;

              const description =
                language === 'te'
                  ? pack.description.te
                  : language === 'hi'
                  ? pack.description.hi
                  : pack.description.en;

              const isActing = actionInProgress === pack.id;

              return (
                <div
                  key={pack.id}
                  className={`p-4 rounded-xl border transition-all ${
                    pack.downloaded
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-emerald-950 text-sm">{title}</h3>
                        {pack.downloaded && (
                          <span className="flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle className="w-3 h-3" /> Ready Offline
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed">{description}</p>
                      
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 pt-1">
                        <span>Crops: <strong className="text-stone-700">{pack.crops.join(', ')}</strong></span>
                        <span>•</span>
                        <span>Size: <strong className="text-stone-700">{Math.round(pack.sizeBytes / 1024)} KB</strong></span>
                        <span>•</span>
                        <span>v{pack.version}</span>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="shrink-0">
                      {pack.downloaded ? (
                        <button
                          onClick={() => handleRemove(pack.id)}
                          disabled={isActing}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition"
                          title="Remove from offline storage"
                        >
                          {isActing ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Remove</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDownload(pack.id)}
                          disabled={isActing}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold shadow-sm transition"
                        >
                          {isActing ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>Download</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="bg-[#f7faf5] border-t border-emerald-900/10 p-3 px-6 flex items-center justify-between text-xs text-stone-500">
          <span>Downloaded packs remain available when completely disconnected.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-emerald-800 text-white font-bold text-xs hover:bg-emerald-900"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
