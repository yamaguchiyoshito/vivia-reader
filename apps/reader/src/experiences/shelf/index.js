import {sourceURL} from '../../data/articles.js?v=r04c1';
import {savedPassage, passageChange, isPassageKey} from '../../data/passages.js';
const zone='Asia/Tokyo';
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
const labelFormat=new Intl.DateTimeFormat('ja-JP',{timeZone:zone,year:'numeric',month:'long',day:'numeric',weekday:'short'});
const hourFormat=new Intl.DateTimeFormat('ja-JP',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const colors=[['#436149','#faf3dc'],['#e5d8ae','#3b4132'],['#bd795e','#281f18'],['#52646a','#fbf5dd'],['#d6cdbb','#464638'],['#899473','#172a19']];
const element=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
};
function hashOf(title){let h=0;for(const c of title)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h;}
function makeBook(book,i,pick){
  const h=hashOf(book.title),[cover,ink]=colors[h%colors.length],front=i===0;
  const button=element('button',front?'book cover':'book');
  button.type='button';button.setAttribute('aria-label',book.title+'、'+registrationTime(book)+'登録');
  button.title=book.title;
  button.style.setProperty('--cover',cover);button.style.setProperty('--print',ink);
  button.style.setProperty('--height',(201+h%30)+'px');button.style.setProperty('--width',(front?153:53+h%12)+'px');
  if(front){
    button.append(element('span','cover-title',book.title));
    const canvas=element('canvas','cover-art');canvas.setAttribute('aria-hidden','true');
    coverArt(canvas,['house','sprig','wave','orbit'][h%4],ink);button.append(canvas);
  }else{
    const title=element('span','spine-title'),letters=Array.from(book.title);
    const chunks=letters.length>10?[letters.slice(0,10).join(''),letters.length>20?letters.slice(10,19).join('')+'…':letters.slice(10).join('')]:[book.title];
    for(const s of chunks)title.append(element('span','',s));
    button.append(title);
  }
  button.append(element('span','spine-base',registrationTime(book)),element('span','top-tab'));
  button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')pick(i);});
  button.onfocus=()=>pick(i);button.onclick=()=>pick(i);
  button.onkeydown=e=>{const target=e.key==='ArrowRight'?button.nextElementSibling:e.key==='ArrowLeft'?button.previousElementSibling:null;if(target?.tagName==='BUTTON'){e.preventDefault();target.focus();}};
  return button;
}
const noDay='unknown';
function createdTime(value){
  if(value==null || value==='')return null;
  const number=Number(value);
  if(!Number.isFinite(number)||number<=0)return null;
  const at=number<1e12?number*1000:number;
  return Number.isFinite(new Date(at).getTime())?at:null;
}
function registrationTime(book){return book.at===null?'時刻不明':hourFormat.format(book.at);}
function dayLabel(book){return book.at===null?'登録日不明':labelFormat.format(book.at);}
function groupArrivals(pages){
  const unique=new Map();
  for(const p of pages){
    const key=p.id||p.title;
    unique.set(key,{key,title:p.title,at:createdTime(p.created),excerpt:p.excerpt});
  }
  const rows=[...unique.values()].sort((a,b)=>(a.at??0)-(b.at??0)||a.key.localeCompare(b.key));
  const groups=new Map();
  for(const row of rows){
    const d=row.at===null?noDay:dayFormat.format(row.at);
    if(!groups.has(d))groups.set(d,[]);
    groups.get(d).push(row);
  }
  return groups;
}
export function mountShelf(body,pages,signal,lifecycle){
    const groups=groupArrivals(pages);
    let selectedDay,selectedKey,updateSlip;
    const host=element('section','vivia-shoka');host.setAttribute('aria-label','書架');
    const root=host.attachShadow({mode:'open'});
    body.replaceChildren(host);
    const dayKeys=[...groups.keys()].reverse();
    const amount=[...groups.values()].reduce((total,day)=>total+day.length,0);
    const knownDays=groups.size-Number(groups.has(noDay));
    const summary=amount+'冊・'+knownDays+'日分'+(groups.has(noDay)?'・登録日不明あり':'');
    if(!groups.has(selectedDay))selectedDay=dayKeys[0];
    function render(){
      const prevScroll=root.querySelector('.dates')?.scrollTop||0;
      root.innerHTML='<style>'+style+'</style>';
      const heading=element('header','shelf-heading');
      heading.append(element('h2','','書架'),element('span','',summary));root.append(heading);
      if(!dayKeys.length){
        root.append(element('p','empty','まだ登録された記事がありません。'));
        return;
      }
      const list=groups.get(selectedDay);
      const pickIndex=Math.max(0,list.findIndex(r=>r.key===selectedKey));
      const desk=element('section','desk'),head=element('div','desk-head'),label=element('div','day-label');
      label.append(element('h2','',dayLabel(list[0])),element('span','',list.length+' 冊'));
      const first=registrationTime(list[0]),last=registrationTime(list.at(-1));
      head.append(label,element('span','time-range',first===last?first:first+' – '+last));
      const scene=element('div','scene'),inside=element('div','scene-inner'),collection=element('div','collection'),books=element('div','books');
      collection.setAttribute('role','group');collection.setAttribute('aria-label','登録した順に並ぶ本');
      const slip=element('div','slip'),slipHead=element('div','slip-head'),slipTime=element('time','mono'),slipTitle=element('h3'),snippet=element('p'),slipText=element('div','slip-text');
      const caption=element('span','type-label');
      slipHead.append(caption,slipTime);slipText.append(slipTitle,snippet);
      const links=element('div','slip-links'),resume=element('a','continue','ここから読む'),source=element('a','continue');
      source.target='_blank';source.rel='noopener noreferrer';
      links.append(resume,source);slip.append(slipHead,slipText,links);
      const bookButtons=[];
      let activeButton;
      function changeBook(book){
        const passage=savedPassage(book.key);
        slipTitle.textContent=book.title;
        slipTime.textContent=book.at===null?'登録時刻不明':registrationTime(book)+' 入荷';
        caption.textContent=passage?'試読で開いた一節':'記事の冒頭';
        snippet.textContent=passage?.text||book.excerpt||'本文の抜粋はありません。';
        source.href=sourceURL(book.title);
        source.textContent=passage?'元記事 ↗':'記事を開く ↗';
        resume.hidden=!passage;
        if(passage)resume.href='#shidoku/'+book.key;
        else resume.removeAttribute('href');
      }
      function pick(i){
        const book=list[i],button=bookButtons[i];
        if(activeButton!==button){
          activeButton?.classList.remove('chosen');activeButton?.setAttribute('aria-pressed','false');
          activeButton=button;button.classList.add('chosen');button.setAttribute('aria-pressed','true');
        }
        selectedKey=book.key;updateSlip=()=>changeBook(book);updateSlip();
      }
      list.forEach((r,i)=>{const b=makeBook(r,i,pick);b.setAttribute('aria-pressed','false');bookButtons.push(b);books.append(b);});
      books.append(element('span','spacer-end'));collection.append(books);inside.append(collection,slip);scene.append(inside,element('div','shelf-board'));
      desk.append(head,scene,element('div','scene-foot','背表紙に触れると、その本の一節が見えます。'));
      const archive=element('section','archive'),dates=element('div','dates');
      archive.append(element('h2','','入荷日をさかのぼる'),dates);
      for(const day of dayKeys){
        const dayRows=groups.get(day),b=element('button','date-tile'),t=element('span');b.type='button';b.dataset.day=day;b.setAttribute('aria-pressed',String(selectedDay===day));
        b.title=dayLabel(dayRows[0]);t.append(element('span','tile-title',b.title),element('span','tile-n',dayRows.length+' 冊'));
        const mini=element('span','mini-shelf');mini.setAttribute('aria-hidden','true');
        for(const row of dayRows.slice(-7)){const h=hashOf(row.title),bar=element('i');bar.style.background=colors[h%colors.length][0];bar.style.height=14+h%12+'px';mini.append(bar);}
        b.append(t,mini);b.onclick=()=>{
          if(day===selectedDay)return;
          selectedDay=day;selectedKey=null;render();
          root.querySelector('.date-tile[aria-pressed="true"]')?.focus({preventScroll:true});
        };dates.append(b);
      }
      root.append(desk,archive);dates.scrollTop=prevScroll;pick(pickIndex);
      if(pickIndex)collection.scrollLeft=Math.max(0,bookButtons[pickIndex].offsetLeft-collection.offsetLeft-collection.clientWidth+bookButtons[pickIndex].offsetWidth+12);
    }
    function refresh(e){
      if(e.type==='storage' ? isPassageKey(e.key,selectedKey) : e.detail===selectedKey)updateSlip?.();
    }
    render();
    const onActivate=lifecycle?.onActivate??(start=>start(signal));
    onActivate(activeSignal=>{
      // Reconcile writes that happened while this shelf was suspended.
      updateSlip?.();
      window.addEventListener(passageChange,refresh,{signal:activeSignal});
      window.addEventListener('storage',refresh,{signal:activeSignal});
    });
}
function coverArt(canvas,kind,color){
 canvas.width=320;canvas.height=190;const ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.1;ctx.lineJoin='round';ctx.lineCap='round';
 const path=(points)=>{ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();};
 const ellipse=(x,y,rx,ry,angle=0)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,2*Math.PI);ctx.stroke();};
 if(kind==='house'){
  path([[22,85],[51,83],[91,84],[126,81],[143,83]]);path([[44,67],[70,46],[99,52],[122,68],[94,65],[70,48],[51,68],[44,67]]);path([[51,68],[51,81],[92,81],[93,65]]);path([[94,66],[115,69],[115,80],[92,81]]);ctx.strokeRect(62,68,9,13);ctx.strokeRect(77,65,8,8);path([[81,65],[81,73]]);path([[77,69],[85,69]]);path([[94,51],[94,45],[99,47],[99,54]]);
  for(let i=0;i<5;i++)path([[77+i*5,51+i],[97+i*5,64+i*.9]]);
  function stem(x,y,dx,dy,n){const p=new Path2D();p.moveTo(x,y);p.quadraticCurveTo(x+dx*.85,y+dy*.35,x+dx,y+dy);ctx.stroke(p);
   for(let i=1;i<=n;i++){const t=i/(n+1),sx=x+dx*(1.7*t-.7*t*t),sy=y+dy*(.7*t+.3*t*t),s=i%2===0?-1:1;const leaf=new Path2D();leaf.moveTo(sx,sy);leaf.quadraticCurveTo(sx+s*(8-t*3),sy-1,sx+s*(8-t*2),sy-8+t*3);leaf.quadraticCurveTo(sx+s*2,sy-8+t*3,sx,sy);ctx.stroke(leaf);}}
  stem(33,85,-13,-61,8);stem(36,85,7,-43,6);stem(133,82,12,-72,9);stem(128,83,-6,-46,7);stem(25,83,-14,-31,5);
 }else if(kind==='orbit'){ellipse(81,48,21,21);ellipse(81,48,56,14,-.35);ellipse(81,48,60,18,-.35);ctx.beginPath();ctx.arc(127,25,4,0,2*Math.PI);ctx.fill();}else if(kind==='wave'){for(let j=0;j<7;j++){const p=new Path2D();p.moveTo(12,37+j*5);p.bezierCurveTo(50,-12+j*6,99,99-j*3,149,34+j*5);ctx.stroke(p);}}else{path([[29,82],[49,68],[74,55],[99,35],[126,14]]);for(let i=0;i<7;i++){const x=45+i*10,y=70-i*7;ellipse(x-1,y-7,3,9,.3);ellipse(x+7,y,9,3,-.3);}}
}

const style = `:host{--ink:#233d31;--muted:#637167;--rule:#d9dfd5;--bg:#fafaf7;--serif:"Yu Mincho",YuMincho,"Hiragino Mincho ProN","Noto Serif CJK JP","Noto Serif JP",serif;--sans:Inter,"Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,"Noto Sans CJK JP",sans-serif;--mono:"IBM Plex Mono",ui-monospace,monospace}

*{box-sizing:border-box}

:host{display:block;min-width:0;padding:var(--vv-padding,16px);font:16px var(--sans);color:var(--ink)}
.shelf-heading{display:flex;align-items:baseline;justify-content:space-between;padding-bottom:12px;margin-bottom:14px;border-bottom:1px solid var(--rule)}
.shelf-heading h2{margin:0;font:600 22px/1.4 var(--serif)}
.shelf-heading>span{color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums}
.slip-links{display:flex;gap:15px;align-items:center;flex-wrap:wrap}
[hidden]{display:none!important}

button{color:inherit;font:inherit;cursor:pointer}

button:focus-visible,a:focus-visible{outline:3px solid #a85c39;outline-offset:2px}

.mono,.time-range{font:13px var(--mono)}

.empty{padding:32px 18px;margin:0;background:#f2f4ed;border:1px solid var(--rule);border-radius:6px}

.desk{border:1px solid #cfd5c9;border-radius:var(--vds-interface-radius-panel,16px);overflow:hidden;background:#fff}
.desk-head{height:61px;padding:0 26px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #cbd2c4;background:#f4f6ef}
.day-label{display:flex;align-items:center;gap:13px}
.day-label h2{font:600 21px/1.4 var(--serif);letter-spacing:.03em;margin:0}
.day-label>span{font-size:13px;color:var(--muted);border-left:1px solid #bfc8b9;padding-left:13px}
.time-range{color:#5e6c61;font-size:13px;letter-spacing:.045em}

.scene{position:relative;isolation:isolate;background:linear-gradient(115deg,transparent 12%,#ffffff2a 12.4%,#ffffff17 23%,transparent 23.5%,transparent 31%,#ffffff2e 31.5%,#ffffff0a 50%,transparent 50.6%),linear-gradient(180deg,#e3e8dd 0%,#e7eade 60%,#cbd2bf 100%)}
.scene:after{content:"";pointer-events:none;position:absolute;z-index:-1;inset:0;background-image:repeating-linear-gradient(94deg,#fff1 0 1px,transparent 1px 3px);opacity:.16}
.scene-inner{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(260px,1fr);gap:clamp(15px,2.8vw,40px);align-items:end;padding:27px clamp(16px,3.4vw,48px) 0;min-height:327px}
.collection{min-width:0;overflow-x:auto;padding:24px 0 0;scrollbar-width:thin;scrollbar-color:#828977 #d0d6c8;scroll-padding:4px}
.books{display:flex;align-items:flex-end;min-width:max-content;min-height:253px;isolation:isolate;padding:3px 6px 0 3px;gap:2px}
.book{position:relative;flex:none;align-self:end;isolation:isolate;display:block;margin:0;padding:0;width:var(--width);height:var(--height);border:0;border-radius:3px 5px 2px 2px;background:var(--cover);color:var(--print);box-shadow:inset 1px 0 1px #ffffff80,inset 4px 0 2px #0002,inset -3px 0 3px #0003,1px 0 1px #0004;transform-origin:bottom center;transition:transform .23s,filter .23s;overflow:visible;text-align:center}
.book:before{pointer-events:none;content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(90deg,#fff2,transparent 7%,#0001 10%,transparent 14%,#fff1 70%,#0002),repeating-linear-gradient(94deg,#fff1 0 1px,transparent 1px 3px);background-blend-mode:soft-light;opacity:.55;z-index:-1}
.book:after{content:"";position:absolute;top:0;bottom:0;left:7px;width:2px;border-left:1px solid #0002;border-right:1px solid #fff2}
.book.chosen{transform:translateY(-9px);filter:brightness(1.035);box-shadow:inset 2px 0 2px #fff3,inset -4px 0 3px #0002,3px 6px 5px #13281543}
.book.chosen .top-tab{opacity:1}
.book:focus-visible{outline-offset:1px;z-index:2}
.top-tab{position:absolute;left:50%;transform:translateX(-50%);top:-7px;width:13px;height:12px;background:#c26a43;clip-path:polygon(0 0,100% 0,100% 100%,50% 73%,0 100%);opacity:0}
.book .spine-title{position:absolute;top:18px;bottom:35px;left:8px;right:6px;display:flex;flex-direction:row-reverse;justify-content:center;align-items:flex-start;gap:1px}
.spine-title span{writing-mode:vertical-rl;text-orientation:upright;font:600 var(--spine-font,16px)/1.22 var(--serif);letter-spacing:.05em}
.book .spine-base{position:absolute;left:10px;right:9px;bottom:12px;text-align:center;font:12px/1.2 var(--mono);opacity:.88;border-top:1px solid currentColor;padding-top:5px}
.book .cover-title{position:absolute;z-index:1;top:18px;left:16px;right:7px;text-align:left;font:600 clamp(17px,1.6vw,20px)/1.4 var(--serif);letter-spacing:.055em}
.cover-title span{display:block;white-space:nowrap}
.cover-art{position:absolute;bottom:31px;left:12%;width:80%;height:39%}
.cover .spine-base{text-align:left;margin-left:4px}
.book.cover:after{left:6px}
.spacer-end{width:14px;flex:none;height:62px;border-right:5px solid #666e60;border-bottom:5px solid #666e60;border-radius:0 0 4px;transform:skew(-7deg);filter:drop-shadow(2px 0 1px #0004);margin-left:1px}

.slip{align-self:end;position:relative;display:flex;flex-direction:column;min-height:235px;margin:0 2px 15px;background:#fffef5;color:#293e30;padding:18px 21px 13px;box-shadow:1px 6px 10px #34432b25,0 0 1px #5e6d4950;transform:rotate(1deg);background-image:linear-gradient(110deg,#fffc,transparent 35%),repeating-linear-gradient(94deg,#fff1 0 1px,transparent 1px 3px);background-blend-mode:normal,soft-light;border:1px solid #e1dfca}
.slip:after{content:"";position:absolute;top:-5px;left:51%;height:15px;width:39px;background:#d4d4b98a;transform:rotate(-7deg);box-shadow:0 1px 1px #595c4220}
.slip-head{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #cbd0bb;padding-bottom:9px;font-size:12px;color:#5d6857}
.type-label{display:inline-flex;gap:6px;align-items:center}
.lines-icon{width:12px;height:9px;border-block:1px solid currentColor;position:relative}
.lines-icon:after{content:"";position:absolute;top:3px;width:8px;left:0;border-top:1px solid}
.slip-text{flex:1}
.slip-text h3{font:600 clamp(18px,1.7vw,23px)/1.5 var(--serif);margin:12px 0 7px;letter-spacing:.015em}
.slip-text p{font:400 16px/1.82 var(--serif);margin:0}
.continue{display:flex;align-items:center;gap:8px;align-self:flex-start;margin-top:11px;padding:4px 0;background:none;border:0;font-size:13px;font-weight:600;color:#3d5940}
.continue:hover{text-decoration:underline}
.continue span{font-size:18px;line-height:1}
.shelf-board{position:relative;height:19px;background:linear-gradient(180deg,#e6d7b5 0 3px,#c7b58f 4px,#c4b18d 12px,#b2a080 18px);box-shadow:0 5px 7px #52483326}
.shelf-board:after{content:"";position:absolute;inset:3px 0 1px;background:repeating-linear-gradient(94deg,#fff1 0 1px,transparent 1px 3px);opacity:.35;transform:scaleX(4);pointer-events:none}
.scene-foot{position:relative;display:flex;align-items:center;gap:9px;padding:13px 24px;font-size:13px;color:#606c60;background:#f8f8f2;border-top:1px solid #a99b7e}
.touch-icon{font:22px/.8 Georgia,serif;color:#66755d}

.archive{margin:26px 0 32px}
.archive h2{font:600 19px/1.5 var(--serif);margin:0 0 13px}
.dates{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px}
.date-tile{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;background:#fff;border:1px solid var(--rule);border-radius:var(--vds-interface-radius-input,8px);padding:13px 15px;min-height:62px}
.date-tile:hover{border-color:#6b806c}
.date-tile[aria-pressed="true"]{background:#eaf0e5;border-color:#788e74;box-shadow:inset 3px 0 #3c5c43}
.tile-title{display:block;font:600 15px/1.4 var(--serif)}
.tile-n{display:block;color:var(--muted);font-size:12px;margin-top:3px}
.mini-shelf{display:flex;align-items:flex-end;gap:2px;height:26px;padding-bottom:1px;border-bottom:2px solid #bcb6a2}
.mini-shelf i{display:block;border-radius:1px 1px 0 0;width:5px;box-shadow:inset -1px 0 #0002}

@media(min-width:1250px){.scene-inner{min-height:350px}
.books{min-height:265px}
.slip{margin-bottom:19px;min-height:243px}
}

@media(max-width:880px){.scene-inner{grid-template-columns:minmax(0,1.3fr) minmax(240px,1fr);gap:17px;padding-inline:17px}
.dates{grid-template-columns:repeat(2,minmax(0,1fr))}
.slip{padding:14px}
.intro{margin-top:30px}
.collection{scrollbar-width:thin}
}

@media(max-width:690px){.mast-inner,main{padding-inline:16px}
.mast-inner{min-height:61px;gap:12px}
.brand{font-size:30px}
.mast-sub{font-size:13px}
.line-btn{padding:8px 10px}
.intro{margin:25px 0 20px}
.intro h1{font-size:42px}
.intro p{font-size:14px;max-width:24em}
.demo-note{font-size:12px}
.desk-head{height:53px;padding:0 15px}
.day-label{gap:7px}
.day-label h2{font-size:18px}
.day-label>span{padding-left:7px}
.time-range{font-size:12px}
.scene{display:flex;flex-direction:column}
.scene-inner{display:contents}
.collection{order:1;padding:10px 10px 0}
.books{min-height:240px}
.shelf-board{order:2;height:14px}
.slip{order:3;align-self:stretch;margin:15px 15px 11px;min-height:0;transform:rotate(-.45deg);padding:13px 17px 10px}
.slip-text h3{margin:8px 0 3px;font-size:19px}
.slip-text p{font-size:15px;line-height:1.72}
.continue{margin-top:4px}
.scene-foot{font-size:12px;padding:10px 12px;border-top:1px solid var(--rule)}
.dates{gap:7px}
.date-tile{padding:10px}
.archive{margin:20px 0}
.book.cover .cover-title{font-size:19px}
.mini-shelf{gap:1px}
.archive h2{font-size:18px}
}

@media(max-width:370px){.intro{align-items:start}
.demo-note{display:none}
.mast-sub,.mast-divider{display:none}
.time-range{font-size:11px}
.mini-shelf{display:none}
}

@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}
}


.slip{max-height:320px;min-height:225px}
.slip-text{min-height:0;overflow:auto}
.slip-text p{overflow-wrap:anywhere}
.slip-text h3{overflow-wrap:anywhere}

.cover .cover-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere}

.cover-art{height:32%}
.continue{text-decoration:underline;text-underline-offset:3px;min-height:32px}
.dates{max-height:210px;overflow:auto;padding:3px}
.spine-title span{text-orientation:mixed;white-space:nowrap}
.book.cover:only-child{margin-inline:0}
.archive{margin-bottom:0}

@media(max-width:690px){.slip{min-height:155px;max-height:250px}
}

@media(max-width:480px){.desk-head{height:auto;min-height:54px;display:flex;flex-wrap:wrap;column-gap:12px;row-gap:3px;padding-block:8px}.day-label h2{font-size:16px}.dates{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}.tile-title{font-size:14px}}

:host-context([data-appearance=dark]){--ink:var(--vv-ink);--muted:var(--vv-muted);--rule:var(--vv-rule);--bg:var(--vv-bg);color-scheme:dark}
:host-context([data-appearance=dark]) :is(.desk,.desk-head,.scene-foot,.date-tile,.empty){background:var(--vv-paper);border-color:var(--vv-rule);color:var(--vv-ink)}
:host-context([data-appearance=dark]) .scene{background:linear-gradient(180deg,#263D30,#192822)}
:host-context([data-appearance=dark]) .shelf-board{background:linear-gradient(#6E6851,#454B3C)}
:host-context([data-appearance=dark]) .slip{background:var(--vv-raised);color:var(--vv-ink)}
:host-context([data-appearance=dark]) :is(.slip-head,.continue,.time-range,.touch-icon){color:var(--vv-muted);border-color:var(--vv-rule)}
:host-context([data-appearance=dark]) .date-tile[aria-pressed=true]{background:var(--vv-sage);border-color:var(--vv-control)}
:host-context([data-appearance=dark]) :focus-visible{outline-color:var(--vv-focus)}
`;
