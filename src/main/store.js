'use strict';
/* Local storage: one JSON data file, 7 daily backups, and API keys encrypted with the OS keychain. */
const fs = require('fs');
const path = require('path');

function createStore(dir, safeStorage) {
  fs.mkdirSync(dir, { recursive: true });
  const dataFile = path.join(dir, 'data.json');
  const secretFile = path.join(dir, 'secrets.json');
  const bkDir = path.join(dir, 'backups');
  fs.mkdirSync(bkDir, { recursive: true });

  function writeAtomic(file, text) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, file);
  }
  function readJSON(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
  }
  const countLetters = st => Object.values((st && st.letters) || {}).filter(l => l && !l.deleted).length;

  function load() {
    const st = readJSON(dataFile, null);
    if (st) return st;
    // data file damaged or missing: fall back to the newest backup
    const bks = listBackups();
    if (bks.length) { const b = readJSON(path.join(bkDir, bks[0].file), null); if (b) return b; }
    return null;
  }

  function save(state) {
    const json = JSON.stringify(state);
    writeAtomic(dataFile, json);
    backup(state, json);
  }

  function dayStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function backup(state, json) {
    const n = countLetters(state);
    if (!n) return;
    const f = path.join(bkDir, 'backup-' + dayStr() + '.json');
    const old = readJSON(f, null);
    if (old && countLetters(old) > n) return; // never replace today's backup with a smaller copy
    writeAtomic(f, json || JSON.stringify(state));
    const all = fs.readdirSync(bkDir).filter(x => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().reverse();
    all.slice(7).forEach(x => { try { fs.unlinkSync(path.join(bkDir, x)); } catch (e) {} });
  }

  function listBackups() {
    let files = [];
    try { files = fs.readdirSync(bkDir).filter(x => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().reverse(); } catch (e) {}
    return files.map(file => {
      let n = 0, t = 0;
      try { const st = fs.statSync(path.join(bkDir, file)); t = st.mtimeMs; n = countLetters(readJSON(path.join(bkDir, file), {})); } catch (e) {}
      return { file, date: file.slice(7, 17), n, t };
    });
  }
  function readBackup(file) {
    if (!/^backup-\d{4}-\d{2}-\d{2}\.json$/.test(file)) return null;
    return readJSON(path.join(bkDir, file), null);
  }

  /* secrets */
  const canEncrypt = () => { try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch (e) { return false; } };
  function readSecrets() { return readJSON(secretFile, {}); }
  function setSecret(name, value) {
    const all = readSecrets();
    if (!value) delete all[name];
    else if (canEncrypt()) all[name] = { enc: true, v: safeStorage.encryptString(value).toString('base64') };
    else all[name] = { enc: false, v: Buffer.from(value, 'utf8').toString('base64') };
    writeAtomic(secretFile, JSON.stringify(all));
    try { fs.chmodSync(secretFile, 0o600); } catch (e) {}
  }
  function getSecrets() {
    const out = {};
    Object.entries(readSecrets()).forEach(([k, s]) => {
      try { out[k] = s.enc ? safeStorage.decryptString(Buffer.from(s.v, 'base64')) : Buffer.from(s.v, 'base64').toString('utf8'); } catch (e) {}
    });
    return out;
  }
  function secretStatus() {
    const s = readSecrets();
    const out = {};
    Object.keys(s).forEach(k => { out[k] = true; });
    return { saved: out, encrypted: canEncrypt() };
  }

  return { dir, load, save, listBackups, readBackup, setSecret, getSecrets, secretStatus, dayStr };
}

module.exports = { createStore };
