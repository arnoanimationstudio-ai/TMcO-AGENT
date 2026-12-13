import React, { useState } from 'react';
import { CheckCircle2, FileCheck2, Fuel, Wrench } from 'lucide-react';
import { getT } from '../../i18n/translations';
import { Language, Vehicle, Waybill } from '../../types/logistics';
import { IranianPlate } from '../IranianPlate';

interface MaintenanceWaybillWindowProps {
  lang: Language;
  vehicles: Vehicle[];
  waybills: Waybill[];
  onToggleVehicleMaintenance: (vehicleId: string) => void;
  onVerifyWaybillSeal: (waybillId: string) => void;
}

export const MaintenanceWaybillWindow: React.FC<MaintenanceWaybillWindowProps> = ({
  lang,
  vehicles,
  waybills,
  onToggleVehicleMaintenance,
  onVerifyWaybillSeal,
}) => {
  const t = getT(lang);
  const [activeTab, setActiveTab] = useState<'maintenance' | 'waybills'>('maintenance');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{t.maintenanceWindow.title}</span>
        </h2>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'maintenance'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.maintenanceWindow.maintenanceTab}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('waybills')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'waybills'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.maintenanceWindow.waybillTab} ({waybills.length})
          </button>
        </div>
      </div>

      {activeTab === 'maintenance' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {vehicles.slice(0, 10).map((v) => {
            const fuelDelta = Number((v.fuelConsumptionL100 - v.baselineFuelL100).toFixed(1));
            const needsService = v.nextServiceKm <= 1500 || v.tireHealthPct < 70 || v.brakeHealthPct < 70;

            return (
              <div
                key={v.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                      {v.code}
                    </span>
                    <IranianPlate plateFa={v.plateFa} plateEn={v.plateEn} lang={lang} />
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      v.status === 'maintenance'
                        ? 'text-rose-600 dark:text-rose-400'
                        : needsService
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {t.vehicleStatuses[v.status]}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">{t.maintenanceWindow.odometer}</div>
                    <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {v.odometerKm.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">{t.maintenanceWindow.nextService}</div>
                    <div
                      className={`font-mono-tabular font-semibold ${
                        v.nextServiceKm <= 1500
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {v.nextServiceKm.toLocaleString()} km
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Fuel className="w-3 h-3" />
                      <span>{t.maintenanceWindow.fuelVariance}</span>
                    </div>
                    <div
                      dir="ltr"
                      className={`font-mono-tabular font-semibold ${
                        fuelDelta > 1.5
                          ? 'text-rose-600 dark:text-rose-400'
                          : fuelDelta <= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {fuelDelta > 0 ? `+${fuelDelta}` : fuelDelta} L/100km
                    </div>
                  </div>
                </div>

                {/* Tire & Brake Health Bars */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-500 dark:text-slate-400">{t.maintenanceWindow.tireHealth}</span>
                      <span className="font-mono-tabular font-semibold">{v.tireHealthPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          v.tireHealthPct < 70
                            ? 'bg-rose-500'
                            : v.tireHealthPct < 82
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${v.tireHealthPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-500 dark:text-slate-400">{t.maintenanceWindow.brakeHealth}</span>
                      <span className="font-mono-tabular font-semibold">{v.brakeHealthPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${
                          v.brakeHealthPct < 70
                            ? 'bg-rose-500'
                            : v.brakeHealthPct < 82
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${v.brakeHealthPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {v.status !== 'in_transit' && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onToggleVehicleMaintenance(v.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        v.status === 'maintenance'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {v.status === 'maintenance'
                        ? t.maintenanceWindow.completeService
                        : t.maintenanceWindow.sendToRepair}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <th className="p-3 font-medium text-start">{t.maintenanceWindow.waybillNo}</th>
                <th className="p-3 font-medium text-start">{lang === 'fa' ? 'ناوگان و راننده' : 'Unit & Driver'}</th>
                <th className="p-3 font-medium text-start">{lang === 'fa' ? 'مسیر' : 'Corridor'}</th>
                <th className="p-3 font-medium text-start">{t.maintenanceWindow.sealId}</th>
                <th className="p-3 font-medium text-start">{t.maintenanceWindow.weightCheck}</th>
                <th className="p-3 font-medium text-start">{t.maintenanceWindow.slaCountdown}</th>
                <th className="p-3 font-medium text-start">{lang === 'fa' ? 'اقدام' : 'Compliance'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {waybills.map((wb) => {
                const slaPct = Math.max(
                  0,
                  Math.min(100, Math.round((wb.slaRemainingHours / Math.max(1, wb.slaTotalHours)) * 100))
                );
                return (
                  <tr key={wb.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3">
                      <div className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                        {wb.waybillNumber}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {wb.cargoTitle[lang]}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-mono-tabular font-semibold">{wb.vehicleCode}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {wb.driverName[lang]}
                      </div>
                    </td>
                    <td className="p-3 text-slate-700 dark:text-slate-300">
                      <div>{wb.corridorName[lang]}</div>
                      <div className="text-[11px] text-amber-600 dark:text-amber-400">
                        {t.maintenanceWindow.waybillStatuses[wb.status]}
                      </div>
                    </td>
                    <td className="p-3 font-mono-tabular text-slate-700 dark:text-slate-300">
                      {wb.sealId}
                    </td>
                    <td className="p-3 font-mono-tabular">
                      <div>{wb.verifiedWeightKg.toLocaleString()} kg</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        / {wb.declaredWeightKg.toLocaleString()} kg
                      </div>
                    </td>
                    <td className="p-3 w-36">
                      <div className="flex justify-between font-mono-tabular text-[11px] mb-1">
                        <span>{wb.slaRemainingHours}h</span>
                        <span>{slaPct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full ${
                            wb.status === 'delayed' ? 'bg-rose-500' : 'bg-cyan-500'
                          }`}
                          style={{ width: `${slaPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="p-3">
                      {wb.sealVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t.maintenanceWindow.verified}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onVerifyWaybillSeal(wb.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>{t.maintenanceWindow.verifySeal}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
