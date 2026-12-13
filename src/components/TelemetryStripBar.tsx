import React from 'react';
import { AlertTriangle, Building2, Truck, Users } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Corridor, Driver, Language, LogisticsHub, Vehicle, WindowId } from '../types/logistics';
import {
  computeAlertStats,
  computeDriverStats,
  computeFleetStats,
  computeHubDockStats,
} from '../utils/telemetryStats';

interface TelemetryStripBarProps {
  lang: Language;
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: LogisticsHub[];
  corridors: Corridor[];
  onJumpWindow: (id: WindowId) => void;
}

export const TelemetryStripBar: React.FC<TelemetryStripBarProps> = ({
  lang,
  vehicles,
  drivers,
  hubs,
  corridors,
  onJumpWindow,
}) => {
  const t = getT(lang);
  const fleet = computeFleetStats(vehicles);
  const drv = computeDriverStats(drivers);
  const hubDock = computeHubDockStats(hubs);
  const alerts = computeAlertStats(corridors);

  return (
    <section
      aria-label="Live Telemetry Bar"
      className="grid grid-cols-2 lg:grid-cols-4 gap-2 px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800/90 bg-slate-100/80 dark:bg-slate-900/75"
    >
      {/* 1. Fleet Availability */}
      <button
        type="button"
        onClick={() => onJumpWindow('telemetry')}
        className="flex flex-col gap-1.5 text-start px-2.5 sm:px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 transition-colors cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <Truck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{t.telemetryBar.fleetAvailability}</span>
          </span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-amber-400 shrink-0">
            {fleet.ready}/{fleet.total} · {fleet.availabilityPct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.round((fleet.ready / Math.max(1, fleet.total)) * 100)}%` }}
          />
          <div
            className="h-full bg-cyan-500 transition-all duration-300"
            style={{ width: `${Math.round((fleet.inTransit / Math.max(1, fleet.total)) * 100)}%` }}
          />
          <div
            className="h-full bg-amber-500 transition-all duration-300"
            style={{ width: `${Math.round((fleet.reserved / Math.max(1, fleet.total)) * 100)}%` }}
          />
        </div>
      </button>

      {/* 2. Active Drivers */}
      <button
        type="button"
        onClick={() => onJumpWindow('telemetry')}
        className="flex flex-col gap-1.5 text-start px-2.5 sm:px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 transition-colors cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <Users className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <span className="truncate">{t.telemetryBar.activeDrivers}</span>
          </span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-cyan-400 shrink-0">
            {drv.onRoute + drv.standby}/{drv.total} · {drv.activePct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
          <div
            className="h-full bg-cyan-500 transition-all duration-300"
            style={{ width: `${Math.round((drv.onRoute / Math.max(1, drv.total)) * 100)}%` }}
          />
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.round((drv.standby / Math.max(1, drv.total)) * 100)}%` }}
          />
        </div>
      </button>

      {/* 3. Hub Occupancy */}
      <button
        type="button"
        onClick={() => onJumpWindow('telemetry')}
        className="flex flex-col gap-1.5 text-start px-2.5 sm:px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-colors cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <Building2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="truncate">{t.telemetryBar.hubOccupancy}</span>
          </span>
          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-emerald-400 shrink-0">
            {hubDock.occupiedDocks}/{hubDock.totalDocks} · {hubDock.occupancyPct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              hubDock.occupancyPct > 85
                ? 'bg-amber-500'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${hubDock.occupancyPct}%` }}
          />
        </div>
      </button>

      {/* 4. Active Weather & Road Alerts */}
      <button
        type="button"
        onClick={() => onJumpWindow('weather-poi')}
        className="flex flex-col gap-1.5 text-start px-2.5 sm:px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-500/50 transition-colors cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{t.telemetryBar.weatherAlerts}</span>
          </span>
          <span className="font-mono-tabular font-semibold text-amber-600 dark:text-amber-400 shrink-0">
            {alerts.totalAlerts} ({alerts.severeWeatherCount} {lang === 'fa' ? 'بحرانی' : 'Severe'})
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
          <div
            className="h-full bg-rose-500"
            style={{ width: `${Math.min(100, alerts.severeWeatherCount * 22)}%` }}
          />
          <div
            className="h-full bg-amber-500"
            style={{ width: `${Math.min(100, alerts.warningWeatherCount * 16)}%` }}
          />
        </div>
      </button>
    </section>
  );
};
