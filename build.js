'use strict';

const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { parts } = require('./tools/version');

const [version = 'v0.3.0', notesPath] = process.argv.slice(2);
if (!parts(version)) throw new Error('Use node build.js vX.Y.Z [release-notes.json]');

const root = __dirname;
const read = file => readFileSync(join(root, file), 'utf8');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const escapeHtml = value => value.replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
const notes = notesPath ? JSON.parse(readFileSync(notesPath, 'utf8')) : version === 'v0.3.0' ? [
  { kind: 'Minor', version, body: read('release-notes/v0.3.0.md').trim() },
] : [];
const sections = notes.map(note => `<details open><summary>${escapeHtml(note.kind)} ${escapeHtml(note.version)}</summary>
<pre style="white-space:pre-wrap">${escapeHtml(note.body)}</pre></details>`);
const fields = {
  VERSION: version,
  COMMIT: git('rev-parse', 'HEAD'),
  DATE: new Date().toISOString().slice(0, 10),
  NOTES: sections.join('\n') || '<p>No release notes available.</p>',
  LICENSE: escapeHtml(read('LICENSE.md').trim()),
};
const html = read('src/index.html').replace(/@@([A-Z]+)@@/g, (placeholder, key) => {
  if (!Object.hasOwn(fields, key)) throw new Error('Unrecognized build placeholder ' + placeholder);
  return fields[key];
});

const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });
const artifact = join(dist, `infinite-workbook-${version}.html`);
writeFileSync(artifact, html);
console.log(artifact);
