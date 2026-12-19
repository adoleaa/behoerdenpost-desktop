(function(){
'use strict';
const KEY='behoerdenpost-v1';
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl=s=>esc(s).replace(/\n/g,'<br>');
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dstr(new Date());
const pd=s=>{const a=String(s).split('-').map(Number);return new Date(a[0],a[1]-1,a[2]);};
const validD=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const dayDiff=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const fmtD=s=>validD(s)?pd(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const fmtDE=d=>d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('timeout')),ms))]);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

const ICON={
 home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
 box:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/></svg>',
 add:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
 set:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
 file:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15l3-3 3 3"/></svg>',
 text:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>'
};
const TABS=[['home','Home',ICON.home],['box','Mailbox',ICON.box],['add','Add',ICON.add],['set','Settings',ICON.set]];
const LANGS=['English','Deutsch (einfache Sprache)','Türkçe','العربية','Українська','Русский','Polski','Français','Español','Italiano','Português','فارسی'];
const CATS=['Tax office (Finanzamt)','Health insurance (Krankenkasse)','Citizens\' office / Immigration','Job centre / Employment agency','Pension insurance','Family benefits (Familienkasse)','Court / Bailiff','Landlord / Property management','Bank / Insurance','Employer','School / Childcare','Broadcasting fee (Rundfunkbeitrag)','Utilities / Telecom','Other'];
const CAT_AB={0:'FA',1:'KK',2:'BA',3:'JC',4:'RV',5:'FK',6:'§',7:'VM',8:'BK',9:'AG',10:'KI',11:'RB',12:'VS',13:'?'};
const REPLY_TYPES=[
 ['answer','Answer / clarify','Answer the letter, give the requested information or ask a clarifying question.'],
 ['extension','Ask for more time','Ask for an extension of the deadline (Fristverlängerung) with a short, plausible reason.'],
 ['payment_plan','Payment plan','Ask for payment in instalments (Ratenzahlung) or a deferral (Stundung), proposing a concrete monthly amount if the user gives one.'],
 ['objection','Objection','Formal objection (Einspruch or Widerspruch, whichever the letter\'s Rechtsbehelfsbelehrung names) against the decision, within the deadline. If grounds are missing, state that the reasoning will follow (Begründung folgt).'],
 ['documents','Send documents','Cover letter for submitting requested documents, listing them as Anlagen.'],
 ['custom','Own instruction','Follow the user\'s own instruction exactly.']
];
const RT=Object.fromEntries(REPLY_TYPES.map(r=>[r[0],r]));
/* ---------- State (saved to a local file by the app) ---------- */
const PROV_IDS=['claudecode','anthropic','openai','ollama','lmstudio'];
const PROV_NAME={claudecode:'Claude Code (your subscription)',anthropic:'Anthropic API key',openai:'OpenAI-compatible API',ollama:'Ollama (local, free)',lmstudio:'LM Studio (local, free)'};
const PROV_SHORT={claudecode:'Claude Code',anthropic:'Anthropic API',openai:'OpenAI-compatible',ollama:'Ollama',lmstudio:'LM Studio'};
const LOCAL_PROV={ollama:1,lmstudio:1};
const OAI_PRESETS=[['openai','OpenAI','https://api.openai.com/v1'],['openrouter','OpenRouter','https://openrouter.ai/api/v1'],['mistral','Mistral','https://api.mistral.ai/v1'],['gemini','Google Gemini','https://generativelanguage.googleapis.com/v1beta/openai'],['groq','Groq','https://api.groq.com/openai/v1'],['custom','Custom','']];
const TASKS=[['read','Reading photos and scanned pages'],['analyse','Explaining letters and finding deadlines'],['reply','Writing German replies'],['ask','Answering your questions']];
function defAI(){return{route:{main:'claudecode',read:'',analyse:'',reply:'',ask:''},privateMode:false,providers:{claudecode:{path:'',model:''},anthropic:{model:'claude-sonnet-5-5'},openai:{preset:'openai',baseUrl:'https://api.openai.com/v1',model:''},ollama:{baseUrl:'http://localhost:11434',model:'qwen2.5vl:7b',visionModel:''},lmstudio:{baseUrl:'http://localhost:1234/v1',model:''}}};}
function defState(){return{v:1,letters:{},settings:{lang:'English',name:'',address:'',email:'',phone:'',city:'Berlin',notifications:true,ai:defAI()},settingsAt:0};}
function mergeAI(a){const d=defAI();a=a||{};const out={route:Object.assign(d.route,a.route||{}),privateMode:!!a.privateMode,providers:{}};PROV_IDS.forEach(k=>{out.providers[k]=Object.assign(d.providers[k],(a.providers||{})[k]||{});});return out;}
let S=defState();
function adopt(r){if(!r||typeof r!=='object')return;S=Object.assign(defState(),r,{settings:Object.assign(defState().settings,r.settings||{})});S.settings.ai=mergeAI(S.settings.ai);S.letters=S.letters||{};}
const live=()=>Object.values(S.letters).filter(l=>l&&!l.deleted);
let SAVE_T=null,LOADED=false;
function saveLocal(){if(!LOADED)return;clearTimeout(SAVE_T);SAVE_T=setTimeout(()=>{window.api.saveState(S).catch(()=>toast('Could not save to disk.'));},300);}
function touch(l){l.u=Date.now();S.letters[l.id]=l;saveLocal();}
function saveSettings(){S.settingsAt=Date.now();saveLocal();renderHeader();}
function routeOf(task){const r=S.settings.ai.route;return r[task]||r.main;}

/* ---------- AI (through the desktop app) ---------- */
const B64={};
function blobToB64(b){return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]||'');fr.onerror=rej;fr.readAsDataURL(b);});}
async function callAI(task,prompt,o){
 o=o||{};
 const images=[];for(const b of (o.images||[]))images.push(typeof b==='string'?b:await blobToB64(b));
 const r=await window.api.ai({task,prompt,images,json:!!o.json,ai:S.settings.ai});
 if(!r||!r.ok)throw{message:(r&&r.message)||'Something went wrong. Please try again.',code:r&&r.code};
 return r.text;
}
async function askJSON(prompt,o){o=o||{};const t=await callAI(o.task||'analyse',prompt,Object.assign({},o,{json:true}));return parseJSON(t);}
async function askText(prompt,o){o=o||{};return callAI(o.task||'ask',prompt,o);}
function parseJSON(t){let s=String(t||'').replace(/```(?:json)?/gi,'');const a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<a)throw{message:'The answer could not be read as JSON. Try again, or use a stronger model for this step.'};try{return JSON.parse(s.slice(a,b+1));}catch(e){throw{message:'The answer could not be read as JSON. Try again, or use a stronger model for this step.'};}}

/* ---------- Import, export and backups ---------- */
const BK={list:null};
function exportObj(){const s=S.settings;return{v:1,letters:S.letters,settings:{lang:s.lang,name:s.name,address:s.address,email:s.email,phone:s.phone,city:s.city},settingsAt:S.settingsAt||0};}
function restoreFrom(json){
 let r;try{r=typeof json==='string'?JSON.parse(json.trim()):json;}catch(e){toast('That file could not be read.');return;}
 if(!r||typeof r!=='object'||!r.letters){toast('That is not a Behördenpost backup or export.');return;}
 let n=0;Object.values(r.letters).forEach(l=>{if(!l||!l.id)return;const c=S.letters[l.id];if(!c||(c.deleted&&!l.deleted)||(l.u||0)>(c.u||0)){if(c&&c.deleted&&!l.deleted)l.u=Date.now();S.letters[l.id]=l;n++;}});
 if(r.settings&&!S.settings.name&&!S.settings.address){['name','address','email','phone','city','lang'].forEach(k=>{if(r.settings[k])S.settings[k]=r.settings[k];});}
 saveLocal();toast(n+' letter(s) added or updated.');render();
}
async function loadBackups(){try{BK.list=await window.api.listBackups();}catch(e){BK.list=[];}if(ROUTE==='set')render();}

/* ---------- Files: images and PDFs ---------- */
const ADD={files:[],text:'',lang:null,mode:null,status:null,err:null};
function loadPdfjs(){
 if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
 return Promise.reject(new Error('The PDF reader is missing from this installation.'));
}
function canvasBlob(cv){return new Promise(r=>cv.toBlob(b=>r(b),'image/jpeg',0.88));}
async function imgToJpeg(file){
 const url=URL.createObjectURL(file);
 try{
  const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url;});
  const max=2000,sc=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight));
  const cv=document.createElement('canvas');cv.width=Math.round(im.naturalWidth*sc);cv.height=Math.round(im.naturalHeight*sc);
  const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(im,0,0,cv.width,cv.height);
  return await canvasBlob(cv);
 }catch(e){return file;}finally{URL.revokeObjectURL(url);}
}
async function readPdf(file){
 const lib=await loadPdfjs();
 const doc=await lib.getDocument({data:await file.arrayBuffer()}).promise;
 const pages=Math.min(doc.numPages,10);let text='';const imgs=[];
 for(let i=1;i<=pages;i++){const p=await doc.getPage(i);const tc=await p.getTextContent();let line='',lastY=null,out='';tc.items.forEach(it=>{const y=it.transform?it.transform[5]:null;if(lastY!==null&&y!==null&&Math.abs(y-lastY)>4){out+=line.trim()+'\n';line='';}line+=it.str+(it.hasEOL?'\n':' ');lastY=y;});out+=line;text+=(pages>1?'\n--- Seite '+i+' ---\n':'')+out.trim()+'\n';}
 if(text.replace(/\s/g,'').length>150)return{text:text.trim(),pages:doc.numPages};
 for(let i=1;i<=pages;i++){const p=await doc.getPage(i);const vp=p.getViewport({scale:1.6});const cv=document.createElement('canvas');cv.width=vp.width;cv.height=vp.height;const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);await p.render({canvasContext:ctx,viewport:vp}).promise;imgs.push(await canvasBlob(cv));}
 return{images:imgs,pages:doc.numPages};
}
async function addFiles(files){
 for(const f of files){
  if(f.type==='application/pdf'||/\.pdf$/i.test(f.name||''))ADD.files.push({pdf:true,file:f,name:f.name||'document.pdf'});
  else if(/^image\//.test(f.type)){const blob=await imgToJpeg(f);ADD.files.push({blob,url:URL.createObjectURL(blob),name:f.name||'image'});}
  else if(/^text\//.test(f.type)||/\.txt$/i.test(f.name||'')){const t=await f.text();ADD.text=(ADD.text?ADD.text+'\n\n':'')+t;ADD.mode='paste';}
 }
 ADD.err=null;
}

/* ---------- AI steps ---------- */
async function transcribe(blobs,progress){
 const pr=routeOf('read');const max=LOCAL_PROV[pr]?1:4;let out='';
 for(let i=0;i<blobs.length;i+=max){
  const chunk=blobs.slice(i,i+max);progress('Reading page'+(chunk.length>1?'s '+(i+1)+' to '+(i+chunk.length):' '+(i+1))+' of '+blobs.length+' with '+PROV_SHORT[pr]+' ...');
  const t=await askText('These '+chunk.length+' image(s) are consecutive pages of one official German letter (pages '+(i+1)+' to '+(i+chunk.length)+'). Transcribe the complete text exactly as written, in German, page by page. Keep line breaks for addresses, tables and lists. Mark unreadable parts as [unleserlich]. Output only the transcribed text, nothing else.',{images:chunk,task:'read'});
  out+=(out?'\n\n':'')+String(t).trim();
 }
 return out;
}

function analysisPrompt(text,lang){
 return 'You are an expert on German administrative and official letters (Behördenpost, Bescheide, Mahnungen, letters from authorities, insurers, landlords and courts). You help a resident in Germany understand a letter and act on it in time.\n\n'+
 'Write every explanation in '+lang+', in plain, friendly words. Keep important German official terms in German (in quotes) and explain them.\n'+
 'Today is '+today()+'. Use it to judge urgency.\n\n'+
 'Deadlines: list every deadline. If the letter gives a relative deadline (for example "innerhalb eines Monats nach Bekanntgabe"), calculate the likely date from the letter date, set "is_estimate": true and explain the assumption (for example the legal rule on when a letter counts as delivered) in "assumption". Never invent deadlines, amounts or reference numbers. "source_quote" must be copied word for word from the letter.\n\n'+
 'Set "high_stakes": true for tax assessments with significant amounts, enforcement or bailiff (Vollstreckung, Pfändung), court matters, residence or immigration matters, benefit cuts or repayment demands, terminations, and anything with a legal remedy deadline. Then say why.\n\n'+
 'Reply ONLY with JSON in exactly this shape:\n'+
 '{"title":"short title, max 8 words","sender":{"name":"","category":"exactly one of: '+CATS.join(' | ')+'","department":"","contact":"phone, email or address if given"},"letter_date":"YYYY-MM-DD or null","letter_type":"German type, e.g. Bescheid, Mahnung, Anhörung, Aufforderung zur Mitwirkung, Rechnung, Terminmitteilung, Information","references":[{"label":"e.g. Aktenzeichen, Steuernummer, Kundennummer, Vertragsnummer","value":""}],"summary":"3 to 5 sentences","what_they_want":"1 to 2 sentences: what exactly the reader must do or decide","urgency":"high|medium|low","urgency_reason":"","deadlines":[{"date":"YYYY-MM-DD or null","label":"what must happen by then","is_estimate":false,"assumption":"","source_quote":"","consequence":"what happens if missed"}],"amounts":[{"amount":"e.g. 123,45 €","purpose":"","due":"YYYY-MM-DD or null","payment_details":"IBAN, recipient, Verwendungszweck if given","source_quote":""}],"actions":[{"step":"short action","detail":"how"}],"documents_needed":[""],"key_terms":[{"de":"","explanation":""}],"legal_remedy":{"available":false,"type":"Einspruch | Widerspruch | Klage | none","deadline_text":"","how":""},"high_stakes":false,"high_stakes_reason":"","suggested_replies":["one or more of: answer, extension, payment_plan, objection, documents, none"]}\n\n'+
 'LETTER:\n"""\n'+text.slice(0,60000)+'\n"""';
}
async function analyse(text,lang){
 const a=await askJSON(analysisPrompt(text,lang),{task:'analyse'});
 if(!a||typeof a!=='object'||!a.summary)throw{message:'The analysis came back incomplete. Please try again.'};
 ['deadlines','amounts','actions','documents_needed','key_terms','references','suggested_replies'].forEach(k=>{if(!Array.isArray(a[k]))a[k]=[];});
 a.sender=a.sender||{};a.legal_remedy=a.legal_remedy||{};
 a.deadlines=a.deadlines.filter(x=>x&&(x.label||x.date));a.deadlines.forEach(x=>{if(!validD(x.date))x.date=null;});
 return a;
}
async function makeReply(l,type,notes){
 const s=S.settings,a=l.an,lang=l.lang||s.lang;
 const prompt='You write formal letters in German to German authorities and companies on behalf of a resident. Write a reply to the letter below.\n\n'+
 'REPLY TYPE: '+RT[type][1]+'. '+RT[type][2]+'\n'+
 'USER NOTES AND FACTS (use them, do not invent other facts): '+(notes||'(none)')+'\n'+
 'SENDER (the user): Name: '+(s.name||'[Name]')+'; Address: '+(s.address||'[Straße Hausnummer, PLZ Ort]')+'; Email: '+(s.email||'')+'; Phone: '+(s.phone||'')+'\n'+
 'PLACE AND DATE LINE: '+(s.city||'Berlin')+', '+fmtDE(new Date())+'\n\n'+
 'RULES:\n- Correct, polite, formal German (Sie-Form), layout in the style of DIN 5008: sender block, recipient block (from the letter), place and date, Betreff in bold-free plain text with every reference number from the letter (Aktenzeichen, Steuernummer, Kundennummer and so on) and the letter date, salutation (a named contact person if the letter names one, otherwise "Sehr geehrte Damen und Herren,"), body, "Mit freundlichen Grüßen", name, and "Anlagen:" if documents are sent.\n- Do not invent facts, amounts, dates or reasons. Put clear placeholders in square brackets, e.g. [Begründung ergänzen], where information is missing.\n- Keep it concise and clear.\n- For an objection: one clear sentence that formally lodges the objection against the named decision and its date, request a confirmation of receipt, and if no grounds are given write that the reasoning will follow (Begründung folgt).\n\n'+
 'Reply ONLY with JSON: {"letter_de":"the complete letter","translation":"faithful translation of the letter into '+lang+'","checklist":["what to check or fill in before sending, in '+lang+'"],"send_via":"how and where to send it, based on the letter (for example ELSTER for the Finanzamt, post, fax, email or online portal), in '+lang+'"}\n\n'+
 'ORIGINAL LETTER:\n"""\n'+String(l.text||'').slice(0,40000)+'\n"""\n\nKEY FACTS FROM THE ANALYSIS: '+JSON.stringify({sender:a.sender,letter_date:a.letter_date,references:a.references,what_they_want:a.what_they_want,deadlines:a.deadlines,amounts:a.amounts,legal_remedy:a.legal_remedy});
 const r=await askJSON(prompt,{task:'reply'});
 if(!r||!r.letter_de)throw{message:'The reply came back incomplete. Please try again.'};
 return r;
}
async function askQuestion(l,q){
 const lang=l.lang||S.settings.lang;
 const prev=(l.qa||[]).slice(-4).map(x=>'Q: '+x.q+'\nA: '+x.a).join('\n\n');
 return askText('You help a resident in Germany understand an official letter. Answer the question in '+lang+', in plain words, briefly (max about 150 words). Base the answer on the letter. If the letter does not say, say so and suggest who to ask. Note when something depends on the person\'s situation. This is general information, not legal or tax advice.\n\nLETTER:\n"""\n'+String(l.text||'').slice(0,40000)+'\n"""\n\nSUMMARY: '+(l.an&&l.an.summary||'')+(prev?'\n\nEARLIER QUESTIONS:\n'+prev:'')+'\n\nQUESTION: '+q,{task:'ask'});
}
/* ---------- Deadlines ---------- */
function allDeadlines(){
 const out=[];
 live().forEach(l=>{if(!l.an||l.status==='done')return;(l.an.deadlines||[]).forEach((d,i)=>{if((l.doneDl||[]).indexOf(i)>=0)return;out.push({l,d,i,date:d.date});});(l.an.amounts||[]).forEach((m,i)=>{if(!validD(m.due)||(l.doneAm||[]).indexOf(i)>=0)return;if((l.an.deadlines||[]).some(d=>d.date===m.due))return;out.push({l,d:{label:'Pay '+m.amount+(m.purpose?' ('+m.purpose+')':''),date:m.due,source_quote:m.source_quote},i:'a'+i,date:m.due,pay:true});});});
 return out.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
}
function nextDeadline(l){if(!l.an||l.status==='done')return null;const ds=(l.an.deadlines||[]).map((d,i)=>({d,i})).filter(x=>x.d.date&&(l.doneDl||[]).indexOf(x.i)<0).sort((a,b)=>a.d.date.localeCompare(b.d.date));return ds[0]?ds[0].d:null;}
function dueCls(date){if(!date)return'';const n=dayDiff(today(),date);return n<0?'bad':n<=7?'mid':'';}
function dueText(date){if(!date)return'no date';const n=dayDiff(today(),date);if(n<0)return Math.abs(n)+' day'+(n===-1?'':'s')+' overdue';if(n===0)return'today';if(n===1)return'tomorrow';return'in '+n+' days';}

/* ---------- UI ---------- */
let ROUTE='home',CUR=null,FILTER={q:'',st:'open'};
const BUSY={on:false};
const REPLY={type:null,notes:'',busy:false,err:null};
const QA={text:'',busy:false};
let REANALYSE=false;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),3200);}
function renderHeader(){const ds=allDeadlines();const od=ds.filter(x=>x.date&&dayDiff(today(),x.date)<0).length,wk=ds.filter(x=>x.date&&dayDiff(today(),x.date)>=0&&dayDiff(today(),x.date)<=7).length;const h=$('#hdr');if(od){h.className='chip bad';h.textContent=od+' overdue';}else if(wk){h.className='chip mid';h.textContent=wk+' due this week';}else{h.className='chip ok';h.textContent='All on track';}const p=$('#prov');if(p){p.className='chip pri';p.textContent=PROV_SHORT[routeOf('analyse')]+(S.settings.ai.privateMode?' · private':'');}}
function render(){
 renderHeader();
 $('#tabs').innerHTML=TABS.map(t=>'<button data-act="tab" data-tab="'+t[0]+'" class="'+(ROUTE===t[0]||(ROUTE==='letter'&&t[0]==='box')?'on':'')+(t[0]==='add'?' add':'')+'">'+t[2]+t[1]+'</button>').join('');
 const v=$('#view');
 v.innerHTML=ROUTE==='home'?vHome():ROUTE==='box'?vBox():ROUTE==='add'?vAdd():ROUTE==='letter'?vLetter():vSet();
}
function banner(){
 const ai=S.settings.ai;
 if(ai.privateMode)return'<div class="banner pri">Private mode: letters are only sent to local models on this computer.</div>';
 return'';
}
function vAdd(){
 if(BUSY.on)return'<h1>Analysing</h1><div class="card center"><div class="spin"></div><p id="busymsg">'+esc(BUSY.msg||'Working ...')+'</p><p class="muted small">This usually takes 20 to 90 seconds. Local models can take a few minutes.</p></div>';
 if(!ADD.lang)ADD.lang=S.settings.lang;
 let h=banner()+'<h1>Add a letter</h1><p class="muted">Upload photos, scans or a PDF, drop files anywhere in the window, paste a screenshot with '+(window.api.platform==='darwin'?'⌘':'Ctrl')+'+V, or paste the text.</p>';
 if(ADD.err)h+='<div class="banner bad">'+esc(ADD.err)+'</div>';
 h+='<div class="pick"><label>'+ICON.file+'Choose images or PDF<input type="file" accept="image/*,application/pdf,.txt" multiple data-file="up"></label><button data-act="pastemode">'+ICON.text+'Paste text</button><button data-act="tab" data-tab="set">'+ICON.set+'Models: '+esc(PROV_SHORT[routeOf('analyse')])+'</button></div>';
 if(ADD.files.length)h+='<div class="thumbs">'+ADD.files.map((f,i)=>'<div class="th">'+(f.url?'<img src="'+f.url+'" alt="">':'<div class="pdf">PDF<br>'+esc(f.name.slice(0,18))+'</div>')+'<button data-act="rmfile" data-i="'+i+'">✕</button></div>').join('')+'</div><p class="small muted">'+ADD.files.length+' file(s). Add more pages the same way.</p>';
 if(ADD.mode==='paste'||ADD.text)h+='<label class="fld">Letter text</label><textarea class="ta" data-addtext="1" placeholder="Paste the full text of the letter here ...">'+esc(ADD.text)+'</textarea>';
 h+='<label class="fld">Explain in</label><select class="sel" data-addlang="1">'+LANGS.map(l=>'<option '+(l===ADD.lang?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
 const can=ADD.files.length||ADD.text.trim().length>40;
 h+='<button class="btn pri full" style="margin-top:14px" data-act="analyse" '+(can?'':'disabled')+'>Analyse letter</button>';
 h+='<p class="small muted" style="margin-top:10px">Tip: include every page, especially the last one, where the legal remedy information (Rechtsbehelfsbelehrung) usually is. Photos are read by <b>'+esc(PROV_SHORT[routeOf('read')])+'</b>, the letter is explained by <b>'+esc(PROV_SHORT[routeOf('analyse')])+'</b>.</p>';
 return h;
}

function dlRow(x,showLetter){
 const n=x.date?dayDiff(today(),x.date):null;const c=dueCls(x.date);const d=x.date?pd(x.date):null;
 return'<div class="dl" data-act="open" data-id="'+x.l.id+'" style="cursor:pointer"><div class="date '+c+'">'+(d?'<b>'+d.getDate()+'</b><span>'+d.toLocaleDateString('en-GB',{month:'short'})+'</span>':'<b>?</b><span>date</span>')+'</div><div style="flex:1;min-width:0"><b>'+esc(x.d.label)+'</b>'+(x.d.is_estimate?' <span class="chip">estimate</span>':'')+'<div class="small muted">'+(showLetter?esc(x.l.an.sender.name||x.l.an.title)+' · ':'')+'<span class="'+(c==='bad'?'':'')+'">'+dueText(x.date)+'</span></div></div></div>';
}
function vHome(){
 const ls=live(),ds=allDeadlines(),open=ls.filter(l=>l.status!=='done').length;
 const od=ds.filter(x=>x.date&&dayDiff(today(),x.date)<0),wk=ds.filter(x=>x.date&&dayDiff(today(),x.date)>=0&&dayDiff(today(),x.date)<=7),later=ds.filter(x=>!x.date||dayDiff(today(),x.date)>7);
 let h=banner()+'<h1>Your official mail</h1><p class="muted">Understand letters, never miss a deadline, reply in proper German.</p>';
 h+='<div class="card"><div class="kpi"><div class="'+(od.length?'bad':'')+'"><b>'+od.length+'</b><span>Overdue</span></div><div class="'+(wk.length?'mid':'')+'"><b>'+wk.length+'</b><span>Due in 7 days</span></div><div><b>'+open+'</b><span>Open letters</span></div></div></div>';
 h+='<button class="btn pri full" data-act="tab" data-tab="add">'+ICON.cam+' Add a letter</button>';
 if(!ls.length){h+='<div class="card" style="margin-top:12px"><h3>How it works</h3><ol style="margin:6px 0;padding-left:20px"><li>Drop in a scan, photo or PDF of a letter (or paste its text).</li><li>Get a plain-English explanation, every deadline and amount, and a to-do list.</li><li>Draft a reply in correct formal German, ready to copy and send.</li></ol><p class="small muted">General information, not legal or tax advice. Always check deadlines against the original letter.</p></div>';return h;}
 const sec=(t,arr,cls)=>arr.length?'<h2>'+t+'</h2><div class="card">'+arr.map(x=>dlRow(x,true)).join('')+'</div>':'';
 h+=sec('Overdue',od)+sec('Due in the next 7 days',wk)+sec('Later',later.slice(0,8));
 if(!ds.length)h+='<div class="card" style="margin-top:12px"><p>No open deadlines. Nice.</p></div>';
 const recent=ls.sort((a,b)=>(b.created||0)-(a.created||0)).slice(0,4);
 h+='<h2>Recent letters</h2>'+recent.map(itemHTML).join('');
 return h;
}
function itemHTML(l){
 const a=l.an||{},s=a.sender||{},ci=Math.max(0,CATS.indexOf(s.category));const nd=nextDeadline(l);
 return'<button class="item" data-act="open" data-id="'+l.id+'"><span class="ic">'+esc(CAT_AB[ci]||'?')+'</span><span class="tx"><b>'+(a.urgency?'<span class="urg '+esc(a.urgency)+'"></span>':'')+esc(a.title||'Letter')+'</b><span>'+esc(s.name||'Unknown sender')+(a.letter_date?' · '+fmtD(a.letter_date):'')+'</span>'+(nd?'<br><span class="'+(dueCls(nd.date)==='bad'?'':'')+'">Next: '+esc(nd.label)+', '+dueText(nd.date)+'</span>':'')+'</span><span class="stat '+(l.status||'open')+'">'+(l.status||'open')+'</span></button>';
}
function vBox(){
 const q=FILTER.q.toLowerCase();
 let ls=live().filter(l=>FILTER.st==='all'||(l.status||'open')===FILTER.st);
 if(q)ls=ls.filter(l=>JSON.stringify([l.an&&l.an.title,l.an&&l.an.sender,l.an&&l.an.references,l.an&&l.an.summary]).toLowerCase().indexOf(q)>=0||String(l.text||'').toLowerCase().indexOf(q)>=0);
 let h='<h1>Mailbox</h1><input class="inp" data-filter="q" placeholder="Search sender, reference number, text ..." value="'+esc(FILTER.q)+'"><div class="seg" style="margin:10px 0 14px">'+[['open','Open'],['replied','Replied'],['done','Done'],['all','All']].map(f=>'<button data-act="st" data-st="'+f[0]+'" class="'+(FILTER.st===f[0]?'on':'')+'">'+f[1]+' ('+(f[0]==='all'?live().length:live().filter(l=>(l.status||'open')===f[0]).length)+')</button>').join('')+'</div>';
 if(!ls.length)return h+'<div class="card"><p class="muted">No letters here.</p></div>';
 const groups={};ls.forEach(l=>{const c=(l.an&&l.an.sender&&l.an.sender.category)||'Other';(groups[c]=groups[c]||[]).push(l);});
 Object.keys(groups).sort().forEach(c=>{h+='<h2>'+esc(c)+'</h2>'+groups[c].sort((a,b)=>(b.created||0)-(a.created||0)).map(itemHTML).join('');});
 return h;
}
async function runAnalyse(){
 if(BUSY.on)return;ADD.err=null;BUSY.on=true;BUSY.msg='Preparing ...';render();
 const prog=m=>{BUSY.msg=m;const el=$('#busymsg');if(el)el.textContent=m;};
 try{
  let text=ADD.text.trim();const imgs=[];
  for(const f of ADD.files){
   if(f.pdf){prog('Reading PDF ...');const r=await readPdf(f.file);if(r.text)text+=(text?'\n\n':'')+r.text;else imgs.push(...r.images);if(r.pages>10)toast('Only the first 10 PDF pages were used.');}
   else imgs.push(f.blob);
  }
  if(imgs.length){const t=await transcribe(imgs,prog);text+=(text?'\n\n':'')+t;}
  if(text.replace(/\s/g,'').length<40)throw{message:'No readable text was found. Try a sharper photo or paste the text.'};
  prog('Explaining the letter and finding deadlines with '+PROV_SHORT[routeOf('analyse')]+' ...');
  const an=await analyse(text,ADD.lang);
  const l={id:uid(),created:Date.now(),u:Date.now(),lang:ADD.lang,text,an,status:'open',doneDl:[],doneAm:[],doneAct:[],replies:[],qa:[]};
  touch(l);
  ADD.files.forEach(f=>f.url&&URL.revokeObjectURL(f.url));ADD.files=[];ADD.text='';ADD.mode=null;ADD.lang=null;
  BUSY.on=false;CUR=l.id;ROUTE='letter';REPLY.type=null;REPLY.notes='';render();window.scrollTo(0,0);
 }catch(e){BUSY.on=false;ADD.err=(e&&e.message)||'Something went wrong.';render();}
}
function list(arr,fn){return arr&&arr.length?arr.map(fn).join(''):'';}
function vLetter(){
 const l=S.letters[CUR];if(!l||l.deleted){ROUTE='box';return vBox();}
 const a=l.an||{},s=a.sender||{};
 let h='<div class="row" style="margin-bottom:8px"><button class="btn sm" data-act="tab" data-tab="box">← Mailbox</button><span class="spacer"></span><select class="sel" style="width:auto;min-height:34px;padding:4px 8px" data-status="1">'+['open','replied','done'].map(x=>'<option value="'+x+'" '+((l.status||'open')===x?'selected':'')+'>'+x[0].toUpperCase()+x.slice(1)+'</option>').join('')+'</select></div>';
 h+='<div class="card"><div class="row"><span class="chip pri">'+esc(s.category||'Other')+'</span>'+(a.letter_type?'<span class="chip">'+esc(a.letter_type)+'</span>':'')+(a.urgency?'<span class="chip '+(a.urgency==='high'?'bad':a.urgency==='medium'?'mid':'ok')+'">'+esc(a.urgency)+' urgency</span>':'')+'</div><h1 style="margin-top:8px" dir="auto">'+esc(a.title||'Letter')+'</h1><p class="muted">'+esc(s.name||'')+(s.department?', '+esc(s.department):'')+(a.letter_date?' · '+fmtD(a.letter_date):'')+'</p>';
 if(a.references.length)h+=list(a.references,r=>'<div class="ref"><span class="muted small" style="min-width:110px">'+esc(r.label)+'</span><code>'+esc(r.value)+'</code><button class="btn sm" data-act="copy" data-copy="'+esc(r.value)+'">Copy</button></div>');
 if(s.contact)h+='<p class="small muted">Contact: '+esc(s.contact)+'</p>';
 h+='</div>';
 if(a.high_stakes)h+='<div class="banner bad"><b>Important letter.</b> '+esc(a.high_stakes_reason||'')+' Consider getting help from a Steuerberater, a lawyer, or a free counselling service (Beratungsstelle) before you reply.</div>';
 h+='<div class="card" dir="auto"><h3>What this letter says</h3><p>'+nl(a.summary)+'</p><h4>What they want from you</h4><p>'+nl(a.what_they_want)+'</p>'+(a.urgency_reason?'<p class="small muted">'+esc(a.urgency_reason)+'</p>':'')+'</div>';
 if(a.deadlines.length||a.amounts.length){
  h+='<div class="card"><h3>Deadlines and payments</h3>';
  a.deadlines.forEach((d,i)=>{const done=(l.doneDl||[]).indexOf(i)>=0;const c=done?'':dueCls(d.date);const dt=d.date?pd(d.date):null;h+='<div class="dl"><div class="date '+c+'">'+(dt?'<b>'+dt.getDate()+'</b><span>'+dt.toLocaleDateString('en-GB',{month:'short'})+'</span>':'<b>?</b><span>date</span>')+'</div><div style="flex:1;min-width:0" dir="auto"><label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" data-dl="'+i+'" '+(done?'checked':'')+'><b style="'+(done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(d.label)+'</b></label><div class="small muted">'+(d.date?fmtD(d.date)+', '+dueText(d.date):'No exact date')+(d.is_estimate?' · <b>estimate</b>':'')+'</div>'+(d.assumption?'<div class="small muted">'+esc(d.assumption)+'</div>':'')+(d.consequence?'<div class="small">If missed: '+esc(d.consequence)+'</div>':'')+(d.source_quote?'<div class="quote">„'+esc(d.source_quote)+'“</div>':'')+'</div></div>';});
  a.amounts.forEach((m,i)=>{const done=(l.doneAm||[]).indexOf(i)>=0;h+='<div class="dl"><div class="date"><b style="font-size:13px">€</b><span>'+(m.due?pd(m.due).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'pay')+'</span></div><div style="flex:1;min-width:0" dir="auto"><label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" data-am="'+i+'" '+(done?'checked':'')+'><b style="'+(done?'text-decoration:line-through;opacity:.6':'')+'">'+esc(m.amount)+'</b> <span class="muted">'+esc(m.purpose||'')+'</span></label>'+(m.due?'<div class="small muted">Due '+fmtD(m.due)+', '+dueText(m.due)+'</div>':'')+(m.payment_details?'<div class="small">'+esc(m.payment_details)+' <button class="btn sm" data-act="copy" data-copy="'+esc(m.payment_details)+'">Copy</button></div>':'')+(m.source_quote?'<div class="quote">„'+esc(m.source_quote)+'“</div>':'')+'</div></div>';});
  h+='<p class="small muted" style="margin-top:8px">Always check each date against the original letter. Tick items off when done.</p></div>';
 }
 if(a.actions.length||a.documents_needed.length){
  h+='<div class="card" dir="auto"><h3>What to do</h3>'+list(a.actions,(x,i)=>{const done=(l.doneAct||[]).indexOf(i)>=0;return'<label class="check '+(done?'done':'')+'"><input type="checkbox" data-actn="'+i+'" '+(done?'checked':'')+'><div class="t"><b>'+esc(x.step)+'</b>'+(x.detail?'<div class="small muted">'+esc(x.detail)+'</div>':'')+'</div></label>';});
  if(a.documents_needed.filter(Boolean).length)h+='<h4>Documents you may need</h4><ul style="margin:4px 0;padding-left:20px">'+a.documents_needed.filter(Boolean).map(d=>'<li>'+esc(d)+'</li>').join('')+'</ul>';
  h+='</div>';
 }
 const lr=a.legal_remedy||{};
 if(lr.available&&lr.type&&lr.type!=='none')h+='<div class="card" dir="auto"><h3>Your right to object</h3><p><b>'+esc(lr.type)+'</b>'+(lr.deadline_text?': '+esc(lr.deadline_text):'')+'</p>'+(lr.how?'<p class="small">'+esc(lr.how)+'</p>':'')+'</div>';
 if(a.key_terms.length)h+='<details><summary>German terms explained ('+a.key_terms.length+')</summary>'+list(a.key_terms,t=>'<div class="term" dir="auto"><b>'+esc(t.de)+'</b>: '+esc(t.explanation)+'</div>')+'</details>';
 // reply
 h+='<div class="card"><h3>Draft a reply in German</h3>';
 const sug=a.suggested_replies||[];
 h+='<div class="seg">'+REPLY_TYPES.map(r=>'<button data-act="rtype" data-t="'+r[0]+'" class="'+(REPLY.type===r[0]?'on':'')+'">'+esc(r[1])+(sug.indexOf(r[0])>=0?' ★':'')+'</button>').join('')+'</div>';
 if(REPLY.type){
  h+='<p class="small muted" style="margin-top:8px">'+esc(RT[REPLY.type][2])+'</p><label class="fld">Your facts and wishes (in any language)</label><textarea class="ta" data-rnotes="1" placeholder="'+esc(REPLY.type==='payment_plan'?'e.g. I can pay 50 € per month from next month.':REPLY.type==='extension'?'e.g. I need until 15 January because I am waiting for documents from my employer.':REPLY.type==='objection'?'e.g. The income is wrong, I already paid ... / reasons will follow.':'What should the letter say?')+'">'+esc(REPLY.notes)+'</textarea>';
  if(!S.settings.name||!S.settings.address)h+='<p class="small muted">Tip: add your name and address in Settings so they appear in the letter.</p>';
  h+='<button class="btn pri full" style="margin-top:8px" data-act="genreply" '+(REPLY.busy?'disabled':'')+'>'+(REPLY.busy?'Writing ...':'Write reply')+'</button>';
  if(REPLY.err)h+='<div class="banner bad" style="margin-top:8px">'+esc(REPLY.err)+'</div>';
 }
 h+='<p class="small muted" style="margin-top:8px">★ suggested for this letter.</p></div>';
 (l.replies||[]).slice().reverse().forEach(r=>{
  h+='<div class="card"><div class="row"><b>'+esc((RT[r.type]||['',r.type])[1])+'</b><span class="spacer"></span><span class="small muted">'+(r.by?esc(PROV_SHORT[r.by]||r.by)+' · ':'')+new Date(r.created).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})+'</span></div>';
  h+='<textarea class="ta big" data-rid="'+r.id+'">'+esc(r.de)+'</textarea><div class="row" style="margin-top:8px"><button class="btn pri sm" data-act="copyreply" data-rid="'+r.id+'">Copy letter</button><button class="btn sm" data-act="exportdocx" data-rid="'+r.id+'">Word</button><button class="btn sm" data-act="exportpdf" data-rid="'+r.id+'">PDF</button><button class="btn sm" data-act="markreplied">Mark as replied</button><span class="spacer"></span><button class="btn sm" data-act="delreply" data-rid="'+r.id+'" data-confirm="Delete draft?">Delete</button></div>';
  if(r.send_via)h+='<p class="small" style="margin-top:8px" dir="auto"><b>How to send:</b> '+esc(r.send_via)+'</p>';
  if(r.checklist&&r.checklist.length)h+='<h4>Before you send</h4><ul style="margin:4px 0;padding-left:20px" dir="auto">'+r.checklist.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul>';
  if(r.tr)h+='<details><summary>Translation</summary><p dir="auto">'+nl(r.tr)+'</p></details>';
  h+='</div>';
 });
 // Q&A
 h+='<div class="card"><h3>Ask about this letter</h3>'+list(l.qa,x=>'<div class="qa" dir="auto"><div class="q">'+esc(x.q)+'</div><div>'+nl(x.a)+'</div></div>')+'<textarea class="ta" style="min-height:70px;margin-top:8px" data-qa="1" placeholder="e.g. Do I have to pay this even if I object?">'+esc(QA.text)+'</textarea><button class="btn full" style="margin-top:8px" data-act="ask" '+(QA.busy?'disabled':'')+'>'+(QA.busy?'Thinking ...':'Ask')+'</button></div>';
 // original
 h+='<details><summary>Original text</summary><p class="small muted">If the transcription has a mistake, fix it here and analyse again.</p><textarea class="ta big" data-orig="1">'+esc(l.text)+'</textarea><div class="row" style="margin-top:8px"><select class="sel" style="width:auto" data-relang="1">'+LANGS.map(x=>'<option '+(x===(l.lang||S.settings.lang)?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select><button class="btn sm" data-act="reanalyse" '+(REANALYSE?'disabled':'')+'>'+(REANALYSE?'Analysing ...':'Analyse again')+'</button></div></details>';
 h+='<p class="small muted">Added '+new Date(l.created).toLocaleDateString('en-GB')+'. General information, not legal or tax advice.</p>';
 h+='<button class="btn full" data-act="dellet" data-confirm="Delete this letter?">Delete letter</button>';
 return h;
}
const PT={test:{},claude:null,claudeBusy:false,models:{},secrets:null,keys:{},info:null};
function provSelect(attr,val,withSame){return'<select class="sel" '+attr+'>'+(withSame?'<option value="" '+(!val?'selected':'')+'>Same as main</option>':'')+PROV_IDS.map(k=>'<option value="'+k+'" '+(val===k?'selected':'')+'>'+esc(PROV_NAME[k])+'</option>').join('')+'</select>';}
function testLine(id){const t=PT.test[id];if(!t)return'';if(t.busy)return'<p class="small muted">Testing ...</p>';return'<p class="small '+(t.ok?'inline-ok':'inline-bad')+'">'+(t.ok?'✓ Works ('+(t.ms/1000).toFixed(1)+' s)':'✗ '+esc(t.msg))+'</p>';}
function keyField(name,label){const saved=PT.secrets&&PT.secrets.saved[name];return'<label class="fld">'+esc(label)+(saved?' <span class="chip ok">saved</span>':'')+'</label><div class="row"><input class="inp" style="flex:1" type="password" autocomplete="off" data-key="'+name+'" placeholder="'+(saved?'•••••••• (saved, type to replace)':'Paste your key')+'" value="'+esc(PT.keys[name]||'')+'"><button class="btn sm pri" data-act="savekey" data-k="'+name+'">Save key</button>'+(saved?'<button class="btn sm" data-act="delkey" data-k="'+name+'" data-confirm="Remove key?">Remove</button>':'')+'</div>';}
function pv(id,field,label,ph){const v=S.settings.ai.providers[id][field]||'';return'<label class="fld">'+esc(label)+'</label><input class="inp" data-pv="'+id+'.'+field+'" value="'+esc(v)+'" placeholder="'+esc(ph||'')+'">';}
function modelList(id,field){const m=PT.models[id];if(!m)return'';if(m.err)return'<p class="small inline-bad">'+esc(m.err)+'</p>';if(!m.list.length)return'<p class="small muted">No models found.</p>';return'<div class="seg" style="margin-top:6px">'+m.list.slice(0,40).map(x=>'<button data-act="pickmodel" data-p="'+id+'" data-f="'+field+'" data-m="'+esc(x.name)+'" class="'+(S.settings.ai.providers[id][field]===x.name?'on':'')+'">'+esc(x.name)+(x.vision?' 👁':'')+'</button>').join('')+'</div>';}
function usedProviders(){const r=S.settings.ai.route;const s={};s[r.main]=1;TASKS.forEach(t=>{if(r[t[0]])s[r[t[0]]]=1;});return s;}
function provBox(id,body){const used=usedProviders()[id];return'<details class="prov" '+(used||PT.test[id]||PT.models[id]?'open':'')+'><summary><b>'+esc(PROV_NAME[id])+'</b>'+(used?'<span class="chip pri">in use</span>':'<span class="chip">not used</span>')+'</summary>'+body+'<div class="row" style="margin-top:10px"><button class="btn sm" data-act="testprov" data-p="'+id+'">Test connection</button></div>'+testLine(id)+'</details>';}
function vSet(){
 const s=S.settings,ai=s.ai,P=ai.providers;
 if(!PT.secrets)window.api.secretStatus().then(x=>{PT.secrets=x;if(ROUTE==='set')render();});
 if(!PT.info)window.api.appInfo().then(x=>{PT.info=x;if(ROUTE==='set')render();});
 if(PT.claude===null&&!PT.claudeBusy){PT.claudeBusy=true;window.api.detectClaude(P.claudecode.path).then(x=>{PT.claude=x;PT.claudeBusy=false;if(ROUTE==='set')render();});}
 if(BK.list===null)setTimeout(loadBackups,0);
 let h='<h1>Settings</h1>';
 // AI
 h+='<div class="card"><h3>AI models</h3><p class="small muted">Choose which model does the work. You can mix them, for example a free local model for reading scans and Claude for the German reply.</p>';
 h+='<label class="fld">Main provider</label>'+provSelect('data-route="main"',ai.route.main,false);
 h+='<details style="margin-top:10px"><summary>Use a different model for some steps</summary>'+TASKS.map(t=>'<label class="fld">'+esc(t[1])+'</label>'+provSelect('data-route="'+t[0]+'"',ai.route[t[0]],true)).join('')+'</details>';
 h+='<label class="switch"><input type="checkbox" data-private="1" '+(ai.privateMode?'checked':'')+'><span><b>Private mode</b><br><span class="small muted">Only send letters to local models (Ollama, LM Studio). Nothing leaves this computer.</span></span></label>';
 // Claude Code
 const cc=PT.claude;
 let ccb='<p class="small">Uses the official Claude Code program on this computer, signed in with your Claude account. The app never sees your login.</p>';
 if(PT.claudeBusy||cc===null)ccb+='<p class="small muted">Looking for Claude Code ...</p>';
 else if(cc.found)ccb+='<p class="small inline-ok">✓ Found Claude Code '+esc(cc.version||'')+'</p><p class="small muted">at <code class="path">'+esc(cc.path)+'</code></p>';
 else ccb+='<div class="banner">Claude Code was not found. Install it, then open a terminal, run <code>claude</code> once and sign in with your Claude account. <button class="btn sm" data-act="ext" data-url="https://code.claude.com/docs/en/setup">Install guide</button></div>';
 ccb+='<div class="row" style="margin-top:6px"><button class="btn sm" data-act="redetect">Search again</button></div>';
 ccb+=pv('claudecode','path','Custom path to the claude program (optional)',window.api.platform==='win32'?'C:\\Users\\you\\.local\\bin\\claude.exe':'/Users/you/.local/bin/claude');
 ccb+=pv('claudecode','model','Model (optional: sonnet, opus, haiku or a full model name)','default from Claude Code');
 ccb+='<p class="small muted" style="margin-top:8px">Note: Anthropic counts non-interactive use of Claude Code (<code>claude -p</code>) against your plan\'s limits and may bill it from a separate monthly credit. If a request is refused for usage reasons, the app shows Claude Code\'s message.</p>';
 h+=provBox('claudecode',ccb);
 // Anthropic
 h+=provBox('anthropic','<p class="small">Pay per use with a key from console.anthropic.com.</p>'+keyField('anthropic','API key')+pv('anthropic','model','Model','claude-sonnet-5-5'));
 // OpenAI-compatible
 h+=provBox('openai','<p class="small">OpenAI, OpenRouter, Mistral, Google Gemini, Groq or any server with an OpenAI-style API.</p><label class="fld">Service</label><select class="sel" data-preset="1">'+OAI_PRESETS.map(p=>'<option value="'+p[0]+'" '+(P.openai.preset===p[0]?'selected':'')+'>'+esc(p[1])+'</option>').join('')+'</select>'+pv('openai','baseUrl','Base URL','https://api.openai.com/v1')+keyField('openai','API key')+pv('openai','model','Model','for example gpt-4.1-mini or a vision-capable model')+'<div class="row" style="margin-top:6px"><button class="btn sm" data-act="listmodels" data-p="openai">List models</button></div>'+modelList('openai','model'));
 // Ollama
 h+=provBox('ollama','<p class="small">Free and fully offline. Install Ollama from ollama.com, then download a model, for example:<br><code>ollama pull qwen2.5vl:7b</code> (reads photos and text, needs about 8 GB of memory)</p>'+pv('ollama','baseUrl','Ollama address','http://localhost:11434')+pv('ollama','model','Model','qwen2.5vl:7b')+modelList('ollama','model')+pv('ollama','visionModel','Model for photos and scans (optional, if different)','qwen2.5vl:7b')+modelList('ollama','visionModel')+'<div class="row" style="margin-top:6px"><button class="btn sm" data-act="listmodels" data-p="ollama">Show installed models</button><button class="btn sm" data-act="ext" data-url="https://ollama.com/download">Download Ollama</button></div><p class="small muted">👁 marks models that can read images. Small models (under 7B) often miss deadlines or write weaker German. Check their results carefully.</p>');
 // LM Studio
 h+=provBox('lmstudio','<p class="small">Free and offline. In LM Studio, load a model and start the local server (Developer tab).</p>'+pv('lmstudio','baseUrl','Server address','http://localhost:1234/v1')+pv('lmstudio','model','Model','name shown in LM Studio')+'<div class="row" style="margin-top:6px"><button class="btn sm" data-act="listmodels" data-p="lmstudio">List loaded models</button></div>'+modelList('lmstudio','model'));
 if(PT.secrets&&!PT.secrets.encrypted)h+='<p class="small muted">Your system keychain is not available, so keys are stored obfuscated, not encrypted.</p>';
 h+='</div>';
 // details
 h+='<div class="card"><h3>Your details for replies</h3><div class="kv"><div><label class="fld">Full name</label><input class="inp" data-set="name" value="'+esc(s.name)+'"></div><div><label class="fld">Place for the date line</label><input class="inp" data-set="city" value="'+esc(s.city)+'"></div></div><label class="fld">Address (street, postcode, city)</label><textarea class="ta" style="min-height:70px" data-set="address">'+esc(s.address)+'</textarea><div class="kv"><div><label class="fld">Email (optional)</label><input class="inp" data-set="email" value="'+esc(s.email)+'"></div><div><label class="fld">Phone (optional)</label><input class="inp" data-set="phone" value="'+esc(s.phone)+'"></div></div><label class="fld">Default explanation language</label><select class="sel" data-set="lang">'+LANGS.map(l=>'<option '+(l===s.lang?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></div>';
 // reminders
 h+='<div class="card"><h3>Reminders</h3><label class="switch"><input type="checkbox" data-notif="1" '+(s.notifications!==false?'checked':'')+'><span><b>Desktop notifications for deadlines</b><br><span class="small muted">7 days before, the day before, on the day, and once when overdue. Only while the app is open.</span></span></label></div>';
 // data
 h+='<div class="card"><h3>Your data</h3><p class="small muted">Letters are saved only on this computer'+(PT.info?' in <code class="path">'+esc(PT.info.dataDir)+'</code>':'')+'. A backup is kept for each of the last 7 days.</p>';
 h+='<h4>Move letters to or from your phone app</h4><p class="small muted">Export here, then in the Claude phone app open Behördenpost, Settings, and paste it under "Paste a backup to restore". The other way: "Copy backup" in the phone app, then "Import" here. Importing adds and updates letters, it never deletes.</p><div class="row"><button class="btn sm pri" data-act="copyexport">Copy for phone app</button><button class="btn sm" data-act="exportjson">Export to file</button><button class="btn sm" data-act="importjson">Import from file</button></div><label class="fld">Or paste a backup here</label><textarea class="ta" style="min-height:70px" data-bkin="1"></textarea><button class="btn sm" style="margin-top:8px" data-act="bkpaste">Import pasted backup</button>';
 h+='<h4>Daily backups</h4>';
 if(BK.list===null)h+='<p class="small muted">Loading ...</p>';else if(!BK.list.length)h+='<p class="small muted">No backups yet. The first one is made after you add a letter.</p>';
 else h+=BK.list.map(b=>'<div class="check" style="cursor:default"><div style="flex:1"><b>'+esc(fmtD(b.date))+'</b><div class="small muted">'+b.n+' letters</div></div><button class="btn sm" data-act="bkrestore" data-f="'+esc(b.file)+'" data-confirm="Restore?">Restore</button></div>').join('');
 h+='<div class="row" style="margin-top:8px"><button class="btn sm" data-act="opendata">Open data folder</button></div></div>';
 h+='<div class="card"><h3>Privacy</h3><p class="small">Letters stay on this computer. Only the step you run is sent to the model you chose: local models (Ollama, LM Studio) keep everything on this computer; Claude Code and API providers send the letter text or page images to that company. Photos are not stored, only the transcribed text.</p><p class="small muted">General information, not legal or tax advice.'+(PT.info?' Version '+esc(PT.info.version)+'.':'')+'</p></div>';
 return h;
}

/* ---------- Events ---------- */
function copyText(t){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(()=>toast('Copied.')).catch(()=>toast('Copy blocked. Select the text and copy it manually.'));}else toast('Select the text and copy it manually.');}
let BKIN='';
function setPath(obj,path,val){const k=path.split('.');obj[k[0]]=obj[k[0]]||{};obj[k[0]][k[1]]=val;}
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.dataset.file){const files=Array.from(el.files||[]);el.value='';await addFiles(files);render();return;}
 const l=S.letters[CUR];
 if(el.dataset.status&&l){l.status=el.value;touch(l);render();}
 if(el.dataset.dl!=null&&l){const i=+el.dataset.dl;l.doneDl=l.doneDl||[];l.doneDl=el.checked?l.doneDl.concat(i):l.doneDl.filter(x=>x!==i);touch(l);render();}
 if(el.dataset.am!=null&&l){const i=+el.dataset.am;l.doneAm=l.doneAm||[];l.doneAm=el.checked?l.doneAm.concat(i):l.doneAm.filter(x=>x!==i);touch(l);render();}
 if(el.dataset.actn!=null&&l){const i=+el.dataset.actn;l.doneAct=l.doneAct||[];l.doneAct=el.checked?l.doneAct.concat(i):l.doneAct.filter(x=>x!==i);touch(l);el.closest('.check').classList.toggle('done',el.checked);}
 if(el.dataset.addlang)ADD.lang=el.value;
 if(el.dataset.set){S.settings[el.dataset.set]=el.value;saveSettings();}
 if(el.dataset.rid&&l){const r=(l.replies||[]).find(x=>x.id===el.dataset.rid);if(r){r.de=el.value;touch(l);}}
 if(el.dataset.orig&&l){l.text=el.value;touch(l);}
 if(el.dataset.route){S.settings.ai.route[el.dataset.route]=el.value;saveSettings();render();}
 if(el.dataset.private){S.settings.ai.privateMode=el.checked;saveSettings();render();}
 if(el.dataset.notif){S.settings.notifications=el.checked;saveSettings();}
 if(el.dataset.pv){setPath(S.settings.ai.providers,el.dataset.pv,el.value.trim());saveSettings();if(el.dataset.pv==='claudecode.path'){PT.claude=null;render();}}
 if(el.dataset.preset){const p=OAI_PRESETS.find(x=>x[0]===el.value);const o=S.settings.ai.providers.openai;o.preset=el.value;if(p&&p[2])o.baseUrl=p[2];PT.models.openai=null;saveSettings();render();}
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.dataset.addtext){ADD.text=el.value;const btn=$('[data-act="analyse"]');if(btn)btn.disabled=!(ADD.files.length||ADD.text.trim().length>40);}
 if(el.dataset.rnotes)REPLY.notes=el.value;
 if(el.dataset.qa)QA.text=el.value;
 if(el.dataset.bkin)BKIN=el.value;
 if(el.dataset.key)PT.keys[el.dataset.key]=el.value;
 if(el.dataset.filter){FILTER.q=el.value;clearTimeout(FILTER.t);FILTER.t=setTimeout(()=>{const pos=el.selectionStart;render();const n=$('[data-filter="q"]');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(x){}}},250);}
 if(el.dataset.set&&el.tagName!=='SELECT'){S.settings[el.dataset.set]=el.value;clearTimeout(vSet.t);vSet.t=setTimeout(saveSettings,600);}
 if(el.dataset.pv){setPath(S.settings.ai.providers,el.dataset.pv,el.value.trim());clearTimeout(vSet.t2);vSet.t2=setTimeout(saveSettings,600);}
});
function replyName(l,r){const a=l.an||{};const ref=(a.references&&a.references[0]&&a.references[0].value)||'';return('Antwort '+((a.sender&&a.sender.name)||a.title||'Brief')+(ref?' '+ref:'')+' '+today()).replace(/\s+/g,' ').trim();}
const ACT={
 tab:b=>{ROUTE=b.dataset.tab;render();window.scrollTo(0,0);},
 open:b=>{CUR=b.dataset.id;ROUTE='letter';REPLY.type=null;REPLY.notes='';REPLY.err=null;QA.text='';render();window.scrollTo(0,0);},
 st:b=>{FILTER.st=b.dataset.st;render();},
 pastemode:()=>{ADD.mode='paste';render();const t=$('[data-addtext]');if(t)t.focus();},
 rmfile:b=>{const f=ADD.files.splice(+b.dataset.i,1)[0];if(f&&f.url)URL.revokeObjectURL(f.url);render();},
 analyse:()=>runAnalyse(),
 copy:b=>copyText(b.dataset.copy),
 rtype:b=>{REPLY.type=REPLY.type===b.dataset.t?null:b.dataset.t;REPLY.err=null;render();},
 genreply:async()=>{
  const l=S.letters[CUR];if(!l||REPLY.busy)return;REPLY.busy=true;REPLY.err=null;render();
  try{const r=await makeReply(l,REPLY.type,REPLY.notes);l.replies=l.replies||[];l.replies.push({id:uid(),type:REPLY.type,de:r.letter_de,tr:r.translation||'',checklist:Array.isArray(r.checklist)?r.checklist:[],send_via:r.send_via||'',created:Date.now(),by:routeOf('reply')});touch(l);REPLY.type=null;REPLY.notes='';toast('Reply drafted below.');}
  catch(e){REPLY.err=(e&&e.message)||'Something went wrong.';}
  REPLY.busy=false;render();
 },
 copyreply:b=>{const ta=$('textarea[data-rid="'+b.dataset.rid+'"]');copyText(ta?ta.value:'');},
 exportdocx:async b=>{const l=S.letters[CUR];const r=l&&(l.replies||[]).find(x=>x.id===b.dataset.rid);if(!r)return;const ta=$('textarea[data-rid="'+r.id+'"]');const res=await window.api.exportDocx(ta?ta.value:r.de,replyName(l,r));if(res&&res.ok)toast('Saved as Word file.');},
 exportpdf:async b=>{const l=S.letters[CUR];const r=l&&(l.replies||[]).find(x=>x.id===b.dataset.rid);if(!r)return;const ta=$('textarea[data-rid="'+r.id+'"]');const res=await window.api.exportPdf(ta?ta.value:r.de,replyName(l,r));if(res&&res.ok)toast('Saved as PDF.');},
 markreplied:()=>{const l=S.letters[CUR];if(l){l.status='replied';touch(l);render();toast('Marked as replied.');}},
 delreply:b=>{const l=S.letters[CUR];if(l){l.replies=(l.replies||[]).filter(r=>r.id!==b.dataset.rid);touch(l);render();}},
 ask:async()=>{
  const l=S.letters[CUR];const q=QA.text.trim();if(!l||!q||QA.busy)return;QA.busy=true;render();
  try{const a=await askQuestion(l,q);l.qa=l.qa||[];l.qa.push({q,a:String(a).trim()});QA.text='';touch(l);}catch(e){toast((e&&e.message)||'Something went wrong.');}
  QA.busy=false;render();
 },
 reanalyse:async()=>{
  const l=S.letters[CUR];if(!l||REANALYSE)return;const sel=$('[data-relang]');const lang=sel?sel.value:l.lang;REANALYSE=true;render();
  try{const an=await analyse(l.text,lang);l.an=an;l.lang=lang;l.doneDl=[];l.doneAm=[];l.doneAct=[];touch(l);toast('Analysis updated.');}catch(e){toast((e&&e.message)||'Something went wrong.');}
  REANALYSE=false;render();
 },
 dellet:()=>{const l=S.letters[CUR];if(l){S.letters[l.id]={id:l.id,deleted:true,u:Date.now()};saveLocal();ROUTE='box';render();toast('Letter deleted.');}},
 /* settings */
 testprov:async b=>{const id=b.dataset.p;PT.test[id]={busy:true};render();const r=await window.api.testProvider(id,S.settings.ai);PT.test[id]=r.ok?{ok:true,ms:r.ms}:{ok:false,msg:r.message};render();},
 redetect:()=>{PT.claude=null;render();},
 listmodels:async b=>{const id=b.dataset.p;const P=S.settings.ai.providers[id];const r=id==='ollama'?await window.api.listOllamaModels(P.baseUrl):await window.api.listOpenAIModels(P.baseUrl,id);PT.models[id]=r.ok?{list:r.models}:{err:r.message};render();},
 pickmodel:b=>{S.settings.ai.providers[b.dataset.p][b.dataset.f]=b.dataset.m;saveSettings();render();},
 savekey:async b=>{const k=b.dataset.k;const v=(PT.keys[k]||'').trim();if(!v){toast('Paste a key first.');return;}await window.api.setSecret(k,v);PT.keys[k]='';PT.secrets=await window.api.secretStatus();toast('Key saved.');render();},
 delkey:async b=>{await window.api.setSecret(b.dataset.k,'');PT.secrets=await window.api.secretStatus();toast('Key removed.');render();},
 ext:b=>window.api.openExternal(b.dataset.url),
 copyexport:()=>copyText(JSON.stringify(exportObj())),
 exportjson:async()=>{const r=await window.api.exportJSON(JSON.stringify(exportObj(),null,1),'behoerdenpost-export-'+today());if(r&&r.ok)toast('Exported.');},
 importjson:async()=>{const r=await window.api.importJSON();if(r&&r.ok)restoreFrom(r.text);},
 bkpaste:()=>{if(BKIN.trim())restoreFrom(BKIN);else toast('Paste a backup first.');},
 bkrestore:async b=>{const x=await window.api.readBackup(b.dataset.f);if(x)restoreFrom(x);else toast('That backup could not be read.');},
 opendata:()=>window.api.openDataFolder()
};
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;if(!ACT[a])return;
 if(b.dataset.confirm&&!b.classList.contains('armed')){b.dataset.orig=b.textContent;b.textContent=b.dataset.confirm;b.classList.add('armed');setTimeout(()=>{if(b.isConnected){b.classList.remove('armed');b.textContent=b.dataset.orig;}},4000);return;}
 ACT[a](b,e);
});
/* drag and drop, and pasting screenshots */
let dragN=0;
window.addEventListener('dragenter',e=>{if(e.dataTransfer&&Array.from(e.dataTransfer.types||[]).indexOf('Files')>=0){dragN++;$('#drop').classList.add('on');e.preventDefault();}});
window.addEventListener('dragleave',()=>{dragN=Math.max(0,dragN-1);if(!dragN)$('#drop').classList.remove('on');});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',async e=>{e.preventDefault();dragN=0;$('#drop').classList.remove('on');const files=Array.from((e.dataTransfer&&e.dataTransfer.files)||[]);if(!files.length||BUSY.on)return;await addFiles(files);ROUTE='add';render();toast(files.length+' file(s) added.');});
document.addEventListener('paste',async e=>{
 const t=e.target;if(t&&(t.tagName==='TEXTAREA'||t.tagName==='INPUT'))return;
 const items=Array.from((e.clipboardData&&e.clipboardData.items)||[]).filter(i=>i.kind==='file');
 if(!items.length||BUSY.on)return;e.preventDefault();
 await addFiles(items.map(i=>i.getAsFile()).filter(Boolean));ROUTE='add';render();toast('Image pasted.');
});
window.api.onOpenLetter(id=>{if(S.letters[id]){CUR=id;ROUTE='letter';render();window.scrollTo(0,0);}});
window.api.loadState().then(st=>{adopt(st);LOADED=true;render();}).catch(()=>{LOADED=true;render();});
render();
setInterval(renderHeader,60000);
})();
