// Isolated contract test, not a Zotero runtime or process memory measurement.
const {chromium}=require('playwright'), assert=require('node:assert/strict'),fs=require('fs'),{execFileSync}=require('child_process');
const source=JSON.parse(fs.readFileSync('src/manifest.json','utf8'));
const dir=fs.mkdtempSync(require('path').join(require('os').tmpdir(),'wf-'));
execFileSync('unzip',['-q',`dist/word-farm-${source.version}.xpi`,'-d',dir]);
const manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json','utf8'));
const target=manifest.applications.zotero;
// Regression for the generic 'incompatible' dialog in Zotero 10.0.11.
// https://github.com/zotero/zotero/blob/10.0.11/app/scripts/fetch_xulrunner#L246-L254
function requiredFields(m){
 return ['id','update_url','strict_max_version']
  .filter(k=>!m.applications?.zotero?.[k])
  .map(k=>'applications.zotero.'+k+' not provided');
}
assert.deepEqual(requiredFields(manifest),[]);
const previous=structuredClone(manifest);
delete previous.applications.zotero.update_url;
assert.deepEqual(requiredFields(previous),['applications.zotero.update_url not provided']);
assert.deepEqual(manifest,source);
assert.equal(target.update_url,'https://raw.githubusercontent.com/Cacpln3580/word-farm-zotero/main/updates.json');
const feed=JSON.parse(fs.readFileSync('updates.json','utf8'));
assert(Array.isArray(feed.addons[target.id].updates));
for(const update of feed.addons[target.id].updates){
 assert.match(update.version,/^\d+\.\d+\.\d+$/);
 assert.equal(update.update_link,`https://github.com/Cacpln3580/word-farm-zotero/releases/download/v${update.version}/word-farm-${update.version}.xpi`);
 assert.match(update.update_hash,/^sha256:[a-f0-9]{64}$/);
}
console.log('PASS Zotero 10.0.11 required fields and standalone update manifest');
assert.equal(target.id,'reader@word-farm.local');
assert.equal(target.strict_min_version,'7.0');
assert.equal(target.strict_max_version,'11.*');
assert(!fs.existsSync(dir+'/dict'));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--enable-precise-memory-info']});
 try{
 const p=await b.newPage({viewport:{width:350,height:660}});
 p.setDefaultTimeout(3000);
 p.on('pageerror',e=>{throw e});
 await p.setContent(`<style>
 *{box-sizing:border-box}
 body{background:#e6f1e5;font:14px system-ui;color:#244735;margin:20px}
 #menu{display:flex;flex-direction:column;gap:8px;max-width:198px;padding:8px;background:#fafafa;border:1px solid #ddd;border-radius:8px;box-shadow:0 4px 15px #173f4626}
 #tools{display:flex;gap:4px}
 #tools button{width:19px;height:17px;border:none;border-radius:3px}
 #toggle{display:flex}#toggle button{flex:1;height:22px}
 .section{padding:5px 0;border-top:1px solid #d7dad7}
 </style>
 <b>词野 · 选区菜单模拟测试</b><p>Figure 1. <mark>Sketch</mark> of the geometry</p>
 <div id="menu"><div id="tools"></div>
 <div id="toggle"><button>高亮</button><button>下划线</button></div>
 <div class="custom-sections"><div class="section" id="popup"></div><div class="section" id="otherPlugin">其他插件菜单</div></div></div>`);
 await p.evaluate(()=>{
  for(const color of ['#ffc900','#ff7267','#52bc67','#3da5f9','#be70e1','#da60b4','#f0944c','#aaa']){
   const n=document.createElement('button');n.style.background=color;document.querySelector('#tools').append(n);
  }
  window.hits=0;document.querySelector('#toggle button').onclick=()=>hits++;
  window.resources=0;
 });
 await p.evaluate(()=>{
  window.PathUtils={join:(...a)=>a.join('/'),profileDir:'test'};
  window.IOUtils={exists:path=>{if(path!=='test/word-farm-reader.json')throw Error('Profile changed');return !!window.saved},readJSON:()=>structuredClone(window.saved),
   writeJSON:(path,d)=>{if(window.fail)throw Error();window.written=(window.written||0)+1;window.saved=structuredClone(d)},
   writeUTF8:(path,data)=>window.txt=data};
  // Imported profile from the previously packaged 0.1.3, before this
  // project had its own repository.
  window.saved={version:1,current:0,auto:true,books:[{name:'阅读生词',words:{legacy:'旧词'}}]};
  const menu=document.createElement('div');menu.id='menu_ToolsPopup';menu.hidden=true;document.body.append(menu);
  document.createXULElement=name=>document.createElement(name);
  window.Zotero={getMainWindow:()=>window.noMain?null:window,getMainWindows:()=>[window],Reader:{
   registerEventListener:(type,fn)=>{if(type==='renderTextSelectionPopup')window.hook=fn},
   unregisterEventListener:()=>window.hook=null},
   File:{getContentsFromURLAsync:()=>{resources++;throw Error('XPI resource access disabled')},pathToFile:()=>({reveal(){}})}};
  window.pick=(text,doc=document)=>hook({doc,params:{annotation:{text}},append:n=>doc.querySelector('#popup').append(n)});
 });
 await p.addScriptTag({path:dir+'/bootstrap.js'});
 const mem=async()=>{await p.requestGC();return p.evaluate(()=>performance.memory.usedJSHeapSize)};
 await p.evaluate(()=>startup({id:'test',rootURI:''}));
 const before=await mem();
 await p.evaluate(()=>{window.noMain=true;pick('Sketch')});
 const input=p.locator('.wf-reader input');
 await input.waitFor({state:'attached'});
 assert.match(await input.inputValue(),/草图/);
 const bounds=async()=>p.evaluate(()=>{
  const node=s=>document.querySelector(s),box=s=>node(s).getBoundingClientRect();
  const card=box('.wf-reader'),menu=box('#menu');
  return card.left>=menu.left&&card.right<=menu.right&&card.top>=box('#toggle').bottom&&card.bottom<=box('#otherPlugin').top&&node('.wf-reader').scrollWidth<=node('.wf-reader').clientWidth+1;
 });
 assert(await bounds());
 await p.getByText('高亮',{exact:true}).click();assert.equal(await p.evaluate(()=>hits),1);
 await p.evaluate(()=>{window.noMain=false});
 if(process.env.SCREENSHOT)await p.screenshot({path:'docs/screens/zotero-contract.png',clip:{x:0,y:0,width:310,height:435}});
 const first=await mem();
 assert.match(await p.locator('.wf-reader').innerText(),/示意图/);
 assert.match(await p.locator('.wf-reader').textContent(),/素描/);
 const senses=p.locator('[aria-label="可选释义"] button');
 assert(await senses.count()>1);
 assert(await senses.nth(1).isVisible());
 assert.equal(await senses.first().getAttribute('aria-pressed'),'true');
 const openHeight=(await p.locator('.wf-reader').boundingBox()).height;
 await p.getByLabel('收起词卡').click();
 assert((await p.locator('.wf-reader').boundingBox()).height<openHeight);
 await p.getByText('查词 · sketch').click();
 assert.match(await input.inputValue(),/草图/);
 for(const [width,scale] of [168,198].flatMap(w=>[1,1.5,2].map(z=>[w,z]))){
  await p.evaluate(([w,z])=>{const m=document.querySelector('#menu');m.style.width=w+'px';m.style.zoom=z},[width,scale]);
  assert(await bounds());
  await p.locator('summary').click();assert(await bounds());
  await p.locator('summary').click();
 }
 await p.evaluate(()=>{document.querySelector('#menu').style.zoom=1;pick('“Equations”')});
 await input.waitFor({state:'attached'});
 assert.match(await input.inputValue(),/方程式/);
 await p.getByLabel('原形或原词').selectOption({label:'equations'});
 assert.match(await input.inputValue(),/方程式/);
 await p.getByLabel('原形或原词').selectOption({label:'equation'});
 assert.match(await input.inputValue(),/方程式/);
 await p.evaluate(()=>{pick('equations');pick('deposits')});
 await input.waitFor({state:'attached'});assert.equal(await input.inputValue(),'沉积物');
 await p.evaluate(()=>{
  const other=document.implementation.createHTMLDocument();other.body.innerHTML='<div id="popup"></div>';
  window.other=other;pick('equations',other);
 });
 await p.waitForFunction(()=>other.querySelector('input')?.value.includes('方程式'));
 assert.equal(await input.inputValue(),'沉积物');
 await p.evaluate(()=>window.fail=true);
 await p.getByRole('button',{name:'收藏',exact:true}).click();await p.getByText(/保存失败/).waitFor();
 await p.evaluate(()=>{window.fail=false;const n=document.querySelector('[data-wf-save]');n.click();n.click()});
 await p.getByText(/已收进/).waitFor();
 await p.evaluate(async()=>{await shutdown();await startup({id:'test',rootURI:''});pick('deposits')});
 await p.getByText(/已收进/).waitFor();
 p.once('dialog',d=>d.accept('科研英语'));
 await p.locator('summary').click();await p.getByText('新建词本',{exact:true}).click();
 await p.waitForFunction(()=>window.saved.current===1);
 await p.locator('summary').click();await input.fill('存款');await p.getByRole('button',{name:'收藏',exact:true}).click();await p.getByText(/已收进科研英语/).waitFor();
 await p.evaluate(()=>exportBook(saved.books[1]));
 assert.equal(await p.evaluate(()=>txt),'deposit\t存款\n');
 assert.deepEqual(await p.evaluate(()=>saved.books.map(b=>b.words)),[{legacy:'旧词',deposit:'沉积物'},{deposit:'存款'}]);
 // No rich flag in the 0.1.3 profile. A collapsed preference survives a restart.
 const restart=()=>p.evaluate(async()=>{await shutdown();await startup({id:'test'});pick('Sketch')});
 const collapse=p.getByRole('button',{name:/收起释义/}),expand=p.getByRole('button',{name:/展开释义/});
 await collapse.click();
 await p.waitForFunction(()=>saved.rich===false);
 await restart();await expand.waitFor();
 assert(!await senses.first().isVisible());
 assert.match(await p.locator('.wf-reader').innerText(),/示意图/);
 await p.evaluate(()=>window.fail=true);
 await expand.click();await p.getByText(/显示偏好保存失败/).waitFor();
 assert(await expand.isVisible());
 await p.evaluate(()=>window.fail=false);
 await expand.click();await p.waitForFunction(()=>saved.rich===true);
 await restart();await collapse.waitFor();
 const count=()=>p.evaluate(()=>written);
 const initial=await count();
 await p.getByLabel('收起词卡').click();await p.keyboard.press('Enter');
 assert.equal(await count(),initial);
 // Real key presses in the focused child document, as with a PDF selection.
 await p.evaluate(()=>{
  const frame=document.createElement('iframe');frame.id='pdf';document.body.append(frame);
  frame.contentDocument.body.innerHTML='<p>Sketch</p>';
  frame.contentWindow.focus();pick('Sketch');
 });
 await collapse.waitFor();
 assert.equal(await p.evaluate(()=>document.activeElement.id),'pdf');
 await p.keyboard.press('Shift+Enter');
 await p.evaluate(()=>{
  const child=document.querySelector('#pdf').contentDocument;
  for(const init of [{repeat:true},{isComposing:true}]){
   child.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,...init}));
  }
 });
 assert.equal(await count(),initial);
 await p.keyboard.press('Enter');
 await p.getByText(/已收进科研英语/).waitFor();
 await p.keyboard.press('Enter');
 assert.equal(await count(),initial+1);
 assert.equal(await p.evaluate(()=>saved.books[1].words.sketch),'示意图、草图');
 await p.evaluate(()=>{document.querySelector('#pdf').remove();pick('equations')});
 await collapse.waitFor();
 await p.locator('summary').click();await input.press('Enter');
 await p.locator('#toggle button').first().press('Enter');
 assert.equal(await p.evaluate(()=>hits),2);
 assert.equal(await count(),initial+1);
 await p.locator('summary').click();
 const alternate=await senses.nth(1).textContent();
 await senses.nth(1).click();await p.keyboard.press('Enter');
 await p.getByText(/已收进科研英语/).waitFor();
 assert.equal(await p.evaluate(()=>saved.books[1].words.equation),alternate);
 assert.equal(await count(),initial+2);
 await p.evaluate(()=>{pick('water');pick('flux')});await collapse.waitFor();
 await p.evaluate(()=>document.querySelector('#popup').replaceChildren());
 await p.waitForFunction(()=>shortcuts.size===0);
 await p.keyboard.press('Enter');
 assert.equal(await count(),initial+2);
 console.log('PASS rich default, persisted modes, recovery, PDF frame Enter, selected sense, guards and cleanup');
 await p.evaluate(()=>{for(const s of ['A sentence','', 'a'.repeat(90)])pick(s)});
 assert.equal(await input.count(),0);
 await p.evaluate(()=>{window.original=dictionaryParts.slice();dictionaryParts.fill(()=>'{');buckets.clear();pick('unknown')});
 await p.getByText('词典加载失败').waitFor();
 await p.evaluate(()=>{dictionaryParts.splice(0,dictionaryParts.length,...original);delete window.original;pick('zzlabterm')});
 await p.getByText('词典未收录').waitFor();
 await p.keyboard.press('Enter');assert.equal(await count(),initial+2);
 const result=await p.evaluate(async()=>{
  const words="equations deposits heat transfer two-phase nanofluid convection graphene coefficient pressure analysis data velocity laminar turbulent water adsorption shear entropy enthalpy".split(' ');
  const ms=[];
  for(let i=0;i<100;i++){
   const start=performance.now();pick(words[i%20]);
   while(!document.querySelector('input')&&performance.now()-start<1000)await new Promise(r=>setTimeout(r,1));
   if(!document.querySelector('input')?.value||buckets.size>3)throw Error('failure at '+i);
   ms.push(performance.now()-start);
  }
  ms.sort((a,b)=>a-b);return [ms[50],ms[95],buckets.size];
 });
 const after=await mem();
 await p.evaluate(async()=>{pick('');await shutdown()});
 assert.equal(await p.evaluate(()=>hook),null);
 console.log('100/100 [median,p95,parts]',result,'JS heap bytes',before,first,after,await mem());
 assert.equal(await p.locator('#wordfarm-reader-tools').count(),0);
 await p.evaluate(async()=>{
  await startup({id:'test',rootURI:''});
  onMainWindowLoad({window});
 });
 const tools=p.locator('#wordfarm-reader-tools');
 assert.equal(await tools.count(),1);
 await tools.dispatchEvent('command');
 const panel=p.locator('#wordfarm-reader-tools-panel');
 const field=panel.getByPlaceholder('手动输入一个英文词');
 await field.fill('equations');await field.press('Enter');
 const definition=panel.locator('.wf-reader input');
 await definition.waitFor({state:'attached'});
 // User's saved meaning takes priority over the first dictionary gloss.
 assert.equal(await definition.inputValue(),alternate);
 assert.match(await panel.locator('[aria-label="可选释义"]').innerText(),/方程式/);
 assert.equal(await p.evaluate(()=>shortcuts.size),0);
 assert.equal(await count(),initial+2);
 await p.evaluate(()=>shutdown());
 assert.equal(await panel.count(),0);
 assert.equal(await tools.count(),0);
 assert.equal(await p.evaluate(()=>resources),0);
 const all=await p.evaluate(()=>dictionaryParts.reduce((n,part)=>n+Object.keys(JSON.parse(part())).length,0));
 assert.equal(all,86179);
 console.log('PASS 86179 entries without URL reads, Sketch, narrow menus, siblings, zoom and controls');
 console.log('PASS packaged manifest 7–11, standalone storage, menu lookup and cleanup');
 const txt=await p.evaluate(()=>window.txt);
 const book=require('./web-import.cjs')(txt);
 assert.equal(book.skipped,0);
 assert.equal(book.entries[0].en,'deposit');
 assert.equal(book.entries[0].zh,'存款');

 // Regression: 0.1.5 appended an empty root and attempted to create a
 // cross-compartment observer before starting the lookup.
 await p.evaluate(async()=>{
  await startup({id:'test'});
  window.deny=()=>{throw new DOMException('Blocked by host','SecurityError')};
  window.withoutObserver=(word,partial=false)=>{
   const Original=window.MutationObserver;
   try{
    window.MutationObserver=partial?class extends Original{
     observe(node,opts){super.observe(node,opts);deny()}
    }:class{constructor(){deny()}};
    pick(word);
   }finally{window.MutationObserver=Original}
  };
  withoutObserver('Sketch');
 });
 await collapse.waitFor();
 assert.match(await p.locator('.wf-reader').innerText(),/示意图/);
 assert(await bounds());
 await p.evaluate(()=>withoutObserver('flux',true));await collapse.waitFor();
 await p.keyboard.press('Enter');
 await p.getByText(/已收进科研英语/).waitFor();
 assert.equal(await p.evaluate(()=>saved.books[1].words.flux),'通量');
 await p.evaluate(()=>{withoutObserver('heat');document.querySelector('#popup').replaceChildren()});
 await p.keyboard.press('Enter');
 assert.equal(await p.evaluate(()=>shortcuts.size),0);
 assert.equal(await count(),initial+3);
 // Simulate a reader where registration of all keyboard listeners is denied.
 await p.evaluate(()=>{
  const original=EventTarget.prototype.addEventListener;
  try{
   EventTarget.prototype.addEventListener=function(type,...args){
    if((this===window||this===document)&&type==='keydown')deny();
    return original.call(this,type,...args);
   };
   pick('water');
  }finally{EventTarget.prototype.addEventListener=original}
 });
 await collapse.waitFor();
 const save=p.locator('[data-wf-save]');
 assert.equal(await save.innerText(),'收藏');
 await p.keyboard.press('Enter');assert.equal(await count(),initial+3);
 await save.click();await p.getByText(/已收进科研英语/).waitFor();
 assert.equal(await count(),initial+4);
 // If the host rejects a control, leave plain text and retry in the same card.
 await p.evaluate(()=>{
  const original=document.createElementNS;
  document.createElementNS=function(ns,name,...args){
   if(name==='select'){document.createElementNS=original;deny()}
   return original.call(this,ns,name,...args);
  };
  pick('Sketch');
 });
 await p.getByText('重试词卡').waitFor();
 assert.match(await p.locator('.wf-reader').innerText(),/示意图/);
 await p.getByText('重试词卡').click();await collapse.waitFor();
 await p.evaluate(()=>shutdown());
 assert.equal(await p.evaluate(()=>shortcuts.size),0);
 console.log('PASS observer denied, partial registration, click-only fallback, plain text and retry');

 await p.evaluate(()=>startup({id:'test'}));
 const terms={'Heat  Flux,':'热流密度','heat transfer':'传热','thermal conductivity':'热导率','Nusselt number':'努塞尔数','boundary layer':'边界层','pressure\ndrop':'压降','buoyancy‑driven':'浮力驱动的',microchannel:'微通道',scale:'水垢',fouling:'结垢','fouling resistance':'污垢热阻',deposit:'沉积物',CFD:'计算流体力学','finite volume method':'有限体积法','Boussinesq approximation':'布辛涅斯克近似',convergence:'收敛'};
 await p.evaluate(async()=>{await update(d=>{d.current=0})});
 for(const [term,expected] of Object.entries(terms)){
  await p.evaluate(t=>pick(t),term);
  assert.equal(await input.inputValue(),expected,term);
 }
 await p.evaluate(()=>pick('Heat  Flux,'));
 await p.getByLabel('收藏词本').selectOption({label:'科研英语'});
 await p.waitForFunction(()=>saved.current===1);
 if(process.env.SCREENSHOT)await p.locator('#menu').screenshot({path:'docs/screens/terms.png'});
 await p.locator('summary').click();await input.fill('壁面热流密度');
 await p.locator('[data-wf-save]').click();await p.getByText(/已收进科研英语/).waitFor();
 await p.evaluate(async()=>{await shutdown();await startup({id:'test'});pick('HEAT FLUX')});
 assert.equal(await input.inputValue(),'壁面热流密度');
 assert(await p.locator('[data-wf-save]').isDisabled());
 await p.evaluate(()=>exportBook(saved.books[1]));
 const parsed=require('./web-import.cjs')(await p.evaluate(()=>txt));
 assert.deepEqual(parsed.entries.filter(x=>x.en==='heat flux'),[{en:'heat flux',zh:'壁面热流密度'}]);
 assert.equal(await p.evaluate(()=>saved.books[0].words.legacy),'旧词');
 for(const term of ['unknown research phrase','This is a long sentence about heat.', 'x'.repeat(200),'']){
  await p.evaluate(t=>{document.querySelector('#popup').replaceChildren();pick(t)},term);
  assert.equal(await input.count(),0);
 }
 await p.getByText('手动查词',{exact:true}).click();
 await field.fill('unknown research phrase');await field.press('Enter');
 await definition.fill('自定义科研短语');await panel.locator('[data-wf-save]').click();
 await p.waitForFunction(()=>saved.books[1].words['unknown research phrase']);
 await p.evaluate(async()=>{await shutdown();saved.books[0].words['broken 123']='异常';await startup({id:'test'});pick('Sketch')});
 await p.getByText(/已保护原文件/).waitFor();
 assert.equal(await p.evaluate(()=>saved.books[0].words['broken 123']),'异常');
 await p.evaluate(()=>shutdown());
 console.log('PASS 16 scientific terms, custom phrase, restart, export, unknown selection, invalid storage');
 }finally{await b.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
