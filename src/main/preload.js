'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a);

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  loadState: () => call('state:load'),
  saveState: s => call('state:save', s),
  ai: req => call('ai:run', req),
  testProvider: (id, ai) => call('ai:test', id, ai),
  detectClaude: p => call('ai:detectClaude', p),
  listOllamaModels: url => call('ai:ollamaModels', url),
  listOpenAIModels: (url, which) => call('ai:openaiModels', url, which),
  secretStatus: () => call('secret:status'),
  setSecret: (name, value) => call('secret:set', name, value),
  exportDocx: (text, name) => call('export:docx', text, name),
  exportPdf: (text, name) => call('export:pdf', text, name),
  exportJSON: (json, name) => call('export:json', json, name),
  importJSON: () => call('import:json'),
  listBackups: () => call('backup:list'),
  readBackup: f => call('backup:read', f),
  openDataFolder: () => call('app:openData'),
  openExternal: url => call('app:openExternal', url),
  appInfo: () => call('app:info'),
  onOpenLetter: fn => ipcRenderer.on('open-letter', (e, id) => fn(id))
});
