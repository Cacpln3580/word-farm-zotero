// Supabase project and public client identifier used by word-farm. All data
// requests also need a user session. No admin key, PDF or game save access.
const cloudOrigin='https://dgtybyreugpqamqrzqzp.supabase.co';
const publicClient='sb_publishable_hLStf_NQgfzFvWCs08x_Vg_aQnmRLLQ';
const booksEndpoint='/rest/v1/farm_word_data';
const realm='Word Farm Zotero • books';
const userID=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
const bookKey=en=>en.trim().replace(/\s+/g,' ').toLowerCase();
const activeProfile=d=>d.active?d.accounts[d.active]:d;
const pendingCount=p=>p.books.reduce((n,b)=>n+(b.pending?.length||0),0);
function freshBook(name,words={}){
 const id=globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random();
 return {id:'b-'+id,name,words,pending:Object.keys(words),fresh:true};
}
function checkProfiles(d){
 if(d.active&&(!userID(d.active)||!d.accounts?.[d.active]))throw Error('invalid account');
 for(const [id,p] of Object.entries(d.accounts||{})){
  if(!userID(id)||!Array.isArray(p.books)||!p.books[p.current]||
   new Set(p.books.map(b=>b.id)).size!==p.books.length||
   p.books.some(b=>!b.id||typeof b.id!=='string'||typeof b.name!=='string'||!b.words||
    !Array.isArray(b.pending)||b.pending.some(k=>token(k)!==k||!Object.hasOwn(b.words,k)||typeof b.words[k]!=='string')))throw Error('invalid cache');
 }
}
function view(d){
 const p=activeProfile(d);
 return {owner:d.active||'',books:p.books,current:p.current,auto:d.auto,rich:d.rich};
}
function editView(owner,edit){
 return update(d=>{
  if((d.active||'')!==owner)throw Error('profile changed');
  return edit(activeProfile(d),d);
 }).then(view);
}
// Import only when explicitly requested. Keep the original offline library
// unchanged. A later sign-in must not replay all imported or deleted entries.
function importLocal(d,p){
 // Local books only support appending unique words. Keep a per-book cursor
 // so new offline words added after logging out can be imported later.
 p.imported??=[];
 for(const [i,b] of d.books.entries()){
  const entries=Object.entries(b.words),start=p.imported[i]||0;
  if(entries.length<=start)continue;
  let dest=p.books.find(x=>x.name===b.name);
  if(!dest){dest=freshBook(b.name);p.books.push(dest)}
  for(const [key,zh] of entries.slice(start)){
   if(Object.hasOwn(dest.words,key))continue;
   dest.words[key]=zh;dest.pending.push(key);
  }
  p.imported[i]=entries.length;
  if(i===d.current)p.current=p.books.indexOf(dest);
 }

}
class SyncProblem extends Error{
 constructor(message,retry=false){super(message);this.retry=retry}
}
function validateBooks(books){
 const ids=new Set();
 let count=0;
 if(!Array.isArray(books))throw new SyncProblem('云词书格式异常，已停止写入');
 for(const b of books){
  if(!b||typeof b.id!=='string'||!b.id||ids.has(b.id)||typeof b.name!=='string'||!b.name.trim()||
    !Array.isArray(b.entries)||b.entries.some(w=>!w||typeof w.en!=='string'||typeof w.zh!=='string'||
    !/[a-z]/i.test(w.en)||!/[\u3400-\u9fff]/.test(w.zh)||w.en.length>120||w.zh.length>300)){
   throw new SyncProblem('词书格式异常，请核对词条后重试');
  }
  ids.add(b.id);count+=b.entries.length;
 }
 if(books.length>30||count>5000||JSON.stringify({books,wrong:[]}).length>800000)
  throw new SyncProblem('已达网页词书容量限制，请整理后重试');
}
// Only append queued words to a fresh server snapshot. Keep unknown fields,
// phrases and original spellings intact. Never push the local cache wholesale.
function planBooks(profile,books){
 validateBooks(books);
 const mapped=new Map(),sent=new Map();
 let changed=false,conflicts=0,deleted=false;
 for(const b of profile.books){
  let dest=books.find(x=>x.id===b.id);
  if(!dest&&b.fresh){
   const choices=books.filter(x=>x.name===b.name);
   if(choices.length>1&&b.pending.length)throw new SyncProblem('云端有同名词书，请在网页版改名后重试');
   if(choices.length===1)dest=choices[0];
  }
  if(!dest&&b.pending.length){
   if(!b.fresh){deleted=true;continue}
   dest={id:b.id,name:b.name,entries:[]};books.push(dest);
  }
  if(!dest)continue;
  mapped.set(b.id,dest.id);
  if(!b.pending.length)continue;
  sent.set(b.id,new Set(b.pending));
  const exists=new Map(dest.entries.map(w=>[bookKey(w.en),w.zh]));
  for(const key of b.pending){
   if(exists.has(key)){if(exists.get(key)!==b.words[key])conflicts++;continue}
   dest.entries.push({en:key,zh:b.words[key]});
   exists.set(key,b.words[key]);changed=true;
  }
 }
 validateBooks(books);
 return {books,mapped,sent,changed,conflicts,deleted};
}
// A click can commit locally while GET/PATCH is in flight. Acknowledge only
// keys in this batch, then overlay newer pending entries on the returned cache.
function applyBooks(p,plan,revision){
 const current=p.books[p.current].id;
 const target=plan.mapped.get(current)||current;
 const next=plan.books.map(b=>{
  const words=Object.create(null);
  for(const w of b.entries){
   const k=bookKey(w.en);
   if(token(k)===k&&!Object.hasOwn(words,k))words[k]=w.zh;
  }
  return {id:b.id,name:b.name,words,pending:[]};
 });
 for(const b of p.books){
  const id=plan.mapped.get(b.id)||b.id;
  const dest=next.find(x=>x.id===id);
  if(!dest){
   if(b.fresh||b.pending.length)next.push(b);
   continue;
  }
  for(const key of b.pending){
   if(plan.sent.get(b.id)?.has(key))continue;
   dest.words[key]=b.words[key];
   if(!dest.pending.includes(key))dest.pending.push(key);
  }
 }
 if(!next.length)next.push(freshBook('阅读生词'));
 p.books=next;
 p.current=Math.max(0,next.findIndex(b=>b.id===target));
 p.revision=revision;p.checked=true;
}
let connection=null, cloudMessage='', cloudBusy=false, vaultQueue=Promise.resolve();
function credential(id,value){
 // Zotero's own password manager, isolated by origin, realm and account.
 const op=vaultQueue.then(async()=>{
  const manager=Services.logins;
  const old=manager.findLogins(cloudOrigin,null,realm).find(x=>x.username===id);
  if(value===undefined)return old?.password;
  if(value===null){if(old)manager.removeLogin(old);return}
  const Login=new Components.Constructor('@mozilla.org/login-manager/loginInfo;1',Components.interfaces.nsILoginInfo,'init');
  const entry=new Login(cloudOrigin,null,realm,id,value,'','');
  if(old)manager.modifyLogin(old,entry);
  else if(manager.addLoginAsync)await manager.addLoginAsync(entry);
  else await manager.addLogin(entry);
 });
 vaultQueue=op.catch(()=>{});
 return op;
}
function assertLive(c){
 if(!enabled||connection!==c)throw new SyncProblem('会话已结束');
}
function stopCloud(){
 const c=connection;connection=null;
 if(c){clearTimeout(c.timer);c.cancel?.()}
 cloudMessage='';
}
function announce(c,message){
 if(connection!==c)return;
 cloudMessage=message;
 for(const w of Zotero.getMainWindows()){
  const node=w.document.getElementById(menuID+'-sync');
  if(node)node.textContent=syncLabel();
 }
 for(const ref of visible){
  const root=ref.deref();
  if(!root?.isConnected)continue;
  const node=root.querySelector('[data-wf-state]');
  if(node)node.textContent=node.getAttribute('data-wf-state')+' · '+syncLabel();
 }
}
function syncLabel(){
 if(!db?.active)return '仅本机';
 const n=pendingCount(activeProfile(db));
 return (n?'待传 '+n+' 词 · ':'')+(cloudMessage||'等待同步');
}
async function cloudRequest(c,path,method='GET',body,auth){
 assertLive(c);
 const headers={apikey:publicClient};
 if(auth)headers.Authorization='Bearer '+auth;
 if(body)headers['Content-Type']='application/json';
 if(auth&&body)headers.Prefer='return=representation';
 const Controller=typeof AbortController!=='undefined'?AbortController:Zotero.getMainWindow()?.AbortController;
 const ctrl=Controller?new Controller():null;
 let timer;
 try{
  const task=(async()=>{
   const r=await fetch(cloudOrigin+path,{method,headers,body:body?JSON.stringify(body):undefined,
    credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl?.signal});
   return {code:r.status,data:r.ok?await r.json():null};
  })();
  const result=await Promise.race([task,new Promise((_,reject)=>{
   c.cancel=()=>{ctrl?.abort();reject(new Error('cancelled'))};
   timer=setTimeout(c.cancel,20000);
  })]);
  assertLive(c);
  return result;
 }finally{clearTimeout(timer);c.cancel=null}
}
async function authenticate(c,password){
 const login=!!password;
 const {code,data}=await cloudRequest(c,'/auth/v1/token?grant_type='+(login?'password':'refresh_token'),'POST',login?password:{refresh_token:c.refresh});
 if(code===429||code>=500)throw new SyncProblem('服务繁忙，稍后重试',true);
 if(code!==200||!userID(data?.user?.id)||!data.access_token||!data.refresh_token||c.owner&&c.owner!==data.user.id){
  throw new SyncProblem(login?'登录失败，请检查词野邮箱和密码':'登录已过期，请重新登录');
 }
 assertLive(c);
 c.owner=data.user.id;c.email=data.user.email||password?.email||'';
 c.access=data.access_token;c.refresh=data.refresh_token;
 c.expires=Date.now()+1000*(Number(data.expires_in)||3600);
 if(c.remember){
  try{await credential(c.owner,c.refresh)}
  catch{c.remember=false}
 }
 assertLive(c);
}
function makeConnection(owner,remember){
 stopCloud();
 return connection={owner,remember,delay:5000,last:0};
}
async function loginCloud(email,password,merge,remember){
 if(cloudBusy||!enabled)throw new SyncProblem('请稍后重试');
 cloudBusy=true;
 const c=makeConnection(db?.active||'',remember);
 try{
  await authenticate(c,{email,password});
  await update(d=>{
   assertLive(c);
   if(d.active&&d.active!==c.owner)throw new SyncProblem('请先退出其他账号');
   const accounts=d.accounts??={};
   const p=accounts[c.owner]??={current:0,books:[]};
   p.email=c.email;
   if(merge)importLocal(d,p);
   if(!p.books.length)p.books.push(freshBook('阅读生词'));
   d.active=c.owner;d.remember=c.remember;
  });
  assertLive(c);
  invalidateCards();
  scheduleCloud(0);
 }catch(e){
  if(connection===c){stopCloud();if(c.refresh&&c.remember)await credential(c.owner,null).catch(()=>{});if(db?.active)cloudMessage='请重新登录'}
  throw e;
 }finally{cloudBusy=false}
}
async function logoutCloud(){
 if(cloudBusy)return;
 cloudBusy=true;
 const id=db.active;
 stopCloud();
 try{
  await update(d=>{delete d.active;delete d.remember});
  invalidateCards();
  await credential(id,null).catch(()=>{});
 }finally{cloudBusy=false}
}
async function booksAPI(c,suffix,method,body){
 if(!c.access||c.expires<Date.now()+60000)await authenticate(c);
 let result=await cloudRequest(c,booksEndpoint+suffix,method,body,c.access);
 if(result.code===401){
  await authenticate(c);
  result=await cloudRequest(c,booksEndpoint+suffix,method,body,c.access);
 }
 if(result.code===409)return null;
 if(result.code===429||result.code>=500)throw new SyncProblem('服务繁忙，稍后重试',true);
 if(result.code>=400||!Array.isArray(result.data))throw new SyncProblem('云端拒绝词书请求，请重新登录或检查容量');
 return result.data;
}
async function reconcile(c){
 const filter='?user_id=eq.'+encodeURIComponent(c.owner)+'&kind=eq.books';
 for(let attempt=0;attempt<3;attempt++){
  assertLive(c);
  const snapshot=activeProfile(db);
  const light=attempt===0&&snapshot.checked&&!pendingCount(snapshot);
  const rows=await booksAPI(c,filter+'&select='+(light?'revision':'revision,data'));
  assertLive(c);
  if(!rows||rows.length>1||rows.length&&(!Number.isSafeInteger(rows[0]?.revision)||rows[0].revision<0))
   throw new SyncProblem('云端版本异常，未写入');
  const rev=rows[0]?.revision??null;
  if(light){if(snapshot.revision===rev)return 0;continue}
  if(rev===null&&snapshot.revision!=null)throw new SyncProblem('云端词书记录缺失，请核对账号');
  const plan=planBooks(snapshot,rows.length?rows[0].data:[]);
  let next=rev;
  if(plan.changed){
   next=rev===null?0:rev+1;
   const saved=rev===null
    ?await booksAPI(c,'?select=revision','POST',{user_id:c.owner,kind:'books',revision:next,data:plan.books})
    :await booksAPI(c,filter+'&revision=eq.'+rev+'&select=revision','PATCH',{revision:next,data:plan.books});
   if(!saved?.length)continue;
   if(saved.length!==1||saved[0].revision!==next)throw new SyncProblem('等待重新核对云端版本',true);
  }
  await update(d=>{
   assertLive(c);
   if(d.active!==c.owner)throw new SyncProblem('账号已切换');
   applyBooks(activeProfile(d),plan,next);
  });
  if(plan.deleted)throw new SyncProblem('部分词书已在云端删除，待传词留在本机，请导出备份');
  return plan.conflicts;
 }
 throw new SyncProblem('其他设备正在更新，稍后自动重试',true);
}
function scheduleCloud(ms=1800){
 const c=connection;
 if(!c?.owner||!enabled||db?.active!==c.owner)return;
 if(c.running){c.again=true;return}
 clearTimeout(c.timer);
 c.timer=setTimeout(()=>void syncCloud(c),ms);
}
async function syncCloud(c=connection){
 if(cloudBusy||!enabled||!c||connection!==c||!db?.active||db.active!==c.owner)return;
 if(c.running){c.again=true;return}
 clearTimeout(c.timer);c.running=true;
 let retry=0;
 try{
  announce(c,'同步中…');
  if(!c.refresh){
   if(c.remember)c.refresh=await credential(c.owner).catch(()=>null);
   if(!c.refresh)throw new SyncProblem('请重新登录');
  }
  const conflicts=await reconcile(c);
  assertLive(c);c.last=Date.now();c.delay=5000;
  announce(c,(conflicts?'已同步 · '+conflicts+' 词保留云端原义':'词书已同步')+(!c.remember?' · 仅本次登录':''));
  if(pendingCount(activeProfile(db)))retry=1800;
 }catch(e){
  if(connection!==c)return;
  const problem=e instanceof SyncProblem?e:new SyncProblem('同步中断，本机已保留',true);
  if(problem.retry){retry=c.delay;c.delay=Math.min(300000,c.delay*2)}
  if(/重新登录/.test(problem.message))c.refresh=null;
  announce(c,problem.message+(retry?' · 自动重试':''));
 }finally{
  c.running=false;
  if(connection===c&&(retry||c.again)){scheduleCloud(c.again?1800:retry);c.again=false}
 }
}
const onlineObserver={observe(_subject,_topic,state){if(state==='online')scheduleCloud(0)}};
async function startCloud(){
 const d=await library();
 if(!enabled||!d.active||connection)return;
 makeConnection(d.active,true);scheduleCloud(0);
}

function cloudPanel(win,panel,data){
 const box=el(panel,'div','','border-top:1px solid #d6e3d9;padding-top:8px;margin-top:9px');
 const profile=activeProfile(db);
 const count=db.books.reduce((n,b,i)=>n+Math.max(0,Object.keys(b.words).length-(profile.imported?.[i]||0)),0);
 const heading=el(box,'strong','词野账号 · 词书同步','display:block;font-size:14px');
 const msg=el(box,'div','','overflow-wrap:anywhere;font-size:12px;color:#40664d;margin:4px 0');
 msg.setAttribute('role','status');
 const actions=line(box);
 const error=el(box,'div','','color:#994422;font-size:12px');
 const run=async(btn,fn)=>{
  if(cloudBusy||!panel.isConnected)return;
  btn.disabled=true;error.textContent='';
  try{await fn();await settings(win)}
  catch(e){error.textContent=e instanceof SyncProblem?e.message:'操作未完成，请检查网络或本机存储后重试'}
  finally{btn.disabled=false}
 };
 if(data.owner){
  heading.textContent=profile.email||'词野账号';
  msg.id=menuID+'-sync';msg.textContent=syncLabel();
  button(actions,'立即同步',()=>{if(connection)void syncCloud();else error.textContent='请先重新登录'});
  button(actions,'退出账号',e=>run(e.currentTarget,logoutCloud));
  if(count){
   button(box,'合并本机 '+count+' 词',e=>run(e.currentTarget,async()=>{
    await editView(data.owner,(p,d)=>importLocal(d,p));scheduleCloud(0);
   }));
  }
  el(box,'small','网页版请开启「自定义词书云同步」。云端已有同词时保留原义。退出后待传词仍留在此账号。','display:block;white-space:normal');
  if(connection?.refresh&&!/重新登录/.test(cloudMessage))return;
 }
 const form=el(box,'div','','display:grid;gap:6px;margin-top:6px');
 const style='display:block;width:100%;padding:6px 8px;border:1px solid #b0cdbd;border-radius:6px;background:white';
 const email=el(form,'input','',style),pass=el(form,'input','',style);
 email.type='email';email.placeholder='词野网页版邮箱';email.value=profile.email||'';
 if(data.owner)email.readOnly=true;
 pass.type='password';pass.placeholder='词野密码';pass.autocomplete='off';
 function checkbox(text,on){
  const row=el(form,'label','','display:flex;align-items:center;gap:4px;font-size:12px');
  const check=el(row,'input');check.type='checkbox';check.checked=on;
  el(row,'span',text);return check;
 }
 const remember=checkbox('记住登录（Zotero 凭据库，仅存刷新令牌）',true);
 const merge=!data.owner&&count?checkbox('合并本机收藏（共 '+count+' 词，已合并的跳过）',false):null;
 el(form,'small','开启后仅同步自定义词书。所收藏的单词和释义会上传至词野，论文与未收藏的查询不会上传。','white-space:normal');
 const submit=button(form,'登录并开启同步',e=>{
  if(!email.value.trim()||!pass.value){error.textContent='请输入词野邮箱和密码';return}
  void run(e.currentTarget,()=>{
   const password=pass.value;pass.value='';
   return loginCloud(email.value.trim(),password,!!merge?.checked,remember.checked);
  });
 });
 submit.style.cssText+=';background:#296348;color:white;padding:6px';
 pass.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}};
}
