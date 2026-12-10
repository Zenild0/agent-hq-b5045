// Muscle groups, exercise → muscle mapping, and a front/back muscle map drawn in SVG.
const MG=[['neck','Neck'],['traps','Traps'],['delts','Shoulders'],['chest','Chest'],['biceps','Biceps'],['triceps','Triceps'],['forearms','Forearms'],['abs','Abs'],['obliques','Obliques'],['lats','Lats & upper back'],['lowback','Lower back'],['glutes','Glutes'],['hips','Hip flexors & adductors'],['quads','Quads'],['hams','Hamstrings'],['calves','Calves'],['shins','Shins & ankles']];
const MGN=Object.fromEntries(MG);
const MRX=[['neck',/neck/],['traps',/trapez|^traps$/],['delts',/deltoid|rotator|shoulder|infraspin|supraspin|subscap|teres|posterior capsule/],['chest',/chest|pector/],['biceps',/bicep/],['triceps',/tricep/],['forearms',/forearm|grip|wrist|pronator|supinator|^hand$/],
 ['abs',/core|abdomin|rectus|diaphragm|whole body/],['obliques',/oblique|quadratus/],['lats',/^lats$|latissim|rhomboid|upper back|thoracic|^back$/],['lowback',/lower back|back extensor|lumbar|^spine$/],['glutes',/glute|piriform|hip stabil|^hips$|whole body/],['hips',/hip flexor|adductor/],
 ['quads',/quad(?!ratus)|^legs$|knee joint|it band|whole body/],['hams',/hamstring|^legs$/],['calves',/calf|calves|gastro|achilles|ankle muscles/],['shins',/tibialis|shin|peroneal|^ankles?$|foot|plantar/]];
const REGMG={'Neck':['neck'],'Shoulder':['delts'],'Upper back':['lats'],'Chest':['chest'],'Arms':['biceps'],'Elbow & wrist':['forearms'],'Core & lower back':['abs'],'Hip & glutes':['glutes'],'Knee & thigh':['quads'],'Ankle & foot':['calves'],'Balance':['shins','glutes'],'Cardio & mobility':[]};
const _mus={};
function musOf(e){if(!e)return {p:[],s:[],all:[]};if(_mus[e.id]&&!e.custom)return _mus[e.id];const parts=String(e.m||'').toLowerCase().split(/,\s*|\s+and\s+/).map(x=>x.trim()).filter(Boolean);const out=[];
 parts.forEach(t=>MRX.forEach(([k,re])=>{if(re.test(t)&&!out.includes(k))out.push(k)}));if(!out.length)(REGMG[e.r]||[]).forEach(k=>out.push(k));
 const r={p:out.slice(0,1),s:out.slice(1),all:out};if(!e.custom)_mus[e.id]=r;return r}
// sets per muscle: primary = 1 set, secondary = 0.5 set (warm-up sets not counted)
function setsByMuscle(ws,exf){const o={};ws.forEach(w=>w.items.forEach(it=>{const m=musOf(exf(it.ex)),n=it.sets.filter(s=>s.done!==false&&s.t!=='W').length;if(!n)return;m.p.forEach(k=>o[k]=(o[k]||0)+n);m.s.forEach(k=>o[k]=(o[k]||0)+n*.5)}));return o}
const RADAR=[['Chest',['chest']],['Back',['lats','traps','lowback']],['Shoulders',['delts']],['Arms',['biceps','triceps','forearms']],['Legs',['quads','hams','glutes','calves','shins','hips']],['Core',['abs','obliques']]];

// left-half shapes (mirrored for the right side); C = centre shapes drawn once
const BFRONT={sil:'M50 27L45.5 27.5L44.5 33Q36 34 31 37Q23 39 21 49L19 72L16 98L14 110Q14 116 18 116L21 104L27 80L30 62L32 58L33 78Q34 88 34 96Q31 112 32 130Q33 142 35 150Q32 168 35 188L33 197Q40 199 43 196L42 188Q44 168 43 150Q45 140 46.5 128L48 106L50 104Z',
 m:[['neck','M45.6 28.5L49.6 30L49.6 35.5L44.8 34Z'],['traps','M44.6 34Q39 35 34.6 37L45.5 37Z'],['delts','M34 37.6Q24.5 38 22.6 49Q23.4 54 26.4 56L29.4 47Q31.6 41.4 35.6 38.8Z'],['chest','M36.6 38.6Q44 37.6 49.5 39.2L49.5 53.6Q42 57 34.6 52.6Q31.6 48 33 43Q34 40.2 36.6 38.6Z'],
  ['biceps','M26.6 57.6Q22.6 63 22.6 71Q24.6 75.6 28 73.2Q30.6 66 30.2 57.6Z'],['forearms','M22.6 76.2Q19 87 17.6 98L20.6 99.6Q25.6 89 27.8 77.6Z'],['obliques','M34.6 54.2Q38.6 57.6 43 57.2L44 86Q38.6 84 36 76Q34 65 34.6 54.2Z'],
  ['hips','M38.4 92.4Q44 94.6 49.4 99.6L48 110Q42 103 38.4 92.4Z'],['quads','M35.6 95Q31.6 110 33 130Q35 140 39.6 142.2Q45.6 132 47.6 112Q42 104 37.6 93.4Z'],['shins','M36 151.4Q34.6 168 37.2 186L40.6 186Q42.6 168 42 151.4Q39 149.4 36 151.4Z']],
 C:[['abs','M43.6 56.2Q50 54.6 56.4 56.2L55.6 86Q50 91 44.4 86Z']],lines:'M50 56V89M44 64.5H56M44.2 72H55.8M44.4 79.5H55.6'};
const BBACK={sil:BFRONT.sil,
 m:[['delts','M35 37.6Q25 38 22.6 49Q23.4 54 26.4 56L29.4 47Q32 41 37 38.6Z'],['lats','M37.4 39.2L44 44.6L48 64L47 76Q40 73 36 65Q33 55 33.2 47Q34 42 37.4 39.2Z'],['triceps','M26.6 57.6Q22 64 22.6 72Q25 76.6 28.6 73.6Q31 66 30.6 57.6Z'],
  ['forearms','M22.6 76.2Q19 87 17.6 98L20.6 99.6Q25.6 89 27.8 77.6Z'],['glutes','M34.6 89Q42 87 49.5 93L49.5 108Q42 112.6 35 107Q33 98 34.6 89Z'],['hams','M35.2 109.4Q33.6 126 37 142L42 142Q46 127 48.4 111.4Q42 114 35.2 109.4Z'],['calves','M35 151.2Q32 162 35.6 177L41 177Q44.6 163 42.6 151.2Q39 148.6 35 151.2Z']],
 C:[['traps','M50 27.4L56 33L63 37L56 44.4L52 63L50 66L48 63L44 44.4L37 37L44 33Z'],['lowback','M45 69.6Q50 67.6 55 69.6L56 88Q50 90 44 88Z']],lines:'M50 66V88'};
function mfill(k,map,max,sel){if(sel)return sel===k?'var(--acc)':'var(--mus)';const v=map&&map[k]||0;if(!v)return 'var(--mus)';const pct=Math.round(30+70*Math.min(1,v/(max||1)));return 'color-mix(in srgb,var(--acc) '+pct+'%,var(--mus))'}
function bodySvg(map,o){o=o||{};const max=Math.max(1,...Object.values(map||{}));const lab=k=>(MGN[k]||k)+(map&&map[k]?': '+(Math.round(map[k]*10)/10)+' sets':'');
 const fig=(B,dx,title)=>{const mir='matrix(-1 0 0 1 100 0)';let g='<g transform="translate('+dx+' 0)"><ellipse cx="50" cy="15.5" rx="8.6" ry="10.6" class="sil"/><path class="sil" d="'+B.sil+'"/><path class="sil" d="'+B.sil+'" transform="'+mir+'"/>';
  const pth=(k,d,tr)=>'<path d="'+d+'"'+(tr?' transform="'+tr+'"':'')+' fill="'+mfill(k,map,max,o.sel)+'" data-mg="'+k+'" class="mz'+(o.sel===k?' on':'')+'"'+(o.pick?' tabindex="0" role="button" aria-label="'+(MGN[k]||k)+'"':'')+'><title>'+lab(k)+'</title></path>';
  B.m.forEach(([k,d])=>{g+=pth(k,d)+pth(k,d,mir)});B.C.forEach(([k,d])=>g+=pth(k,d));g+='<path d="'+B.lines+'" class="mline"/>';
  if(o.labels!==false)g+='<text x="50" y="208" text-anchor="middle" class="mlab">'+title+'</text>';return g+'</g>'};
 return '<svg viewBox="8 0 194 212" class="bsvg'+(o.cls?' '+o.cls:'')+'" role="'+(o.pick?'group':'img')+'" aria-label="'+(o.aria||'Muscle map')+'">'+fig(BFRONT,0,'Front')+fig(BBACK,100,'Back')+'</svg>'}
