// Test the packaged extension against an in-memory GoTrue/PostgREST contract.
// No credentials or integration requests leave this process.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),fs=require('node:fs');
const version=require('../src/manifest.json').version;
const source=execFileSync('unzip',['-p','dist/word-farm-'+version+'.xpi','bootstrap.js'],{encoding:'utf8',maxBuffer:20000000});
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
 try{
 const p=await b.newPage({viewport:{width:650,height:700}});
 p.setDefaultTimeout(6500);
 p.on('pageerror',e=>{throw e});
 await p.route('**/*',r=>r.request().url()==='https://reader.invalid/'?r.fulfill({contentType:'text/html',body:'<style>body{background:#edf5ed}#popup{width:194px}button{font-size:13px}</style><div id="popup"></div><div id="menu_ToolsPopup"></div>'}):r.abort());
 await p.goto('https://reader.invalid/');
 await p.evaluate(()=>{
  window.A='00000000-0000-4000-8000-000000000001';window.B=A.slice(0,-1)+'2';
  window.log=[];window.vault=[];window.unsafe=[];window.calls=0;
  window.saved={version:1,auto:true,current:0,rich:true,books:[{name:'阅读生词',words:{deposit:'存款',sketch:'草图'}}]};
  window.server={[A]:{revision:7,data:[
   {id:'b-one',name:'阅读生词',entries:[{en:'Deposit',zh:'沉积物',extra:'keep'},{en:'a phrase',zh:'短语'}]},
   {id:'b-two',name:'科研英语',entries:[{en:'test',zh:'测试'}]}]}};
  window.PathUtils={join:()=>'',profileDir:'test'};
  window.IOUtils={exists:()=>true,readJSON:()=>structuredClone(saved),writeJSON:(_,d)=>{
   if(window.diskFail)throw Error('full');
   window.saved=structuredClone(d);
  }};
  document.createXULElement=n=>document.createElement(n);
  window.Zotero={getMainWindow:()=>window,getMainWindows:()=>[window],Reader:{
   registerEventListener:(_,fn)=>window.hook=fn,unregisterEventListener:()=>window.hook=null}};
  window.pick=text=>hook({doc:document,params:{annotation:{text}},append:n=>document.querySelector('#popup').append(n)});
  window.Components={interfaces:{},Constructor:function(){return function(host,_,realm,username,password){Object.assign(this,{host,realm,username,password})}}};
  window.Services={obs:{addObserver:o=>window.online=o,removeObserver:()=>window.online=null},
   logins:{findLogins:(h,_,r)=>vault.filter(x=>x.host===h&&x.realm===r),addLoginAsync:x=>vault.push(x),
    removeLogin:x=>vault.splice(vault.indexOf(x),1),modifyLogin:(x,y)=>vault.splice(vault.indexOf(x),1,y)}};
  window.fetch=async(url,o)=>{
   const u=new URL(url),q=u.searchParams,body=o.body&&JSON.parse(o.body);
   const response=(status,d)=>({ok:status<300,status,json:async()=>structuredClone(d)});
   if(u.origin!==cloudOrigin||o.headers.apikey!==publicClient||o.credentials!=='omit'||o.redirect!=='error')unsafe.push('destination');
   log.push(o.method+' '+u.pathname+'?'+q.toString());
   if(window.offline)throw Error('no network');
   if(u.pathname==='/auth/v1/token'){
    if(body.password==='bad')return response(400);
    const id=body.email?(body.email.startsWith('a')?A:B):body.refresh_token.slice(0,36);
    if(window.expired)return response(400);
    return response(200,{user:{id,email:(id===A?'a':'b')+'@example.invalid'},access_token:'test-access-'+id,refresh_token:id+'-test-refresh-'+(++calls),expires_in:3600});
   }
   const id=o.headers.Authorization?.slice(-36);
   if(![A,B].includes(id)||u.pathname!=='/rest/v1/farm_word_data'||(o.method==='POST'?
     body.user_id!==id||body.kind!=='books':q.get('kind')!=='eq.books'||q.get('user_id')!=='eq.'+id))unsafe.push('scope');
   if(window.unauthorized){window.unauthorized=false;return response(401)}
   const row=server[id];
   if(o.method==='GET'){
    if(window.pause){window.pause=false;await new Promise(resolve=>window.release=resolve)}
    return response(200,!row?[]:[q.get('select')==='revision'?{revision:row.revision}:row]);
   }
   if(o.headers.Prefer!=='return=representation'||!Array.isArray(body.data))unsafe.push('write');
   if(o.method==='POST'){
    if(row)return response(409);
    if(body.revision!==0)unsafe.push('revision');
   }else if(o.method==='PATCH'){
    if(window.race){window.race=false;row.revision++;row.data[0].entries.push({en:'mobile',zh:'手机'})}
    if(q.get('revision')!=='eq.'+row.revision)return response(200,[]);
    if(body.revision!==row.revision+1)unsafe.push('revision');
   }else unsafe.push('method');
   server[id]={revision:body.revision,data:structuredClone(body.data)};
   if(window.lost){window.lost=false;throw Error('response lost')}
   return response(200,[{revision:body.revision}]);
  };
 });
 await p.addScriptTag({content:source});
 const state=()=>p.evaluate(()=>({local:saved.books,cloud:server[A],other:server[B],account:saved.active,vault:vault.length}));
 const panel=p.locator('#wordfarm-reader-tools-panel');
 const open=()=>p.evaluate(()=>settings(window));
 const choose=async word=>{await p.evaluate(w=>{document.activeElement?.blur();pick(w)},word);await p.locator('#popup [data-wf-save]').waitFor()};
 const collect=async word=>{
  await choose(word);
  await p.keyboard.press('Enter');await p.locator('#popup').getByText('已收藏',{exact:true}).waitFor();
 };
 const settled=()=>p.waitForFunction(()=>connection&&!connection.running&&cloudMessage.includes('已同步'));
 const sync=()=>p.evaluate(()=>syncCloud());
 await p.evaluate(async()=>{await startup({id:'test'});await library()});
 await choose('Sketch');
 assert.equal(await p.evaluate(()=>log.length),0);
 await open();
 if(process.env.SCREENSHOT)await panel.screenshot({path:'docs/screens/login.png'});
 await panel.getByPlaceholder('词野网页版邮箱').fill('a@example.invalid');
 await panel.getByPlaceholder('词野密码').fill('bad');
 await panel.getByText('登录并开启同步').click();await panel.getByText(/登录失败/).waitFor();
 assert.equal((await state()).account,undefined);
 await panel.getByPlaceholder('词野密码').fill('fixture-only');
 await panel.getByLabel(/合并本机/).check();
 await p.evaluate(()=>window.race=true);
 await panel.getByText('登录并开启同步').click();
 await settled();
 let s=await state();
 assert.equal(s.vault,1);assert.equal(s.cloud.revision,9);
 assert.deepEqual(s.cloud.data[0].entries,[{en:'Deposit',zh:'沉积物',extra:'keep'},{en:'a phrase',zh:'短语'},{en:'mobile',zh:'手机'},{en:'sketch',zh:'草图'}]);
 assert.equal(s.local[0].words.deposit,'存款');
 assert(!/fixture-only|test-refresh|test-access/.test(await p.evaluate(()=>JSON.stringify(saved))));
 if(process.env.SCREENSHOT)await panel.screenshot({path:'docs/screens/sync.png'});
 await panel.getByText('关闭',{exact:true}).click();
 await choose('deposit');assert.equal(await p.locator('#popup input').inputValue(),'沉积物');
 await choose('entropy');await p.getByLabel('收藏词本').selectOption({label:'科研英语'});
 await p.waitForFunction(()=>activeProfile(saved).current===1);
 await p.keyboard.press('Enter');await settled();
 assert.equal((await state()).cloud.data[1].entries.at(-1).en,'entropy');
 await sync();assert.equal(await p.evaluate(()=>log.at(-1).endsWith('select=revision')),true);
 console.log('PASS login, old library merge, safe revision race, preserved gloss, target and automatic Enter upload');
 await p.evaluate(()=>window.offline=true);
 await collect('flux');await sync();
 await p.evaluate(async()=>{await shutdown();await startup({id:'test'})});
 await p.waitForFunction(()=>cloudMessage.includes('自动重试'));
 await collect('velocity');
 await p.evaluate(()=>{window.offline=false;online.observe(null,'','online')});
 await settled();
 assert.deepEqual((await state()).cloud.data[1].entries.slice(-2).map(x=>x.en),['flux','velocity']);
 await p.evaluate(()=>{window.unauthorized=true;window.lost=true});
 await collect('equation');await sync();
 assert.equal(await p.evaluate(()=>pendingCount(activeProfile(saved))),1);
 await sync();
 assert.equal((await state()).cloud.data[1].entries.filter(x=>x.en==='equation').length,1);
 assert.equal(await p.evaluate(()=>pendingCount(activeProfile(saved))),0);
 await collect('convection');
 await p.evaluate(()=>{window.pause=true;window.job=syncCloud()});
 await p.waitForFunction(()=>!!window.release);
 await collect('conduction');
 await p.evaluate(async()=>{release();await job;delete window.release});
 assert.equal(await p.evaluate(()=>pendingCount(activeProfile(saved))),1);
 await sync();
 const last=(await state()).cloud.data[1].entries.slice(-2).map(x=>x.en);
 assert.deepEqual(last,['convection','conduction']);
 console.log('PASS offline restart, vault rotation, network recovery, lost ACK and save during GET');
 await p.evaluate(()=>{server[A].data[1].name='改名';server[A].data.reverse();server[A].revision++});
 await sync();
 assert.equal(await p.evaluate(()=>view(db).books[view(db).current].name),'改名');
 await collect('pressure');
 await p.evaluate(()=>{window.pause=true;window.job=syncCloud()});
 await p.waitForFunction(()=>!!window.release);
 await p.evaluate(async()=>{await logoutCloud();await loginCloud('b@example.invalid','fixture-only',false,true);release();await job});
 await settled();assert.equal((await state()).other,undefined);
 assert.deepEqual(await p.evaluate(()=>view(db).books.map(x=>x.words)),[{}]);
 await collect('water');await sync();
 s=await state();assert.deepEqual(s.other.data[0].entries.map(x=>x.en),['water']);
 await p.evaluate(async()=>{await logoutCloud();await loginCloud('a@example.invalid','fixture-only',true,true)});
 await settled();s=await state();
 assert.equal(s.cloud.data[0].entries.at(-1).en,'pressure');
 assert.equal(s.cloud.data[1].entries.some(w=>w.en==='water'),false);
 assert.equal(s.cloud.data[1].entries.filter(w=>w.en==='sketch').length,1);
 console.log('PASS rename/reorder, logout during GET, isolated accounts, insert and resume');
 if(process.env.WF_WEB_INDEX)await webPull(s.cloud);
 await collect('graphene');
 await p.evaluate(()=>{window.backup=structuredClone(server[A]);server[A].data=[{id:'bad'}]});
 await sync();assert.equal(await p.evaluate(()=>pendingCount(activeProfile(db))),1);
 assert.equal(await p.evaluate(()=>log.at(-1).startsWith('GET ')),true);
 await p.evaluate(()=>{server[A]=structuredClone(backup);server[A].data[0].entries=Array.from({length:5000},()=>({en:'one',zh:'一'}))});
 await sync();assert.match(await p.evaluate(()=>cloudMessage),/容量/);
 await p.evaluate(()=>{server[A]=structuredClone(backup);server[A].data.shift()});
 await sync();assert.match(await p.evaluate(()=>cloudMessage),/删除/);
 await p.evaluate(()=>{server[A]=structuredClone(backup);window.expired=true;window.unauthorized=true});
 await sync();assert.match(await p.evaluate(()=>cloudMessage),/重新登录/);
 assert.equal(await p.evaluate(()=>pendingCount(activeProfile(saved))),1);
 await p.evaluate(async()=>{await logoutCloud();window.expired=false});
 // Session-only accounts cannot reopen their cached books without signing in.
 await collect('interface');
 await p.evaluate(()=>loginCloud('a@example.invalid','fixture-only',true,false));
 await settled();
 s=await state();
 assert.equal(s.vault,0);
 assert.equal(s.cloud.data[1].entries.at(-1).en,'interface');
 assert.equal(s.cloud.data[0].entries.at(-1).en,'graphene');
 await p.evaluate(async()=>{await shutdown();await startup({id:'test'});await library()});
 assert.equal(await p.evaluate(()=>view(db).owner),'');
 assert.equal(await p.evaluate(()=>view(db).books[0].words.interface),'界面');
 await p.evaluate(async()=>{
  delete window.Services.logins;
  await loginCloud('b@example.invalid','fixture-only',false,true);
 });
 await settled();
 assert.equal(await p.evaluate(()=>db.remember),false);
 await p.evaluate(()=>window.diskFail=true);
 await choose('flux');await p.keyboard.press('Enter');
 await p.getByText(/保存失败/).waitFor();
 await p.evaluate(()=>window.diskFail=false);
 await sync();
 assert.deepEqual((await state()).other.data[0].entries.map(x=>x.en),['water']);
 await p.evaluate(async()=>{await logoutCloud();await shutdown()});
 console.log('PASS session-only restart, later local additions, unavailable vault and atomic save failure');
 assert.equal((await state()).vault,0);
 assert.deepEqual(await p.evaluate(()=>unsafe),[]);
 console.log('PASS bad remote data, capacity, deleted destination, expired login, network scope and cleanup');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

// Optional integration with an unmodified word-farm index.html checkout.
async function webPull(row){
 const html=fs.readFileSync(process.env.WF_WEB_INDEX,'utf8');
 const vm=require('node:vm');
 const owner='web-fixture',store=new Map(),label={classList:{contains:()=>false}};
 const ctx={session:{user:{id:owner}},wordProfile:owner,profileEpoch:0,authNeedsLogin:false,recovering:false,quiz:null,
  wordPrefs:{enabled:true,cloudBooks:true,cloudWrong:false},WORD_MAX:5000,structuredClone,
  wordStorage:s=>s,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},$:()=>label,readerActive:()=>false,
  renderBooks(){},token:async()=>'',authExplain:e=>String(e),loadWordData:()=>ctx.books,writeWordData:d=>ctx.books=d,
  books:{books:[],wrong:[{en:'separate',zh:'独立'}]},request:async(url,method)=>{
   assert.equal(method,'GET');return url.includes('kind=in.')?[{kind:'books',revision:row.revision}]:[row];
  }};
 const code=html.match(/function wordEntry\(en,zh\).*?\n/)[0]+html.slice(html.indexOf('let wordCloudNext='),html.indexOf('let lastAttempt='));
 await vm.runInNewContext(code+'\nwordCloudSync(true)',ctx);
 assert.deepEqual(ctx.books.books,row.data);assert.equal(ctx.books.wrong[0].en,'separate');
 console.log('PASS web main wordCloudSync consumes uploaded rows, wrong words preserved');
}
