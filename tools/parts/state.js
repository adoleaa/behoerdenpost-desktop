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
let SAVE_T=null;
function saveLocal(){clearTimeout(SAVE_T);SAVE_T=setTimeout(()=>{window.api.saveState(S).catch(()=>toast('Could not save to disk.'));},300);}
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
