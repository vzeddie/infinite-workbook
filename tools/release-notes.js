'use strict';

const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parts, compare } = require('./version');

function selectNotes(releases, version) {
  const selected = new Map();
  const published = releases.filter(({ tag_name, draft, prerelease }) =>
    !draft && !prerelease && parts(tag_name) && compare(tag_name, version) <= 0);
  published.sort((a, b) => compare(b.tag_name, a.tag_name));
  for (const { tag_name, body } of published) {
    const [, minor, patch] = parts(tag_name);
    const kind = patch ? 'Patch' : minor ? 'Minor' : 'Major';
    if (!selected.has(kind)) selected.set(kind, { kind, version: tag_name, body: body || '' });
  }
  return ['Major', 'Minor', 'Patch'].flatMap(kind => selected.has(kind) ? [selected.get(kind)] : []);
}

if (require.main === module) {
  const version = process.argv[2];
  if (!parts(version)) throw new Error('Expected a vX.Y.Z release version');
  const repo = process.env.GITHUB_REPOSITORY || 'vzeddie/infinite-workbook';
  function api(endpoint, ...args) {
    return execFileSync('gh', ['api', `repos/${repo}/${endpoint}`, ...args], {
      encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    });
  }
  const releases = api('releases?per_page=100', '--paginate', '--jq', '.[] | @json')
    .trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  if (!releases.some(release => release.tag_name === version && !release.draft && !release.prerelease)) {
    const body = version === 'v0.3.0'
      ? readFileSync(join(__dirname, '../release-notes/v0.3.0.md'), 'utf8').trim()
      : JSON.parse(api('releases/generate-notes', '-f', `tag_name=${version}`,
        '-f', `target_commitish=${process.env.GITHUB_SHA || 'main'}`)).body;
    releases.push({ tag_name: version, body });
  }
  console.log(JSON.stringify(selectNotes(releases, version)));
}

module.exports = { selectNotes };
