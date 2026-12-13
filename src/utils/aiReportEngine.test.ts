import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CORRIDORS,
  INITIAL_DRIVERS,
  INITIAL_HUBS,
  INITIAL_PENDING_CARGO,
  INITIAL_TICKETS,
  INITIAL_VEHICLES,
  INITIAL_WAYBILLS,
} from '../data/mockOperationsData';
import {
  CLOUDFLARE_FREE_MODELS,
  estimateNeuronUsage,
  generateSimulatedAiReport,
  serializeTelemetrySystemPrompt,
} from './aiReportEngine';

test('CLOUDFLARE_FREE_MODELS includes all 4 required free-tier models', () => {
  const ids = CLOUDFLARE_FREE_MODELS.map((m) => m.id);
  assert.ok(ids.includes('@cf/meta/llama-3.3-70b-instruct-fp8-fast'));
  assert.ok(ids.includes('@cf/meta/llama-3.1-8b-instruct'));
  assert.ok(ids.includes('@cf/google/gemma-3-12b-it'));
  assert.ok(ids.includes('@cf/mistral/mistral-7b-instruct-v0.1'));
});

test('estimateNeuronUsage returns reasonable costs for small vs large models', () => {
  const fastCost = estimateNeuronUsage('@cf/meta/llama-3.1-8b-instruct', 100);
  const largeCost = estimateNeuronUsage('@cf/meta/llama-3.3-70b-instruct-fp8-fast', 100);
  assert.ok(fastCost >= 200 && fastCost <= 400);
  assert.ok(largeCost >= 700 && largeCost <= 1100);
  assert.ok(largeCost > fastCost);
});

test('serializeTelemetrySystemPrompt injects live fleet, hubs, weather and corridors', () => {
  const ctx = {
    vehicles: INITIAL_VEHICLES,
    drivers: INITIAL_DRIVERS,
    hubs: INITIAL_HUBS,
    corridors: INITIAL_CORRIDORS,
    pendingCargos: INITIAL_PENDING_CARGO,
    waybills: INITIAL_WAYBILLS,
    tickets: INITIAL_TICKETS,
  };

  const promptFa = serializeTelemetrySystemPrompt(
    ctx,
    'fa',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
  );
  assert.ok(promptFa.includes('TMCO'));
  assert.ok(promptFa.includes('هلدینگ فاخر'));
  assert.ok(promptFa.includes('LIVE TMCO TELEMETRY SNAPSHOT'));
  assert.ok(promptFa.includes('TMC-101'));
  assert.ok(promptFa.includes('شورآباد'));
  assert.ok(promptFa.includes('بندرعباس'));
  assert.ok(promptFa.includes('Shebli') || promptFa.includes('شبلی'));

  const promptEn = serializeTelemetrySystemPrompt(
    ctx,
    'en',
    '@cf/google/gemma-3-12b-it'
  );
  assert.ok(promptEn.includes('Senior Operational Fleet Telemetry'));
  assert.ok(promptEn.includes('@cf/google/gemma-3-12b-it'));
});

test('generateSimulatedAiReport synthesizes contextual report for corridor query', () => {
  const ctx = {
    vehicles: INITIAL_VEHICLES,
    drivers: INITIAL_DRIVERS,
    hubs: INITIAL_HUBS,
    corridors: INITIAL_CORRIDORS,
    pendingCargos: INITIAL_PENDING_CARGO,
    waybills: INITIAL_WAYBILLS,
    tickets: INITIAL_TICKETS,
  };

  const report = generateSimulatedAiReport('تحلیل گلوگاه‌های مسیر تهران–اصفهان', 'fa', ctx);
  assert.ok(report.includes('تهران – اصفهان'));
  assert.ok(report.includes('تراکم'));
});
