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
