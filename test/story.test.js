'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Company = require('../src/company');
const Story = require('../src/story');

function plan(state, hours = 8) {
  return Company.dispatchPlan(state, address => address.startsWith('D') ? hours :
    address === 'C2' ? 'Processing' : 'Review');
}

function closeStoryDay(state, dispatch) {
  Story.restore(state);
  Company.closeDay(state, dispatch);
  Story.afterDay(state);
}

test('midnight waits for Week 2 Thursday even after seven successful days', () => {
  const state = Company.create();
  for (let day = 1; day <= 8; day++) {
    closeStoryDay(state, plan(state, day === 3 || day === 4 ? 9 : 8));
    assert.equal(state.midnight, null);
  }
  assert.equal(state.successfulDays, 8);
  closeStoryDay(state, plan(state, 0));
  assert.equal(state.day, 10);
  assert.equal(state.midnight, 'pending', 'Thursday itself does not have to be a success');
  assert.equal(Company.valid(JSON.parse(JSON.stringify(state))), true);
  assert.equal(Story.closeMidnight(state), true);
  assert.equal(Story.closeMidnight(state), false);
  assert.equal(state.inbox.filter(message => message.body.includes('pest control')).length, 1);
  closeStoryDay(state, plan(state));
  assert.equal(state.midnight, 'closed');
});

test('midnight moves to the close of the seventh successful day after Thursday', () => {
  const state = Company.create();
  for (let day = 1; day <= 10; day++) {
    closeStoryDay(state, plan(state, [1, 2, 5, 6].includes(day) ? 0 : day < 5 ? 9 : 8));
  }
  assert.equal(state.successfulDays, 6);
  assert.equal(state.midnight, null);
  delete state.successfulDays;
  Story.restore(state);
  assert.equal(state.successfulDays, 6, 'existing close emails preserve recorded successes');
  closeStoryDay(state, plan(state));
  assert.equal(state.successfulDays, 7);
  assert.equal(state.day, 12);
  assert.equal(state.midnight, 'pending');
});
