{
// ================= helpers
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseK=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>dkey(new Date());
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
const mmss=s=>Math.floor(s/60)+':'+pad(Math.floor(s%60));
const clone=o=>JSON.parse(JSON.stringify(o));
const r5=(n,s)=>Math.round(n/s)*s;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const DAYN=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const wd=d=>(d.getDay()+6)%7;
function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),2600)}
function md(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split('\n').map(l=>/^\s*[-•*]\s+/.test(l)?'<li>'+l.replace(/^\s*[-•*]\s+/,'')+'</li>':l).join('\n').replace(/(<li>.*<\/li>\n?)+/g,m=>'<ul>'+m.replace(/\n/g,'')+'</ul>').replace(/\n/g,'<br>')}

// ================= state
const DSET={unit:'kg',voice:true,zvoice:false,goal:4,rest:60,tempo:3};
let S={set:Object.assign({},DSET),R:{},W:{},X:{},M:{},D:{},prof:null,sched:{},chat:[],CI:{},P:{}};
let active=null,db=null,uid=null,assets=null,dict=null,tts=null,sample=null,detId=null,editX=null,view='today',C=null;
const LS='physio.v3';
try{const s=JSON.parse(localStorage.getItem(LS)||localStorage.getItem('physio.v2')||'null');if(s){S=Object.assign(S,s);S.set=Object.assign({},DSET,s.set||{});S.D=S.D||{};S.sched=S.sched||{};S.chat=S.chat||[];S.CI=S.CI||{};S.P=S.P||{}}active=JSON.parse(localStorage.getItem(LS+'.active')||localStorage.getItem('physio.v2.active')||'null')}catch(e){}
function migrateV1(logs,plan){for(const [k,l] of Object.entries(logs||{})){const id='v1'+k.replace(/-/g,'');if(S.W[id])continue;const t=parseK(k).getTime()+12*36e5;
 S.W[id]={id,name:'Physio session',date:k,start:t,end:t+(l.mins||10)*6e4,items:(l.done||[]).map(d=>({ex:d.id,rest:S.set.rest,sets:[{t:'n',kg:'',reps:d.reps,secs:'',done:true}]})),pain:l.pain??null,effort:l.effort??null,note:l.note||''}}
 for(const c of (plan&&plan.custom)||[])if(!S.X[c.id])S.X[c.id]={id:c.id,n:c.name,r:'Knee & thigh',eq:'None',t:c.type==='hold'?'h':'r',p:(c.a||'stand')+'>'+(c.b||'squat'),d:[c.sets||3,c.reps||10,c.hold||0],m:'',f:'My exercise',c:[],s:c.steps||[],custom:1,fl:''};
 for(const [id,v] of Object.entries((plan&&plan.videos)||{})){S.M[id]=S.M[id]||{};if(!S.M[id].vid)S.M[id].vid=v.asset?{a:v.asset}:{l:1}}}
try{const o=JSON.parse(localStorage.getItem('physio.v1')||'null');if(o&&!S.migrated){migrateV1(o.logs,o.plan);S.migrated=1}}catch(e){}
const ex=id=>LIB.find(e=>e.id===id)||S.X[id]||{id,n:'Removed exercise',r:'',eq:'None',t:'r',p:'stand>stand',d:[3,10,0],m:'',f:'',c:[],s:[],fl:''};
const allEx=()=>LIB.concat(Object.values(S.X));
const day=k=>{k=k||today();return S.D[k]||(S.D[k]={food:[],water:0,steps:0,weight:null})};

function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(S));localStorage.setItem(LS+'.active',JSON.stringify(active))}catch(e){}}
const PFX={R:'r-',W:'w-',X:'x-',M:'m-',D:'d-',CI:'c-'},ONE={set:'settings',prof:'profile',sched:'sched',chat:'chat'},BACK={'r-':'R','w-':'W','x-':'X','m-':'M','d-':'D','c-':'CI'},busy={},again={};
function put(kind,id){saveLocal();if(kind==='P')return;if(db)write(ONE[kind]||PFX[kind]+id)}
function valOf(key){if(key==='settings')return S.set;if(key==='profile')return S.prof;if(key==='sched')return {s:S.sched};if(key==='chat')return {m:S.chat.slice(-40)};const m=BACK[key.slice(0,2)];return m?S[m][key.slice(2)]:null}
async function write(key){if(busy[key]){again[key]=1;return}busy[key]=1;try{const v=valOf(key),ref=db.collection('data/users/'+uid).doc(key);if(v==null)await ref.delete();else await ref.set(clone(v))}catch(e){}busy[key]=0;if(again[key]){again[key]=0;write(key)}}

// ================= profile, targets and safety
const hasGoal=(p,g)=>!!p&&(p.goals&&p.goals.length?p.goals:[p.goal]).includes(g);
const goalTxt=p=>(p.goals&&p.goals.length?p.goals:[p.goal]).filter(Boolean).map(g=>(GOALS.find(x=>x[0]===g)||[,g])[1]).join(' + ');
const GOALS=[['lose','Lose weight'],['muscle','Build muscle and strength'],['rehab','Recover from pain or injury'],['fit','Get fitter and healthier'],['mobility','Move better, less stiffness']];
const LEVELS=[['new','New to exercise'],['some','Some experience'],['reg','Train regularly']];
const ACTS=[['sit','Mostly sitting'],['light','On my feet some of the day'],['mod','Active job or lifestyle'],['very','Very physical work']];
const PLACES=[['home','Home'],['gym','Gym'],['outdoor','Outdoors or park'],['mix','A mix']];
const MED=[['heart','Heart condition or chest pain on exertion'],['dizzy','Dizziness or fainting'],['bp','High blood pressure'],['diab','Diabetes'],['preg','Pregnant or gave birth in the last year'],['surg','Surgery in the last 6 months'],['bone','Osteoporosis or a recent fracture'],['other','Another condition a doctor is treating']];
const EQUIP=EQ.filter(x=>!['None','Wall','Chair','Towel','Step'].includes(x));
const GYMEQ=['Resistance band','Dumbbell','Kettlebell','Barbell','Machine','Cable','Bench','Bike','Foam roller','Ball','Ankle weight'];
const PAINL=[[0,'No pain'],[3,'Mild'],[5,'Moderate'],[8,'Severe']];
const prof=()=>S.prof;
function hasEq(eq){const p=prof();if(!p||!p.equip)return true;return ['None','Wall','Chair','Towel','Step'].includes(eq)||p.equip.includes(eq)}
function painAreas(p){p=p||prof();return p&&p.pain?Object.entries(p.pain).filter(([,v])=>v>=3).map(([k])=>k):[]}
const AVOID={'Knee & thigh':['squat','lunge','splitsq','legext','jacks','highknee','burpee','skip','buttkick','mtnclimb','stairs'],'Core & lower back':['deadlift','squat','backext','burpee','kbswing','mtnclimb','inchworm'],'Shoulder':['ohp','bench','latraise','pullup','burpee','pushup','shadowbox','mtnclimb'],'Ankle & foot':['skip','jacks','highknee','burpee','buttkick','lunge','splitsq','stairs'],'Hip & glutes':['splitsq','lunge','kbswing'],'Neck':['shadowbox','burpee'],'Elbow & wrist':['pushup','plank','burpee','mtnclimb','farmer','bench'],'Upper back':['deadlift','pullup'],'Chest':['bench','pushup'],'Arms':[]};
const HIGH=['burpee','mtnclimb','skip','jacks','highknee','kbswing','shadowbox'];
function avoidSet(p){p=p||prof();const a=new Set();if(!p)return a;painAreas(p).forEach(r=>(AVOID[r]||[]).forEach(x=>a.add(x)));if((p.med||[]).some(m=>['heart','dizzy','bp','preg','surg'].includes(m)))HIGH.forEach(x=>a.add(x));if(p.level==='new')['deadlift','squat','bench','hipthrust'].forEach(x=>a.add(x));return a}
function bmi(p){return p&&p.w&&p.h?p.w/((p.h/100)**2):null}
function targets(p){p=p||prof();if(!p||!p.w||!p.h||!p.age)return null;const b=bmi(p);
 const bmr=10*p.w+6.25*p.h-5*p.age+(p.sex==='m'?5:-161),tdee=bmr*({sit:1.2,light:1.375,mod:1.55,very:1.725}[p.act]||1.375);
 const floor=p.sex==='m'?1500:1200;let kcal=tdee,rate=0;
 if(p.goal==='lose'&&b>=18.5&&p.age>=18){kcal=Math.max(floor,tdee-(b>=30?600:500));rate=b>=30?0.75:b<25?0.25:0.5}else if(p.goal==='muscle')kcal=tdee+250;
 const refW=b>30?25*(p.h/100)**2:p.w,gk={lose:1.6,muscle:1.8,rehab:1.4,fit:1.2,mobility:1.0}[p.goal]||1.2;
 const t={kcal:r5(kcal,50),protein:r5(refW*gk,5),water:r5(p.w*35,250),steps:p.goal==='rehab'?6000:p.goal==='lose'?(b>=35?7000:9000):8000,sleep:'7 to 9 h',bmr:Math.round(bmr),tdee:Math.round(tdee),rate,bmi:b};
 if(rate&&p.tw&&p.tw<p.w)t.weeks=Math.ceil((p.w-p.tw)/rate);
 Object.assign(t,p.tgt||{});return t}
function warnings(p){p=p||prof();const w=[];if(!p)return w;const b=bmi(p);
 if((p.med||[]).length)w.push("You ticked a health condition. Get your doctor's OK before harder exercise, and keep effort moderate until then.");
 if(Object.values(p.pain||{}).some(v=>v>=8))w.push('Severe pain: see a physio or doctor before training that area. Gentle movement only.');
 if(p.goal==='lose'&&b&&b<18.5)w.push('Your BMI is below 18.5, so the plan keeps calories at maintenance. Talk to a doctor before trying to lose weight.');
 if(p.goal==='lose'&&p.age&&p.age<18)w.push('Under 18: no calorie deficit. The plan focuses on activity and good food.');
 return w}
const PFIELDS=[['name','Name'],['age','Age'],['sex','Sex'],['h','Height'],['w','Weight'],['goal','Goal'],['level','Experience'],['act','Daily activity'],['place','Where you train'],['days','Days a week'],['diet','Diet type'],['painset','Pain and injuries'],['medset','Health check'],['sleep','Sleep']];
function completeness(p){if(!p)return {pct:0,miss:PFIELDS.map(f=>f[1])};const miss=PFIELDS.filter(([k])=>p[k]==null||p[k]==='').map(f=>f[1]);return {pct:Math.round((PFIELDS.length-miss.length)/PFIELDS.length*100),miss}}

// ================= recommendations
function score(e){const p=prof();let s=TOP.has(e.id)?3:0;if(!p)return s;
 (e.c||[]).forEach(c=>{if((p.conds||[]).includes(c))s+=4});if(painAreas().includes(e.r)&&cats(e).has('physio'))s+=3;
 if(!hasEq(e.eq))s-=20;if(avoidSet().has(e.id))s-=15;const c=cats(e);
 if(c.has('gym')&&hasGoal(p,'muscle'))s+=2;if(c.has('cardio')&&hasGoal(p,'lose'))s+=2;if(c.has('physio')&&hasGoal(p,'rehab'))s+=2;if(c.has('cool')&&hasGoal(p,'mobility'))s+=2;return s}
function reasons(e){const p=prof(),r=[];if(TOP.has(e.id))r.push(['good','Best pick']);if(!p)return r;
 const m=(e.c||[]).filter(c=>(p.conds||[]).includes(c));if(m.length)r.push(['good','For '+m[0]]);else if(painAreas().includes(e.r)&&cats(e).has('physio'))r.push(['good','For your '+e.r.toLowerCase()+' pain']);
 if(!hasEq(e.eq))r.push(['warn','Needs '+e.eq.toLowerCase()]);if(avoidSet().has(e.id))r.push(['warn','Check with your physio first']);return r}

// ================= plan generator (rule-based, from sports-medicine norms)
const POOL={squat:['goblet','legpress','bwsquat','sit','minisq','wall'],hinge:['rdl','kbswing','hipthrust','bridge','slbridge'],push:['dbpress','pushup','wallpu','bench'],pull:['row','latpd','dbrow','pullap','scapsq'],lunge:['stepup','splitsq','lunge','sls'],shoulder:['ohp','scap','latraise','wallang'],core:['plank','deadbug','bird','splank','curlup'],cardio:['brisk','cycle','treadinc','bike','swim','rower','stairs','walk'],finisher:['kbswing','jacks','highknee','stairs','marchw'],arms:['curl','hammer','pushd'],ham:['legcurl','hscurl','slbridge'],calf:['calf'],warm:['marchw','armcirc','legswing','wgs','hipcirc','catcow','anklecirc','shroll'],cool:['hsstr','hipflex','pecst','xbody','child','breath','calfstr']};
const SPREAD={1:[0],2:[0,3],3:[0,2,4],4:[0,1,3,4],5:[0,1,2,4,5],6:[0,1,2,3,4,5],7:[0,1,2,3,4,5,6]};
function genPlan(p){const avoid=avoidSet(p),used=new Set();const ok=id=>{const e=ex(id);return e.n!=='Removed exercise'&&hasEqP(p,e.eq)&&!avoid.has(id)};
 function hasEqP(p,eq){return ['None','Wall','Chair','Towel','Step'].includes(eq)||(p.equip||[]).includes(eq)}
 const pick=(slot,uniq=true)=>{const id=POOL[slot].find(x=>ok(x)&&(!uniq||!used.has(x)))||POOL[slot].find(ok);if(id)used.add(id);return id};
 const n=Math.max(1,Math.min(7,+p.days||3)),mins=+p.mins||40,newb=p.level==='new';
 const dose={lose:[3,12],muscle:[newb?3:4,newb?10:8],fit:[3,10],rehab:[2,12],mobility:[2,10]}[p.goal]||[3,10];if(newb&&p.goal!=='muscle')dose[0]=2;if(p.goal!=='muscle'&&hasGoal(p,'muscle')&&!newb)dose[0]=Math.max(dose[0],3);
 const item=(id,sec,o)=>{if(!id)return null;const e=ex(id);let sets=e.d[0],reps=e.d[1],secs=e.d[2];if(sec==='main'&&e.t==='r'){sets=dose[0];reps=dose[1]}if(sec==='main'&&e.t==='h')sets=Math.max(2,dose[0]);if(o)({sets=sets,reps=reps,secs=secs}=Object.assign({sets,reps,secs},o));return {ex:id,sec,rest:sec==='main'?(p.goal==='muscle'?90:60):20,sets:[...Array(sets)].map(()=>({t:'n',kg:'',reps:e.t==='t'?1:reps,secs:e.t==='r'?'':secs}))}};
 const warm=()=>{used.clear();used.add('marchw');const w=['marchw',pick('warm'),pick('warm'),pick('warm')].filter(Boolean);return w.map(id=>item(id,'warm',id==='marchw'?{sets:1,secs:90}:{sets:1}))};
 const cool=()=>[pick('cool'),pick('cool'),hasGoal(p,'mobility')&&p.goal!=='mobility'&&pick('cool')].filter(Boolean).map(id=>item(id,'cool',{sets:1,reps:2,secs:30}));
 const rehabItems=(k)=>{const areas=painAreas(p),out=[];areas.forEach(r=>{LIB.filter(e=>e.r===r&&cats(e).has('physio')&&ok(e.id)).map(e=>[e,score(e)+((e.c||[]).some(c=>(p.conds||[]).includes(c))?4:0)+(TOP.has(e.id)?3:0)]).sort((a,b)=>b[1]-a[1]).slice(0,k).forEach(([e])=>{if(!used.has(e.id)){used.add(e.id);out.push(item(e.id,'rehab'))}})});
  (p.conds||[]).forEach(c=>{if(out.length>=k*2)return;const e=LIB.find(e=>(e.c||[]).includes(c)&&cats(e).has('physio')&&ok(e.id)&&!used.has(e.id)&&TOP.has(e.id))||LIB.find(e=>(e.c||[]).includes(c)&&cats(e).has('physio')&&ok(e.id)&&!used.has(e.id));if(e){used.add(e.id);out.push(item(e.id,'rehab'))}});return out};
 const R=[];const mk=(ph,slots,extra)=>{const items=[...warm(),...rehabItems(hasGoal(p,'rehab')?2:1),...slots.map(s=>item(pick(s),'main')).filter(Boolean),...(extra||[]),...cool()].filter(Boolean);return {key:nid(),ph,items}};
 const cardio=()=>{used.clear();used.add('marchw');const id=pick('cardio');const items=[item('marchw','warm',{sets:1,secs:120}),item(id,'main',{sets:1,secs:Math.max(15,mins-10)*60}),...cool()].filter(Boolean);return {key:nid(),ph:'Cardio, '+(mins-10)+' min '+ex(id).n.toLowerCase(),items}};
 let order=[];
 if(p.goal==='lose'||p.goal==='fit'){const A=mk('Full body A',['squat','push','hinge','pull','core'],p.goal==='lose'?[item(pick('finisher'),'main',{sets:3,secs:30,reps:15})]:[]),B=mk('Full body B',['lunge','shoulder','hinge','pull','core'],p.goal==='lose'?[item(pick('finisher'),'main',{sets:3,secs:30,reps:15})]:[]),K=cardio();R.push(A,B,K);
  let si=0;order=[...Array(n)].map((_,i)=>i%2===0?(si++%2?B:A):K);if(n===2)order=[A,B]}
 else if(p.goal==='muscle'){const fin=()=>hasGoal(p,'lose')?[item(pick('finisher'),'main',{sets:3,secs:30,reps:15})]:[];if(n>=4){const U=mk('Upper',['push','pull','shoulder','push','pull','arms'],fin()),L=mk('Lower',['squat','hinge','lunge','ham','calf','core'],fin());R.push(U,L);order=[...Array(n)].map((_,i)=>i%2?L:U)}else{const A=mk('Full body A',['squat','push','hinge','pull','core'],fin()),B=mk('Full body B',['lunge','shoulder','hinge','pull','arms'],fin());R.push(A,B);order=[...Array(n)].map((_,i)=>i%2?B:A)}}
 else if(p.goal==='rehab'){used.clear();const items=[...warm(),...rehabItems(3),...cool()].filter(Boolean);const X={key:nid(),ph:'Rehab exercises',items};const K=cardio();R.push(X,K);order=[...Array(n)].map((_,i)=>i%3===2?K:X)}
 else{used.clear();const items=[...['marchw','catcow','wgs','legswing','armcirc','torso'].filter(ok).map(id=>item(id,'warm',{sets:1})),...['hsstr','hipflex','pecst','child','calfstr','breath'].filter(ok).map(id=>item(id,'cool',{sets:1,reps:2,secs:30}))].filter(Boolean);const X={key:nid(),ph:'Mobility flow',items};const K=cardio();R.push(X,K);order=[...Array(n)].map((_,i)=>i%2?K:X)}
 const sched={};for(let i=0;i<7;i++)sched[i]='walk';(SPREAD[n]||SPREAD[3]).forEach((d,i)=>sched[d]=order[i]?order[i].key:'walk');if(n<7)sched[6]='rest';
 return {routines:R.filter(r=>Object.values(sched).includes(r.key)),sched}}

// ================= meal planner (Indian home food, seeded so a day's plan stays put)
function rng(seed){let s=(seed%2147483646)+1;return ()=>(s=s*16807%2147483647)/2147483647}
const ALG={peanut:['chikki','pbtoast'],nut:['nuts','chikki','pbtoast'],egg:['omelette','eggs','ecurry','ebhurji'],gluten:['roti','paratha','pbtoast','dalia','upma','khakhra','pbhurji'],dairy:['upma','paratha','pbhurji','ovoats','dalia','pshake','hcurd','palak','ptikka','curd','raita','chaas','ychoc','lassi','cocoa','chai','gpaneer','whey','pulao'],soy:['tofu','soya'],fish:['fish']};
ALG.milk=ALG.dairy;ALG.lactose=ALG.dairy;ALG.wheat=ALG.gluten;ALG.peanuts=ALG.peanut;ALG.nuts=ALG.nut;ALG.eggs=ALG.egg;
function foodOk(f,p){p=p||prof()||{};if(!dietOk(f,p.diet||'nonveg'))return false;const al=(p.allergy||'').toLowerCase();if(al){for(const [k,ids] of Object.entries(ALG))if(al.includes(k)&&ids.includes(f.id))return false;for(const w of al.split(/[ ,;]+/).filter(w=>w.length>3))if(f.n.toLowerCase().includes(w))return false}return true}
const SLOTS=[['b','Breakfast',.25],['l','Lunch',.35],['s','Snack',.1],['d','Dinner',.3]];
function mealPlan(k){const t=targets()||{kcal:1800,protein:70};const d=day(k),ms=d.ms||{},F=FOODS.filter(f=>foodOk(f));const by=r=>F.filter(f=>f.role===r);const out={};
 for(const [sl,,sh] of SLOTS){const R=rng(parseInt(k.replace(/-/g,''))*7+sl.charCodeAt(0)*31+(ms[sl]||0)*97+t.kcal);const kt=t.kcal*sh,pt=t.protein*sh;let best=null;
  for(let i=0;i<60;i++){const pk=a=>a.length?a[Math.floor(R()*a.length)]:null;let c=[];
   if(sl==='b'){c=[pk(by('bmain'))];if(R()<.6)c.push(pk(by('side').filter(f=>['eggs','hcurd','curd'].includes(f.id))))}
   else if(sl==='s'){c=[pk(by('snack'))];if(R()<.3)c.push(pk(by('snack')))}
   else{if(R()<.25&&by('meal').length)c=[pk(by('meal'))];else c=[pk(by('grain').filter(f=>sl==='l'||f.id!=='rice')),pk(by('main')),pk(by('side'))]}
   c=c.filter(Boolean);if(!c.length)continue;if(new Set(c.map(f=>f.id)).size<c.length)continue;const kc=c.reduce((a,f)=>a+f.kcal,0),pr=c.reduce((a,f)=>a+f.p,0);const sc=Math.abs(kc-kt)+6*Math.max(0,pt-pr);if(!best||sc<best.sc)best={sc,c}}
  out[sl]=best?best.c:[]}
 return out}

// ================= drawing
function figure(p,col,w,op){return '<g fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+(op?' opacity="'+op+'"':'')+'>'+[[1,4],[1,2,3],[4,5,6,7]].map(ix=>'<polyline points="'+ix.map(i=>p[i][0].toFixed(1)+','+p[i][1].toFixed(1)).join(' ')+'"/>').join('')+'<circle cx="'+p[0][0].toFixed(1)+'" cy="'+p[0][1].toFixed(1)+'" r="'+(w*1.35)+'" fill="'+col+'" stroke="none"/></g>'}
const lerp=(A,B,t)=>A.map((q,i)=>[q[0]+(B[i][0]-q[0])*t,q[1]+(B[i][1]-q[1])*t]);
const floor=c=>'<line x1="0" y1="131" x2="200" y2="131" stroke="'+c+'" stroke-opacity=".25" stroke-width="2"/>';
const poses=e=>{const [a,b]=(e.p||'stand>stand').split('>');return [P[a]||P.stand,P[b]||P[a]||P.stand]};
const RMO=matchMedia('(prefers-reduced-motion: reduce)');
function movingFig(A,B,col,w,hold){const same=JSON.stringify(A)===JSON.stringify(B);if(same)return figure(B,col,w);
 const kt=hold?'0;.3;.7;.85;1':'0;.4;.5;.9;1',ks=Array(4).fill('.45 0 .55 1').join(';'),dur=hold?'3.4s':'2.4s',an=(attr,a,b)=>'<animate attributeName="'+attr+'" values="'+[a,b,b,a,a].join(';')+'" keyTimes="'+kt+'" calcMode="spline" keySplines="'+ks+'" dur="'+dur+'" repeatCount="indefinite"/>';
 const pts=(p,ix)=>ix.map(i=>p[i][0].toFixed(1)+','+p[i][1].toFixed(1)).join(' ');
 return '<g fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round">'+[[1,4],[1,2,3],[4,5,6,7]].map(ix=>'<polyline points="'+pts(A,ix)+'">'+an('points',pts(A,ix),pts(B,ix))+'</polyline>').join('')+
 '<circle cx="'+A[0][0].toFixed(1)+'" cy="'+A[0][1].toFixed(1)+'" r="'+(w*1.35)+'" fill="'+col+'" stroke="none">'+an('cx',A[0][0].toFixed(1),B[0][0].toFixed(1))+an('cy',A[0][1].toFixed(1),B[0][1].toFixed(1))+'</circle></g>'}
function thumb(e){const [A,B]=poses(e);if(RMO.matches)return '<svg viewBox="0 0 200 140" aria-hidden="true">'+floor('currentColor')+figure(A,'var(--mute)',6,.35)+figure(B,'var(--ink)',6)+'</svg>';
 return '<svg viewBox="0 0 200 140" class="th" aria-hidden="true">'+floor('currentColor')+movingFig(A,B,'var(--ink)',6,e.t==='h')+'</svg>'}
// pause stick-figure loops that are off screen
const thIO='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(x=>{try{x.isIntersecting?x.target.unpauseAnimations():x.target.pauseAnimations()}catch(_){}}),{rootMargin:'100px'}):null;
if(thIO)new MutationObserver(()=>{document.querySelectorAll('svg.th:not([data-io])').forEach(v=>{v.dataset.io=1;thIO.observe(v)})}).observe(document.body,{childList:true,subtree:true});
const ease=t=>t<.5?2*t*t:1-((-2*t+2)**2)/2;
function ring(val,max,label,unit,col){col=col||'var(--acc)';const pc=max?Math.min(1,val/max):0;return '<div class="ring"><div class="rg" style="background:conic-gradient('+col+' '+(pc*360)+'deg,var(--line) 0)"><div><b>'+esc(Math.round(val).toLocaleString())+'</b><span>/ '+esc(Math.round(max).toLocaleString())+'</span></div></div><span>'+esc(label)+(unit?' ('+unit+')':'')+'</span></div>'}

// ================= media (cloud assets when available, otherwise this phone)
const urls={};
function idb(){return new Promise((res,rej)=>{try{const q=indexedDB.open('physio-vid',1);q.onupgradeneeded=()=>q.result.createObjectStore('v');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}catch(e){rej(e)}})}
async function idbDo(mode,fn){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('v',mode),q=fn(t.objectStore('v'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})}
const mkey=(exId,aud)=>aud?'a:'+aud:exId;
function murl(ref,key){if(!ref)return null;if(ref.a)return '/_blob/'+encodeURIComponent(ref.a);return urls[key]||null}
async function storeFile(file,key){if(assets&&file.size<=32*1024*1024){try{const r=await assets.upload(file);return {a:r.id}}catch(e){}}
 await idbDo('readwrite',st=>st.put(file,key));if(urls[key])URL.revokeObjectURL(urls[key]);urls[key]=URL.createObjectURL(file);return {l:1}}
async function loadLocalMedia(){for(const [id,m] of Object.entries(S.M)){const keys=[];if(m.vid&&m.vid.l)keys.push(mkey(id));(m.aud||[]).forEach(a=>a.l&&keys.push(mkey(id,a.id)));
 for(const k of keys)if(!urls[k]){try{const b=await idbDo('readonly',st=>st.get(k));if(b)urls[k]=URL.createObjectURL(b)}catch(e){}}}if(detId&&$('#sDet').classList.contains('on'))renderDet()}
function dropLocal(key){idbDo('readwrite',st=>st.delete(key)).catch(()=>{});if(urls[key]){URL.revokeObjectURL(urls[key]);delete urls[key]}}

// ================= voice + sound
function speakNow(t){try{if(window.speechSynthesis&&window.SpeechSynthesisUtterance){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(t));u.rate=1.05;speechSynthesis.speak(u);return}}catch(e){}if(tts)tts.speak(String(t)).catch(()=>{})}
function say(t){if(S.set.voice&&t!=='')speakNow(t)}
let ac=null;function beep(f){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f||880;g.gain.setValueAtTime(.15,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.25);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.25)}catch(e){}}

// ================= sheets + nav
function open(id){$('#'+id).classList.add('on');$('#'+id).scrollTop=0}
function close(id){$('#'+id).classList.remove('on');if(id==='sDet'){detId=null;$$('#dBody video,#dBody audio').forEach(v=>v.pause())}}
document.addEventListener('click',ev=>{if(ev.target.dataset&&ev.target.dataset.closeBg){close(ev.target.dataset.closeBg);return}const c=ev.target.closest('[data-close]');if(c)close(c.dataset.close);const g=ev.target.closest('[data-go]');if(g)go(g.dataset.go);const z=ev.target.closest('[data-ask]');if(z){openZeno();askZeno(z.dataset.ask)}});
let zOpen=false;
function openZeno(){if(zOpen)return;zOpen=true;const P=$('#zPanel');P.hidden=false;$('#zBall').hidden=true;document.body.classList.add('zon');renderZeno();requestAnimationFrame(()=>requestAnimationFrame(()=>P.classList.add('on')))}
function closeZeno(){if(!zOpen)return;zOpen=false;const P=$('#zPanel');P.classList.remove('on');document.body.classList.remove('zon');$('#zBall').hidden=false;setTimeout(()=>{if(!zOpen)P.hidden=true},230);$('#zBall').focus({preventScroll:true})}
$('#zBall').onclick=openZeno;$('#zClose').onclick=closeZeno;
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&zOpen&&!$$('.sheet.on').length)closeZeno()});
function go(v){if(v==='zeno'){openZeno();return}closeZeno();view=v;$$('nav button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));$$('.view').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));renderView();scrollTo(0,0)}
$$('nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));
function renderView(){renderHead();({today:renderToday,train:renderTrain,food:renderFood,zeno:renderZeno,me:renderMe})[view]()}

// ================= header + Today
const wsSorted=()=>Object.values(S.W).sort((a,b)=>a.start-b.start);
const daysWith=()=>new Set(Object.values(S.W).map(w=>w.date));
function streak(){const D=daysWith();let n=0;const d=new Date();if(!D.has(dkey(d)))d.setDate(d.getDate()-1);while(D.has(dkey(d))){n++;d.setDate(d.getDate()-1)}return n}
function monday(d){const m=new Date(d.getFullYear(),d.getMonth(),d.getDate());m.setDate(m.getDate()-wd(m));return m}
function greet(){const h=new Date().getHours();return h<12?'Good morning':h<17?'Good afternoon':'Good evening'}
function renderHead(){const p=prof();$('#hello').textContent=view==='today'?greet()+(p&&p.name?', '+p.name:''):{train:'Train',food:'Food',zeno:'Zeno, your coach',me:'Me'}[view];
 $('#date').textContent=view==='zeno'?'Physio, trainer and nutritionist in one chat':new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});
 $('#resume').hidden=!active;if(active)$('#resumeT').textContent=(active.name||'Workout')+' in progress · '+mmss((Date.now()-active.start)/1000)}
function totals(k){const d=day(k);return d.food.reduce((a,f)=>{const q=+f.q||1;a.kcal+=f.kcal*q;a.p+=f.p*q;a.c+=(f.c||0)*q;a.f+=(f.f||0)*q;return a},{kcal:0,p:0,c:0,f:0})}
function schedFor(d){const k=S.sched[wd(d)];if(!k)return null;if(k==='walk'||k==='rest')return k;return S.R[k]?k:null}
function renderToday(){const p=prof(),t=targets(),d=day(),tt=totals(),D=daysWith(),m=monday(new Date());const wk=[...Array(7)].map((_,i)=>{const x=new Date(m);x.setDate(m.getDate()+i);return x});
 let h='';
 if(!p)h+='<div class="hero"><h2>Set up your profile</h2><p>Two minutes of questions about your body, goal, injuries, equipment and food. Then you get calorie and protein targets, a weekly plan and exercise picks that suit you.</p><button class="btn" id="setup">Build my profile</button></div>';
 h+='<div class="rings">'+ring(tt.kcal,t?t.kcal:2000,'Calories','')+ring(tt.p,t?t.protein:60,'Protein','g','#2f7de1')+ring(d.water,t?t.water:2500,'Water','ml','#25a7c7')+ring(d.steps,t?t.steps:8000,'Steps','','#2f9e6e')+'</div>';
 h+='<div class="row2 qk"><button class="mini" data-water="250">+ Glass of water</button><button class="mini" id="stepsBtn">Log steps</button><button class="mini" id="wBtn">Log weight</button><button class="mini" data-go="food">Log food</button></div>';
 h+=usualPrompt();
 const sk=schedFor(new Date());h+='<h2 style="margin-top:20px">Today\'s training</h2>';
 if(sk&&S.R[sk]){const r=S.R[sk],done=wsSorted().some(w=>w.date===today()&&w.rid===sk);h+='<div class="card big"><div class="rt"><div><h3>'+esc(r.name)+'</h3><p>'+esc(pl(r.items.length,'exercise'))+' · about '+estMins(r)+' min</p></div>'+(done?'<span class="chip good">Done</span>':'')+'</div><p class="note">'+esc(r.items.slice(0,6).map(i=>ex(i.ex).n).join(', ')+(r.items.length>6?'…':''))+'</p><button class="btn w" data-start="'+esc(sk)+'">'+(done?'Do it again':'Start')+'</button></div>'}
 else if(sk==='walk')h+='<div class="card"><h3>Active day</h3><p class="note">Walk to reach '+(t?t.steps.toLocaleString():'8,000')+' steps, and do 5 minutes of stretching.</p><button class="btn g s" data-start-ex="brisk">Start a timed walk</button></div>';
 else if(sk==='rest')h+='<div class="card"><h3>Rest day</h3><p class="note">Recovery is when you get stronger. An easy walk and good sleep are enough.</p></div>';
 else h+='<div class="card"><p class="note" style="margin-top:0">Nothing planned for today.</p><div class="row2"><button class="btn s" data-go="train">Choose a routine</button>'+(p?'<button class="btn g s" id="mkPlan">Make my weekly plan</button>':'')+'</div></div>';
const Wl=wsSorted(),yy=new Date().getFullYear(),Wy=Wl.filter(w=>w.date.startsWith(yy+''));if(new Date().getMonth()===11&&Wy.length)h+='<div class="card yb" data-stats="year" role="button" tabindex="0">'+yearGrid(yy,new Set(Wy.map(w=>w.date)),1)+'<div><b>Your '+yy+' in motion</b><p class="note" style="margin:2px 0 0">'+pl(Wy.length,'workout')+'. See your highlights, top exercises and records.</p></div><span class="btn s">See your year</span></div>';
 h+='<div class="week">'+wk.map(x=>{const k=S.sched[wd(x)],r=k&&S.R[k];return '<i class="'+(D.has(dkey(x))?'d ':'')+(dkey(x)===today()?'t':'')+'"><span>'+'MTWTFSS'[wd(x)]+'</span><s></s><em>'+esc(r?r.name.slice(0,8):k==='walk'?'walk':k==='rest'?'rest':'')+'</em></i>'}).join('')+'</div>';
 if(p&&ciDue())h+='<div class="card big ci"><h3>Your weekly check-in is ready</h3><p class="note">Two minutes: see how the week went and get adjustments for next week.</p><button class="btn s" id="ciGo">Start check-in</button></div>';
 if(S.set.famOn)h+='<div id="famMini"></div>';
 if(Wl.length)h+='<div class="sech" style="margin-top:22px"><h2>Recent workouts</h2><button class="linkb" data-stats="body">Statistics ›</button></div>'+Wl.slice(-3).reverse().map(wCard).join('');
 h+='<h2 style="margin-top:20px">Ask Zeno</h2><div class="chips wrap">'+['I want to lose weight','My knee hurts on stairs','Make a 20-minute home workout','I feel like something sweet','What should I eat after training?'].map(q=>'<button data-ask="'+esc(q)+'">'+esc(q)+'</button>').join('')+'</div>';
 const w=warnings();if(w.length)h+='<div class="warn">'+w.map(esc).join('<br>')+'</div>';
 $('#tBody').innerHTML=h;const s=$('#setup');if(s)s.onclick=()=>openWizard();const mp=$('#mkPlan');if(mp)mp.onclick=()=>openPlan();const cg=$('#ciGo');if(cg)cg.onclick=openCI;renderFamMini()}
function estMins(r){return Math.max(5,Math.round(r.items.reduce((a,i)=>{const e=ex(i.ex);return a+i.sets.length*(e.t==='t'?(+i.sets[0].secs||60):e.t==='h'?(+i.sets[0].reps||1)*((+i.sets[0].secs||10)+3):(+i.sets[0].reps||10)*3.5)+(i.sets.length-1)*(+i.rest||0)},0)/60))}
$('#tBody').addEventListener('click',ev=>{const w=ev.target.closest('[data-water]');if(w){addWater(+w.dataset.water);return}const s=ev.target.closest('[data-start]');if(s){startWorkout(s.dataset.start);return}const se=ev.target.closest('[data-start-ex]');if(se){startWorkout(null,[se.dataset.startEx]);return}
 if(ev.target.id==='stepsBtn')askNum('Steps today','steps',day().steps||'',v=>{day().steps=v;put('D',today());renderView()});
 if(ev.target.id==='wBtn')askNum('Weight today ('+S.set.unit+')','weight',day().weight||(prof()&&prof().w)||'',v=>{day().weight=v;if(S.prof){S.prof.w=v;put('prof')}put('D',today());renderView();toast('Weight saved')})});
function addWater(ml){day().water=Math.max(0,(day().water||0)+ml);put('D',today());renderView();toast('Water: '+day().water+' ml')}
function askNum(title,kind,val,cb,isText){const I=$('#nIn');$('#nT').textContent=title;I.value=val??'';I.inputMode=isText?'text':'decimal';I.maxLength=isText?40:12;I.autocapitalize=isText?'sentences':'off';open('sNum');setTimeout(()=>{I.focus();if(isText)I.select()},50);$('#nOk').onclick=()=>{if(isText){const t=I.value.trim();if(!t){toast('Type a name');return}close('sNum');cb(t);return}const v=parseFloat(I.value);if(!(v>=0)){toast('Enter a number');return}close('sNum');cb(v)}}

// ================= profile wizard
let wz=null,wStep=0;
const WSTEPS=['About you','Your goal','Health check','Lifestyle','Food'];
function openWizard(){wz=clone(prof()||{hu:'ft',wu:'kg',equip:[],pain:{},conds:[],med:[],days:3,mins:40,sleep:7,stress:3,sex:'',diet:'',goal:'',level:'',act:'',place:''});if(!Array.isArray(wz.goals))wz.goals=wz.goal?[wz.goal]:[];if(!wz.hu)wz.hu=wz.h?'cm':'ft';if(!wz.wu)wz.wu='kg';wStep=0;renderWz();open('sWz')}
function opts(k,list,multi){return '<div class="opts">'+list.map(([v,l])=>{const on=multi?(wz[k]||[]).includes(v):wz[k]===v;return '<button data-k="'+k+'" data-v="'+esc(v)+'"'+(multi?' data-m="1"':'')+' class="'+(on?'on':'')+'">'+esc(l)+'</button>'}).join('')+'</div>'}
const LB=2.20462;
function useg(k,list){return '<span class="useg" role="group">'+list.map(([v,l])=>'<button type="button" data-'+k+'="'+v+'" class="'+(wz[k]===v?'on':'')+'" aria-pressed="'+(wz[k]===v)+'">'+l+'</button>').join('')+'</span>'}
function ftIn(cm){const ti=Math.round(cm/2.54*2)/2,f=Math.floor(ti/12);return [f,ti-f*12]}
function hField(){const lab='<p class="lab ulab">Height'+useg('hu',[['ft','ft/in'],['cm','cm']])+'</p>';if(wz.hu==='cm')return lab+'<span class="iu"><input data-n="h" inputmode="decimal" value="'+esc(wz.h??'')+'" aria-label="Height in centimetres"><em>cm</em></span>';
 const [f,i]=wz.h?ftIn(wz.h):['',''];return lab+'<div class="two hf"><span class="iu"><input data-hf="ft" inputmode="numeric" value="'+f+'" aria-label="Height, feet"><em>ft</em></span><span class="iu"><input data-hf="in" inputmode="decimal" value="'+i+'" aria-label="Height, inches"><em>in</em></span></div>'}
function wField(k,label){const lb=wz.wu==='lb',v=wz[k]==null?'':lb?r1(wz[k]*LB):wz[k];return '<label class="f">'+label+'<span class="iu"><input data-nw="'+k+'" inputmode="decimal" value="'+esc(v)+'"><em>'+(lb?'lb':'kg')+'</em></span></label>'}
function num(k,label,unit,attrs){return '<label class="f">'+label+'<span class="iu"><input data-n="'+k+'" inputmode="decimal" value="'+esc(wz[k]??'')+'" '+(attrs||'')+'><em>'+unit+'</em></span></label>'}
function renderWz(){$('#wzT').textContent=WSTEPS[wStep];$('#wzBar').style.width=((wStep+1)/WSTEPS.length*100)+'%';$('#wzBack').textContent=wStep?'Back':'Cancel';$('#wzNext').textContent=wStep===WSTEPS.length-1?'See my plan':'Next';let h='';
 if(wStep===0)h='<p class="note">Used to work out your energy needs. It stays private to you.</p><label class="f">Your name<input data-s="name" value="'+esc(wz.name||'')+'" maxlength="40"></label>'+'<p class="lab">Sex (for calorie maths)</p>'+opts('sex',[['f','Female'],['m','Male']])+'<div class="two">'+num('age','Age','years')+'<div></div></div>'+hField()+'<p class="lab ulab">Weight'+useg('wu',[['kg','kg'],['lb','lb']])+'</p><div class="two">'+wField('w','Current')+wField('tw','Target (optional)')+'</div>';
 if(wStep===1)h='<p class="lab">What matters to you right now?</p><p class="note" style="margin-top:-2px">Pick all that apply. The first one you tap is your main goal, it sets your calories and plan layout.</p><div class="opts">'+GOALS.map(([v,l])=>{const i=wz.goals.indexOf(v);return '<button data-goal="'+v+'" class="'+(i>=0?'on':'')+'" aria-pressed="'+(i>=0)+'">'+(i>=0?'✓ ':'')+esc(l)+(i===0&&wz.goals.length>1?' <span class="mainb">Main</span>':'')+'</button>'}).join('')+'</div>'+'<p class="lab">Exercise experience</p>'+opts('level',LEVELS)+'<label class="f" style="margin-top:12px">Anything specific? (optional)<input data-s="why" value="'+esc(wz.why||'')+'" placeholder="e.g. walk without knee pain, fit into old jeans" maxlength="120"></label>';
 if(wStep===2)h='<p class="lab">Tap any area that hurts, again to change how much</p><div class="opts">'+RG.filter(r=>r!=='Cardio & mobility'&&r!=='Balance').map(r=>{const v=(wz.pain||{})[r]||0,l=PAINL.find(x=>x[0]===v)||PAINL[0];return '<button data-pain="'+esc(r)+'" class="'+(v?'p'+v:'')+'">'+esc(r)+(v?' · '+l[1]:'')+'</button>'}).join('')+'</div>'+
  '<p class="lab">Any diagnosed problems?</p>'+opts('conds',CONDS.filter(c=>!['General strength','Warm-up','Cool-down','Weight loss'].includes(c)).map(c=>[c,c]),1)+
  '<p class="lab">Health check: tick any that apply</p>'+opts('med',MED,1)+'<label class="f" style="margin-top:10px">Anything your doctor or physio told you to avoid?<input data-s="medNote" value="'+esc(wz.medNote||'')+'" maxlength="200"></label>';
 if(wStep===3)h='<p class="lab">Your day</p>'+opts('act',ACTS)+'<p class="lab">Where will you train?</p>'+opts('place',PLACES)+'<p class="lab">Equipment you have</p>'+opts('equip',EQUIP.map(x=>[x,x]),1)+'<div class="two" style="margin-top:12px">'+num('days','Days a week','days','inputmode="numeric"')+num('mins','Minutes per session','min','inputmode="numeric"')+'</div><div class="two">'+num('sleep','Sleep per night','hours')+num('stress','Stress, 1 to 5','/5','inputmode="numeric"')+'</div>';
 if(wStep===4)h='<p class="lab">Diet type</p>'+opts('diet',DIETS)+'<label class="f" style="margin-top:12px">Allergies or foods you avoid<input data-s="allergy" value="'+esc(wz.allergy||'')+'" placeholder="e.g. peanut, dairy, gluten" maxlength="120"></label><label class="f">Foods you love (Zeno uses this)<input data-s="likes" value="'+esc(wz.likes||'')+'" placeholder="e.g. idli, paneer, mangoes" maxlength="120"></label>';
 $('#wzBody').innerHTML=h}
$('#wzBody').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.goal){const g=b.dataset.goal,i=wz.goals.indexOf(g);i<0?wz.goals.push(g):wz.goals.splice(i,1);wz.goal=wz.goals[0]||'';renderWz();return}if(b.dataset.hu||b.dataset.wu){ev.preventDefault();if(b.dataset.hu)wz.hu=b.dataset.hu;else wz.wu=b.dataset.wu;renderWz();return}if(b.dataset.pain){const r=b.dataset.pain,v=(wz.pain[r]||0),seq=[0,3,5,8];wz.pain[r]=seq[(seq.indexOf(v)+1)%4];wz.painset=1;renderWz();return}
 const k=b.dataset.k;if(!k)return;if(b.dataset.m){const a=wz[k]=wz[k]||[];const i=a.indexOf(b.dataset.v);i<0?a.push(b.dataset.v):a.splice(i,1);if(k==='med')wz.medset=1}else{wz[k]=b.dataset.v;if(k==='place'&&(b.dataset.v==='gym'||b.dataset.v==='mix'))GYMEQ.forEach(x=>{if(!wz.equip.includes(x))wz.equip.push(x)})}renderWz()});
$('#wzBody').addEventListener('input',ev=>{const t=ev.target;if(t.dataset.s)wz[t.dataset.s]=t.value;if(t.dataset.n){const v=parseFloat(t.value);wz[t.dataset.n]=isNaN(v)?null:v}if(t.dataset.hf){const f=parseFloat($('[data-hf="ft"]').value),i=parseFloat($('[data-hf="in"]').value);wz.h=(f>0||i>0)?r1(((f||0)*12+(i||0))*2.54):null}if(t.dataset.nw){const v=parseFloat(t.value);wz[t.dataset.nw]=isNaN(v)?null:r1(wz.wu==='lb'?v/LB:v)}});
$('#wzBack').onclick=()=>{if(!wStep){close('sWz');return}wStep--;renderWz();$('#sWz').scrollTop=0};
$('#wzNext').onclick=()=>{if(wStep===0&&(!wz.age||!wz.h||!wz.w||!wz.sex)){toast('Fill in sex, age, height and weight');return}if(wStep===1&&!wz.goal){toast('Choose at least one goal');return}
 if(wStep===2){wz.painset=1;wz.medset=1}if(wStep<WSTEPS.length-1){wStep++;renderWz();$('#sWz').scrollTop=0;return}
 if(!wz.diet)wz.diet='veg';S.prof=wz;put('prof');close('sWz');renderView();openPlan()};

// ================= plan review
let plan=null;
function openPlan(){const p=prof();if(!p){openWizard();return}plan=genPlan(p);const t=targets();const w=warnings();
 let h='<div class="tiles">'+[[t.kcal.toLocaleString()+' kcal','daily calories'],[t.protein+' g','protein a day'],[(t.water/1000).toFixed(2).replace(/0$/,'')+' L','water'],[t.steps.toLocaleString(),'steps a day']].map(([b,s])=>'<div><b>'+esc(b)+'</b><span>'+s+'</span></div>').join('')+'</div>';
 h+='<p class="note">Based on BMI '+t.bmi.toFixed(1)+', a resting burn of about '+t.bmr.toLocaleString()+' kcal and a daily burn of about '+t.tdee.toLocaleString()+' kcal.'+(t.rate?' Aim to lose about '+t.rate+' kg a week'+(t.weeks?', reaching '+p.tw+' kg in roughly '+pl(t.weeks,'week'):'')+'.':'')+' Sleep '+t.sleep+'.</p>';
 if(w.length)h+='<div class="warn">'+w.map(esc).join('<br>')+'</div>';
 h+='<h2 style="margin-top:16px">Your week</h2><div class="wkplan">'+DAYN.map((dn,i)=>{const k=plan.sched[i],r=plan.routines.find(x=>x.key===k);return '<div><b>'+dn.slice(0,3)+'</b><span>'+esc(r?r.ph:k==='walk'?'Steps and stretching':'Rest')+'</span></div>'}).join('')+'</div>';
 h+='<h2 style="margin-top:16px">Routines</h2><p class="note">Name each routine however you like. Leave a name blank to keep the suggestion.</p>'+plan.routines.map((r,i)=>'<div class="card"><input class="rname" data-ri="'+i+'" placeholder="'+esc(r.ph)+'" maxlength="60"><p class="note">'+esc(pl(r.items.length,'exercise'))+' · about '+estMins({items:r.items})+' min</p><ol class="plist">'+r.items.map(it=>{const e=ex(it.ex),s=it.sets[0];return '<li><span class="sec '+it.sec+'">'+{warm:'Warm-up',main:'Main',cool:'Cool-down',rehab:'Rehab'}[it.sec]+'</span> '+esc(e.n)+' <em>'+esc(it.sets.length+' × '+(e.t==='t'?mmss(+s.secs):e.t==='h'?s.reps+' × '+s.secs+'s':s.reps))+'</em></li>'}).join('')+'</ol></div>').join('');
 h+='<p class="note">Exercises picked from your equipment, skipping ones that may irritate painful areas. Your physio\'s advice comes first.</p>';
 $('#plBody').innerHTML=h;open('sPlan')}
$('#plSave').onclick=()=>{const map={};plan.routines.forEach((r,i)=>{const nm=($('#plBody [data-ri="'+i+'"]').value||'').trim()||r.ph;const id=nid();S.R[id]={id,name:nm,items:r.items,at:Date.now()+i,auto:1};put('R',id);map[r.key]=id});
 const sc={};for(let i=0;i<7;i++){const k=plan.sched[i];sc[i]=map[k]||k}S.sched=sc;put('sched');close('sPlan');go('today');toast('Plan saved. Today\'s training is on the home screen')};

// ================= Train
let trainCat='all',trainRegion=null,trainMg=null;const foldShut=new Set();
function routineCard(r){const last=wsSorted().filter(w=>w.rid===r.id).pop();return '<div class="card rc"><div class="rt"><div><h3>'+esc(r.name)+'</h3><p>'+esc(pl(r.items.length,'exercise'))+' · about '+estMins(r)+' min'+(last?' · last done '+esc(relDay(last.date)):'')+'</p></div><button class="dots3" data-rmenu="'+esc(r.id)+'" aria-label="Options for '+esc(r.name)+'">⋯</button></div><p class="rex">'+esc(r.items.map(i=>ex(i.ex).n).join(', ')||'No exercises yet')+'</p><button class="btn w" data-start="'+esc(r.id)+'">Start routine</button></div>'}
function renderTrain(){const R=Object.values(S.R).sort((a,b)=>a.at-b.at);let h='';
 h+='<button class="bigrow" id="quick"><span class="ic">＋</span><span>Start empty workout<em>Add exercises as you go</em></span></button>';
 h+='<div class="sech"><h2>Routines</h2><button class="iconb" id="newF" aria-label="New folder"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/></svg></button></div><div class="two" style="margin-bottom:14px"><button class="btn g" id="newR">📋 New routine</button><button class="btn g" id="expl">🔍 Explore</button></div>';
 if(!R.length)h+='<div class="empty"><p>No routines yet. Make your own and name it, add a ready-made program, or let the app build a weekly plan from your profile.</p><button class="btn" id="mkPlan2">'+(prof()?'Make my weekly plan':'Build my profile first')+'</button></div>';
 const folders=[...new Set(R.map(r=>r.folder||''))].sort((a,b)=>(a==='')-(b===''));
 folders.forEach(f=>{const L=R.filter(r=>(r.folder||'')===f);h+='<details class="fold"'+(foldShut.has(f)?'':' open')+' data-fold="'+esc(f)+'"><summary><span>'+esc(f||'My routines')+' <em>('+L.length+')</em></span>'+(f?'<button class="dots3" data-fmenu="'+esc(f)+'" aria-label="Folder options">⋯</button>':'')+'</summary>'+L.map(routineCard).join('')+'</details>'});
 if(R.length)h+='<details class="wkedit"><summary>My week: which routine on which day</summary>'+DAYN.map((dn,i)=>'<label class="f wkrow"><span>'+dn+'</span><select data-day="'+i+'"><option value="">Nothing planned</option><option value="walk"'+(S.sched[i]==='walk'?' selected':'')+'>Steps and stretching</option><option value="rest"'+(S.sched[i]==='rest'?' selected':'')+'>Rest</option>'+R.map(r=>'<option value="'+esc(r.id)+'"'+(S.sched[i]===r.id?' selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select></label>').join('')+(prof()?'<button class="btn g s" id="mkPlan3">Rebuild plan from my profile</button>':'')+'</details>';
 h+='<div class="sech" style="margin-top:24px"><h2>Find exercises</h2></div><p class="note" style="margin-top:0">Tap a muscle on the body, or choose an area for joints and rehab. Best picks for you come first.</p><div class="finder2">'+bodySvg(null,{sel:trainMg,pick:1,aria:'Choose a muscle'})+'</div>';
 if(trainMg)h+='<div class="pickd"><span>Muscle: <b>'+esc(MGN[trainMg])+'</b></span><button class="mini" data-mgclear>Clear</button></div>';
 h+='<div class="chips">'+['All',...RG].map(r=>'<button data-reg="'+esc(r)+'" class="'+(!trainMg&&(trainRegion||'All')===r?'on':'')+'">'+esc(r)+'</button>').join('')+'</div>';
 h+='<div class="seg">'+[['all','All'],...CATS].map(([k,l])=>'<button data-cat="'+k+'" class="'+(trainCat===k?'on':'')+'">'+l+'</button>').join('')+'</div>';
 h+='<div id="libT"></div>';$('#trBody').innerHTML=h;LF.libT.r=trainMg?'All':(trainRegion||'All');LF.libT.mg=trainMg;LF.libT.cat=trainCat;$('#libT').dataset.ready='';renderLib('libT')}
$('#trBody').addEventListener('click',ev=>{const t=ev.target;
 const fm=t.closest('[data-fmenu]');if(fm){ev.preventDefault();folderMenu(fm.dataset.fmenu);return}
 const rm=t.closest('[data-rmenu]');if(rm){routineMenu(rm.dataset.rmenu);return}
 const z=t.closest('[data-mg]');if(z){trainMg=trainMg===z.dataset.mg?null:z.dataset.mg;trainRegion=null;renderTrain();return}
 if(t.closest('[data-mgclear]')){trainMg=null;renderTrain();return}
 const rg=t.closest('[data-reg]');if(rg){trainRegion=rg.dataset.reg==='All'?null:rg.dataset.reg;trainMg=null;renderTrain();return}
 const c=t.closest('[data-cat]');if(c){trainCat=c.dataset.cat;renderTrain();return}
 const b=t.closest('button');if(!b)return;if(b.id==='newR')editRoutine(null);else if(b.id==='quick')startWorkout(null);else if(b.id==='expl')openExplore();else if(b.id==='newF')askText('New folder name','',v=>{editRoutine(null);ed.folder=v;toast('Now add a routine to '+v)});else if(b.id==='mkPlan2'||b.id==='mkPlan3')prof()?openPlan():openWizard();else if(b.dataset.start)startWorkout(b.dataset.start)});
$('#trBody').addEventListener('toggle',ev=>{const d=ev.target;if(!d.dataset||d.dataset.fold==null)return;d.open?foldShut.delete(d.dataset.fold):foldShut.add(d.dataset.fold)},true);
$('#trBody').addEventListener('keydown',ev=>{const z=ev.target.closest('[data-mg]');if(z&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();z.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
$('#trBody').addEventListener('change',ev=>{const s=ev.target.closest('[data-day]');if(!s)return;S.sched[s.dataset.day]=s.value;put('sched');toast(DAYN[s.dataset.day]+' updated')});
// action sheet + text prompt
function openAct(title,acts){$('#actT').textContent=title;$('#actList').innerHTML=acts.map((a,i)=>'<button class="actb'+(a[2]?' red':'')+'" data-ai="'+i+'">'+esc(a[0])+'</button>').join('');$('#actList').onclick=ev=>{const b=ev.target.closest('[data-ai]');if(!b)return;const a=acts[+b.dataset.ai];if(a[2]&&b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Tap again: '+a[0].toLowerCase();return}close('sAct');a[1]()};open('sAct')}
function askText(title,val,cb){askNum(title,'text',val,cb,true)}
function routineMenu(id){const r=S.R[id];if(!r)return;openAct(r.name,[['Start routine',()=>startWorkout(id)],['Edit routine',()=>editRoutine(id)],['Duplicate',()=>{const n=clone(r);n.id=nid();n.name=r.name+' (copy)';n.at=Date.now();S.R[n.id]=n;put('R',n.id);renderTrain();toast('Duplicated')}],
 ['Move to folder',()=>askText('Folder name (leave empty for none)',r.folder||'',v=>{r.folder=v||'';put('R',id);renderTrain()})],['Delete routine',()=>{delete S.R[id];for(const k in S.sched)if(S.sched[k]===id)S.sched[k]='';put('sched');put('R',id);renderView();toast('Routine deleted')},1]])}
function folderMenu(f){const L=Object.values(S.R).filter(r=>(r.folder||'')===f);openAct(f,[['Rename folder',()=>askText('Folder name',f,v=>{if(!v)return;L.forEach(r=>{r.folder=v;put('R',r.id)});renderTrain()})],['Remove folder, keep routines',()=>{L.forEach(r=>{r.folder='';put('R',r.id)});renderTrain()}],['Delete folder and its '+pl(L.length,'routine'),()=>{L.forEach(r=>{delete S.R[r.id];put('R',r.id);for(const k in S.sched)if(S.sched[k]===r.id)S.sched[k]=''});put('sched');renderView()},1]])}

// ================= ready-made programs (built from common physio and strength-coaching practice)
const PROGRAMS=[
 {id:'knee',n:'Knee pain rescue',tag:'Physio · 3 days a week · 25 min',lvl:'Beginner',eq:'Towel, chair, step',d:'Builds the quads and hips that protect the knee. Good for runner\'s knee, osteoarthritis and after a sprain. Keep pain at 3/10 or below.',R:[['Knee strength',[['marchw',1,0,120,'warm'],['heel',1,10,0,'warm'],['quadset',2,10,5],['slr',3,10],['bridge',3,12],['sit',3,10],['minisq',3,10],['stepup',2,10],['sls',3,1,30],['hsstr',1,2,30,'cool'],['quadstr',1,2,30,'cool']]]]},
 {id:'back',n:'Healthy low back',tag:'Physio · daily · 15 min',lvl:'Beginner',eq:'Floor mat',d:'Gentle mobility then core control, the approach most back-care programs start with for everyday low back pain.',R:[['Back care',[['catcow',1,10,0,'warm'],['ptilt',2,10],['ltr',1,10,0,'warm'],['bird',3,8,5],['deadbug',3,8],['bridge',3,12],['splank',2,1,20],['child',1,2,30,'cool'],['hipflex',1,2,30,'cool']]]]},
 {id:'desk',n:'Desk worker reset',tag:'Mobility · daily · 10 min',lvl:'All levels',eq:'Wall',d:'Undo hours of sitting: neck, upper back, chest and hips. Do it at lunch or after work.',R:[['Desk reset',[['chin',1,10,5],['shroll',1,10],['wallang',2,10],['torso',1,10],['pecst',1,2,30],['catcow',1,10],['hipflex',1,2,30],['wgs',1,5]]]]},
 {id:'shoulder',n:'Shoulder health',tag:'Physio · 3 days a week · 20 min',lvl:'Beginner',eq:'Resistance band',d:'Rotator cuff and shoulder-blade control for impingement, a stiff shoulder or before overhead sport.',R:[['Shoulder care',[['armcirc',1,10,0,'warm'],['scap',3,12],['erband',3,12],['irband',3,12],['pullap',3,15],['wallang',2,10],['sleeper',1,3,30,'cool'],['xbody',1,3,30,'cool']]]]},
 {id:'home',n:'Beginner full body at home',tag:'Strength · 3 days a week · 30 min',lvl:'Beginner',eq:'No equipment',d:'Two alternating workouts covering every major muscle. Do A, B, A one week, then B, A, B the next.',R:[['Home A',[['marchw',1,0,120,'warm'],['armcirc',1,10,0,'warm'],['bwsquat',3,12],['wallpu',3,10],['bridge',3,12],['bird',3,8,5],['plank',3,1,20],['hsstr',1,2,30,'cool']]],['Home B',[['marchw',1,0,120,'warm'],['legswing',1,10,0,'warm'],['stepup',3,10],['pushup',3,8],['slbridge',3,10],['deadbug',3,8],['splank',2,1,20],['pecst',1,2,30,'cool']]]]},
 {id:'gym',n:'Gym strength, 3-day full body',tag:'Strength · 3 days a week · 50 min',lvl:'Intermediate',eq:'Gym',d:'Classic full-body strength: a squat, hinge, push and pull every session. Add weight when you hit the top of the rep range.',R:[['Gym A',[['bike',1,0,300,'warm'],['goblet',4,8],['bench',4,8],['row',3,10],['rdl',3,10],['plank',3,1,40],['hsstr',1,2,30,'cool']]],['Gym B',[['bike',1,0,300,'warm'],['legpress',4,10],['ohp',3,8],['latpd',3,10],['hipthrust',3,10],['deadbug',3,10],['curl',3,12]]],['Gym C',[['bike',1,0,300,'warm'],['squat',4,6],['dbpress',3,10],['dbrow',3,10],['legcurl',3,12],['facepull',3,15],['pushd',3,12]]]]},
 {id:'burn',n:'Fat-burn home circuits',tag:'Cardio and strength · 3 days a week · 20 min',lvl:'Intermediate',eq:'No equipment',d:'Short, hard circuits: 30 seconds on each move, 3 rounds. Pair with your step goal on other days.',R:[['Circuit',[['marchw',1,0,120,'warm'],['jacks',3,0,30],['bwsquat',3,15],['pushup',3,10],['mtnclimb',3,0,30],['lunge',3,10],['highknee',3,0,30],['plank',3,1,30],['breath',1,0,60,'cool']]]]},
 {id:'balance',n:'Steady on your feet',tag:'Balance · 3 days a week · 15 min',lvl:'Older adults',eq:'Chair, wall',d:'Balance and leg strength to prevent falls. Stand near a counter or wall for support.',R:[['Balance',[['ankle',1,10,0,'warm'],['sit',3,10],['calf',3,12],['tandem',3,1,30],['sls',3,1,20],['heeltoe',2,10],['stepup',2,8]]]]}];
function progItem(a){const [id,sets,reps,secs,sec]=a,e=ex(id);return {ex:id,sec:sec||'main',rest:sec?20:(e.t==='t'?30:60),sets:[...Array(sets||e.d[0])].map(()=>({t:'n',kg:'',reps:e.t==='t'?1:(reps||e.d[1]),secs:e.t==='r'?'':(secs||e.d[2])}))}}
function openExplore(){$('#expBody').innerHTML='<p class="note">Ready-made programs. Adding one puts its routines in their own folder, ready to start or edit.</p>'+PROGRAMS.map(p=>{const have=Object.values(S.R).some(r=>r.prog===p.id);return '<div class="card pcard"><div class="ptag">'+esc(p.lvl)+'</div><h3>'+esc(p.n)+'</h3><p class="note" style="margin:2px 0 6px">'+esc(p.tag)+' · '+esc(p.eq)+'</p><p style="margin:0 0 8px;font-size:15px">'+esc(p.d)+'</p>'+p.R.map(([n,it])=>'<p class="rex"><b>'+esc(n)+':</b> '+esc(it.map(a=>ex(a[0]).n).join(', '))+'</p>').join('')+'<button class="btn '+(have?'g ':'')+'s" data-prog="'+p.id+'">'+(have?'Add again':'Add '+(p.R.length>1?p.R.length+' routines':'routine'))+'</button></div>'}).join('');open('sExp')}
$('#expBody').addEventListener('click',ev=>{const b=ev.target.closest('[data-prog]');if(!b)return;const p=PROGRAMS.find(x=>x.id===b.dataset.prog);p.R.forEach(([n,it],i)=>{const id=nid();S.R[id]={id,name:n,folder:p.n,prog:p.id,at:Date.now()+i,items:it.filter(a=>ex(a[0]).n!=='Removed exercise').map(progItem)};put('R',id)});close('sExp');trainMg=null;go('train');toast(p.n+' added')});
// ================= routine editor + set table
let ed=null,delArm=0;
function newSetsFor(e,n){return [...Array(n||e.d[0])].map(()=>({t:'n',kg:'',reps:e.t==='t'?1:e.d[1],secs:e.t==='r'?'':e.d[2]}))}
function fmtSet(e,s){const u=S.set.unit;if(e.t==='t')return mmss(+s.secs||0);if(e.t==='h')return (s.kg?s.kg+' '+u+' · ':'')+(s.reps||0)+' × '+(s.secs||0)+'s';return (s.kg?s.kg+' '+u+' × ':'')+(s.reps||0)+(s.rpe?' @'+s.rpe:'')}
function editRoutine(id){ed=id?clone(S.R[id]):{id:nid(),name:'',items:[],at:Date.now()};delArm=0;$('#edT').textContent=id?'Edit routine':'New routine';$('#edName').value=ed.name;$('#edDel').hidden=!id;$('#edDel').textContent='Delete routine';renderEd();open('sEd')}
const RESTS=[0,30,45,60,90,120,150,180,240];
const RPES=['',6,7,7.5,8,8.5,9,9.5,10],RPEM={6:'RPE 6: 4 or more reps left',7:'RPE 7: 3 reps left',7.5:'RPE 7.5: 2 to 3 reps left',8:'RPE 8: 2 reps left',8.5:'RPE 8.5: 1 to 2 reps left',9:'RPE 9: 1 rep left',9.5:'RPE 9.5: maybe 1 more',10:'RPE 10: nothing left'};
const GAUGE='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l3.5-5"/></svg>';
function restLbl(s){s=+s||0;return s?'Rest '+(s>=60?Math.floor(s/60)+'min'+(s%60?' '+s%60+'s':''):s+'s'):'Rest off'}
function musLine(e){const m=musOf(e);return m.all.length?m.all.slice(0,3).map(k=>MGN[k]).join(' · '):e.r}
function setTable(items,mode){const lg=mode==='log';let lastSec=null;return items.map((it,i)=>{const e=ex(it.ex),col=e.t==='t'?['','Time']:e.t==='h'?['Reps','Secs']:[S.set.unit,'Reps'];
 const secH=it.sec&&it.sec!==lastSec?'<p class="sechd">'+{warm:'Warm-up',main:'Main work',cool:'Cool-down',rehab:'Rehab'}[it.sec]+'</p>':'';lastSec=it.sec||lastSec;
 const hd='<div class="st hd'+(lg?' lg':'')+'"><span>Set</span><span>'+(lg?'Previous':'')+'</span><span class="c">'+col[0]+'</span><span class="c">'+col[1]+'</span>'+(lg?'<span class="c">RPE</span><span class="c">✓</span>':'<span></span>')+'</div>';
 let n=0;const rows=it.sets.map((s,j)=>{const f1=e.t==='h'?'reps':'kg',f2=e.t==='r'?'reps':'secs';if(s.t!=='W')n++;const no=s.t==='n'?n:s.t,pc=lg&&!s.done?' class="pl"':'';
  return '<div class="st'+(lg?' lg':'')+(s.done?' done':'')+'"><button class="no '+s.t+'" data-i="'+i+'" data-j="'+j+'" data-act="type" aria-label="Set type">'+no+'</button><span class="pv">'+(lg?esc(prevSet(it.ex,j)||'–'):'')+'</span>'+
  (e.t==='t'?'<span></span>':'<input'+pc+' inputmode="decimal" data-i="'+i+'" data-j="'+j+'" data-f="'+f1+'" value="'+esc(s[f1])+'" placeholder="'+(f1==='kg'?'–':'0')+'" aria-label="'+esc(col[0])+'">')+
  '<input'+pc+' inputmode="numeric" data-i="'+i+'" data-j="'+j+'" data-f="'+f2+'" value="'+esc(s[f2])+'" placeholder="0" aria-label="'+esc(col[1])+'">'+
  (lg?'<button class="rpe'+(s.rpe?' on':'')+'" data-i="'+i+'" data-j="'+j+'" data-act="rpe" aria-label="Effort, RPE">'+(s.rpe?esc(s.rpe):GAUGE)+'</button><button class="tk" data-i="'+i+'" data-j="'+j+'" data-act="tick" aria-label="Mark set done">✓</button>':'<button class="x" data-i="'+i+'" data-j="'+j+'" data-act="rmset" aria-label="Remove set">×</button>')+'</div>'}).join('');
 const m=S.M[it.ex]||{},media=(m.vid?'<button class="pill" data-i="'+i+'" data-act="det">▶ My video</button>':'')+((m.aud||[]).length?'<button class="pill" data-i="'+i+'" data-act="det">🎙 '+pl(m.aud.length,'voice note')+'</button>':'');
 return secH+'<div class="card exc"><div class="eh"><div class="pic">'+thumb(e)+'</div><div class="ehn"><h3 data-i="'+i+'" data-act="det">'+esc(e.n)+'</h3><p>'+esc(musLine(e))+'</p></div>'+(lg?'':'<button class="mini" data-i="'+i+'" data-act="up" aria-label="Move up">↑</button>')+'<button class="mini" data-i="'+i+'" data-act="rmex" aria-label="Remove exercise">✕</button></div>'+
 '<div class="pills"><button class="pill" data-i="'+i+'" data-act="rest">⏱ '+restLbl(it.rest)+'</button><button class="pill'+(it.note?' on':'')+'" data-i="'+i+'" data-act="note">📝 Note</button>'+(lg?'<button class="pill" data-i="'+i+'" data-act="coach">🔊 Coach</button>':'')+media+'</div>'+
 (it.showNote||it.note?'<textarea class="inote" rows="2" data-i="'+i+'" data-f="note" placeholder="Note for this exercise, e.g. seat height 4">'+esc(it.note||'')+'</textarea>':'')+
 (m.note?'<p class="cue">📌 '+esc(m.note)+'</p>':lg&&e.s&&e.s[0]?'<p class="cue">💡 '+esc(e.s[0])+'</p>':'')+hd+rows+
 '<button class="btn g s w" style="margin-top:6px" data-i="'+i+'" data-act="addset">＋ Add set</button></div>'}).join('')||'<p class="note">No exercises yet.</p>'}
function tableEvents(box,getItems,after,mode){
 box.addEventListener('input',ev=>{const t=ev.target;if(!t.dataset.f)return;const it=getItems()[+t.dataset.i];if(!it)return;if(t.dataset.f==='note')it.note=t.value;else it.sets[+t.dataset.j][t.dataset.f]=t.value.replace(/[^\d.]/g,'');if(mode==='log'){saveLocal();logSum()}});
 box.addEventListener('click',ev=>{const t=ev.target.closest('[data-act]');if(!t)return;const items=getItems(),i=+t.dataset.i,j=+t.dataset.j,it=items[i],a=t.dataset.act;if(!it)return;
  if(a==='type'){const o=['n','W','D','F'];it.sets[j].t=o[(o.indexOf(it.sets[j].t)+1)%4];toast({n:'Normal set',W:'Warm-up set (not counted in records)',D:'Drop set',F:'Set to failure'}[it.sets[j].t])}
  else if(a==='rpe'){const s=it.sets[j],k=RPES.indexOf(s.rpe===undefined?'':(s.rpe===''?'':+s.rpe));s.rpe=RPES[(k+1)%RPES.length];toast(s.rpe?RPEM[s.rpe]:'RPE cleared')}
  else if(a==='rest'){const k=RESTS.indexOf(+it.rest||0);it.rest=RESTS[(k<0?3:k+1)%RESTS.length];toast(restLbl(it.rest)+' after each set')}
  else if(a==='note'){it.showNote=!(it.showNote||it.note);after();const ta=box.querySelector('textarea[data-i="'+i+'"]');if(ta)ta.focus();return}
  else if(a==='addset'){const l=it.sets[it.sets.length-1]||newSetsFor(ex(it.ex),1)[0];it.sets.push(Object.assign(clone(l),{done:false,t:'n'}))}
  else if(a==='rmset')it.sets.splice(j,1);else if(a==='rmex')items.splice(i,1);else if(a==='up'){if(i>0)[items[i-1],items[i]]=[items[i],items[i-1]]}
  else if(a==='det'){openDet(it.ex);return}else if(a==='coach'){openCoach(i);return}
  else if(a==='tick'){const s=it.sets[j];s.done=!s.done;if(s.done){const e=ex(it.ex);if(!s.reps&&e.t!=='t')s.reps=e.d[1];if(e.t!=='r'&&!s.secs)s.secs=e.d[2];if(s.t!=='D')startRest(+it.rest||0)}}
  after()})}
function renderEd(){$('#edList').innerHTML=setTable(ed.items,'ed')}
tableEvents($('#edList'),()=>ed.items,renderEd,'ed');
$('#edName').oninput=e=>ed.name=e.target.value;
$('#edAdd').onclick=()=>pick(ids=>{ids.forEach(id=>ed.items.push({ex:id,rest:S.set.rest,sets:newSetsFor(ex(id))}));renderEd()});
$('#edSave').onclick=()=>{const n=ed.name.trim();if(!n){toast('Give your routine a name');$('#edName').focus();return}ed.name=n;S.R[ed.id]=clone(ed);put('R',ed.id);close('sEd');renderView();toast('Routine saved')};
$('#edDel').onclick=()=>{if(!delArm){delArm=1;$('#edDel').textContent='Tap again to delete';return}delete S.R[ed.id];for(const k in S.sched)if(S.sched[k]===ed.id)S.sched[k]='';put('sched');put('R',ed.id);close('sEd');renderView();toast('Routine deleted')};

// ================= library list (Train tab + picker)
const LF={libT:{q:'',r:'All',eq:'All',c:'All',cat:'all'},libP:{q:'',r:'All',eq:'All',c:'All',cat:'all'}};let picked=new Set(),pickCb=null;
function libShell(box){const f=LF[box];return '<input type="search" data-lf="q" placeholder="Search exercises, muscles or conditions" value="'+esc(f.q)+'" aria-label="Search">'+
 (box==='libP'?'<div class="chips">'+['All',...RG].map(r=>'<button data-r="'+esc(r)+'" class="'+(f.r===r?'on':'')+'">'+esc(r)+'</button>').join('')+'</div><div class="seg">'+[['all','All'],...CATS].map(([k,l])=>'<button data-c2="'+k+'" class="'+(f.cat===k?'on':'')+'">'+l+'</button>').join('')+'</div>':'')+
 '<div class="two" style="margin-top:8px"><select data-lf="eq" aria-label="Equipment"><option value="All">Any equipment</option>'+(prof()?'<option value="Mine"'+(f.eq==='Mine'?' selected':'')+'>Equipment I have</option>':'')+EQ.map(x=>'<option'+(f.eq===x?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select><select data-lf="c" aria-label="Good for"><option value="All">Any condition</option>'+CONDS.map(x=>'<option'+(f.c===x?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div>'+
 (box==='libT'?'<button class="btn g w" data-newex style="margin:10px 0 4px">Add my own exercise</button>':'')+'<div data-res></div>'}
function libRows(box){const f=LF[box],q=f.q.toLowerCase().trim();const L=allEx().filter(e=>(f.r==='All'||e.r===f.r)&&(!f.mg||musOf(e).all.includes(f.mg))&&(f.cat==='all'||cats(e).has(f.cat))&&(f.eq==='All'||(f.eq==='Mine'?hasEq(e.eq):e.eq===f.eq))&&(f.c==='All'||(e.c||[]).includes(f.c))&&(!q||(e.n+' '+e.m+' '+e.f+' '+e.r+' '+e.eq+' '+(e.c||[]).join(' ')).toLowerCase().includes(q))).map(e=>[e,score(e)+(f.mg&&musOf(e).p[0]===f.mg?3:0)]).sort((a,b)=>b[1]-a[1]||a[0].n.localeCompare(b[0].n)).map(x=>x[0]);
 return '<p class="note">'+pl(L.length,'exercise')+(prof()?', best for you first':'')+'</p>'+L.map(e=>{const mm=S.M[e.id],rs=reasons(e);return '<div class="ex" data-ex="'+esc(e.id)+'"><div class="pic">'+thumb(e)+'</div><div><h3>'+esc(e.n)+(e.custom?' <span class="chip">Mine</span>':'')+'</h3><p>'+esc(musLine(e)+' · '+e.eq)+(mm&&(mm.vid||(mm.aud||[]).length)?' · has my media':'')+'<br>'+esc(e.f)+'</p>'+(rs.length?'<div class="tags">'+rs.map(([k,t])=>'<span class="tag '+k+'">'+esc(t)+'</span>').join('')+'</div>':'')+'</div>'+(box==='libP'?'<span class="ck'+(picked.has(e.id)?' on':'')+'">'+(picked.has(e.id)?'✓':'')+'</span>':'<span style="color:var(--mute)">›</span>')+'</div>'}).join('')}
function renderLib(box){const el=$('#'+box);if(!el)return;if(!el.dataset.ready){el.innerHTML=libShell(box);el.dataset.ready=1}el.querySelector('[data-res]').innerHTML=libRows(box)}
function libEvents(el,box){
 el.addEventListener('input',ev=>{const k=ev.target.dataset.lf;if(!k)return;LF[box][k]=ev.target.value;el.querySelector('[data-res]').innerHTML=libRows(box)});
 el.addEventListener('click',ev=>{const c=ev.target.closest('[data-r]');if(c){LF[box].r=c.dataset.r;el.querySelectorAll('[data-r]').forEach(b=>b.classList.toggle('on',b===c));el.querySelector('[data-res]').innerHTML=libRows(box);return}
  const c2=ev.target.closest('[data-c2]');if(c2){LF[box].cat=c2.dataset.c2;el.querySelectorAll('[data-c2]').forEach(b=>b.classList.toggle('on',b===c2));el.querySelector('[data-res]').innerHTML=libRows(box);return}
  if(ev.target.closest('[data-newex]')){newExercise(null);return}
  const r=ev.target.closest('[data-ex]');if(!r)return;const id=r.dataset.ex;ev.stopPropagation();
  if(box==='libP'){picked.has(id)?picked.delete(id):picked.add(id);const ck=r.querySelector('.ck');ck.classList.toggle('on',picked.has(id));ck.textContent=picked.has(id)?'✓':'';$('#pickGo').textContent='Add'+(picked.size?' ('+picked.size+')':'')}else openDet(id)})}
libEvents($('#trBody'),'libT');libEvents($('#libP'),'libP');
function pick(cb){picked=new Set();pickCb=cb;$('#pickGo').textContent='Add';$('#libP').dataset.ready='';renderLib('libP');open('sPick')}
$('#pickGo').onclick=()=>{if(!picked.size){toast('Tap exercises to select them');return}close('sPick');pickCb([...picked])};

// ================= my own exercise
const POSES={'stand>squat':'Standing squat','stand>armFwd':'Standing arm raise','stand>curl':'Standing arm curl','stand>legSide':'Standing leg lift','back>bridge':'Lying on back','side>clam':'Lying on side','four>bird':'Hands and knees','plank>plankUp':'Plank','sit>sitExt':'Seated','prone>pressUp':'Lying face down','walk>walkB':'Walking'};
function newExercise(id){editX=id?clone(S.X[id]):{id:'x'+nid(),n:'',r:trainRegion||'Knee & thigh',eq:'None',t:'r',p:'stand>squat',d:[3,10,0],m:'',f:'',c:[],s:[],custom:1,cat:trainCat==='all'?'physio':trainCat,fl:''};detId=null;
 $('#dT').textContent=id?'Edit exercise':'New exercise';$('#dAddR').hidden=true;drawStatic();const x=editX;
 $('#dBody').innerHTML='<label class="f" style="margin-top:12px">Name<input id="xN" maxlength="60" value="'+esc(x.n)+'"></label><div class="two"><label class="f">Body area<select id="xR">'+RG.map(r=>'<option'+(r===x.r?' selected':'')+'>'+esc(r)+'</option>').join('')+'</select></label><label class="f">Type<select id="xC">'+CATS.map(([k,l])=>'<option value="'+k+'"'+(k===x.cat?' selected':'')+'>'+l+'</option>').join('')+'</select></label></div>'+
 '<div class="two"><label class="f">Equipment<select id="xE">'+EQ.map(r=>'<option'+(r===x.eq?' selected':'')+'>'+esc(r)+'</option>').join('')+'</select></label><label class="f">Log it as<select id="xT"><option value="r"'+(x.t==='r'?' selected':'')+'>Weight and reps</option><option value="h"'+(x.t==='h'?' selected':'')+'>Reps with a hold</option><option value="t"'+(x.t==='t'?' selected':'')+'>Time</option></select></label></div>'+
 '<label class="f">Picture<select id="xP">'+Object.entries(POSES).map(([k,v])=>'<option value="'+k+'"'+(k===x.p?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'+
 '<div class="two"><label class="f">Sets<input id="xS" inputmode="numeric" value="'+x.d[0]+'"></label><label class="f">Reps<input id="xRp" inputmode="numeric" value="'+x.d[1]+'"></label></div><label class="f">Hold or time (seconds)<input id="xH" inputmode="numeric" value="'+x.d[2]+'"></label>'+
 '<label class="f">What it is for<textarea id="xF" rows="2" placeholder="What your physio said it helps">'+esc(id?x.f:'')+'</textarea></label><label class="f">How to do it, one step per line<textarea id="xSt" rows="4">'+esc(x.s.join('\n'))+'</textarea></label>'+
 '<p class="note">After saving, add your video and voice notes on the exercise page.</p><button class="btn w" id="xSave">Save exercise</button>'+(id?'<button class="btn red w" id="xDel" style="margin-top:10px">Delete exercise</button>':'');
 open('sDet');$('#xP').onchange=e=>{editX.p=e.target.value;drawStatic()};
 $('#xSave').onclick=()=>{const n=$('#xN').value.trim();if(!n){toast('Give it a name');return}Object.assign(editX,{n,r:$('#xR').value,cat:$('#xC').value,eq:$('#xE').value,t:$('#xT').value,p:$('#xP').value,f:$('#xF').value.trim()||'My exercise',s:$('#xSt').value.split('\n').map(s=>s.trim()).filter(Boolean),d:[+$('#xS').value||3,+$('#xRp').value||10,+$('#xH').value||0]});
  S.X[editX.id]=editX;put('X',editX.id);const id2=editX.id;editX=null;renderView();openDet(id2);toast('Exercise saved')};
 const xd=$('#xDel');if(xd){let arm=0;xd.onclick=()=>{if(!arm){arm=1;xd.textContent='Tap again to delete';return}delete S.X[editX.id];put('X',editX.id);editX=null;close('sDet');renderView()}}}
function drawStatic(){const e=editX||ex(detId);const [A,B]=poses(e);$('#dAnim').innerHTML=floor('var(--ink)')+figure(A,'var(--mute)',6,.3)+figure(B,'var(--ink)',7)}

// ================= exercise detail
function openDet(id){detId=id;editX=null;$('#dAddR').hidden=false;$('#dAddR').textContent=active?'+ Workout':'+ Routine';renderDet();open('sDet')}
function renderDet(){const id=detId,e=ex(id),m=S.M[id]||{},vu=murl(m.vid,mkey(id));$('#dT').textContent=e.n;
 const hist=wsSorted().filter(w=>w.items.some(i=>i.ex===id)).reverse(),best=bestOf(id),rs=reasons(e);
 $('#dBody').innerHTML='<div style="margin-top:12px">'+[...cats(e)].map(c=>'<span class="chip">'+esc((CATS.find(x=>x[0]===c)||[,c])[1])+'</span>').join('')+'<span class="chip">'+esc(e.r)+'</span><span class="chip">'+esc(e.eq)+'</span>'+(e.m?'<span class="chip">'+esc(e.m)+'</span>':'')+'<span class="chip">Usual dose '+esc(e.d[0]+' × '+(e.t==='t'?mmss(e.d[2]):e.d[1]+(e.t==='h'?', hold '+e.d[2]+'s':'')))+'</span></div>'+
 (rs.length?'<div class="tags">'+rs.map(([k,t])=>'<span class="tag '+k+'">'+esc(t)+'</span>').join('')+'</div>':'')+detMus(e)+
 '<div class="for"><b>What it is for</b>'+esc(e.f)+'</div>'+((e.c||[]).length?'<p class="note" style="margin:0 0 4px">Often used for</p><div>'+e.c.map(c=>'<span class="chip">'+esc(c)+'</span>').join('')+'</div>':'')+
 '<h2 style="margin-top:16px">How to do it</h2><ol class="steps">'+e.s.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol><button class="btn g s" data-ask="'+esc('How do I do '+e.n+' safely, and is it right for me?')+'">Ask Zeno about this exercise</button>'+
 '<h2 style="margin-top:18px">My video</h2>'+(vu?'<video class="vid" controls playsinline preload="metadata" src="'+esc(vu)+'"></video>':m.vid?'<p class="note">Video saved on another device.</p>':'<p class="note">Film your physio showing you, or yourself doing it right, so you remember the technique.</p>')+
 '<div class="row2"><span class="btn g s fileb">'+(m.vid?'Replace video':'Add video')+'<input type="file" accept="video/*" id="dVid" aria-label="Choose or record a video"></span>'+(m.vid?'<button class="btn red s" id="dVidRm">Remove video</button>':'')+'</div>'+
 '<h2 style="margin-top:18px">Voice notes</h2>'+((m.aud||[]).map(a=>{const u=murl(a,mkey(id,a.id));return '<div class="au"><div><span>'+esc(a.label||'Voice note')+' · '+esc(new Date(a.at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+'</span><button class="mini" data-rmaud="'+esc(a.id)+'">Delete</button></div>'+(u?'<audio controls preload="metadata" src="'+esc(u)+'"></audio>':'<p class="note">Saved on another device.</p>')+'</div>'}).join('')||'<p class="note">Record what your doctor or physio said, or talk yourself through how to do it.</p>')+
 '<label class="f" style="margin-top:8px">Label for the next note<input id="dAudL" placeholder="e.g. What the physio said"></label><div class="row2" style="margin-top:0"><span class="btn g s fileb">🎙 Record voice note<input type="file" accept="audio/*" capture id="dAud" aria-label="Record or choose a voice note"></span></div>'+
 '<h2 style="margin-top:18px">My notes</h2><textarea id="dNote" rows="3" placeholder="Tips, cues, what the doctor said">'+esc(m.note||'')+'</textarea>'+(dict?'<div class="row2"><button class="btn g s" id="dDict">🎙 Speak a note</button><span class="note" id="dDictS"></span></div>':'')+
 '<h2 style="margin-top:18px">My history</h2>'+(best?'<div class="tiles"><div><b>'+esc(best.label)+'</b><span>best set</span></div><div><b>'+hist.length+'</b><span>'+(hist.length===1?'workout':'workouts')+'</span></div></div>':'')+(hist.length>1?'<div class="fig"><svg id="dChart"></svg></div>':'')+
 (hist.slice(0,15).map(w=>'<div class="hist"><b>'+esc(parseK(w.date).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}))+'</b> · '+esc(w.name)+'<br><span class="note">'+esc(w.items.filter(i=>i.ex===id).flatMap(i=>i.sets.filter(s=>s.done)).map(s=>fmtSet(e,s)).join(', '))+'</span></div>').join('')||'<p class="note">Not done yet.</p>')+
 (e.custom?'<button class="btn g w" id="dEdit" style="margin-top:14px">Edit this exercise</button>':'');
 $('#dVid').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;toast('Saving video…');try{const r=await storeFile(f,mkey(id));S.M[id]=Object.assign(S.M[id]||{},{vid:r});put('M',id);if(detId===id)renderDet();toast(r.a?'Video saved':'Video saved on this phone')}catch(err){toast('Could not save that video. Try a shorter clip.')}};
 const rm=$('#dVidRm');if(rm)rm.onclick=()=>{if(S.M[id].vid.l)dropLocal(mkey(id));delete S.M[id].vid;put('M',id);renderDet()};
 $('#dAud').onchange=async ev=>{const f=ev.target.files[0];if(!f)return;toast('Saving voice note…');const aid=nid(),label=$('#dAudL').value.trim();try{const r=await storeFile(f,mkey(id,aid));const mm=S.M[id]=S.M[id]||{};mm.aud=mm.aud||[];mm.aud.push(Object.assign({id:aid,at:Date.now(),label:label||'Voice note'},r));put('M',id);if(detId===id)renderDet();toast('Voice note saved')}catch(err){toast('Could not save that recording')}};
 $('#dBody').querySelectorAll('[data-rmaud]').forEach(b=>b.onclick=()=>{const mm=S.M[id],a=mm.aud.find(x=>x.id===b.dataset.rmaud);if(a&&a.l)dropLocal(mkey(id,a.id));mm.aud=mm.aud.filter(x=>x!==a);put('M',id);renderDet()});
 let nt;$('#dNote').oninput=ev=>{const v=ev.target.value;clearTimeout(nt);nt=setTimeout(()=>{S.M[id]=Object.assign(S.M[id]||{},{note:v});put('M',id)},500)};
 const dd=$('#dDict');if(dd)dd.onclick=()=>{dictTarget='#dNote';if(dd.dataset.on){dict.stop().catch(()=>{});return}dict.start().catch(err=>{const s=$('#dDictS');if(s)s.textContent=err&&err.code==='not_granted'?'Microphone not allowed':''})};
 const de=$('#dEdit');if(de)de.onclick=()=>newExercise(id);
 drawDetChart(hist.slice().reverse(),e)}
$('#dBody').addEventListener('click',ev=>{if(ev.target.closest('[data-ask]'))close('sDet')},true);
function detMus(e){const m=musOf(e);if(!m.all.length)return '';const map={};m.p.forEach(k=>map[k]=2);m.s.forEach(k=>map[k]=1);return '<div class="dmus"><div>'+bodySvg(map,{labels:false})+'</div><div><p class="lab" style="margin-top:0">Primary</p><p class="mtag p">'+m.p.map(k=>esc(MGN[k])).join(', ')+'</p>'+(m.s.length?'<p class="lab">Secondary</p><p class="mtag">'+m.s.map(k=>esc(MGN[k])).join(', ')+'</p>':'')+'</div></div>'}
function bestOf(id){const e=ex(id);let b=null;wsSorted().forEach(w=>w.items.filter(i=>i.ex===id).forEach(i=>i.sets.filter(s=>s.done&&s.t!=='W').forEach(s=>{const v=e.t==='r'?(+s.kg||0)*1000+(+s.reps||0):e.t==='h'?(+s.secs||0)*100+(+s.reps||0):(+s.secs||0);if(!b||v>b.v)b={v,label:fmtSet(e,s)}})));return b}
function drawDetChart(hist,e){const s=$('#dChart');if(!s)return;const useKg=e.t==='r'&&hist.some(w=>w.items.some(i=>i.ex===e.id&&i.sets.some(x=>+x.kg)));
 const pts=hist.map(w=>{const sets=w.items.filter(i=>i.ex===e.id).flatMap(i=>i.sets.filter(x=>x.done));return {k:w.date,v:Math.max(0,...sets.map(x=>useKg?+x.kg||0:e.t==='r'?+x.reps||0:+x.secs||0))}});
 lineChart(s,pts,useKg?'Top weight ('+S.set.unit+')':e.t==='r'?'Most reps':'Longest (s)')}
function lineChart(s,pts,label,max,min){const draw=()=>{const W=s.clientWidth,H=s.clientHeight;if(!W||!s.isConnected)return;const m={l:38,r:12,t:24,b:22};
  if(pts.length<2){s.innerHTML='<text x="'+W/2+'" y="'+H/2+'" text-anchor="middle">Log two entries to see a trend</text>';return}
  const vs=pts.map(p=>p.v),lo=min!=null?min:0,hi=max||Math.max(1,...vs)*1.05,X=i=>m.l+i*(W-m.l-m.r)/(pts.length-1),Y=v=>m.t+(hi-v)*(H-m.t-m.b)/(hi-lo||1);
  const tk=[lo,(lo+hi)/2,hi].map(v=>Math.round(v*10)/10);let g=tk.map(v=>'<line x1="'+m.l+'" x2="'+(W-m.r)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--line)"/><text x="'+(m.l-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>').join('');
  const path=pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+','+Y(p.v).toFixed(1)).join('');
  g+='<path d="'+path+'L'+X(pts.length-1)+','+Y(lo)+'L'+X(0)+','+Y(lo)+'Z" fill="var(--acc)" fill-opacity=".12"/><path d="'+path+'" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round"/>'+pts.map((p,i)=>'<circle cx="'+X(i)+'" cy="'+Y(p.v)+'" r="3.5" fill="var(--acc)"/>').join('');
  const fmt=k=>parseK(k).toLocaleDateString(undefined,{day:'numeric',month:'short'});
  g+='<text x="'+m.l+'" y="14">'+esc(label)+'</text><text x="'+m.l+'" y="'+(H-4)+'">'+fmt(pts[0].k)+'</text><text x="'+(W-m.r)+'" y="'+(H-4)+'" text-anchor="end">'+fmt(pts[pts.length-1].k)+'</text>';s.innerHTML=g};
 if(s._ro)s._ro.disconnect();s._ro=new ResizeObserver(draw);s._ro.observe(s);draw()}
$('#dAddR').onclick=()=>{if(active){addToActive([detId]);close('sDet');return}const R=Object.values(S.R);
 $('#rtPickList').innerHTML=R.map(r=>'<button class="card" style="width:100%;text-align:left;cursor:pointer;font:inherit" data-rt="'+esc(r.id)+'"><h3>'+esc(r.name)+'</h3><p class="note" style="margin:2px 0 0">'+esc(pl(r.items.length,'exercise'))+'</p></button>').join('')+'<button class="btn g w" data-rt="__new">New routine with this exercise</button>';open('sRtPick')};
$('#rtPickList').onclick=ev=>{const b=ev.target.closest('[data-rt]');if(!b)return;const e=ex(detId);close('sRtPick');
 if(b.dataset.rt==='__new'){close('sDet');editRoutine(null);ed.items.push({ex:e.id,rest:S.set.rest,sets:newSetsFor(e)});renderEd();return}
 const r=S.R[b.dataset.rt];r.items.push({ex:e.id,rest:S.set.rest,sets:newSetsFor(e)});put('R',r.id);toast('Added to '+r.name)};

// ================= workout log
function prevSet(exId,j){const w=wsSorted().filter(w=>w.items.some(i=>i.ex===exId)).pop();if(!w)return '';const sets=w.items.filter(i=>i.ex===exId).flatMap(i=>i.sets.filter(s=>s.done));const s=sets[j]||sets[sets.length-1];return s?fmtSet(ex(exId),s):''}
function startWorkout(rid,exIds){if(active){toast('Finish or discard the workout in progress first');openLog();return}const r=rid?S.R[rid]:null;
 active={id:nid(),rid:rid||null,name:r?r.name:'',date:today(),start:Date.now(),items:r?clone(r.items).map(i=>(i.sets.forEach(s=>s.done=false),i)):[]};
 if(exIds)exIds.forEach(id=>active.items.push({ex:id,rest:S.set.rest,sets:newSetsFor(ex(id))}));if(exIds&&!r)active.name=ex(exIds[0]).n;
 saveLocal();openLog();if(!r&&!exIds)pick(addToActive)}
$('#resume').onclick=()=>openLog();
function openLog(){$('#logName').value=active.name;renderLog();open('sLog');try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}}
function renderLog(){$('#logList').innerHTML=setTable(active.items,'log');logSum()}
function doneW(){return {items:active.items.map(i=>({ex:i.ex,sets:i.sets.filter(s=>s.done)}))}}
function logSum(){let n=0,v=0;active.items.forEach(i=>i.sets.forEach(s=>{if(s.done){n++;if(s.t!=='W')v+=(+s.kg||0)*(+s.reps||0)}}));$('#lsVol').textContent=Math.round(v).toLocaleString()+' '+S.set.unit;$('#lsSets').textContent=n;$('#lsBody').innerHTML=bodySvg(setsByMuscle([doneW()],ex),{labels:false});$('#logSum').textContent='Tap a set number for warm-up, drop or failure sets, and the gauge to rate effort (RPE).'}
$('#lsBody').onclick=()=>{const m=setsByMuscle([doneW()],ex);$('#musBody').innerHTML='<div class="sbody">'+bodySvg(m)+'</div>'+muscleTable(m,99,true);open('sMus')};
tableEvents($('#logList'),()=>active.items,()=>{saveLocal();renderLog()},'log');
$('#logName').oninput=e=>{active.name=e.target.value;saveLocal()};
function addToActive(ids){ids.forEach(id=>active.items.push({ex:id,rest:S.set.rest,sets:newSetsFor(ex(id))}));saveLocal();renderLog();if(!$('#sLog').classList.contains('on'))openLog();toast('Added to workout')}
$('#logAdd').onclick=()=>pick(addToActive);
$('#logMin').onclick=()=>{close('sLog');renderView()};
let discArm=0;$('#logDisc').onclick=()=>{if(!discArm){discArm=1;$('#logDisc').textContent='Tap again to discard';setTimeout(()=>{discArm=0;$('#logDisc').textContent='Discard workout'},3000);return}active=null;saveLocal();stopRest();close('sLog');renderView();toast('Workout discarded')};
let restEnd=0,restTot=0;
function startRest(s){if(!s)return;restTot=s;restEnd=Date.now()+s*1000;$('#restBar').hidden=false;tickRest()}
function stopRest(){restEnd=0;$('#restBar').hidden=true}
function tickRest(){if(!restEnd)return;const left=(restEnd-Date.now())/1000;if(left<=0){stopRest();beep(880);setTimeout(()=>beep(1100),250);say('Rest over');return}$('#restT').textContent=mmss(Math.ceil(left));$('#restFill').style.width=Math.min(100,left/restTot*100)+'%'}
$('#rM').onclick=()=>{restEnd-=15000;tickRest()};$('#rP').onclick=()=>{restEnd+=15000;restTot+=15;tickRest()};$('#rS').onclick=stopRest;
setInterval(()=>{if(active){const t=mmss((Date.now()-active.start)/1000);$('#logClock').textContent=t;if(!$('#resume').hidden)$('#resumeT').textContent=(active.name||'Workout')+' in progress · '+t}tickRest()},250);
let fPain=null,fEff=null;
$('#logFin').onclick=()=>{const n=active.items.reduce((a,i)=>a+i.sets.filter(s=>s.done).length,0);if(!n){toast('Tick at least one set as done');return}
 const mins=Math.max(1,Math.round((Date.now()-active.start)/6e4));$('#fT').textContent=active.name||'Workout done';$('#fSum').textContent=pl(active.items.filter(i=>i.sets.some(s=>s.done)).length,'exercise')+' · '+pl(n,'set')+' · '+pl(mins,'minute');
 fPain=null;fEff=null;$('#fNote').value='';[['#fPain',v=>fPain=v],['#fEff',v=>fEff=v]].forEach(([sel,set])=>{const el=$(sel);el.innerHTML=[...Array(11)].map((_,i)=>'<button data-v="'+i+'">'+i+'</button>').join('');el.onclick=ev=>{const v=ev.target.dataset.v;if(v==null)return;set(+v);el.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===ev.target))}});open('sFin')};
$('#fSave').onclick=()=>{const w=clone(active);w.end=Date.now();w.name=(w.name||'').trim()||'Workout';w.items=w.items.map(i=>(i.sets=i.sets.filter(s=>s.done),i)).filter(i=>i.sets.length);w.pain=fPain;w.effort=fEff;w.note=$('#fNote').value.trim();
 S.W[w.id]=w;put('W',w.id);famPush();active=null;saveLocal();stopRest();close('sFin');close('sLog');calSel=w.date;renderView();say('Workout saved. Well done');openDone(w);if(fPain>=7)toast('Pain is high: ease off and tell your physio')};

// ================= coach mode
function openCoach(i){const it=active.items[i],e=ex(it.ex);const j=it.sets.findIndex(s=>!s.done);if(j<0){toast('All sets done. Add a set to coach another.');return}
 const s=it.sets[j];C={i,j,e,target:e.t==='t'?(+s.secs||e.d[2]):(+s.reps||e.d[1]),hold:e.t==='h'?(+s.secs||e.d[2]):0,n:0,mode:'ready',t:0,phase:0,run:false,left:0,vid:false};
 $('#cName').textContent=e.n;$('#cMeta').textContent='Set '+(j+1)+' of '+it.sets.length+(s.kg?' · '+s.kg+' '+S.set.unit:'');$('#cPos').textContent=active.name||'Workout';$('#cPlay').textContent='Start';$('#cVoice').textContent=S.set.voice?'Voice on':'Voice off';$('#cTap').textContent=e.t==='t'?'+10s':'+1';
 const m=S.M[e.id]||{},vu=murl(m.vid,mkey(e.id));$('#cSwap').hidden=!vu;if(vu)$('#cVid').src=vu;showStage();open('sCoach');cui()}
function showStage(){const v=$('#cVid');v.hidden=!C.vid;$('#cStage').style.visibility=C.vid?'hidden':'visible';$('#cSwap').textContent=C.vid?'Figure':'My video';if(C.vid)v.play().catch(()=>{});else v.pause()}
$('#cSwap').onclick=()=>{C.vid=!C.vid;showStage()};
function cui(){const e=C.e;let big,cue;
 if(C.mode==='count'){big=Math.ceil(C.left);cue='<b>Get ready</b>'}else if(C.mode==='hold'){big=Math.ceil(C.left)+'<small>s</small>';cue='<b>Hold</b>'+(C.n+1)+' of '+C.target}
 else if(C.mode==='done'){big='✓';cue='<b>Set done</b>Rest timer started'}else if(e.t==='t'){big=mmss(Math.max(0,C.target-C.t));cue='<b>'+(C.mode==='ready'?'Ready':'Keep going')+'</b>'+mmss(C.target)+' total'}
 else{big=C.n+'<small>/'+C.target+'</small>';cue=C.mode==='ready'?'<b>Ready</b>Press start':e.t==='h'?'<b>Into position</b>':'<b>'+(C.up?'Up':'Down')+'</b>Slow and controlled'}
 $('#cBig').innerHTML=big;$('#cCue').innerHTML=cue}
function cRep(){C.n++;if(C.e.t!=='h')say(C.n);if(C.n>=C.target)cFinish();else{C.mode='work';C.t=0}}
function cFinish(){const it=active.items[C.i],s=it.sets[C.j];s.done=true;if(C.e.t==='t')s.secs=Math.round(Math.min(C.t,C.target))||s.secs;else s.reps=C.n||s.reps;
 C.mode='done';C.run=false;beep(660);say('Set done');saveLocal();renderLog();if(s.t!=='D')startRest(+it.rest||0);cui();const me=C;setTimeout(()=>{if(C===me){$('#cVid').pause();C=null;close('sCoach')}},1500)}
function cStep(dt){if(!C.run)return;const T=Math.max(1,+S.set.tempo||3);
 if(C.mode==='count'){const b=Math.ceil(C.left);C.left-=dt;if(Math.ceil(C.left)<b&&C.left>0)say(Math.ceil(C.left));if(C.left<=0){C.mode='work';C.t=0;beep();say(C.e.t==='h'?'Into position':'Go')}}
 else if(C.mode==='work'){C.t+=dt;
  if(C.e.t==='t'){C.phase=(1-Math.cos(C.t*Math.PI))/2;const r=C.target-C.t,a=Math.ceil(r),b=Math.ceil(r+dt);if(a!==b&&r>0&&(a<=3||a%60===0))say(a>=60?pl(a/60,'minute')+' left':a);if(C.t>=C.target)cFinish()}
  else if(C.e.t==='h'){C.phase=Math.min(1,C.t/1.2);if(C.t>=1.2){C.mode='hold';C.left=C.hold;say('Hold')}}
  else{C.up=C.t<T/2;C.phase=C.t<T/2?C.t/(T/2):Math.max(0,2-C.t/(T/2));if(C.t>=T){C.phase=0;cRep()}}}
 else if(C.mode==='hold'){const b=Math.ceil(C.left);C.left-=dt;C.phase=1;const n=Math.ceil(C.left);if(n!==b&&C.left>0&&(C.hold<=10||n<=3||n%5===0))say(n);if(C.left<=0){beep();say('And relax');C.mode='back';C.t=0}}
 else if(C.mode==='back'){C.t+=dt;C.phase=Math.max(0,1-C.t/1.2);if(C.t>=1.2){C.phase=0;cRep()}}}
$('#cPlay').onclick=()=>{if(C.mode==='done')return;if(C.mode==='ready'){C.mode='count';C.left=3;C.run=true;beep();say(C.e.n+'. Get ready')}else C.run=!C.run;$('#cPlay').textContent=C.run?'Pause':'Resume';if(!C.run)try{speechSynthesis.cancel()}catch(e){}};
$('#cTap').onclick=()=>{if(C.mode==='done')return;if(C.mode==='ready'||C.mode==='count'){C.mode='work';C.t=0;C.run=true;$('#cPlay').textContent='Pause'}if(C.e.t==='t'){C.t+=10;return}C.t=0;C.phase=0;if(C.e.t==='h'){say(C.n+1);C.mode='work'}cRep()};
$('#cDone').onclick=()=>{if(C.mode!=='done')cFinish()};
$('#cClose').onclick=()=>{try{speechSynthesis.cancel()}catch(e){}$('#cVid').pause();C=null;close('sCoach')};
$('#cVoice').onclick=()=>{S.set.voice=!S.set.voice;$('#cVoice').textContent=S.set.voice?'Voice on':'Voice off';put('set')};
(function loop(){let last=performance.now();const fr=now=>{const dt=Math.min(.1,(now-last)/1000);last=now;
 if(C&&$('#sCoach').classList.contains('on')){cStep(dt);if(C){const [A,B]=poses(C.e);$('#cStage').innerHTML=floor('#fff')+figure(A,'#fff',6,.14)+figure(lerp(A,B,ease(C.phase)),'#fff',7);cui()}}
 else if(detId&&$('#sDet').classList.contains('on')){const [A,B]=poses(ex(detId));const ph=reduce?1:(1-Math.cos(now/1000*Math.PI*2/3))/2;$('#dAnim').innerHTML=floor('var(--ink)')+figure(A,'var(--mute)',6,.25)+figure(lerp(A,B,ease(ph)),'var(--ink)',7)}
 requestAnimationFrame(fr)};requestAnimationFrame(fr)})();

// ================= Food
let craveSel=null;
function renderFood(){const t=targets(),tt=totals(),d=day(),p=prof(),mp=mealPlan(today());let h='';
 h+='<div class="rings">'+ring(tt.kcal,t?t.kcal:2000,'Calories','')+ring(tt.p,t?t.protein:60,'Protein','g','#2f7de1')+ring(tt.c,t?t.kcal*.5/4:250,'Carbs','g','#d99a00')+ring(d.water,t?t.water:2500,'Water','ml','#25a7c7')+'</div>';
 h+='<div class="row2 qk"><button class="btn s" id="fAdd" style="flex:1">+ Log food</button><button class="mini" data-water="250">+ Water</button><button class="mini" data-water="-250">− Water</button></div>'+waterBox();
 if(!p)h+='<p class="note">Build your profile so the meal plan matches your diet, allergies and calorie target.</p>';
 h+='<h2 style="margin-top:18px">Today\'s meal plan</h2><p class="note" style="margin-top:0">'+esc((DIETS.find(x=>x[0]===(p&&p.diet))||[,'Mixed'])[1])+(t?' · '+t.kcal.toLocaleString()+' kcal, '+t.protein+' g protein':'')+'. Tap Ate it to log, or swap for another idea.</p>';
 h+=SLOTS.map(([sl,name])=>{const items=mp[sl]||[],kc=items.reduce((a,f)=>a+f.kcal,0),pr=items.reduce((a,f)=>a+f.p,0),logged=d.food.filter(f=>f.slot===sl);
  return '<div class="meal"><div class="rt"><div><h3>'+name+'</h3><p class="note" style="margin:0">'+kc+' kcal · '+pr+' g protein</p></div><div class="row2" style="margin:0"><button class="mini" data-swap="'+sl+'">Swap</button><button class="mini" data-ate="'+sl+'">Ate it</button></div></div><ul>'+items.map(f=>'<li>'+esc(f.n)+' <em>'+esc(f.sv)+' · '+f.kcal+' kcal</em></li>').join('')+'</ul>'+(logged.length?'':usualBtns(sl,1,'sm'))+
  (logged.length?'<div class="logged">'+logged.map(f=>'<span>✓ '+esc(f.n)+(f.q&&f.q!=1?' × '+f.q:'')+' · '+Math.round(f.kcal*(f.q||1))+' kcal <button class="x2" data-rmf="'+esc(f.id)+'" aria-label="Remove">×</button></span>').join('')+'</div>':'')+'</div>'}).join('');
 const other=d.food.filter(f=>!SLOTS.some(s=>s[0]===f.slot));if(other.length)h+='<div class="meal"><h3>Other</h3><div class="logged">'+other.map(f=>'<span>✓ '+esc(f.n)+' · '+Math.round(f.kcal*(f.q||1))+' kcal <button class="x2" data-rmf="'+esc(f.id)+'">×</button></span>').join('')+'</div></div>';
 h+='<h2 style="margin-top:22px">Craving something?</h2><p class="note" style="margin-top:0">Tell me what you feel like and I\'ll suggest something healthier that still hits the spot.</p><div class="chips wrap">'+CRAVE.map(([k,l])=>'<button data-crave="'+k+'" class="'+(craveSel===k?'on':'')+'">'+esc(l)+'</button>').join('')+'</div><div id="craveOut"></div>';
 h+='<h2 style="margin-top:22px">Nutrition basics</h2><ul class="tips"><li>Build each plate as half vegetables, a quarter protein, a quarter grains.</li><li>Get protein at every meal: dal, paneer, curd, eggs, chicken, fish, soya, sprouts.</li><li>Drink water before meals and swap sugary drinks for chaas, lemon water or coconut water.</li><li>Fried snacks and sweets are fine sometimes. Plan them in rather than banning them.</li></ul>';
 $('#fBody').innerHTML=h;if(craveSel)showCrave(craveSel)}
const MOVE={sweet:['Drink a glass of water and wait 10 minutes. Many cravings pass.','Take a 10-minute brisk walk. It lowers sugar cravings.'],chocolate:['Have 2 squares of dark chocolate slowly, not the whole bar.','Brush your teeth after dinner to signal the kitchen is closed.'],salty:['You may be thirsty: have chaas or lemon water.','Stand up and do 20 squats while you decide.'],crunchy:['Crunch on cucumber or carrot sticks first.','Chew slowly and put the bowl away after one serving.'],spicy:['Go for a chaat with sprouts or fruit rather than fried namkeen.'],creamy:['Hung curd or a lassi with no added sugar feels indulgent.'],cold:['Freeze banana slices for instant "ice cream".','Chilled coconut water beats a cold drink.'],bored:['Bored eating is common. Try 5 minutes of belly breathing.','Walk around the block or call a friend, then decide if you are hungry.','Rate your hunger from 1 to 10. Below 5? Have water and wait.']};
function showCrave(k){const p=prof();const L=FOODS.filter(f=>foodOk(f)&&(k==='bored'?['chana','makhana','popcorn','fchaat','chaas','apple'].includes(f.id):(f.tags||'').split(' ').includes(k))).sort((a,b)=>a.kcal-b.kcal).slice(0,5);
 $('#craveOut').innerHTML='<div class="card">'+(L.length?'<p class="lab" style="margin-top:0">Try instead</p>'+L.map(f=>'<div class="fr"><span>'+esc(f.n)+' <em>'+esc(f.sv)+' · '+f.kcal+' kcal · '+f.p+' g protein</em></span><button class="mini" data-logf="'+esc(f.id)+'">Log it</button></div>').join(''):'')+'<p class="lab">Or do this</p><ul class="tips">'+(MOVE[k]||[]).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><button class="btn g s" data-ask="'+esc('I feel like having something '+((CRAVE.find(c=>c[0]===k)||[,''])[1]).toLowerCase()+'. What should I have?')+'">Ask Zeno for more ideas</button></div>'}
$('#fBody').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const d=day();
 if(b.dataset.water){addWater(+b.dataset.water);return}
 if(b.id==='fAdd'){openFoodAdd();return}
 if(b.dataset.swap){d.ms=d.ms||{};d.ms[b.dataset.swap]=(d.ms[b.dataset.swap]||0)+1;put('D',today());renderFood();return}
 if(b.dataset.ate){const sl=b.dataset.ate;(mealPlan(today())[sl]||[]).forEach(f=>d.food.push({id:nid(),fid:f.id,n:f.n,kcal:f.kcal,p:f.p,c:f.c,f:f.f,q:1,slot:sl}));put('D',today());renderFood();toast('Logged');return}
 if(b.dataset.rmf){d.food=d.food.filter(f=>f.id!==b.dataset.rmf);put('D',today());renderFood();return}
 if(b.dataset.crave){craveSel=craveSel===b.dataset.crave?null:b.dataset.crave;renderFood();return}
 if(b.dataset.logf){const f=FOODS.find(x=>x.id===b.dataset.logf);d.food.push({id:nid(),fid:f.id,n:f.n,kcal:f.kcal,p:f.p,c:f.c,f:f.f,q:1,slot:'s'});put('D',today());renderFood();toast('Logged as a snack')}});
function slotNow(){const h=new Date().getHours();return h<11?'b':h<16?'l':h<19?'s':'d'}
function openFoodAdd(){$('#faQ').value='';$('#faSlot').value=slotNow();$('#faOut').innerHTML='';renderFa();$('#faAI').hidden=!sample;open('sFood')}
function renderFa(){const q=$('#faQ').value.toLowerCase().trim();const L=FOODS.filter(f=>!q||f.n.toLowerCase().includes(q)).sort((a,b)=>foodOk(b)-foodOk(a)).slice(0,30);
 FREQ=q?[]:frequentFoods(8);$('#faList').innerHTML=(FREQ.length?'<p class="lab">Your frequent foods</p>'+FREQ.map((x,i)=>'<div class="fr"><span>'+esc(x.f.n)+' <em>'+Math.round(x.f.kcal)+' kcal · '+Math.round(x.f.p||0)+' g protein · '+x.n+'× lately</em></span><button class="mini" data-freq="'+i+'">Add</button></div>').join('')+'<p class="lab">All foods</p>':'')+L.map(f=>'<div class="fr"><span>'+esc(f.n)+' <em>'+esc(f.sv)+' · '+f.kcal+' kcal · '+f.p+' g protein</em></span><button class="mini" data-addf="'+esc(f.id)+'">Add</button></div>').join('')+(q&&!L.length?'<p class="note">Not in the list. Add it by hand below or ask Zeno to estimate it.</p>':'')}
$('#faQ').oninput=renderFa;
$('#faList').onclick=ev=>{const fq=ev.target.closest('[data-freq]');if(fq){const x=FREQ[+fq.dataset.freq];if(!x)return;const f=x.f,q=parseFloat($('#faQty').value)||1;day().food.push({id:nid(),fid:f.fid,n:f.n,kcal:f.kcal,p:f.p||0,c:f.c||0,f:f.f||0,q,slot:$('#faSlot').value});put('D',today());toast(f.n+' logged');renderView();return}const b=ev.target.closest('[data-addf]');if(!b)return;const f=FOODS.find(x=>x.id===b.dataset.addf),q=parseFloat($('#faQty').value)||1;day().food.push({id:nid(),fid:f.id,n:f.n,kcal:f.kcal,p:f.p,c:f.c,f:f.f,q,slot:$('#faSlot').value});put('D',today());toast(f.n+' logged');renderView()};
$('#faMan').onclick=()=>{const n=$('#fmN').value.trim(),k=parseFloat($('#fmK').value);if(!n||!(k>=0)){toast('Enter a name and calories');return}day().food.push({id:nid(),n,kcal:k,p:parseFloat($('#fmP').value)||0,c:0,f:0,q:1,slot:$('#faSlot').value});put('D',today());$('#fmN').value='';$('#fmK').value='';$('#fmP').value='';toast(n+' logged');renderView()};
$('#faEst').onclick=()=>estimateFood($('#faDesc').value.trim(),null);
$('#faPhoto').onchange=ev=>{const f=ev.target.files[0];if(f)estimateFood($('#faDesc').value.trim(),f);ev.target.value=''};
async function estimateFood(desc,img){if(!sample){toast('Zeno is not available here');return}if(!desc&&!img){toast('Describe what you ate or add a photo');return}
 $('#faOut').innerHTML='<p class="note">Zeno is estimating…</p>';
 try{const opts={modelTier:'default',cache:false};if(img){const lim=await sample.limits().catch(()=>({}));if(!lim||!lim.images){$('#faOut').innerHTML='<p class="note">Photos are not available here. Describe the meal instead.</p>';return}opts.images=[img]}
  const v=await sample.json('You are a nutritionist who knows Indian home and restaurant food. Estimate the nutrition of this meal'+(img?' shown in the photo':'')+'. Description from the user: "'+desc.replace(/"/g,"'")+'". Split it into separate items with realistic portions. Reply with JSON only: {"items":[{"name":string,"portion":string,"kcal":number,"protein":number,"carbs":number,"fat":number}],"note":string (one short tip, under 20 words)}',opts);
  const items=(v&&v.items||[]).filter(x=>x&&x.name).slice(0,10);if(!items.length){$('#faOut').innerHTML='<p class="note">Could not estimate that. Try describing it differently.</p>';return}
  faPending=items.map(x=>({id:nid(),n:String(x.name).slice(0,60)+(x.portion?' ('+String(x.portion).slice(0,30)+')':''),kcal:Math.max(0,Math.round(+x.kcal||0)),p:Math.max(0,Math.round(+x.protein||0)),c:Math.round(+x.carbs||0),f:Math.round(+x.fat||0),q:1}));
  $('#faOut').innerHTML='<div class="card">'+faPending.map(f=>'<div class="fr"><span>'+esc(f.n)+' <em>'+f.kcal+' kcal · '+f.p+' g protein</em></span></div>').join('')+'<p class="note">Total about '+faPending.reduce((a,f)=>a+f.kcal,0)+' kcal. '+esc(v.note||'')+'</p><button class="btn s" id="faLogAll">Log these</button></div>';
  $('#faLogAll').onclick=()=>{faPending.forEach(f=>day().food.push(Object.assign(f,{slot:$('#faSlot').value})));put('D',today());faPending=[];$('#faOut').innerHTML='';$('#faDesc').value='';toast('Logged');renderView()}}
 catch(e){$('#faOut').innerHTML='<p class="note">'+(e&&e.code==='rate_limited'?'Zeno is busy. Try again in a minute.':e&&e.code==='not_granted'?'Zeno is turned off for this page.':'Could not reach Zeno. Log it by hand below.')+'</p>'}}
let faPending=[];

// ================= Zeno, the AI coach
let zBusy=false,zImg=null,zAbort=null,dictTarget=null;
const ZQ=['I want to lose weight','Build me a plan for my bad knee','Make a 20-minute home workout','What should I eat for dinner tonight?','I feel like something sweet','How do I warm up before running?'];
function renderZeno(){const box=$('#zMsgs');if(!sample){$('#zOff').hidden=false}
 box.innerHTML=(S.chat.length?'':'<div class="zintro"><div class="zav">Z</div><p><b>Hi'+(prof()&&prof().name?' '+esc(prof().name):'')+', I\'m Zeno.</b> I think like a sports physio, a strength coach and a nutritionist together. Tell me how you feel, what hurts, what you want to achieve or what you\'re craving.'+(prof()?'':' If you haven\'t built your profile, I\'ll ask a few questions first.')+'</p></div>')+
 S.chat.map((m,i)=>'<div class="msg '+m.r+'">'+(m.img?'<p class="note">📷 Photo attached</p>':'')+'<div class="bub">'+(m.r==='a'?md(m.t||''):esc(m.t))+'</div>'+(m.cards||[]).map((c,j)=>card(c,i,j)).join('')+'</div>').join('');
 $('#zQuick').innerHTML=ZQ.map(q=>'<button data-zq="'+esc(q)+'">'+esc(q)+'</button>').join('');$('#zMic').hidden=!dict;$('#zCam').hidden=!sample;$('#zSpk').textContent=S.set.zvoice?'🔊':'🔈';$('#zSpk').setAttribute('aria-label',S.set.zvoice?'Read replies aloud: on':'Read replies aloud: off');
 requestAnimationFrame(zDown)}
function zDown(){const sc=$('#zScroll');if(sc)sc.scrollTop=sc.scrollHeight}
function card(c,i,j){const st=c.st||'new',btn=st==='new'?'':'<p class="note">'+(st==='done'?'✓ Applied':'Dismissed')+'</p>';const act=(label)=>st==='new'?'<div class="row2"><button class="btn s" data-capply="'+i+'.'+j+'">'+label+'</button><button class="mini" data-cno="'+i+'.'+j+'">Not now</button></div>':btn;
 if(c.type==='routine'){return '<div class="zcard"><p class="lab">Suggested routine</p><input class="rname" data-cname="'+i+'.'+j+'" placeholder="Name it" value="'+esc(c.name||'')+'"'+(st!=='new'?' disabled':'')+'><ol class="plist">'+c.items.map(it=>{const e=ex(it.ex),s=it.sets[0];return '<li>'+esc(e.n)+' <em>'+esc(it.sets.length+' × '+(e.t==='t'?mmss(+s.secs):e.t==='h'?s.reps+' × '+s.secs+'s':s.reps)+(s.kg?' @ '+s.kg+' '+S.set.unit:''))+'</em></li>'}).join('')+'</ol>'+act('Save routine')+'</div>'}
 if(c.type==='food')return '<div class="zcard"><p class="lab">Log to today</p>'+c.items.map(f=>'<div class="fr"><span>'+esc(f.n)+' <em>'+f.kcal+' kcal · '+f.p+' g protein</em></span></div>').join('')+'<p class="note">Total '+c.items.reduce((a,f)=>a+f.kcal,0)+' kcal</p>'+act('Log these')+'</div>';
 if(c.type==='targets')return '<div class="zcard"><p class="lab">New daily targets</p>'+Object.entries(c.t).map(([k,v])=>'<div class="fr"><span>'+esc({kcal:'Calories',protein:'Protein (g)',steps:'Steps',water:'Water (ml)'}[k]||k)+'</span><b>'+esc(v)+'</b></div>').join('')+act('Use these targets')+'</div>';
 if(c.type==='profile')return '<div class="zcard"><p class="lab">Update my profile</p>'+Object.entries(c.f).map(([k,v])=>'<div class="fr"><span>'+esc(PLABEL[k]||k)+'</span><b>'+esc(Array.isArray(v)?v.join(', '):typeof v==='object'?Object.entries(v).map(([a,b])=>a+' '+b+'/10').join(', '):v)+'</b></div>').join('')+act('Update profile')+'</div>';
 return ''}
const PLABEL={name:'Name',age:'Age',sex:'Sex',h:'Height (cm)',w:'Weight (kg)',tw:'Target weight (kg)',goal:'Goal',level:'Experience',act:'Daily activity',place:'Where you train',equip:'Equipment',days:'Days a week',mins:'Minutes per session',pain:'Pain areas',conds:'Conditions',med:'Health flags',diet:'Diet',allergy:'Allergies',sleep:'Sleep (h)',stress:'Stress (1 to 5)',likes:'Foods you love'};
$('#zMsgs').addEventListener('click',ev=>{const a=ev.target.closest('[data-capply]'),n=ev.target.closest('[data-cno]');const ref=(a||n);if(!ref)return;const [i,j]=(a?a.dataset.capply:n.dataset.cno).split('.').map(Number);const c=S.chat[i].cards[j];
 if(n){c.st='no';put('chat');renderZeno();return}
 if(c.type==='routine'){const nm=($('[data-cname="'+i+'.'+j+'"]').value||'').trim();if(!nm){toast('Give the routine a name');return}const id=nid();S.R[id]={id,name:nm,items:c.items,at:Date.now()};put('R',id);c.name=nm;toast('Routine saved to Train')}
 if(c.type==='food'){c.items.forEach(f=>day().food.push(Object.assign(clone(f),{id:nid(),slot:f.slot||slotNow(),q:1})));put('D',today());toast('Logged to today')}
 if(c.type==='targets'){if(!S.prof){toast('Build your profile first');return}S.prof.tgt=Object.assign(S.prof.tgt||{},c.t);put('prof');toast('Targets updated')}
 if(c.type==='profile'){S.prof=Object.assign(S.prof||{equip:[],pain:{},conds:[],med:[]},c.f);if(c.f.pain)S.prof.painset=1;if(c.f.med)S.prof.medset=1;put('prof');toast('Profile updated')}
 c.st='done';put('chat');renderZeno()});
$('#zQuick').onclick=ev=>{const b=ev.target.closest('[data-zq]');if(b)askZeno(b.dataset.zq)};
$('#zForm').onsubmit=ev=>{ev.preventDefault();const t=$('#zIn').value.trim();if(!t&&!zImg)return;$('#zIn').value='';askZeno(t||'What do you see in this photo?')};
$('#zSpk').onclick=()=>{S.set.zvoice=!S.set.zvoice;put('set');renderZeno();if(!S.set.zvoice)try{speechSynthesis.cancel();tts&&tts.stop()}catch(e){}};
$('#zMic').onclick=()=>{dictTarget='#zIn';if($('#zMic').dataset.on){dict.stop().catch(()=>{});return}dict.start().catch(e=>toast(e&&e.code==='not_granted'?'Microphone not allowed':'Could not start the microphone'))};
$('#zPhoto').onchange=ev=>{zImg=ev.target.files[0]||null;$('#zImgNote').hidden=!zImg;ev.target.value=''};
$('#zClear').onclick=()=>{S.chat=[];put('chat');renderZeno()};
function ctx(){const p=prof(),t=targets(),tt=totals(),d=day(),lines=[];
 if(p){lines.push('PROFILE: '+[p.name&&'name '+p.name,p.age&&p.age+' y',p.sex&&(p.sex==='m'?'male':'female'),p.h&&p.h+' cm',p.w&&p.w+' kg',bmi(p)&&'BMI '+bmi(p).toFixed(1),p.goal&&'goals: '+goalTxt(p)+(p.goals&&p.goals.length>1?' (main: '+(GOALS.find(g=>g[0]===p.goal)||[,p.goal])[1]+')':''),p.tw&&'target '+p.tw+' kg',p.why&&'why: '+p.why,p.level&&'experience: '+p.level,p.act&&'daily activity: '+p.act,p.place&&'trains at '+p.place,'equipment: '+((p.equip||[]).join(', ')||'none'),p.days&&p.days+' days/week',p.mins&&p.mins+' min/session',painAreas(p).length&&'pain: '+Object.entries(p.pain).filter(([,v])=>v>=3).map(([k,v])=>k+' '+v+'/10').join(', '),(p.conds||[]).length&&'conditions: '+p.conds.join(', '),(p.med||[]).length&&'health flags: '+p.med.map(m=>(MED.find(x=>x[0]===m)||[,m])[1]).join('; '),p.medNote&&'doctor said: '+p.medNote,p.diet&&'diet: '+p.diet,p.allergy&&'avoid foods: '+p.allergy,p.likes&&'likes: '+p.likes,p.sleep&&'sleep '+p.sleep+' h',p.stress&&'stress '+p.stress+'/5'].filter(Boolean).join('; '))}
 else lines.push('PROFILE: not set up yet. Ask for the basics (age, sex, height, weight, goal, pain or injuries, health conditions, where they train and equipment, diet type) a few at a time, then use propose_profile.');
 if(t)lines.push('TARGETS: '+t.kcal+' kcal, '+t.protein+' g protein, '+t.water+' ml water, '+t.steps+' steps'+(t.rate?', aiming to lose '+t.rate+' kg/week':''));
 lines.push('TODAY '+DAYN[wd(new Date())]+' '+today()+', time '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+': eaten '+Math.round(tt.kcal)+' kcal, '+Math.round(tt.p)+' g protein ('+(d.food.map(f=>f.n).join(', ')||'nothing logged')+'); water '+d.water+' ml; steps '+(d.steps||0)+'.');
 const sk=schedFor(new Date());lines.push('SCHEDULED TODAY: '+(sk&&S.R[sk]?S.R[sk].name:sk||'nothing'));
 const since=Date.now()-14*864e5,ws=wsSorted().filter(w=>w.start>since);lines.push('LAST 14 DAYS WORKOUTS: '+(ws.map(w=>w.date+' '+w.name+' ('+w.items.map(i=>ex(i.ex).n).slice(0,6).join(', ')+')'+(w.pain!=null?' pain '+w.pain+'/10':'')).join('; ')||'none'));
 const wts=Object.entries(S.D).filter(([,v])=>v.weight).sort().slice(-6);if(wts.length)lines.push('WEIGH-INS: '+wts.map(([k,v])=>k+' '+v.weight+' kg').join(', '));
 const um=['b','l','d'].map(sl=>{const u=usuals(sl,1)[0];return u&&!u.yest?SLOTN[sl]+': '+mealName(u.items)+' ('+mealKcal(u.items)+' kcal)':''}).filter(Boolean);if(um.length)lines.push('USUAL MEALS: '+um.join('; '));const sbw=setsByMuscle(wsIn(dkey(monday(new Date())),today()),ex);if(Object.keys(sbw).length)lines.push('SETS PER MUSCLE THIS WEEK: '+Object.entries(sbw).map(([k,v])=>MGN[k]+' '+v).join(', '));const lm=lastMeas();if(Object.keys(lm).length)lines.push('LATEST MEASUREMENTS (cm): '+Object.entries(lm).map(([k,v])=>k+' '+v).join(', '));const ci=lastCI();if(ci)lines.push('LAST WEEKLY CHECK-IN '+ci.date+': '+ciLine(ci));
 const R=Object.values(S.R);if(R.length)lines.push('THEIR ROUTINES: '+R.map(r=>r.name).join(', '));
 return lines.join('\n')}
const ZSYS="You are Zeno, the coach inside a phone app for physiotherapy, training and nutrition. You combine three experts: an experienced sports physiotherapist, a certified strength and conditioning coach, and a registered nutritionist who knows Indian food well. Speak warmly and plainly, like a good coach in person. Keep replies short for a phone screen (under about 150 words) unless asked for detail; use short paragraphs or '- ' bullets and **bold** sparingly. Reply in the language the user writes in.\n\nUse the data below. If something important for a safe answer is missing, ask one or two short questions first.\n\nSafety: you do not diagnose. For red flags (chest pain or breathlessness on exertion, fainting, new numbness or weakness, loss of bladder or bowel control, a hot swollen joint or fever with joint pain, pain at night or at rest that does not settle, an injury with immediate swelling or inability to bear weight, unexplained weight loss) tell them to see a doctor promptly and do not prescribe exercise for it. Pain guide: discomfort up to 3 to 4 out of 10 during exercise that settles within 24 hours is usually acceptable; sharp or rising pain means reduce or stop. With health flags, recommend doctor clearance before vigorous exercise and keep intensity moderate. Weight loss: 0.25 to 1 percent of body weight a week, a moderate calorie deficit, enough protein, strength training 2 to 3 times a week, daily steps and sleep; never suggest crash diets, fasting extremes, going below 1200 kcal for women or 1500 kcal for men without medical supervision, or supplements beyond basics like protein powder. Food: default to Indian home food that fits their diet type and allergies, with portions and approximate calories and protein. Cravings: give 2 or 3 swaps that satisfy the same craving and one quick movement or habit trick, never guilt.\n\nTools: use search_exercises before propose_routine and only use ids it returns; include a short warm-up first and a cool-down stretch last. Use propose_food_log when they tell you what they ate or will eat. Use propose_targets or propose_profile when numbers or profile facts should change. The app shows each proposal as a card the user must approve, so mention it briefly ('I've put it in a card below') instead of repeating the whole list, and never claim anything is saved.";
const TOOLS=()=>[
 {name:'search_exercises',description:'Search the app exercise library. Returns exercises the user can do with their equipment, best matches first, with cautions for their pain areas.',inputSchema:{type:'object',properties:{region:{type:'string',enum:RG},category:{type:'string',enum:CATS.map(c=>c[0])},query:{type:'string'},limit:{type:'number'}}},execute:(a)=>{a=a||{};const q=(a.query||'').toLowerCase();return allEx().filter(e=>(!a.region||e.r===a.region)&&(!a.category||cats(e).has(a.category))&&(!q||(e.n+' '+e.f+' '+(e.c||[]).join(' ')+' '+e.m).toLowerCase().includes(q))).map(e=>[e,score(e)]).sort((x,y)=>y[1]-x[1]).slice(0,Math.min(20,a.limit||12)).map(([e])=>({id:e.id,name:e.n,region:e.r,equipment:e.eq,categories:[...cats(e)],logged_as:{r:'weight and reps',h:'reps with hold seconds',t:'time in seconds'}[e.t],usual:e.d,muscles:musOf(e).all.map(k=>MGN[k]),for:e.f,has_equipment:hasEq(e.eq),caution:avoidSet().has(e.id)?'may irritate a painful area':undefined}))}},
 {name:'propose_routine',description:'Show the user a routine card they can name and save. Order: warm-up, main work, cool-down.',inputSchema:{type:'object',properties:{name:{type:'string'},items:{type:'array',items:{type:'object',properties:{id:{type:'string'},sets:{type:'number'},reps:{type:'number'},seconds:{type:'number'},kg:{type:'number'}},required:['id']}}},required:['items']},execute:(a)=>{const items=(a&&a.items||[]).filter(x=>x&&ex(x.id).n!=='Removed exercise').slice(0,20).map(x=>{const e=ex(x.id),n=Math.max(1,Math.min(10,Math.round(+x.sets||e.d[0])));return {ex:e.id,rest:S.set.rest,sets:[...Array(n)].map(()=>({t:'n',kg:x.kg?String(x.kg):'',reps:e.t==='t'?1:Math.round(+x.reps||e.d[1]),secs:e.t==='r'?'':Math.round(+x.seconds||e.d[2])}))}});if(!items.length)throw new Error('No valid exercise ids. Call search_exercises first.');zCards.push({type:'routine',name:String(a.name||'').slice(0,60),items});return {shown:true,count:items.length}}},
 {name:'propose_food_log',description:'Show a card that logs foods to today when the user approves.',inputSchema:{type:'object',properties:{items:{type:'array',items:{type:'object',properties:{name:{type:'string'},kcal:{type:'number'},protein:{type:'number'},carbs:{type:'number'},fat:{type:'number'},meal:{type:'string',enum:['breakfast','lunch','snack','dinner']}},required:['name','kcal']}}},required:['items']},execute:(a)=>{const items=(a&&a.items||[]).slice(0,12).map(x=>({n:String(x.name).slice(0,60),kcal:Math.max(0,Math.round(+x.kcal||0)),p:Math.max(0,Math.round(+x.protein||0)),c:Math.round(+x.carbs||0),f:Math.round(+x.fat||0),slot:{breakfast:'b',lunch:'l',snack:'s',dinner:'d'}[x.meal]||slotNow()}));if(!items.length)throw new Error('No items');zCards.push({type:'food',items});return {shown:true}}},
 {name:'propose_targets',description:'Suggest new daily targets. Only include the ones that should change.',inputSchema:{type:'object',properties:{kcal:{type:'number'},protein:{type:'number'},steps:{type:'number'},water:{type:'number',description:'ml'}}},execute:(a)=>{const t={};['kcal','protein','steps','water'].forEach(k=>{if(a&&+a[k]>0)t[k]=Math.round(+a[k])});if(t.kcal&&prof()&&t.kcal<(prof().sex==='m'?1500:1200))throw new Error('Too low without medical supervision');if(!Object.keys(t).length)throw new Error('Nothing to change');zCards.push({type:'targets',t});return {shown:true}}},
 {name:'propose_profile',description:'Suggest profile updates from what the user told you. pain maps body area to 0-10. goal: lose|muscle|rehab|fit|mobility. diet: vegan|veg|jain|egg|nonveg. sex: f|m. place: home|gym|outdoor|mix. act: sit|light|mod|very. level: new|some|reg.',inputSchema:{type:'object',properties:{name:{type:'string'},age:{type:'number'},sex:{type:'string'},h:{type:'number',description:'height cm'},w:{type:'number',description:'weight kg'},tw:{type:'number'},goal:{type:'string'},level:{type:'string'},act:{type:'string'},place:{type:'string'},equip:{type:'array',items:{type:'string',enum:EQUIP}},days:{type:'number'},mins:{type:'number'},pain:{type:'object',additionalProperties:{type:'number'}},conds:{type:'array',items:{type:'string'}},diet:{type:'string'},allergy:{type:'string'},sleep:{type:'number'},stress:{type:'number'},likes:{type:'string'}}},execute:(a)=>{const f={};for(const k of Object.keys(PLABEL))if(a&&a[k]!=null&&a[k]!=='')f[k]=a[k];if(f.pain){const o={};for(const [r,v] of Object.entries(f.pain))if(RG.includes(r))o[r]=Math.max(0,Math.min(10,+v||0));f.pain=Object.assign({},(prof()||{}).pain||{},o)}if(!Object.keys(f).length)throw new Error('Nothing to update');zCards.push({type:'profile',f});return {shown:true}}}];
let zCards=[];
async function askZeno(text){if(!text)return;if(!zOpen)openZeno();if(!sample){toast('Zeno needs you to be signed in to Claude');return}if(zBusy){toast('Zeno is still answering');return}
 zBusy=true;const img=zImg;zImg=null;$('#zImgNote').hidden=true;S.chat.push({r:'u',t:text,img:!!img,at:Date.now()});const msg={r:'a',t:'',cards:[],at:Date.now()};S.chat.push(msg);renderZeno();
 const bubs=$$('#zMsgs .msg.a .bub'),bub=bubs[bubs.length-1];bub.innerHTML='<span class="dots"><i></i><i></i><i></i></span>';zCards=[];
 const hist=S.chat.slice(0,-1).slice(-14).map(m=>({role:m.r==='u'?'user':'assistant',content:(m.t||'')+((m.cards||[]).length?'\n[cards shown: '+m.cards.map(c=>c.type+(c.st?' '+c.st:'')).join(', ')+']':'')})).filter(m=>m.content);
 while(hist.length&&hist[0].role!=='user')hist.shift();
 const input=[{role:'user',content:ZSYS+'\n\n=== APP DATA ===\n'+ctx()+'\n=== END ===\n\nReply "Ready." to this setup message.'},{role:'assistant',content:'Ready.'},...hist];
 try{const opts={modelTier:'default',cache:false,tools:TOOLS(),onText:({text})=>{bub.innerHTML=md(text);zDown()}};if(img){const lim=await sample.limits().catch(()=>({}));if(lim&&lim.images)opts.images=[img]}
  zAbort=new AbortController();opts.signal=zAbort.signal;const r=await sample(input,opts);msg.t=(r&&r.text)||'';msg.cards=zCards;zCards=[];
  if(S.set.zvoice&&msg.t){const plain=msg.t.replace(/\*\*/g,'').replace(/^\s*[-•*]\s+/gm,'').slice(0,1900);if(tts)tts.speak(plain).catch(()=>speakNow(plain));else speakNow(plain)}}
 catch(e){msg.t=e&&e.code==='rate_limited'?'I\'m getting a lot of questions right now. Try again in a minute.':e&&e.code==='not_granted'?'Zeno is switched off for this page. You can turn it on in the page permissions.':(e&&e.text)||'Sorry, I could not answer just now. Please try again.';msg.cards=zCards;zCards=[]}
 zBusy=false;S.chat=S.chat.slice(-40);put('chat');renderZeno()}

// ================= Me: profile, progress, calendar, settings
let calM=new Date(new Date().getFullYear(),new Date().getMonth(),1),calSel=today();
const COLS=['#ff6b4a','#2f7de1','#2f9e6e','#9b59d0','#d99a00','#d6443a'];
function colFor(w){const k=w.rid||w.name||'';let h=0;for(const c of k)h=(h*31+c.charCodeAt(0))>>>0;return COLS[h%COLS.length]}
function renderMe(){const p=prof(),t=targets(),cp=completeness(p);let h='';
 h+='<div class="card big"><div class="rt"><div><h3>'+esc(p&&p.name||'Your profile')+'</h3><p>'+(p?esc([goalTxt(p),p.age&&p.age+' years',p.w&&(p.wu==='lb'?r1(p.w*LB)+' lb':p.w+' kg'),p.h&&(p.hu==='cm'?p.h+' cm':ftIn(p.h)[0]+' ft '+ftIn(p.h)[1]+' in'),bmi(p)&&'BMI '+bmi(p).toFixed(1)].filter(Boolean).join(' · ')):'Not set up yet')+'</p></div><button class="mini" id="editProf">'+(p?'Edit':'Set up')+'</button></div>'+
  '<p class="lab">Profile strength '+cp.pct+'%</p><div class="meter"><i style="width:'+cp.pct+'%"></i></div>'+(cp.miss.length?'<p class="note">Add '+esc(cp.miss.slice(0,4).join(', ').toLowerCase())+(cp.miss.length>4?' and more':'')+' for better suggestions.</p>':'<p class="note">Complete. Update your weight and pain areas as they change.</p>')+'</div>';
 h+='<details class="how"><summary>How your profile shapes your suggestions</summary><ul class="tips"><li><b>Body stats and goal</b> set calories, protein, water, steps and a realistic weekly rate.</li><li><b>Pain and diagnoses</b> push matching physio exercises up and keep risky ones out of your plans.</li><li><b>Health check</b> keeps intensity moderate until your doctor says otherwise.</li><li><b>Where you train and equipment</b> decide which exercises you can actually do.</li><li><b>Days and minutes</b> shape the weekly schedule.</li><li><b>Diet, allergies and foods you love</b> drive the meal plan, swaps and Zeno\'s food ideas.</li><li><b>Your logs</b> (workouts, pain after sessions, weigh-ins, food) let Zeno adjust over time.</li></ul></details>';
 if(t)h+='<h2 style="margin-top:18px">Daily targets</h2><div class="tiles">'+[[t.kcal.toLocaleString()+' kcal','calories'],[t.protein+' g','protein'],[t.water.toLocaleString()+' ml','water'],[t.steps.toLocaleString(),'steps']].map(([b,s])=>'<div><b>'+esc(b)+'</b><span>'+s+'</span></div>').join('')+'</div><div class="row2"><button class="btn g s" id="rePlan">Rebuild my weekly plan</button>'+(p.tgt?'<button class="mini" id="rstT">Reset to calculated</button>':'')+'</div>';
 h+=ciSection()+bodySection()+'<h2 style="margin-top:22px">Family and friends</h2><div id="famBox"></div>'+fitSection();
 const W=wsSorted(),vol=W.reduce((a,w)=>a+w.items.reduce((b,i)=>b+i.sets.reduce((c,s)=>c+(+s.kg||0)*(+s.reps||0),0),0),0);
 h+='<h2 style="margin-top:22px">Training</h2><div class="tiles">'+[[streak(),'day streak'],[W.length,'workouts'],[W.reduce((a,w)=>a+w.items.reduce((b,i)=>b+i.sets.length,0),0),'sets done'],[Math.round(vol).toLocaleString()+' '+S.set.unit,'total volume']].map(([b,s])=>'<div><b>'+esc(b)+'</b><span>'+s+'</span></div>').join('')+'</div>';
 const m0=monday(new Date()),wk=[...Array(12)].map((_,i)=>{const a=new Date(m0);a.setDate(a.getDate()-(11-i)*7);const b=new Date(a);b.setDate(a.getDate()+7);return {a,n:W.filter(w=>{const d=parseK(w.date);return d>=a&&d<b}).length}}),mx=Math.max(S.set.goal,...wk.map(x=>x.n));
 h+='<div class="srows">'+[['body','M12 4a2 2 0 1 0 0 .1M8 8h8l-1 6h-6zM9 14l-1 7M15 14l1 7','Muscles worked','Body graph of the last 7 days'],['muscles','M4 20V10M10 20V4M16 20v-7M22 20H2','Sets per muscle and balance','This week against last, and your muscle distribution'],['ex','M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12','Main exercises','What you do most and your best sets'],['month','M3 5h18v16H3zM3 10h18M8 3v4M16 3v4','Monthly report','Totals and changes against last month'],['year','M12 3l2.6 5.6 6 .6-4.5 4 1.3 6-5.4-3.2L6.6 19l1.3-6-4.5-4 6-.6z','Year in review','Your training year at a glance']].map(([t,d,a,b])=>'<button class="srow" data-stats="'+t+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg><span><b>'+a+'</b><em>'+b+'</em></span><span class="chev">›</span></button>').join('')+'</div>';
 h+='<p class="lab">Workouts per week</p><div class="bars">'+wk.map(x=>'<div class="'+(x.n?'':'z')+'" style="height:'+(x.n?x.n/mx*100:2)+'%" title="'+pl(x.n,'workout')+'"></div>').join('')+'</div><div class="bl">'+wk.map((x,i)=>'<span>'+(i%3===2?x.a.getDate()+'/'+(x.a.getMonth()+1):'')+'</span>').join('')+'</div>';
 const pts=W.filter(w=>w.pain!=null).slice(-30).map(w=>({k:w.date,v:w.pain}));
 h+='<p class="lab" style="margin-top:16px">'+(pts.length>1?'Pain after workouts: '+(pts[pts.length-1].v<pts[0].v?'down from '+pts[0].v+' to '+pts[pts.length-1].v:pts[pts.length-1].v>pts[0].v?'up from '+pts[0].v+' to '+pts[pts.length-1].v+', tell your physio':'steady at '+pts[0].v):'Pain after workouts')+'</p><div class="fig"><svg id="painSvg"></svg></div>';
 const ids=[...new Set(W.flatMap(w=>w.items.map(i=>i.ex)))],prs=ids.map(id=>({id,b:bestOf(id),n:W.filter(w=>w.items.some(i=>i.ex===id)).length})).filter(x=>x.b).sort((a,b)=>b.n-a.n).slice(0,12);
 h+='<p class="lab" style="margin-top:16px">Personal bests</p>'+(prs.length?prs.map(x=>'<div class="pr" data-ex="'+esc(x.id)+'"><span>'+esc(ex(x.id).n)+'<br><span class="note">'+pl(x.n,'workout')+'</span></span><b>'+esc(x.b.label)+'</b></div>').join(''):'<p class="note">Your best sets show here after your first workout.</p>');
 h+='<h2 style="margin-top:22px">Calendar</h2><div class="calh"><button id="calP" aria-label="Previous month">‹</button><b id="calT"></b><button id="calN" aria-label="Next month">›</button></div><div class="cal" id="cal"></div><div id="dayD"></div>';
 h+='<h2 style="margin-top:22px">Settings</h2><div class="two"><label class="f">Weight unit<select id="unit"><option>kg</option><option>lb</option></select></label><label class="f">Workouts a week goal<input id="goal" type="number" min="1" max="7" inputmode="numeric" value="'+S.set.goal+'"></label></div><div class="two"><label class="f">Default rest (s)<input id="rest" type="number" min="0" max="600" inputmode="numeric" value="'+S.set.rest+'"></label><label class="f">Coach speed (s per rep)<input id="tempo" type="number" min="1" max="10" inputmode="numeric" value="'+S.set.tempo+'"></label></div><label class="f sw"><input type="checkbox" id="voice"'+(S.set.voice?' checked':'')+'> Count out loud in coach mode</label>';
 h+='<p class="note">Sharing with family or friends: each person who opens your link signs in with their own Claude account and gets their own private profile, plans and logs.</p><p class="note">This app gives general guidance, not a diagnosis. Follow your doctor and physiotherapist, and stop if pain is sharp or getting worse.</p>';
 $('#mBody').innerHTML=h;$('#unit').value=S.set.unit;drawBody();renderFam();lineChart($('#painSvg'),pts,'Pain 0 to 10',10);renderCal()}
$('#mBody').addEventListener('click',ev=>{const b=ev.target.closest('button,[data-ex]');if(!b)return;
 if(b.id==='editProf')openWizard();else if(b.id==='rePlan')openPlan();else if(b.id==='rstT'){delete S.prof.tgt;put('prof');renderMe()}
 else if(b.id==='wLog')askNum('Weight today ('+S.set.unit+')','weight',day().weight||(prof()&&prof().w)||'',v=>{day().weight=v;if(S.prof){S.prof.w=v;put('prof')}put('D',today());renderMe()});
 else if(b.id==='calP'){calM=new Date(calM.getFullYear(),calM.getMonth()-1,1);renderCal()}else if(b.id==='calN'){calM=new Date(calM.getFullYear(),calM.getMonth()+1,1);renderCal()}
 else if(b.dataset.d){calSel=b.dataset.d;const d=parseK(calSel);if(d.getMonth()!==calM.getMonth())calM=new Date(d.getFullYear(),d.getMonth(),1);renderCal()}
 else if(b.dataset.delw){if(delW!==b.dataset.delw){delW=b.dataset.delw;b.textContent='Tap again';return}delete S.W[delW];put('W',delW);delW=null;renderMe();toast('Workout deleted')}
 else if(b.dataset.ex)openDet(b.dataset.ex);else meClick(b)});
let delW=null;
$('#mBody').addEventListener('change',ev=>{const t=ev.target;if(meChange(t))return;if(t.id==='unit'){S.set.unit=t.value;put('set');renderMe()}else if(t.id==='voice'){S.set.voice=t.checked;put('set')}else if(['goal','rest','tempo'].includes(t.id)){const lim={goal:[1,7],rest:[0,600],tempo:[1,10]}[t.id];S.set[t.id]=Math.max(lim[0],Math.min(lim[1],parseInt(t.value)||lim[0]));put('set')}});
function renderCal(){const mo=calM.getMonth();$('#calT').textContent=calM.toLocaleDateString(undefined,{month:'long',year:'numeric'});const byDay={};Object.values(S.W).forEach(w=>(byDay[w.date]=byDay[w.date]||[]).push(w));
 const st=monday(calM),t=today();let h=['M','T','W','T','F','S','S'].map(d=>'<span class="dw">'+d+'</span>').join('');
 for(let i=0;i<42;i++){const d=new Date(st);d.setDate(st.getDate()+i);if(i>=35&&d.getMonth()!==mo)break;const k=dkey(d),L=byDay[k]||[],fd=S.D[k]&&S.D[k].food.length;
  h+='<button data-d="'+k+'" class="'+(d.getMonth()!==mo?'o ':'')+(k===t?'t ':'')+(k===calSel?'sel ':'')+(L.length?'has':'')+'" aria-label="'+esc(d.toDateString()+(L.length?', '+pl(L.length,'workout'):''))+'">'+d.getDate()+'<i>'+L.slice(0,3).map(w=>'<s style="background:'+colFor(w)+'"></s>').join('')+(fd?'<s class="fd"></s>':'')+'</i></button>'}
 $('#cal').innerHTML=h;const L=(byDay[calSel]||[]).sort((a,b)=>a.start-b.start),dd=S.D[calSel],tt=dd?totals(calSel):null;
 $('#dayD').innerHTML='<h3 style="margin:14px 0 6px">'+esc(parseK(calSel).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'}))+'</h3>'+(dd&&(dd.food.length||dd.water||dd.steps||dd.weight||dd.hp)?'<p class="note" style="margin-top:0">'+[dd.food.length&&Math.round(tt.kcal)+' kcal, '+Math.round(tt.p)+' g protein',dd.water&&dd.water+' ml water',dd.steps&&dd.steps.toLocaleString()+' steps',dd.weight&&dd.weight+' '+S.set.unit,dd.hp&&dd.hp+' Heart Points'].filter(Boolean).join(' · ')+'</p>':'')+
 (L.length?L.map(w=>{const dur=Math.max(1,Math.round((w.end-w.start)/6e4));return '<div class="wk" style="border-left:5px solid '+colFor(w)+'"><div class="rt"><div><h3>'+esc(w.name)+'</h3><p class="note" style="margin:2px 0 0">'+esc(new Date(w.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+' · '+pl(dur,'min')+(w.pain!=null?' · pain '+w.pain+'/10':'')+(w.effort!=null?' · effort '+w.effort+'/10':'')+'</p></div><button class="mini" data-delw="'+esc(w.id)+'">Delete</button></div><ul>'+w.items.map(i=>{const e=ex(i.ex);return '<li data-ex="'+esc(i.ex)+'"><b>'+esc(e.n)+'</b><br><span>'+esc(i.sets.map(s=>({W:'Warm-up ',D:'Drop ',F:'Failure '}[s.t]||'')+fmtSet(e,s)).join(', '))+'</span></li>'}).join('')+'</ul>'+(w.note?'<p class="note">📝 '+esc(w.note)+'</p>':'')+'</div>'}).join(''):'<p class="note">No workout logged this day.</p>')}

// ================= weekly check-in
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const r1=n=>Math.round(n*10)/10;
function lastCI(){const k=Object.keys(S.CI).sort().pop();return k?S.CI[k]:null}
function ciLine(c){return [c.done!=null&&c.done+' of '+(c.planned||'?')+' planned workouts',c.rate!=null&&'weight '+(c.rate>0?'+':'')+c.rate+' kg/week',c.pain!=null&&'pain '+c.pain+'/10',c.kcal&&'avg '+c.kcal+' kcal',c.prot&&c.prot+' g protein',c.steps&&c.steps+' steps',c.feel&&'felt '+c.feel+'/5',c.note&&'note: '+c.note].filter(Boolean).join(', ')}
function lastDays(off){return [...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-i-off);return dkey(d)})}
function ciDue(){const c=lastCI();if(c&&(Date.now()-parseK(c.date))/864e5<6)return false;const cur=lastDays(0);return cur.some(k=>(S.D[k]&&(S.D[k].food.length||S.D[k].weight||S.D[k].steps))||Object.values(S.W).some(w=>w.date===k))}
function weekStats(){const p=prof()||{},t=targets(),cur=lastDays(0),prev=lastDays(7),oldest=cur[6];
 const ws=ks=>Object.values(S.W).filter(w=>ks.includes(w.date));const W1=ws(cur),W0=ws(prev);
 const planned=cur.filter(k=>{const s=S.sched[wd(parseK(k))];return s&&S.R[s]}).length;
 const pa=W=>{const v=avg(W.filter(w=>w.pain!=null).map(w=>+w.pain));return v==null?null:r1(v)};
 const fd=cur.filter(k=>S.D[k]&&S.D[k].food.length),kcal=avg(fd.map(k=>totals(k).kcal)),prot=avg(fd.map(k=>totals(k).p)),stp=avg(cur.filter(k=>S.D[k]&&S.D[k].steps).map(k=>+S.D[k].steps));
 const wt=series('weight'),wNow=[...wt].reverse().find(x=>cur.includes(x.k)),wBef=[...wt].reverse().find(x=>x.k<oldest&&(!wNow||x.k<wNow.k));
 let rate=null;if(wNow&&wBef){const days=Math.max(1,(parseK(wNow.k)-parseK(wBef.k))/864e5);rate=r1((wNow.v-wBef.v)/days*7)}
 return {p,t,cur,W1,W0,done:W1.length,planned,pain:pa(W1),pain0:pa(W0),eff:avg(W1.filter(w=>w.effort!=null).map(w=>+w.effort)),fd:fd.length,kcal:kcal&&Math.round(kcal),prot:prot&&Math.round(prot),steps:stp&&Math.round(stp),wNow,wBef,rate}}
function ciTips(st){const {p,t}=st,T=[];const floorK=p.sex==='m'?1500:1200;
 if(st.planned&&st.done<st.planned*.5&&(+p.days||3)>2)T.push({k:'warn',t:'You did '+st.done+' of '+st.planned+' planned workouts. A plan you can keep beats a perfect one. Try '+((+p.days||3)-1)+' days a week for now.',a:{type:'days',v:(+p.days||3)-1},l:'Plan '+((+p.days||3)-1)+' days a week'});
 else if(st.planned&&st.done>=st.planned)T.push({k:'good',t:'Every planned workout done. That consistency is what gets results.'});
 if(st.pain!=null&&st.pain>=6)T.push({k:'warn',t:'Pain averaged '+st.pain+'/10 after workouts. Drop to 1 or 2 sets, skip anything that makes it sharper, and see your physio if it does not settle within a week.'});
 else if(st.pain!=null&&st.pain0!=null&&st.pain-st.pain0>=2)T.push({k:'warn',t:'Pain went up from '+st.pain0+' to '+st.pain+' out of 10. Keep the same load next week rather than adding more.'});
 else if(st.done&&st.done>=Math.max(1,st.planned)&&(st.pain==null||st.pain<=3)&&(st.eff==null||st.eff<=7))T.push({k:'good',t:'Pain is low and the work felt manageable. Time to progress: one more rep on main exercises, or a little more weight where you use it.',a:{type:'progress'},l:'Progress my routines'});
 if(t&&p.goal==='lose'){if(st.rate==null)T.push({k:'info',t:'No weigh-in to compare this week. Weigh yourself once a week: same morning, after the toilet, before breakfast.'});
  else if(st.rate<-(p.w||70)*.01)T.push({k:'warn',t:'You lost '+(-st.rate)+' kg this week. That is faster than is good for keeping muscle. Eat a little more.',a:{type:'kcal',v:t.kcal+150},l:'Raise to '+(t.kcal+150)+' kcal'});
  else if(st.rate>-0.2){if(st.fd>=4&&t.kcal-100>=floorK)T.push({k:'info',t:'Weight has not moved this week. If this repeats next week, a small cut helps: 100 kcal is about one roti.',a:{type:'kcal',v:t.kcal-100},l:'Lower to '+(t.kcal-100)+' kcal'});
   else if(st.fd<4)T.push({k:'info',t:'Weight has not moved, but food was logged on only '+pl(st.fd,'day')+'. Log at least 4 days so we can see if calories need changing.'});
   else T.push({k:'info',t:'Weight has not moved and calories are already at the safe minimum. Add steps and strength work rather than eating less.'})}
  else T.push({k:'good',t:'Down '+(-st.rate)+' kg this week, a healthy pace. Keep going exactly as you are.'})}
 if(t&&p.goal==='muscle'&&st.rate!=null&&st.rate<0.05)T.push({k:'info',t:'Weight is flat. To build muscle, eat a little more.',a:{type:'kcal',v:t.kcal+150},l:'Raise to '+(t.kcal+150)+' kcal'});
 if(t&&st.prot&&st.prot<t.protein*.8){const src={vegan:'tofu, soya chunks, chana, peanuts',veg:'paneer, curd, dal, soya chunks',jain:'paneer, curd, moong dal, peanuts',egg:'eggs, paneer, curd, dal',nonveg:'eggs, chicken, fish, curd'}[p.diet]||'dal, curd, paneer';T.push({k:'info',t:'Protein averaged '+st.prot+' g against a '+t.protein+' g target. Add one portion of '+src+' to two meals.'})}
 if(t&&st.steps){if(st.steps<t.steps*.7)T.push({k:'info',t:'Steps averaged '+st.steps.toLocaleString()+'. A 10-minute walk after lunch and dinner adds about 2,000.'});else if(st.steps>=t.steps*1.05&&t.steps<12000)T.push({k:'good',t:'You beat your step goal on average. Ready for a bigger one?',a:{type:'steps',v:Math.min(12000,t.steps+1000)},l:'Set '+Math.min(12000,t.steps+1000).toLocaleString()+' steps'})}
 else if(t)T.push({k:'info',t:'No steps logged. Log them on the Today tab, or import them from Google Fit on the Me tab.'});
 if(st.fd<3)T.push({k:'info',t:'Food was logged on '+pl(st.fd,'day')+'. Even rough logging on most days makes the advice much better.'});
 return T}
let ciS=null,ciT=[],ciFeel=null;
function openCI(){if(!prof()){openWizard();return}ciS=weekStats();ciT=ciTips(ciS);ciFeel=null;const st=ciS,t=st.t;
 const tile=(b,s)=>'<div><b>'+esc(b)+'</b><span>'+esc(s)+'</span></div>';
 let h='<p class="note">'+esc(parseK(st.cur[6]).toLocaleDateString(undefined,{day:'numeric',month:'short'})+' to '+parseK(st.cur[0]).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'</p><div class="tiles">'+
  tile(st.done+(st.planned?' / '+st.planned:''),'workouts')+tile(st.rate==null?'–':(st.rate>0?'+':'')+st.rate+' kg','weight per week')+tile(st.pain==null?'–':st.pain+'/10','pain after training')+tile(st.kcal?st.kcal.toLocaleString():'–','avg kcal'+(t?' (target '+t.kcal.toLocaleString()+')':''))+tile(st.prot?st.prot+' g':'–','avg protein')+tile(st.steps?st.steps.toLocaleString():'–','avg steps')+'</div>';
 h+='<h2 style="margin-top:18px">For next week</h2>'+ciT.map((x,i)=>'<div class="tip '+x.k+'"><p>'+esc(x.t)+'</p>'+(x.a?'<button class="btn s" data-cia="'+i+'">'+esc(x.l)+'</button>':'')+'</div>').join('');
 h+='<h2 style="margin-top:18px">How did the week feel?</h2><div class="scale five" id="ciFeel">'+['Rough','Hard','OK','Good','Great'].map((l,i)=>'<button data-v="'+(i+1)+'">'+(i+1)+'<small>'+l+'</small></button>').join('')+'</div><label class="f">Anything to note? (sleep, stress, travel, aches)<textarea id="ciNote" rows="2"></textarea></label>';
 $('#ciBody').innerHTML=h;open('sCI')}
$('#ciBody').addEventListener('click',ev=>{const f=ev.target.closest('#ciFeel button');if(f){ciFeel=+f.dataset.v;$$('#ciFeel button').forEach(b=>b.classList.toggle('on',b===f));return}
 const b=ev.target.closest('[data-cia]');if(!b)return;const x=ciT[+b.dataset.cia],a=x.a;
 if(a.type==='kcal'||a.type==='steps'){S.prof.tgt=Object.assign(S.prof.tgt||{},{[a.type]:a.v});put('prof')}
 else if(a.type==='days'){S.prof.days=a.v;put('prof');ciSave(true);openPlan();return}
 else if(a.type==='progress'){const used=new Set(ciS.W1.map(w=>w.rid).filter(Boolean));const R=Object.values(S.R).filter(r=>!used.size||used.has(r.id));R.forEach(r=>{r.items.forEach(it=>{if(it.sec&&it.sec!=='main')return;const e=ex(it.ex);it.sets.forEach(s=>{if(e.t==='r'){if(+s.kg)s.kg=String(+s.kg+(S.set.unit==='kg'?2.5:5));else s.reps=Math.min(20,(+s.reps||e.d[1])+1)}else if(e.t==='h')s.secs=Math.min(60,(+s.secs||e.d[2])+5);else s.secs=Math.round((+s.secs||e.d[2])*1.1)})});put('R',r.id)});toast(pl(R.length,'routine')+' progressed')}
 x.done=1;b.outerHTML='<p class="note">✓ Done</p>'});
function ciSave(quiet){const st=ciS;const c={date:today(),done:st.done,planned:st.planned,rate:st.rate,pain:st.pain,kcal:st.kcal||null,prot:st.prot||null,steps:st.steps||null,w:st.wNow?st.wNow.v:null,feel:ciFeel,note:($('#ciNote')||{}).value||'',tips:ciT.map(x=>x.t),applied:ciT.filter(x=>x.done).map(x=>x.l)};S.CI[c.date]=c;put('CI',c.date);close('sCI');if(!quiet){renderView();toast('Check-in saved')}return c}
$('#ciSave').onclick=()=>ciSave();
$('#ciZeno').onclick=()=>{const c=ciSave(true);askZeno('Here is my weekly check-in: '+ciLine(c)+'. What should I change next week?')};
function ciSection(){const L=Object.values(S.CI).sort((a,b)=>a.date<b.date?1:-1).slice(0,5);
 return '<h2 style="margin-top:22px">Weekly check-ins</h2><p class="note" style="margin-top:0">Once a week, see what worked and adjust calories, steps, days and loads.</p>'+L.map(c=>'<div class="hist"><b>'+esc(parseK(c.date).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'</b> · '+esc(ciLine(c).split(', note:')[0])+'</div>').join('')+'<button class="btn g s" id="ciMe" style="margin-top:8px">Do a check-in now</button>'}

// ================= body: weight, measurements, progress photos (photos stay on this phone)
const MEAS=[['waist','Waist'],['hips','Hips'],['chest','Chest'],['arm','Upper arm'],['thigh','Thigh']];
let bodyM='weight',pose='front',delP=null;
function series(k){return Object.entries(S.D).filter(([,v])=>k==='weight'?v.weight:v.meas&&v.meas[k]).sort((a,b)=>a[0]<b[0]?-1:1).map(([d,v])=>({k:d,v:+(k==='weight'?v.weight:v.meas[k])}))}
function lastMeas(){const o={};Object.keys(S.D).sort().forEach(k=>{const m=S.D[k].meas;if(m)Object.assign(o,m)});return o}
function wOn(k){const w=series('weight').filter(x=>x.k<=k).pop();return w?w.v:null}
function bodySection(){const p=prof(),ser=series(bodyM),u=bodyM==='weight'?S.set.unit:'cm',lm=lastMeas();let h='<h2 style="margin-top:22px">Body</h2><div class="chips">'+[['weight','Weight'],...MEAS].map(([k,l])=>'<button data-bm="'+k+'" class="'+(bodyM===k?'on':'')+'">'+l+'</button>').join('')+'</div>';
 if(ser.length>1){const d=r1(ser[ser.length-1].v-ser[0].v);h+='<p class="note" style="margin:0">'+(d===0?'No change':(d>0?'Up ':'Down ')+Math.abs(d)+' '+u)+' since '+esc(parseK(ser[0].k).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'</p>'}
 h+='<div class="fig"><svg id="wSvg"></svg></div>';
 if(p&&p.h&&lm.waist){const r=lm.waist/p.h;h+='<p class="note">Waist-to-height ratio <b>'+r.toFixed(2)+'</b>. '+(r<0.5?'Under 0.5 is the healthy range. Well done.':r<0.6?'Aim for under 0.5: your waist under half your height lowers heart and diabetes risk.':'Above 0.6 carries a higher health risk. Your waist often shrinks before the scale moves, so keep measuring.')+'</p>'}
 h+='<div class="row2"><button class="btn g s" id="wLog">Log weight</button><button class="btn g s" id="mLog">Log measurements</button></div>';
 const ph=Object.values(S.P).filter(x=>x.pose===pose).sort((a,b)=>a.at-b.at);
 h+='<h3 style="margin-top:18px">Progress photos</h3><p class="note" style="margin-top:4px">Photos stay on this phone only. They are never uploaded or shared, and are shrunk with location data removed.</p><div class="seg">'+[['front','Front'],['side','Side'],['back','Back']].map(([k,l])=>'<button data-pose="'+k+'" class="'+(pose===k?'on':'')+'">'+l+'</button>').join('')+'</div>';
 if(ph.length>=2){const a=ph[0],b=ph[ph.length-1];h+='<div class="cmp">'+[a,b].map((x,i)=>{const w=wOn(x.date);return '<figure><img alt="'+(i?'Latest':'First')+' '+pose+' photo" src="'+esc(urls['p:'+x.id]||'')+'"><figcaption>'+(i?'Latest':'First')+' · '+esc(parseK(x.date).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'2-digit'}))+(w?' · '+w+' '+S.set.unit:'')+'</figcaption></figure>'}).join('')+'</div>'}
 h+='<div class="pgrid">'+ph.map(x=>'<div><img alt="'+esc(pose+' photo '+x.date)+'" src="'+esc(urls['p:'+x.id]||'')+'"><span>'+esc(parseK(x.date).toLocaleDateString(undefined,{day:'numeric',month:'short'}))+'</span><button class="x2" data-delp="'+esc(x.id)+'" aria-label="Delete photo">×</button></div>').join('')+'</div>';
 h+='<span class="btn g s fileb" style="margin-top:8px">📷 Add '+pose+' photo<input type="file" accept="image/*" capture="environment" id="pIn" aria-label="Take or choose a progress photo"></span><p class="note">Tip: same spot, same light, same clothes, first thing in the morning, every 2 to 4 weeks.</p>';
 return h}
function drawBody(){const s=$('#wSvg');if(!s)return;const ser=series(bodyM).slice(-30),u=bodyM==='weight'?S.set.unit:'cm';lineChart(s,ser,(bodyM==='weight'?'Weight':MEAS.find(m=>m[0]===bodyM)[1])+' ('+u+')',null,ser.length?Math.floor(Math.min(...ser.map(x=>x.v))-2):0);loadPhotos()}
async function loadPhotos(){let n=0;for(const id of Object.keys(S.P)){const k='p:'+id;if(urls[k])continue;try{const b=await idbDo('readonly',st=>st.get(k));if(b){urls[k]=URL.createObjectURL(b);n++}}catch(e){}}if(n&&view==='me')renderMe()}
function shrink(f){return new Promise(res=>{const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const sc=Math.min(1,1280/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>res(b||f),'image/jpeg',.85)};img.onerror=()=>{URL.revokeObjectURL(u);res(f)};img.src=u})}
async function addPhoto(f){try{const b=await shrink(f),id=nid();await idbDo('readwrite',st=>st.put(b,'p:'+id));urls['p:'+id]=URL.createObjectURL(b);S.P[id]={id,date:today(),pose,at:Date.now()};put('P');renderMe();toast('Photo saved on this phone')}catch(e){toast('Could not save that photo')}}
function openMeas(){const lm=lastMeas(),cur=day().meas||{};$('#msBody').innerHTML=MEAS.map(([k,l])=>'<label class="f">'+l+'<span class="iu"><input data-m="'+k+'" inputmode="decimal" value="'+esc(cur[k]??'')+'" placeholder="'+esc(lm[k]??'')+'"><em>cm</em></span></label>').join('');open('sMeas')}
$('#msSave').onclick=()=>{const m={};$$('#msBody [data-m]').forEach(i=>{const v=parseFloat(i.value);if(v>0)m[i.dataset.m]=v});if(!Object.keys(m).length){toast('Enter at least one measurement');return}day().meas=Object.assign(day().meas||{},m);put('D',today());close('sMeas');if(m.waist&&bodyM==='weight')bodyM='waist';renderView();toast('Measurements saved')};

// ================= family board: shares name, streak and workouts this week only
let fam=[],famSub=null,famErr='';
function famDoc(){const ws=Object.values(S.W),m=dkey(monday(new Date()));return {n:String(S.set.famName||'').slice(0,30),st:streak(),last:ws.map(w=>w.date).sort().pop()||null,wk:m,wc:ws.filter(w=>w.date>=m).length,goal:S.set.goal,at:Date.now()}}
function famPush(){if(!db||!uid||!S.set.famOn)return;db.collection('board').doc(uid).set(famDoc()).then(()=>{famErr=''}).catch(e=>{famErr='Could not join the board. Ask whoever shared this app to give you edit access (not view-only).';renderFam()})}
function famListen(){if(famSub||!db)return;try{famSub=db.collection('board').onSnapshot(s=>{fam=s.docs.map(d=>Object.assign({id:d.id},d.data()));renderFam();renderFamMini()},()=>{famErr='Could not load the board right now.';renderFam()})}catch(e){}}
function famRows(){const yk=dkey(new Date(Date.now()-864e5)),m=dkey(monday(new Date()));let L=fam.map(f=>({id:f.id,n:String(f.n||'Someone'),st:f.last&&f.last>=yk?(+f.st||0):0,wc:f.wk===m?(+f.wc||0):0,goal:Math.max(1,+f.goal||3),me:f.id===uid}));
 if(S.set.famOn&&uid){const d=famDoc();L=L.filter(x=>!x.me);L.push({id:uid,n:d.n,st:d.st,wc:d.wc,goal:Math.max(1,+d.goal||3),me:true})}return L.sort((a,b)=>b.st-a.st||b.wc/b.goal-a.wc/a.goal)}
function renderFam(){const el=$('#famBox');if(!el)return;let h;
 if(!db)h='<p class="note" style="margin-top:0">Sign in to Claude to join a board with family and friends.</p>';
 else if(!S.set.famOn)h='<div class="card"><p style="margin:0 0 8px">Cheer each other on. The board shows <b>only</b> your display name, your day streak and how many workouts you did this week. Weight, food, pain, photos and health details stay private.</p><label class="f">Display name<input id="famName" maxlength="30" value="'+esc(S.set.famName||(prof()&&prof().name)||'')+'"></label><button class="btn s" id="famJoin">Join the board</button><p class="note">Anyone this app is shared with can see the board. To join, they need edit access, not view-only.</p></div>';
 else{const L=famRows();h='<div class="board">'+L.map((x,i)=>'<div class="'+(x.me?'me':'')+'"><span class="rk">'+(i+1)+'</span><span class="nm">'+esc(x.n)+(x.me?' (you)':'')+'<i><s style="width:'+Math.min(100,x.wc/x.goal*100)+'%"></s></i><em>'+x.wc+' of '+x.goal+' workouts this week</em></span><b>'+(x.st?'🔥 '+x.st:'–')+'<small>'+(x.st===1?'day':'days')+'</small></b></div>').join('')+'</div>'+(L.length<2?'<p class="note">Just you so far. Share this app from the Share menu, then ask them to tap Join on their Me tab.</p>':'')+'<div class="row2"><button class="mini" id="famRen">Change name</button><button class="mini" id="famLeave">Leave the board</button></div>'}
 if(famErr)h+='<p class="note" style="color:#d6443a">'+esc(famErr)+'</p>';el.innerHTML=h}
function renderFamMini(){const el=$('#famMini');if(!el)return;const L=famRows();if(L.length<2){el.innerHTML='';return}el.innerHTML='<div class="card famm" data-go="me"><p class="lab" style="margin:0 0 4px">Family board</p>'+L.slice(0,3).map((x,i)=>'<div class="fr"><span>'+(i+1)+'. '+esc(x.n)+(x.me?' (you)':'')+'</span><b>'+(x.st?'🔥 '+x.st:'')+' · '+x.wc+'/'+x.goal+'</b></div>').join('')+'</div>'}

// ================= Google Fit: Takeout import + screenshot reading
function fitSection(){return '<h2 style="margin-top:22px">Google Fit and step apps</h2><p class="note" style="margin-top:0">Google is shutting down the Google Fit link for other apps at the end of 2026, and Health Connect only talks to Android apps, so a live sync is not possible here. Two ways to bring your data in:</p>'+
 '<div class="card"><h3>Import from Google Fit</h3><ol class="steps" style="font-size:14px"><li>Go to takeout.google.com, choose <b>Fit</b> only, and export.</li><li>Unzip it and open <b>Fit › Daily activity metrics</b>.</li><li>Choose <b>Daily activity metrics.csv</b> below (or several daily files).</li></ol><span class="btn g s fileb">Choose Fit CSV files<input type="file" accept=".csv,text/csv" multiple id="fitIn" aria-label="Choose Google Fit CSV files"></span><p class="note" id="fitOut">Brings in daily steps, weight and Heart Points.</p></div>'+
 (sample?'<div class="card"><h3>Read a screenshot</h3><p class="note" style="margin-top:0">Screenshot today\'s steps in Google Fit, Samsung Health or your watch app. Zeno reads the numbers and you confirm.</p><span class="btn g s fileb">📷 Choose screenshot<input type="file" accept="image/*" id="fitShot" aria-label="Choose a step screenshot"></span><div id="fitShotOut"></div></div>':'')}
function csvRows(t){return t.replace(/\r/g,'').split('\n').filter(Boolean).map(l=>{const o=[];let c='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o})}
async function importFit(files){let days=0,stepsN=0,wN=0;const acc={};
 for(const f of files){const rows=csvRows(await f.text());if(rows.length<2)continue;const H=rows[0].map(h=>h.trim().toLowerCase());const ci=re=>H.findIndex(h=>re.test(h));
  const iD=ci(/^date$/),iS=ci(/step count/),iW=ci(/average weight/),iH=ci(/heart points/),iM=ci(/move minutes/);const fm=f.name.match(/(\d{4}-\d{2}-\d{2})/);
  for(const r of rows.slice(1)){const k=iD>=0?(r[iD]||'').trim():fm?fm[1]:null;if(!k||!/^\d{4}-\d{2}-\d{2}$/.test(k))continue;const a=acc[k]=acc[k]||{s:0,w:null,h:0,m:0};
   if(iS>=0)a.s+=+r[iS]||0;if(iW>=0&&+r[iW])a.w=+r[iW];if(iH>=0)a.h+=+r[iH]||0;if(iM>=0)a.m+=+r[iM]||0}}
 for(const [k,a] of Object.entries(acc)){if(!a.s&&!a.w&&!a.h)continue;const d=day(k);let ch=0;if(a.s&&Math.round(a.s)>(+d.steps||0)){d.steps=Math.round(a.s);stepsN++;ch=1}if(a.w&&!d.weight){d.weight=r1(S.set.unit==='lb'?a.w*2.20462:a.w);wN++;ch=1}if(a.h){d.hp=Math.round(a.h);ch=1}if(a.m)d.mm=Math.round(a.m);if(ch){days++;put('D',k)}}
 const o=$('#fitOut');if(o)o.textContent=days?'Imported '+pl(days,'day')+': '+pl(stepsN,'step total')+', '+pl(wN,'weigh-in')+'.':'Nothing found. Choose "Daily activity metrics.csv" from the Fit folder.';if(days){toast('Google Fit data imported');setTimeout(renderView,1200)}}
async function readShot(f){const out=$('#fitShotOut');if(!sample||!out)return;out.innerHTML='<p class="note">Zeno is reading it…</p>';
 try{const lim=await sample.limits().catch(()=>({}));if(!lim||!lim.images){out.innerHTML='<p class="note">Reading pictures is not available here.</p>';return}
  const v=await sample.json('This is a screenshot from a fitness or step-counting app. Read the numbers for the day shown. Reply with JSON only: {"date":"YYYY-MM-DD or null if not shown","steps":number or null,"weight_kg":number or null,"heart_points":number or null,"active_minutes":number or null}. Today is '+today()+'. Never guess a number that is not clearly visible.',{images:[f],modelTier:'default',cache:false});
  const k=v&&/^\d{4}-\d{2}-\d{2}$/.test(v.date||'')&&v.date<=today()?v.date:today();const steps=v&&+v.steps>0?Math.round(+v.steps):null,w=v&&+v.weight_kg>0?+v.weight_kg:null,hp=v&&+v.heart_points>0?Math.round(+v.heart_points):null;
  if(!steps&&!w&&!hp){out.innerHTML='<p class="note">Could not find steps or weight in that picture.</p>';return}
  out.innerHTML='<div class="zcard" style="max-width:none"><p class="lab">Found for '+esc(parseK(k).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}))+'</p>'+(steps?'<div class="fr"><span>Steps</span><b>'+steps.toLocaleString()+'</b></div>':'')+(w?'<div class="fr"><span>Weight</span><b>'+w+' kg</b></div>':'')+(hp?'<div class="fr"><span>Heart Points</span><b>'+hp+'</b></div>':'')+'<div class="row2"><button class="btn s" id="shotOk">Save these</button><button class="mini" id="shotNo">Not right</button></div></div>';
  $('#shotOk').onclick=()=>{const d=day(k);if(steps)d.steps=steps;if(w){d.weight=r1(S.set.unit==='lb'?w*2.20462:w);if(k===today()&&S.prof){S.prof.w=r1(w);put('prof')}}if(hp)d.hp=hp;put('D',k);toast('Saved');renderView()};$('#shotNo').onclick=()=>{out.innerHTML=''}}
 catch(e){out.innerHTML='<p class="note">'+(e&&e.code==='rate_limited'?'Zeno is busy. Try again in a minute.':'Could not read that picture.')+'</p>'}}

// ================= Me tab extra events
function meClick(b){const id=b.id;
 if(b.dataset.bm){bodyM=b.dataset.bm;renderMe();return}if(b.dataset.pose){pose=b.dataset.pose;renderMe();return}
 if(b.dataset.delp){if(delP!==b.dataset.delp){delP=b.dataset.delp;b.textContent='?';toast('Tap again to delete');return}const k='p:'+delP;dropLocal(k);delete S.P[delP];put('P');delP=null;renderMe();return}
 if(id==='mLog')openMeas();else if(id==='ciMe')openCI();
 else if(id==='famJoin'){const n=($('#famName').value||'').trim();if(!n){toast('Choose a display name');return}S.set.famName=n;S.set.famOn=true;put('set');famPush();famListen();renderFam()}
 else if(id==='famLeave'){if(b.dataset.arm!=='1'){b.dataset.arm='1';b.textContent='Tap again to leave';return}S.set.famOn=false;put('set');if(db&&uid)db.collection('board').doc(uid).delete().catch(()=>{});fam=fam.filter(f=>f.id!==uid);renderFam()}
 else if(id==='famRen'){S.set.famOn=false;renderFam();S.set.famOn=true;const j=$('#famJoin');if(j)j.textContent='Save name'}}
function meChange(t){if(t.id==='pIn'){const f=t.files[0];t.value='';if(f)addPhoto(f);return true}if(t.id==='fitIn'){const fs=[...t.files];t.value='';if(fs.length)importFit(fs);return true}if(t.id==='fitShot'){const f=t.files[0];t.value='';if(f)readShot(f);return true}return false}

// ================= insights: workout summaries, records, statistics, year in review
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
function relDay(k){const d=Math.round((parseK(today())-parseK(k))/864e5);return d===0?'today':d===1?'yesterday':d<7?d+' days ago':parseK(k).toLocaleDateString(undefined,{day:'numeric',month:'short'})}
function fmtDur(ms){const m=Math.round((ms||0)/6e4);if(!m)return '0min';return m>=60?Math.floor(m/60)+'h '+(m%60?m%60+'min':''):m+'min'}
function volOf(w){return w.items.reduce((a,i)=>a+i.sets.reduce((b,s)=>b+(s.t==='W'?0:(+s.kg||0)*(+s.reps||0)),0),0)}
function nSets(w){return w.items.reduce((a,i)=>a+i.sets.length,0)}
function setVal(e,s){return e.t==='r'?(+s.kg||0)*1000+(+s.reps||0):e.t==='h'?(+s.secs||0)*100+(+s.reps||0):(+s.secs||0)}
const _pr={};
function prsOf(w){const key=w.id+':'+w.items.length+':'+Object.keys(S.W).length;if(_pr[w.id]&&_pr[w.id].k===key)return _pr[w.id].v;const out=[],seen=new Set();
 w.items.forEach(it=>{if(seen.has(it.ex))return;seen.add(it.ex);const e=ex(it.ex),mine=w.items.filter(i=>i.ex===it.ex).flatMap(i=>i.sets).filter(s=>s.t!=='W'&&s.done!==false);if(!mine.length)return;
  const best=mine.slice().sort((a,b)=>setVal(e,b)-setVal(e,a))[0],cur=setVal(e,best);let prev=-1;
  Object.values(S.W).forEach(o=>{if(o.id===w.id||o.start>=w.start)return;o.items.forEach(i=>{if(i.ex===it.ex)i.sets.forEach(s=>{if(s.t!=='W')prev=Math.max(prev,setVal(e,s))})})});
  if(prev>=0&&cur>prev)out.push({ex:it.ex,label:fmtSet(e,best)})});_pr[w.id]={k:key,v:out};return out}
function statCells(w){const v=volOf(w),pr=prsOf(w).length;return '<div class="wcs"><div><span>Time</span><b>'+fmtDur(w.end-w.start)+'</b></div><div><span>'+(v?'Volume':'Sets')+'</span><b>'+(v?Math.round(v).toLocaleString()+' '+S.set.unit:nSets(w))+'</b></div><div><span>Records</span><b>'+(pr?'🏆 '+pr:'–')+'</b></div></div>'}
function wCard(w){const top=w.items.slice(0,3).map(i=>'<li><b>'+i.sets.length+' ×</b> '+esc(ex(i.ex).n)+'</li>').join('');
 return '<div class="card wc" data-wday="'+esc(w.date)+'" role="button" tabindex="0"><h3>'+esc(w.name)+'</h3><p class="note" style="margin:2px 0 8px">'+esc(cap(relDay(w.date)))+' · '+esc(new Date(w.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))+'</p>'+statCells(w)+'<div class="wcb"><ul>'+top+(w.items.length>3?'<li class="more">+ '+pl(w.items.length-3,'more exercise')+'</li>':'')+'</ul><div class="wcm">'+bodySvg(setsByMuscle([w],ex),{labels:false})+'</div></div></div>'}
function muscleTable(m,lim,all){let L=Object.entries(m).sort((a,b)=>b[1]-a[1]);if(all)MG.forEach(([k])=>{if(!m[k])L.push([k,0])});L=L.slice(0,lim||99);const mx=Math.max(1,...L.map(x=>x[1]));
 return '<div class="mtab"><div class="mh"><span>Muscle</span><span></span><span>Sets</span></div>'+L.map(([k,v])=>'<div class="'+(v?'':'z')+'"><span>'+esc(MGN[k]||k)+'</span><i><s style="width:'+(v/mx*100)+'%"></s></i><b>'+(Math.round(v*10)/10)+'</b></div>').join('')+'</div>'}
function openDone(w){const pr=prsOf(w);
 $('#doneBody').innerHTML='<div class="donehd"><div class="trophy">'+(pr.length?'🏆':'💪')+'</div><h1>'+(pr.length?(pr.length===1?'New record!':pl(pr.length,'new record')+'!'):'Workout complete')+'</h1><p class="note">'+esc(w.name)+' · '+esc(parseK(w.date).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'}))+'</p></div>'+statCells(w)+
 (pr.length?'<h3 style="margin-top:16px">Personal records</h3>'+pr.map(x=>'<div class="fr"><span>🏆 '+esc(ex(x.ex).n)+'</span><b>'+esc(x.label)+'</b></div>').join(''):'')+
 '<h3 style="margin-top:16px">Muscles worked</h3><div class="sbody">'+bodySvg(setsByMuscle([w],ex))+'</div>'+muscleTable(setsByMuscle([w],ex),8)+
 '<h3 style="margin-top:16px">Exercises</h3>'+w.items.map(i=>{const e=ex(i.ex);return '<div class="fr"><span>'+esc(e.n)+'<em>'+esc(i.sets.map(s=>fmtSet(e,s)).join(', '))+'</em></span></div>'}).join('')+
 '<div class="tiles" style="margin-top:14px"><div><b>'+Object.keys(S.W).length+'</b><span>workouts in total</span></div><div><b>🔥 '+streak()+'</b><span>day streak</span></div></div>';open('sDone')}
function radar(c,p){const val=(m,ks)=>ks.reduce((a,k)=>a+(m[k]||0),0),A=RADAR.map(([l,ks])=>[l,val(c,ks),val(p,ks)]),mx=Math.max(1,...A.flatMap(a=>[a[1],a[2]])),cx=110,cy=96,R=66,n=A.length;
 const pt=(i,v)=>{const an=-Math.PI/2+i*2*Math.PI/n;return [(cx+Math.cos(an)*R*v).toFixed(1),(cy+Math.sin(an)*R*v).toFixed(1)]};
 let g='';[.25,.5,.75,1].forEach(f=>g+='<polygon points="'+A.map((_,i)=>pt(i,f).join(',')).join(' ')+'" fill="none" stroke="var(--line)"/>');
 A.forEach((a,i)=>{const [x,y]=pt(i,1),[lx,ly]=pt(i,1.25);g+='<line x1="'+cx+'" y1="'+cy+'" x2="'+x+'" y2="'+y+'" stroke="var(--line)"/><text x="'+lx+'" y="'+(+ly+4)+'" text-anchor="middle">'+a[0]+'</text>'});
 g+='<polygon points="'+A.map((a,i)=>pt(i,a[2]/mx).join(',')).join(' ')+'" fill="none" stroke="var(--mute)" stroke-dasharray="4 3" stroke-width="2"/><polygon points="'+A.map((a,i)=>pt(i,a[1]/mx).join(',')).join(' ')+'" fill="var(--acc)" fill-opacity=".22" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round"/>';
 return '<svg viewBox="0 0 220 192" class="radar" role="img" aria-label="Muscle balance: last 30 days against the 30 days before">'+g+'</svg><div class="legend"><span class="lg1">Last 30 days</span><span class="lg3">30 days before</span></div><div class="mtab2">'+A.map(a=>'<div><span>'+a[0]+'</span><b>'+(Math.round(a[1]*10)/10)+' sets <em>'+(a[2]?(a[1]>=a[2]?'▲ ':'▼ ')+Math.abs(Math.round((a[1]-a[2])/a[2]*100))+'%':a[1]?'new':'')+'</em></b></div>').join('')+'</div>'}
function yearGrid(y,D,small){return '<div class="ygrid'+(small?' sm':'')+'">'+[...Array(12)].map((_,mi)=>{const first=new Date(y,mi,1),nd=new Date(y,mi+1,0).getDate(),tk=today();let c='';for(let i=0;i<wd(first);i++)c+='<i class="e"></i>';for(let d=1;d<=nd;d++){const k=dkey(new Date(y,mi,d));c+='<i class="'+(D.has(k)?'on':k>tk?'f':'')+'"></i>'}return '<div><span>'+first.toLocaleDateString(undefined,{month:'short'})+'</span><div class="mg">'+c+'</div></div>'}).join('')+'</div>'}
function longestStreak(dates){const L=[...new Set(dates)].sort();let best=0,cur=0,prev=null;L.forEach(k=>{cur=prev&&(parseK(k)-parseK(prev))/864e5===1?cur+1:1;best=Math.max(best,cur);prev=k});return best}
function wsIn(a,b){return Object.values(S.W).filter(w=>w.date>=a&&w.date<=b)}
let stTab='body',stDay=null,stMonth=null;
const STT=[['body','Body'],['muscles','Muscles'],['ex','Exercises'],['month','Month'],['year','Year']];
function openStats(t){if(t)stTab=t;renderStats();open('sStats')}
function renderStats(){const tk=today();let h='<div class="seg">'+STT.map(([k,l])=>'<button data-st="'+k+'" class="'+(stTab===k?'on':'')+'">'+l+'</button>').join('')+'</div>';
 if(stTab==='body'){const days=lastDays(0).reverse();h+='<h3>Last 7 days body graph</h3><p class="note" style="margin-top:2px">Which muscles you trained, darker means more sets. Tap a day.</p><div class="dchips"><button data-sd="" class="'+(!stDay?'on':'')+'"><span>All</span><b>7d</b></button>'+days.map(k=>{const d=parseK(k),has=Object.values(S.W).some(w=>w.date===k);return '<button data-sd="'+k+'" class="'+(stDay===k?'on':'')+'"><span>'+'MTWTFSS'[wd(d)]+'</span><b>'+d.getDate()+'</b>'+(has?'<i></i>':'')+'</button>'}).join('')+'</div>';
  const W=stDay?wsIn(stDay,stDay):wsIn(days[0],tk),m=setsByMuscle(W,ex);h+='<div class="sbody">'+bodySvg(m)+'</div>'+(Object.keys(m).length?muscleTable(m):'<p class="note">No workouts '+(stDay?'on this day':'in the last 7 days')+'.</p>')}
 if(stTab==='muscles'){const mon=monday(new Date()),a=dkey(mon),pm=new Date(mon);pm.setDate(pm.getDate()-7);const pe=new Date(mon);pe.setDate(pe.getDate()-1);
  const cur=setsByMuscle(wsIn(a,tk),ex),prev=setsByMuscle(wsIn(dkey(pm),dkey(pe)),ex),keys=MG.map(x=>x[0]).filter(k=>cur[k]||prev[k]),mx=Math.max(1,...keys.map(k=>Math.max(cur[k]||0,prev[k]||0)));
  h+='<h3>Set count per muscle group</h3><p class="note" style="margin-top:2px">This week against last week. Around 10 to 20 hard sets a week per muscle builds strength and size; muscles you are rehabbing need fewer.</p><div class="legend"><span class="lg1">This week</span><span class="lg2">Last week</span></div>'+
  (keys.length?'<div class="pairs">'+keys.map(k=>'<div><span>'+esc(MGN[k])+'</span><div><i style="width:'+((cur[k]||0)/mx*100)+'%"></i><i class="p" style="width:'+((prev[k]||0)/mx*100)+'%"></i></div><b>'+(Math.round((cur[k]||0)*10)/10)+'</b></div>').join('')+'</div>':'<p class="note">No sets logged in the last two weeks.</p>');
  const d=n=>dkey(new Date(Date.now()-n*864e5));h+='<h3 style="margin-top:22px">Muscle distribution</h3><p class="note" style="margin-top:2px">Your balance across the body, last 30 days against the 30 before.</p>'+radar(setsByMuscle(wsIn(d(29),tk),ex),setsByMuscle(wsIn(d(59),d(30)),ex))}
 if(stTab==='ex'){const cnt={},sets={};Object.values(S.W).forEach(w=>{new Set(w.items.map(i=>i.ex)).forEach(id=>cnt[id]=(cnt[id]||0)+1);w.items.forEach(i=>sets[i.ex]=(sets[i.ex]||0)+i.sets.length)});const L=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,15),mx=L.length?L[0][1]:1;
  h+='<h3>Main exercises</h3><p class="note" style="margin-top:2px">What you do most often, with your best set.</p>'+(L.map(([id,n])=>{const e=ex(id),b=bestOf(id);return '<div class="mex" data-ex="'+esc(id)+'"><div class="pic">'+thumb(e)+'</div><div><b>'+esc(e.n)+'</b><span>'+pl(n,'workout')+' · '+pl(sets[id],'set')+(b?' · best '+esc(b.label):'')+'</span><i><s style="width:'+(n/mx*100)+'%"></s></i></div></div>'}).join('')||'<p class="note">Log a workout to see your main exercises.</p>')}
 if(stTab==='month'){const m0=stMonth||new Date(new Date().getFullYear(),new Date().getMonth(),1);stMonth=m0;const a=dkey(m0),e=dkey(new Date(m0.getFullYear(),m0.getMonth()+1,0)),pa=dkey(new Date(m0.getFullYear(),m0.getMonth()-1,1)),pe=dkey(new Date(m0.getFullYear(),m0.getMonth(),0));
  const agg=W=>({n:W.length,days:new Set(W.map(w=>w.date)).size,dur:W.reduce((x,w)=>x+(w.end-w.start),0),vol:W.reduce((x,w)=>x+volOf(w),0),sets:W.reduce((x,w)=>x+nSets(w),0),pr:W.reduce((x,w)=>x+prsOf(w).length,0)}),WM=wsIn(a,e),A=agg(WM),B=agg(wsIn(pa,pe));
  const dl=(x,y)=>y?'<em class="'+(x>=y?'up':'dn')+'">'+(x>=y?'▲ ':'▼ ')+Math.abs(Math.round((x-y)/y*100))+'%</em>':'';
  h+='<div class="calh"><button data-mo="-1" aria-label="Previous month">‹</button><b>'+esc(m0.toLocaleDateString(undefined,{month:'long',year:'numeric'}))+'</b><button data-mo="1" aria-label="Next month">›</button></div><div class="tiles mt">'+
  [[A.n,'workouts',dl(A.n,B.n)],[A.days,'active days',dl(A.days,B.days)],[fmtDur(A.dur),'training time',dl(A.dur,B.dur)],[Math.round(A.vol).toLocaleString()+' '+S.set.unit,'volume',dl(A.vol,B.vol)],[A.sets,'sets',dl(A.sets,B.sets)],['🏆 '+A.pr,'records',dl(A.pr,B.pr)]].map(([b,s,d])=>'<div><b>'+esc(b)+'</b><span>'+s+'</span>'+d+'</div>').join('')+'</div><p class="note">Arrows compare with the month before.</p>';
  const D=new Set(WM.map(w=>w.date));let c='';for(let i=0;i<wd(m0);i++)c+='<i class="e"></i>';const nd=new Date(m0.getFullYear(),m0.getMonth()+1,0).getDate();for(let d=1;d<=nd;d++){const k=dkey(new Date(m0.getFullYear(),m0.getMonth(),d));c+='<i class="'+(D.has(k)?'on':k>tk?'f':'')+'"><b>'+d+'</b></i>'}
  h+='<div class="mcal">'+['M','T','W','T','F','S','S'].map(x=>'<span>'+x+'</span>').join('')+c+'</div>';const m=setsByMuscle(WM,ex);if(Object.keys(m).length)h+='<h3 style="margin-top:18px">Muscles this month</h3><div class="sbody">'+bodySvg(m)+'</div>'+muscleTable(m,6)}
 if(stTab==='year'){const y=new Date().getFullYear(),W=wsIn(y+'-01-01',y+'-12-31'),D=new Set(W.map(w=>w.date)),cnt={},dow=[0,0,0,0,0,0,0];W.forEach(w=>{dow[wd(parseK(w.date))]++;new Set(w.items.map(i=>i.ex)).forEach(id=>cnt[id]=(cnt[id]||0)+1)});
  const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,3),m=setsByMuscle(W,ex),tm=Object.entries(m).sort((a,b)=>b[1]-a[1])[0],fav=W.length?DAYN[dow.indexOf(Math.max(...dow))]:null;
  h+='<div class="yr"><div class="yrhd"><b>'+y+'</b><span>Your year in motion</span></div>'+yearGrid(y,D)+'</div><div class="tiles mt">'+[[W.length,'workouts'],[D.size,'active days'],[fmtDur(W.reduce((x,w)=>x+(w.end-w.start),0)),'training time'],[Math.round(W.reduce((x,w)=>x+volOf(w),0)).toLocaleString()+' '+S.set.unit,'lifted in total'],[longestStreak([...D])+' days','longest streak'],['🏆 '+W.reduce((x,w)=>x+prsOf(w).length,0),'records']].map(([b,s])=>'<div><b>'+esc(b)+'</b><span>'+s+'</span></div>').join('')+'</div>';
  if(W.length)h+='<div class="hl">'+(fav?'<p>📅 Your favourite training day is <b>'+fav+'</b>.</p>':'')+(tm?'<p>💪 Your most trained muscle group is <b>'+esc(MGN[tm[0]])+'</b>.</p>':'')+(top.length?'<p>⭐ Top exercises: '+top.map(([id,n])=>'<b>'+esc(ex(id).n)+'</b> ('+n+')').join(', ')+'.</p>':'')+'</div><h3 style="margin-top:16px">Your year on the body</h3><div class="sbody">'+bodySvg(m)+'</div>';else h+='<p class="note">Log workouts to build your year.</p>'}
 $('#stBody').innerHTML=h}
$('#stBody').addEventListener('click',ev=>{const b=ev.target.closest('[data-st],[data-sd],[data-mo],[data-ex]');if(!b)return;if(b.dataset.st){stTab=b.dataset.st;renderStats();$('#sStats').scrollTop=0}else if(b.dataset.sd!=null){stDay=b.dataset.sd||null;renderStats()}else if(b.dataset.mo){stMonth=new Date(stMonth.getFullYear(),stMonth.getMonth()+ +b.dataset.mo,1);renderStats()}else if(b.dataset.ex)openDet(b.dataset.ex)});
document.addEventListener('click',ev=>{const s=ev.target.closest('[data-stats]');if(s){openStats(s.dataset.stats);return}const w=ev.target.closest('[data-wday]');if(w){calSel=w.dataset.wday;const d=parseK(calSel);calM=new Date(d.getFullYear(),d.getMonth(),1);go('me');setTimeout(()=>{const c=$('#cal');if(c)c.scrollIntoView({block:'start'})},60)}});


// ================= food autopilot: usual meals, frequent foods, scheduled water
const SLOTN={b:'breakfast',l:'lunch',s:'snack',d:'dinner'};
function pastDays(n){const out=[];for(let i=1;i<=n;i++){const d=new Date();d.setDate(d.getDate()-i);out.push(dkey(d))}return out}
const nameKey=f=>(f.n||'').toLowerCase().trim();
function usuals(sl,max){const combos={},items={};
 pastDays(28).forEach(k=>{const dd=S.D[k];if(!dd||!dd.food)return;const it=dd.food.filter(f=>f.slot===sl);if(!it.length)return;
  const key=it.map(nameKey).sort().join(' + ');(combos[key]=combos[key]||{n:0,items:it}).n++;
  new Set(it.map(nameKey)).forEach(nk=>{const f=it.find(x=>nameKey(x)===nk);(items[nk]=items[nk]||{n:0,items:[f]}).n++})});
 let L=Object.values(combos).filter(c=>c.n>=2).sort((a,b)=>b.n-a.n);
 const taken=new Set(L.flatMap(c=>c.items.map(nameKey)));
 L=L.concat(Object.values(items).filter(c=>c.n>=3&&!taken.has(nameKey(c.items[0]))).sort((a,b)=>b.n-a.n));
 const y=S.D[pastDays(1)[0]],yi=y&&y.food?y.food.filter(f=>f.slot===sl):[];
 if(yi.length&&!L.some(c=>c.items.map(nameKey).sort().join()===yi.map(nameKey).sort().join()))L.push({n:1,items:yi,yest:1});
 return L.slice(0,max||2)}
const mealKcal=it=>Math.round(it.reduce((a,f)=>a+f.kcal*(f.q||1),0));
const mealName=it=>it.map(f=>f.n+(f.q&&f.q!=1?' × '+f.q:'')).join(' + ');
const USU={};
function usualBtns(sl,max,cls){const L=usuals(sl,max);USU[sl]=L;return L.map((c,i)=>'<div class="usu'+(cls?' '+cls:'')+'"><span><b>'+esc(mealName(c.items))+'</b><em>'+mealKcal(c.items)+' kcal · '+(c.yest?'same as yesterday':c.n+'× in the last 4 weeks')+'</em></span><button class="btn s" data-usual="'+sl+'|'+i+'">Log</button></div>').join('')}
function logUsual(v){const [sl,i]=v.split('|'),c=(USU[sl]||[])[+i];if(!c)return;const d=day();c.items.forEach(f=>d.food.push({id:nid(),fid:f.fid,n:f.n,kcal:f.kcal,p:f.p,c:f.c||0,f:f.f||0,q:f.q||1,slot:sl}));put('D',today());renderView();toast(cap(SLOTN[sl])+' logged: '+mealKcal(c.items)+' kcal')}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-usual]');if(b){ev.stopPropagation();logUsual(b.dataset.usual)}},true);
function usualPrompt(){const sl=slotNow(),d=day();if(d.food.some(f=>f.slot===sl))return '';const h=usualBtns(sl,2);if(!h)return '';
 return '<div class="card autoc"><p class="lab" style="margin-top:0">🍽 '+cap(SLOTN[sl])+' time. Having your usual?</p>'+h+'<button class="linkb" data-go="food">Something else ›</button></div>'}
function frequentFoods(n){const c={};pastDays(28).forEach(k=>{const dd=S.D[k];if(dd&&dd.food)dd.food.forEach(f=>{const nk=nameKey(f);(c[nk]=c[nk]||{n:0,f}).n++})});return Object.values(c).filter(x=>x.n>=2).sort((a,b)=>b.n-a.n).slice(0,n||8)}
let FREQ=[];
// water on a schedule
const WDEF={on:false,ml:250,every:2,from:8,to:22};
const wcfg=()=>Object.assign({},WDEF,S.set.wauto||{});
function wSlots(c){const out=[];for(let t=+c.from;t<=+c.to+1e-9;t+=+c.every)out.push(Math.round(t*100)/100);return out}
function waterAuto(quiet){const c=wcfg();if(!c.on)return;const d=day(),now=new Date(),h=now.getHours()+now.getMinutes()/60;d.wa=d.wa||[];let n=0;
 wSlots(c).forEach(t=>{if(t<=h&&!d.wa.includes(t)){d.wa.push(t);d.water=(d.water||0)+(+c.ml);n++}});
 if(n){put('D',today());if(view==='today'||view==='food')renderView();if(!quiet)toast('💧 Added '+(n*c.ml)+' ml of water on your schedule. Tap − Water if you skipped it')}}
function wStart(){const c=wcfg(),d=day(),now=new Date(),h=now.getHours()+now.getMinutes()/60;d.wa=wSlots(c).filter(t=>t<=h);put('D',today())}
const hh=t=>{const H=Math.floor(t),M=Math.round((t-H)*60);return H+':'+String(M).padStart(2,'0')};
function waterBox(){const c=wcfg(),sel=(k,L,f)=>'<select data-wa="'+k+'" aria-label="'+k+'">'+L.map(v=>'<option value="'+v+'"'+(+c[k]===v?' selected':'')+'>'+f(v)+'</option>').join('')+'</select>';
 return '<details class="autow"'+(c.on?'':'')+'><summary>💧 Water on autopilot: <b>'+(c.on?'on, '+c.ml+' ml every '+(c.every+'').replace('.5','½')+' h':'off')+'</b></summary><p class="note">For a habit you keep, like a bottle on your desk or a glass with every meal. The app adds it at each time below, even if the app is closed then. Tap − Water if you skip one.</p>'+
 '<label class="sw"><input type="checkbox" data-wa="on"'+(c.on?' checked':'')+'> Add water automatically</label><div class="two" style="margin-top:8px"><label class="f">Amount'+sel('ml',[150,200,250,300,500,750,1000],v=>v+' ml')+'</label><label class="f">Every'+sel('every',[1,1.5,2,3,4],v=>(v+'').replace('.5','½')+' hours')+'</label><label class="f">From'+sel('from',[5,6,7,8,9,10,11],v=>v+':00')+'</label><label class="f">Until'+sel('to',[17,18,19,20,21,22,23],v=>v+':00')+'</label></div><p class="note">'+wSlots(c).length+' times a day: '+wSlots(c).map(hh).join(', ')+' = '+(wSlots(c).length*c.ml).toLocaleString()+' ml</p></details>'}
document.addEventListener('change',ev=>{const t=ev.target;if(!t.dataset||!t.dataset.wa)return;const c=wcfg(),k=t.dataset.wa;
 if(k==='on'){c.on=t.checked}else c[k]=+t.value;S.set.wauto=c;put('set');if(k==='on'&&c.on){wStart();toast('Water autopilot on. The next glass is added at the next time on your schedule')}else if(c.on)wStart();const o=$('.autow');const wasOpen=o&&o.open;renderView();const n=$('.autow');if(n&&wasOpen)n.open=true});
setInterval(()=>waterAuto(),60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)waterAuto()});

// ================= boot
renderView();waterAuto(true);loadLocalMedia();
(async()=>{try{const c=window.claude;if(!c||!c.use)return;
 c.use('tts').then(t=>{tts=t}).catch(()=>{});c.use('assets').then(a=>{assets=a}).catch(()=>{});
 c.use('sample').then(s=>{sample=s||null;$('#zOff').hidden=!!s;if(zOpen)renderZeno()}).catch(()=>{});
 c.use('dictation').then(d=>{if(!d)return;dict=d;d.onFinal(({text})=>{const t=dictTarget&&$(dictTarget);if(!t)return;t.value=(t.value?t.value.trim()+' ':'')+text;t.dispatchEvent(new Event('input'))});d.onState(({state})=>{const on=state==='listening';const zb=$('#zMic');zb.dataset.on=on?'1':'';zb.classList.toggle('rec',on);const b=$('#dDict');if(b){b.dataset.on=on?'1':'';b.textContent=on?'■ Stop':'🎙 Speak a note'}const s=$('#dDictS');if(s)s.textContent=on?'Listening…':'';if(!on&&dictTarget==='#zIn'&&$('#zIn').value.trim()&&state==='idle'){}});$('#zMic').hidden=false;if(detId&&$('#sDet').classList.contains('on'))renderDet()}).catch(()=>{});
 const [d,u]=await Promise.all([c.use('db'),c.use('user')]);if(!d||!u)return;const id=await u.id();if(!id)return;
 const snap=await d.collection('data/users/'+id).get();if(snap.metadata&&snap.metadata.fromCache)return;db=d;uid=id;
 const got={R:{},W:{},X:{},M:{},D:{},CI:{}};let set=null,pr=null,sc=null,ch=null,oldPlan=null;const oldLogs={};
 snap.docs.forEach(s=>{const k=s.id,v=clone(s.data());if(k==='settings')set=v;else if(k==='profile')pr=v;else if(k==='sched')sc=v.s;else if(k==='chat')ch=v.m;else if(k==='plan')oldPlan=v;else if(k.startsWith('log-'))oldLogs[k.slice(4)]=v;else{const m=BACK[k.slice(0,2)];if(m)got[m][k.slice(2)]=v}});
 const push=[];for(const m of ['R','W','X','M','D','CI'])for(const [k,v] of Object.entries(S[m]))if(!got[m][k]){got[m][k]=v;push.push([m,k])}
 Object.assign(S,got);if(set)S.set=Object.assign({},DSET,set);else push.push(['set']);
 if(pr)S.prof=pr;else if(S.prof)push.push(['prof']);if(sc)S.sched=sc;else if(Object.keys(S.sched).length)push.push(['sched']);if(ch)S.chat=ch;else if(S.chat.length)push.push(['chat']);
 if(Object.keys(oldLogs).length||oldPlan){const bw=new Set(Object.keys(S.W)),bx=new Set(Object.keys(S.X)),bm=new Set(Object.keys(S.M));migrateV1(oldLogs,oldPlan);for(const [m,b] of [['W',bw],['X',bx],['M',bm]])Object.keys(S[m]).forEach(k=>{if(!b.has(k))push.push([m,k])})}
 saveLocal();push.forEach(([m,k])=>put(m,k));renderView();loadLocalMedia();if(S.set.famOn){famPush();famListen()}}catch(e){}})();
}
