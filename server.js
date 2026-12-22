/* لوما: سيرفر Express مع تخزين JSON دائم. كل المنطق والتحقق هنا، والواجهة للعرض فقط. */
const express=require('express'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PASS=process.env.ADMIN_PASS||'admin2026';
const DIR=process.env.DATA_DIR||path.join(__dirname,'data'),F=path.join(DIR,'db.json');
fs.mkdirSync(DIR,{recursive:true});
let db={u:[],p:[],ads:[],log:[],vis:{},seq:1};
try{Object.assign(db,JSON.parse(fs.readFileSync(F,'utf8')))}catch(e){}
/* حفظ دوري آمن (كتابة ملف مؤقت ثم استبداله) */
let dirty=false;
const flush=()=>{if(!dirty)return;dirty=false;fs.writeFileSync(F+'.tmp',JSON.stringify(db));fs.renameSync(F+'.tmp',F)};
setInterval(flush,2000);
['SIGTERM','SIGINT'].forEach(s=>process.on(s,()=>{flush();process.exit(0)}));

const live=[],tokens=new Set(),fails={};   /* البثوث مؤقتة بطبيعتها فلا تُحفظ */
const GIFTS={rocket:['صاروخ',50],crown:['تاج',100],gem:['ماسة',250]};
const LG={rose:['وردة',20],lion:['أسد ذهبي',100],galaxy:['مجرة',300]};
const RISE=200;
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
const today=()=>new Date().toDateString();
const clip=(s,n)=>String(s??'').trim().slice(0,n);
const ID=i=>db.u.find(x=>x.id==i);
const pts=x=>x.v+x.g+x.fl;
const okUser=x=>x&&x.st==='ok';
const log=m=>{db.log.unshift(m);db.log.length=Math.min(db.log.length,30)};
const img=s=>typeof s==='string'&&/^data:image\/jpeg;base64,/.test(s)&&s.length<150e3?s:'';
const newU=(n,h,c,t,owner)=>{const x={id:db.seq++,n,h,cat:c,fl:0,v:0,g:0,vis:0,er:0,bio:'',type:t,st:'ok',img:'',act:0,vm:null,cm:null,owner};db.u.push(x);return x};

/* حالة الزائر: رصيد الهدايا اليومي، من تابع، من صوّت... تُحدَّد بمعرّف المتصفح */
function V(vid){
  const v=db.vis[vid]||(db.vis[vid]={bal:300,day:today(),fol:{},liked:{},voted:{},seen:{},me:null});
  if(v.day!==today()){v.bal=Math.min(v.bal+300,3000);v.day=today();v.voted={};v.seen={}}
  return v}
/* لا نرسل للعامة: المالك، الكود، الإثبات، والحسابات غير المعتمدة */
const pub=(x,full)=>{const{owner,proof,...r}=x;if(!full)delete r.code;r.hasProof=!!proof;return r};
function state(vid,adm,room){
  const v=V(vid),now=Date.now();
  for(let i=live.length-1;i>=0;i--)if(now-live[i].seen>45e3)live.splice(i,1);
  const r=live.find(x=>x.id==room);
  if(r){r.vw[vid]=now;const h=ID(r.u);if(h&&h.owner===vid)r.seen=now}   /* نبضة المشاهد والمضيف */
  return{adm,
    u:db.u.filter(x=>adm||okUser(x)||x.id===v.me).map(x=>pub(x,adm||x.id===v.me)),
    p:db.p.slice(0,100),
    ads:db.ads.filter(a=>adm||a.u===v.me),
    log:db.log.slice(0,10),
    live:live.map(r=>({id:r.id,u:r.u,title:r.title,total:r.total,feed:r.feed.slice(0,12),n:Object.values(r.vw).filter(t=>now-t<2e4).length})),
    me:v.me,bal:v.bal,fol:v.fol,liked:v.liked,voted:v.voted}}

/* ===== أفعال الزوار: النص = رسالة خطأ، الكائن = يُدمج في الرد ===== */
const H={
  view(b,v){const x=ID(b.id);if(okUser(x)&&!v.seen[x.id]){v.seen[x.id]=1;x.vis++}},
  follow(b,v){const x=ID(b.id);if(!okUser(x))return'غير متاح';if(x.id===v.me)return'لا يمكنك متابعة نفسك';
    if(v.fol[x.id]){delete v.fol[x.id];x.fl=Math.max(0,x.fl-1)}else{v.fol[x.id]=1;x.fl++;log('متابعة جديدة: '+x.n)}},
  vote(b,v){const x=ID(b.id);if(!okUser(x))return'غير متاح';if(x.id===v.me)return'لا يمكنك التصويت لنفسك';
    if(v.voted[x.id])return'صوّت له اليوم، عد غداً';v.voted[x.id]=1;x.v++;v.bal+=10;log('تصويت جديد: '+x.n);return{msg:'تم التصويت'}},
  like(b,v){const p=db.p.find(x=>x.id==b.id);if(!p)return'المنشور غير موجود';if(v.liked[p.id])return;v.liked[p.id]=1;p.l++},
  gift(b,v){const x=ID(b.id),g=own(GIFTS,b.k);if(!okUser(x)||!g)return'غير متاح';if(x.id===v.me)return'لا يمكنك إهداء نفسك';
    if(v.bal<g[1])return'الرصيد لا يكفي. صوّت أو عد غداً';v.bal-=g[1];x.g+=g[1];log(`هدية ${g[0]} إلى ${x.n} (+${g[1]})`);return{msg:'أُرسلت هدية '+g[0]}},
  post(b,v,vid){const x=ID(v.me),t=clip(b.t,300);if(!x||x.owner!==vid||x.type!=='c'||x.st!=='ok')return'غير مسموح';if(!t)return'اكتب نصاً';
    db.p.unshift({id:db.seq++,u:x.id,t,l:0});db.p.length=Math.min(db.p.length,300);log('منشور جديد من '+x.n)},
  ask(b){const x=ID(b.id);if(!okUser(x))return'غير متاح';
    const a={id:db.seq++,u:x.id,co:clip(b.co,80),wa:clip(b.wa,20),d:clip(b.d,600),b:clip(b.b,60)};
    if(!a.co||!/^\+?[\d ]{8,}$/.test(a.wa)||!a.d||!a.b)return'أكمل الحقول برقم واتساب صحيح';
    db.ads.unshift(a);db.ads.length=Math.min(db.ads.length,500);return{msg:'تم إرسال الطلب'}},
  joinfan(b,v,vid){if(ID(v.me))return'لديك حساب في هذا المتصفح';const n=clip(b.n,40);if(!n)return'اكتب اسمك';
    const x=newU(n,'','','f',vid);x.bio=clip(b.bio,120);x.img=img(b.img);v.me=x.id;log('عضو جديد: '+n)},
  joinc(b,v,vid){const n=clip(b.n,40),h=clip(b.h,25).toLowerCase();
    if(!n||!/^@[\w.]{2,24}$/.test(h))return'اكتب الاسم ويوزر يبدأ بـ @';
    if(db.u.some(x=>x.h===h||x.type==='c'&&x.n===n))return'الاسم أو اليوزر مسجّل بالفعل';
    const x=newU(n,h,clip(b.c,30),'c',vid);x.st='pending';x.code='LUMA-'+crypto.randomInt(1000,10000);
    x.proof=/^data:image\/jpeg;base64,/.test(b.proof)&&b.proof.length<400e3?b.proof:'';x.img=img(b.img);v.me=x.id;return{msg:'كودك: '+x.code}},
  img(b,v,vid){const x=ID(b.id);if(!x||x.owner!==vid)return'غير مسموح';const i=img(b.img);if(!i)return'صورة غير صالحة';x.img=i},
  /* البث المباشر */
  golive(b,v,vid){const x=ID(v.me);if(!okUser(x)||x.owner!==vid||!(x.type==='c'||pts(x)>=RISE))return'البث للصناع المعتمدين فقط';
    const t=clip(b.title,80);if(!t)return'اكتب عنوان البث';
    for(let i=live.length;i--;)if(live[i].u===x.id)live.splice(i,1);
    live.push({id:db.seq++,u:x.id,title:t,total:0,feed:[],vw:{},seen:Date.now()});log('بث مباشر الآن: '+x.n)},
  endlive(b,v){for(let i=live.length;i--;)if(live[i].u===v.me)live.splice(i,1)},
  lgift(b,v){const r=live.find(x=>x.id==b.room),g=own(LG,b.k);if(!r||!g)return'انتهى البث';const x=ID(r.u);
    if(!okUser(x))return'غير متاح';if(x.id===v.me)return'لا يمكنك إهداء نفسك';if(v.bal<g[1])return'الرصيد لا يكفي. صوّت أو عد غداً';
    v.bal-=g[1];x.g+=g[1];r.total+=g[1];r.feed.unshift({w:ID(v.me)?.n||'زائر',n:g[0],c:g[1]});r.feed.length=Math.min(r.feed.length,30);
    log(`هدية ${g[0]} في بث ${x.n}`);return{msg:'أُرسلت '+g[0]}}
};
const COUNTED=new Set(['follow','vote','like','gift','lgift']);   /* تُحتسب في نشاط الجمهور */
/* ===== أفعال الإدارة ===== */
const AD={
  approve:b=>{const x=ID(b.id);if(x)x.st='ok'},
  tv:b=>{const x=ID(b.id);if(x){x.st='ok';x.vm=!!b.to}},
  tc:b=>{const x=ID(b.id);if(x){x.st='ok';x.cm=!!b.to}},
  ban:b=>{const x=ID(b.id);if(x)x.st=x.st==='ban'?'pending':'ban'},
  del:b=>{db.u=db.u.filter(x=>x.id!=b.id);db.p=db.p.filter(p=>p.u!=b.id);db.ads=db.ads.filter(a=>a.u!=b.id);for(let i=live.length;i--;)if(live[i].u==b.id)live.splice(i,1)},
  edit:b=>{const x=ID(b.id);if(x)for(const k of['v','g','fl','vis','er'])x[k]=Math.max(0,Math.min(1e9,+(b.d||{})[k]||0))},
  img:b=>{const x=ID(b.id),i=img(b.img);if(x&&i)x.img=i},
  proof:b=>({img:(ID(b.id)||{}).proof||''})
};

const app=express();app.set('trust proxy',1);
app.use(express.json({limit:'1mb'}));
app.use(express.static(path.join(__dirname,'public')));
const vidOf=q=>/^[\w-]{12,64}$/.test(q.body.vid||'')?q.body.vid:null;
const isAdm=q=>tokens.has(q.get('x-admin'));
app.post('/api/state',(q,s)=>{const vid=vidOf(q);if(!vid)return s.status(400).json({err:'معرّف غير صالح'});
  s.json({s:state(vid,isAdm(q),q.body.room)})});
app.post('/api/act',(q,s)=>{const vid=vidOf(q),a=q.body.a,f=own(H,a);if(!vid||!f)return s.status(400).json({err:'طلب غير صالح'});
  const v=V(vid),r=f(q.body,v,vid),o={};
  if(typeof r==='string')o.err=r;else{Object.assign(o,r);if(COUNTED.has(a)){const m=ID(v.me);if(m)m.act++}}
  dirty=true;o.s=state(vid,isAdm(q),q.body.room);s.json(o)});
app.post('/api/login',(q,s)=>{const ip=q.ip,f=fails[ip]||{n:0,t:0};if(Date.now()-f.t>6e5)f.n=0;
  if(f.n>=8)return s.status(429).json({err:'محاولات كثيرة، انتظر 10 دقائق'});
  const a=Buffer.from(String(q.body.pass||'')),b=Buffer.from(PASS);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b)){f.n++;f.t=Date.now();fails[ip]=f;return s.status(401).json({err:'كلمة المرور غير صحيحة'})}
  const tk=crypto.randomBytes(24).toString('hex');tokens.add(tk);s.json({tk})});
app.post('/api/admin',(q,s)=>{if(!isAdm(q))return s.status(401).json({err:'سجّل دخول الإدارة'});
  const vid=vidOf(q),f=own(AD,q.body.a);if(!vid||!f)return s.status(400).json({err:'طلب غير صالح'});
  const r=f(q.body);dirty=true;s.json({...(r||{}),s:state(vid,true,0)})});
app.listen(process.env.PORT||3000,()=>console.log('Luma running'));
