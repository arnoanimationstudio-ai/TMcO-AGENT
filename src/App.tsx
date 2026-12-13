import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  CloudSun,
  Columns2,
  Cpu,
  Headphones,
  Languages,
  Moon,
  Pin,
  PinOff,
  Radio,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import {
  INITIAL_CORRIDORS,
  INITIAL_DRIVERS,
  INITIAL_HUBS,
  INITIAL_PENDING_CARGO,
  INITIAL_POIS,
  INITIAL_TICKETS,
  INITIAL_VEHICLES,
  INITIAL_WAYBILLS,
  OPERATOR_PROFILE,
} from './data/mockOperationsData';
import { getT } from './i18n/translations';
import {
  CloudflareConfig,
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  PendingCargo,
  SupportTicket,
  ThemeMode,
  TicketStatus,
  Vehicle,
  Waybill,
  WindowId,
} from './types/logistics';
import { DispatchRecommendation } from './utils/dispatchEngine';
import { StartupPreloader } from './components/StartupPreloader';
import { TelemetryStripBar } from './components/TelemetryStripBar';
import { TmcoEmblem } from './components/TmcoEmblem';
import { AiAssistantWindow } from './components/windows/AiAssistantWindow';
import { MaintenanceWaybillWindow } from './components/windows/MaintenanceWaybillWindow';
import { ProfileRbacWindow } from './components/windows/ProfileRbacWindow';
import { SmartDispatchWindow } from './components/windows/SmartDispatchWindow';
import { SupportDeskWindow } from './components/windows/SupportDeskWindow';
import { TelemetryDashboardWindow } from './components/windows/TelemetryDashboardWindow';
import { WeatherRouteWindow } from './components/windows/WeatherRouteWindow';

const WINDOW_ORDER: WindowId[] = [
  'ai-assistant',
  'telemetry',
  'weather-poi',
  'smart-dispatch',
  'maintenance-waybill',
  'support-desk',
  'profile-rbac',
];

export default function App() {
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return true;
  });

  const [lang, setLang] = useState<Language>('fa');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [primaryWindow, setPrimaryWindow] = useState<WindowId>('ai-assistant');
  const [pinnedWindow, setPinnedWindow] = useState<WindowId | null>(null);

  // Operational State
  const [vehicles, setVehicles] = useState<Vehicle[]>(INITIAL_VEHICLES);
  const [drivers, setDrivers] = useState<Driver[]>(INITIAL_DRIVERS);
  const [hubs, setHubs] = useState<LogisticsHub[]>(INITIAL_HUBS);
  const [corridors] = useState<Corridor[]>(INITIAL_CORRIDORS);
  const [pendingCargos, setPendingCargos] = useState<PendingCargo[]>(INITIAL_PENDING_CARGO);
  const [waybills, setWaybills] = useState<Waybill[]>(INITIAL_WAYBILLS);
  const [tickets, setTickets] = useState<SupportTicket[]>(INITIAL_TICKETS);

  const [cfConfig, setCfConfig] = useState<CloudflareConfig>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultConfig: CloudflareConfig = {
      mode: 'worker_proxy',
      endpointUrl: '',
      bearerToken: '',
      accountId: '',
      apiToken: '',
      corsProxyPrefix: '',
      selectedModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      simulatedMode: true,
      neuronUsageToday: 1850,
      lastUsageResetDate: today,
    };
    try {
      const saved = localStorage.getItem('tmco_cf_config');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<CloudflareConfig>;
        const usage = parsed.lastUsageResetDate === today ? (parsed.neuronUsageToday ?? 1850) : 0;
        return {
          ...defaultConfig,
          ...parsed,
          neuronUsageToday: usage,
          lastUsageResetDate: today,
        };
      }
    } catch {
      // Ignore storage error
    }
    return defaultConfig;
  });

  // Sync HTML dir/lang & dark class
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'fa' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const handleUpdateCfConfig = (next: CloudflareConfig) => {
    setCfConfig(next);
    try {
      localStorage.setItem('tmco_cf_config', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const t = getT(lang);

  // Smart Dispatch Mutation
  const handleApproveDispatch = (cargo: PendingCargo, rec: DispatchRecommendation) => {
    setPendingCargos((prev) => prev.filter((c) => c.id !== cargo.id));

    setVehicles((prev) =>
      prev.map((v) =>
        v.id === rec.vehicle.id
          ? {
              ...v,
              status: 'in_transit',
              corridorId: rec.corridor.id,
              driverId: rec.driver.id,
              progressPct: 5,
            }
          : v
      )
    );

    setDrivers((prev) =>
      prev.map((d) =>
        d.id === rec.driver.id
          ? {
              ...d,
              status: 'on_route',
              assignedVehicleId: rec.vehicle.id,
            }
          : d
      )
    );

    if (rec.destinationDock) {
      const targetDockId = rec.destinationDock.id;
      setHubs((prev) =>
        prev.map((h) =>
          h.id === cargo.destinationHubId
            ? {
                ...h,
                docks: h.docks.map((dk) =>
                  dk.id === targetDockId
                    ? {
                        ...dk,
                        status: 'occupied',
                        vehicleCode: rec.vehicle.code,
                        cargoSummary: cargo.title,
                        etaMinutes: Math.round(rec.corridor.estimatedHours * 60),
                      }
                    : dk
                ),
              }
            : h
        )
      );
    }

    const newWaybill: Waybill = {
      id: `wb-${Date.now()}`,
      waybillNumber: `TMCO-WB-1405-${Math.floor(88500 + Math.random() * 400)}`,
      cargoRef: cargo.referenceCode,
      cargoTitle: cargo.title,
      vehicleCode: rec.vehicle.code,
      plateFa: rec.vehicle.plateFa,
      plateEn: rec.vehicle.plateEn,
      driverName: rec.driver.name,
      corridorName: rec.corridor.name,
      sealId: `SL-${Math.floor(992100 + Math.random() * 800)}`,
      declaredWeightKg: Math.round(cargo.weightTons * 1000),
      verifiedWeightKg: Math.round(cargo.weightTons * 1000),
      sealVerified: true,
      slaRemainingHours: cargo.slaDeadlineHours,
      slaTotalHours: cargo.slaDeadlineHours,
      status: 'in_transit',
      issuedAt: lang === 'fa' ? 'هم‌اکنون' : 'Just now',
    };

    setWaybills((prev) => [newWaybill, ...prev]);
  };

  // Maintenance toggle
  const handleToggleVehicleMaintenance = (vehicleId: string) => {
    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== vehicleId) return v;
        if (v.status === 'maintenance') {
          return {
            ...v,
            status: 'ready',
            nextServiceKm: 12000,
            tireHealthPct: Math.max(88, v.tireHealthPct),
            brakeHealthPct: Math.max(90, v.brakeHealthPct),
          };
        }
        return { ...v, status: 'maintenance' };
      })
    );
  };

  // Waybill seal verification
  const handleVerifyWaybillSeal = (waybillId: string) => {
    setWaybills((prev) =>
      prev.map((w) =>
        w.id === waybillId
          ? {
              ...w,
              sealVerified: true,
              status: w.status === 'delayed' ? 'in_transit' : w.status,
            }
          : w
      )
    );
  };

  // Ticket creation & reply
  const handleCreateTicket = (
    ticketData: Omit<
      SupportTicket,
      'id' | 'ticketNumber' | 'createdAt' | 'messages' | 'slaMinutesRemaining' | 'status'
    >,
    initialMessage: string
  ) => {
    const nextNum = 3082 + tickets.length;
    const newTk: SupportTicket = {
      id: `tk-${Date.now()}`,
      ticketNumber: `TKT-${nextNum}`,
      ...ticketData,
      status: 'open',
      slaMinutesRemaining: ticketData.priority === 'critical' ? 20 : 60,
      createdAt: lang === 'fa' ? 'هم‌اکنون' : 'Just now',
      messages: [
        {
          id: `m-${Date.now()}`,
          sender: OPERATOR_PROFILE.name,
          role: 'operator',
          timestamp: 'NOW',
          text: initialMessage,
        },
      ],
    };
    setTickets((prev) => [newTk, ...prev]);
  };

  const handleAddTicketReply = (ticketId: string, text: string) => {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setTickets((prev) =>
      prev.map((tk) =>
        tk.id === ticketId
          ? {
              ...tk,
              messages: [
                ...tk.messages,
                {
                  id: `m-${Date.now()}`,
                  sender: OPERATOR_PROFILE.name,
                  role: 'operator',
                  timestamp: ts,
                  text,
                },
              ],
            }
          : tk
      )
    );
  };

  const handleChangeTicketStatus = (ticketId: string, nextStatus: TicketStatus) => {
    setTickets((prev) =>
      prev.map((tk) => (tk.id === ticketId ? { ...tk, status: nextStatus } : tk))
    );
  };

  const getWindowIcon = (id: WindowId) => {
    switch (id) {
      case 'ai-assistant':
        return <Bot className="w-4 h-4 shrink-0" />;
      case 'telemetry':
        return <Activity className="w-4 h-4 shrink-0" />;
      case 'weather-poi':
        return <CloudSun className="w-4 h-4 shrink-0" />;
      case 'smart-dispatch':
        return <Cpu className="w-4 h-4 shrink-0" />;
      case 'maintenance-waybill':
        return <Wrench className="w-4 h-4 shrink-0" />;
      case 'support-desk':
        return <Headphones className="w-4 h-4 shrink-0" />;
      case 'profile-rbac':
        return <ShieldCheck className="w-4 h-4 shrink-0" />;
    }
  };

  const renderWindowContent = (winId: WindowId) => {
    switch (winId) {
      case 'ai-assistant':
        return (
          <AiAssistantWindow
            lang={lang}
            config={cfConfig}
            onUpdateConfig={handleUpdateCfConfig}
            vehicles={vehicles}
            drivers={drivers}
            hubs={hubs}
            corridors={corridors}
            pendingCargos={pendingCargos}
            waybills={waybills}
            tickets={tickets}
          />
        );
      case 'telemetry':
        return (
          <TelemetryDashboardWindow
            lang={lang}
            vehicles={vehicles}
            drivers={drivers}
            hubs={hubs}
            corridors={corridors}
          />
        );
      case 'weather-poi':
        return <WeatherRouteWindow lang={lang} corridors={corridors} pois={INITIAL_POIS} />;
      case 'smart-dispatch':
        return (
          <SmartDispatchWindow
            lang={lang}
            pendingCargos={pendingCargos}
            vehicles={vehicles}
            drivers={drivers}
            hubs={hubs}
            corridors={corridors}
            dispatchedWaybills={waybills}
            onApproveDispatch={handleApproveDispatch}
          />
        );
      case 'maintenance-waybill':
        return (
          <MaintenanceWaybillWindow
            lang={lang}
            vehicles={vehicles}
            waybills={waybills}
            onToggleVehicleMaintenance={handleToggleVehicleMaintenance}
            onVerifyWaybillSeal={handleVerifyWaybillSeal}
          />
        );
      case 'support-desk':
        return (
          <SupportDeskWindow
            lang={lang}
            tickets={tickets}
            onCreateTicket={handleCreateTicket}
            onAddReply={handleAddTicketReply}
            onChangeStatus={handleChangeTicketStatus}
          />
        );
      case 'profile-rbac':
        return <ProfileRbacWindow lang={lang} />;
    }
  };

  const handleTogglePin = (winId: WindowId) => {
    if (pinnedWindow === winId) {
      setPinnedWindow(null);
    } else if (primaryWindow === winId) {
      // Pick another useful window to split
      const fallback: WindowId = winId === 'telemetry' ? 'smart-dispatch' : 'telemetry';
      setPinnedWindow(fallback);
    } else {
      setPinnedWindow(winId);
    }
  };

  const handleToggleSplitMode = () => {
    if (pinnedWindow) {
      setPinnedWindow(null);
    } else {
      setPinnedWindow(primaryWindow === 'telemetry' ? 'smart-dispatch' : 'telemetry');
    }
  };

  const tickerItems = useMemo(() => {
    if (lang === 'fa') {
      return [
        { text: 'هشدار برف شدید در گردنه شبلی (تبریز–تهران) — تردد با زنجیرچرخ', win: 'weather-poi' as WindowId },
        { text: 'تراکم ۷۴٪ در خروجی اسکله شهید رجایی بندرعباس', win: 'weather-poi' as WindowId },
        { text: `تعداد ${pendingCargos.length} محموله آماده تخصیص هوشمند در میز دیسپچ`, win: 'smart-dispatch' as WindowId },
        { text: 'تیکت فوری TKT-3081: افت فشار باد ترمز TMC-111 در حال پیگیری', win: 'support-desk' as WindowId },
      ];
    }
    return [
      { text: 'Severe snow alert on Shebli Pass (Tabriz–Tehran) — chains mandatory', win: 'weather-poi' as WindowId },
      { text: '74% outbound congestion at Bandar Abbas Shahid Rajaee Port gate', win: 'weather-poi' as WindowId },
      { text: `${pendingCargos.length} pending cargo loads awaiting Smart Dispatch allocation`, win: 'smart-dispatch' as WindowId },
      { text: 'Critical ticket TKT-3081: TMC-111 brake air pressure under field response', win: 'support-desk' as WindowId },
    ];
  }, [lang, pendingCargos.length]);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100">
      {showPreloader && (
        <StartupPreloader lang={lang} onComplete={() => setShowPreloader(false)} />
      )}

      {/* Top OS Command Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-4 px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="flex items-center gap-3 min-w-0">
          <TmcoEmblem size={34} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                {t.brandShort}
              </span>
              <span className="text-xs text-slate-400" aria-hidden="true">
                |
              </span>
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 truncate">
                {t.holdingTag}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {t.commandSubtitle}
            </p>
          </div>
        </div>

        {/* Workspace Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleSplitMode}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              pinnedWindow
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-700 dark:text-cyan-300'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>{pinnedWindow ? t.splitModeOn : t.splitModeOff}</span>
          </button>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'fa' ? 'en' : 'fa'))}
            aria-label={lang === 'fa' ? 'Switch to English' : 'تغییر زبان به فارسی'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-amber-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'fa' ? 'EN' : 'فارسی'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? t.themeDay : t.themeNight}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-cyan-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">{t.themeDay}</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-700" />
                <span className="hidden sm:inline">{t.themeNight}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setPrimaryWindow('profile-rbac')}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{OPERATOR_PROFILE.name[lang]}</span>
          </button>
        </div>
      </header>

      {/* Top Bar-Style Telemetry Strip */}
      <div className="shrink-0">
        <TelemetryStripBar
          lang={lang}
          vehicles={vehicles}
          drivers={drivers}
          hubs={hubs}
          corridors={corridors}
          onJumpWindow={(win) => setPrimaryWindow(win)}
        />
      </div>

      {/* Main OS Workspace: Dock Sidebar + Multi-Window Canvas */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Sleek OS Dock / Window Switcher */}
        <nav
          aria-label="Operational Windows Dock"
          className="lg:w-60 shrink-0 border-b lg:border-b-0 lg:border-e border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 p-2 lg:p-3 flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-y-auto"
        >
          {WINDOW_ORDER.map((winId) => {
            const isPrimary = primaryWindow === winId;
            const isPinned = pinnedWindow === winId;
            return (
              <div
                key={winId}
                className={`flex items-center justify-between gap-1 rounded-lg border transition-colors shrink-0 ${
                  isPrimary
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
                    : isPinned
                      ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
                      : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPrimaryWindow(winId)}
                  className="flex-1 flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-start whitespace-nowrap cursor-pointer min-w-0"
                >
                  {getWindowIcon(winId)}
                  <span className="truncate">{t.windowShort[winId]}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePin(winId)}
                  title={isPinned ? t.unpinWindow : t.pinWindow}
                  aria-label={`${isPinned ? t.unpinWindow : t.pinWindow}: ${t.windowShort[winId]}`}
                  className="hidden lg:inline-flex p-1.5 me-1 rounded text-slate-400 hover:text-cyan-500 transition-colors cursor-pointer"
                >
                  {isPinned ? <PinOff className="w-3.5 h-3.5 text-cyan-500" /> : <Pin className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })}
        </nav>

        {/* Window Canvas (Single or Split-Screen Dual Pane) */}
        <main className="flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto lg:overflow-hidden">
          <div
            className={`grid gap-4 h-full min-h-0 ${
              pinnedWindow ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {/* Primary Active Window */}
            <section
              aria-label={t.windows[primaryWindow]}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full overflow-hidden"
            >
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {getWindowIcon(primaryWindow)}
                  <span className="truncate">{t.windows[primaryWindow]}</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                  WIN-0{WINDOW_ORDER.indexOf(primaryWindow) + 1}
                </span>
              </div>
              <div className="p-4 flex-1 min-h-0 overflow-y-auto">
                {renderWindowContent(primaryWindow)}
              </div>
            </section>

            {/* Optional Pinned Split-Screen Window */}
            {pinnedWindow && (
              <section
                aria-label={t.windows[pinnedWindow]}
                className="rounded-xl border border-cyan-500/40 bg-white dark:bg-slate-900/90 flex flex-col min-h-[420px] lg:min-h-0 lg:h-full overflow-hidden"
              >
                <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 truncate">
                    {getWindowIcon(pinnedWindow)}
                    <span className="truncate">{t.windows[pinnedWindow]}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinnedWindow(null)}
                    aria-label={t.closeSplit}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-4 flex-1 min-h-0 overflow-y-auto">
                  {renderWindowContent(pinnedWindow)}
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      {/* Bottom Bar-Style Operations Alert Ticker */}
      <footer className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 sm:px-5 py-2 flex items-center gap-3 overflow-hidden">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
          <Radio className="w-3.5 h-3.5" />
          <span>{t.telemetryBar.tickerLabel}</span>
        </span>

        <div className="flex-1 overflow-hidden ticker-container">
          <div
            className={`flex items-center gap-8 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 ${
              lang === 'fa' ? 'animate-ticker-rtl' : 'animate-ticker-ltr'
            }`}
          >
            {tickerItems.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrimaryWindow(item.win)}
                className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
              >
                {item.text}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
