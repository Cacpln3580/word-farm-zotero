// Built after src/morphology.js spelling, extras and guesses by build.py.
const science = {
 'heat transfer':['传热','热传递'],'heat flux':['热流密度','热通量'],'thermal conductivity':['热导率','导热系数'],
 'nusselt number':['努塞尔数'],'boundary layer':['边界层'],'pressure drop':['压降','压力降'],
 'buoyancy-driven':['浮力驱动的'],microchannel:['微通道'],scale:['水垢','尺度'],fouling:['结垢','污垢沉积'],
 'fouling resistance':['污垢热阻'],cfd:['计算流体力学'],'finite volume method':['有限体积法'],
 'boussinesq approximation':['布辛涅斯克近似'],'heat transfer coefficient':['传热系数'],
 'convective heat transfer coefficient':['对流换热系数'],'local convective heat transfer coefficient':['局部对流换热系数'],
 'reynolds number':['雷诺数'],'prandtl number':['普朗特数'],'natural convection':['自然对流'],
 'forced convection':['强制对流'],'mass flow rate':['质量流量'],'pressure gradient':['压力梯度'],
 'heat exchanger':['换热器'],'thermal boundary layer':['热边界层'],'wall shear stress':['壁面剪切应力'],
 'finite element method':['有限元法'],'grid independence':['网格无关性'],'mesh refinement':['网格细化'],
 'thermal resistance':['热阻'],'computational fluid dynamics':['计算流体力学'],
 sketch:['示意图、草图'], equation:['方程式、等式'], deposit:['沉积物','存款'], 'two-phase':['两相的'],
 flux:['通量'], conduction:['传导'], convection:['对流'], diffusion:['扩散'],
 nanofluid:['纳米流体'], conductivity:['电导率、热导率'], interface:['界面'],
 entropy:['熵'], enthalpy:['焓'], graphene:['石墨烯'], gradient:['梯度'],
 substrate:['基底、底物'], superhydrophobic:['超疏水的'], viscosity:['黏度'],
 turbulent:['湍流的'], laminar:['层流的'], condenser:['冷凝器'], shear:['剪切'],
 biocompatibility:['生物相容性'], adsorption:['吸附'], convergence:['收敛'],
 regression:['回归'], variance:['方差'], coefficient:['系数'], eigenvalue:['特征值']
};
function token(text) {
 if(typeof text!=='string'||text.length>180)return '';
 const w=spelling(text).replace(/[‒–—−]/g,'-').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ').replace(/^[“‘"'([{<]+|[”’"')\]}>.,;:!?，。]+$/g,'');
 const parts=w.split(' ');
 return w.length<=120&&parts.length<=5&&parts.every(p=>p.length<=64&&/^[a-z]+(?:['-][a-z]+)*$/.test(p))?w:'';
}
const visible=new Set(), buckets=new Map(), cards=new WeakMap(), menuID='wordfarm-reader-tools';
let enabled=false, db, loading, writes=Promise.resolve();
function entry(w){
 const id=Array.from(w).reduce((a,c)=>a+c.charCodeAt(0),0)%dictionaryParts.length;
 if(!buckets.has(id)){
  const data=JSON.parse(dictionaryParts[id]());
  if(buckets.size>=3)buckets.delete(buckets.keys().next().value);
  buckets.set(id,data);
 }
 const data=buckets.get(id);
 return Object.hasOwn(data,w)?data[w]:null;
}
function lookup(w){
 let failed=false;
 function read(key){
  try{return entry(key)}catch{failed=true;return null}
 }
 if(w.includes(' ')){
  const senses=new Map((Object.hasOwn(science,w)?science[w]:[]).map(x=>[x,'词野科研']));
  return {rows:[{key:w,ipa:'',senses}],failed:false};
 }
 const row=read(w);
 const roots=row?.[2]?.length?row[2]:row?.[1]?.length?[]:guesses(w);
 const rows=[];
 for(const key of new Set(Object.hasOwn(science,w)?[w,...roots]:[...roots,w])){
  if(!token(key))continue;
  const r=w===key?row:read(key);
  const senses=new Map();
  for(const x of [...(Object.hasOwn(science,key)?science[key]:[]),...(Object.hasOwn(extras,key)?extras[key]:[])])senses.set(x,'词野补充');
  for(const x of r?.[1]||[])if(!senses.has(x))senses.set(x,'ECDICT');
  if(senses.size||w===key)rows.push({key,ipa:r?.[0]||'',senses});
 }
 return {rows,failed};
}
function storage(){
 // Zotero 10 injects these into the plugin sandbox. A standalone reader
 // may outlive the main library window. Keep a fallback for older hosts.
 const paths=typeof PathUtils!=='undefined'?PathUtils:Zotero.getMainWindow()?.PathUtils;
 const io=typeof IOUtils!=='undefined'?IOUtils:Zotero.getMainWindow()?.IOUtils;
 if(!paths?.profileDir||!io)throw Error('profile unavailable');
 return {io,path:paths.join(paths.profileDir,'word-farm-reader.json')};
}
function check(data){
 if(data?.version!==1||!Array.isArray(data.books)||!data.books[data.current]||
  !data.books.every(b=>typeof b.name==='string'&&b.words&&typeof b.words==='object'&&!Array.isArray(b.words)&&
   Object.entries(b.words).every(([k,v])=>token(k)===k&&typeof v==='string')))throw Error('invalid library');
 checkProfiles(data);
 return data;
}
async function library(){
 if(db)return db;
 if(!loading)loading=(async()=>{
  const {io,path}=storage();
  db=await io.exists(path)?check(await io.readJSON(path)):{version:1,current:0,auto:true,rich:true,books:[{name:'阅读生词',words:{}}]};
  // Session-only sign-in never reopens a private cache on restart.
  if(db.active&&!db.remember)delete db.active;
  return db;
 })().finally(()=>loading=null);
 return loading;
}
// Serialize changes across tabs and publish a snapshot only after atomic replacement.
function update(edit){
 const task=writes.then(async()=>{
  const next=JSON.parse(JSON.stringify(await library()));
  if(edit(next)===false)return db;
  const {io,path}=storage();
  await io.writeJSON(path,check(next),{tmpPath:path+'.tmp'});
  return db=next;
 });
 writes=task.catch(()=>{});
 return task;
}
function bookIndex(profile,previous,index){
 const id=previous.books[index].id;
 if(!previous.owner)return index;
 const found=profile.books.findIndex(b=>b.id===id);
 if(found<0&&previous.books[index].fresh){
  const matches=profile.books.filter(b=>b.name===previous.books[index].name);
  if(matches.length===1)return profile.books.indexOf(matches[0]);
 }
 if(found<0)throw Error('目标词书已变更，请重新查词');
 return found;
}
async function add(previous,index,key,zh){
 const result=await editView(previous.owner,p=>{
  const b=p.books[bookIndex(p,previous,index)];
  if(Object.hasOwn(b.words,key))return false;
  if(!token(key)||!zh.trim())throw Error();
  b.words[key]=zh.trim();
  if(previous.owner)b.pending.push(key);
 });
 if(previous.owner){
  if(connection)announce(connection,'已存本机，等待同步');
  scheduleCloud();
 }
 return result;
}
function invalidateCards(){
 for(const dispose of [...shortcuts.values()])dispose();
 for(const ref of visible){
  const root=ref.deref();
  if(root){cards.delete(root.ownerDocument);root.remove()}
 }
 visible.clear();
 for(const w of Zotero.getMainWindows())w.document.getElementById(menuID+'-panel')?.remove();
}
async function exportBook(book){
 const {io,path}=storage();
 const out=path+'.'+Date.now()+'.txt';
 const lines=Object.entries(book.words).map(([k,v])=>k+'\t'+v.replace(/\s+/g,' '));
 if(!lines.length)throw Error();
 await io.writeUTF8(out,lines.join('\n')+'\n',{noOverwrite:true});
 Zotero.File.pathToFile(out).reveal();
}
function el(parent,tag,text='',style=''){
 const n=parent.ownerDocument.createElementNS('http://www.w3.org/1999/xhtml',tag);
 n.style.cssText='font:inherit;color:inherit;box-sizing:border-box;'+style;
 n.textContent=text;parent.append(n);return n;
}
function line(parent){return el(parent,'div','','display:flex;min-width:0;gap:4px;align-items:center;margin:3px 0')}
function button(parent,label,action){
 const n=el(parent,'button',label,'display:inline-flex;align-items:center;justify-content:center;width:auto;max-width:100%;height:auto;min-height:23px;flex:none;border:1px solid #94b8a5;border-radius:5px;background:#edf6ef;padding:2px 5px;cursor:pointer;white-space:nowrap;overflow-wrap:anywhere');
 n.type='button';n.onclick=action;return n;
}
function select(parent,items,index=0){
 const n=el(parent,'select','','flex:1 1 0;width:0;min-width:0;max-width:100%;height:24px;border:1px solid #abc9b9;border-radius:4px;background:white;padding:3px');
 for(const label of items)el(n,'option',label);
 n.selectedIndex=index;return n;
}
// The selection popup lives in the reader UI, but PDF keyboard events
// originate in its focused child frame and do not bubble to the parent.
const shortcuts=new Map();
function unbind(doc){
 shortcuts.get(doc)?.();
}
function bindSave(doc,root){
 unbind(doc);
 if(!root.isConnected)return;
 const targets=[];
 let observer;
 // Some reader compartments expose DOM nodes but restrict Window APIs.
 // A missing frame or observer must not cancel the card or other listeners.
 function listen(target){
  if(!target)return;
  target.addEventListener('keydown',keydown,true);
  targets.push(target);
 }
 function keydown(e){
  if(!enabled||!root.isConnected||cards.get(doc)!==root){dispose();return}
  if(e.key!=='Enter'||e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229||
     e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||doc.hidden)return;
  // Let native buttons, annotation editors and other plugins handle their keys.
  const target=e.target;
  if(target?.isContentEditable||target?.closest?.('input,textarea,select,button,summary,a[href],[role="button"],[role="menuitem"],[role="textbox"],[role="combobox"],[contenteditable="true"]'))return;
  const save=root.querySelector('[data-wf-save]');
  if(!save||save.disabled||!root.getClientRects().length||root.checkVisibility?.({visibilityProperty:true})===false)return;
  e.preventDefault();
  e.stopPropagation();
  save.click();
 }
 function dispose(){
  if(shortcuts.get(doc)!==dispose)return;
  shortcuts.delete(doc);
  try{observer?.disconnect()}catch{/* Reader already closed */}
  for(const target of targets){
   try{
    target.removeEventListener('keydown',keydown,true);
    target.removeEventListener('pagehide',dispose);
   }catch{/* Frame already closed */}
  }
 }
 try{
  const win=doc.defaultView;
  if(!win)return; // Detached or synthetic document
  listen(win);
 }catch{/* Fall back to the reader document */}
 if(!targets.length)try{listen(doc)}catch{/* Click-only card */}
 try{
  const frame=doc.activeElement;
  if(frame?.localName==='iframe')listen(frame.contentWindow);
 }catch{/* The focused PDF frame may be inaccessible */}
 if(!targets.length)return;
 shortcuts.set(doc,dispose);
 try{targets[0].addEventListener('pagehide',dispose)}catch{/* Optional cleanup */}
 // Observe just the menu's parent chain. Without an observer, cleanup also
 // runs on the next selection, a detached card's next key, pagehide or shutdown.
 try{
  observer=new doc.defaultView.MutationObserver(()=>{if(!root.isConnected)dispose()});
  for(let n=root.parentNode;n;n=n.parentNode)observer.observe(n,{childList:true});
 }catch{
  try{observer?.disconnect()}catch{/* Partial registration */}
  observer=null;
 }
}
function card(doc,append,word){
 const root=doc.createElementNS('http://www.w3.org/1999/xhtml','div');
 root.className='wf-reader';
 // Stay in the host's normal flow, including when another extension
 // has contributed its own section. Never widen or reposition the popup.
 root.style.cssText='display:block;position:static;box-sizing:border-box;min-width:0;width:100%;max-width:100%;contain:inline-size;max-height:38vh;overflow:auto;overflow-wrap:anywhere;white-space:normal;background:#f4f8f1;color:#234538;font:12px/1.4 system-ui;padding:4px 5px;border-radius:6px;text-align:left;user-select:text';
 if(append.manual)root.style.width='min(266px,72vw)';
 for(const type of ['mousedown','pointerdown','click','keydown'])root.addEventListener(type,e=>{if(e.key!=='Escape')e.stopPropagation()});
 for(const ref of visible)if(!ref.deref()?.isConnected)visible.delete(ref);
 visible.add(new WeakRef(root));
 root.textContent=word+' …';
 append(root);
 let request=0;
 const alive=()=>enabled&&cards.get(doc)===root;
 function show(manual=false){
  const id=++request;
  loadCard(id,manual).catch(()=>{
   if(!alive()||id!==request)return;
   root.textContent=word+' · 词卡加载失败';
   button(root,'重试',()=>show(true));
  });
 }
 async function loadCard(id,manual){
  root.replaceChildren();root.textContent='读取本机词本…';
  let data;
  try{await writes;data=view(await library())}catch{root.textContent='词本读取失败，已保护原文件。请先备份，再从备份恢复词本';button(root,'重试',()=>show(manual));return}
  if(!alive()||id!==request)return;
  root.replaceChildren();
  if(!manual&&!data.auto){button(root,'查词',()=>show(true));return}
  root.textContent='查询中…';
  const {rows,failed}=lookup(word);
  let index=data.current,choice=rows.findIndex(r=>Object.hasOwn(data.books[index].words,r.key));
  function draw(){
   if(!alive()||id!==request)return;
   try{render()}catch{
    // Text-only fallback keeps the lookup useful if a host control fails.
    const entry=rows.find(row=>row.senses.size);
    root.textContent=word+' · '+(entry?[...entry.senses.keys()].join(' / '):'暂无释义');
    button(root,'重试词卡',()=>show(true));
   }
  }
  function render(){
   root.replaceChildren();
   const book=data.books[index],r=rows[choice],key=r.key;
   const old=Object.hasOwn(book.words,key)?book.words[key]:'';
   const top=line(root);
   if(rows.length>1){
    const forms=select(top,rows.map(x=>x.key),choice);
    forms.setAttribute('aria-label','原形或原词');
    forms.onchange=()=>{choice=forms.selectedIndex;draw()};
   }else el(top,'strong',key,'font-weight:700;font-size:14px;flex:1;min-width:0;overflow-wrap:anywhere');
   button(top,'发音',()=>{
    const w=Zotero.getMainWindow()||doc.defaultView;
    const voice=w.speechSynthesis?.getVoices().find(v=>v.localService&&/^en/i.test(v.lang));
    if(!voice){status.textContent='没有可用的本机英语语音';return}
    const utter=new w.SpeechSynthesisUtterance(key);utter.voice=voice;utter.lang=voice.lang;
    utter.onerror=()=>status.textContent='本机发音失败';w.speechSynthesis.speak(utter);
   });
   if(!append.manual){
    const fold=button(top,'−',()=>{
     root.replaceChildren();
     const open=button(root,'查词 · '+word,draw);
     open.style.cssText+=';display:block;overflow:hidden;text-overflow:ellipsis';
     open.title='展开词卡';
    });
    fold.title='收起词卡';fold.setAttribute('aria-label',fold.title);
   }
   const sub=[r.ipa?'/'+r.ipa+'/':'',key!==word?'原文 '+word:''].filter(Boolean).join(' · ');
   if(sub)el(root,'div',sub,'font-size:11px;color:#516b5d');
   // Inflections with only a dictionary pointer can be saved under the
   // original spelling too. Show the lemma as the source of that gloss.
   const lemma=rows.find(x=>x.senses.size);
   const senses=r.senses.size||!lemma?r.senses:[...lemma.senses].map(([v,src])=>[v,lemma.key+' · '+src]);
   const options=[...(old?[[old,'本机词本']]:[]),...[...senses].filter(([v])=>v!==old)];
   let rich=data.rich!==false,changing=false,saving=false;
   const gloss=el(root,'div','','margin:3px 0 5px;font-size:13px;font-weight:600;overflow-wrap:anywhere;white-space:normal');
   if(failed){
    el(root,'div','词典加载失败','color:#964620');
    button(root,'重新查词',()=>show(true));
   }else if(!options.length)el(root,'div','词典未收录');
   const list=el(root,'div','','display:grid;min-width:0;gap:2px;margin:3px 0;max-height:min(15vh,156px);overflow:auto');
   list.setAttribute('aria-label','可选释义');
   const bottom=line(root),books=select(bottom,data.books.map(b=>b.name),index);
   books.setAttribute('aria-label','收藏词本');
   async function change(name){
    if(changing||saving)return;
    const selected=books.selectedIndex;
    changing=true;books.disabled=true;save.disabled=true;
    try{
     data=await editView(data.owner,d=>{
      if(name&&!d.books.some(b=>b.name===name))d.books.push(data.owner?freshBook(name):{name,words:{}});
      d.current=name?d.books.findIndex(b=>b.name===name):bookIndex(d,data,selected);
     });
     index=data.current;draw();
    }catch{
     changing=false;books.disabled=false;books.selectedIndex=index;
     refresh();status.textContent='词本切换失败，请重试';
    }
   }
   books.onchange=()=>change();
   const save=button(bottom,'收藏',async()=>{
    if(saving||changing||save.disabled)return;
    saving=true;save.disabled=true;books.disabled=true;
    try{
     const next=await add(data,index,key,input.value);
     index=bookIndex(next,data,index);data=next;draw();
    }
    catch{saving=false;books.disabled=false;refresh();status.textContent='保存失败，请重新划词重试'}
   });
   save.setAttribute('data-wf-save','');
   if(!append.manual&&shortcuts.has(doc))save.title='按 Enter 收藏当前义项';
   save.style.background=old?'#edf6ef':'#296348';
   save.style.color=old?'#234538':'#fff';
   const status=el(root,'div','','font-size:11px;color:#426553');
   status.setAttribute('role','status');
   const controls=line(root);
   const toggle=button(controls,'',async e=>{
    if(e.detail)toggle.blur();
    const previous=rich;
    rich=!rich;toggle.disabled=true;renderMode();
    const wanted=rich;
    try{await editView(data.owner,(_,d)=>{d.rich=wanted});data={...data,rich:wanted}}
    catch{rich=previous;renderMode();status.textContent='显示偏好保存失败，请重试'}
    finally{toggle.disabled=false}
   });
   toggle.style.cssText+=';font-size:11px;background:transparent;border:0;padding:1px 0;color:#286049';
   const more=el(root,'details','','margin-top:3px');
   el(more,'summary','编辑释义 / 新建词本','cursor:pointer;color:#386955;font-size:11px');
   more.open=!options.length;
   const input=el(more,'input','','display:block;width:100%;min-width:0;max-width:100%;height:26px;background:white;border:1px solid #abc9b9;border-radius:4px;padding:4px;margin:3px 0');
   input.value=options[0]?.[0]||'';input.placeholder='填写中文释义';input.maxLength=300;
   input.setAttribute('aria-label','编辑中文释义');
   const picks=options.map(([sense,source])=>{
    const pick=button(list,sense,e=>{
     input.value=sense;refresh();
     if(e.detail)pick.blur();
    });
    pick.title=source;
    pick.style.cssText+=';display:block;min-width:0;white-space:normal;width:100%;text-align:left;padding:3px 5px;border-radius:4px;border:1px solid transparent';
    return pick;
   });
   function renderMode(){
    list.style.display=rich&&options.length?'grid':'none';
    toggle.textContent=rich?'收起释义 ▴':'展开释义 ▾';
    toggle.setAttribute('aria-expanded',String(rich));
    toggle.title='下次查词沿用此显示方式';
    controls.style.display=options.length?'flex':'none';
    refresh();
   }
   button(more,'新建词本',()=>{
    const name=(Zotero.getMainWindow()||doc.defaultView).prompt('新建本机词本')?.trim().slice(0,40);
    if(name)change(name);
   });
   function refresh(){
    const valid=/[\u3400-\u9fff]/.test(input.value)&&input.value.length<=300;
    const chosen=options.findIndex(([v])=>v===input.value);
    gloss.textContent=input.value;
    gloss.style.display=rich&&chosen>=0?'none':'block';
    picks.forEach((pick,i)=>{
     const active=i===chosen;
     pick.setAttribute('aria-pressed',String(active));
     pick.style.background=active?'#d9ebdf':'transparent';
     pick.style.fontWeight=active?'600':'400';
    });
    save.disabled=changing||saving||!!old||!valid;
    save.textContent=old?'已收藏':'收藏';
    if(!append.manual&&shortcuts.has(doc)&&!old){
     const hint=el(save,'span',' ↵','margin-left:3px;opacity:.88');
     hint.setAttribute('aria-hidden','true');
    }
    save.setAttribute('aria-label',old?'已收藏':'收藏');
    status.removeAttribute('data-wf-state');
    status.textContent=!valid?'请填中文释义（最多 300 字）':old?'原义已保留，请换本另存':'';
    if(old&&old===input.value){
     const prefix='已收进'+book.name;
     status.setAttribute('data-wf-state',prefix);
     status.textContent=prefix+' · '+syncLabel();
    }
   }
   input.oninput=refresh;renderMode();
  }
  choice=Math.max(0,choice);draw();
 }
 cards.get(doc)?.remove();cards.set(doc,root);
 // Schedule the lookup first. Shortcut setup is optional and may throw
 // across Zotero sandbox boundaries. Never let it abort the popup callback.
 show(append.manual);
 if(!append.manual){
  try{bindSave(doc,root)}catch{unbind(doc)}
 }
}
function selection({doc,params,append}){
 const w=token(params?.annotation?.text);
 const phrase=w.includes(' ');
 const known=phrase&&(Object.hasOwn(science,w)||db&&view(db).books.some(b=>Object.hasOwn(b.words,w)));
 if(!w||phrase&&!known){unbind(doc);cards.get(doc)?.remove();cards.delete(doc);
  if(!params?.annotation?.text?.trim?.()){
   const note=doc.createElementNS('http://www.w3.org/1999/xhtml','div');
   note.textContent='未取得选区文字';
   button(note,'手动查词',()=>settings(Zotero.getMainWindow()||doc.defaultView));
   append(note);
  }
  return}
 card(doc,append,w);
 const c=connection;
 if(c&&c.last&&!c.running&&!pendingCount(activeProfile(db))&&Date.now()-c.last>120000){c.last=0;scheduleCloud(0)}
}
async function settings(win){
 const doc=win.document;
 doc.getElementById(menuID+'-panel')?.remove();
 const panel=el(doc.documentElement,'div','','position:fixed;right:20px;top:55px;z-index:2147483647;background:#fafbf4;color:#234538;font:14px/1.5 system-ui;width:min(335px,88vw);box-sizing:border-box;max-height:80vh;overflow:auto;border-radius:12px;padding:12px;box-shadow:0 4px 28px #0004');
 panel.id=menuID+'-panel';
 const title=line(panel);
 el(title,'strong','词野 · 查词与词本','flex:1');
 button(title,'关闭',()=>{cards.delete(doc);panel.remove()});
 const message=el(panel,'small');
 try{
  let data=view(await library());
  if(!panel.isConnected)return;
  button(panel,'自动查词 · '+(data.auto?'开':'关'),async()=>{
   try{await update(d=>{d.auto=!d.auto});settings(win)}catch{message.textContent='保存失败'}
  });
  const search=line(panel),field=el(search,'input','','background:white;border:1px solid #abc9b9;padding:5px');
  field.placeholder='手动输入一个英文词或短语（最多 5 词）';field.style.minWidth='0';field.style.flex='1';
  const result=el(panel,'div');
  const append=n=>result.replaceChildren(n);append.manual=true;
  const run=button(search,'查词',()=>{
   const w=token(field.value);cards.delete(doc);result.replaceChildren();
   if(!w){message.textContent='未取得有效文字，请输入 1–5 个英文词';return}
   message.textContent='';card(doc,append,w);
  });
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)run.click()};
  const bottom=line(panel);
  button(bottom,'导出当前词本 TXT',async()=>{
   try{
    const p=activeProfile(db),book=p.books[p.current];
    if(!Object.keys(book.words).length){message.textContent=book.name+' 为空';return}
    await exportBook(book);message.textContent='已导出 '+book.name;
   }catch{message.textContent='导出或打开文件夹失败'}
  });
  button(bottom,'刷新',()=>settings(win));
  el(panel,'small','当前本 · '+data.books[data.current].name+'（查词后可切换）');
  cloudPanel(win,panel,data);
  field.focus();
 }catch{message.textContent='读取失败，请先备份配置目录中的词本'}
}
function onMainWindowLoad({window:win}){
 const doc=win.document, menu=doc.getElementById('menu_ToolsPopup');
 if(!menu||doc.getElementById(menuID))return;
 const item=doc.createXULElement('menuitem');item.id=menuID;
 item.setAttribute('label','词野 · 查词与导出…');
 item.addEventListener('command',()=>settings(win));menu.append(item);
}
function onMainWindowUnload({window:win}){
 for(const id of [menuID,menuID+'-panel'])win.document.getElementById(id)?.remove();
}
async function startup({id}){
 await Zotero.initializationPromise;
 enabled=true;
 Zotero.Reader.registerEventListener('renderTextSelectionPopup',selection,id);
 for(const win of Zotero.getMainWindows())onMainWindowLoad({window:win});
 try{Services.obs.addObserver(onlineObserver,'network:offline-status-changed')}catch{}
 void startCloud().catch(()=>{});

}
async function shutdown(){
 enabled=false;stopCloud();
 try{Services.obs.removeObserver(onlineObserver,'network:offline-status-changed')}catch{}
 for(const dispose of [...shortcuts.values()])dispose();
 for(const ref of visible)ref.deref()?.remove();
 visible.clear();
 Zotero.Reader.unregisterEventListener('renderTextSelectionPopup',selection);
 for(const win of Zotero.getMainWindows())onMainWindowUnload({window:win});
 await writes;buckets.clear();db=null;
}
function install(){}
function uninstall(){}
