import React from 'react';
import {
  X,
  ShieldCheck,
  ExternalLink,
  PhoneCall,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Calendar,
  Building2
} from 'lucide-react';
import { AgriculturalRecord, LanguageCode } from '../types';

interface EvidenceModalProps {
  record: AgriculturalRecord | null;
  language: LanguageCode;
  onClose: () => void;
}

export const EvidenceModal: React.FC<EvidenceModalProps> = ({
  record,
  language,
  onClose
}) => {
  if (!record) return null;

  const problemTitle =
    language === 'te'
      ? record.problemName.te
      : language === 'hi'
      ? record.problemName.hi
      : record.problemName.en;

  const guidanceText =
    language === 'te'
      ? record.guidance.te
      : language === 'hi'
      ? record.guidance.hi
      : record.guidance.en;

  const precautionsList =
    language === 'te'
      ? record.practicalPrecautions.te
      : language === 'hi'
      ? record.practicalPrecautions.hi
      : record.practicalPrecautions.en;

  const symptomsList =
    language === 'te'
      ? record.symptoms.te
      : language === 'hi'
      ? record.symptoms.hi
      : record.symptoms.en;

  const checksList =
    language === 'te'
      ? record.diagnosticChecks.te
      : language === 'hi'
      ? record.diagnosticChecks.hi
      : record.diagnosticChecks.en;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-emerald-900/15">
        {/* Modal Header */}
        <div className="sticky top-0 bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Official Agricultural Advisory & Diagnosis
              </span>
              <h2 className="text-lg font-bold text-emerald-950 font-serif leading-tight">
                {problemTitle}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 text-sm">
          {/* Crop & Region Meta Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/60 text-xs">
            <div>
              <span className="text-stone-500 block">Crop:</span>
              <span className="font-bold text-emerald-950">{record.crop}</span>
            </div>
            <div>
              <span className="text-stone-500 block">Category:</span>
              <span className="font-bold capitalize text-emerald-950">{record.category}</span>
            </div>
            <div>
              <span className="text-stone-500 block">Applicable States:</span>
              <span className="font-bold text-emerald-950 truncate block">{record.state}</span>
            </div>
            <div>
              <span className="text-stone-500 block">Status:</span>
              <span className="font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Verified
              </span>
            </div>
          </div>

          {/* Core Diagnostic Explanation */}
          <div>
            <h3 className="font-bold text-emerald-950 mb-1.5 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              Verified Agricultural Guidance
            </h3>
            <p className="text-stone-700 leading-relaxed bg-stone-50 p-3.5 rounded-xl border border-stone-200/70">
              {guidanceText}
            </p>
          </div>

          {/* Diagnostic Checks Performed */}
          <div>
            <h3 className="font-bold text-emerald-950 mb-1.5 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Diagnostic Confirmation Checks
            </h3>
            <ul className="space-y-1.5 pl-1">
              {checksList.map((check, idx) => (
                <li key={idx} className="flex items-start gap-2 text-stone-700">
                  <span className="h-5 w-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{check}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Key Symptoms */}
          <div>
            <h3 className="font-bold text-emerald-950 mb-1.5 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Characteristic Symptoms
            </h3>
            <ul className="space-y-1 text-stone-700 pl-1">
              {symptomsList.map((symptom, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">•</span>
                  <span>{symptom}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Recommended Practical Steps & Precautions */}
          <div className="bg-emerald-900/5 p-4 rounded-xl border border-emerald-900/10">
            <h3 className="font-bold text-emerald-950 mb-2 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              Actionable Precautions & Safe Management
            </h3>
            <ul className="space-y-2">
              {precautionsList.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2 text-stone-800 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Trust & Source Verification Metadata */}
          <div className="border-t border-stone-200 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
            <div className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-stone-400" />
              <span>Source: <strong className="text-stone-700">{record.sourceOrg}</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              <span>Verified: <strong className="text-stone-700">{record.lastVerifiedDate}</strong></span>
            </div>
            {record.sourceUrl && (
              <a
                href={record.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
              >
                <span>View Advisory</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* KVK Helpline Referral Notice */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <PhoneCall className="w-5 h-5 text-amber-800 shrink-0" />
              <div>
                <span className="font-bold text-amber-950 block text-xs">
                  Government Kisan Call Centre (Toll-Free)
                </span>
                <span className="text-amber-900 text-xs">
                  Dial <strong>1800-180-1551</strong> for free consultation with local agricultural scientists.
                </span>
              </div>
            </div>
            <a
              href="tel:18001801551"
              className="px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white rounded-lg font-bold text-xs shrink-0"
            >
              Call 1800-180-1551
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
