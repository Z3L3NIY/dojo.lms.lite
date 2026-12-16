"use strict";
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// SVG presentation attributes reference the same tokens as the slide UI.
const primary='var(--primary)', ink='var(--primary-ink)', fg='var(--fg)', secondary='var(--fg-2)';
const muted='var(--fg-3)', line='var(--border-strong)', success='var(--success)', failure='var(--destructive)';
const paper='var(--bg)', surface='var(--bg-2)', track='var(--bg-3)';
const passFill='var(--success-bg)', failFill='var(--error-bg)', selection='var(--primary-soft)';

const deck=JSON.parse($('qa-dojo-deck').textContent);
const slides=deck.slides;
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
$('section').innerHTML=deck.section.map(escapeText).join(' <span>/</span> ');
const icons={
  "download": "M-21 8v13h42V8M0-22v29M-10-3 0 7 10-3",
  "box": "M0-24 22-12v25L0 25-22 13v-25zM-22-12 0 0l22-12M0 0v25M-11-18 11-6",
  "test": "M-10-23H10M-6-23v15L-21 17q-2 6 5 6h32q7 0 5-6L6-8v-15M-13 5Q-6 1 0 5T13 5",
  "screen": "M-25-19h50v33h-50zM0 14v9m-12 0h24M-7-10l-7 7 7 7m14-14 7 7-7 7",
  "link": "M-3-11l7-7a12 12 0 0 1 17 17l-9 9a12 12 0 0 1-17 0M3 11l-7 7a12 12 0 0 1-17-17l9-9a12 12 0 0 1 17 0M-7 7 7-7",
  "server": "M-23-20H23V-3H-23ZM-23 4H23V21H-23ZM-15-12h7m-7 25h7M14-12h.5M14 13h.5",
  "check": "M-21 0l14 14 28-28",
  "branch": "M-14 -22v44M-14 1Q14 1 14-14M6-7l8-8 8 8",
  "code": "M-12-12l-12 12 12 12M12-12l12 12-12 12M6-20l-12 40",
  "chart": "M-21-22v44h44M-12 10V3M0 10v-20M12 10v-30",
  "file": "M-16-23h21l12 12v34h-33zM5-23v12h12M-7 0H8M-7 10H8"
};
// SVG primitives use the same 1440 × 360 coordinate space on all three slides.
function group(x,y,color,content,attrs=''){
  return `<g transform="translate(${x} ${y})" color="${color}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" ${attrs}>${content}</g>`;
}
function txt(x,y,str,color=secondary,cls='',anchor='middle'){
  return `<text x="${x}" y="${y}" color="${color}" class="${cls}" stroke="none" text-anchor="${anchor}">${escapeText(str)}</text>`;
}
const path = (d,attrs='')=>`<path d="${d}" ${attrs}/>`;
const box = (x,y,w,h,r,fill=paper,attrs='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${attrs}/>`;
const dot = (x,y,r,attrs='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none" ${attrs}/>`;
const ring = (x,y,r,attrs='')=>`<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`;
function wire(x1,x2,y,label,live=false,color=primary,waiting=false){
  const d=`M${x1} ${y}H${x2}`;
  return group(0,0,live?color:waiting?'var(--trace)':muted,
    path(d,`opacity=".76" stroke-width="2" ${waiting?'stroke-dasharray="6 8"':''}`)+
    path(`M${x2-9} ${y-8}l10 8-10 8`)+
    (label?txt((x1+x2)/2,y-24,label,live?color:secondary,'small'):'')+
    (live?packet(d):''));
}
function packet(d,seconds=1.8){
  if(reduced.matches)return path(d,'stroke-width="3"');
  return `<g class="packet"><animateMotion path="${d}" dur="${seconds}s" repeatCount="indefinite" rotate="auto" keyTimes="0;0.83;1" keyPoints="0;1;1" calcMode="linear"/>
    <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.11;.68;.83;1" dur="${seconds}s" repeatCount="indefinite"/>
    <path d="M-20 0H0" stroke-width="4" stroke="currentColor" stroke-opacity=".42"/>${dot(0,0,3.6)}</g>`;
}
function server(x,y,color,active=false){
  let body='';
  for(let n=0;n<3;n++){
    body+=group(0,n*53-53,color,
      box(-79,-22,158,44,8,paper)+path('M-57 -6v12m9-12v12m9-12v12m9-12v12','stroke-width="3" opacity=".75"')+
      dot(40,0,3.8,'opacity=".5"')+dot(56,0,4.2,active?'class="pulse"':''));
  }
  return group(x,y,color,body+path('M0 75v19m-46 0h39m14 0h39')+box(-7,87,14,14,3,track),'');
}
function overview(item,step){
  const c1=step===0?primary:secondary, c2=step===1?primary:secondary, c3=step===2?primary:secondary;
  const laptop=group(184,143,c1,
    box(-120,-83,240,158,10,step===0?selection:paper)+box(-109,-72,218,136,5,paper,'stroke-opacity=".34"')+
    path('M-120 75h240l22 13q-3 10-18 10h-248q-15 0-18-10z','fill="var(--bg-3)"')+
    path('M-142 88h284M-29 76l5 5h48l5-5','opacity=".65" stroke-width="1.6"')+
    dot(-94,-59,3)+dot(-83,-59,3,'opacity=".6"')+dot(-72,-59,3,'opacity=".3"')+
    path('M-108 -46h216M-72 -26h72m-72 12h108','stroke-opacity=".46" stroke-width="2"')+
    box(-73,3,146,43,6,selection,'stroke="var(--primary)"'+(step===0?' class="newButton"':''))+txt(0,32,item.button,ink,'')+
    group(49,31,fg,path('M0 0l8 32 7-10 11 14 6-5-11-13 13-3z','fill="var(--bg)"'),step===0?'class="pointer"':''));
  const repo=group(549,145,c2,
    box(-85,-67,200,151,10,surface,'stroke-opacity=".25"')+
    box(-94,-76,200,151,10,surface,'stroke-opacity=".52"')+
    box(-103,-85,200,151,10,step===1?selection:paper)+
    path('M-102 -36H96','stroke-opacity=".46"')+
    path('M-78 -70v19m0-5q0-6 13-6v-4')+ring(-78,-72,3.5,'fill="var(--bg)"')+
    ring(-65,-69,3.5)+ring(-78,-50,3.5,'fill="var(--bg)"')+txt(-47,-53,item.branch,fg,'','start')+
    path('M-63 -12v57M-63 22q0-10 22-10h8q16 0 16-15v-9')+
    ring(-63,-11,6,'fill="var(--bg)"')+ring(-63,43,6,'fill="var(--bg)"')+ring(-17,-11,6,'fill="var(--bg)"')+
    path('M5 -11H68M-17 35h85','stroke-opacity=".68" stroke-width="4"')+
    (step>0?dot(-17,-11,4,'class="pulse"'):''));
  let pins='';
  for(let p=-56;p<=56;p+=28)pins+=`M${p} -74v-17M${p} 74v17M-88 ${p}h-17M88 ${p}h17`;
  const chip=group(907,144,c3,path(pins,'stroke-width="3" stroke-opacity=".72"')+
    box(-88,-74,176,148,10,step===2?selection:paper)+box(-76,-62,152,124,6,step===2?selection:surface,'stroke-opacity=".2"')+
    txt(0,6,'CI/CD',step===2?fg:secondary,'big')+
    (step===2?path('M-48 31H48','stroke-dasharray="10 10" stroke-width="4" class="sweep"'):path('M-34 31H34','opacity=".52"'))+
    dot(-59,-45,3.5,'class="pulse"'));
  const feedback='M907 297V308Q907 326 889 326H202Q184 326 184 308V297';
  return wire(309,437,143,'git push',step===1)+wire(668,793,143,item.trigger,step===2)+
    wire(1017,1187,143,'деплой',false,primary,true)+
    laptop+repo+chip+server(1277,137,muted)+
    txt(184,281,'Локальна версія',step===0?fg:secondary,'name')+
    txt(549,281,'Репозиторій',step===1?fg:secondary,'name')+
    txt(907,281,'Пайплайн',step===2?fg:secondary,'name')+
    txt(1277,281,item.target,secondary,'name')+
    group(0,0,step===2?primary:line,
      path(feedback,'stroke-opacity=".9" stroke-width="1.8"')+
      path('M176 306l8-9 8 9')+
      (step===2?packet(feedback,3.5):'')+
      box(418,306,254,39,8,paper,'stroke-width="1.5"')+
      txt(545,332,step===2?item.run:'Статус запуску',step===2?primary:secondary,'small'));
}


const tick='M-7 0l5 5 10-11', cross='M-6 -6 6 6M-6 6 6-6';
function flow(item,step){
  const stages=item.steps, current=stages[step];
  const failed=(current.failAt??0)-1;
  const pitch=1440/stages.length, centers=stages.map((_,i)=>pitch*(i+.5));
  let output='';
  if(item.groups){
    const {split,left,right}=item.groups;
    function bracket(a,b,label,active){
      const mid=(a+b)/2, gap=label.length*6.5+20;
      return group(0,0,line,
        path(`M${a} 59V46Q${a} 39 ${a+7} 39H${mid-gap} M${mid+gap} 39H${b-7}Q${b} 39 ${b} 46V59`,'stroke-width="1.6"')+
        txt(mid,46,label,active?primary:secondary));
    }
    output=bracket(centers[0]-26,centers[split-1]+26,left,step<split)+
      bracket(centers[split]-26,centers.at(-1)+26,right,step>=split);
  }
  for(let i=1;i<stages.length;i++){
    const blocked=failed>=0&&i>failed;
    output+=wire(centers[i-1]+60,centers[i]-61,134,'',i===step&&!blocked,primary,i>step||blocked);
    if(blocked&&i===failed+1)output+=group((centers[i-1]+centers[i])/2,134,failure,
      ring(0,0,16,'fill="var(--bg-2)"')+path('M-6 0H6','stroke-width="3"'));
  }
  stages.forEach(({node,icon,time},i)=>{
    const done=failed>=0?i<failed:i<step||(current.complete&&i===step);
    const fail=i===failed, skip=failed>=0&&i>failed;
    const live=i===step&&!fail&&!skip&&!done;
    const color=done?success:fail?failure:live?primary:muted;
    const status=done?'Успішно':fail?'Помилка':skip?'Пропущено':live?'Триває':'У черзі';
    const badge=fail||done?group(37,-37,color,'<g class="arrive">'+ring(0,0,15,'fill="var(--bg)"')+path(fail?cross:tick,'stroke-width="3"')+'</g>'):'';
    output+=group(centers[i],134,color,
      (live?ring(0,0,57,'stroke-dasharray="94 264.15" stroke-width="3.5" class="spinner"'):'')+
      ring(0,0,49,`fill="${fail?failFill:live?selection:done?passFill:paper}" stroke-width="2.3"`)+
      (icon?path(icons[icon],'stroke-width="3.3"'):txt(0,11,pad(i+1),color,'big'))+badge+
      node.map((label,n)=>txt(0,(node.length===1?105:91)+n*29,label,live||fail||done?fg:secondary,'name')).join('')+
      txt(0,162,status,live||done||fail?color:secondary,'status')+
      ((done||fail)&&time?txt(0,191,time,secondary,'small'):'')+
      box(-pitch*.43,-59,pitch*.86,260,0,'transparent','stroke="none"'),`data-stage="${i}"`);
  });
  return output;
}

function gate(item,step){
  const {state,rows}=item.steps[step], ok=state==='pass', pending=state==='report';
  const result=ok?success:failure, status=pending?secondary:result;
  const lock=group(0,-7,status,
    (ok?`<g class="swing">${path('M-18 17v-49a18 18 0 0 1 36 0v5','stroke-width="5"')}</g>`:
      path('M-18 0v-15a18 18 0 0 1 36 0V0','stroke-width="5"'))+
    box(-31,0,62,46,8,surface,'stroke-width="4"')+
    (ok?path('M-12 23l8 8 16-18','stroke-width="4"'):dot(0,20,5)+path('M0 21v9','stroke-width="4"')));
  const report=group(48,46,pending?primary:muted,
    box(0,0,475,268,10,paper)+
    path('M1 60H474M23 204H452','stroke-opacity=".38" stroke-width="1.8"')+
    group(34,31,result,ring(0,0,13)+path(ok?tick:cross,'stroke-width="3"'))+
    txt(62,39,item.check,fg,'name','start')+
    rows.map(([name,value],i)=>txt(24,100+i*42,name,secondary,'','start')+
      txt(448,100+i*42,value,[primary,secondary,result][i],'','end')).join('')+
    txt(24,245,'Результат',secondary,'','start')+txt(448,245,ok?'PASS':'FAIL',result,'large','end'));
  const decision=group(812,157,status,
    path('M-91-71h-20v142h20M91-71h20v142H91','opacity=".4" stroke-width="2"')+
    box(-90,-79,180,158,10,pending?paper:ok?passFill:failFill)+
    box(-79,-68,158,136,11,'none','stroke-opacity=".18"')+lock+
    txt(0,129,'Quality gate',fg,'name')+
    txt(0,161,pending?'Потрібен PASS':ok?'Пройдено':item.blocked,status,''));
  const targetColor=ok?success:muted;
  const target=item.icon==='server'?server(1242,148,targetColor,ok):
    group(1242,151,targetColor,ring(0,0,78,`fill="${ok?passFill:paper}"`)+path(icons[item.icon],'transform="scale(1.85)" stroke-width="2.6"'));
  return wire(526,692,157,ok?'PASS':'FAIL',state!=='fail',result)+
    wire(932,1150,157,ok?item.action:'',ok,success,!ok)+
    (state==='fail'?group(1042,157,failure,'<g class="arrive">'+ring(0,0,19,'fill="var(--bg-2)"')+path('M-8 0h16','stroke-width="4"')+'</g>'):'')+
    report+decision+target+txt(1242,286,item.target,ok?fg:secondary,'name')+
    txt(1242,318,ok?item.after:item.before,ok?success:secondary,'');
}

function compare(item,step){
  const rowHeight=264/item.steps.length;
  let body=txt(52,54,item.columns[0],muted,'','start')+
    txt(374,54,item.columns[1],fg,'headline','start')+txt(920,54,item.columns[2],fg,'headline','start')+
    path('M36 76H1404 M344 26V338 M890 26V338','stroke-width="1.5"');
  item.steps.forEach(({name,cells},i)=>{
    const active=step===i, y=76+rowHeight*i, base=y+rowHeight/2+8;
    body+=group(0,0,line,
      box(36,y+3,1368,rowHeight-6,6,active?selection:'transparent','stroke="none"')+
      (active?path(`M37 ${y+8}v${rowHeight-16}`,'stroke="var(--primary)" stroke-width="4"'):'')+
      txt(52,base,name,active?ink:secondary,'name','start')+
      cells.map((value,c)=>txt(374+c*546,base,value,active?fg:secondary,'cell','start')).join('')+
      path(`M36 ${y+rowHeight}H1404`,'stroke-width="1.3"'),`data-stage="${i}"`);
  });
  return group(0,0,line,body);
}

function code(item,step){
  const frame=item.steps[step], lines=frame.lines??item.lines;
  const pitch=Math.min(50,275/lines.length);
  return group(0,0,line,txt(52,44,item.file,secondary,'','start')+
    path('M36 64H1404 M109 64V337','stroke-width="1.5"')+
    lines.map((value,i)=>{
      const y=65+i*pitch, active=frame.highlight.includes(i+1);
      return box(38,y+2,1364,pitch-4,4,active?selection:'transparent','stroke="none"')+
        txt(82,y+pitch/2+7,i+1,active?ink:secondary,'','end')+
        txt(137,y+pitch/2+7,value,active?fg:secondary,'code-line','start');
    }).join(''));
}
const scenes={overview,flow,gate,compare,code};


const pad=n=>String(n).padStart(2,'0');
const lastStep = s => slides[s].steps.length - 1;
let slide=0, step=0, timer=0;
const atEnd=()=>slide===slides.length-1&&step===lastStep(slide);


function render(changeSlide){
  const item=slides[slide], frame=item.steps[step];
  if(changeSlide){
    $('topic').textContent=item.topic;
    $('summary').textContent=item.summary;
    $('label').textContent=item.label;
    $('page').textContent=pad(slide+1)+' / '+pad(slides.length);
    $('prev').disabled=slide===0;
    $('next').disabled=slide===slides.length-1;
    $('steps').innerHTML=item.steps.map(({name},i)=>`<button aria-label="${escapeText(name)}" data-step="${i}"><b aria-hidden="true">${i+1}</b><span>${escapeText(name)}</span></button>`).join('<i class="sep" aria-hidden="true"></i>');
    document.querySelectorAll('.hero,#diagram').forEach(el=>{
      el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
    });
  }
  const title=frame.title??item.title;
  $('title').innerHTML=escapeText(title[0])+'<span>'+escapeText(title[1])+'</span>';
  $('report').hidden=!frame.link;
  $('report').textContent=frame.link?frame.link.label+' →':'';
  $('detail').hidden=!!frame.link;
  $('detail').textContent=frame.detail??item.detail??'Крок '+(step+1)+' із '+item.steps.length;
  $('caption').textContent=frame.caption;
  $('scene').setAttribute('aria-label',frame.caption);
  $('scene').innerHTML=scenes[item.type](item,step);
  $('steps').querySelectorAll('button').forEach((button,i)=>{
    const failed=frame.failAt===i+1;
    const done=i<step&&!failed&&(!frame.failAt||i+1<frame.failAt);
    button.classList.toggle('done',done);
    button.classList.toggle('failed',failed);
    button.querySelector('b').textContent=failed?'×':done?'✓':i+1;
    button.setAttribute('aria-current',i===step?'step':'false');
  });
  const focus=frame.focus??(item.type==='flow'?step/lastStep(slide):0);
  const diagram=$('diagram');
  diagram.scrollTo({left:(diagram.scrollWidth-diagram.clientWidth)*focus,
    behavior:reduced.matches||changeSlide?'instant':'smooth'});
  updatePlay();
}
function updatePlay(){
  $('play').hidden=slides.length===1&&slides[0].steps.length===1;
  const symbol=timer?'M8 5V19M16 5V19':atEnd()?'M4 10a8 8 0 1 1 2 8M4 4v6h6':'M5 12h14m-7-7 7 7-7 7';
  const copy=timer?'Пауза':atEnd()?'Повторити показ':'Показати приклад';
  $('play').innerHTML=`${copy}<svg viewBox="0 0 24 24" aria-hidden="true">${path(symbol)}</svg>`;
  $('play').setAttribute('aria-pressed',String(!!timer));
  $('play').title=timer?'Призупинити автопоказ (0)':'Автопоказ усіх наступних кроків (0)';
}
function pause(){
  clearTimeout(timer);
  timer=0;
  updatePlay();
}
function go(s,t=0,auto=false){
  if(!auto)pause();
  if(!slides[s]||t<0||t>lastStep(s))return;
  const changed=s!==slide;
  slide=s;step=t;
  render(changed);
}
function advance(dir=1,auto=false){
  if(dir===1&&step===lastStep(slide)){
    if(atEnd()){if(!auto)go(0);return;}
    go(slide+1,0,auto);
  }else if(dir===-1&&step===0){
    if(slide>0)go(slide-1,lastStep(slide-1));
  }else go(slide,step+dir,auto);
}
function autoplay(){
  if(timer){pause();return;}
  if(atEnd()){go(0);if(atEnd())return;}
  function schedule(){
    timer=setTimeout(()=>{
      advance(1,true);
      if(atEnd())pause();else schedule();
    },slides[slide].steps[step].ms??deck.ms??4250);
    updatePlay();
  }
  schedule();
}
$('theme').onclick=()=>{
  const root=document.documentElement;
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
  const label=root.dataset.theme==='dark'?'Світла тема':'Темна тема';
  $('theme').setAttribute('aria-label',label);
  $('theme').title=label;
};
$('play').onclick=autoplay;
$('report').onclick=()=>{
  const target=slides[slide].steps[step].link?.to;
  if(target)go(slides.findIndex(s=>s.id===target));
};
$('steps').onclick=e=>{
  const target=e.target.closest('[data-step]');
  if(target)go(slide,Number(target.dataset.step));
};
$('scene').onclick=e=>{
  const node=e.target.closest('[data-stage]');
  if(node){
    const index=Number(node.dataset.stage);
    const frame=slides[slide].steps[step];
    if(frame.link&&frame.failAt===index+1)$('report').click();
    else if(index!==step)go(slide,index);
    else advance();
  }else advance();
};
$('prev').onclick=()=>go(slide-1);
$('next').onclick=()=>go(slide+1);
async function fullscreen(){
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
}
if(!document.fullscreenEnabled)$('full').hidden=true;
$('full').onclick=fullscreen;
document.addEventListener('fullscreenchange',()=>{
  const title=document.fullscreenElement?'Вийти з повноекранного режиму':'На весь екран';
  $('full').setAttribute('aria-label',title);
  $('full').title=title+' (F)';
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.code==='Space'&&e.target.matches('button:focus-visible'))return;
  const actions={
    ArrowRight:()=>go(slide+1), ArrowLeft:()=>go(slide-1),
    PageDown:()=>go(slide+1),PageUp:()=>go(slide-1),
    Space:()=>advance(),BracketRight:()=>advance(),BracketLeft:()=>advance(-1),
    Home:()=>go(0),End:()=>go(slides.length-1,lastStep(slides.length-1)),
    Digit0:autoplay,Numpad0:autoplay,KeyF:()=>{if(document.fullscreenEnabled)fullscreen()}
  };
  if(Object.hasOwn(actions,e.code)){e.preventDefault();actions[e.code]();}
});
render(true);
