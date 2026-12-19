'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Notification, safeStorage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const providers = require('./providers');
const { createStore } = require('./store');
const { dueReminders } = require('./notify');
const { letterToDocx, letterToHtml } = require('./exporter');

app.setName('Behoerdenpost');
if (process.platform === 'win32') app.setAppUserModelId('com.modalcraft.behoerdenpost');

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;
let store = null;
let STATE = null;
const sentFile = () => path.join(store.dir, 'reminders-sent.json');

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 420,
    minHeight: 560,
    title: 'Behördenpost',
    backgroundColor: '#f4f5f7',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  // open external links in the browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

/* ---------- reminders ---------- */
function checkReminders() {
  if (!STATE || !Notification.isSupported()) return;
  let sent = {};
  try { sent = JSON.parse(fs.readFileSync(sentFile(), 'utf8')); } catch (e) {}
  const due = dueReminders(STATE, sent, new Date(), STATE.settings || {});
  due.slice(0, 5).forEach(r => {
    const n = new Notification({ title: r.title, body: r.body, silent: false });
    n.on('click', () => { if (!win) createWindow(); else { win.show(); win.focus(); } setTimeout(() => win && win.webContents.send('open-letter', r.id), 600); });
    n.show();
  });
  due.forEach(r => { sent[r.sentKey] = Date.now(); });
  if (due.length) { try { fs.writeFileSync(sentFile(), JSON.stringify(sent)); } catch (e) {} }
}

/* ---------- IPC ---------- */
function safeName(n, ext) { return String(n || 'Antwort').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) + ext; }

function registerIpc() {
  ipcMain.handle('state:load', () => { STATE = store.load(); return STATE; });
  ipcMain.handle('state:save', (e, s) => { if (s && typeof s === 'object' && s.letters) { STATE = s; store.save(s); } return true; });

  ipcMain.handle('ai:run', async (e, req) => {
    const r = req || {};
    const ai = r.ai || {};
    const route = ai.route || {};
    const id = route[r.task] || route.main || 'claudecode';
    try {
      const out = await providers.run(id, ai, store.getSecrets(), { prompt: String(r.prompt || ''), images: Array.isArray(r.images) ? r.images : [], json: !!r.json });
      return { ok: true, text: out.text, provider: id, cost: out.cost };
    } catch (err) {
      return { ok: false, code: err.code || 'error', message: err.message || String(err), provider: id };
    }
  });
  ipcMain.handle('ai:test', async (e, id, ai) => {
    const t0 = Date.now();
    try {
      const out = await providers.run(id, ai || {}, store.getSecrets(), { prompt: 'Reply with exactly this JSON and nothing else: {"ok":true,"lang":"de"}', images: [], json: true });
      return { ok: true, text: out.text.slice(0, 200), ms: Date.now() - t0 };
    } catch (err) { return { ok: false, message: err.message, code: err.code }; }
  });
  ipcMain.handle('ai:detectClaude', (e, p) => providers.detectClaude(p));
  ipcMain.handle('ai:ollamaModels', async (e, url) => { try { return { ok: true, models: await providers.listOllamaModels(url) }; } catch (err) { return { ok: false, message: err.message }; } });
  ipcMain.handle('ai:openaiModels', async (e, url, which) => { try { return { ok: true, models: await providers.listOpenAIModels(url, store.getSecrets()[which || 'openai']) }; } catch (err) { return { ok: false, message: err.message }; } });

  ipcMain.handle('secret:status', () => store.secretStatus());
  ipcMain.handle('secret:set', (e, name, value) => { if (!/^(anthropic|openai|lmstudio)$/.test(name)) return false; store.setSecret(name, String(value || '').trim()); return true; });

  ipcMain.handle('export:docx', async (e, text, name) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: safeName(name, '.docx'), filters: [{ name: 'Word document', extensions: ['docx'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, await letterToDocx(text));
    shell.showItemInFolder(r.filePath);
    return { ok: true, path: r.filePath };
  });
  ipcMain.handle('export:pdf', async (e, text, name) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: safeName(name, '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    try {
      await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(letterToHtml(text)));
      const pdf = await pw.webContents.printToPDF({ pageSize: 'A4', printBackground: false, margins: { marginType: 'none' } });
      fs.writeFileSync(r.filePath, pdf);
    } finally { pw.destroy(); }
    shell.showItemInFolder(r.filePath);
    return { ok: true, path: r.filePath };
  });
  ipcMain.handle('export:json', async (e, json, name) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: safeName(name || 'behoerdenpost-export', '.json'), filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.writeFileSync(r.filePath, json, 'utf8');
    return { ok: true, path: r.filePath };
  });
  ipcMain.handle('import:json', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json', 'txt'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    return { ok: true, text: fs.readFileSync(r.filePaths[0], 'utf8') };
  });
  ipcMain.handle('backup:list', () => store.listBackups());
  ipcMain.handle('backup:read', (e, f) => store.readBackup(f));
  ipcMain.handle('app:openData', () => shell.openPath(store.dir));
  ipcMain.handle('app:openExternal', (e, url) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); });
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), dataDir: store.dir, platform: process.platform, arch: process.arch }));
}

app.whenReady().then(() => {
  store = createStore(path.join(app.getPath('userData'), 'data'), safeStorage);
  STATE = store.load();
  registerIpc();
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  createWindow();
  setTimeout(checkReminders, 8000);
  setInterval(checkReminders, 60 * 60 * 1000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
