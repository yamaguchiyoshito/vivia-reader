// Peripheral World — geometry pinned to VDS 0.10.0; Material Expression — VDS 0.12.0 05c502170a808dcdf308c5747b99fa6d26da6883.
// Deterministic botanical ink-wash drawing. No articles, timers, hit targets or random layout.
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
export const MATERIAL_SPEC = {
  "scope": "interface.contemplative.pond-gaze",
  "style": "botanical-ink-wash",
  "taper": {
    "rootWidthPx": 2.5,
    "tipWidthPx": 0.18,
    "twigRootWidthPx": 1.15,
    "grassRootWidthPx": [
      1.3,
      3.6
    ],
    "samples": 24
  },
  "palette": {
    "branch": "#637B63",
    "leaf": "#84977B",
    "leafLight": "#99AA8F",
    "grass": "#718B73",
    "grassLight": "#98AA91",
    "stone": "#A4B4A3",
    "stoneLight": "#C3CBB9",
    "stoneShade": "#91A394",
    "reflection": "#46614C"
  },
  "contour": {
    "leafVeinPx": 0.45,
    "stoneLinePx": 0.65,
    "stonePlanes": 3
  },
  "response": {
    "leaf": {
      "gain": 1,
      "onsetFraction": 0,
      "maxRotationDeg": 19
    },
    "grass": {
      "gain": 0.78,
      "onsetFraction": 0.055,
      "maxBendDeg": 13
    },
    "branch": {
      "gain": 0.38,
      "onsetFraction": 0.12,
      "maxTipBendRatio": 0.095
    },
    "stone": {
      "gain": 0,
      "onsetFraction": 0
    },
    "onsetRampFraction": 0.18
  },
  "reflection": {
    "bandsPerSide": 2,
    "innerAlpha": 0,
    "horizontalAspectMin": 1.25
  },
  "geometry": "preserve-peripheral-world",
  "reducedMotion": "static-materials",
  "semantic": "non-instrumental"
};
const S=PERIPHERAL_SPEC,G=S.geometry,M=MATERIAL_SPEC,C=M.palette;
const NIGHT={branch:'#4D6450',leaf:'#617C60',leafLight:'#7F9676',grass:'#526E56',grassLight:'#708B6A',stone:'#4B6253',stoneLight:'#718873',stoneShade:'#354C3D',reflection:'#354C3D'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const rgba=(hex,a)=>'rgba('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',')+','+clamp(a,0,1)+')';
export function peripheralInsets(W){
 const edge=Math.min(G.maxEdgePx,W*(W<G.mobileBreakpoint?G.mobileEdgeRatio:G.edgeRatio));
 return {edge,wordInset:edge+G.wordInsetPx};
}
// All materials share the same event envelope and wind direction. Delayed attack
// is contained within that envelope, so no independent oscillation or tail is introduced.
export function windResponse(state){
 if(state?.type!=='wind')return 0;
 const e=clamp(state.envelope??0,0,1),dir=state.direction<0?-1:1;
 return e===0?0:dir*e*(.78+.22*Math.sin((state.progress??0)*Math.PI*2));
}
export function materialResponse(state){
 const w=windResponse(state),u=clamp(state?.progress??0,0,1),r=M.response;
 const response=k=>{
  if(w===0||!r[k].gain)return 0;
  const onset=smooth((u-r[k].onsetFraction)/r.onsetRampFraction);
  return w*r[k].gain*onset||0;
 };
 return {leaf:response('leaf'),grass:response('grass'),branch:response('branch'),stone:0};
}
function clip(p,x,y,w,h,fn){
 p.save();p.beginPath();p.rect(x,y,w,h);p.clip();fn();p.restore();
}
// Four broad horizontal washes. The radial gradient reaches zero BEFORE the
// inner edge; clipping is only a safety boundary, not a visible seam.
export function paintPeripheralWater(p,W,H,tone=.5,dark=false){
 const C=dark?NIGHT:M.palette;
 if(!(W>0&&H>0))return;
 const {edge:e}=peripheralInsets(W),a=S.reflection.alpha+S.reflection.variation*(clamp(tone,0,1)-.5)*2;
 function reflection(x,y,rx,ry,opacity){
  p.save();p.translate(x,y);p.scale(rx,Math.min(ry,rx/M.reflection.horizontalAspectMin));
  const g=p.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,rgba(C.reflection,opacity));g.addColorStop(.35,rgba(C.reflection,opacity*.82));g.addColorStop(.70,rgba(C.reflection,opacity*.25));g.addColorStop(1,rgba(C.reflection,M.reflection.innerAlpha));
  p.fillStyle=g;p.fillRect(-1,-1,2,2);p.restore();
 }
 clip(p,0,0,e,H,()=>{
  reflection(-e*.12,H*.23,e*1.09,H*.085,a*.95);
  reflection(e*.02,H*.37,e*.94,H*.052,a*.57);
 });
 clip(p,W-e,0,e,H,()=>{
  reflection(W+e*.10,H*.66,e*1.07,H*.07,a*.91);
  reflection(W-e*.01,H*.76,e*.95,H*.041,a*.48);
 });
}
function strokePath(p,stroke,alpha,width,draw){
 p.strokeStyle=rgba(stroke,alpha);p.lineWidth=width;p.lineCap='round';p.lineJoin='round';p.beginPath();draw();p.stroke();
}
function bezier(points,t){
 const [a,b,c,d]=points,u=1-t;
 return [0,1].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]);
}
// Filled tapered ribbons instead of uniform strokes. Width varies continuously,
// with normals evaluated from the curve; the thin tip is retained at small sizes.
export function taperedRibbon(curve,rootWidth,tipWidth,samples=M.taper.samples){
 const left=[],right=[];
 for(let i=0;i<=samples;i++){
  const u=i/samples,pt=curve(u),a=curve(Math.max(0,u-.002)),b=curve(Math.min(1,u+.002));
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
  const width=(tipWidth+(rootWidth-tipWidth)*Math.pow(1-u,1.15))/2;
  left.push([pt[0]-dy/len*width,pt[1]+dx/len*width]);
  right.push([pt[0]+dy/len*width,pt[1]-dx/len*width]);
 }
 return [...left,...right.reverse()];
}
function ribbon(p,curve,rootWidth,tipWidth,color,alpha){
 const points=taperedRibbon(curve,rootWidth,tipWidth);
 p.fillStyle=rgba(color,alpha);p.beginPath();p.moveTo(...points[0]);
 for(let i=1;i<points.length;i++)p.lineTo(...points[i]);
 p.closePath();p.fill();
}
function branch(p,e,H,response,C){
 const m=S.branch,h=Math.min(e*1.75,H*.35),y0=H*.022,scale=clamp(e/90,.68,1.55);
 const at=(x,y)=>[e*(x+response.branch*M.response.branch.maxTipBendRatio*Math.max(0,y)**2),y0+h*y];
 const main=[[-.24,-.13],[.27,.18],[.38,.59],[.72,.95]];
 const point=(curve,u)=>{const [x,y]=bezier(curve,u);return at(x,y)};
 ribbon(p,u=>point(main,u),M.taper.rootWidthPx*scale,M.taper.tipWidthPx*scale,C.branch,m.strokeAlpha);
 // Four connected twigs. Seven leaves form unequal clusters, with open gaps.
 const twigs=[
  {u:.27,c:[[.31,.06],[.49,.018],[.65,.085]],leaves:[[.76,-.52,.83],[1,.14,1.05]]},
  {u:.49,c:[[.49,.27],[.73,.27],[.85,.38]],leaves:[[.77,-.32,.76],[1,.56,1.1]]},
  {u:.64,c:[[.37,.52],[.24,.64],[.29,.76]],leaves:[[1,1.55,.94]]},
  {u:.80,c:[[.65,.65],[.81,.69],[.87,.78]],leaves:[[1,.24,.86]]}
 ];
 function leaf(pos,angle,size,index){
  const l=clamp(e*.155*size,5.2,23),w=l*(.22+(index%3)*.026);
  p.save();p.translate(...pos);
  p.rotate(angle+response.leaf*M.response.leaf.maxRotationDeg*Math.PI/180);
  p.fillStyle=rgba(index%3===1?C.leafLight:C.leaf,m.leafAlpha*(index%3===2?.81:1.1));
  p.beginPath();p.moveTo(0,0);
  p.bezierCurveTo(l*.22,-w*.95,l*.70,-w*1.08,l,0);
  p.bezierCurveTo(l*.66,w*.82,l*.25,w*.68,0,0);p.fill();
  // A single vein, with no enclosing stroke.
  strokePath(p,C.branch,m.strokeAlpha*.40,M.contour.leafVeinPx*scale,()=>{p.moveTo(0,0);p.quadraticCurveTo(l*.35,-w*.12,l*.86,0)});
  p.restore();
 }
 let index=0;
 for(const twig of twigs){
  const curve=[bezier(main,twig.u),...twig.c];
  ribbon(p,u=>point(curve,u),M.taper.twigRootWidthPx*scale,M.taper.tipWidthPx*.8*scale,C.branch,m.strokeAlpha*.88);
  for(const [u,a,s] of twig.leaves)leaf(point(curve,u),a,s,index++);
 }
 leaf(point(main,1),.96,.97,index);
}
function grass(p,e,H,response,C){
 const m=S.grass,base=Math.min(e*1.36,H*.25),scale=clamp(e/90,.68,1.5);
 const shape=[[-.04,1.0,.21,.70],[.13,.78,.44,.92],[.27,.93,.27,.56],[.46,.48,.36,.46],[.07,.55,-.10,.40],[.58,.33,.24,.24]];
 const bend=Math.tan(M.response.grass.maxBendDeg*Math.PI/180)*response.grass;
 for(let i=0;i<m.count;i++){
  const [x,ratio,lean,weight]=shape[i%shape.length],h=base*ratio,root=e*x,y=H+2;
  const gust=h*bend,tip=root+e*lean+gust;
  const curve=[[root,y],[root-e*.075+gust*.12,y-h*.32],[root+e*lean*.33+gust*.48,y-h*.72],[tip,y-h]];
  const width=mix(...M.taper.grassRootWidthPx,weight)*scale;
  ribbon(p,u=>bezier(curve,u),width,M.taper.tipWidthPx*.7*scale,i%3===1?C.grassLight:C.grass,m.alpha*(i%3===1?.88:1));
 }
}
function stone(p,W,e,H,C){
 const m=S.stone,h=Math.min(e*.73,H*.14),y=H*m.centerY,scale=clamp(e/90,.68,1.5);
 const at=(x,z)=>[W-e+e*x,y+h*z];
 const move=(x,z)=>p.moveTo(...at(x,z)),line=(x,z)=>p.lineTo(...at(x,z));
 const q=(a,b,c,d)=>p.quadraticCurveTo(...at(a,b),...at(c,d));
 // One cropped, irregular mass; only three quiet color planes.
 p.fillStyle=rgba(C.stone,m.alpha);p.beginPath();move(.13,.25);q(.05,-.06,.22,-.26);
 line(.43,-.61);q(.58,-.79,.77,-.68);line(1.04,-.54);line(1.24,-.27);
 q(1.37,.15,1.08,.49);q(.54,.57,.13,.25);p.closePath();p.fill();
 p.fillStyle=rgba(C.stoneLight,m.alpha*.83);p.beginPath();move(.22,-.26);line(.43,-.61);q(.58,-.79,.77,-.68);
 line(.91,-.52);line(.62,-.39);line(.42,-.29);p.closePath();p.fill();
 p.fillStyle=rgba(C.stoneShade,m.alpha*.65);p.beginPath();move(.13,.25);q(.05,-.06,.22,-.26);
 line(.42,-.29);line(.57,-.05);line(.83,.15);line(1.08,.49);q(.54,.57,.13,.25);p.closePath();p.fill();
 // Only the ridge and waterline are drawn, not a full perimeter.
 strokePath(p,C.stoneLight,.52,M.contour.stoneLinePx*scale,()=>{move(.26,-.32);line(.46,-.56);q(.61,-.67,.77,-.59)});
 strokePath(p,m.stroke,.30,M.contour.stoneLinePx*scale,()=>{move(.42,-.29);line(.57,-.05);line(.83,.15)});
 strokePath(p,m.stroke,.36,M.contour.stoneLinePx*scale,()=>{move(.13,.27);q(.52,.60,1.12,.43)});
 strokePath(p,m.stroke,.13,.65*scale,()=>{move(.04,.47);q(.45,.76,1.1,.62)});
}
// The caller owns clearing. Stone is not passed wind or time.
export function paintPeripheralForeground(p,W,H,state,dark=false){
 const C=dark?NIGHT:M.palette;
 if(!(W>0&&H>0))return;
 const {edge:e}=peripheralInsets(W),response=materialResponse(state);
 clip(p,0,0,e,H,()=>{branch(p,e,H,response,C);grass(p,e,H,response,C)});
 clip(p,W-e,0,e,H,()=>stone(p,W,e,H,C));
}
