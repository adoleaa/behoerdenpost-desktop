'use strict';
/* UI smoke test: loads the real renderer in jsdom with a fake window.api. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const R = path.join(__dirname, '..', 'src', 'renderer');
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
const app = fs.readFileSync(path.join(R, 'app.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const LETTER = 'Finanzamt Berlin, Steuernummer 12/345/67890. Bescheid für 2025 über Einkommensteuer vom 10.12.2026. Sie haben 1.234,00 € nachzuzahlen bis 15.01.2027. Gegen diesen Bescheid ist der Einspruch zulässig innerhalb eines Monats nach Bekanntgabe.';
const AN = { title: 'Tax assessment 2025', sender: { name: 'Finanzamt Berlin', category: 'Tax office (Finanzamt)' }, letter_date: '2026-12-10', letter_type: 'Bescheid', references: [{ label: 'Steuernummer', value: '12/345/67890' }], summary: 'You owe tax.', what_they_want: 'Pay or object.', urgency: 'high', deadlines: [{ date: '2027-01-13', label: 'Objection deadline', is_estimate: true, assumption: 'Delivered 3 days after.', source_quote: 'innerhalb eines Monats nach Bekanntgabe' }], amounts: [{ amount: '1.234,00 €', purpose: 'Einkommensteuer', due: '2027-01-15', source_quote: 'bis 15.01.2027' }], actions: [{ step: 'Check the figures' }], key_terms: [{ de: 'Bescheid', explanation: 'decision' }], legal_remedy: { available: true, type: 'Einspruch' }, high_stakes: true, high_stakes_reason: 'Large amount', suggested_replies: ['objection'] };

(async () => {
  const calls = { ai: [], saves: [], docx: [], secrets: {} };
  let stored = null;
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'file:///app/index.html', pretendToBeVisual: true });
  const w = dom.window;
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  let clip = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { clip = t; return Promise.resolve(); } } });
  w.api = {
    platform: 'darwin',
    loadState: async () => stored,
    saveState: async s => { calls.saves.push(JSON.parse(JSON.stringify(s))); return true; },
    ai: async req => {
      calls.ai.push(req);
      if (req.task === 'analyse') return { ok: true, text: 'Here you go:\n```json\n' + JSON.stringify(AN) + '\n```' };
      if (req.task === 'reply') return { ok: true, text: JSON.stringify({ letter_de: 'Max Mustermann\n\nEinspruch gegen den Bescheid vom 10.12.2026', translation: 'Objection', checklist: ['Sign'], send_via: 'ELSTER' }) };
      if (req.task === 'ask') return { ok: false, message: 'Claude Code says your usage or credit limit is reached: test', code: 'rate_limited' };
      return { ok: true, text: 'transcribed' };
    },
    testProvider: async id => id === 'ollama' ? { ok: false, message: 'Ollama is not running.' } : { ok: true, ms: 1200 },
    detectClaude: async () => ({ found: true, path: '/Users/max/.local/bin/claude', version: '2.1.0 (Claude Code)' }),
    listOllamaModels: async () => ({ ok: true, models: [{ name: 'qwen2.5vl:7b', vision: true }, { name: 'llama3.1:8b' }] }),
    listOpenAIModels: async () => ({ ok: true, models: [{ name: 'gpt-x' }] }),
    secretStatus: async () => ({ saved: Object.fromEntries(Object.keys(calls.secrets).map(k => [k, true])), encrypted: true }),
    setSecret: async (k, v) => { if (v) calls.secrets[k] = v; else delete calls.secrets[k]; return true; },
    exportDocx: async (t, n) => { calls.docx.push([t, n]); return { ok: true }; },
    exportPdf: async () => ({ ok: true }),
    exportJSON: async () => ({ ok: true }),
    importJSON: async () => ({ ok: true, text: JSON.stringify({ v: 1, letters: { phone1: { id: 'phone1', u: 5, created: 5, status: 'open', text: 'x', an: Object.assign({}, AN, { title: 'From phone' }) } }, settings: { name: 'Max' } }) }),
    listBackups: async () => [{ file: 'backup-2026-12-19.json', date: '2026-12-19', n: 1 }],
    readBackup: async () => null,
    openDataFolder: async () => {},
    openExternal: async () => {},
    appInfo: async () => ({ version: '1.0.0', dataDir: '/Users/max/Library/Application Support/Behoerdenpost/data' }),
    onOpenLetter: () => {}
  };
  w.eval(app);
  await sleep(50);
  const $ = s => w.document.querySelector(s);
  const click = el => { assert.ok(el, 'missing element'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const type = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const change = (el, v) => { if (typeof v === 'boolean') el.checked = v; else if (v != null) el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

  assert.ok($('#view').textContent.includes('Your official mail'));
  assert.strictEqual($('#prov').textContent, 'Claude Code');
  // nothing saved before load finished + no user action
  assert.strictEqual(calls.saves.length, 0);

  // add letter by pasting text
  click($('[data-tab="add"]'));
  click($('[data-act="pastemode"]'));
  type($('[data-addtext]'), LETTER);
  assert.strictEqual($('[data-act="analyse"]').disabled, false);
  click($('[data-act="analyse"]'));
  await sleep(500);
  assert.strictEqual(calls.ai[0].task, 'analyse');
  assert.strictEqual(calls.ai[0].ai.route.main, 'claudecode');
  assert.ok($('#view').textContent.includes('Tax assessment 2025'), 'letter view');
  assert.ok($('#view').textContent.includes('Important letter'));
  assert.ok($('#hdr').textContent.length > 0);
  await sleep(400);
  assert.ok(calls.saves.length >= 1, 'saved');
  assert.strictEqual(Object.values(calls.saves.pop().letters).length, 1);
  console.log('ok analyse');

  // reply + export
  click($('[data-act="rtype"][data-t="objection"]'));
  type($('[data-rnotes]'), 'Income is wrong');
  click($('[data-act="genreply"]'));
  await sleep(300);
  assert.strictEqual(calls.ai[1].task, 'reply');
  assert.ok(calls.ai[1].prompt.includes('Income is wrong'));
  const ta = $('textarea[data-rid]');
  assert.ok(ta && ta.value.includes('Einspruch'));
  assert.ok($('#view').textContent.includes('Claude Code ·'), 'reply shows provider');
  click($('[data-act="exportdocx"]'));
  await sleep(50);
  assert.strictEqual(calls.docx.length, 1);
  assert.ok(calls.docx[0][1].startsWith('Antwort Finanzamt Berlin 12/345/67890'));
  console.log('ok reply + export');

  // question error shown as toast, not crash
  type($('[data-qa]'), 'Do I have to pay?');
  click($('[data-act="ask"]'));
  await sleep(100);
  assert.ok($('#toast').textContent.includes('usage or credit limit'));
  console.log('ok error handling');

  // settings: routing, private mode, keys, models, tests
  click($('[data-tab="set"]'));
  await sleep(100);
  const v = $('#view').textContent;
  assert.ok(v.includes('Found Claude Code 2.1.0'));
  change($('[data-route="main"]'), 'ollama');
  assert.strictEqual($('#prov').textContent, 'Ollama');
  change($('[data-route="reply"]'), 'claudecode');
  click($('[data-act="listmodels"][data-p="ollama"]'));
  await sleep(50);
  click($('[data-act="pickmodel"][data-m="llama3.1:8b"][data-f="model"]'));
  click($('[data-act="testprov"][data-p="ollama"]'));
  await sleep(50);
  assert.ok($('#view').textContent.includes('Ollama is not running'));
  type($('[data-key="anthropic"]'), 'sk-ant-1');
  click($('[data-act="savekey"][data-k="anthropic"]'));
  await sleep(50);
  assert.strictEqual(calls.secrets.anthropic, 'sk-ant-1');
  assert.ok($('#view').innerHTML.includes('saved'));
  change($('[data-preset]'), 'openrouter');
  assert.strictEqual($('[data-pv="openai.baseUrl"]').value, 'https://openrouter.ai/api/v1');
  change($('[data-private]'), true);
  assert.ok($('#prov').textContent.includes('private'));
  await sleep(400);
  const saved = calls.saves[calls.saves.length - 1].settings.ai;
  assert.strictEqual(saved.route.main, 'ollama'); assert.strictEqual(saved.route.reply, 'claudecode');
  assert.strictEqual(saved.providers.ollama.model, 'llama3.1:8b'); assert.strictEqual(saved.privateMode, true);
  assert.ok(!JSON.stringify(calls.saves).includes('sk-ant-1'), 'API key must not be in the data file');
  console.log('ok settings');

  // export for phone, import from phone
  click($('[data-act="copyexport"]'));
  await sleep(20);
  const ex = JSON.parse(clip);
  assert.ok(ex.letters && !ex.settings.ai, 'export has letters, no AI settings');
  click($('[data-act="importjson"]'));
  await sleep(50);
  assert.ok($('#toast').textContent.includes('1 letter(s)'));
  click($('[data-tab="box"]'));
  assert.ok($('#view').textContent.includes('From phone'));
  console.log('ok import/export');

  // routing used for next analysis: read task goes to the route
  click($('[data-tab="add"]'));
  assert.ok($('#view').textContent.includes('Models: Ollama'));
  console.log('ALL RENDERER TESTS PASSED');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
