import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAbout, formatClock, formatStart, formatWait, greeting, plural } from './time.js';

test('times are shown in India whatever the device is set to', () => {
  assert.equal(formatClock('2026-12-24T06:10:00Z'), '11:40 am');
});

test('estimates round up to five minutes', () => {
  assert.equal(formatAbout('2026-12-24T06:11:00Z'), '11:45 am');
  assert.deepEqual([0, 4, 58, 83, 120].map(formatWait), ['No wait', '5 min', '1 hr', '1 hr 25 min', '2 hr']);
});

test('start times read naturally', () => {
  assert.deepEqual(['17:00', '00:30', '12:00'].map(formatStart), ['5:00 pm', '12:30 am', '12:00 pm']);
});

test('the greeting follows the time in India', () => {
  assert.equal(greeting(new Date('2026-12-24T03:00:00Z')), 'Good morning'); // 8:30 am
  assert.equal(greeting(new Date('2026-12-24T08:00:00Z')), 'Good afternoon'); // 1:30 pm
  assert.equal(greeting(new Date('2026-12-24T19:00:00Z')), 'Good evening'); // 12:30 am
});

test('one person, two people', () => {
  assert.equal(plural(1, 'person', 'people'), '1 person');
  assert.equal(plural(2, 'person', 'people'), '2 people');
});
