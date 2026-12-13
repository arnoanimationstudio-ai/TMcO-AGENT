import { Corridor, Driver, LogisticsHub, Vehicle, VehicleType } from '../types/logistics';

export interface FleetSummaryStats {
  total: number;
  ready: number;
  reserved: number;
  inTransit: number;
  maintenance: number;
  availabilityPct: number;
  byType: Record<VehicleType, { total: number; ready: number; inTransit: number; reserved: number; maintenance: number }>;
}

export interface DriverSummaryStats {
  total: number;
  onRoute: number;
  mandatoryRest: number;
  standby: number;
  activePct: number;
}

export interface HubDockSummaryStats {
  totalPallets: number;
  usedPallets: number;
  occupancyPct: number;
  totalDocks: number;
  occupiedDocks: number;
  emptyDocks: number;
}

export interface AlertSummaryStats {
  severeWeatherCount: number;
  warningWeatherCount: number;
  bottleneckCorridorsCount: number;
  constructionZonesCount: number;
  totalAlerts: number;
}

export function computeFleetStats(vehicles: Vehicle[]): FleetSummaryStats {
  const byType: FleetSummaryStats['byType'] = {
    curtainside: { total: 0, ready: 0, inTransit: 0, reserved: 0, maintenance: 0 },
    double_axle: { total: 0, ready: 0, inTransit: 0, reserved: 0, maintenance: 0 },
    box_light: { total: 0, ready: 0, inTransit: 0, reserved: 0, maintenance: 0 },
    reefer: { total: 0, ready: 0, inTransit: 0, reserved: 0, maintenance: 0 },
  };

  let ready = 0;
  let reserved = 0;
  let inTransit = 0;
  let maintenance = 0;

  for (const v of vehicles) {
    byType[v.type].total += 1;
    if (v.status === 'ready') {
      ready += 1;
      byType[v.type].ready += 1;
    } else if (v.status === 'reserved') {
      reserved += 1;
      byType[v.type].reserved += 1;
    } else if (v.status === 'in_transit') {
      inTransit += 1;
      byType[v.type].inTransit += 1;
    } else if (v.status === 'maintenance') {
      maintenance += 1;
      byType[v.type].maintenance += 1;
    }
  }

  const total = vehicles.length;
  const operational = total - maintenance;
  const availabilityPct = total > 0 ? Math.round((operational / total) * 100) : 0;

  return {
    total,
    ready,
    reserved,
    inTransit,
    maintenance,
    availabilityPct,
    byType,
  };
}

export function computeDriverStats(drivers: Driver[]): DriverSummaryStats {
  let onRoute = 0;
  let mandatoryRest = 0;
  let standby = 0;

  for (const d of drivers) {
    if (d.status === 'on_route') onRoute += 1;
    else if (d.status === 'mandatory_rest') mandatoryRest += 1;
    else standby += 1;
  }

  const total = drivers.length;
  const activePct = total > 0 ? Math.round(((onRoute + standby) / total) * 100) : 0;

  return { total, onRoute, mandatoryRest, standby, activePct };
}

export function computeHubDockStats(hubs: LogisticsHub[]): HubDockSummaryStats {
  let totalPallets = 0;
  let usedPallets = 0;
  let totalDocks = 0;
  let occupiedDocks = 0;
  let emptyDocks = 0;

  for (const h of hubs) {
    totalPallets += h.totalPallets;
    usedPallets += h.usedPallets;
    for (const d of h.docks) {
      totalDocks += 1;
      if (d.status === 'occupied') occupiedDocks += 1;
      else emptyDocks += 1;
    }
  }

  const occupancyPct = totalPallets > 0 ? Math.round((usedPallets / totalPallets) * 100) : 0;

  return {
    totalPallets,
    usedPallets,
    occupancyPct,
    totalDocks,
    occupiedDocks,
    emptyDocks,
  };
}

export function computeAlertStats(corridors: Corridor[]): AlertSummaryStats {
  let severeWeatherCount = 0;
  let warningWeatherCount = 0;
  let bottleneckCorridorsCount = 0;
  let constructionZonesCount = 0;

  for (const c of corridors) {
    if (c.trafficLevel === 'bottleneck' || c.trafficLevel === 'heavy') {
      bottleneckCorridorsCount += 1;
    }
    constructionZonesCount += c.constructionZones.length;
    for (const seg of c.weatherSegments) {
      if (seg.severity === 'severe') severeWeatherCount += 1;
      else if (seg.severity === 'warning' || seg.severity === 'advisory') warningWeatherCount += 1;
    }
  }

  const totalAlerts = severeWeatherCount + warningWeatherCount + bottleneckCorridorsCount;

  return {
    severeWeatherCount,
    warningWeatherCount,
    bottleneckCorridorsCount,
    constructionZonesCount,
    totalAlerts,
  };
}
