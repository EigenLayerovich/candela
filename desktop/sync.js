/* Baizak Charts desktop app — cloud folder sync: your setup kept in a folder that iCloud Drive, OneDrive,
 * Dropbox or Google Drive copies between your computers. The page decides what to save and when; this file
 * only reads and writes inside "<the folder you picked>/Baizak Charts":
 *   sync.json   the latest setup, with a revision id ("rev") so two computers can't overwrite each other unseen
 *   Backups/    a copy per hour and computer (the newest 40 are kept), to go back to an earlier setup
 * Plain Node (no Electron), so it can be tested on its own. */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const DIR = 'Baizak Charts', FILE = 'sync.json', HIST = 'Backups', KEEP = 40;
const NAME_RE = /^[\w.-]{1,120}\.json$/;

function paths(folder) {
  if (typeof folder !== 'string' || !folder || !path.isAbsolute(folder)) throw new Error('No sync folder chosen');
  const base = path.join(folder, DIR);
  return { base, file: path.join(base, FILE), hist: path.join(base, HIST) };
}
const revOf = (text) => { try { return JSON.parse(text).rev || null; } catch (e) { return null; } };
const readOr = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// the latest setup in the folder: its text, null when there is none yet, or { icloud: true } while iCloud
// Drive hasn't downloaded it to this Mac yet
function read(folder) {
  const { base, file } = paths(folder);
  if (!fs.existsSync(folder)) return { missing: true };
  const text = readOr(file);
  if (text == null && fs.existsSync(path.join(base, '.' + FILE + '.icloud'))) return { icloud: true };
  return text;
}

// Save the setup. expect: the revision this computer last saw (null: there must be none yet; '*': overwrite
// whatever is there). When another computer saved in between, nothing is written and the result carries its
// text. snap: also keep a copy in Backups under that name. keepOld: put the file being replaced in Backups.
function write(folder, text, { expect = '*', snap = '', keepOld = false } = {}) {
  const { file, hist } = paths(folder);
  if (!fs.existsSync(folder)) return { error: `The folder isn't there any more: ${folder}` };
  fs.mkdirSync(hist, { recursive: true });
  const cur = readOr(file);
  if (expect !== '*' && cur != null && revOf(cur) !== expect) return { conflict: true, text: cur };
  if (keepOld && cur != null) fs.writeFileSync(path.join(hist, `${stamp()}_replaced.json`), cur);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file); // whole file or nothing, so the other computer never reads half of it
  if (snap && NAME_RE.test(snap)) { fs.writeFileSync(path.join(hist, snap), text); prune(hist); }
  return { ok: true };
}
const pad = (n) => String(n).padStart(2, '0');
function stamp(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; }
function prune(hist) {
  const files = list(hist);
  for (const f of files.slice(KEEP)) { try { fs.unlinkSync(path.join(hist, f.name)); } catch (e) { /* in use: next time */ } }
}
function list(hist) {
  let names = [];
  try { names = fs.readdirSync(hist).filter((n) => NAME_RE.test(n)); } catch (e) { return []; }
  return names.map((name) => { const st = fs.statSync(path.join(hist, name)); return { name, size: st.size, mtime: st.mtimeMs }; })
    .sort((a, b) => b.mtime - a.mtime);
}
// earlier setups, newest first
function history(folder) { return list(paths(folder).hist); }
function readBackup(folder, name) {
  if (!NAME_RE.test(String(name))) throw new Error('Bad backup name');
  return fs.readFileSync(path.join(paths(folder).hist, name), 'utf8');
}

// cloud folders on this computer, to pick from instead of browsing for one
function suggest(home = os.homedir(), platform = process.platform, env = process.env) {
  const out = [], add = (label, p) => { try { if (p && fs.statSync(p).isDirectory() && !out.some((x) => x.path === p)) out.push({ label, path: p }); } catch (e) { /* not there */ } };
  if (platform === 'darwin') {
    add('iCloud Drive', path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'));
    let cs = [];
    try { cs = fs.readdirSync(path.join(home, 'Library', 'CloudStorage')); } catch (e) { /* none */ }
    for (const n of cs) {
      const p = path.join(home, 'Library', 'CloudStorage', n);
      if (/^OneDrive/i.test(n)) add('OneDrive', p);
      else if (/^Dropbox/i.test(n)) add('Dropbox', p);
      else if (/^GoogleDrive/i.test(n)) add('Google Drive', fs.existsSync(path.join(p, 'My Drive')) ? path.join(p, 'My Drive') : p);
      else if (/^Box/i.test(n)) add('Box', p);
    }
    add('Dropbox', path.join(home, 'Dropbox'));
  } else {
    add('OneDrive', env.OneDrive || env.OneDriveConsumer || path.join(home, 'OneDrive'));
    add('OneDrive (work)', env.OneDriveCommercial);
    add('iCloud Drive', path.join(home, 'iCloudDrive'));
    add('Dropbox', path.join(home, 'Dropbox'));
    add('Google Drive', 'G:\\My Drive');
    add('Google Drive', path.join(home, 'Google Drive'));
  }
  return out;
}

// "Windows · DESKTOP-4F2K" / "Mac · Kamils-MacBook-Pro": shown next to each save
function device() {
  const kind = process.platform === 'darwin' ? 'Mac' : process.platform === 'win32' ? 'Windows' : 'Linux';
  return `${kind} · ${os.hostname().replace(/\.local$/, '')}`.slice(0, 60);
}

module.exports = { read, write, history, readBackup, suggest, device, stamp, paths, DIR };
