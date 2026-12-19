'use strict';
/* Works out which deadline reminders are due. Pure functions, so they can be tested without Electron. */
const pad = n => String(n).padStart(2, '0');
const dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const a = String(s).split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
const validD = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);

function openItems(state) {
  const out = [];
  Object.values((state && state.letters) || {}).forEach(l => {
    if (!l || l.deleted || !l.an || l.status === 'done') return;
    const sender = (l.an.sender && l.an.sender.name) || l.an.title || 'Letter';
    (l.an.deadlines || []).forEach((d, i) => {
      if (!d || !validD(d.date) || (l.doneDl || []).indexOf(i) >= 0) return;
      out.push({ key: l.id + ':d' + i + ':' + d.date, id: l.id, date: d.date, label: d.label || 'Deadline', sender });
    });
    (l.an.amounts || []).forEach((m, i) => {
      if (!m || !validD(m.due) || (l.doneAm || []).indexOf(i) >= 0) return;
      if ((l.an.deadlines || []).some(d => d && d.date === m.due)) return;
      out.push({ key: l.id + ':a' + i + ':' + m.due, id: l.id, date: m.due, label: 'Pay ' + (m.amount || '') + (m.purpose ? ' (' + m.purpose + ')' : ''), sender });
    });
  });
  return out;
}

/* Returns reminders to show now. Stages: 7 days, 1 day, today, overdue. Each stage fires once. */
function dueReminders(state, sent, now, settings) {
  const today = dstr(now || new Date());
  const s = settings || {};
  if (s.notifications === false) return [];
  const res = [];
  openItems(state).forEach(it => {
    const n = dayDiff(today, it.date);
    let stage = null;
    if (n < 0) stage = 'overdue';
    else if (n === 0) stage = 'today';
    else if (n === 1) stage = '1d';
    else if (n <= 7) stage = '7d';
    if (!stage) return;
    const k = it.key + ':' + stage;
    if (sent && sent[k]) return;
    const when = stage === 'overdue' ? Math.abs(n) + ' day' + (n === -1 ? '' : 's') + ' overdue' : stage === 'today' ? 'due today' : stage === '1d' ? 'due tomorrow' : 'due in ' + n + ' days';
    res.push({ sentKey: k, id: it.id, title: (stage === 'overdue' ? 'Overdue: ' : 'Deadline ') + when, body: it.label + ' · ' + it.sender });
  });
  return res;
}

module.exports = { dueReminders, openItems };
