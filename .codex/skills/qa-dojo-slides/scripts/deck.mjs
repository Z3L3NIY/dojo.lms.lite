#!/usr/bin/env node
// Node.js 18+. Read decks as data. Never evaluate JavaScript from a source HTML.
import {readFileSync, writeFileSync, existsSync, renameSync, lstatSync} from 'node:fs';
import {randomUUID, createHash} from 'node:crypto';
import {resolve, extname} from 'node:path';
import {pathToFileURL} from 'node:url';

const asset = file => readFileSync(new URL('../assets/'+file,import.meta.url));
const read = path => readFileSync(path,'utf8');
const json = data => JSON.stringify(data,null,2)+'\n';
const marker=/<script id="qa-dojo-deck" type="application\/json">([\s\S]*?)<\/script>/;
const original='c5863d621a4b05b6b394df7829b66b4cdbc4dfab71c0eb15fc141efcab51324e';
const icons=['download','box','test','screen','link','server','check','branch','code','chart','file'];
const types={
  overview:['button','branch','trigger','run','target'],
  flow:['groups'],gate:['check','icon','blocked','action','target','before','after'],
  compare:['columns'],code:['file','lines']
};
const fields={
  overview:[], flow:['node','icon','time','failAt','complete'], gate:['state','rows'],
  compare:['cells'], code:['highlight','lines']
};

function requireValue(ok,message){
  if(!ok)throw Error(message);
}
function object(value,allowed,where){
  requireValue(value&&typeof value==='object'&&!Array.isArray(value),where+' має бути об’єктом');
  for(const key of Object.keys(value))requireValue(allowed.includes(key),where+' — невідоме поле '+key);
}
function text(value,path){
  requireValue(typeof value==='string'&&value.trim().length,path+' — потрібен непорожній рядок');
}
function array(value,min,max,path){
  requireValue(Array.isArray(value)&&value.length>=min&&value.length<=max,path+' — кількість елементів '+(min===max?min:min+'…'+max));
}
function strings(value,min,max,path){
  array(value,min,max,path);
  value.forEach((v,i)=>text(v,path+'['+i+']'));
}
function interval(value,where){
  if(value!==undefined)requireValue(Number.isInteger(value)&&value>0&&value<=2147483647,where+'.ms — потрібна додатна кількість мілісекунд');
}
function codeLines(lines,path){
  array(lines,1,8,path);
  requireValue(lines.every(v=>typeof v==='string'&&!/[\r\n]/.test(v)),path+' — один рядок коду на елемент');
}
export function validate(deck){
  object(deck,['title','section','slides','ms'],'deck');
  text(deck.title,'title');
  strings(deck.section,1,2,'section');
  interval(deck.ms,'deck');
  array(deck.slides,1,Infinity,'slides');
  const ids=new Set(),links=[];
  for(const [n,s] of deck.slides.entries()){
    const p='slides['+n+']';
    requireValue(typeof s?.type==='string'&&Object.hasOwn(types,s.type),p+'.type — невідомий тип');
    object(s,['type','id','title','topic','summary','label','detail','steps',...types[s.type]],p);
    for(const key of ['id','topic','summary','label'])text(s[key],p+'.'+key);
    requireValue(/^[a-z0-9][a-z0-9_-]*$/.test(s.id),p+'.id — використовуйте a-z, 0-9, _ або -');
    requireValue(!ids.has(s.id),'Повторний id '+s.id);
    ids.add(s.id);
    strings(s.title,2,2,p+'.title');
    if(s.detail!==undefined)text(s.detail,p+'.detail');
    const [min,max]=({overview:[3,3],compare:[2,5],flow:[2,6]})[s.type]??[1,6];
    array(s.steps,min,max,p+'.steps');
    if(s.type==='overview'||s.type==='gate')for(const key of types[s.type])text(s[key],p+'.'+key);
    if(s.type==='gate')requireValue(icons.includes(s.icon),p+'.icon — невідома піктограма');
    if(s.type==='compare')strings(s.columns,3,3,p+'.columns');
    if(s.type==='code'){
      text(s.file,p+'.file');
      codeLines(s.lines,p+'.lines');
    }
    if(s.groups!==undefined){
      object(s.groups,['left','right','split'],p+'.groups');
      const {split,left,right}=s.groups;
      requireValue(Number.isInteger(split)&&split>=2&&split<=s.steps.length-2,p+'.groups.split — у кожній групі потрібно хоча б два вузли');
      text(left,p+'.groups.left');text(right,p+'.groups.right');
    }
    for(const [i,f] of s.steps.entries()){
      const k=s.id+'.steps['+i+']';
      object(f,['name','caption','title','focus','detail','ms','link',...fields[s.type]],k);
      for(const key of ['name','caption'])text(f[key],k+'.'+key);
      if(f.detail!==undefined)text(f.detail,k+'.detail');
      if(f.title!==undefined)strings(f.title,2,2,k+'.title');
      if(f.focus!==undefined)requireValue(Number.isFinite(f.focus)&&f.focus>=0&&f.focus<=1,k+'.focus — від 0 до 1');
      interval(f.ms,k);
      if(f.link!==undefined){
        object(f.link,['label','to'],k+'.link');
        text(f.link.label,k+'.link.label');text(f.link.to,k+'.link.to');
        links.push([k,f.link.to]);
      }
      if(s.type==='flow'){
        strings(f.node,1,2,k+'.node');
        if(f.time!==undefined)text(f.time,k+'.time');
        if(f.icon!==undefined)requireValue(icons.includes(f.icon),k+'.icon — невідома піктограма');
        if(f.complete!==undefined)requireValue(typeof f.complete==='boolean',k+'.complete — потрібне логічне значення');
        if(f.failAt!==undefined)requireValue(Number.isInteger(f.failAt)&&f.failAt>=1&&f.failAt<=i+1&&!f.complete,k+'.failAt — номер невдалого вузла від 1 до '+(i+1)+' без complete');
      }
      if(s.type==='gate'){
        requireValue(['report','fail','pass'].includes(f.state),k+'.state — report, fail або pass');
        array(f.rows,3,3,k+'.rows');
        f.rows.forEach((r,j)=>strings(r,2,2,k+'.rows['+j+']'));
      }
      if(s.type==='compare')strings(f.cells,2,2,k+'.cells');
      if(s.type==='code'){
        if(f.lines!==undefined)codeLines(f.lines,k+'.lines');
        array(f.highlight,1,8,k+'.highlight');
        for(const line of f.highlight)requireValue(Number.isInteger(line)&&line>=1&&line<=(f.lines??s.lines).length,k+'.highlight — немає рядка '+line);
      }
    }
  }
  for(const [from,to] of links)requireValue(ids.has(to),from+'.link — немає слайда '+to);
  return deck;
}

export function load(file){
  const source=read(file);
  let raw, shell;
  if(extname(file)==='.json')raw=source;
  else if(marker.test(source)){
    raw=source.match(marker)[1];
    shell=source;
  }else if(createHash('sha256').update(source).digest('hex')===original){
    // Only the exact approved pre-template version may use this migration.
    raw=asset('examples/pipeline.json').toString();
  }else throw Error('Невідомий HTML. Збережіть ручні зміни та перенесіть зміст за інструкцією у references/authoring.md.');
  return {deck:validate(JSON.parse(raw)),shell};
}

function render(deck,shell){
  // Prevent a code sample containing a closing script tag from ending the JSON block.
  const data=json(deck).replaceAll('<','\\u003c');
  if(shell)return shell.replace(marker,()=>'<script id="qa-dojo-deck" type="application/json">\n'+data+'</script>');
  const parts={
    DATA:data.trimEnd(), PLAYER:asset('player.js').toString(),
    LOGO:asset('logo.png').toString('base64'),
    TITLE:deck.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  };
  return asset('shell.html').toString().replace(/{{(LOGO|TITLE|DATA|PLAYER)}}/g,(_,key)=>parts[key]);
}

const usage=`node deck.mjs build DECK.json OUTPUT.html
node deck.mjs add INPUT.{html,json} SLIDE.json OUTPUT.{html,json} [--after ID | --before ID]
node deck.mjs extract INPUT.html OUTPUT.json
node deck.mjs check INPUT.{html,json}
Для заміни наявного результату додайте --replace.`;

function main(args){
  if(!args.length||args.includes('--help'))return console.log(usage);
  const command=args.shift(), replace=args.includes('--replace');
  if(replace)args.splice(args.indexOf('--replace'),1);
  const input=args.shift();
  requireValue(input&&['add','build','extract','check'].includes(command),usage);
  const {deck,shell}=load(input);
  let output;
  if(command==='add'){
    const slideFile=args.shift();
    output=args.shift();
    requireValue(slideFile&&output,usage);
    const extra=JSON.parse(read(slideFile));
    let pos=deck.slides.length;
    if(args.length){
      const [flag,id]=args.splice(0,2);
      requireValue(['--before','--after'].includes(flag)&&id,usage);
      pos=deck.slides.findIndex(s=>s.id===id);
      requireValue(pos!==-1,'Немає слайда '+id);
      if(flag==='--after')pos++;
    }
    requireValue(resolve(output)!==resolve(slideFile),'Збережіть результат окремо від доданого слайда.');
    deck.slides.splice(pos,0,extra);
    validate(deck);
  }else if(command!=='check'){
    output=args.shift();
    requireValue(output&&extname(output)===(command==='build'?'.html':'.json'),usage);
    requireValue((extname(input)==='.json')===(command==='build'),usage);
  }
  requireValue(!args.length,usage);
  if(output){
    requireValue(['.html','.json'].includes(extname(output)),usage);
    const content=extname(output)==='.html'?render(deck,shell):json(deck);
    if(existsSync(output)){
      requireValue(replace&&lstatSync(output).isFile(),output+' вже існує. Виберіть нову назву або явно вкажіть --replace.');
      const temp=output+'.'+randomUUID()+'.tmp';
      writeFileSync(temp,content,{flag:'wx',mode:lstatSync(output).mode});
      renameSync(temp,output);
    }else writeFileSync(output,content,{flag:'wx'});
  }
  console.log((output??input)+' — '+deck.slides.length+' слайд(ів), '+deck.slides.reduce((n,s)=>n+s.steps.length,0)+' крок(ів)');
  console.log(deck.slides.map((s,i)=>(i+1)+'. '+s.id+' ('+s.type+')').join('\n'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
}
