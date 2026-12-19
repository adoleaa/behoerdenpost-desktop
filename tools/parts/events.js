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
window.api.loadState().then(st=>{if(st)adopt(st);else adopt(null);render();}).catch(()=>render());
render();
setInterval(renderHeader,60000);
})();
