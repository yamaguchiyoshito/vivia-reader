// Peripheral World — VDS 0.10.0, pinned 5a1cb8fac874821c45785d8be0fd05b4205b6738.
// Pure, deterministic scene geometry. No article IDs, timers, hit targets, or random layouts.
export const PERIPHERAL_SPEC = {
  "scope": "interface.contemplative.pond-gaze",
  "composition": "asymmetric",
  "geometry": {
    "edgeRatio": 0.135,
    "mobileEdgeRatio": 0.11,
    "mobileBreakpoint": 540,
    "maxEdgePx": 184,
    "wordInsetPx": 6
  },
  "branch": {
    "side": "upper-left",
    "stroke": "#718B73",
    "leaf": "#84977B",
    "strokeAlpha": 0.62,
    "leafAlpha": 0.55,
    "tipBendRatio": 0.095
  },
  "grass": {
    "side": "lower-left",
    "count": 6,
    "stroke": "#718B73",
    "alpha": 0.53,
    "maxBendDeg": 16
  },
  "stone": {
    "side": "right-middle",
    "centerY": 0.64,
    "fill": "#A4B4A3",
    "highlight": "#E9EEE3",
    "stroke": "#718B73",
    "alpha": 0.68
  },
  "reflection": {
    "alpha": 0.13,
    "variation": 0.025
  },
  "motion": "existing-wind-only",
  "reducedMotion": "static-periphery",
  "semantic": "non-instrumental",
  "central": "open-water"
};
const S=PERIPHERAL_SPEC,G=S.geometry;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rgba=(hex,a)=>'rgba('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',')+','+clamp(a,0,1)+')';
export function peripheralInsets(W){
 const edge=Math.min(G.maxEdgePx,W*(W<G.mobileBreakpoint?G.mobileEdgeRatio:G.edgeRatio));
 return {edge,wordInset:edge+G.wordInsetPx};
}
export function windResponse(state){
 if(state?.type!=='wind')return 0;
 const e=clamp(state.envelope??0,0,1),dir=state.direction<0?-1:1;
 return e===0?0:dir*e*(.78+.22*Math.sin((state.progress??0)*Math.PI*2));
}
function clip(p,x,y,w,h,fn){
 p.save();p.beginPath();p.rect(x,y,w,h);p.clip();fn();p.restore();
}
// Reflections lie under the waves; both are confined to the outer part of the surface.
export function paintPeripheralWater(p,W,H,tone=.5){
 if(!(W>0&&H>0))return;
 const {edge:e}=peripheralInsets(W),a=S.reflection.alpha+S.reflection.variation*(clamp(tone,0,1)-.5)*2;
 function reflection(x,y,rx,ry,opacity){
  p.save();p.translate(x,y);p.scale(rx,ry);
  const g=p.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,rgba('#46614C',opacity));g.addColorStop(.45,rgba('#46614C',opacity*.52));g.addColorStop(1,rgba('#46614C',0));
  p.fillStyle=g;p.fillRect(-1,-1,2,2);p.restore();
 }
 clip(p,0,0,e, H,()=>{
  reflection(-e*.04,H*.22,e*1.04,H*.30,a);
  reflection(e*.10,H*.48,e*.82,H*.19,a*.45);
 });
 clip(p,W-e,0,e,H,()=>{
  reflection(W+e*.10,H*.66,e*1.10,H*.25,a*.94);
  reflection(W+e*.24,H*.35,e*.70,H*.16,a*.42);
 });
}
function strokePath(p,stroke,alpha,width,draw){
 p.strokeStyle=rgba(stroke,alpha);p.lineWidth=width;p.lineCap='round';p.lineJoin='round';p.beginPath();draw();p.stroke();
}
function branch(p,e,H,wind){
 const m=S.branch,h=Math.min(e*1.75,H*.35),y0=H*.022,scale=clamp(e/90,.68,1.55);
 // Branch roots remain outside the frame; all tips respond to the same wind.
 const at=(x,y)=>[e*(x+wind*m.tipBendRatio*y*y),y0+h*y];
 const move=(x,y)=>p.moveTo(...at(x,y)),line=(x,y)=>p.lineTo(...at(x,y));
 const q=(a,b,c,d)=>p.quadraticCurveTo(...at(a,b),...at(c,d));
 strokePath(p,m.stroke,m.strokeAlpha,1.65*scale,()=>{move(-.24,-.13);q(.20,.19,.40,.39);q(.66,.63,.72,.95)});
 for(const twig of [[.14,.13,.42,.02,.64,.09],[.34,.31,.67,.24,.87,.33],[.45,.47,.26,.61,.30,.74],[.59,.68,.79,.69,.91,.78]]){
  strokePath(p,m.stroke,m.strokeAlpha*.86,.82*scale,()=>{move(twig[0],twig[1]);q(twig[2],twig[3],twig[4],twig[5])});
 }
 const leaves=[[.59,.087,-.18,1.0],[.82,.31,.48,.91],[.31,.71,1.37,.85],[.70,.91,.92,1.07],[.87,.76,.35,.91],[.43,.13,-.50,.78],[.53,.47,.68,.72]];
 for(const [x,y,a,size] of leaves){
  const [px,py]=at(x,y),l=clamp(e*.115*size,4.2,17),w=l*.34;
  p.save();p.translate(px,py);p.rotate(a+wind*.13*y);
  p.fillStyle=rgba(m.leaf,m.leafAlpha);p.beginPath();p.moveTo(-l*.58,0);p.quadraticCurveTo(l*.08,-w,l*.58,0);p.quadraticCurveTo(l*.02,w,-l*.58,0);p.fill();
  strokePath(p,m.stroke,m.strokeAlpha*.48,.55*scale,()=>{p.moveTo(-l*.54,0);p.lineTo(l*.41,0)});p.restore();
 }
}
function grass(p,e,H,wind){
 const m=S.grass,base=Math.min(e*1.36,H*.25),scale=clamp(e/90,.68,1.5);
 const shape=[[-.04,1.0,.18],[.13,.82,.38],[.28,.67,.42],[.45,.48,.35],[.08,.56,.08],[.58,.33,.22]];
 const bend=Math.tan(m.maxBendDeg*Math.PI/180)*wind;
 for(let i=0;i<m.count;i++){
  const [x,ratio,lean]=shape[i%shape.length],h=base*ratio,root=e*x,y=H+2;
  const gust=h*bend,tip=root+e*lean+gust;
  strokePath(p,m.stroke,m.alpha*(i%2?.78:1),(i%2?.85:1.35)*scale,()=>{
   p.moveTo(root,y);p.quadraticCurveTo(root-e*.04+gust*.28,y-h*.59,tip,y-h);
  });
  if(i===1||i===2){
   strokePath(p,m.stroke,m.alpha*.70,.8*scale,()=>{
    p.moveTo(root+e*lean*.53+gust*.42,y-h*.53);
    p.quadraticCurveTo(root-e*.04+gust*.45,y-h*.69,root-e*.09+gust*.63,y-h*.78);
   });
  }
 }
}
function stone(p,W,e,H){
 const m=S.stone,h=Math.min(e*.73,H*.14),y=H*m.centerY,scale=clamp(e/90,.68,1.5);
 const at=(x,z)=>[W-e+e*x,y+h*z];
 // The right-hand mass extends past the crop; its waterline is fixed.
 p.save();p.beginPath();p.moveTo(...at(.13,.25));p.quadraticCurveTo(...at(.05,-.17),...at(.43,-.54));
 p.bezierCurveTo(...at(.70,-.90),...at(1.02,-.75),...at(1.24,-.42));
 p.quadraticCurveTo(...at(1.45,.12),...at(1.08,.49));p.quadraticCurveTo(...at(.52,.57),...at(.13,.25));p.closePath();
 const g=p.createLinearGradient(0,y-h,0,y+h*.53);g.addColorStop(0,rgba(m.highlight,m.alpha*.88));g.addColorStop(.32,rgba(m.fill,m.alpha));g.addColorStop(1,rgba(m.stroke,m.alpha*.73));
 p.fillStyle=g;p.fill();p.strokeStyle=rgba(m.stroke,m.alpha*.55);p.lineWidth=.8*scale;p.stroke();p.restore();
 strokePath(p,m.stroke,.29,.72*scale,()=>{p.moveTo(...at(.13,.27));p.quadraticCurveTo(...at(.52,.62),...at(1.12,.43))});
 strokePath(p,m.highlight,.55,.85*scale,()=>{p.moveTo(...at(.28,-.23));p.quadraticCurveTo(...at(.65,-.67),...at(1.02,-.53))});
 // A little still reflection, not another independently moving ripple.
 strokePath(p,m.stroke,.15,.65*scale,()=>{p.moveTo(...at(.04,.47));p.quadraticCurveTo(...at(.45,.78),...at(1.1,.62))});
}
// Foreground is composited after the external event, on the pointer-inert air canvas.
// The caller owns clearing. The stone has no wind or time parameter.
export function paintPeripheralForeground(p,W,H,state){
 if(!(W>0&&H>0))return;
 const {edge:e}=peripheralInsets(W),wind=windResponse(state);
 clip(p,0,0,e,H,()=>{branch(p,e,H,wind);grass(p,e,H,wind)});
 clip(p,W-e,0,e,H,()=>stone(p,W,e,H));
}
