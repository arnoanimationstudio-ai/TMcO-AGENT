import React, { useState } from 'react';
import { Building2, Navigation, Truck, Users } from 'lucide-react';
import { getT } from '../../i18n/translations';
import {
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  Vehicle,
  VehicleType,
} from '../../types/logistics';
import {
  computeDriverStats,
  computeFleetStats,
  computeHubDockStats,
} from '../../utils/telemetryStats';
import { IranianPlate } from '../IranianPlate';

interface TelemetryDashboardWindowProps {
  lang: Language;
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: LogisticsHub[];
  corridors: Corridor[];
}

export const TelemetryDashboardWindow: React.FC<TelemetryDashboardWindowProps> = ({
  lang,
  vehicles,
  drivers,
  hubs,
  corridors,
}) => {
  const t = getT(lang);
  const [selectedType, setSelectedType] = useState<'all' | VehicleType>('all');

  const filteredVehicles =
    selectedType === 'all' ? vehicles : vehicles.filter((v) => v.type === selectedType);

  const fleetStats = computeFleetStats(filteredVehicles);
  const driverStats = computeDriverStats(drivers);
  const hubDockStats = computeHubDockStats(hubs);

  const vehicleTypesList: Array<'all' | VehicleType> = [
    'all',
    'curtainside',
    'double_axle',
    'box_light',
    'reefer',
  ];

  const getStatusTextColor = (status: Vehicle['status']) => {
    if (status === 'ready') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'in_transit') return 'text-cyan-600 dark:text-cyan-400';
    if (status === 'reserved') return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  return (
    <div className="space-y-6">
      {/* Header + Vehicle Type Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Truck className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{t.telemetryWindow.title}</span>
        </h2>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          {vehicleTypesList.map((typeKey) => (
            <button
              key={typeKey}
              type="button"
              onClick={() => setSelectedType(typeKey)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedType === typeKey
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {typeKey === 'all' ? t.telemetryWindow.filterAllTypes : t.vehicleTypes[typeKey]}
            </button>
          ))}
        </div>
      </div>

      {/* 1. Fleet Status Segmented Bars & Vehicle Breakdown */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.telemetryWindow.fleetBreakdown}
          </h3>
          <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
            {t.telemetryWindow.totalVehicles}: {fleetStats.total} · {fleetStats.availabilityPct}%
          </span>
        </div>

        {/* Multi-segment horizontal fleet bar */}
        <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
          <div
            className="h-full bg-emerald-500"
            style={{ width: `${(fleetStats.ready / Math.max(1, fleetStats.total)) * 100}%` }}
            title={t.vehicleStatuses.ready}
          />
          <div
            className="h-full bg-cyan-500"
            style={{ width: `${(fleetStats.inTransit / Math.max(1, fleetStats.total)) * 100}%` }}
            title={t.vehicleStatuses.in_transit}
          />
          <div
            className="h-full bg-amber-500"
            style={{ width: `${(fleetStats.reserved / Math.max(1, fleetStats.total)) * 100}%` }}
            title={t.vehicleStatuses.reserved}
          />
          <div
            className="h-full bg-rose-500"
            style={{ width: `${(fleetStats.maintenance / Math.max(1, fleetStats.total)) * 100}%` }}
            title={t.vehicleStatuses.maintenance}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">{t.vehicleStatuses.ready}</div>
            <div className="text-lg font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400 mt-0.5">
              {fleetStats.ready}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">{t.vehicleStatuses.in_transit}</div>
            <div className="text-lg font-bold font-mono-tabular text-cyan-600 dark:text-cyan-400 mt-0.5">
              {fleetStats.inTransit}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">{t.vehicleStatuses.reserved}</div>
            <div className="text-lg font-bold font-mono-tabular text-amber-600 dark:text-amber-400 mt-0.5">
              {fleetStats.reserved}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">{t.vehicleStatuses.maintenance}</div>
            <div className="text-lg font-bold font-mono-tabular text-rose-600 dark:text-rose-400 mt-0.5">
              {fleetStats.maintenance}
            </div>
          </div>
        </div>

        {/* Compact Vehicle Table with Iranian Plates */}
        <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-2 font-medium text-start">{lang === 'fa' ? 'کد ناوگان' : 'Unit'}</th>
                <th className="py-2 font-medium text-start">{t.telemetryWindow.plate}</th>
                <th className="py-2 font-medium text-start">{lang === 'fa' ? 'نوع' : 'Type'}</th>
                <th className="py-2 font-medium text-start">{lang === 'fa' ? 'هاب فعلی' : 'Hub'}</th>
                <th className="py-2 font-medium text-start">{lang === 'fa' ? 'وضعیت' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredVehicles.slice(0, 8).map((v) => {
                const hub = hubs.find((h) => h.id === v.hubId);
                return (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                      {v.code}
                    </td>
                    <td className="py-2">
                      <IranianPlate plateFa={v.plateFa} plateEn={v.plateEn} lang={lang} />
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {t.vehicleTypes[v.type]}
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {hub ? hub.city[lang] : v.hubId}
                    </td>
                    <td className={`py-2 font-medium ${getStatusTextColor(v.status)}`}>
                      {t.vehicleStatuses[v.status]}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Drivers Status & Active Corridors Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Drivers */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-500 shrink-0" />
              <span>{t.telemetryWindow.driversPanel}</span>
            </h3>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {driverStats.onRoute} / {driverStats.standby} / {driverStats.mandatoryRest}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">{t.driverStatuses.on_route}</div>
              <div className="font-mono-tabular text-base font-bold text-cyan-600 dark:text-cyan-400">
                {driverStats.onRoute}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">{t.driverStatuses.standby}</div>
              <div className="font-mono-tabular text-base font-bold text-emerald-600 dark:text-emerald-400">
                {driverStats.standby}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">{t.driverStatuses.mandatory_rest}</div>
              <div className="font-mono-tabular text-base font-bold text-amber-600 dark:text-amber-400">
                {driverStats.mandatoryRest}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1 max-h-60 overflow-y-auto">
            {drivers.slice(0, 7).map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800/70 last:border-0"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {d.name[lang]}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {d.code} · {t.driverStatuses[d.status]}
                  </div>
                </div>
                <div className="w-28 shrink-0">
                  <div className="flex justify-between text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 mb-1">
                    <span>{d.remainingDriveHours}h</span>
                    <span>{t.telemetryWindow.hoursLeft}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        d.remainingDriveHours >= 6
                          ? 'bg-emerald-500'
                          : d.remainingDriveHours >= 3
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, d.remainingDriveHours * 10)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Active Corridors */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Navigation className="w-4 h-4 text-amber-500 shrink-0" />
            <span>{t.telemetryWindow.corridorsPanel}</span>
          </h3>

          <div className="space-y-3.5">
            {corridors.map((cor) => (
              <div key={cor.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {cor.name[lang]}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {cor.activeVehiclesCount} {t.telemetryWindow.activeTrucks} · {cor.distanceKm} km · {cor.avgProgressPct}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      cor.trafficLevel === 'bottleneck'
                        ? 'bg-amber-500'
                        : cor.trafficLevel === 'heavy'
                          ? 'bg-orange-500'
                          : 'bg-cyan-500'
                    }`}
                    style={{ width: `${cor.avgProgressPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 3. Logistics Hubs Capacity & Loading Docks Grid */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t.telemetryWindow.hubsPanel} & {t.telemetryWindow.docksPanel}</span>
          </h3>
          <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
            {t.telemetryWindow.occupiedDocks}: {hubDockStats.occupiedDocks} · {t.telemetryWindow.emptyDocks}: {hubDockStats.emptyDocks}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hubs.map((hub) => {
            const palletPct = Math.round((hub.usedPallets / hub.totalPallets) * 100);
            const emptyCount = hub.docks.filter((d) => d.status === 'empty').length;
            const occupiedCount = hub.docks.length - emptyCount;

            return (
              <div
                key={hub.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {hub.name[lang]}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                      {hub.code} · {t.telemetryWindow.hubLoadLevels[hub.loadLevel]}
                    </div>
                  </div>
                  <span className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-amber-400">
                    {palletPct}%
                  </span>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400 mb-1">
                    <span>
                      {hub.usedPallets.toLocaleString()} / {hub.totalPallets.toLocaleString()} {t.telemetryWindow.pallets}
                    </span>
                    <span>
                      {hub.usedTonnage.toLocaleString()} / {hub.totalTonnage.toLocaleString()} {t.telemetryWindow.tons}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        palletPct >= 90
                          ? 'bg-rose-500'
                          : palletPct >= 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${palletPct}%` }}
                    />
                  </div>
                </div>

                {/* Visual Loading Docks Bar Grid */}
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    <span>
                      {t.telemetryWindow.occupiedDocks}: <strong className="font-mono-tabular text-amber-600 dark:text-amber-400">{occupiedCount}</strong> ·{' '}
                      {t.telemetryWindow.emptyDocks}: <strong className="font-mono-tabular text-emerald-600 dark:text-emerald-400">{emptyCount}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {hub.docks.map((dock) => (
                      <div
                        key={dock.id}
                        title={
                          dock.status === 'occupied'
                            ? `${dock.code}: ${dock.vehicleCode ?? ''} (${dock.cargoSummary?.[lang] ?? ''})`
                            : `${dock.code}: ${t.telemetryWindow.emptyDocks}`
                        }
                        className={`px-2 py-1.5 rounded border text-center text-[11px] font-mono-tabular ${
                          dock.status === 'occupied'
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        <div className="font-semibold">{dock.code}</div>
                        <div className="text-[10px] truncate">
                          {dock.status === 'occupied' ? dock.vehicleCode : t.telemetryWindow.emptyDocks}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
