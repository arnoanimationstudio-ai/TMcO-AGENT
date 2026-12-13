import {
  CloudflareFreeModel,
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  PendingCargo,
  SupportTicket,
  Vehicle,
  Waybill,
} from '../types/logistics';
import {
  computeAlertStats,
  computeDriverStats,
  computeFleetStats,
  computeHubDockStats,
} from './telemetryStats';

export interface LiveTelemetryContext {
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: LogisticsHub[];
  corridors: Corridor[];
  pendingCargos: PendingCargo[];
  waybills: Waybill[];
  tickets: SupportTicket[];
}

export interface CloudflareModelMeta {
  id: CloudflareFreeModel;
  name: string;
  badge: { fa: string; en: string };
  description: { fa: string; en: string };
  costTier: 'high' | 'fast' | 'balanced' | 'light';
  baseNeuronCost: number;
}

export const CLOUDFLARE_FREE_MODELS: CloudflareModelMeta[] = [
  {
    id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    name: 'Llama 3.3 70B Instruct (FP8 Fast)',
    badge: { fa: 'استنتاج پیشرفته و عمیق', en: 'High-Reasoning Operational' },
    description: {
      fa: 'بهترین عملکرد تحلیلی برای گزارش‌های استراتژیک دیسپچ و ریشه‌یابی تأخیرها',
      en: 'High-reasoning model for complex dispatch trade-offs and bottleneck synthesis',
    },
    costTier: 'high',
    baseNeuronCost: 750,
  },
  {
    id: '@cf/meta/llama-3.1-8b-instruct',
    name: 'Llama 3.1 8B Instruct',
    badge: { fa: 'فوق‌سریع و کم‌مصرف', en: 'Ultra-Fast & Low-Neuron' },
    description: {
      fa: 'پاسخ‌دهی زیر ۱ ثانیه با حداقل مصرف نورون برای پایش روزمره ناوگان',
      en: 'Sub-second response time with minimal neuron footprint for routine queries',
    },
    costTier: 'fast',
    baseNeuronCost: 250,
  },
  {
    id: '@cf/google/gemma-3-12b-it',
    name: 'Gemma 3 12B IT',
    badge: { fa: 'دقت زبانی بالا (FA/EN)', en: 'Multilingual Persian / English' },
    description: {
      fa: 'دقت عالی در نگارش رسمی فارسی لجستیکی و اصطلاحات باربری بین‌شهری',
      en: 'Balanced multilingual proficiency with accurate Persian freight terminology',
    },
    costTier: 'balanced',
    baseNeuronCost: 400,
  },
  {
    id: '@cf/mistral/mistral-7b-instruct-v0.1',
    name: 'Mistral 7B Instruct v0.1',
    badge: { fa: 'چک‌لیست و مانیتورینگ سبک', en: 'Lightweight Status Checks' },
    description: {
      fa: 'پاسخ‌های فشرده و نقطه‌ای برای بررسی وضعیت سکوها و ناوگان آماده',
      en: 'Compact point-form responses for rapid dock checks and driver lookups',
    },
    costTier: 'light',
    baseNeuronCost: 200,
  },
];

export function estimateNeuronUsage(model: CloudflareFreeModel, promptLength: number = 200): number {
  const meta = CLOUDFLARE_FREE_MODELS.find((m) => m.id === model);
  const base = meta?.baseNeuronCost ?? 350;
  // Estimate ~1.2 neurons per character of input/output variance
  const variance = Math.min(250, Math.round(promptLength * 0.4));
  return Math.min(1200, base + variance);
}

export function serializeTelemetrySystemPrompt(
  ctx: LiveTelemetryContext,
  lang: Language,
  modelId: CloudflareFreeModel
): string {
  const fleet = computeFleetStats(ctx.vehicles);
  const drivers = computeDriverStats(ctx.drivers);
  const hubDock = computeHubDockStats(ctx.hubs);
  const alerts = computeAlertStats(ctx.corridors);

  const readyVehiclesStr = ctx.vehicles
    .filter((v) => v.status === 'ready')
    .map((v) => `${v.code} (${v.type}, ${v.plateFa}, Hub:${v.hubId}, Cap:${v.capacityTons}T)`)
    .join(', ');

  const inTransitVehiclesStr = ctx.vehicles
    .filter((v) => v.status === 'in_transit')
    .map((v) => `${v.code} (Corridor:${v.corridorId ?? 'active'}, Progress:${v.progressPct ?? 50}%)`)
    .join(', ');

  const maintenanceVehiclesStr = ctx.vehicles
    .filter((v) => v.status === 'maintenance')
    .map((v) => `${v.code} (Tire:${v.tireHealthPct}%, Brake:${v.brakeHealthPct}%)`)
    .join(', ');

  const standbyDriversStr = ctx.drivers
    .filter((d) => d.status === 'standby')
    .map((d) => `${d.name.fa} / ${d.name.en} (${d.remainingDriveHours}h remaining, ${d.licenseGrade})`)
    .join(', ');

  const hubsSummaryStr = ctx.hubs
    .map((h) => {
      const emptyDocks = h.docks.filter((d) => d.status === 'empty').map((d) => d.code).join('/');
      const occupiedDocks = h.docks.filter((d) => d.status === 'occupied').map((d) => d.code).join('/');
      return `${h.name.fa} (${h.code}): Pallets ${h.usedPallets}/${h.totalPallets} (${Math.round((h.usedPallets / h.totalPallets) * 100)}%), Occupied Bays: [${occupiedDocks || 'none'}], Empty Available Bays: [${emptyDocks || 'none'}]`;
    })
    .join('\n');

  const corridorsSummaryStr = ctx.corridors
    .map((c) => {
      const weatherAlerts = c.weatherSegments
        .filter((w) => w.severity !== 'clear')
        .map((w) => `${w.segmentName.fa}: ${w.condition} (${w.severity}) ${w.alertText?.fa ?? ''}`)
        .join('; ');
      const roadworks = c.constructionZones
        .map((cz) => `${cz.location.fa} (+${cz.delayMinutes}m delay)`)
        .join('; ');
      return `Corridor ${c.name.fa} (${c.name.en}): Congestion ${c.congestionPct}%, Trucks:${c.activeVehiclesCount}, Weather:[${weatherAlerts || 'Clear/Nominal'}], Roadworks:[${roadworks || 'None'}]`;
    })
    .join('\n');

  const pendingCargosStr = ctx.pendingCargos
    .map(
      (pc) =>
        `Load ${pc.referenceCode}: "${pc.title.fa}", Weight:${pc.weightTons}T, Type:${pc.requiredVehicleType}, Route:${pc.originHubId}->${pc.destinationHubId}, SLA:${pc.slaDeadlineHours}h, ColdChain:${pc.requiresColdChain ? 'YES' : 'NO'}, Priority:${pc.priority}`
    )
    .join('\n');

  const openTicketsStr = ctx.tickets
    .filter((t) => t.status !== 'resolved')
    .map((t) => `Ticket ${t.ticketNumber} [${t.priority}]: ${t.title} (${t.relatedUnit}, SLA ${t.slaMinutesRemaining}m left)`)
    .join('\n');

  const activeWaybillsStr = ctx.waybills
    .slice(0, 5)
    .map((wb) => `${wb.waybillNumber} (${wb.vehicleCode}, Seal:${wb.sealVerified ? 'OK' : 'PENDING'}, SLA:${wb.slaRemainingHours}h)`)
    .join(', ');

  const isPersian = lang === 'fa';

  return `You are the Senior Operational Fleet Telemetry & Dispatch Intelligence AI Analyst for TMCO (شرکت مدیریت تأمین لجستیک نوین ایده پارس - تمکو), the specialized road-freight supply management subsidiary of Fakher Holding (هلدینگ فاخر).

TARGET MODEL: ${modelId}
TARGET LANGUAGE: ${isPersian ? 'Persian (فارسی - formal, authoritative Iranian road-freight & logistics terminology)' : 'English (technical logistics operations)'}

=======================
LIVE TMCO TELEMETRY SNAPSHOT (REAL-TIME GROUND TRUTH)
=======================
1. FLEET TELEMETRY (${fleet.total} Total Vehicles, ${fleet.availabilityPct}% Fleet Availability):
- Empty & Ready for Dispatch (${fleet.ready}): ${readyVehiclesStr || 'None'}
- In-Transit On Corridors (${fleet.inTransit}): ${inTransitVehiclesStr || 'None'}
- Reserved (${fleet.reserved})
- In Maintenance Workshop (${fleet.maintenance}): ${maintenanceVehiclesStr || 'None'}

2. DRIVERS DUTY STATUS (${drivers.total} Drivers):
- On-Route: ${drivers.onRoute}
- Standby Ready: ${drivers.standby} (${standbyDriversStr})
- In Mandatory Legal Rest: ${drivers.mandatoryRest}

3. LOGISTICS HUBS & LOADING DOCK BAYS (${hubDock.totalDocks} Total Bays, ${hubDock.occupiedDocks} Occupied, ${hubDock.emptyDocks} Empty, ${hubDock.occupancyPct}% Network Pallet Load):
${hubsSummaryStr}

4. MONITORED CORRIDORS, ROAD TRAFFIC & SEVERE WEATHER (${alerts.totalAlerts} Active Alerts):
${corridorsSummaryStr}

5. PENDING CARGO LOAD QUEUE (${ctx.pendingCargos.length} Awaiting Dispatch):
${pendingCargosStr || 'All queues cleared.'}

6. ACTIVE WAYBILLS & SLA TRACKING:
${activeWaybillsStr}

7. OPEN FIELD & DRIVER SUPPORT TICKETS:
${openTicketsStr || 'No open field tickets.'}

=======================
RESPONSE INSTRUCTIONS:
=======================
- Ground your analysis strictly in the live TMCO data provided above.
- Address questions accurately using specific fleet codes (e.g. TMC-102), hub names (e.g. هاب شورآباد تهران، هاب شهید رجایی بندرعباس), driver names, and road corridors.
- If asked for a report, provide structured Markdown with clear operational headers (###), bold KPI highlights (**...**), clean bullet points, and concrete dispatch recommendations.
- Keep output concise, professional, and directly actionable for central logistics dispatchers.
${isPersian ? 'تمامی پاسخ‌ها باید به زبان فارسی رسمی، حرفه‌ای و منطبق بر اصطلاحات تخصصی ترابری و لجستیک کشور ارائه شوند.' : 'Respond in crisp, professional English for logistics command personnel.'}`;
}

export function generateSimulatedAiReport(
  prompt: string,
  lang: Language,
  ctx: LiveTelemetryContext,
  modelId: CloudflareFreeModel = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
): string {
  const fleet = computeFleetStats(ctx.vehicles);
  const drivers = computeDriverStats(ctx.drivers);
  const hubDock = computeHubDockStats(ctx.hubs);
  const alerts = computeAlertStats(ctx.corridors);

  const normalized = prompt.toLowerCase();
  const isIsfahanQuery =
    normalized.includes('اصفهان') ||
    normalized.includes('isfahan') ||
    normalized.includes('گلوگاه') ||
    normalized.includes('bottleneck');
  const isDriverWeatherQuery =
    normalized.includes('رانند') ||
    normalized.includes('جوی') ||
    normalized.includes('driver') ||
    normalized.includes('weather');
  const isDockWaybillQuery =
    normalized.includes('سکو') ||
    normalized.includes('بارنامه') ||
    normalized.includes('بندر') ||
    normalized.includes('dock') ||
    normalized.includes('waybill') ||
    normalized.includes('sla');

  const tehIsfCorridor = ctx.corridors.find((c) => c.id === 'cor-teh-isf');
  const bndTehCorridor = ctx.corridors.find((c) => c.id === 'cor-bnd-teh');
  const tbzTehCorridor = ctx.corridors.find((c) => c.id === 'cor-tbz-teh');

  const openTickets = ctx.tickets.filter((t) => t.status !== 'resolved');
  const delayedWaybills = ctx.waybills.filter((w) => w.status === 'delayed' || !w.sealVerified);

  const modelBadge = CLOUDFLARE_FREE_MODELS.find((m) => m.id === modelId)?.name ?? modelId;

  if (lang === 'fa') {
    if (isIsfahanQuery && tehIsfCorridor) {
      return [
        `### تحلیل عملیاتی گلوگاه‌های کریدور تهران – اصفهان (${tehIsfCorridor.distanceKm} کیلومتر)`,
        `*مدل پردازشگر: ${modelBadge} | داده‌های زنده تله‌متری TMCO*`,
        ``,
        `**۱. وضعیت تردد و ترافیک زنده:**`,
        `- سطح تراکم فعلی: **${tehIsfCorridor.congestionPct}٪** (${tehIsfCorridor.trafficLevel === 'moderate' ? 'نیمه‌سنگین' : 'سنگین'}) با **${tehIsfCorridor.activeVehiclesCount} دستگاه** ناوگان فعال تمکو در مسیر.`,
        `- گلوگاه راهداری: ${tehIsfCorridor.constructionZones[0]?.location.fa ?? 'مورد بحرانی ثبت نشده'} (تأخیر تخمینی **${tehIsfCorridor.constructionZones[0]?.delayMinutes ?? 0} دقیقه**).`,
        ``,
        `**۲. پایش جوی مقاطع کریدور:**`,
        ...tehIsfCorridor.weatherSegments.map(
          (s) =>
            `- **${s.segmentName.fa}**: دما ${s.tempC}°C · باد ${s.windKmh} km/h · دید ${s.visibilityKm} km${s.alertText ? ` — هشدار: ${s.alertText.fa}` : ''}`
        ),
        ``,
        `**۳. ظرفیت تخلیه و آمادگی دیسپچ:**`,
        `- هاب اصفهان دارای **${ctx.hubs.find((h) => h.id === 'hub-isfahan')?.docks.filter((d) => d.status === 'empty').length ?? 0} سکوی خالی** آماده پذیرش است.`,
        `- پیشنهاد عملیاتی: اعزام تریلی‌های چادری با سرعت مطمئنه در محدوده نطنز به‌علت باد جانبی و زمان‌بندی خروج پیش از ساعت اوج ترافیک قم–کاشان.`,
      ].join('\n');
    }

    if (isDriverWeatherQuery) {
      const standbyDrivers = ctx.drivers.filter((d) => d.status === 'standby');
      return [
        `### خلاصه وضعیت رانندگان آماده اعزام و هشدارهای جوی سراسری`,
        `*مدل پردازشگر: ${modelBadge} | استخراج‌شده از تله‌متری AVL ناوگان*`,
        ``,
        `**۱. آمار نیروی انسانی ناوگان (${drivers.total} راننده):**`,
        `- در حال عملیات: **${drivers.onRoute} نفر** | آماده‌باش اعزام: **${drivers.standby} نفر** | استراحت اجباری قانونی: **${drivers.mandatoryRest} نفر**`,
        `- رانندگان آماده با بیشترین ساعت مجاز: ${standbyDrivers.slice(0, 3).map((d) => `${d.name.fa} (${d.remainingDriveHours} ساعت)`).join('، ')}.`,
        ``,
        `**۲. هشدارهای فعال جوی و جاده‌ای (${alerts.totalAlerts} مورد):**`,
        `- محور تبریز–تهران (گردنه شبلی): ${tbzTehCorridor?.weatherSegments[0]?.alertText?.fa ?? 'نیاز به پایش'}`,
        `- محور بندرعباس–تهران (سیرجان): ${bndTehCorridor?.weatherSegments[0]?.alertText?.fa ?? 'پایش عادی'}`,
        `- محور تهران–مشهد (نیشابور): مه غلیظ و کاهش دید افقی به ۱.۴ کیلومتر.`,
        ``,
        `**۳. دستورالعمل دیسپچ:**`,
        `- تخصیص بارهای فوری کریدور تهران–مشهد و تبریز–تهران صرفاً به رانندگان با حداقل ۸ ساعت ظرفیت رانندگی مجاز و تجهیز کامل زنجیرچرخ انجام شود.`,
      ].join('\n');
    }

    if (isDockWaybillQuery) {
      return [
        `### گزارش بهره‌وری سکوهای بارگیری و ریسک SLA بارنامه‌ها`,
        `*مدل پردازشگر: ${modelBadge} | هاب‌های چهارگانه هلدینگ فاخر*`,
        ``,
        `**۱. وضعیت سکوهای هاب‌های چهارگانه:**`,
        `- کل سکوها: **${hubDock.totalDocks} سکو** | سکوهای پر: **${hubDock.occupiedDocks}** | سکوهای خالی آماده پذیرش: **${hubDock.emptyDocks}**`,
        ...ctx.hubs.map((h) => {
          const empty = h.docks.filter((d) => d.status === 'empty').length;
          const pct = Math.round((h.usedPallets / h.totalPallets) * 100);
          return `- **${h.name.fa}**: اشغال ${pct}٪ (${h.usedPallets.toLocaleString('fa-IR')} از ${h.totalPallets.toLocaleString('fa-IR')} پالت) · **${empty} سکوی خالی**`;
        }),
        ``,
        `**۲. پایش بارنامه‌های الکترونیک (${ctx.waybills.length} بارنامه فعال):**`,
        `- موارد نیازمند اقدام یا تطبیق پلمپ/وزن: **${delayedWaybills.length} مورد**`,
        ...delayedWaybills.map(
          (w) =>
            `- شماره **${w.waybillNumber}** (${w.vehicleCode}): ${w.sealVerified ? 'پلمپ تأیید شده' : 'نیاز به تأیید پلمپ/باسکول'} · باقیمانده SLA: ${w.slaRemainingHours} ساعت.`
        ),
      ].join('\n');
    }

    return [
      `### گزارش جامع وضعیت ناوگان، هاب‌ها و عملیات TMCO (۲۴ ساعت گذشته)`,
      `**هلدینگ فاخر | مرکز فرماندهی هوشمند لجستیک**`,
      `*موتور هوش مصنوعی: ${modelBadge} (Cloudflare Workers AI Free Tier)*`,
      ``,
      `**۱. خلاصه وضعیت ناوگان (${fleet.total} دستگاه):**`,
      `- آماده‌به‌کاری کل ناوگان: **${fleet.availabilityPct}٪**`,
      `- در حال عملیات: **${fleet.inTransit}** | خالی و آماده اعزام: **${fleet.ready}** | رزرو: **${fleet.reserved}** | تعمیرگاه: **${fleet.maintenance}**`,
      `- صف بارهای آماده ارسال در میز دیسپچ: **${ctx.pendingCargos.length} محموله**`,
      ``,
      `**۲. ظرفیت هاب‌ها و سکوها:**`,
      `- میانگین اشغال پالت سراسری: **${hubDock.occupancyPct}٪** (${hubDock.usedPallets.toLocaleString('fa-IR')} / ${hubDock.totalPallets.toLocaleString('fa-IR')} پالت)`,
      `- سکوهای بارگیری: **${hubDock.occupiedDocks} پر** در برابر **${hubDock.emptyDocks} خالی**`,
      `- هشدار ظرفیت: هاب بندرعباس در سطح اشغال بالا قرار دارد؛ اولویت تخلیه برای کریدور بندرعباس–تهران پیشنهاد می‌شود.`,
      ``,
      `**۳. وضعیت رانندگان، تیکت‌ها و مخاطرات مسیر:**`,
      `- رانندگان در حال عملیات: **${drivers.onRoute}** · آماده‌باش: **${drivers.standby}** · استراحت قانونی: **${drivers.mandatoryRest}**`,
      `- تیکت‌های باز عملیات میدانی: **${openTickets.length} مورد** (تیکت فوری ترمز TMC-111 در گردنه شبلی در حال پیگیری)`,
      `- هشدارهای فعال جوی/ترافیکی: **${alerts.totalAlerts} مورد** در ۵ کریدور اصلی.`,
    ].join('\n');
  }

  // English Report Synthesis
  if (isIsfahanQuery && tehIsfCorridor) {
    return [
      `### Corridor Bottleneck Brief: Tehran – Isfahan (${tehIsfCorridor.distanceKm} km)`,
      `*Engine: ${modelBadge} | Live TMCO Telemetry Ground Truth*`,
      ``,
      `**1. Live Traffic & Fleet Density:**`,
      `- Current congestion: **${tehIsfCorridor.congestionPct}%** (${tehIsfCorridor.trafficLevel}) with **${tehIsfCorridor.activeVehiclesCount} active TMCO units** on-route.`,
      `- Roadwork zone: ${tehIsfCorridor.constructionZones[0]?.location.en ?? 'None active'} (estimated delay: **${tehIsfCorridor.constructionZones[0]?.delayMinutes ?? 0} min**).`,
      ``,
      `**2. Segment Weather Telemetry:**`,
      ...tehIsfCorridor.weatherSegments.map(
        (s) =>
          `- **${s.segmentName.en}**: ${s.tempC}°C · Wind ${s.windKmh} km/h · Visibility ${s.visibilityKm} km${s.alertText ? ` — Alert: ${s.alertText.en}` : ''}`
      ),
      ``,
      `**3. Destination Dock Readiness & Action:**`,
      `- Isfahan Hub currently has **${ctx.hubs.find((h) => h.id === 'hub-isfahan')?.docks.filter((d) => d.status === 'empty').length ?? 0} empty bays** ready for immediate unloading.`,
      `- Dispatch advisory: Advise curtainside operators on Natanz crosswinds and stage departures prior to peak Qom–Kashan lane restrictions.`,
    ].join('\n');
  }

  if (isDriverWeatherQuery) {
    const standbyDrivers = ctx.drivers.filter((d) => d.status === 'standby');
    return [
      `### Ready Drivers & Corridor Weather Risk Summary`,
      `*Engine: ${modelBadge} | TMCO AVL & Driver Rostering Layer*`,
      ``,
      `**1. Driver Duty Breakdown (${drivers.total} Total Drivers):**`,
      `- On-Route: **${drivers.onRoute}** | Standby / Ready: **${drivers.standby}** | Mandatory Rest: **${drivers.mandatoryRest}**`,
      `- Top Standby Drivers by Remaining Legal Hours: ${standbyDrivers.slice(0, 3).map((d) => `${d.name.en} (${d.remainingDriveHours}h)`).join(', ')}.`,
      ``,
      `**2. Active Weather & Road Alerts (${alerts.totalAlerts} Alerts):**`,
      `- Tabriz–Tehran (Shebli Pass): ${tbzTehCorridor?.weatherSegments[0]?.alertText?.en ?? 'Monitoring'}`,
      `- Bandar Abbas–Tehran (Sirjan): ${bndTehCorridor?.weatherSegments[0]?.alertText?.en ?? 'Normal'}`,
      `- Tehran–Mashhad (Neyshabur): Dense fog reducing visibility to 1.4 km.`,
      ``,
      `**3. Dispatch Guidance:**`,
      `- Assign critical cold-chain and northern corridor loads exclusively to standby drivers with >= 8h legal drive hours and winter equipment.`,
    ].join('\n');
  }

  if (isDockWaybillQuery) {
    return [
      `### Hub Loading Dock Utilization & Electronic Waybill SLA Brief`,
      `*Engine: ${modelBadge} | Multi-Hub Platform Metrics*`,
      ``,
      `**1. Dock Capacity Across 4 Primary Hubs:**`,
      `- Total Bays: **${hubDock.totalDocks}** | Occupied: **${hubDock.occupiedDocks}** | Empty & Available: **${hubDock.emptyDocks}**`,
      ...ctx.hubs.map((h) => {
        const empty = h.docks.filter((d) => d.status === 'empty').length;
        const pct = Math.round((h.usedPallets / h.totalPallets) * 100);
        return `- **${h.name.en}**: ${pct}% pallet load (${h.usedPallets}/${h.totalPallets}) · **${empty} empty docks**`;
      }),
      ``,
      `**2. Waybill & Seal Compliance (${ctx.waybills.length} Active Waybills):**`,
      `- Waybills requiring verification or SLA attention: **${delayedWaybills.length}**`,
      ...delayedWaybills.map(
        (w) =>
          `- **${w.waybillNumber}** (${w.vehicleCode}): ${w.sealVerified ? 'Seal Verified' : 'Pending Seal/Weighbridge Check'} · ${w.slaRemainingHours}h SLA left.`
      ),
    ].join('\n');
  }

  return [
    `### TMCO 24-Hour Fleet, Hub & Corridor Operations Report`,
    `**Fakher Holding | Smart Logistics Command Center**`,
    `*AI Engine: ${modelBadge} (Cloudflare Workers AI Free Tier)*`,
    ``,
    `**1. Fleet Telemetry (${fleet.total} Vehicles):**`,
    `- Overall Fleet Availability: **${fleet.availabilityPct}%**`,
    `- In-Transit: **${fleet.inTransit}** | Ready for Dispatch: **${fleet.ready}** | Reserved: **${fleet.reserved}** | Maintenance: **${fleet.maintenance}**`,
    `- Pending Cargo Queue: **${ctx.pendingCargos.length} loads** awaiting allocation.`,
    ``,
    `**2. Hub Capacity & Loading Docks:**`,
    `- Network Pallet Utilization: **${hubDock.occupancyPct}%** (${hubDock.usedPallets} / ${hubDock.totalPallets} pallets)`,
    `- Loading Docks: **${hubDock.occupiedDocks} Occupied** vs. **${hubDock.emptyDocks} Empty**`,
    `- Capacity Note: Bandar Abbas Hub is operating near capacity; prioritize outbound dispatches along Bandar Abbas–Tehran.`,
    ``,
    `**3. Drivers, Field Tickets & Corridor Risks:**`,
    `- Drivers: **${drivers.onRoute} On-Route** · **${drivers.standby} Standby** · **${drivers.mandatoryRest} Mandatory Rest**`,
    `- Open Support Tickets: **${openTickets.length}** (Critical brake-pressure alert on TMC-111 at Shebli Pass under active response)`,
    `- Active Weather/Road Alerts: **${alerts.totalAlerts}** across 5 monitored corridors.`,
  ].join('\n');
}
