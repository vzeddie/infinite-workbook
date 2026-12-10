'use strict';

const semver = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parts(tag) {
  return semver.exec(tag)?.slice(1).map(BigInt);
}

function compare(left, right) {
  const a = parts(left);
  const b = parts(right);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  }
  return 0;
}

function chooseVersion({ tags, currentTags, override, bump, labels }) {
  if (override && !parts(override)) throw new Error('Version override must be vX.Y.Z');
  const current = currentTags.filter(parts).sort(compare).at(-1);
  if (current) {
    if (override && override !== current) throw new Error('This commit already has version ' + current);
    return current;
  }

  const latest = tags.filter(parts).sort(compare).at(-1);
  if (override) {
    if (latest && compare(override, latest) <= 0) throw new Error('Version override must exceed ' + latest);
    return override;
  }
  if (!latest) return 'v0.3.0';

  const selected = !bump || bump === 'auto'
    ? ['major', 'minor', 'patch'].find(kind => labels.includes('release:' + kind)) || 'minor'
    : bump;
  const [major, minor, patch] = parts(latest);
  switch (selected) {
    case 'major': return `v${major + 1n}.0.0`;
    case 'minor': return `v${major}.${minor + 1n}.0`;
    case 'patch': return `v${major}.${minor}.${patch + 1n}`;
    default: throw new Error('Unknown bump ' + selected);
  }
}

if (require.main === module) {
  const { TAGS, CURRENT_TAGS, VERSION_OVERRIDE, BUMP, LABELS } = process.env;
  const lines = value => (value || '').split('\n');
  console.log(chooseVersion({
    tags: lines(TAGS), currentTags: lines(CURRENT_TAGS),
    override: VERSION_OVERRIDE, bump: BUMP, labels: lines(LABELS),
  }));
}
module.exports = { parts, compare, chooseVersion };
