const assert = {
  ok(cond: unknown, msg?: string) {
    if (!cond) throw new Error(msg || 'Assertion failed');
  },
  equal(actual: unknown, expected: unknown, msg?: string) {
    if (!Object.is(actual, expected)) {
      throw new Error(msg || `Expected ${String(actual)} to strictly equal ${String(expected)}`);
    }
  },
};
import {
  computeBassHandoffEqDb,
  computeEqualPowerGains,
  computeHarmonicCompatibility,
  computeTempoCompatibility,
  DEFAULT_AUTOMIX_SETTINGS,
  extractOrGetTrackFeatures,
  planTransition,
  scoreNextTrack,
} from './automixEngine';

// 1. BPM octave equivalence (90 BPM vs 180 BPM vs 45 BPM)
{
  const halfDouble = computeTempoCompatibility(90, 180);
  assert.ok(halfDouble.score >= 0.95, `Expected octave equivalence >= 0.95, got ${halfDouble.score}`);
  const exact = computeTempoCompatibility(124, 124);
  assert.equal(exact.score, 1);
}

// 2. Harmonic key compatibility (Camelot wheel)
{
  assert.equal(computeHarmonicCompatibility('8A', '8A'), 1.0);
  assert.ok(computeHarmonicCompatibility('8A', '8B') >= 0.9, 'Relative major/minor should score high');
  assert.ok(computeHarmonicCompatibility('8A', '9A') >= 0.85, 'Adjacent fifth should score high');
  assert.ok(computeHarmonicCompatibility('8A', '2B') < 0.4, 'Distant key should score low');
}

// 3. Equal-power crossfade prevents volume dip & clipping
{
  const mid = computeEqualPowerGains(0.5);
  const powerSum = mid.gainOut ** 2 + mid.gainIn ** 2;
  assert.ok(Math.abs(powerSum - 1) < 0.001, `Expected equal-power sum = 1, got ${powerSum}`);
}

// 4. Bass handoff prevents two heavy basslines at full level simultaneously
{
  const start = computeBassHandoffEqDb(0);
  const mid = computeBassHandoffEqDb(0.5);
  const end = computeBassHandoffEqDb(1);
  assert.equal(start.outgoingBassDb, 0);
  assert.equal(mid.outgoingBassDb, -8);
  assert.equal(mid.incomingBassDb, -8);
  assert.equal(end.incomingBassDb, 0);
}

// 5. Low-confidence / excessive tempo delta falls back cleanly to equal-power crossfade
{
  const outF = extractOrGetTrackFeatures({ title: 'Track A', artist: 'Artist A', durationMs: 180000 });
  const inF = extractOrGetTrackFeatures({ title: 'Track B', artist: 'Artist B', durationMs: 190000 });
  outF.bpm = 90;
  inF.bpm = 135; // >10% even with octave checks
  const score = scoreNextTrack(outF, inF);
  const plan = planTransition(outF, inF, DEFAULT_AUTOMIX_SETTINGS, score);
  assert.equal(plan.mode, 'crossfade');
  assert.equal(plan.beatMatched, false);
  assert.ok(plan.fallbackReason && plan.fallbackReason.length > 0);
}

console.log('All automixEngine unit tests passed!');
