import React from 'react';
import { X, Check, Globe, AlertCircle, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { LanguageCode } from '../types';
import { LANGUAGE_REGISTRY, SUPPORTED_LANGUAGES } from '../data/languages';

interface LanguageModalProps {
  currentLanguage: LanguageCode;
  onSelectLanguage: (code: LanguageCode) => void;
  onClose: () => void;
}

export const LanguageModal: React.FC<LanguageModalProps> = ({
  currentLanguage,
  onSelectLanguage,
  onClose
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Globe className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-emerald-950 font-serif">
                Centralized Indic Language Registry
              </h2>
              <p className="text-xs text-stone-600">
                Verified speech recognition & TTS capability tracking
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

        {/* Advisory banner */}
        <div className="bg-amber-50 px-6 py-2.5 border-b border-amber-200/70 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Only verified languages (<strong>Telugu, Hindi, English</strong>) are marked fully supported. Untested languages show transparent status.
          </span>
        </div>

        {/* Language Grid */}
        <div className="p-6 overflow-y-auto space-y-2.5 flex-1">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = lang.code === currentLanguage;
            const isFullyTested = lang.testedStatus === 'fully_tested';
            const isBeta = lang.testedStatus === 'beta_tested';

            return (
              <div
                key={lang.code}
                onClick={() => {
                  onSelectLanguage(lang.code);
                  onClose();
                }}
                className={`p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : 'border-stone-200 hover:border-emerald-300 hover:bg-stone-50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-950 text-base">
                      {lang.nativeName}
                    </span>
                    <span className="text-xs text-stone-500 font-medium">
                      ({lang.name})
                    </span>

                    {/* Status Badge */}
                    {isFullyTested ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Fully Verified
                      </span>
                    ) : isBeta ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                        Beta (Online ASR)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-600 border border-stone-200">
                        Planned
                      </span>
                    )}
                  </div>

                  {/* Capabilities Row */}
                  <div className="flex flex-wrap items-center gap-x-2.5 text-[11px] text-stone-500">
                    <span>
                      Online ASR: <strong className={lang.onlineASR ? 'text-emerald-700' : 'text-stone-400'}>{lang.onlineASR ? 'Yes' : 'No'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Offline ASR: <strong className={lang.offlineASR ? 'text-emerald-700' : 'text-amber-700'}>{lang.offlineASR ? 'Local' : 'Online Only (Text Offline)'}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      TTS: <strong className={lang.onlineTTS ? 'text-emerald-700' : 'text-stone-400'}>{lang.onlineTTS ? 'Voice Synth' : 'No'}</strong>
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <div className="h-7 w-7 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
