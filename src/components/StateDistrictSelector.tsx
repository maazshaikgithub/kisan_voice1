import React, { useState } from 'react';
import { X, MapPin, Check, Search } from 'lucide-react';
import { INDIAN_STATES, StateInfo, DistrictInfo } from '../data/regions';
import { LanguageCode } from '../types';

interface StateDistrictSelectorProps {
  currentLanguage: LanguageCode;
  selectedState: string;
  selectedDistrict: string;
  onSelect: (stateName: string, districtName: string) => void;
  onClose: () => void;
}

export const StateDistrictSelector: React.FC<StateDistrictSelectorProps> = ({
  currentLanguage,
  selectedState,
  selectedDistrict,
  onSelect,
  onClose
}) => {
  const [activeState, setActiveState] = useState<StateInfo>(
    INDIAN_STATES.find((s) => s.name === selectedState) || INDIAN_STATES[0]
  );
  const [searchQuery, setSearchQuery] = useState('');

  const filteredDistricts = activeState.districts.filter((d) =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.nameTe.includes(searchQuery) ||
    d.nameHi.includes(searchQuery)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] flex flex-col border border-emerald-900/15 overflow-hidden">
        {/* Header */}
        <div className="bg-[#f7faf5] border-b border-emerald-900/10 p-4 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <MapPin className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-emerald-950 font-serif">
                Select Farming Region
              </h2>
              <p className="text-xs text-stone-600">
                Tailors agricultural advisories, pest warnings and local weather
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

        {/* State Selection Horizontal Scroll */}
        <div className="bg-emerald-50/60 p-3 px-6 border-b border-emerald-100/80 overflow-x-auto flex gap-2 no-scrollbar">
          {INDIAN_STATES.map((state) => {
            const isSelected = state.name === activeState.name;
            const stateLabel =
              currentLanguage === 'te'
                ? state.nameTe
                : currentLanguage === 'hi'
                ? state.nameHi
                : state.name;

            return (
              <button
                key={state.code}
                onClick={() => {
                  setActiveState(state);
                  setSearchQuery('');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  isSelected
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'bg-white text-emerald-900 border border-emerald-200/70 hover:bg-emerald-100/60'
                }`}
              >
                {stateLabel}
              </button>
            );
          })}
        </div>

        {/* Search District */}
        <div className="p-4 px-6 border-b border-stone-200">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
            <input
              type="text"
              placeholder="Search district..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-base sm:text-xs rounded-xl bg-stone-100 border border-transparent focus:bg-white focus:border-emerald-600 outline-none transition"
            />
          </div>
        </div>

        {/* District Grid */}
        <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredDistricts.map((district) => {
            const isChosen =
              activeState.name === selectedState && district.name === selectedDistrict;

            const districtLabel =
              currentLanguage === 'te'
                ? district.nameTe
                : currentLanguage === 'hi'
                ? district.nameHi
                : district.name;

            return (
              <button
                key={district.name}
                onClick={() => {
                  onSelect(activeState.name, district.name);
                  onClose();
                }}
                className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                  isChosen
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                    : 'border-stone-200 hover:border-emerald-300 hover:bg-stone-50 text-stone-800'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold">{districtLabel}</div>
                  <div className="text-[11px] text-stone-500 truncate max-w-[180px]">
                    Crops: {district.majorCrops.join(', ')}
                  </div>
                </div>
                {isChosen && <Check className="w-4 h-4 text-emerald-700" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
