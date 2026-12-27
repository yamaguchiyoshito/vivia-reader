// The small pictures on the pack shelf: one for each screen of a pack, taken from the built
// site so that they show these pages and not a sample.
// Usage: node scripts/build-pack-pictures.mjs <url of a served build> [screen id ...]
import { mkdirSync,writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { EXPERIENCES,TOOL_PACK } from '../apps/reader/src/app/experiences.js';
const [base,...only]=process.argv.slice(2);
if(!base)throw Error('Usage: node scripts/build-pack-pictures.mjs <url> [screen id ...]');
const WIDTH=360,HEIGHT=207,VIEW={width:1200,height:820},CLIP={x:60,y:170,width:1080,height:621};
const out=new URL('../assets/packs/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
try{
  const shrink=await browser.newPage();
  for(const {id,pack} of EXPERIENCES){
    if(pack===TOOL_PACK||(only.length&&!only.includes(id)))continue;
    const page=await browser.newPage({viewport:VIEW,reducedMotion:'no-preference'});
    await page.goto(base.replace(/\/$/,'')+'/#'+id);
    await page.waitForFunction(name=>{
      const panel=document.getElementById(name);
      return panel&&!panel.hidden&&panel.firstElementChild&&!panel.firstElementChild.classList.contains('status');
    },id,{timeout:60000});
    // Still scenes take a moment to finish their picture; moving ones need time to arrive.
    await page.waitForTimeout(7000);
    const shot=await page.screenshot({clip:CLIP,type:'png'});
    await page.close();
    const data=await shrink.evaluate(async({png,w,h})=>{
      const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const context=canvas.getContext('2d');context.imageSmoothingQuality='high';context.drawImage(image,0,0,w,h);
      return canvas.toDataURL('image/webp',.8).split(',')[1];
    },{png:shot.toString('base64'),w:WIDTH,h:HEIGHT});
    writeFileSync(new URL(id+'.webp',out),Buffer.from(data,'base64'));
    console.log('PACK_PICTURE '+JSON.stringify({id,bytes:Buffer.from(data,'base64').length}));
  }
}finally{await browser.close()}
