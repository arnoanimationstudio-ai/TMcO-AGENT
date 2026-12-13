import {
  BilingualText,
  Corridor,
  Driver,
  LoadingDock,
  LogisticsHub,
  PendingCargo,
  Vehicle,
} from '../types/logistics';

export interface DispatchRecommendation {
  id: string;
  vehicle: Vehicle;
  driver: Driver;
  corridor: Corridor;
  destinationDock: LoadingDock | null;
  matchScore: number;
  isOptimal: boolean;
  reasons: BilingualText[];
  warnings: BilingualText[];
}

export function evaluateDispatchCandidates(
  cargo: PendingCargo,
  vehicles: Vehicle[],
  drivers: Driver[],
  hubs: LogisticsHub[],
  corridors: Corridor[]
): DispatchRecommendation[] {
  const corridor = corridors.find((c) => c.id === cargo.corridorId) ?? corridors[0];
  const destHub = hubs.find((h) => h.id === cargo.destinationHubId);
  const originHub = hubs.find((h) => h.id === cargo.originHubId);

  if (!corridor) return [];

  const emptyDestDocks = destHub ? destHub.docks.filter((d) => d.status === 'empty') : [];
  const primaryEmptyDock = emptyDestDocks[0] ?? null;

  const eligibleVehicles = vehicles.filter((v) => v.status !== 'maintenance' && v.status !== 'in_transit');
  const eligibleDrivers = drivers.filter((d) => d.status !== 'on_route');

  const candidates: DispatchRecommendation[] = [];

  for (const vehicle of eligibleVehicles) {
    for (const driver of eligibleDrivers) {
      let score = 40;
      const reasons: BilingualText[] = [];
      const warnings: BilingualText[] = [];

      // 1. Vehicle readiness & location
      if (vehicle.status === 'ready') {
        score += 18;
        reasons.push({
          fa: `خودرو ${vehicle.code} خالی و آماده اعزام فوری است`,
          en: `Vehicle ${vehicle.code} is empty and ready for immediate dispatch`,
        });
      } else if (vehicle.status === 'reserved') {
        score += 5;
        warnings.push({
          fa: `خودرو ${vehicle.code} در وضعیت رزرو قرار دارد`,
          en: `Vehicle ${vehicle.code} is currently reserved`,
        });
      }

      if (vehicle.hubId === cargo.originHubId) {
        score += 16;
        reasons.push({
          fa: `استقرار خودرو در هاب مبدا (${originHub?.city.fa ?? cargo.originHubId}) بدون نیاز به اعزام خالی`,
          en: `Positioned at origin hub (${originHub?.city.en ?? cargo.originHubId}) with zero deadhead`,
        });
      } else {
        score -= 12;
        warnings.push({
          fa: `خودرو در هاب مبدا مستقر نیست و نیاز به انتقال خالی دارد`,
          en: `Vehicle not stationed at origin hub (deadhead transfer needed)`,
        });
      }

      // 2. Vehicle type & capacity compatibility
      if (vehicle.type === cargo.requiredVehicleType) {
        score += 14;
        reasons.push({
          fa: `تطابق کامل نوع ناوگان با الزامات بار (${cargo.weightTons} تن)`,
          en: `Exact fleet type match for cargo specification (${cargo.weightTons}T)`,
        });
      } else if (cargo.requiresColdChain && vehicle.type !== 'reefer') {
        score -= 35;
        warnings.push({
          fa: `عدم تطابق با الزامات زنجیره سرد`,
          en: `Vehicle lacks required cold-chain refrigeration unit`,
        });
      } else if (vehicle.capacityTons >= cargo.weightTons) {
        score += 4;
      } else {
        score -= 25;
        warnings.push({
          fa: `ظرفیت تناژ خودرو کمتر از وزن محموله است`,
          en: `Vehicle tonnage capacity below cargo weight`,
        });
      }

      // 3. Driver availability & remaining hours
      if (driver.status === 'standby') {
        score += 10;
      } else if (driver.status === 'mandatory_rest') {
        score -= 30;
        warnings.push({
          fa: `راننده ${driver.name.fa} در استراحت اجباری قانونی است`,
          en: `Driver ${driver.name.en} is in mandatory legal rest`,
        });
      }

      const requiredHours = Math.min(corridor.estimatedHours, 8);
      if (driver.remainingDriveHours >= requiredHours) {
        score += 10;
        reasons.push({
          fa: `ساعات مجاز رانندگی کافی (${driver.remainingDriveHours} ساعت) برای کریدور`,
          en: `Sufficient remaining drive hours (${driver.remainingDriveHours}h) for corridor`,
        });
      } else {
        score -= 18;
        warnings.push({
          fa: `ساعات مجاز راننده (${driver.remainingDriveHours} ساعت) کمتر از نیاز پیمایش است`,
          en: `Driver remaining hours (${driver.remainingDriveHours}h) below corridor segment`,
        });
      }

      if (driver.hubId === cargo.originHubId) {
        score += 6;
      }

      // 4. Destination dock availability
      if (primaryEmptyDock) {
        score += 8;
        reasons.push({
          fa: `سکوی خالی ${primaryEmptyDock.code} در هاب مقصد (${destHub?.city.fa ?? ''}) رزرو می‌شود`,
          en: `Empty unloading dock ${primaryEmptyDock.code} available at ${destHub?.city.en ?? 'destination'}`,
        });
      } else {
        score -= 10;
        warnings.push({
          fa: `تمامی سکوهای هاب مقصد پر هستند (نیاز به صف تخلیه)`,
          en: `All destination docks occupied (staging queue expected)`,
        });
      }

      // 5. Weather & Traffic conditions on corridor
      const hasSevereWeather = corridor.weatherSegments.some((w) => w.severity === 'severe');
      const hasWarningWeather = corridor.weatherSegments.some((w) => w.severity === 'warning');

      if (!hasSevereWeather && !hasWarningWeather && corridor.trafficLevel === 'smooth') {
        score += 6;
        reasons.push({
          fa: `مسیر ${corridor.name.fa} بدون هشدار جوی شدید و ترافیک روان است`,
          en: `Corridor ${corridor.name.en} clear of severe weather with smooth flow`,
        });
      } else if (hasSevereWeather) {
        score -= 10;
        warnings.push({
          fa: `هشدار جوی شدید در بخشی از مسیر ثبت شده است`,
          en: `Severe weather alert active along corridor segment`,
        });
      } else if (corridor.trafficLevel === 'bottleneck') {
        score -= 6;
        warnings.push({
          fa: `گلوگاه ترافیکی در کریدور (${corridor.congestionPct}٪ تراکم)`,
          en: `Corridor traffic bottleneck (${corridor.congestionPct}% congestion)`,
        });
      }

      // Vehicle health bonus
      if (vehicle.brakeHealthPct >= 85 && vehicle.tireHealthPct >= 85) {
        score += 4;
      } else if (vehicle.brakeHealthPct < 70 || vehicle.tireHealthPct < 70) {
        score -= 8;
        warnings.push({
          fa: `نیاز به بازبینی دوره‌ای ترمز/تایر پیش از حرکت`,
          en: `Preventive brake/tire inspection advised prior to departure`,
        });
      }

      const clampedScore = Math.max(12, Math.min(99, score));

      candidates.push({
        id: `${cargo.id}-${vehicle.id}-${driver.id}`,
        vehicle,
        driver,
        corridor,
        destinationDock: primaryEmptyDock,
        matchScore: clampedScore,
        isOptimal: false,
        reasons,
        warnings,
      });
    }
  }

  candidates.sort((a, b) => b.matchScore - a.matchScore);

  // Deduplicate by vehicle so alternatives show distinct trucks
  const seenVehicles = new Set<string>();
  const uniqueTop: DispatchRecommendation[] = [];
  for (const item of candidates) {
    if (!seenVehicles.has(item.vehicle.id)) {
      seenVehicles.add(item.vehicle.id);
      uniqueTop.push(item);
    }
    if (uniqueTop.length >= 4) break;
  }

  if (uniqueTop.length > 0) {
    uniqueTop[0].isOptimal = true;
  }

  return uniqueTop;
}
