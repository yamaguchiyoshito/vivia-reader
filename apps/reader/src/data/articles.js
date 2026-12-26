import {readerData} from './resources.js?v=r04c3';
const el=tag=>document.createElement(tag);
export const sourceURL=title=>'https://scrapbox.io/vivia/'+encodeURIComponent(title.replace(/ /g,'_'));

export async function readPage(id,signal){
  return readerData.readArticle(id,signal);
}

import {routeExcerpt} from '../../../../packages/knowledge/excerpt.js';
export {routeExcerpt};
  function routeImageSources(page){
    const sources=new Set();
    function add(value,representative=false){
      if(typeof value!=='string'||!/^(?:https?:\/\/|\/files\/)/i.test(value))return;
      let link;
      try{link=new URL(value,"https://scrapbox.io");}catch{return;}
      if(link.username||link.password)return;
      const gyazo=link.hostname==='gyazo.com'&&/^\/[a-f0-9]{32}\/?$/i.test(link.pathname);
      if(gyazo)link.pathname=link.pathname.replace(/\/$/,'')+'/raw';
      if(!representative&&!gyazo&&!/\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(link.pathname)&&!(link.hostname==='gyazo.com'&&/\/raw$/.test(link.pathname)))return;
      if(link.origin==='https://scrapbox.io'&&link.pathname.startsWith('/files/')&&!link.search){
        const thumbnail=new URL(link.href);thumbnail.searchParams.set('type','thumbnail');sources.add(thumbnail.href);
      }
      sources.add(link.href);
    }
    add(page.image,true);
    let codeIndent=null;
    for(const line of page.lines.slice(1)){
      const text=line.text||'',body=text.trim();if(!body)continue;
      const indent=text.length-text.trimStart().length;
      if(codeIndent!==null&&indent>codeIndent)continue;
      codeIndent=null;if(/^code:/.test(body)){codeIndent=indent;continue;}
      for(const match of body.matchAll(/(?:^|[\s\[])(https?:\/\/[^\s\[\]<>"`]+|\/files\/[^\s\[\]<>"`]+)/gi))add(match[1]);
    }
    return [...sources];
  }
export function articlePreviewBody(readPage,excerptFor=routeExcerpt){
    const media=el('div'),excerpt=el('p');
    let serial=0;
    function clear(){serial++;media.replaceChildren();}
    function showImage(page,rev,hasText,reflow,pageTitle){
      const sources=routeImageSources(page);
      function attempt(index){
        if(rev!==serial||index>=sources.length)return;
        const image=el('img');
        image.alt=page.title||pageTitle;image.decoding='async';
        image.onload=()=>{
          if(rev!==serial)return;
          media.replaceChildren(image);excerpt.hidden=!hasText;reflow();
        };
        image.onerror=()=>attempt(index+1);
        image.src=sources[index];
      }
      attempt(0);
    }
    async function render(node,reflow=()=>{}){
      clear();const rev=serial;
      excerpt.hidden=false;excerpt.textContent='本文を読み込み中…';reflow();
      try{
        const page=await readPage(node);
        if(rev!==serial)return;
        const text=excerptFor(page.lines);excerpt.textContent=text||'表示できる本文がありません。';
        showImage(page,rev,Boolean(text),reflow,node.title);
      }catch{if(rev===serial)excerpt.textContent='本文を読み込めませんでした。';}
      if(rev===serial)reflow();
    }
    return {media,excerpt,render,clear};
  }
