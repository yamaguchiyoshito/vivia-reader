// The water of 水底. One model of the surface decides everything that is seen: what shows through it,
// where it mirrors the dark below, the light it gathers, and the shafts that light leaves in the water.
// Nothing is drawn as an outline. Without WebGL2 a still, dim picture of the same depth is painted instead.
import {WAVE_COUNT} from './model.js?v=dive1';

const VERTEX=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const FRAGMENT=`#version 300 es
precision highp float;
uniform vec2 uRes,uPC;uniform float uT,uD,uTanV,uExp,uSeed,uVeil,uAbove;uniform vec4 uW[${WAVE_COUNT}];uniform float uPh[${WAVE_COUNT}];uniform vec3 uPop[6],uSW,uSA;
out vec4 o;
// what the water takes from the light per metre, and what it scatters back. Red goes first; a lake also takes the blue.
const vec3 EXT=vec3(.66,.43,.54),SCA=vec3(.022,.035,.030);
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void ring(vec2 p,vec2 c,float tau,float A,float lam,float cr,float life,float lod,inout vec2 gr,inout float lap){
 if(tau<=0.)return;vec2 dp=p-c;float rr=length(dp)+1e-4,k=6.2832/lam,f=exp(-lod*lod*k*k*.5),x=rr-cr*tau,wd=.35+.5*cr*tau;
 float an=atan(dp.y,dp.x),am=.5+.5*sin(3.*an+c.x*9.+1.3)*sin(2.*an-tau*.7+c.y*5.)+.25*sin(7.*an+tau);
 float env=A*am*exp(-tau/life)*exp(-x*x/(wd*wd))/(1.+.6*rr)*f,ph=k*x+1.5*sin(2.*an+tau);gr+=dp/rr*(env*k*cos(ph));lap-=env*k*k*sin(ph);}
// slope and curvature of the surface at p; lod is the size, in metres, below which a wave can no longer be told apart
void waves(vec2 p,float lod,out vec2 gr,out float lap){
 gr=vec2(0);lap=0.;vec2 q=p+.2*vec2(sin(p.y*1.3+uT*.31)+.45*sin(p.y*3.7-p.x*2.1+uT*.5),sin(p.x*1.7-uT*.23)+.45*sin(p.x*4.3+p.y*2.9-uT*.4));
 for(int i=0;i<${WAVE_COUNT};i++){vec4 w=uW[i];float k2=dot(w.xy,w.xy),f=exp(-lod*lod*k2*.5),ph=dot(w.xy,q)-w.w*uT+uPh[i];gr+=w.xy*(w.z*cos(ph)*f);lap-=w.z*k2*sin(ph)*f;}
 for(int i=0;i<6;i++)ring(p,uPop[i].xy,uT-uPop[i].z,i<3?.04:.008,i<3?.3:.11,i<3?.8:.42,i<3?1.2:1.3,lod,gr,lap);}
// a pale sky before sunrise, a soft sun, and the far shore as a dark uneven rim
vec3 sky(vec3 r){float sd=max(dot(r,uSA),0.),az=atan(r.z,r.x);vec3 c=mix(vec3(.30,.36,.33),vec3(.62,.68,.64),pow(max(r.y,0.),.7))+vec3(1.,.98,.92)*(.9*pow(sd,6.)+2.2*pow(sd,60.)+7.*pow(sd,900.));
 float rd=.2+.08*sin(az*2.+.6)+.05*sin(az*5.+2.)+.03*sin(az*11.+4.)+.02*sin(az*23.)+.012*sin(az*47.+1.);return mix(vec3(.03,.05,.042),c,smoothstep(rd-.02,rd+.05,r.y));}
float snow(vec2 p,float sc,float tt,float sd){vec2 gq=p*sc+vec2(sin(tt*.21+sd)*.25,tt*.045);vec2 id=floor(gq),fp=fract(gq)-.5;float h=hash(id+sd);if(h>.3)return 0.;vec2 of=vec2(hash(id+3.1),hash(id+7.7))-.5;return smoothstep(.05+.09*h,0.,length(fp-of*.7));}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes*2.-1.,gr;float asp=uRes.x/uRes.y,lap;
 vec3 f=vec3(0.,uPC.x,uPC.y),up=vec3(0.,uPC.y,-uPC.x),d=normalize(f+vec3(1,0,0)*uv.x*asp*uTanV+up*uv.y*uTanV),col;
 if(uAbove>.5){
  // before the plunge: the lake from above. The sky lies on it only where the slopes turn towards it.
  float ts=uD/max(-d.y,.05);vec2 p=d.xz*ts;waves(p,ts*2.*uTanV/uRes.y/max(-d.y,.2),gr,lap);vec3 n=normalize(vec3(-gr.x,1.,-gr.y)),rf=reflect(d,n);
  float F=.02+.98*pow(1.-max(dot(-d,n),0.),5.);col=sky(normalize(vec3(rf.x,abs(rf.y)+.25,rf.z)))*vec3(.62,1.,.8)*F*.6+vec3(.010,.021,.017)*(1.+.5*clamp(-lap*.02,-1.,1.));
 }else{
  vec3 cam=vec3(0.,-uD,0.);float ts=d.y>0.?uD/d.y:1e9,tmax=min(ts,13.),jit=hash(gl_FragCoord.xy+uSeed*1.37),shaft=0.;
  // light scattered towards the eye on the way: the colour of the depth and the shafts come from the same sum
  vec3 L=vec3(0);const int NS=22;
  for(int j=0;j<NS;j++){float u=(float(j)+jit)/float(NS),t=tmax*u*u,dt=tmax*2.*u/float(NS);vec3 q=cam+d*t;float dep=max(-q.y,0.),s=dep/(-uSW.y);
   waves(q.xz-uSW.xz*s,.035+.05*dep,gr,lap);float foc=clamp(1./max(abs(1.+dep*.5*lap),.16),0.,6.);foc=mix(1.,foc,exp(-dep*.08));
   vec3 E=exp(-EXT*s)*foc*sqrt(foc)+exp(-EXT*dep*1.3)*.22;float cs=max(dot(d,-uSW),0.),ph=.2+.8*pow(cs,3.)+1.3*pow(cs,12.);L+=SCA*E*ph*exp(-EXT*t)*dt;shaft+=(foc-1.)*exp(-.35*s-.35*t)*dt;}
  col=L;vec3 deep=SCA/EXT*exp(-EXT*uD*1.1)*.10;
  if(ts<60.){vec2 p=cam.xz+d.xz*ts;waves(p,ts*2.*uTanV/uRes.y/max(d.y,.06),gr,lap);vec3 n=normalize(vec3(-gr.x,1.,-gr.y)),rr=refract(d,-n,1.333),sc;
   // past the critical angle the surface is a mirror of the dark water; inside it, the sky
   if(dot(rr,rr)<.5){vec3 dn=reflect(d,-n);sc=deep*(1.+.6*max(-dn.y,0.))*1.6;}
   else{float c=max(dot(rr,n),0.),F=.02+.98*pow(1.-c,5.);sc=sky(rr)*(1.-F)*clamp(1.-.035*lap,.55,1.8)+deep*F;}
   col+=sc*exp(-EXT*ts);}
  // what floats in the water shows only where the light crosses it
  float sn=snow(uv*vec2(asp,1.),6.,uT,1.)+.5*snow(uv*vec2(asp,1.),11.,uT*.7,5.);col+=vec3(.8,.95,.86)*sn*(.004+.7*max(shaft,0.))*exp(-uD*.12)*.5;
 }
 col=mix(col,vec3(.17,.40,.29)*.8/max(uExp,.01),uVeil);
 col*=uExp;float lu=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(lu),col,.72);col=col*(1.+col*.1)/(1.+col);col=pow(col,vec3(1./2.2));
 float gn=hash(gl_FragCoord.xy*1.7+uSeed*3.)-.5;col+=gn*(.008+.012*col)+(hash(gl_FragCoord.xy+uSeed*7.)-.5)/255.;
 o=vec4(col,1.);}`;

function compile(gl,type,source){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'shader');
  return shader;
}
export function createFlatWater(canvas,reason){
  const ctx=canvas.getContext('2d');
  return {mode:'flat',reason,resize(w,h){canvas.width=w;canvas.height=h},dispose(){},
    render({above,zenith=.1,veil=0}){
      if(!ctx)return;
      const w=canvas.width,h=canvas.height;let g=ctx.createLinearGradient(0,0,0,h);
      if(above){g.addColorStop(0,'#16261f');g.addColorStop(1,'#0c1612')}
      else{g.addColorStop(0,'#2a463b');g.addColorStop(.3,'#172a23');g.addColorStop(.65,'#0f1b17');g.addColorStop(1,'#0a1310')}
      ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      if(!above){g=ctx.createRadialGradient(w/2,h*zenith,0,w/2,h*zenith,Math.max(w*.55,h*.7));g.addColorStop(0,'rgba(150,196,172,.42)');g.addColorStop(.4,'rgba(96,140,120,.16)');g.addColorStop(1,'rgba(96,140,120,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
      if(veil>0){ctx.globalAlpha=veil*.9;ctx.fillStyle='#6f9684';ctx.fillRect(0,0,w,h);ctx.globalAlpha=1}
    }};
}
export function createWater(canvas,waves){
  let gl=null;
  try{gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'low-power'})}catch{}
  if(!gl)return createFlatWater(canvas,'webgl2 unavailable');
  let program;
  try{
    program=gl.createProgram();gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,VERTEX));gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,FRAGMENT));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'link');
  }catch(error){
    // A context cannot be traded for another on the same canvas: the caller swaps in a fresh one.
    return {mode:'failed',reason:String(error?.message??error)};
  }
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const at=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);
  const U={};for(const name of['uRes','uPC','uT','uD','uTanV','uExp','uSeed','uVeil','uAbove','uW','uPh','uPop','uSW','uSA'])U[name]=gl.getUniformLocation(program,name);
  gl.uniform4fv(U.uW,waves.table);gl.uniform1fv(U.uPh,waves.phases);gl.uniform3fv(U.uSW,waves.sunWater);gl.uniform3fv(U.uSA,waves.sunAir);
  const pops=new Float32Array(18);let lost=false;
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true});
  return {mode:'webgl2',reason:'',
    resize(w,h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);gl.uniform2f(U.uRes,w,h)},
    // rings: up to six [x metres, z metres, time]; the first three slots are the strong rings of the entry
    render({t,depth,tanV,pitch,exposure,veil=0,above=false,seed=0,rings=[]}){
      if(lost)return;
      gl.uniform1f(U.uT,t);gl.uniform1f(U.uD,depth);gl.uniform1f(U.uTanV,tanV);gl.uniform2f(U.uPC,Math.sin(pitch),Math.cos(pitch));
      gl.uniform1f(U.uExp,exposure);gl.uniform1f(U.uSeed,seed);gl.uniform1f(U.uVeil,veil);gl.uniform1f(U.uAbove,above?1:0);
      pops.fill(-99);for(let i=0;i<6&&i<rings.length;i++)if(rings[i])pops.set(rings[i],i*3);
      gl.uniform3fv(U.uPop,pops);gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
