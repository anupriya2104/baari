import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lateBy, leaveIn, pace, waitMinutes } from '../src/lib/estimate.js';

test('pace starts at the usual time and moves towards what really happens', () => {
  assert.equal(pace(10, []), 10);
  assert.equal(pace(10, [4, 4, 4]), 7);
  assert.ok(pace(10, Array(10).fill(4)) < 5.5);
});

test('one endless visit cannot ruin the estimate', () => {
  assert.equal(pace(10, [600]), pace(10, [45]));
});

test('waiting time adds up the people ahead, the one inside, a break and a late start', () => {
  assert.equal(waitMinutes({ ahead: 3, perPatient: 10 }), 30);
  assert.equal(waitMinutes({ ahead: 3, perPatient: 10, inside: 4 }), 36);
  assert.equal(waitMinutes({ ahead: 3, perPatient: 10, inside: 50 }), 31, 'an overlong visit counts as nearly over');
  assert.equal(waitMinutes({ ahead: 0, perPatient: 10, opensIn: 25 }), 25);
  assert.equal(waitMinutes({ ahead: 0, perPatient: 10, opensIn: -25 }), 0, 'a start time in the past adds nothing');
  assert.equal(waitMinutes({ ahead: 1, perPatient: 10, pauseLeft: 15 }), 25);
});

test('time to leave allows for the journey and five spare minutes', () => {
  assert.equal(leaveIn(60, 20), 35);
  assert.equal(leaveIn(20, 30), 0);
});

test('someone further away than their turn is late, unless it is only a few minutes', () => {
  assert.equal(lateBy(10, 60), 50);
  assert.equal(lateBy(17, 20), 0);
  assert.equal(lateBy(40, 20), 0);
});
