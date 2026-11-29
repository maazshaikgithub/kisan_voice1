import React, { useEffect, useState } from 'react';
import {
  X,
  Tractor,
  Layers,
  TrendingUp,
  Package,
  Mic,
  DollarSign,
  ChevronRight,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  CloudUpload
} from 'lucide-react';
import { LanguageCode, FarmSummary, SyncStateSummary } from '../types';
import { indexedDbService } from '../services/storage/indexedDbService';
import { syncManager } from '../services/sync/syncManager';

interface FarmDashboardModalProps {
  language: LanguageCode;
  onVoiceQuery: (queryText: string) => void;
  onClose: () => void;
}

export const FarmDashboardModal: React.FC<FarmDashboardModalProps> = ({
  language,
  onVoiceQuery,
  onClose
}) => {
  const [summary, setSummary] = useState<FarmSummary | null>(null);
  const [syncState, setSyncState] = useState<SyncStateSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'crops' | 'inventory' | 'expenses' | 'diary'>('overview');

  const loadData = async () => {
    const data = await indexedDbService.getFarmSummary();
    const s = await syncManager.getSummary();
    setSummary(data);
    setSyncState(s);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    const unsubDb = indexedDbService.subscribe(() => loadData());
    const unsubSync = syncManager.subscribe((s) => setSyncState(s));
    return () => {
      unsubDb();
      unsubSync();
    };
  }, []);

  const handleVoiceChip = (queryText: string) => {
    onClose();
    onVoiceQuery(queryText);
  };

  const evalItem = summary?.evaluations[0];
  const fertRemaining = summary?.inventoryStock
    .filter((i) => i.category === 'fertilizer')
    .reduce((acc, i) => acc + i.recordedStock, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-950 text-white p-4 sm:p-5 px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-white/10 text-emerald-200 border border-white/15">
              <Tractor className="w-6 h-6" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold font-serif leading-tight">
                  {language === 'te'
                    ? 'వ్యక్తిగత ఫామ్ మేనేజర్ డాష్ బోర్డ్'
                    : language === 'hi'
                    ? 'व्यक्तिगत फार्म मैनेजर डैशबोर्ड'
                    : 'Personal Farm Intelligence Ledger'}
                </h2>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950 uppercase tracking-wider">
                  Real Local + Synced DB
                </span>
              </div>
              <p className="text-xs text-emerald-100/80">
                {language === 'te'
                  ? 'మీ వాస్తవ భూమి, సాగు ప్రణాళిక, ఇన్వెంటరీ, ఖర్చులు మరియు లాభనష్టాలు'
                  : language === 'hi'
                  ? 'आपकी वास्तविक भूमि, फसल योजना, इन्वेंट्री, खर्च और मुनाफे का विवरण'
                  : 'Verified IndexedDB records — zero estimated or fabricated placeholders'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-emerald-200 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Section Tabs (Section 3 Secondary Browsing) */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto text-xs">
          {[
            { id: 'overview', label: 'My Farm' },
            { id: 'crops', label: 'Crop Info' },
            { id: 'inventory', label: 'Farm Inventory' },
            { id: 'expenses', label: 'Expenses' },
            { id: 'diary', label: 'Farm Diary' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-emerald-900 hover:bg-emerald-100/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
          {loading || !summary ? (
            <div className="p-12 text-center text-stone-500 text-sm">
              <span className="inline-block animate-spin mr-2">🌾</span>
              Loading real farm ledger from IndexedDB...
            </div>
          ) : activeTab === 'crops' ? (
            <div className="space-y-4">
              <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider">
                Active Crop Plans & Verified Evaluation
              </h3>
              {summary.evaluations.length > 0 ? (
                summary.evaluations.map((ev, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-[#f7faf5] border border-emerald-900/15 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-950 text-sm">{ev.crop} ({ev.currentCropStage})</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">Actual Spent: ₹{ev.actualSpent}</span>
                    </div>
                    <p className="text-stone-700">{language === 'te' ? ev.summaryMessage.te : language === 'hi' ? ev.summaryMessage.hi : ev.summaryMessage.en}</p>
                    <p className="text-stone-500">Seed progress: {ev.purchasedSeedQty} kg / {ev.plannedSeedQty} kg • Est. budget: ₹{ev.budgetEstimated}</p>
                  </div>
                ))
              ) : (
                <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-stone-500 italic">
                  No crop plan registered yet. Say "I have two acres in Guntur and I want to grow chilli" to create a verified plan.
                </div>
              )}
            </div>
          ) : activeTab === 'expenses' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between text-xs">
                <div>
                  <span className="text-rose-800 font-bold uppercase block">Total Recorded Expenditure</span>
                  <span className="text-2xl font-black text-rose-950">₹{summary.totalExpenditure}</span>
                </div>
                <div className="text-right">
                  <span className="text-stone-600 block">Sales Revenue: ₹{summary.totalRevenue}</span>
                  <span className="font-bold text-emerald-800">
                    Net: {summary.profitLoss >= 0 ? '+' : '-'}₹{Math.abs(summary.profitLoss)}
                  </span>
                </div>
              </div>
              <p className="text-xs text-stone-500">
                Use voice queries like "How much did I spend this month?" or "Show fertilizer expenses" to filter by category or crop.
              </p>
            </div>
          ) : activeTab === 'diary' ? (
            <div className="space-y-3">
              <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider">
                Chronological Farm Diary
              </h3>
              {summary.recentActivities.length > 0 ? (
                summary.recentActivities.map((act) => (
                  <div key={act.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-emerald-950 capitalize">{act.activityType.replace(/_/g, ' ')}</span>
                      <span className="text-stone-600"> — {act.crop} ({act.date})</span>
                      {act.notes && <p className="text-[11px] text-stone-500 mt-0.5">{act.notes}</p>}
                    </div>
                    {act.cost ? <span className="font-bold text-rose-700 shrink-0">₹{act.cost}</span> : null}
                  </div>
                ))
              ) : (
                <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-stone-500 italic">
                  No farm diary entries yet. Speak any activity ("I irrigated today", "I paid ₹1000 for labour") to log it here.
                </div>
              )}
            </div>
          ) : activeTab === 'inventory' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-700" />
                  <span>Full Input Inventory Ledger</span>
                </h3>
                <span className="text-[11px] text-stone-500">
                  Closing = Opening + Purchases + Returns + TransfersIn − Usage − TransfersOut − Losses
                </span>
              </div>
              {summary.inventoryStock.length > 0 ? (
                <div className="space-y-2">
                  {summary.inventoryStock.map((item, idx) => (
                    <div key={item.id || idx} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs flex items-center justify-between">
                      <div>
                        <span className="font-bold text-emerald-950">{item.itemName}</span>
                        <span className="text-[11px] text-stone-500 block capitalize">
                          {item.category} • Purchased: {item.purchasedQuantity} • Returns: {item.returnedQuantity} • Used: {item.usedQuantity} • Losses: {item.lossesQuantity}
                        </span>
                      </div>
                      <span className="font-black text-emerald-800 text-sm">{item.recordedStock} {item.unit}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-stone-50 border border-stone-200 text-xs text-stone-500 italic">
                  No inventory recorded yet.
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Synchronization Banner */}
              {syncState && (
                <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    {syncState.globalStatus === 'synchronized' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    ) : syncState.conflictCount > 0 ? (
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                    ) : (
                      <CloudUpload className="w-4 h-4 text-amber-700" />
                    )}
                    <span className="font-bold text-stone-800 capitalize">
                      Sync Status: {syncState.globalStatus.replace(/_/g, ' ')}
                    </span>
                    <span className="text-stone-500">
                      • Pending: <strong>{syncState.pendingCount}</strong>
                      {syncState.lastSyncTimestamp && (
                        <> • Last Synced: {new Date(syncState.lastSyncTimestamp).toLocaleTimeString()}</>
                      )}
                    </span>
                  </div>
                  <button
                    onClick={() => syncManager.syncNow(true)}
                    disabled={syncState.isSyncing}
                    className="px-3 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-[11px] flex items-center gap-1 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncState.isSyncing ? 'animate-spin' : ''}`} />
                    <span>Sync Now</span>
                  </button>
                </div>
              )}

              {/* Top Overview Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {/* Total Land */}
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-emerald-800 text-xs font-semibold mb-1">
                    <span>{language === 'te' ? 'మొత్తం భూమి' : language === 'hi' ? 'कुल भूमि' : 'Total Land'}</span>
                    <Layers className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="text-xl font-black text-emerald-950 font-serif">
                    {summary.totalLandAcres} <span className="text-xs font-normal">Acres</span>
                  </div>
                  <span className="text-[10px] text-stone-500 font-medium">
                    {summary.activeFieldsCount} field(s) • {summary.activeFarmsCount} farm(s)
                  </span>
                </div>

                {/* Active Crop */}
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-amber-800 text-xs font-semibold mb-1">
                    <span>{language === 'te' ? 'పంటలు' : language === 'hi' ? 'फसलें' : 'Crops'}</span>
                    <Tractor className="w-4 h-4 text-amber-700" />
                  </div>
                  <div className="text-lg font-black text-amber-950 font-serif truncate">
                    {summary.cropsPlanted.length > 0 ? summary.cropsPlanted.join(', ') : 'None yet'}
                  </div>
                  <span className="text-[10px] text-stone-500 font-medium truncate">
                    {evalItem?.currentCropStage || 'Register via voice'}
                  </span>
                </div>

                {/* Total Expenses */}
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-rose-800 text-xs font-semibold mb-1">
                    <span>{language === 'te' ? 'ఖర్చులు' : language === 'hi' ? 'कुल खर्च' : 'Expenses'}</span>
                    <DollarSign className="w-4 h-4 text-rose-700" />
                  </div>
                  <div className="text-xl font-black text-rose-950 font-serif">
                    ₹{summary.totalExpenditure}
                  </div>
                  <span className="text-[10px] text-stone-500 font-medium">Actual recorded</span>
                </div>

                {/* Revenue & Profit */}
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-blue-800 text-xs font-semibold mb-1">
                    <span>{language === 'te' ? 'ఆదాయం / లాభం' : language === 'hi' ? 'बिक्री / लाभ' : 'Revenue / Net'}</span>
                    <TrendingUp className="w-4 h-4 text-blue-700" />
                  </div>
                  <div className="text-lg font-black text-blue-950 font-serif">
                    ₹{summary.totalRevenue}
                  </div>
                  <span className={`text-[10px] font-bold ${summary.profitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    Net: {summary.profitLoss >= 0 ? '+' : '-'}₹{Math.abs(summary.profitLoss)}
                  </span>
                </div>

                {/* Fertilizer Stock */}
                <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-teal-800 text-xs font-semibold mb-1">
                    <span>{language === 'te' ? 'ఎరువు నిల్వ' : language === 'hi' ? 'खाद स्टॉक' : 'Fert. Stock'}</span>
                    <Package className="w-4 h-4 text-teal-700" />
                  </div>
                  <div className="text-xl font-black text-teal-950 font-serif">
                    {fertRemaining} <span className="text-xs font-normal">kg</span>
                  </div>
                  <span className="text-[10px] text-stone-500 font-medium">
                    {summary.lowStockItems.length > 0 ? `Low: ${summary.lowStockItems[0]}` : 'Verified ledger'}
                  </span>
                </div>
              </div>

              {/* Plan vs Actual Evaluation Banner */}
              {evalItem && (
                <div className="p-4 sm:p-5 rounded-2xl bg-[#f7faf5] border border-emerald-900/15 shadow-xs">
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider">
                      {language === 'te'
                        ? 'సాగు ప్రణాళిక vs వాస్తవ పురోగతి'
                        : language === 'hi'
                        ? 'फसल योजना बनाम वास्तविक प्रगति'
                        : 'Plan vs Actual Crop Progress'}
                    </h3>
                  </div>

                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-medium mb-3">
                    {language === 'te'
                      ? evalItem.summaryMessage.te
                      : language === 'hi'
                      ? evalItem.summaryMessage.hi
                      : evalItem.summaryMessage.en}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-white border border-stone-200">
                      <span className="text-[10px] text-stone-500 font-bold block">SEED STATUS</span>
                      <span className="font-semibold text-emerald-900">
                        {evalItem.purchasedSeedQty} kg purchased of {evalItem.plannedSeedQty} kg planned
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-stone-200">
                      <span className="text-[10px] text-stone-500 font-bold block">FERTILIZER APPLIED</span>
                      <span className="font-semibold text-emerald-900">
                        {evalItem.actualFertilizerApplied} kg applied • {evalItem.fertilizerStockRemaining} kg in stock
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-stone-200">
                      <span className="text-[10px] text-stone-500 font-bold block">BUDGET UTILIZATION</span>
                      <span className="font-semibold text-emerald-900">
                        ₹{evalItem.actualSpent} spent of estimated ₹{evalItem.budgetEstimated}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Recorded Input Inventory Stock Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <h3 className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-emerald-700" />
                    <span>
                      {language === 'te'
                        ? 'ఇన్వెంటరీ నిల్వలు (రికార్డెడ్ స్టాక్)'
                        : language === 'hi'
                        ? 'इनपुट इन्वेंट्री (दर्ज स्टॉक)'
                        : 'Persistent Inventory Ledger'}
                    </span>
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    Closing = Opening + Purchases + Returns + TransfersIn − Usage − TransfersOut − Losses
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#f7faf5] border-b border-stone-200 text-stone-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Item Name</th>
                        <th className="p-3">Category</th>
                        <th className="p-3 text-right">Opening + Purchased</th>
                        <th className="p-3 text-right">Used / Losses</th>
                        <th className="p-3 text-right">Closing Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {summary.inventoryStock.length > 0 ? (
                        summary.inventoryStock.map((item, idx) => (
                          <tr key={item.id || idx} className="hover:bg-emerald-50/50">
                            <td className="p-3 font-semibold text-emerald-950">
                              {item.itemName}
                              {item.isLowStock && (
                                <span className="ml-2 px-1.5 py-0.5 text-[9px] font-bold bg-amber-100 text-amber-800 rounded">
                                  Low
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-stone-600 capitalize">{item.category}</td>
                            <td className="p-3 text-right text-stone-700">
                              {+(item.openingStock + item.purchasedQuantity + item.returnedQuantity + item.transfersInQuantity).toFixed(2)} {item.unit}
                            </td>
                            <td className="p-3 text-right text-stone-700">
                              {+(item.usedQuantity + item.lossesQuantity + item.transfersOutQuantity).toFixed(2)} {item.unit}
                            </td>
                            <td className="p-3 text-right font-bold text-emerald-800">
                              {item.recordedStock} {item.unit}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-stone-500 italic">
                            No inventory recorded yet. Speak "I bought 20 kg of Urea for ₹500" to log your first entry.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Voice-First Interactive Quick Queries */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      {language === 'te'
                        ? 'వాయిస్ ద్వారా అడగండి'
                        : language === 'hi'
                        ? 'बोलकर पूछें'
                        : 'Voice-First Farm Queries'}
                    </span>
                  </h4>
                  <span className="text-[11px] text-stone-500 font-medium">Tap to speak to assistant</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={() =>
                      handleVoiceChip(
                        language === 'te'
                          ? 'ఎరువు ఎంత మిగిలి ఉంది?'
                          : language === 'hi'
                          ? 'कितनी खाद बची है?'
                          : 'How much fertilizer is remaining?'
                      )
                    }
                    className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-left text-xs font-semibold text-emerald-950 flex items-center justify-between transition group"
                  >
                    <span>
                      "{language === 'te'
                        ? 'ఎరువు ఎంత మిగిలి ఉంది?'
                        : language === 'hi'
                        ? 'कितनी खाद बची है?'
                        : 'How much fertilizer is remaining?'}"
                    </span>
                    <ChevronRight className="w-4 h-4 text-emerald-700 group-hover:translate-x-0.5 transition-transform" />
                  </button>

                  <button
                    onClick={() =>
                      handleVoiceChip(
                        language === 'te'
                          ? 'నా లాభం మరియు ఖర్చులు చెప్పండి'
                          : language === 'hi'
                          ? 'मेरा मुनाफा और खर्च बताएं'
                          : 'What is my profit or loss?'
                      )
                    }
                    className="p-3 rounded-xl bg-white hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-left text-xs font-semibold text-emerald-950 flex items-center justify-between transition group"
                  >
                    <span>
                      "{language === 'te'
                        ? 'నా లాభం మరియు ఖర్చులు చెప్పండి'
                        : language === 'hi'
                        ? 'मेरा मुनाफा और खर्च बताएं'
                        : 'What is my profit or loss?'}"
                    </span>
                    <ChevronRight className="w-4 h-4 text-emerald-700 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
