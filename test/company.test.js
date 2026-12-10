'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Company = require('../src/company');

function plan(state, hours = 8) {
  return Company.dispatchPlan(state, address => {
    if (address.startsWith('D')) return hours;
    return address === 'C2' ? 'Processing' : 'Review';
  });
}

test('dispatch requires an actual department and finite hours within the shift limit', () => {
  const state = Company.create();
  for (const hours of [-1, 13, Infinity, '#DIV/0!']) {
    assert.throws(() => plan(state, hours), /0–12 hours/);
  }
  assert.throws(() => Company.dispatchPlan(state, () => 'Storage'), /Processing or Review/);
  const result = Company.closeDay(state, Company.dispatchPlan(state, address =>
    address.startsWith('C') ? 'Processing' : 8));
  assert.equal(result.cases, 0);
  assert.equal(result.wages, 304);
  assert.equal(state.routine, 11);
});

test('the week-two daily-hours charge accrues and settles once on Friday', () => {
  const state = Company.create();
  for (let day = 1; day <= 5; day++) Company.closeDay(state, plan(state, day === 3 || day === 4 ? 9 : 8));
  assert.equal(state.day, 6);
  assert.equal(state.contract, true);
  const monday = Company.closeDay(state, plan(state, 9));
  assert.equal(monday.fines, 60);
  for (let i = 0; i < 3; i++) Company.closeDay(state, plan(state));
  assert.equal(state.day, 10);
  assert.equal(state.penalties, 60);
  const friday = Company.closeDay(state, plan(state));
  assert.equal(friday.settlement, 60 + 9 * 38 + 4 * 8 * 38);
  assert.equal(state.penalties, 0);
  assert.deepEqual(state.due, [0, 0, 0]);
  assert.equal(state.day, 11);
  assert.equal(Company.valid(JSON.parse(JSON.stringify(state))), true);
});

test('inaction misses opening work and a stock eight-hour plan misses the first client deadline', () => {
  const state = Company.create();
  assert.equal(state.cells.Employees.E10, '0');
  assert.equal(Company.closeDay(state, plan(state, 0)).goalDelivered, 0);
  assert.equal(state.last.goal, 5);
  assert.equal(state.last.revenue, 0);
  assert.equal(state.routine, 11);
  Company.closeDay(state, plan(state, 6));
  assert.equal(Company.dayGoal(state).cases, 9);
  Company.closeDay(state, plan(state));
  assert.equal(Company.dayGoal(state).cases, 10);
  Company.closeDay(state, plan(state));
  assert.equal(state.offer.outcome, 'Expired');
  assert.equal(state.offer.delivered, 16);
  assert.equal(Company.canHire(state), false);
});

test('the simulator keeps closing workdays without tracking story state', () => {
  const state = Company.create();
  for (let day = 1; day <= 12; day++) Company.closeDay(state, plan(state, day === 3 || day === 4 ? 9 : 8));
  assert.equal(state.day, 13);
  assert.equal(Object.hasOwn(state, 'midnight'), false);
  assert.equal(Object.hasOwn(state, 'successfulDays'), false);
});
