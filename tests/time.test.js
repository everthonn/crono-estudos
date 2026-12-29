'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = { DEFAULT_MAX_SEGMENT_MS: 15 * 60 * 60 * 1000 };
const context = { window: { StudyApp: app }, Date, Math, Intl };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../www/js/time.js'), 'utf8'), context);
const time = app.time;

test('segment duration uses timestamp difference and marks only values above limit', () => {
  assert.deepEqual({ ...time.computeSegmentDuration(1000, 5000, 10000) }, {
    rawDurationMs: 4000,
    durationMs: 4000,
    truncated: false,
    maxDurationSnapshotMs: 10000
  });
  assert.deepEqual({ ...time.computeSegmentDuration(0, 11000, 10000) }, {
    rawDurationMs: 11000,
    durationMs: 10000,
    truncated: true,
    maxDurationSnapshotMs: 10000
  });
});

test('negative clock ranges are clamped and duration labels stay compact', () => {
  assert.equal(time.formatClock(-1), '00:00:00');
  assert.equal(time.formatClock(3 * time.MS_HOUR + 2 * time.MS_MIN + 7000), '03:02:07');
  assert.equal(time.formatDuration(0), '0m');
  assert.equal(time.formatDuration(45 * time.MS_MIN), '45m');
  assert.equal(time.formatDuration(2 * time.MS_HOUR + 15 * time.MS_MIN), '2h 15m');
});

test('date key round-trips local calendar date and exam day difference', () => {
  const sample = new Date(2026, 10, 5, 15, 30).getTime();
  assert.equal(time.toDateKey(sample), '2026-11-05');
  assert.equal(time.fromDateKey('2026-11-05').getDate(), 5);
  assert.equal(time.daysUntilDateKey('2026-11-07', sample), 2);
});
