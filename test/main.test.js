'use strict';
/* Tests for providers, storage, reminders and export (no Electron needed). */
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const providers = require('../src/main/providers');
const { createStore } = require('../src/main/store');
const { dueReminders } = require('../src/main/notify');
const { letterToDocx } = require('../src/main/exporter');

const IMG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
const seen = [];

function server() {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      let b = ''; req.on('data', d => { b += d; });
      req.on('end', () => {
        const body = b ? JSON.parse(b) : null;
        seen.push({ url: req.url, headers: req.headers, body });
        const send = (code, obj) => { rsp.writeHead(code, { 'content-type': 'application/json' }); rsp.end(JSON.stringify(obj)); };
        if (req.url === '/api/tags') return send(200, { models: [{ name: 'qwen2.5vl:7b', size: 1 }, { name: 'llama3.1:8b', size: 1 }] });
        if (req.url === '/api/chat') {
          if (body.model === 'missing') return send(404, { error: 'model "missing" not found, try pulling it first' });
          return send(200, { message: { role: 'assistant', content: '{"ok":true,"via":"ollama","imgs":' + ((body.messages[0].images || []).length) + '}' } });
        }
        if (req.url === '/v1/chat/completions') {
          if (req.headers.authorization === 'Bearer bad') return send(401, { error: { message: 'invalid key' } });
          const c = body.messages[0].content;
          return send(200, { choices: [{ message: { content: 'OAI ' + (Array.isArray(c) ? c.length : 'text') } }] });
        }
        if (req.url === '/v1/models') return send(200, { data: [{ id: 'gpt-x' }] });
        if (req.url === '/v1/messages') return send(200, { content: [{ type: 'text', text: 'ANT ' + body.messages[0].content.length + ' ' + req.headers['x-api-key'] }] });
        send(404, {});
      });
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

function fakeClaude(dir) {
  const p = path.join(dir, 'claude');
  fs.writeFileSync(p, `#!/usr/bin/env node
const fs=require('fs');
const args=process.argv.slice(2);
if(args[0]==='--version'){console.log('2.9.9 (Claude Code)');process.exit(0);}
let inp='';process.stdin.on('data',d=>inp+=d);process.stdin.on('end',()=>{
  const mode=fs.existsSync(process.env.HOME+'/cc-mode')?fs.readFileSync(process.env.HOME+'/cc-mode','utf8'):'ok';
  if(mode==='limit'){console.log(JSON.stringify({type:'result',subtype:'success',is_error:true,result:'Third-party apps now draw from your extra usage, not your plan limits.'}));return;}
  const imgs=fs.readdirSync(process.cwd()).filter(f=>f.endsWith('.jpg'));
  const out={key:process.env.ANTHROPIC_API_KEY?'LEAK':'none',args,imgs,mentions:imgs.every(f=>inp.includes(f)),json:inp.includes('only the JSON object')};
  console.log(JSON.stringify({type:'result',subtype:'success',is_error:false,result:JSON.stringify(out),total_cost_usd:0.01}));
});
`);
  fs.chmodSync(p, 0o755);
  return p;
}

(async () => {
  const s = await server();
  const base = 'http://127.0.0.1:' + s.address().port;
  const ai = (route, extra) => Object.assign({ route: { main: route }, privateMode: false, providers: {
    ollama: { baseUrl: base, model: 'llama3.1:8b', visionModel: 'qwen2.5vl:7b' },
    openai: { baseUrl: base + '/v1', model: 'gpt-x' },
    lmstudio: { baseUrl: base + '/v1', model: 'local-model' },
    anthropic: { baseUrl: base, model: 'claude-sonnet-5-5' },
    claudecode: {}
  } }, extra || {});

  // Ollama: text uses model, images use vision model, json sets format
  let r = await providers.run('ollama', ai('ollama'), {}, { prompt: 'hi', images: [IMG, IMG], json: true });
  assert.ok(r.text.includes('"imgs":2'));
  let last = seen[seen.length - 1];
  assert.strictEqual(last.body.model, 'qwen2.5vl:7b'); assert.strictEqual(last.body.format, 'json'); assert.strictEqual(last.body.stream, false);
  await providers.run('ollama', ai('ollama'), {}, { prompt: 'hi', images: [] });
  assert.strictEqual(seen[seen.length - 1].body.model, 'llama3.1:8b');
  const cfgMissing = ai('ollama'); cfgMissing.providers.ollama.model = 'missing';
  await assert.rejects(providers.run('ollama', cfgMissing, {}, { prompt: 'x' }), /ollama pull missing/);
  const off = ai('ollama'); off.providers.ollama.baseUrl = 'http://127.0.0.1:59997';
  await assert.rejects(providers.run('ollama', off, {}, { prompt: 'x' }), /Ollama is not running/);
  const models = await providers.listOllamaModels(base);
  assert.deepStrictEqual(models.map(m => m.vision), [true, false]);
  console.log('ok ollama');

  // OpenAI-compatible
  r = await providers.run('openai', ai('openai'), { openai: 'k1' }, { prompt: 'p', images: [IMG] });
  assert.strictEqual(r.text, 'OAI 2'); assert.strictEqual(seen[seen.length - 1].headers.authorization, 'Bearer k1');
  assert.ok(seen[seen.length - 1].body.messages[0].content[1].image_url.url.startsWith('data:image/jpeg;base64,'));
  await assert.rejects(providers.run('openai', ai('openai'), { openai: 'bad' }, { prompt: 'p' }), /rejected/);
  r = await providers.run('lmstudio', ai('lmstudio'), {}, { prompt: 'p' }); // local, no key needed
  assert.strictEqual(r.text, 'OAI text');
  const remote = ai('openai'); remote.providers.openai.baseUrl = 'https://api.example.com/v1';
  await assert.rejects(providers.run('openai', remote, {}, { prompt: 'p' }), /No API key/);
  assert.strictEqual((await providers.listOpenAIModels(base + '/v1', 'k'))[0].name, 'gpt-x');
  console.log('ok openai-compatible');

  // Anthropic
  r = await providers.run('anthropic', ai('anthropic'), { anthropic: 'sk-a' }, { prompt: 'p', images: [IMG] });
  assert.strictEqual(r.text, 'ANT 2 sk-a');
  await assert.rejects(providers.run('anthropic', ai('anthropic'), {}, { prompt: 'p' }), /No Anthropic API key/);
  console.log('ok anthropic');

  // Private mode
  await assert.rejects(providers.run('anthropic', ai('anthropic', { privateMode: true }), { anthropic: 'k' }, { prompt: 'p' }), /Private mode/);
  await assert.rejects(providers.run('claudecode', ai('claudecode', { privateMode: true }), {}, { prompt: 'p' }), /Private mode/);
  r = await providers.run('ollama', ai('ollama', { privateMode: true }), {}, { prompt: 'p' });
  assert.ok(r.text);
  console.log('ok private mode');

  // Claude Code via fake CLI
  if (process.platform !== 'win32') {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-home-'));
    const bin = fakeClaude(home);
    process.env.HOME = home; process.env.ANTHROPIC_API_KEY = 'should-not-leak';
    const det = await providers.detectClaude(bin);
    assert.ok(det.found && /2\.9\.9/.test(det.version));
    const cc = ai('claudecode'); cc.providers.claudecode = { path: bin, model: 'sonnet' };
    r = await providers.run('claudecode', cc, {}, { prompt: 'Analyse', images: [IMG, IMG, IMG], json: true });
    const o = JSON.parse(r.text);
    assert.strictEqual(o.key, 'none');
    assert.deepStrictEqual(o.imgs, ['page-01.jpg', 'page-02.jpg', 'page-03.jpg']);
    assert.ok(o.mentions && o.json);
    assert.ok(o.args.includes('-p') && o.args.includes('--allowedTools') && o.args.includes('sonnet'));
    assert.strictEqual(o.args[o.args.indexOf('--max-turns') + 1], '6');
    r = await providers.run('claudecode', cc, {}, { prompt: 'Hi' });
    assert.ok(!JSON.parse(r.text).args.includes('--allowedTools'));
    fs.writeFileSync(path.join(home, 'cc-mode'), 'limit');
    await assert.rejects(providers.run('claudecode', cc, {}, { prompt: 'Hi' }), /usage or credit limit/);
    const none = ai('claudecode'); none.providers.claudecode = { path: '/nope/claude' };
    process.env.PATH = '/usr/bin:/bin'; process.env.SHELL = '/bin/sh';
    // may still be found if a real claude exists on this machine; only check the error text when not found
    const f = await providers.findClaude('/nope/claude');
    if (!f) await assert.rejects(providers.run('claudecode', none, {}, { prompt: 'x' }), /not found/);
    console.log('ok claude code');
  }

  // Store with no keychain
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-store-'));
  const st = createStore(dir, null);
  assert.strictEqual(st.load(), null);
  const state = { v: 1, letters: { a: { id: 'a', u: 1 }, b: { id: 'b', u: 1 } }, settings: {} };
  st.save(state);
  assert.deepStrictEqual(st.load(), state);
  st.save({ v: 1, letters: { a: { id: 'a', u: 2 } }, settings: {} }); // smaller: today's backup must keep 2 letters
  const bks = st.listBackups();
  assert.strictEqual(bks.length, 1); assert.strictEqual(bks[0].n, 2);
  assert.strictEqual(Object.keys(st.readBackup(bks[0].file).letters).length, 2);
  assert.strictEqual(st.readBackup('../data.json'), null);
  fs.writeFileSync(path.join(dir, 'data.json'), '{broken');
  assert.strictEqual(Object.keys(st.load().letters).length, 2); // falls back to backup
  st.setSecret('openai', 'sk-123');
  assert.strictEqual(st.getSecrets().openai, 'sk-123');
  assert.deepStrictEqual(st.secretStatus(), { saved: { openai: true }, encrypted: false });
  st.setSecret('openai', '');
  assert.strictEqual(st.getSecrets().openai, undefined);
  console.log('ok store');

  // Reminders
  const L = { letters: {
    x: { id: 'x', status: 'open', an: { sender: { name: 'Finanzamt' }, deadlines: [{ date: '2026-12-26', label: 'Einspruch' }, { date: '2026-12-20', label: 'Docs' }, { date: '2026-12-01', label: 'Old' }, { date: '2027-03-01', label: 'Far' }], amounts: [{ amount: '50 €', due: '2026-12-19' }] }, doneDl: [] },
    y: { id: 'y', status: 'done', an: { deadlines: [{ date: '2026-12-20', label: 'Done letter' }] } }
  } };
  const now = new Date(2026, 11, 19, 10);
  let rem = dueReminders(L, {}, now, {});
  assert.deepStrictEqual(rem.map(x => x.title), ['Deadline due in 7 days', 'Deadline due tomorrow', 'Overdue: 18 days overdue', 'Deadline due today']);
  const sent = {}; rem.forEach(x => { sent[x.sentKey] = 1; });
  assert.strictEqual(dueReminders(L, sent, now, {}).length, 0);
  assert.strictEqual(dueReminders(L, {}, now, { notifications: false }).length, 0);
  console.log('ok reminders');

  // Word export
  const buf = await letterToDocx('Max Mustermann\nStraße 1\n\nSehr geehrte Damen und Herren,');
  assert.strictEqual(buf.slice(0, 2).toString(), 'PK');
  console.log('ok docx');

  s.close();
  console.log('ALL MAIN TESTS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
