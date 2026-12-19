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
