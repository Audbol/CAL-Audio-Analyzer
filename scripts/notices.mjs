// Writes THIRD-PARTY-NOTICES.md: the licences of everything the app ships besides its own code (the npm packages
// in the desktop build, the bundled fonts, RtAudio and the ASIO SDK in the native module, Electron). The desktop
// build copies it next to the app (build.extraResources). Run after changing dependencies: npm run notices
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n').trim();

function licenceText(dir) {
  const f = fs.readdirSync(dir).find((n) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(n));
  return f ? fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim() : null;
}

// Runtime npm packages (the desktop build packs production dependencies; the fonts are bundled into the page)
const dirs = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' })
  .trim()
  .split(/\r?\n/)
  .slice(1);
const seen = new Set();
const packages = dirs
  .map((dir) => {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return { name: `${pkg.name} ${pkg.version}`, url: typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url, licence: pkg.license, text: licenceText(dir) };
  })
  .filter((p) => !seen.has(p.name) && seen.add(p.name))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Repository field as a link: "owner/repo" and "github:owner/repo" shorthands become GitHub URLs. */
function sourceUrl(u) {
  const url = u.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^github:/, '');
  return /^[\w.-]+\/[\w.-]+$/.test(url) ? `https://github.com/${url}` : url;
}

const electron = JSON.parse(read('node_modules/electron/package.json'));
const sections = [
  {
    name: 'RtAudio',
    url: 'https://github.com/thestk/rtaudio',
    licence: 'MIT-style (RtAudio licence)',
    note: 'Compiled into the native audio module.',
    text: read('native/vendor/rtaudio/LICENSE'),
  },
  {
    name: 'Steinberg ASIO SDK 2.3.4',
    url: 'https://www.steinberg.net/developers/',
    licence: 'GPL-3.0 (interface files, chosen from Steinberg’s dual licence) and BSD-3-Clause (host helper files)',
    note: 'Compiled into the Windows native audio module. ASIO is a trademark of Steinberg Media Technologies GmbH. Details: native/vendor/rtaudio/include/asioinfo.txt.',
    text: read('native/vendor/rtaudio/include/LICENSE.txt'),
  },
  {
    name: 'IASIOThiscallResolver',
    licence: 'Public domain',
    note: 'By Ross Bencina and others; compiled into the Windows native audio module.',
    text: null,
  },
  {
    name: `Electron ${electron.version}`,
    url: 'https://github.com/electron/electron',
    licence: electron.license,
    note: 'The desktop runtime. The licences of Chromium and its components are in LICENSES.chromium.html next to the app.',
    text: licenceText(path.join(root, 'node_modules/electron')),
  },
  ...packages.map((p) => ({ ...p, note: null })),
];

const out = [
  '# Third-party notices',
  '',
  'CAL Audio Analyzer is licensed under the GNU General Public License, version 3 or later (see LICENSE). It includes the following components, under their own licences.',
  '',
  ...sections.map((s) => `- ${s.name}: ${s.licence}`),
  '',
];
for (const s of sections) {
  out.push('---', '', `## ${s.name}`, '', `Licence: ${s.licence}${s.url ? `  \nSource: ${sourceUrl(s.url)}` : ''}`, '');
  if (s.note) out.push(s.note, '');
  if (s.text) out.push('```', s.text, '```', '');
}
fs.writeFileSync(path.join(root, 'THIRD-PARTY-NOTICES.md'), out.join('\n'));
console.log(`THIRD-PARTY-NOTICES.md: ${sections.length} components`);
