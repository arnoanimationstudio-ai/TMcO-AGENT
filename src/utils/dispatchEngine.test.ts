import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CORRIDORS,
  INITIAL_DRIVERS,
  INITIAL_HUBS,
  INITIAL_PENDING_CARGO,
  INITIAL_VEHICLES,
} from '../data/mockOperationsData';
import { evaluateDispatchCandidates } from './dispatchEngine';

test('Smart dispatch never selects maintenance vehicles or on-route drivers', () => {
  const cargo = INITIAL_PENDING_CARGO[0]; // Tehran -> Isfahan curtainside 22T
  const recommendations = evaluateDispatchCandidates(
    cargo,
    INITIAL_VEHICLES,
    INITIAL_DRIVERS,
    INITIAL_HUBS,
    INITIAL_CORRIDORS
  );

  assert.ok(recommendations.length > 0, 'Expected at least one dispatch candidate');
  for (const rec of recommendations) {
    assert.notEqual(rec.vehicle.status, 'maintenance');
    assert.notEqual(rec.vehicle.status, 'in_transit');
    assert.notEqual(rec.driver.status, 'on_route');
  }
});

test('Smart dispatch prioritizes origin-hub ready vehicle matching cargo type', () => {
  const curtainsideCargo = INITIAL_PENDING_CARGO[0]; // requires curtainside at hub-tehran
  const recommendations = evaluateDispatchCandidates(
    curtainsideCargo,
    INITIAL_VEHICLES,
    INITIAL_DRIVERS,
    INITIAL_HUBS,
    INITIAL_CORRIDORS
  );

  const top = recommendations[0];
  assert.equal(top.isOptimal, true);
  assert.equal(top.vehicle.code, 'TMC-102');
  assert.equal(top.vehicle.hubId, 'hub-tehran');
  assert.equal(top.driver.status, 'standby');
  assert.ok(top.destinationDock !== null, 'Expected an empty dock at destination hub');
  assert.ok(top.matchScore >= 85, `Expected high optimal score, got ${top.matchScore}`);
});

test('Smart dispatch prioritizes reefer vehicle for cold-chain pharma cargo', () => {
  const pharmaCargo = INITIAL_PENDING_CARGO[1]; // requires reefer at hub-tehran -> hub-mashhad
  const recommendations = evaluateDispatchCandidates(
    pharmaCargo,
    INITIAL_VEHICLES,
    INITIAL_DRIVERS,
    INITIAL_HUBS,
    INITIAL_CORRIDORS
  );

  const top = recommendations[0];
  assert.equal(top.vehicle.type, 'reefer');
  assert.equal(top.vehicle.hubId, 'hub-tehran');
  assert.ok(top.matchScore >= 80);
});
