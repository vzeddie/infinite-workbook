'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../src/index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

function game() {
  const element = { classList: { toggle() {} }, contains: () => false };
  const context = vm.createContext({
    document: { getElementById: () => element, body: element },
    localStorage: { getItem: () => null },
    setInterval() {},
  });
  vm.runInContext(source + `
    Object.assign(globalThis, {
      state: s, value, tick, review, scenario,
    });
  `, context);
  context.state.tutorial = 8;
  return context;
}

test('supports arithmetic, absolute references, ranges, and readable formula errors', () => {
  const { state, value } = game();
  Object.assign(state.cells.Operations, {
    I1: '=2+3*4', I2: '=SUM($I$1:I1,2)', I3: '=1/0',
    I4: '=I5', I5: '=I4', I6: '=IF(TRUE,2,1/0)',
    I7: '=SUM(A1048575:A999999999999999999999999)',
    I8: '=SUM(A1:XFE1)', I9: '=DOESNOTEXIST(5)',
  });
  assert.equal(value('Operations', 'I1'), 14);
  assert.equal(value('Operations', 'I2'), 16);
  assert.equal(value('Operations', 'I3'), '#DIV/0!');
  assert.equal(value('Operations', 'I4'), '#CYCLE!');
  assert.equal(value('Operations', 'I6'), '#LOCKED!');
  state.unlocks.push('logic');
  assert.equal(value('Operations', 'I6'), 2);
  assert.equal(value('Operations', 'I7'), '#REF!');
  assert.equal(value('Operations', 'I8'), '#REF!');
  assert.equal(value('Operations', 'I9'), '#NAME?');
});

test('cross-sheet reads require access and system values remain authoritative', () => {
  const { state, value, scenario } = game();
  state.cells.Operations.I1 = '=Contracts!B2';
  state.cells.Contracts = { B2: '9999' };
  state.cells.Operations.D7 = '9999';
  assert.equal(value('Operations', 'I1'), '#LOCKED!');
  state.unlocks.push('market');
  assert.equal(value('Operations', 'I1'), scenario().pay[0]);
  assert.equal(value('Operations', 'D7'), scenario().budget);
});

test('large targets cannot generate extra revenue or qualify for promotion', () => {
  const { state, tick, scenario, review } = game();
  state.cells.Operations.E2 = '=10^30';
  for (let i = 0; i < 4; i++) {
    const shift = scenario();
    const available = shift.d[0] + state.carry[0];
    tick();
    assert.equal(state.last.overload, true);
    assert.ok(state.last.penalty >= 12);
    assert.equal(state.last.done[0], Math.min(available, Math.floor(shift.budget / shift.rate[0])));
    assert.equal(state.last.revenue, state.last.done[0] * shift.pay[0]);
  }
  assert.equal(review().count, 4);
  assert.equal(review().ok, false);
});

test('adaptive allocation qualifies during probation and updates with workload', () => {
  const { state, tick, review } = game();
  state.cells.Operations.E2 = '=MIN(F2,D7/C2)';
  for (let i = 0; i < 4; i++) tick();
  assert.equal(review().ok, true);
  assert.ok(new Set(state.history.map(shift => shift.done[0])).size > 1);
  assert.equal(review().over, 0);
});

test('quality review shares finite staff hours with processing', () => {
  const { state, tick, scenario } = game();
  state.level = 1;
  state.unlocks.push('logic');
  while (!scenario().risk.some(Boolean)) state.ticks++;
  const shift = scenario();
  state.cells.Operations.E2 = '=FLOOR(MIN(F2,D7/C2),1)';
  state.cells.Operations.E3 = '=FLOOR(MIN(F3,MAX(0,D7-E2*C2)/C3),1)';
  state.cells.Operations.E5 = '1000';
  tick();
  const processing = state.last.done.reduce((hours, cases, i) => hours + cases * shift.rate[i], 0);
  assert.ok(state.last.reviewed + processing <= shift.budget);
  assert.ok(state.last.reviewed <= state.last.required);
  assert.equal(state.last.overload, true);
});
