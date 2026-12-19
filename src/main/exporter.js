'use strict';
/* Turns a reply letter (plain text) into a Word file or HTML for PDF printing. */
const { Document, Packer, Paragraph, TextRun } = require('docx');

const CM = 567; // twips per cm

async function letterToDocx(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const doc = new Document({
    creator: 'Behoerdenpost',
    styles: { default: { document: { run: { font: 'Arial', size: 22 } } } }, // 11 pt
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: Math.round(2 * CM), bottom: Math.round(2 * CM), left: Math.round(2.5 * CM), right: Math.round(2 * CM) } } },
      children: lines.map(l => new Paragraph({ spacing: { after: 0, line: 276 }, children: [new TextRun(l)] }))
    }]
  });
  return Packer.toBuffer(doc);
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function letterToHtml(text) {
  return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>@page{size:A4;margin:20mm 20mm 20mm 25mm}body{font:11pt/1.45 Arial,Helvetica,sans-serif;color:#000;margin:0}pre{white-space:pre-wrap;font:inherit;margin:0}</style></head><body><pre>' + esc(text) + '</pre></body></html>';
}

module.exports = { letterToDocx, letterToHtml };
