import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CORRIDORS,
  INITIAL_DRIVERS,
  INITIAL_HUBS,
  INITIAL_VEHICLES,
} from '../data/mockOperationsData';
import {
  computeAlertStats,
  computeDriverStats,
  computeFleetStats,
  computeHubDockStats,
} from './telemetryStats';

test('computeFleetStats aggregates status and vehicle type counts accurately', () => {
  const stats = computeFleetStats(INITIAL_VEHICLES);
  assert.equal(stats.total, INITIAL_VEHICLES.length);
  assert.equal(
    stats.ready + stats.reserved + stats.inTransit + stats.maintenance,
    stats.total
  );
  const typeSum =
    stats.byType.curtainside.total +
    stats.byType.double_axle.total +
    stats.byType.box_light.total +
    stats.byType.reefer.total;
  assert.equal(typeSum, stats.total);
  assert.ok(stats.availabilityPct > 0 && stats.availabilityPct <= 100);
});

test('computeDriverStats totals match input drivers', () => {
  const stats = computeDriverStats(INITIAL_DRIVERS);
  assert.equal(stats.total, INITIAL_DRIVERS.length);
  assert.equal(stats.onRoute + stats.mandatoryRest + stats.standby, stats.total);
});

test('computeHubDockStats sums occupied and empty loading docks', () => {
  const stats = computeHubDockStats(INITIAL_HUBS);
  assert.equal(stats.occupiedDocks + stats.emptyDocks, stats.totalDocks);
  assert.ok(stats.totalDocks >= 20);
  assert.ok(stats.occupancyPct > 50 && stats.occupancyPct < 100);
});

test('computeAlertStats detects weather and bottleneck alerts across corridors', () => {
  const stats = computeAlertStats(INITIAL_CORRIDORS);
  assert.ok(stats.severeWeatherCount >= 1);
  assert.ok(stats.totalAlerts >= 3);
});
