import React, { useState } from 'react';
import {
  CloudRain,
  CloudSnow,
  Construction,
  Fuel,
  MapPin,
  Scale,
  Sun,
  Coffee,
  Wind,
} from 'lucide-react';
import { getT } from '../../i18n/translations';
import { Corridor, Language, PoiType, RoutePoi, WeatherCondition } from '../../types/logistics';

interface WeatherRouteWindowProps {
  lang: Language;
  corridors: Corridor[];
  pois: RoutePoi[];
}

export const WeatherRouteWindow: React.FC<WeatherRouteWindowProps> = ({
  lang,
  corridors,
  pois,
}) => {
  const t = getT(lang);
  const [selectedCorridorId, setSelectedCorridorId] = useState(corridors[0]?.id ?? 'cor-teh-isf');
  const [poiFilter, setPoiFilter] = useState<'all' | PoiType>('all');

  const activeCorridor = corridors.find((c) => c.id === selectedCorridorId) ?? corridors[0];
  const filteredPois = pois.filter(
    (p) => p.corridorId === activeCorridor?.id && (poiFilter === 'all' || p.type === poiFilter)
  );

  const renderWeatherIcon = (cond: WeatherCondition) => {
    if (cond === 'snow') return <CloudSnow className="w-4 h-4 text-cyan-400 shrink-0" />;
    if (cond === 'heavy_rain') return <CloudRain className="w-4 h-4 text-blue-400 shrink-0" />;
    if (cond === 'wind' || cond === 'dust_storm') return <Wind className="w-4 h-4 text-amber-400 shrink-0" />;
    return <Sun className="w-4 h-4 text-emerald-400 shrink-0" />;
  };

  const renderPoiIcon = (type: PoiType) => {
    if (type === 'fuel_diesel') return <Fuel className="w-4 h-4 text-amber-500 shrink-0" />;
    if (type === 'rest_complex') return <Coffee className="w-4 h-4 text-cyan-500 shrink-0" />;
    return <Scale className="w-4 h-4 text-emerald-500 shrink-0" />;
  };

  return (
    <div className="space-y-5">
      {/* Header & Corridor Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-cyan-500 shrink-0" />
          <span>{t.weatherWindow.title}</span>
        </h2>

        <div className="flex flex-wrap gap-1.5">
          {corridors.map((cor) => (
            <button
              key={cor.id}
              type="button"
              onClick={() => setSelectedCorridorId(cor.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeCorridor?.id === cor.id
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-500/50'
              }`}
            >
              {cor.name[lang]}
            </button>
          ))}
        </div>
      </div>

      {activeCorridor && (
        <>
          {/* Weather Segments + Traffic & Construction Layer */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Corridor Weather Monitor */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.weatherWindow.weatherMonitor}
              </h3>

              <div className="space-y-3">
                {activeCorridor.weatherSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {renderWeatherIcon(seg.condition)}
                        <span>{seg.segmentName[lang]}</span>
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          seg.severity === 'severe'
                            ? 'text-rose-600 dark:text-rose-400'
                            : seg.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : seg.severity === 'advisory'
                                ? 'text-yellow-600 dark:text-yellow-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {t.weatherWindow.weatherConditions[seg.condition]} · {t.weatherWindow.severityLabels[seg.severity]}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">{t.weatherWindow.temp}: </span>
                        {seg.tempC}°C
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">{t.weatherWindow.wind}: </span>
                        {seg.windKmh} km/h
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">{t.weatherWindow.visibility}: </span>
                        {seg.visibilityKm} km
                      </div>
                    </div>

                    {seg.alertText && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 pt-1 border-t border-slate-200 dark:border-slate-800">
                        {seg.alertText[lang]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Road Traffic & Construction Layer */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.weatherWindow.roadTraffic}
                </h3>
                <span className="text-xs font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                  {t.weatherWindow.trafficLabels[activeCorridor.trafficLevel]} · {activeCorridor.congestionPct}%
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>{t.weatherWindow.congestion}</span>
                  <span className="font-mono-tabular">
                    {activeCorridor.distanceKm} km · ~{activeCorridor.estimatedHours}h
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${
                      activeCorridor.congestionPct >= 70
                        ? 'bg-rose-500'
                        : activeCorridor.congestionPct >= 45
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${activeCorridor.congestionPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Construction className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t.weatherWindow.constructionZones}</span>
                </div>

                {activeCorridor.constructionZones.length === 0 ? (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 py-2">
                    {lang === 'fa'
                      ? 'هیچ عملیات راهداری مسدودکننده‌ای در این کریدور گزارش نشده است.'
                      : 'No active road construction delays reported on this corridor.'}
                  </p>
                ) : (
                  activeCorridor.constructionZones.map((zone) => (
                    <div
                      key={zone.id}
                      className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                        <span>{zone.location[lang]}</span>
                        <span className="font-mono-tabular text-amber-600 dark:text-amber-400 shrink-0">
                          +{zone.delayMinutes} {t.weatherWindow.minutes}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">{zone.description[lang]}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Google Places-Style Route POIs */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.weatherWindow.poiDirectory} — {activeCorridor.name[lang]}
              </h3>

              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(['all', 'fuel_diesel', 'rest_complex', 'weighbridge'] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setPoiFilter(filterKey)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      poiFilter === filterKey
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t.weatherWindow.poiFilters[filterKey]}
                  </button>
                ))}
              </div>
            </div>

            {filteredPois.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {lang === 'fa'
                  ? 'نقطه‌ای با این فیلتر در کریدور انتخابی ثبت نشده است.'
                  : 'No POIs matching this filter on the selected corridor.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredPois.map((poi) => (
                  <div
                    key={poi.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderPoiIcon(poi.type)}
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {poi.name[lang]}
                        </span>
                      </div>
                      <span className="text-xs font-mono-tabular text-amber-600 dark:text-amber-400 shrink-0">
                        ★ {poi.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                      <span>KM {poi.kmMarker}</span>
                      {poi.isOpen24h && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t.weatherWindow.open24h}</span>
                        </>
                      )}
                      {poi.fuelAvailability && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              poi.fuelAvailability === 'available'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : poi.fuelAvailability === 'limited'
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }
                          >
                            {t.weatherWindow.dieselStatus[poi.fuelAvailability]}
                          </span>
                        </>
                      )}
                      {typeof poi.queueMinutes === 'number' && poi.queueMinutes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t.weatherWindow.queue}: {poi.queueMinutes}m
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {poi.amenities[lang]}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
