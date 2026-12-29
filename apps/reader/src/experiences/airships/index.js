// 船 (prototype): a sky that carries ships like a sea (DESIGN.md, 船). A ship is a page that was
// mended on a later day than it was written; a plank is one of its lines and a pale plank is a
// line of a later day. The model builds the fleet and the shapes; this module shows them, lets a
// ship be chosen and stands the viewer beside it. Ships only ride the air: nothing is asked for.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {headline,daysAgo,shipMesh,propellerMesh,landMesh,cloudField,stations,besidePose,VIEW,PIERS,ground,pose,multiply,project,hash} from './model.js?v=airships2';
import {createCloth,createRide} from './sails.js?v=airships2';
import {paintSide,paintLetters,paintClouds} from './planks.js?v=airships2';
import {createRenderer} from './render.js?v=airships2';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(6*t-15)+10)};
const lerp3=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const GLIDE=1800,RISE=14,HAZE=.0021,SLOT=[512,128],COLS=8;
const builtOn=seconds=>{const d=new Date((seconds+9*3600)*1000);return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日に組んだ船'};
export const mendedSaying=ship=>'板 '+ship.plates.length+'枚のうち '+ship.later+'枚を、あとの日に張り替えた。'+(ship.mended.length>1?'最後は':'')+daysAgo(ship.last)+'。';

const css=`
:host{display:block}
.ships{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.ships *{box-sizing:border-box}
.ships-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.ships-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ships-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.ships-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.ships-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.ships-stage:focus{outline:none}
.ships-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#d5ded2;touch-action:pan-y;cursor:default}
.ships.narrow .ships-stage{aspect-ratio:390/720}
.ships-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every ship is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.ships-list{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.ships-list button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.ships-list button:focus-visible,.ships-card a:focus-visible,.ships-card button:focus-visible,.ships-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.ships-card{position:absolute;z-index:2;left:24px;bottom:24px;width:min(360px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.ships.narrow .ships-card{left:12px;right:12px;bottom:12px;width:auto;max-height:60%}
.ships.narrow .ships-card q+q{display:none}
.ships-card[hidden],.ships-legend[hidden]{display:none}
.ships-card time,.ships-card small{display:block;font-size:12px;line-height:1.6;color:#46614C;font-variant-numeric:tabular-nums}
.ships-card b{display:block;margin:2px 0;font:500 18px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.ships-card p{margin:4px 0;font-size:12px;line-height:1.7;color:#192822;font-variant-numeric:tabular-nums}
.ships-card q{display:block;margin:7px 0 0;padding-left:9px;box-shadow:inset 3px 0 #B9C8AE;font:400 13px/1.7 var(--vv-serif,serif);color:#263D30;quotes:none;overflow-wrap:anywhere}
.ships-card small{margin-top:7px}
.ships-card a{display:inline-block;min-height:24px;margin-top:4px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.ships-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.ships-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.ships-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(400px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.ships-legend dt{font-weight:600;white-space:nowrap}
.ships-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.ships-list button:focus-visible,.ships-info:focus-visible{outline-color:Highlight}}
`;

// model: fleetModel(stored planks, shelf, links, now). With no ship the town and the sky are drawn alone.
export function mountAirships(panel,model,{signal,lifecycle}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-ships';host.setAttribute('aria-label','空船');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','ships'),head=el('header','ships-head'),total=el('p','',headline(model)),info=el('button','ships-info');
  const stage=el('div','ships-stage'),canvas=el('canvas'),list=el('ul','ships-list'),card=el('div','ships-card'),legend=el('dl','ships-legend');
  stage.tabIndex=-1;canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  stage.append(canvas,list,card,legend);head.append(el('h2','','空船'),total,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'空船',doc});

  const {ships}=model;
  const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
  legend.replaceChildren(...[
    ['船','書いた日より、あとの日に手を入れたページです。手前の一隻は、張り替えた板が5枚以上ある船のうち、いちばん最近に直した船。航路は直した順に並びます。'],
    ['板','船体の板の一枚が、ページの一行です。板の長さは行の長さ。'],
    ['白い板','あとの日に書いたか、直した行です。新しいほど白く、古びると船体の色に近づきます。いつ書き足したかと、いつ直したかは区別できません。'],
    ['船の形','長さは文字の量、翼は一行の長さ、気嚢の房は見出し、発動機と丸窓は画像、支柱は字下げの深さ、張り線は指されている数、積荷は引用した行です。'],
    ['船の大作り','ページが主に何でできているかで、船の骨格が変わります。見出しが9以上なら、大きな気嚢に小さな船を吊った気嚢船。字下げの行が半分以上で二段より深ければ、段の数だけ家を積んだ船。画像も見出しもない長いページは、三本の帆柱の帆船。三行までのページは、帆一枚の小舟。引用が半分以上なら艀。そのほかは、翼のある飛行艇です。'],
    ['船の型','船首、艇尾、胴、船底、舵と尾、帆の型、船尾楼は、作った日ごとに違います。短い行が続くページは、短い翼を二枚か三枚重ねます。見出しが9以上あると気嚢は二本。字下げがなければ布の日よけ、深くなるほど船室、家、船橋と上へ重なります。'],
    ['小舟と艀','吊った小舟は、このページが指しているページの数（4まで）。艇尾の張り出し台は、末尾に書き足したページ。引用が行の半分以上のページは、幅が広く底の平らな艀です。'],
    ['帆の文字','選んだ船の帆には、あとの日に書いた行が染めてあります。帆一枚に一行、三つまで。'],
    ['帆と継いだ胴','画像のないページには発動機がなく、帆で進みます。二日にわたって直したページは、小さな胴を一つ横に継いでいます。三日なら両側に。'],
    ['灯りと人','今日か昨日に直した船には、灯りと人と洗濯物があります。'],
    ['町','書いた日のままのページです。'+model.town+'軒。きのう今日はじめて直したページは、開いたときに港から上がってきます。'],
    ['景色','空、雲、船の色、揺れ、町の並びと丘は景色で、データではありません。空が船を浮かべること以外は、ふつうの物理のままです。'],
    ...(asOf?[['時点',asOf+' に読んだ行です。同期では更新されません。']]:[])
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  list.replaceChildren(...ships.map((ship,i)=>{
    const item=el('li'),button=el('button','',ship.title+'、'+mendedSaying(ship));
    button.type='button';button.dataset.index=String(i);button.setAttribute('aria-pressed','false');
    item.append(button);return item}));
  const buttons=[...list.querySelectorAll('button')];

  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('airships',signal,()=>lifecycle?.active!==false);
  const gfx=createRenderer(canvas);
  if(!gfx)total.textContent=headline(model)+' この端末では景色を描けないので、船は一覧から選べます。';
  let narrow=null,chosen=null,legendOpen=false,raf=0,clock=0,clothClock=0,last=0,vp=null,frame=0,lost=false;
  let now=null,from=null,goal=null,began=0,fleet=[],own=null,atlas=null;
  const serif=()=>view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'"Yu Mincho","Hiragino Mincho ProN","Noto Serif CJK JP",serif';
  const sheetOf=(w,h)=>{const c=doc.createElement('canvas');c.width=w;c.height=h;return c};

  // A picture of both sides of one hull, the port side over the starboard side, and under them the
  // letters the ship carries on its cloth.
  function sides(ship,w,h){
    const c=sheetOf(w,h*3),g=c.getContext('2d');
    paintSide(g,ship,1,0,0,w,h,{words:true,serif:serif()});paintSide(g,ship,0,0,h,w,h,{words:true,serif:serif()});
    paintLetters(g,ship,0,h*2,w,h,{serif:serif()});
    return gfx.picture(c);
  }
  const BOTH={a:[0,0,1,1/3],b:[1,1/3,-1,1/3],c:[0,2/3,1,1/3]};
  function build(){
    if(!gfx)return;
    const places=stations(ships.length,narrow);
    if(!atlas){
      gfx.setLand(landMesh(model.town));gfx.setPropeller(propellerMesh());
      const c=sheetOf(256*5,256);paintClouds(c.getContext('2d'),256);gfx.setClouds(cloudField(),c);
      // Far ships share one sheet of small hull pictures.
      const k=gfx.limit>=4096?1:.5,sw=SLOT[0]*k,sh=SLOT[1]*k,rows=Math.max(1,Math.ceil(ships.length/COLS)),sheet=sheetOf(sw*COLS,sh*rows),g=sheet.getContext('2d');
      ships.forEach((ship,i)=>paintSide(g,ship,1,(i%COLS)*sw,Math.floor(i/COLS)*sh,sw,sh));
      atlas={picture:gfx.picture(sheet),rect:i=>[(i%COLS)/COLS,Math.floor(i/COLS)/rows,1/COLS,1/rows]};
      fleet=ships.map((ship,i)=>{
        const near=i===0,mesh=shipMesh(ship,near?1:0),rect=atlas.rect(i);
        return {ship,index:i,far:gfx.mesh(mesh),form:mesh,L:mesh.shape.L,seed:(hash(ship.id)%97)/7,phase:(hash(ship.id)%628)/100,ride:(r=>(r.settle(),r))(createRide({L:mesh.shape.L,sails:mesh.shape.sails,bag:!!mesh.shape.bag,phase:(hash(ship.id)%628)/100})),
          picture:near?sides(ship,2048,512):atlas.picture,...(near?BOTH:{a:rect,b:rect}),close:null};
      });
    }
    fleet.forEach((one,i)=>{one.place=places[i];one.bank=narrow&&i===0?-.42:0});
    // A page mended for the first time today or yesterday comes up from the harbour when the view opens.
    fleet.filter(one=>one.ship.fresh).slice(0,PIERS.length).forEach((one,k)=>{
      const [x,z,ang,len]=PIERS[k],tip=[x+Math.cos(ang)*len*.8,0,z-Math.sin(ang)*len*.8];tip[1]=ground(x,z)+4+one.form.shape.D;
      one.berth={at:tip,heading:ang,wait:1+k*3};
    });
  }
  // Choosing a ship lays its planks again large enough to read, with its wires and its crew.
  function dress(index){
    if(!gfx)return;
    if(own){own.one.close?.mesh.free();own.one.close?.cloths.forEach(c=>c.mesh.free());own.picture.free();own.one.close=null;own=null}
    if(index===null)return;
    const one=fleet[index],size=gfx.limit>=4096?[4096,1024]:[2048,512],form=shipMesh(one.ship,1,{loose:true}),picture=sides(one.ship,...size);
    // Its sails are cloth: they have stood in the wind for a while before they are first seen.
    const cloths=form.rig.map(r=>{const sim=createCloth(r,one.phase);sim.settle(3);return {sim,mesh:gfx.mesh(sim,true)}});
    one.close={mesh:gfx.mesh(form),form,picture,cloths};own={one,picture};
  }
  const rest=()=>({...(narrow?VIEW.narrow:VIEW.wide),fog:HAZE});
  const target=()=>chosen===null||!fleet.length?rest():{...besidePose(fleet[chosen].place,fleet[chosen].L,narrow,(fleet[chosen].close?.form??fleet[chosen].form).crown),fog:HAZE*1.9};
  // Where a ship is at a time: riding the air at its station, or still climbing from its berth.
  function standing(one,t){
    // The ride is computed (sails.js): the ship has mass and hangs below its lift, and the wind and the rising air move it.
    const p=one.place,r=one.ride;
    let at=[p[0],p[1]+r.heave,p[2]],heading=p[3]+r.yaw;
    if(one.berth&&!reduce.matches){
      const k=ease((t-one.berth.wait)/RISE);
      if(k<1){at=lerp3(one.berth.at,at,k);at[1]+=Math.sin(k*Math.PI)*6;heading=one.berth.heading+(heading-one.berth.heading)*ease(k*1.4)}
    }
    return {at,model:pose(at,heading,r.heel+one.bank,r.trim)};
  }
  function paint(){
    const box=stage.getBoundingClientRect();if(!box.width||!box.height||!gfx||lost||!now)return;
    const ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(box.height*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    // Beside a chosen ship its neighbours stand off, so that the side can be read.
    const mine=chosen===null?null:fleet[chosen].place,off=one=>mine&&one.index!==chosen&&Math.hypot(one.place[0]-mine[0],one.place[1]-mine[1],one.place[2]-mine[2])<fleet[chosen].L*4;
    const dt=clock-clothClock;clothClock=clock;if(dt>0)for(const one of fleet)one.ride.advance(dt);
    const items=fleet.filter(one=>!(one.hidden=!!off(one))).map(one=>{
      const {at,model}=standing(one,clock),form=one.close?.form??one.form,d=Math.hypot(at[0]-now.look[0],at[1]-now.look[1],at[2]-now.look[2]);
      one.at=at;
      return {mesh:one.close?.mesh??one.far,model,picture:one.close?.picture??one.picture,...(one.close?BOTH:{a:one.a,b:one.b}),seed:one.seed,near:d<70,
        lamp:form.lamp?[0,1,2].map(r=>model[r]*form.lamp[0]+model[4+r]*form.lamp[1]+model[8+r]*form.lamp[2]+model[12+r]).concat(7):null,
        props:d<140?form.props.map(prop=>{const a=clock*19+prop.phase,c=Math.cos(a),s=Math.sin(a),k=prop.size;
          return multiply(model,[k,0,0,0,0,c*k,s*k,0,0,-s*k,c*k,0,prop.at[0],prop.at[1],prop.at[2],1])}):[]};
    });
    // The cloth of the chosen ship moves with the time that has passed, and is drawn in the ship's place.
    const mine2=chosen===null?null:fleet[chosen];
    if(mine2?.close&&!mine2.hidden){const base=items.find(item=>item.mesh===mine2.close.mesh);
      for(const c of mine2.close.cloths){if(dt>0&&c.sim.advance(dt))c.mesh.update(c.sim.vertices);if(base)items.push({...base,mesh:c.mesh,props:[]})}}
    vp=gfx.draw({...now,drift:clock*1.6},items);frame++;
    canvas.dataset.frame=String(frame);canvas.dataset.cam=now.eye.map(v=>v.toFixed(1)).join(',');
    if(frame%24===1)place();
  }
  // Each ship's button lies on the ship, so that the focus ring shows where it is.
  function place(){
    if(!vp)return;
    const box=stage.getBoundingClientRect();
    fleet.forEach((one,i)=>{
      const s=one.at?project(vp,one.at):[9,9,-1],on=!one.hidden&&s[2]>0&&Math.abs(s[0])<1&&Math.abs(s[1])<1;
      one.spot=on?{x:(s[0]*.5+.5)*box.width,y:(.5-s[1]*.5)*box.height,r:Math.max(22,one.form.reach*box.height/(2*Math.tan(now.fov*Math.PI/360)*s[2])),w:s[2]}:null;
      buttons[i].style.cssText=one.spot?'left:'+one.spot.x.toFixed(1)+'px;top:'+Math.max(22,Math.min(box.height-22,one.spot.y)).toFixed(1)+'px':'left:50%;top:50%';
      buttons[i].setAttribute('aria-pressed',String(i===chosen));
    });
  }
  const moving=()=>!reduce.matches&&lifecycle?.active!==false&&!doc.hidden&&!signal?.aborted&&!!gfx&&!lost;
  function tick(time){
    raf=0;
    const dt=Math.min(.1,Math.max(0,(time-last)/1000));last=time;clock+=dt;
    if(goal){
      const k=ease((time-began)/GLIDE);
      now={eye:lerp3(from.eye,goal.eye,k),look:lerp3(from.look,goal.look,k),fov:from.fov+(goal.fov-from.fov)*k,fog:from.fog+(goal.fog-from.fog)*k};
      if(k>=1){now=goal;goal=null;place();say()}
    }
    paint();
    if(moving())raf=frames.request(tick);
  }
  function run(){
    if(raf||!moving())return;
    last=view.performance.now();raf=frames.request(tick);
  }
  function go(){
    const next=target();
    if(!moving()||!now){now=next;goal=null;paint();place();say();return}
    from=now;goal=next;began=view.performance.now();card.hidden=true;run();
  }
  const showLegend=open=>{legendOpen=open;legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen!==null)choose(null)};
  function choose(index){
    if(index===chosen)return;
    chosen=index;dress(index);
    if(index!==null)showLegend(false);
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===chosen)));
    go();
  }
  function say(){
    if(chosen===null){card.hidden=true;return}
    const ship=ships[chosen],close=el('button'),origin=el('a','','原文を開く');
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{const back=buttons[chosen];choose(null);back?.focus({preventScroll:true})});
    origin.href=sourceURL(ship.title);origin.target='_blank';origin.rel='noopener';
    const made=[['見出し',ship.heads],['画像',ship.pictures],['引用した行',ship.quotes],['指されている数',ship.pointed]].map(([k,n])=>k+' '+n).join(' · ');
    card.replaceChildren(el('time','',builtOn(ship.created)),el('b','',ship.title),el('p','',mendedSaying(ship)),
      ...ship.lines.map(line=>el('q','',line)),el('small','',made),origin,close);
    card.hidden=false;
  }
  // The stage is the control: the nearest ship under the pointer; the open air steps back.
  stage.addEventListener('click',event=>{
    if(event.target.closest('.ships-card,.ships-legend'))return;
    if(legendOpen){showLegend(false);return}
    const box=stage.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
    let hit=null;
    for(const one of fleet){const s=one.spot;if(s&&Math.hypot(s.x-x,s.y-y)<=s.r&&(hit===null||s.w<fleet[hit].spot.w))hit=one.index}
    choose(hit===chosen?chosen:hit);
    stage.focus({preventScroll:true});
  },{signal});
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    event.stopPropagation();choose(Number(button.dataset.index));
  },{signal});
  info.addEventListener('click',()=>showLegend(!legendOpen),{signal});
  wrap.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(legendOpen){showLegend(false);info.focus()}else if(chosen!==null){const back=buttons[chosen];choose(null);back?.focus({preventScroll:true})}
  },{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;frames.cancel(raf);raf=0;
    total.textContent=headline(model)+' 描画が止まりました。タブを開き直すと戻ります。'},{signal});
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow);build()}
    // A new size is a new standing place: no move is shown for it.
    goal=null;now=target();paint();place();say();run();
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{goal=null;now=target();paint();place();say();run()},{signal});
  doc.addEventListener('visibilitychange',run,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>{paint();run()});
}
