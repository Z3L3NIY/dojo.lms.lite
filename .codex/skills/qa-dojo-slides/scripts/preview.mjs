#!/usr/bin/env node
// Optional visual check for locally generated decks. Requires Playwright.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {load} from './deck.mjs';

const [file,dir]=process.argv.slice(2);
if(!file)throw Error('node preview.mjs DECK.html [SCREENSHOT_DIRECTORY]');
const {deck,shell}=load(file);
if(!shell)throw Error('Спершу зберіть HTML через deck.mjs.');
const require=createRequire(resolve('package.json'));
let chromium;
try{({chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'))}
catch{throw Error('Потрібен Playwright у робочій теці або PLAYWRIGHT_MODULE зі шляхом до локального пакета.')}
if(dir)mkdirSync(dir,{recursive:true});
const url=pathToFileURL(resolve(file)).href;
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||undefined,headless:true});
const issues=new Set();
try{
  const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>issues.add(e.message));
  await page.route('**/*',route=>route.request().url()===url?route.continue():route.abort());
  await page.goto(url);
  await page.mouse.move(1,1);
  await page.waitForSelector('#scene text');
  for(const theme of ['dark','light']){
    if(theme==='light')await page.locator('#theme').click();
    await page.mouse.move(1,1);
    await page.keyboard.press('Home');
    for(const [i,s] of deck.slides.entries()){
      for(const [j,f] of s.steps.entries()){
        const id=theme+'-'+(i+1)+'-'+s.id+'-'+(j+1);
        if(i||j)await page.keyboard.press('BracketRight');
        const result=await page.evaluate(({i,j,caption,theme})=>{
          const byId=id=>document.getElementById(id), errors=[];
          if(document.documentElement.dataset.theme!==theme)errors.push('theme');
          if(Number(byId('page').textContent.split('/')[0])!==i+1||
            document.querySelector('button[aria-current=step]')?.dataset.step!==String(j)||
            byId('caption').textContent!==caption)errors.push('navigation');
          if(!document.querySelector('.brand img')?.naturalWidth)errors.push('logo');
          for(const el of document.querySelectorAll('main, .hero, .stepbar, .row, .meta, header, footer, #caption, #title')){
            if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)errors.push('overflow '+(el.id||el.className||el.tagName));
          }
          const bounds=el=>el.getBoundingClientRect();
          const area=bounds(byId('scene'));
          const labels=Array.from(document.querySelectorAll('#scene text'));
          if(!labels.length)errors.push('empty diagram');
          for(const [k,label] of labels.entries()){
            const a=bounds(label);
            if(a.left<area.left-1||a.right>area.right+1||a.top<area.top-1||a.bottom>area.bottom+1)
              errors.push('outside scene '+label.textContent);
            for(const other of labels.slice(k+1)){
              const b=bounds(other);
              if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)
                errors.push('overlap '+label.textContent+' / '+other.textContent);
            }
          }
          return errors;
        },{i,j,caption:f.caption,theme});
        for(const issue of result)issues.add(id+' '+issue);
        if(dir)await page.screenshot({path:join(dir,id+'.png')});
      }
    }
  }
  // Links may skip slides, so check them separately from sequential playback.
  for(const [i,s] of deck.slides.entries()){
    for(const [j,f] of s.steps.entries()){
      if(!f.link)continue;
      await page.keyboard.press('Home');
      for(let k=0;k<i;k++)await page.keyboard.press('ArrowRight');
      await page.locator('[data-step="'+j+'"]').click();
      await page.locator('#report').click();
      const target=deck.slides.findIndex(x=>x.id===f.link.to);
      if(Number((await page.locator('#page').textContent()).split('/')[0])!==target+1)issues.add('link '+s.id+' → '+f.link.to);
    }
  }
}finally{await browser.close()}
if(issues.size){console.error([...issues].join('\n'));process.exitCode=1}
else console.log('Перевірено кроки, підписи та переходи у двох темах. '+file);

