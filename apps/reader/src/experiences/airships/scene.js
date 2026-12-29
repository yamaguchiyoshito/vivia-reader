// 船, the scene only: a sky that carries ships like a sea (DESIGN.md, 船). The model builds the
// fleet and the shapes; this module shows them, lets a ship be chosen, stands the viewer beside
// it, and tells what stands around the picture as one value (onView). The outer parts are ./index.js.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {headline,daysAgo,shipMesh,propellerMesh,landMesh,cloudField,stations,besidePose,VIEW,PIERS,ground,pose,multiply,project,hash} from './model.js?v=airships2';
import {createCloth,createRide} from './sails.js?v=airships2';
import {paintSide,paintLetters,paintClouds} from './planks.js?v=airships2';
import {createRenderer} from './render.js?v=airships2';

const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(6*t-15)+10)};
const lerp3=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const GLIDE=1800,RISE=14,HAZE=.0021,SLOT=[512,128],COLS=8;
export const mendedSaying=ship=>'板 '+ship.plates.length+'枚のうち '+ship.later+'枚を、あとの日に張り替えた。'+(ship.mended.length>1?'最後は':'')+daysAgo(ship.last)+'。';

// els: {host,wrap,stage,canvas,list}. list holds one button for each ship, in the order of the ships.
export function airshipsScene({host,wrap,stage,canvas,list},model,{signal,lifecycle,doc,onView}){
  const view=doc.defaultView,{ships}=model,buttons=[...list.querySelectorAll('button')];
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('airships',signal,()=>lifecycle?.active!==false);
  const gfx=createRenderer(canvas);
  let narrow=null,chosen=null,legendOpen=false,told=null,says=headline(model)+(gfx?'':' この端末では景色を描けないので、船は一覧から選べます。'),raf=0,clock=0,clothClock=0,last=0,vp=null,frame=0,lost=false;
  let now=null,from=null,goal=null,began=0,fleet=[],own=null,atlas=null;
  const publish=()=>onView({says,chosen,legend:legendOpen,narrow,sheet:told});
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
    from=now;goal=next;began=view.performance.now();told=null;publish();run();
  }
  const showLegend=open=>{legendOpen=open;if(open&&chosen!==null)choose(null);else publish()};
  function choose(index){
    if(index===chosen)return;
    chosen=index;dress(index);
    if(index!==null)showLegend(false);
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===chosen)));
    go();
  }
  // The sheet of the chosen ship, as a value.
  function say(){told=chosen;publish()}
  const close=()=>{const back=buttons[chosen];choose(null);back?.focus({preventScroll:true})};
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
  // Esc steps back one thing. Says 'legend' when that was what it closed.
  function key(name){
    if(name!=='Escape')return null;
    if(legendOpen){showLegend(false);return 'legend'}
    if(chosen!==null)close();
    return null;
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;frames.cancel(raf);raf=0;
    says=headline(model)+' 描画が止まりました。タブを開き直すと戻ります。';publish()},{signal});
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
  return {showLegend,key,close};
}

