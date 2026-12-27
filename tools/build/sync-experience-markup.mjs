// Generate the accessible static navigation from the canonical registry.
import { readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EXPERIENCES,DEFAULT_EXPERIENCE,DEFAULT_PACK,TOOL_PACK } from '../../apps/reader/src/app/experiences.js';
const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
export function renderExperienceMarkup(html){
  // The static page is the first visit: by day, in the first pack, with 試読 and 発見 first and 観測 last.
  const nav=EXPERIENCES.map(({id,label,environment,pack})=>'      <a href="#'+id+'" id="link-'+id+'"'+(id===DEFAULT_EXPERIENCE?' aria-current="page"':'')+' data-environment="'+environment+'" data-pack="'+pack+'"'+(environment==='night'||(pack!==TOOL_PACK&&pack!==DEFAULT_PACK)?' hidden':'')+' aria-controls="'+id+'">'+escape(label)+'</a>').join('\n');
  const panels=EXPERIENCES.map(({id})=>'  <section id="'+id+'" aria-labelledby="link-'+id+'"'+(id===DEFAULT_EXPERIENCE?'':' hidden')+'></section>').join('\n');
  const navPattern=/(<nav class="tabs" aria-label="知識の探索方法">\r?\n)[\s\S]*?(\r?\n    <\/nav>)/;
  const panelPattern=/(<main>\r?\n)[\s\S]*?(\r?\n  <noscript>)/;
  if(!navPattern.test(html)||!panelPattern.test(html))throw Error('Missing Reader markup anchors');
  return html.replace(navPattern,(_,a,b)=>a+nav+b).replace(panelPattern,(_,a,b)=>a+panels+b);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const path='apps/reader/index.html',before=readFileSync(path,'utf8'),after=renderExperienceMarkup(before);
  if(process.argv.includes('--write'))writeFileSync(path,after);
  else if(before!==after)throw Error('Registry/HTML drift: node tools/build/sync-experience-markup.mjs --write');
  console.log('EXPERIENCE_MARKUP '+JSON.stringify({experiences:EXPERIENCES.length}));
}
