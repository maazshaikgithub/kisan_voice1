import React, { useEffect, useState } from 'react';
import { CloudRain, Sun, Wind, Droplets, AlertCircle, RefreshCw } from 'lucide-react';
import { LanguageCode, WeatherData } from '../types';
import { weatherService } from '../services/weather/weatherService';

interface WeatherAdvisoryCardProps {
  state: string;
  district: string;
  language: LanguageCode;
  isOnline: boolean;
}

export const WeatherAdvisoryCard: React.FC<WeatherAdvisoryCardProps> = ({
  state,
  district,
  language,
  isOnline
}) => {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    weatherService.getDistrictWeather(state, district).then((data) => {
      if (isMounted) {
        setWeather(data);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [state, district, isOnline]);

  if (loading) {
    return (
      <div className="p-4 rounded-2xl bg-white/70 border border-emerald-900/10 shadow-sm animate-pulse flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100" />
          <div className="space-y-1.5">
            <div className="w-24 h-3 bg-stone-200 rounded" />
            <div className="w-40 h-2.5 bg-stone-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!weather) {
    return (
      <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/80 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-amber-950">
              {language === 'te'
                ? `${district} లైవ్ వాతావరణం అందుబాటులో లేదు`
                : language === 'hi'
                ? `${district} का लाइव मौसम उपलब्ध नहीं है`
                : `Live weather unavailable for ${district}`}
            </h4>
            <p className="text-[11px] text-amber-900/80">
              {language === 'te'
                ? 'ఇంటర్నెట్ పునరుద్ధరించబడిన తర్వాత తాజా వాతావరణ సమాచారం కనిపిస్తుంది.'
                : language === 'hi'
                ? 'इंटरनेट जुड़ने पर लाइव मौसम डेटा स्वतः दिखाई देगा।'
                : 'Live weather cannot currently be retrieved. Reconnect to view verified IMD/Open-Meteo forecasts.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const advisory =
    language === 'te'
      ? weather.agriculturalAdvice.te
      : language === 'hi'
      ? weather.agriculturalAdvice.hi
      : weather.agriculturalAdvice.en;

  return (
    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-900/[0.03] to-emerald-700/[0.08] border border-emerald-900/10 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Current Weather Snapshot */}
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-white shadow-sm border border-emerald-100 flex items-center justify-center text-emerald-800 shrink-0">
            {weather.precipitation > 0 ? (
              <CloudRain className="w-6 h-6 text-blue-600" />
            ) : (
              <Sun className="w-6 h-6 text-amber-500" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-black text-emerald-950 font-serif">
                {weather.temperature}°C
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                {weather.condition}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-stone-600 font-medium">
              <span className="flex items-center gap-1">
                <Droplets className="w-3 h-3 text-blue-500" /> {weather.humidity}% Humidity
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Wind className="w-3 h-3 text-stone-500" /> {weather.windSpeed} km/h
              </span>
              <span>•</span>
              <span>{district}</span>
            </div>
          </div>
        </div>

        {/* 3-Day Micro Forecast */}
        <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-emerald-900/10 pt-2 sm:pt-0 sm:pl-3">
          {weather.forecast.map((fc, i) => (
            <div key={i} className="text-center px-2 py-1 rounded-lg bg-white/60 text-xs">
              <span className="text-[10px] text-stone-500 block">{fc.day}</span>
              <span className="font-bold text-emerald-950">{fc.tempMax}°</span>
            </div>
          ))}
        </div>
      </div>

      {/* Weather Agricultural Advisory */}
      <div className="mt-3 pt-2.5 border-t border-emerald-900/10 flex items-start gap-2 text-xs">
        <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <p className="text-stone-700 font-medium leading-relaxed">
          <strong className="text-emerald-900">Agro-Advisory:</strong> {advisory}
        </p>
      </div>
    </div>
  );
};
