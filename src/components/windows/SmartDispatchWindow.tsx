import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Navigation,
  PackageCheck,
  Sparkles,
  Truck,
  UserCheck,
} from 'lucide-react';
import { getT } from '../../i18n/translations';
import {
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  PendingCargo,
  Vehicle,
  Waybill,
} from '../../types/logistics';
import { DispatchRecommendation, evaluateDispatchCandidates } from '../../utils/dispatchEngine';
import { IranianPlate } from '../IranianPlate';

interface SmartDispatchWindowProps {
  lang: Language;
  pendingCargos: PendingCargo[];
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: LogisticsHub[];
  corridors: Corridor[];
  dispatchedWaybills: Waybill[];
  onApproveDispatch: (cargo: PendingCargo, rec: DispatchRecommendation) => void;
}

export const SmartDispatchWindow: React.FC<SmartDispatchWindowProps> = ({
  lang,
  pendingCargos,
  vehicles,
  drivers,
  hubs,
  corridors,
  dispatchedWaybills,
  onApproveDispatch,
}) => {
  const t = getT(lang);
  const [selectedCargoId, setSelectedCargoId] = useState<string>(pendingCargos[0]?.id ?? '');
  const [selectedRecId, setSelectedRecId] = useState<string | null>(null);
  const [dispatchFeedback, setDispatchFeedback] = useState<string | null>(null);

  const activeCargo =
    pendingCargos.find((c) => c.id === selectedCargoId) ?? pendingCargos[0] ?? null;

  const recommendations = useMemo(() => {
    if (!activeCargo) return [];
    return evaluateDispatchCandidates(activeCargo, vehicles, drivers, hubs, corridors);
  }, [activeCargo, vehicles, drivers, hubs, corridors]);

  const activeRec =
    recommendations.find((r) => r.id === selectedRecId) ?? recommendations[0] ?? null;

  const handleDispatch = () => {
    if (!activeCargo || !activeRec) return;
    onApproveDispatch(activeCargo, activeRec);
    setSelectedRecId(null);
    setDispatchFeedback(
      `${t.dispatchWindow.dispatchedSuccess} (${activeCargo.referenceCode} → ${activeRec.vehicle.code})`
    );
    window.setTimeout(() => setDispatchFeedback(null), 4000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{t.dispatchWindow.title}</span>
        </h2>
        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
          {t.dispatchWindow.pendingLoads}: {pendingCargos.length} · {t.dispatchWindow.dispatchedLoads}: {dispatchedWaybills.length}
        </span>
      </div>

      {dispatchFeedback && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{dispatchFeedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Pending Cargo Queue */}
        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.dispatchWindow.pendingLoads}
          </h3>

          {pendingCargos.length === 0 ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-xs text-emerald-600 dark:text-emerald-400">
              {t.dispatchWindow.noPendingLoads}
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingCargos.map((cargo) => {
                const origin = hubs.find((h) => h.id === cargo.originHubId);
                const dest = hubs.find((h) => h.id === cargo.destinationHubId);
                const isSelected = activeCargo?.id === cargo.id;

                return (
                  <button
                    key={cargo.id}
                    type="button"
                    onClick={() => {
                      setSelectedCargoId(cargo.id);
                      setSelectedRecId(null);
                    }}
                    className={`w-full text-start p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
                        {cargo.referenceCode}
                      </span>
                      <span
                        className={`font-semibold ${
                          cargo.priority === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : cargo.priority === 'high'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {t.dispatchWindow.priorityLabels[cargo.priority]} · {t.dispatchWindow.slaHours}: {cargo.slaDeadlineHours}h
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {cargo.title[lang]}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                      <span>
                        {origin?.city[lang]} → {dest?.city[lang]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{t.vehicleTypes[cargo.requiredVehicleType]}</span>
                      {cargo.requiresColdChain && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-cyan-600 dark:text-cyan-400">
                            {t.dispatchWindow.coldChain}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Cross-Panel Smart Recommendation Engine */}
        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>{t.dispatchWindow.smartEngineTitle}</span>
          </h3>

          {!activeCargo || !activeRec ? (
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500 dark:text-slate-400">
              {t.dispatchWindow.selectLoadPrompt}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              {/* Top Match Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  {activeRec.isOptimal && (
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-0.5">
                      {t.dispatchWindow.optimalBadge}
                    </div>
                  )}
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {activeCargo.title[lang]}
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.dispatchWindow.matchScore}
                  </div>
                  <div className="text-xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400">
                    {activeRec.matchScore}%
                  </div>
                </div>
              </div>

              {/* 4-Slot Allocation Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5 overflow-hidden">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>{t.dispatchWindow.vehicleLabel}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                      {activeRec.vehicle.code} ({t.vehicleTypes[activeRec.vehicle.type]})
                    </span>
                    <IranianPlate
                      plateFa={activeRec.vehicle.plateFa}
                      plateEn={activeRec.vehicle.plateEn}
                      lang={lang}
                    />
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{t.dispatchWindow.driverLabel}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {activeRec.driver.name[lang]} ·{' '}
                    <span className="font-mono-tabular text-emerald-600 dark:text-emerald-400">
                      {activeRec.driver.remainingDriveHours}h
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t.dispatchWindow.routeLabel}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {activeRec.corridor.name[lang]} · {t.weatherWindow.trafficLabels[activeRec.corridor.trafficLevel]}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <PackageCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t.dispatchWindow.dockLabel}</span>
                  </div>
                  <div className="text-xs font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
                    {activeRec.destinationDock
                      ? `${activeRec.destinationDock.code} (${t.telemetryWindow.emptyDocks})`
                      : lang === 'fa'
                        ? 'صف تخلیه'
                        : 'Staging Queue'}
                  </div>
                </div>
              </div>

              {/* Reasoning & Warnings */}
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  {t.dispatchWindow.whySelected}
                </div>
                <ul className="space-y-1">
                  {activeRec.reasons.map((r, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{r[lang]}</span>
                    </li>
                  ))}
                  {activeRec.warnings.map((w, i) => (
                    <li
                      key={`w-${i}`}
                      className="flex items-start gap-2 text-amber-700 dark:text-amber-300"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w[lang]}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action CTA */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleDispatch}
                  className="px-5 py-2.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.dispatchWindow.approveDispatch}
                </button>
              </div>

              {/* Alternative Candidates */}
              {recommendations.length > 1 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t.dispatchWindow.alternativesTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {recommendations.slice(1).map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => setSelectedRecId(alt.id)}
                        className={`p-2.5 rounded-lg border text-start text-xs transition-colors cursor-pointer ${
                          activeRec.id === alt.id
                            ? 'border-cyan-500 bg-cyan-500/10'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex justify-between font-mono-tabular font-semibold">
                          <span>{alt.vehicle.code}</span>
                          <span className="text-cyan-600 dark:text-cyan-400">{alt.matchScore}%</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {alt.driver.name[lang]}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
