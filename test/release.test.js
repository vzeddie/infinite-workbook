'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chooseVersion } = require('../tools/version');
const { selectNotes } = require('../tools/release-notes');

function version(changes = {}) {
  return chooseVersion({ tags: [], currentTags: [], labels: [], ...changes });
}

test('first release keeps the prototype version and subsequent releases use SemVer', () => {
  assert.equal(version(), 'v0.3.0');
  assert.equal(version({ tags: ['v0.3.0', 'v0.10.0', 'v0.9.9', 'unrelated'] }), 'v0.11.0');
  assert.equal(version({ tags: ['v0.3.0'], labels: ['release:patch'] }), 'v0.3.1');
  assert.equal(version({ tags: ['v0.3.1'], labels: ['release:patch', 'release:major'] }), 'v1.0.0');
  assert.equal(version({ tags: ['v0.3.0'], labels: ['release:major'], bump: 'patch' }), 'v0.3.1');
});

test('exact overrides must advance the version and retries reuse the original tag', () => {
  assert.equal(version({ tags: ['v0.3.0'], override: 'v0.5.2' }), 'v0.5.2');
  assert.equal(version({ currentTags: ['v0.3.0'], bump: 'major' }), 'v0.3.0');
  assert.throws(() => version({ override: '0.3' }), /vX.Y.Z/);
  assert.throws(() => version({ tags: ['v0.3.0'], override: 'v0.2.9' }), /must exceed/);
  assert.throws(() => version({ currentTags: ['v0.3.0'], override: 'v0.4.0' }), /already has version/);
});

test('embedded notes retain the latest published major, minor, and patch through this release', () => {
  const published = ['v1.0.0', 'v1.2.0', 'v1.1.1', 'v1.2.2', 'v1.2.1', 'v2.0.0'];
  const notes = selectNotes([
    ...published.map(tag => ({ tag_name: tag, body: tag })),
    { tag_name: 'v1.2.3', body: 'draft', draft: true },
    { tag_name: 'v1.3.0', body: 'preview', prerelease: true },
  ], 'v1.3.0');
  assert.deepEqual(notes.map(({ kind, version }) => [kind, version]), [
    ['Major', 'v1.0.0'], ['Minor', 'v1.2.0'], ['Patch', 'v1.2.2'],
  ]);
});
