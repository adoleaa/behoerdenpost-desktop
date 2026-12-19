'use strict';
/*
 * AI providers for Behoerdenpost Desktop.
 *  - claudecode : the official Claude Code CLI on this computer (claude -p), uses the user's own login
 *  - anthropic  : Anthropic API with an API key
 *  - openai     : any OpenAI-compatible API (OpenAI, OpenRouter, Mistral, Gemini, Groq, custom)
 *  - lmstudio   : LM Studio local server (OpenAI-compatible, local)
 *  - ollama     : Ollama local server
 * Every provider gets the same input: { prompt, images: [base64 jpeg], json } and returns { text }.
 */
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PROVIDERS = {
  claudecode: { name: 'Claude Code (your subscription)', local: false, vision: true },
  anthropic: { name: 'Anthropic API key', local: false, vision: true },
  openai: { name: 'OpenAI-compatible API', local: false, vision: true },
  lmstudio: { name: 'LM Studio (local)', local: true, vision: true },
  ollama: { name: 'Ollama (local, free)', local: true, vision: true }
};

const DEFAULT_TIMEOUT = 6 * 60 * 1000;

class AIError extends Error {
  constructor(message, code) { super(message); this.code = code || 'error'; }
}

function isLocalUrl(u) {
  try { const h = new URL(u).hostname; return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]'; } catch (e) { return false; }
}

function isLocalProvider(id, cfg) {
  if (id === 'ollama') return isLocalUrl((cfg && cfg.baseUrl) || 'http://localhost:11434');
  if (id === 'lmstudio') return isLocalUrl((cfg && cfg.baseUrl) || 'http://localhost:1234/v1');
  if (id === 'openai') return isLocalUrl((cfg && cfg.baseUrl) || '');
  return false;
}

function trimSlash(s) { return String(s || '').replace(/\/+$/, ''); }

async function httpJSON(url, opts, timeoutMs) {
  let res;
  try {
    res = await fetch(url, Object.assign({}, opts, { signal: AbortSignal.timeout(timeoutMs || DEFAULT_TIMEOUT) }));
  } catch (e) {
    const c = e && (e.cause && e.cause.code || e.code || e.name);
    if (c === 'ECONNREFUSED' || c === 'ENOTFOUND' || c === 'EAI_AGAIN') throw new AIError('Could not connect to ' + new URL(url).host + '. Is the server running and the address correct?', 'offline');
    if (c === 'TimeoutError' || c === 'AbortError') throw new AIError('The model took too long to answer. Try again, or use a smaller or faster model.', 'timeout');
    throw new AIError('Network error: ' + (e && e.message || e), 'network');
  }
  const raw = await res.text();
  let body = null; try { body = raw ? JSON.parse(raw) : null; } catch (e) { body = null; }
  if (!res.ok) {
    const msg = (body && (body.error && (body.error.message || body.error) || body.message)) || raw.slice(0, 300) || res.statusText;
    const m = typeof msg === 'string' ? msg : JSON.stringify(msg);
    if (res.status === 401 || res.status === 403) throw new AIError('The API key was rejected (' + res.status + '). Check it in Settings.', 'auth');
    if (res.status === 429) throw new AIError('Rate limit or usage limit reached. Wait a moment and try again. (' + m + ')', 'rate_limited');
    if (res.status === 413) throw new AIError('The letter is too long for this model. Try fewer pages or a model with a larger context.', 'too_large');
    throw new AIError('The provider returned an error (' + res.status + '): ' + m, 'http_' + res.status);
  }
  return body;
}

/* ---------- Anthropic API ---------- */
async function runAnthropic(cfg, secret, input) {
  if (!secret) throw new AIError('No Anthropic API key saved. Add it in Settings.', 'no_key');
  const content = [];
  (input.images || []).forEach(b64 => content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }));
  content.push({ type: 'text', text: input.prompt });
  const body = await httpJSON(trimSlash(cfg.baseUrl || 'https://api.anthropic.com') + '/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': secret, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-5', max_tokens: cfg.maxTokens || 8000, messages: [{ role: 'user', content }] })
  });
  const text = (body && Array.isArray(body.content) ? body.content : []).filter(b => b.type === 'text').map(b => b.text).join('');
  if (!text) throw new AIError('The model returned an empty answer.', 'empty');
  return { text };
}

/* ---------- OpenAI-compatible (OpenAI, OpenRouter, Mistral, Gemini, Groq, LM Studio) ---------- */
async function runOpenAI(cfg, secret, input, localDefault) {
  const base = trimSlash(cfg.baseUrl || localDefault || 'https://api.openai.com/v1');
  if (!cfg.model) throw new AIError('No model name set for this provider. Add it in Settings.', 'no_model');
  if (!secret && !isLocalUrl(base)) throw new AIError('No API key saved for ' + new URL(base).host + '. Add it in Settings.', 'no_key');
  let content = input.prompt;
  if (input.images && input.images.length) {
    content = [{ type: 'text', text: input.prompt }].concat(input.images.map(b64 => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } })));
  }
  const headers = { 'content-type': 'application/json' };
  if (secret) headers.authorization = 'Bearer ' + secret;
  if (/openrouter\.ai/.test(base)) { headers['HTTP-Referer'] = 'https://github.com/adoleaa/behoerdenpost-desktop'; headers['X-Title'] = 'Behoerdenpost Desktop'; }
  const payload = { model: cfg.model, messages: [{ role: 'user', content }], temperature: 0.2 };
  if (cfg.maxTokens) payload.max_tokens = cfg.maxTokens;
  const body = await httpJSON(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(payload) });
  const c = body && body.choices && body.choices[0] && body.choices[0].message && body.choices[0].message.content;
  const text = Array.isArray(c) ? c.map(p => p.text || '').join('') : (c || '');
  if (!text) throw new AIError('The model returned an empty answer.', 'empty');
  return { text };
}

/* ---------- Ollama ---------- */
async function runOllama(cfg, input) {
  const base = trimSlash(cfg.baseUrl || 'http://localhost:11434');
  const hasImg = input.images && input.images.length;
  const model = (hasImg && cfg.visionModel) ? cfg.visionModel : cfg.model;
  if (!model) throw new AIError('No Ollama model chosen. Pick one in Settings (for example qwen2.5vl:7b).', 'no_model');
  const msg = { role: 'user', content: input.prompt };
  if (hasImg) msg.images = input.images;
  const payload = { model, messages: [msg], stream: false, options: { temperature: 0.2, num_ctx: cfg.numCtx || 16384 } };
  if (input.json) payload.format = 'json';
  let body;
  try {
    body = await httpJSON(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  } catch (e) {
    if (e.code === 'offline') throw new AIError('Ollama is not running. Open the Ollama app (or run "ollama serve") and try again.', 'offline');
    if (e.code === 'http_404') throw new AIError('The Ollama model "' + model + '" is not installed. Run: ollama pull ' + model, 'no_model');
    throw e;
  }
  const text = body && body.message && body.message.content || '';
  if (!text) throw new AIError('The model returned an empty answer.', 'empty');
  return { text };
}

async function listOllamaModels(baseUrl) {
  const body = await httpJSON(trimSlash(baseUrl || 'http://localhost:11434') + '/api/tags', { method: 'GET' }, 8000)
    .catch(e => { if (e.code === 'offline') throw new AIError('Ollama is not running. Open the Ollama app and try again.', 'offline'); throw e; });
  return (body && body.models || []).map(m => ({ name: m.name, size: m.size, vision: /vl|vision|llava|gemma3|minicpm-v|moondream|qwen2\.5vl|llama4|mistral-small3/i.test(m.name) || !!(m.details && Array.isArray(m.details.families) && m.details.families.some(f => /clip|mllama/i.test(f))) }));
}

async function listOpenAIModels(baseUrl, secret) {
  const headers = {}; if (secret) headers.authorization = 'Bearer ' + secret;
  const body = await httpJSON(trimSlash(baseUrl) + '/models', { method: 'GET', headers }, 10000);
  return (body && body.data || []).map(m => ({ name: m.id }));
}

/* ---------- Claude Code CLI ---------- */
function extraPathDirs() {
  const h = os.homedir();
  if (process.platform === 'win32') {
    const ad = process.env.APPDATA || path.join(h, 'AppData', 'Roaming');
    const la = process.env.LOCALAPPDATA || path.join(h, 'AppData', 'Local');
    return [path.join(h, '.local', 'bin'), path.join(la, 'Microsoft', 'WinGet', 'Links'), path.join(ad, 'npm'), path.join(la, 'Programs', 'claude'), path.join(h, '.claude', 'local')];
  }
  return [path.join(h, '.local', 'bin'), path.join(h, '.claude', 'local'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', path.join(h, '.npm-global', 'bin'), path.join(h, '.volta', 'bin'), path.join(h, '.bun', 'bin')];
}

function childEnv() {
  const env = Object.assign({}, process.env);
  // Use the subscription login of Claude Code, never an API key from the environment.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  const sep = process.platform === 'win32' ? ';' : ':';
  const cur = (env.PATH || env.Path || '').split(sep).filter(Boolean);
  extraPathDirs().forEach(d => { if (cur.indexOf(d) < 0) cur.push(d); });
  // nvm installs
  try {
    const nvm = path.join(os.homedir(), '.nvm', 'versions', 'node');
    fs.readdirSync(nvm).forEach(v => { const d = path.join(nvm, v, 'bin'); if (cur.indexOf(d) < 0) cur.push(d); });
  } catch (e) { /* no nvm */ }
  env.PATH = cur.join(sep);
  if (process.platform === 'win32') env.Path = env.PATH;
  return env;
}

function exists(p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }

function shellLookup() {
  return new Promise(resolve => {
    if (process.platform === 'win32') {
      execFile('where', ['claude'], { env: childEnv(), timeout: 8000, windowsHide: true }, (err, out) => {
        const lines = String(out || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        resolve(lines.find(l => /\.exe$/i.test(l)) || lines.find(l => /\.cmd$/i.test(l)) || lines[0] || null);
      });
    } else {
      const sh = process.env.SHELL || '/bin/zsh';
      execFile(sh, ['-lc', 'command -v claude'], { env: childEnv(), timeout: 8000 }, (err, out) => {
        const p = String(out || '').trim().split('\n').pop();
        resolve(p && p.startsWith('/') ? p : null);
      });
    }
  });
}

async function findClaude(custom) {
  if (custom && exists(custom)) return custom;
  const names = process.platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude'];
  for (const d of extraPathDirs()) for (const n of names) { const p = path.join(d, n); if (exists(p)) return p; }
  return await shellLookup();
}

function spawnClaude(bin, args, opts) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
    // npm shims need a shell on Windows; arguments are fixed flags without user text.
    return spawn('"' + bin + '"', args.map(a => /\s/.test(a) ? '"' + a + '"' : a), Object.assign({ shell: true }, opts));
  }
  return spawn(bin, args, opts);
}

function claudeVersion(bin) {
  return new Promise(resolve => {
    let out = '';
    let p;
    try { p = spawnClaude(bin, ['--version'], { env: childEnv(), windowsHide: true }); } catch (e) { return resolve(null); }
    const t = setTimeout(() => { try { p.kill(); } catch (e) {} resolve(null); }, 15000);
    p.stdout.on('data', d => { out += d; });
    p.on('error', () => { clearTimeout(t); resolve(null); });
    p.on('close', code => { clearTimeout(t); resolve(code === 0 ? out.trim() : null); });
  });
}

async function detectClaude(custom) {
  const bin = await findClaude(custom);
  if (!bin) return { found: false };
  const version = await claudeVersion(bin);
  return { found: !!version, path: bin, version };
}

function friendlyClaudeError(text) {
  const t = String(text || '');
  if (/not logged in|please run \/login|login required|invalid api key|authentication/i.test(t)) return new AIError('Claude Code is not signed in. Open a terminal, run "claude", and sign in with your Claude account. Then try again.', 'auth');
  if (/extra usage|usage limit|rate limit|limit reached|credit/i.test(t)) return new AIError('Claude Code says your usage or credit limit is reached: ' + t.slice(0, 240), 'rate_limited');
  if (/max turns/i.test(t)) return new AIError('Claude Code stopped early (turn limit). Please try again.', 'error');
  return new AIError('Claude Code error: ' + t.slice(0, 400), 'error');
}

async function runClaudeCode(cfg, input) {
  const bin = await findClaude(cfg.path);
  if (!bin) throw new AIError('Claude Code was not found on this computer. Install it (see Settings) and sign in once by running "claude" in a terminal.', 'not_installed');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-cc-'));
  try {
    let prompt = input.prompt;
    const n = (input.images || []).length;
    if (n) {
      const files = input.images.map((b64, i) => { const f = 'page-' + String(i + 1).padStart(2, '0') + '.jpg'; fs.writeFileSync(path.join(work, f), Buffer.from(b64, 'base64')); return f; });
      prompt = 'The images for this task are these files in the current folder, in order: ' + files.join(', ') + '. Read each of them with the Read tool before answering. Do not create or change any files.\n\n' + prompt;
    }
    if (input.json) prompt += '\n\nYour final answer must be only the JSON object, with no text before or after it.';
    const args = ['-p', '--output-format', 'json', '--max-turns', String(n + 3)];
    if (n) args.push('--allowedTools', 'Read');
    if (cfg.model) args.push('--model', cfg.model);
    const out = await new Promise((resolve, reject) => {
      let so = '', se = '';
      let p;
      try { p = spawnClaude(bin, args, { cwd: work, env: childEnv(), windowsHide: true }); } catch (e) { return reject(new AIError('Could not start Claude Code: ' + e.message, 'not_installed')); }
      const timer = setTimeout(() => { try { p.kill(); } catch (e) {} reject(new AIError('Claude Code took too long to answer (over ' + Math.round((cfg.timeoutMs || DEFAULT_TIMEOUT) / 60000) + ' minutes).', 'timeout')); }, cfg.timeoutMs || DEFAULT_TIMEOUT);
      p.stdout.on('data', d => { so += d; });
      p.stderr.on('data', d => { se += d; });
      p.on('error', e => { clearTimeout(timer); reject(new AIError('Could not start Claude Code: ' + e.message, 'not_installed')); });
      p.on('close', code => { clearTimeout(timer); resolve({ code, so, se }); });
      p.stdin.on('error', () => {});
      p.stdin.end(prompt);
    });
    let res = null;
    const lastLine = out.so.trim().split('\n').filter(Boolean).pop() || '';
    try { res = JSON.parse(out.so.trim()); } catch (e) { try { res = JSON.parse(lastLine); } catch (e2) { res = null; } }
    if (!res) throw friendlyClaudeError(out.se || out.so || ('exit code ' + out.code));
    if (res.is_error || (res.subtype && res.subtype !== 'success')) throw friendlyClaudeError(res.result || res.error || res.subtype);
    const text = String(res.result || '');
    if (!text) throw new AIError('Claude Code returned an empty answer.', 'empty');
    return { text, cost: res.total_cost_usd };
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) {}
  }
}

/* ---------- Router ---------- */
async function run(providerId, settingsAi, secrets, input) {
  const ai = settingsAi || {};
  const cfg = (ai.providers && ai.providers[providerId]) || {};
  if (!PROVIDERS[providerId]) throw new AIError('Unknown provider: ' + providerId, 'config');
  if (ai.privateMode && !isLocalProvider(providerId, cfg)) throw new AIError('Private mode is on, so letters are only sent to local models. Choose Ollama or LM Studio for this step, or turn private mode off in Settings.', 'private');
  if (providerId === 'claudecode') return runClaudeCode(cfg, input);
  if (providerId === 'anthropic') return runAnthropic(cfg, secrets.anthropic, input);
  if (providerId === 'openai') return runOpenAI(cfg, secrets.openai, input);
  if (providerId === 'lmstudio') return runOpenAI(cfg, secrets.lmstudio, input, 'http://localhost:1234/v1');
  if (providerId === 'ollama') return runOllama(cfg, input);
  throw new AIError('Unknown provider', 'config');
}

module.exports = { PROVIDERS, AIError, run, detectClaude, findClaude, listOllamaModels, listOpenAIModels, isLocalProvider, childEnv, _internal: { runClaudeCode, runOllama, runOpenAI, runAnthropic } };
