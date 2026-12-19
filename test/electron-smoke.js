'use strict';
/* Runs the real Electron app with a mock Ollama server: drops a generated PDF, analyses it, drafts a reply, and takes screenshots. */
const { app, BrowserWindow } = require('electron');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const OUT = process.env.SMOKE_OUT || path.join(os.tmpdir(), 'bp-smoke');
fs.mkdirSync(OUT, { recursive: true });
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'bp-ud-'));
app.setPath('userData', ud);

const log = [];
const srv = http.createServer((req, res) => {
  let b = ''; req.on('data', d => { b += d; });
  req.on('end', () => {
    const body = JSON.parse(b || '{}');
    const prompt = body.messages ? body.messages[0].content : '';
    log.push({ url: req.url, model: body.model, hasSteuer: /Steuernummer/.test(prompt), isReply: /REPLY TYPE/.test(prompt) });
    let content;
    if (/REPLY TYPE/.test(prompt)) content = JSON.stringify({ letter_de: 'Max Mustermann\nMusterstr. 1, 10115 Berlin\n\nFinanzamt Berlin\n\nBerlin, 19.12.2026\n\nEinspruch gegen den Einkommensteuerbescheid 2025, Steuernummer 12/345/67890\n\nSehr geehrte Damen und Herren,\n\nhiermit lege ich Einspruch ein. Die Begründung folgt.\n\nMit freundlichen Grüßen\nMax Mustermann', translation: 'I hereby object.', checklist: ['Sign the letter'], send_via: 'ELSTER' });
    else content = JSON.stringify({ title: /Steuernummer/.test(prompt) ? 'PDF text read OK' : 'PDF MISSING', sender: { name: 'Finanzamt Berlin', category: 'Tax office (Finanzamt)' }, letter_date: '2026-12-10', letter_type: 'Bescheid', references: [{ label: 'Steuernummer', value: '12/345/67890' }], summary: 'Income tax assessment for 2025 with an additional payment.', what_they_want: 'Pay 1,234 EUR or object within one month.', urgency: 'high', urgency_reason: 'Deadline in under a month', deadlines: [{ date: '2026-12-24', label: 'Lodge an objection (Einspruch)', is_estimate: true, assumption: 'Letter counts as delivered 4 days after posting.', source_quote: 'innerhalb eines Monats nach Bekanntgabe', consequence: 'The assessment becomes final.' }], amounts: [{ amount: '1.234,00 €', purpose: 'Einkommensteuer 2025', due: '2027-01-15', payment_details: 'IBAN DE00 1000 0000 0000 0000 00', source_quote: 'bis zum 15.01.2027' }], actions: [{ step: 'Check the figures', detail: 'Compare with your tax return.' }], documents_needed: ['Tax return 2025'], key_terms: [{ de: 'Bescheid', explanation: 'An official decision.' }], legal_remedy: { available: true, type: 'Einspruch', deadline_text: 'one month', how: 'In writing or via ELSTER' }, high_stakes: true, high_stakes_reason: 'A tax assessment with a large amount.', suggested_replies: ['objection', 'payment_plan'] });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: { role: 'assistant', content } }));
  });
});

const wait = ms => new Promise(r => setTimeout(r, ms));

srv.listen(0, '127.0.0.1', () => {
  const port = srv.address().port;
  fs.mkdirSync(path.join(ud, 'data'), { recursive: true });
  fs.writeFileSync(path.join(ud, 'data', 'data.json'), JSON.stringify({ v: 1, letters: {}, settings: { name: 'Max Mustermann', address: 'Musterstr. 1, 10115 Berlin', ai: { route: { main: 'ollama' }, providers: { ollama: { baseUrl: 'http://127.0.0.1:' + port, model: 'qwen2.5vl:7b' } } } } }));
  require('../src/main/main.js');
  app.whenReady().then(run).catch(e => { console.error(e); app.exit(1); });
});

async function shot(win, name) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG()); }

async function run() {
  await wait(2500);
  const win = BrowserWindow.getAllWindows()[0];
  win.setSize(1280, 900);
  const js = s => win.webContents.executeJavaScript(s);
  const errors = [];
  win.webContents.on('console-message', (e) => { const m = e.message || ''; if (e.level === 'error' || /Error/.test(m)) errors.push(m); });
  // make a German letter PDF with a hidden window
  const pw = new BrowserWindow({ show: false });
  await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<h3>Finanzamt Berlin</h3><p>Steuernummer 12/345/67890</p><p>Bescheid für 2025 über Einkommensteuer vom 10.12.2026. Sie haben 1.234,00 € nachzuzahlen bis zum 15.01.2027.</p><p>Rechtsbehelfsbelehrung: Gegen diesen Bescheid ist der Einspruch zulässig. Er ist innerhalb eines Monats nach Bekanntgabe dieses Bescheids beim Finanzamt Berlin einzulegen.</p>'.repeat(2)));
  const pdf = await pw.webContents.printToPDF({});
  pw.destroy();
  const checks = {};
  checks.api = await js('typeof window.api==="object"&&typeof window.pdfjsLib==="object"&&typeof require==="undefined"');
  await shot(win, '1-home');
  await js(`(async()=>{const b=atob(${JSON.stringify(pdf.toString('base64'))});const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const f=new File([u],'bescheid.pdf',{type:'application/pdf'});const dt=new DataTransfer();dt.items.add(f);window.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}));})()`);
  await wait(800);
  checks.thumb = await js('!!document.querySelector(".thumbs .pdf")');
  await shot(win, '2-add');
  await js('document.querySelector("[data-act=analyse]").click()');
  await wait(4000);
  checks.analysed = await js('document.querySelector("#view").textContent.includes("PDF text read OK")');
  await shot(win, '3-letter');
  await js('document.querySelector("[data-act=rtype][data-t=objection]").click()');
  await wait(200);
  await js('document.querySelector("[data-act=genreply]").click()');
  await wait(2500);
  checks.reply = await js('!!document.querySelector("textarea[data-rid]")&&document.querySelector("textarea[data-rid]").value.includes("Einspruch")');
  await js('document.querySelector("textarea[data-rid]").scrollIntoView()');
  await wait(300);
  await shot(win, '4-reply');
  await js('document.querySelector("[data-tab=set]").click()');
  await wait(1500);
  await js('document.querySelector("[data-act=testprov][data-p=claudecode]").click()');
  await wait(4000);
  checks.ccMsg = await js('(document.querySelector("#view").textContent.match(/(✓ Works[^\\n]{0,40}|✗ [^\\n]{0,160})/)||[""])[0]');
  await shot(win, '5-settings');
  await wait(1500);
  checks.savedFile = (() => { try { const d = JSON.parse(fs.readFileSync(path.join(ud, 'data', 'data.json'), 'utf8')); return Object.keys(d.letters).length; } catch (e) { return 'err ' + e.message; } })();
  checks.backups = fs.readdirSync(path.join(ud, 'data', 'backups'));
  checks.serverCalls = log;
  checks.consoleErrors = errors.slice(0, 5);
  console.log('SMOKE ' + JSON.stringify(checks, null, 1));
  const ok = checks.api && checks.thumb && checks.analysed && checks.reply && checks.savedFile === 1;
  console.log(ok ? 'SMOKE PASSED' : 'SMOKE FAILED');
  app.exit(ok ? 0 : 1);
}
