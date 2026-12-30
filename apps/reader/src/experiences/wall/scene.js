// 壁, the scene only: everything written so far as one wall, seen from a ledge on it (WebGL2).
// A slab is a page and its area is the page's length. The lamp lights what one minute reads,
// with the page's own words in the circle; stepping back shows how many of those circles the
// wall is. Nothing is outlined: slabs are separated by light, shade and the haze.
// This module draws the wall and moves the lamp and the eye. What is round the picture (the
// step, the legend, the card, the note) it tells as one value (onView); ./index.js draws it.
import {readPage} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {heightField,lightMap,pick,lampOn,firstLamp,camera,basis,rayThrough,circleText,circleRows,LAMP_RADIUS,READ,SUN} from './model.js?v=wall1';

const STRIDE=14,FOG=165;
const COMMON=`
const vec3 FOG_TOP=vec3(.66,.715,.66),FOG_MID=vec3(.25,.31,.28),FOG_LOW=vec3(.03,.052,.045),LAMPC=vec3(1.,.93,.78);
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// the haze is light above and dark below: the light comes from the top and does not reach down
vec3 fogcol(float h){float t=clamp(h*1.15+.42,0.,1.);t=t*t*(3.-2.*t);vec3 lo=FOG_LOW+(FOG_MID-FOG_LOW)*clamp(t*2.,0.,1.);return lo+(FOG_TOP-FOG_MID)*clamp(t*2.-1.,0.,1.);}
vec3 tone(vec3 c,vec2 at){c=max(c,0.);c=c/(1.+.25*c);c=pow(clamp(c,0.,1.),vec3(1./2.2));return c+(hash(at)-.5)*.016;}
`;
const VS=`#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec4 aA;layout(location=2)in vec2 aB;layout(location=3)in vec4 aPatch;layout(location=4)in float aFresh;
uniform mat4 uM;out vec3 vP;out vec4 vA;out vec2 vB;out vec4 vPatch;out float vFresh;
void main(){vP=aP;vA=aA;vB=aB;vPatch=aPatch;vFresh=aFresh;gl_Position=uM*vec4(aP,1.);}`;
// aA: face, kind, slab, age. aB: seed, top of the slab.
const FS=`#version 300 es
precision highp float;
in vec3 vP;in vec4 vA;in vec2 vB;in vec4 vPatch;in float vFresh;
uniform vec3 uEye,uLamp,uSun;uniform float uLampSlab;uniform vec2 uWall,uTextC;uniform sampler2D uLight,uText;
out vec4 o;
${COMMON}
void main(){
  int face=int(vA.x+.5),kind=int(vA.y+.5);float age=vA.w,seed=vB.x;
  vec3 n=face==0?vec3(1,0,0):face==1?vec3(0,1,0):face==2?vec3(0,-1,0):face==3?vec3(0,0,1):vec3(0,0,-1);
  vec2 uv=vec2(vP.z,vP.y);
  float stain=.50*vnoise(uv/31.)+.30*vnoise(uv/7.3)+.20*vnoise(uv/1.4);
  vec3 wall=vec3(.50,.56,.51)*(.50+.72*stain),alb=wall;
  vec3 toLamp=uLamp-vP;float dl=length(toLamp);
  if(face==0&&kind==0){
    // formwork: a tone per panel, never a joint line
    alb*=1.+(hash(floor(uv/(3.+1.5*seed))+seed*91.)-.5)*.07;
    // rain marks from the top edge: longer and darker on older pages
    float cn=vnoise(vec2(uv.x/2.6+seed*37.,3.7)),mark=clamp(cn*2.4-1.,0.,1.)*exp(-(vB.y-vP.y)/(3.+16.*age*cn));
    alb*=1.-(.22+.34*age)*mark-.10*age;
    // a page edited on a later day carries a clean patch
    if(uv.x>vPatch.x&&uv.x<vPatch.z&&uv.y>vPatch.y&&uv.y<vPatch.w)alb=wall*(1.+.10*vFresh);
    if(abs(vA.z-uLampSlab)<.5){
      vec2 t=vec2((uv.x-uTextC.x)/${(2*LAMP_RADIUS).toFixed(1)}+.5,.5-(uv.y-uTextC.y)/${(2*LAMP_RADIUS).toFixed(1)});
      if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.)alb*=1.-.86*texture(uText,t).r*clamp(2.6-dl/2.2,0.,1.);
    }
  }
  float shade=face==0?texture(uLight,uv/uWall).r:1.,ndl=max(dot(n,uSun),0.);
  float sky=.30+.45*(n.y*.5+.5)+.25*n.x,ao=mix(.62,1.,shade);
  float reach=.13+.62*pow(clamp((vP.y-18.)/175.,0.,1.),1.5);
  float lit=(1.9*ndl*shade+.30*sky*ao*ao)*reach;
  // around the lamp the daylight sinks, as it does for an eye that has been reading by a lamp
  lit*=mix(.38,1.,smoothstep(3.,34.,dl));
  vec3 c=alb*lit;
  if(kind==1)c*=.25;
  else if(kind==3)c=vec3(.80,.79,.73)*(lit*(.8+.5*seed)+.02);
  else if(kind==2)c=LAMPC*mix(.5,1.05,clamp((length(vP-uEye)-30.)/170.,0.,1.));
  else if(kind==5)c+=LAMPC*(face==1?.3:.1);
  if(kind!=2){float nl=max(dot(n,toLamp/dl),0.),fall=pow(clamp(1.-(dl/4.4)*(dl/4.4),0.,1.),.9);c+=alb*LAMPC*((kind>=3?.8:2.3)*nl*fall+.34*exp(-dl*dl/110.));}
  float fg=1.-exp(-length(vP-uEye)/${FOG.toFixed(1)});
  // the wall has no top and no foot to see: both go into the haze
  // (close by, only the last metres dissolve, so that a lamp near the top can still be read)
  float far=smoothstep(30.,240.,length(vP-uEye));
  fg=max(fg,max(smoothstep(mix(184.,108.,far),mix(200.,176.,far),vP.y),.9*smoothstep(mix(10.,34.,far),mix(0.,4.,far),vP.y)));
  c=mix(c,fogcol((vP.y-78.)/125.),fg);
  o=vec4(tone(c,gl_FragCoord.xy),1.);
}`;
const SKY_VS=`#version 300 es
layout(location=0)in vec2 aP;out vec2 vS;void main(){vS=aP;gl_Position=vec4(aP,.9999,1.);}`;
const SKY_FS=`#version 300 es
precision highp float;in vec2 vS;uniform vec3 uEye,uF,uR,uU;uniform vec2 uLens;out vec4 o;
${COMMON}
void main(){vec3 d=normalize(uF+uR*vS.x*uLens.x+uU*vS.y*uLens.y);o=vec4(tone(fogcol((uEye.y+d.y*300.-78.)/150.),gl_FragCoord.xy),1.);}`;
const GLOW_VS=`#version 300 es
layout(location=0)in vec3 aC;layout(location=1)in vec2 aQ;uniform mat4 uM;uniform vec3 uR,uU,uEye;out vec2 vQ;out float vK;
void main(){float d=length(aC-uEye),size=1.2+d*.008;vQ=aQ;vK=exp(-d/${(FOG*1.4).toFixed(1)});gl_Position=uM*vec4(aC+(uR*aQ.x+uU*aQ.y)*size,1.);}`;
const GLOW_FS=`#version 300 es
precision highp float;in vec2 vQ;in float vK;out vec4 o;
void main(){float r=dot(vQ,vQ);o=vec4(vec3(1.,.93,.78)*(exp(-r*5.)*.5+exp(-r*26.)*.5)*vK*.3,1.);}`;

// Six faces would be a box; the back is never seen, so five. kind: 0 slab, 1 doorway, 2 lit doorway,
// 3 cloth, 4 ledge, 5 ledge of a lit doorway.
function builder(){
  const v=[],ix=[];let n=0;
  const quad=(p,face,kind,slab,age,seed,top,patch,fresh)=>{
    for(let k=0;k<4;k++)v.push(p[k*3],p[k*3+1],p[k*3+2],face,kind,slab,age,seed,top,patch[0],patch[1],patch[2],patch[3],fresh);
    ix.push(n,n+1,n+2,n,n+2,n+3);n+=4};
  const NONE=[0,0,0,0];
  const box=(x0,x1,y0,y1,z0,z1,kind,slab,age,seed,patch=NONE,fresh=0)=>{
    quad([x1,y0,z0,x1,y0,z1,x1,y1,z1,x1,y1,z0],0,kind,slab,age,seed,y1,patch,fresh);
    quad([x0,y1,z0,x1,y1,z0,x1,y1,z1,x0,y1,z1],1,kind,slab,age,seed,y1,NONE,0);
    quad([x0,y0,z0,x0,y0,z1,x1,y0,z1,x1,y0,z0],2,kind,slab,age,seed,y1,NONE,0);
    quad([x0,y0,z1,x0,y1,z1,x1,y1,z1,x1,y0,z1],3,kind,slab,age,seed,y1,NONE,0);
    quad([x0,y0,z0,x1,y0,z0,x1,y1,z0,x0,y1,z0],4,kind,slab,age,seed,y1,NONE,0)};
  const decal=(x,y0,y1,z0,z1,kind,slab,age,seed)=>quad([x,y0,z0,x,y0,z1,x,y1,z1,x,y1,z0],0,kind,slab,age,seed,y1,NONE,0);
  return {box,decal,done:()=>({vertices:new Float32Array(v),indices:new Uint32Array(ix)})};
}
export function wallGeometry(model){
  const b=builder(),glows=[];
  model.slabs.forEach((s,i)=>{
    const p=s.patch;b.box(0,s.r,s.y,s.y+s.h,s.x,s.x+s.w,0,i,s.age,s.seed,p?[p.x,p.y,p.x+p.w,p.y+p.h]:undefined,p?p.fresh:0);
    // Scenery, not data: piers near the edges of a large slab and a step under its top.
    if(s.w>18&&s.h>18){
      const f=k=>{const x=Math.sin(s.seed*91.7+k*12.9898)*43758.5453;return x-Math.floor(x)},n=1+Math.floor(f(1)*3);
      for(let k=0;k<n;k++){
        const pw=1.2+1.6*f(10+k),at=(k%2?.78+.16*f(20+k):.03+.16*f(20+k))*s.w,out=.7+1.3*f(30+k),hi=s.y+s.h*(.55+.45*f(40+k));
        b.box(s.r,s.r+out,s.y,hi,s.x+at,Math.min(s.x+s.w,s.x+at+pw),0,i,s.age,s.seed)}
      if(f(2)<.6)b.box(s.r,s.r+.9+1.2*f(3),s.y+s.h-Math.min(6,s.h*.07),s.y+s.h,s.x,s.x+s.w,0,i,s.age,s.seed)}
    const d=s.door;if(!d)return;
    b.decal(s.r+.03,d.y,d.y+d.h,d.x,d.x+d.w,d.lit?2:1,i,s.age,s.seed);
    b.box(s.r,s.r+d.ledge[2],d.y-.3,d.y,Math.max(s.x,d.x-d.ledge[0]),Math.min(s.x+s.w,d.x+d.w+d.ledge[1]),d.lit?5:4,i,s.age,s.seed);
    if(d.awning)b.box(s.r,s.r+.35,d.y+d.h+.2,d.y+d.h+.4,d.x-.2,d.x+d.w+.2,4,i,s.age,s.seed);
    if(s.cloth)b.decal(s.r+.12,s.cloth.y,s.cloth.y+s.cloth.h,s.cloth.x,s.cloth.x+s.cloth.w,3,i,s.age,s.seed);
    if(d.lit)glows.push(s.r+.3,d.y+d.h*.5,d.x+d.w*.5)});
  return {...b.done(),glows};
}
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
function matrix(view,aspect){
  const {f,r,u}=basis(view.eye,view.look),e=view.eye,dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // the picture's right is the camera's left-handed side, so that the wall reads left to right
  const V=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,e),-dot(u,e),dot(f,e),1]);
  const near=.3,far=3000,P=new Float32Array([2*view.focal,0,0,0,0,2*view.focal*aspect,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
  return mul(P,V);
}
function createRenderer(canvas,model,field){
  let gl=null;try{gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'})}catch{}
  if(!gl)return null;
  const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s};
  const program=(vs,fs)=>{const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'link');
    const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const name=gl.getActiveUniform(p,i).name;u[name]=gl.getUniformLocation(p,name)}return {p,u}};
  let wall,sky,glow;
  try{wall=program(VS,FS);sky=program(SKY_VS,SKY_FS);glow=program(GLOW_VS,GLOW_FS)}catch{return null}
  const mesh=(data,dynamic)=>{
    const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer(),B=4*STRIDE;gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,data.vertices,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
    [[0,3,0],[1,4,3],[2,2,7],[3,4,9],[4,1,13]].forEach(([loc,size,at])=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,B,at*4)});
    return {vao,vb,ib,count:data.indices.length}};
  const geometry=wallGeometry(model),body=mesh(geometry,false);let lampMesh=null;
  // the far glow of each lit doorway: a soft square that always faces the eye
  const corners=[-1,-1,1,-1,1,1,-1,-1,1,1,-1,1],gv=[];
  for(let i=0;i<geometry.glows.length;i+=3)for(let k=0;k<6;k++)gv.push(geometry.glows[i],geometry.glows[i+1],geometry.glows[i+2],corners[k*2],corners[k*2+1]);
  const glowVao=gl.createVertexArray(),glowBuf=gl.createBuffer();gl.bindVertexArray(glowVao);gl.bindBuffer(gl.ARRAY_BUFFER,glowBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(gv),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  const skyVao=gl.createVertexArray(),skyBuf=gl.createBuffer();gl.bindVertexArray(skyVao);gl.bindBuffer(gl.ARRAY_BUFFER,skyBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  const light=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,light);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,field.nu,field.nv,0,gl.RED,gl.UNSIGNED_BYTE,lightMap(field));
  for(const [k,val] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,val);
  const text=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,text);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([0]));
  let lampSlab=-1,lamp=[0,0,0],textC=[0,0];
  return {
    // glyphs: a canvas of the circle's words, white on black
    setLamp(index,at,glyphs){
      const slab=model.slabs[index];lampSlab=index;lamp=[at.x,at.v+at.eye,at.u];textC=[at.u,at.v+at.eye+.1];
      if(lampMesh){gl.deleteVertexArray(lampMesh.vao);gl.deleteBuffer(lampMesh.vb);gl.deleteBuffer(lampMesh.ib)}
      lampMesh=null;
      this.setText(glyphs)},
    setText(glyphs){
      gl.bindTexture(gl.TEXTURE_2D,text);
      if(glyphs){gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,glyphs);gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)}
      else{gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([0]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)}},
    draw(view){
      const W=canvas.width,H=canvas.height,aspect=W/H,M=matrix(view,aspect),{f,r,u}=basis(view.eye,view.look);
      gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(sky.p);gl.uniform3fv(sky.u.uEye,view.eye);gl.uniform3fv(sky.u.uF,f);gl.uniform3fv(sky.u.uR,r);gl.uniform3fv(sky.u.uU,u);gl.uniform2f(sky.u.uLens,1/(2*view.focal),1/(2*view.focal*aspect));
      gl.depthMask(false);gl.bindVertexArray(skyVao);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
      gl.useProgram(wall.p);gl.uniformMatrix4fv(wall.u.uM,false,M);gl.uniform3fv(wall.u.uEye,view.eye);gl.uniform3fv(wall.u.uLamp,lamp);gl.uniform3fv(wall.u.uSun,SUN);
      gl.uniform1f(wall.u.uLampSlab,lampSlab);gl.uniform2f(wall.u.uWall,model.length,model.height);gl.uniform2fv(wall.u.uTextC,textC);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,light);gl.uniform1i(wall.u.uLight,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,text);gl.uniform1i(wall.u.uText,1);
      gl.bindVertexArray(body.vao);gl.drawElements(gl.TRIANGLES,body.count,gl.UNSIGNED_INT,0);
      if(lampMesh){gl.bindVertexArray(lampMesh.vao);gl.drawElements(gl.TRIANGLES,lampMesh.count,gl.UNSIGNED_INT,0)}
      if(gv.length){gl.useProgram(glow.p);gl.uniformMatrix4fv(glow.u.uM,false,M);gl.uniform3fv(glow.u.uR,r);gl.uniform3fv(glow.u.uU,u);gl.uniform3fv(glow.u.uEye,view.eye);
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.bindVertexArray(glowVao);gl.drawArrays(gl.TRIANGLES,0,gv.length/5);gl.depthMask(true);gl.disable(gl.BLEND)}
      gl.bindVertexArray(null)},
    lost:()=>gl.isContextLost()};
}

export const TIMING={hold:1200,away:11000,closer:5000,move:1800};

// The elements are those React drew. model: wallModel(...), with at least one page.
export function wallScene({host,root,wrap,stage,canvas,list,info},model,{signal,lifecycle,doc,onView}){
  const view=doc.defaultView,field=heightField(model),renderer=createRenderer(canvas,model,field);
  stage.dataset.mode=renderer?'webgl2':'none';
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('wall',signal,()=>lifecycle?.active!==false);
  let narrow=false,legendOpen=false,cardShown=false,note=renderer?'':'この端末では壁を描けません。ページの一覧と原文への道は使えます。',index=firstLamp(model),lamp=lampOn(model.slabs[index]),from=null,moved=0,t=reduce.matches?1:0,goal=1,began=0,span=0,origin=0,raf=0,opened=false,request=0;
  const glyphCanvas=doc.createElement('canvas');glyphCanvas.width=glyphCanvas.height=1024;
  // The circle's words as a picture: one square cell per character, set in the reading face.
  // The words flow round the doorway and the cloth of the lamp's own slab, as an inscription does round an opening.
  function glyphs(text,slab=model.slabs[index],at=lamp){
    const g=glyphCanvas.getContext('2d'),S=1024,scale=S/(2*LAMP_RADIUS),cell=.318,chars=[...text];
    g.fillStyle='#000';g.fillRect(0,0,S,S);if(!chars.length)return null;
    g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='500 '+Math.round(cell*scale*.82)+'px '+(view.getComputedStyle(wrap).getPropertyValue('--vv-serif').trim()||'serif');
    // a short text sits in the middle of the circle, where the light is, not at its rim
    const all=circleRows(LAMP_RADIUS,cell);let skip=0;
    while(skip+1<all.length/2&&all.slice(skip+1,all.length-skip-1).reduce((sum,row)=>sum+row[1],0)>=chars.length)skip++;
    const d=slab?.door,c=slab?.cloth,holes=[];
    if(d)holes.push([d.x-Math.max(.3,d.ledge[0])-.15,d.y-.75,d.x+d.w+Math.max(.3,d.ledge[1])+.15,d.y+d.h+.8]);
    if(c)holes.push([c.x-.15,c.y-.2,c.x+c.w+.15,c.y+c.h+.2]);
    const hidden=(x,y)=>holes.some(h=>x>h[0]&&x<h[2]&&y>h[1]&&y<h[3]);
    let k=0;
    for(const [y,n] of all.slice(skip))for(let j=0;j<n&&k<chars.length;j++){if(hidden(at.u+(j-n/2+.5)*cell,at.v+at.eye+.1+y))continue;g.fillText(chars[k++],((j-n/2+.5)*cell+LAMP_RADIUS)*scale,(LAMP_RADIUS-y)*scale)}
    return glyphCanvas;
  }
  const viewAt=(i,at,time)=>camera(model,at,model.slabs[i],time,narrow);
  function current(time){
    const now=viewAt(index,lamp,t);
    if(!from)return now;
    const m=Math.min(1,(time-moved)/TIMING.move),e=m*m*(3-2*m);if(m>=1){from=null;return now}
    const mix=(a,b)=>a.map((value,k)=>value+(b[k]-value)*e);return {eye:mix(from.eye,now.eye),look:mix(from.look,now.look),focal:now.focal};
  }
  let shown=null;
  function paint(time=view.performance.now()){
    shown=current(time);stage.dataset.t=t.toFixed(3);stage.dataset.lamp=model.slabs[index].id;
    if(!renderer||renderer.lost())return;
    const box=stage.getBoundingClientRect(),ratio=Math.min(2,view.devicePixelRatio||1),W=Math.max(2,Math.round(box.width*ratio)),H=Math.max(2,Math.round(box.height*ratio));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    renderer.draw(shown);
  }
  // What React draws: which way the step goes, the legend, the card of the lamp's page, the note.
  const tell=()=>onView({far:goal>.5,legend:legendOpen,card:cardShown,index,note});
  const sayStep=tell;
  // The lamp moves to a slab: the circle shows that page's words, and the card names it.
  function choose(i,time=view.performance.now()){
    if(i<0||i>=model.slabs.length)return;
    const slab=model.slabs[i];if(shown&&i!==index){from=shown;moved=time}
    index=i;lamp=lampOn(slab);
    // said at once, not on the next painted frame: the lamp has moved even when no frame is drawn (a hidden tab, a slow machine)
    stage.dataset.lamp=slab.id;
    const fits=Math.min(READ,slab.chars),own=++request;
    renderer?.setLamp(i,lamp,glyphs(circleText(slab.title,[slab.excerpt],fits),slab,lamp));
    if(slab.body)readPage(slab.id,signal).then(page=>{if(own!==request||signal?.aborted||!Array.isArray(page?.lines))return;renderer?.setText(glyphs(circleText(slab.title,page.lines,fits),slab,lamp));paint()}).catch(()=>{});
    cardShown=true;tell();
    for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(Number(button.dataset.index)===i));
    run();
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!doc.hidden&&!host.closest('[hidden]');
  function frame(time){
    raf=0;if(!canMove())return;
    if(span){const m=Math.max(0,Math.min(1,(time-began)/span));t=origin+(goal-origin)*m;if(m>=1)span=0}
    paint(time);
    if(span||from)raf=frames.request(frame);
  }
  function run(){if(!raf&&canMove())raf=frames.request(frame)}
  function travel(to,ms,delay=0){
    goal=to;sayStep();
    if(reduce.matches){t=to;span=0;paint();return}
    origin=t;began=view.performance.now()+delay;span=Math.max(1,ms*Math.abs(to-t));run();
  }
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    paint();
  }
  const showLegend=open=>{legendOpen=open;cardShown=!open;tell()};
  stage.addEventListener('click',event=>{
    if(event.target.closest('.wall-card,.wall-legend'))return;
    if(legendOpen){showLegend(false);return}
    if(!shown)return;
    const box=stage.getBoundingClientRect(),px=(event.clientX-box.left)/box.width*2-1,py=1-(event.clientY-box.top)/box.height*2;
    const hit=pick(field,shown.eye,rayThrough(shown,px,py,box.width/box.height));
    if(hit>=0&&hit!==index)choose(hit);
  },{signal});
  list.addEventListener('click',event=>{const button=event.target.closest('button');if(button)choose(Number(button.dataset.index))},{signal});
  list.addEventListener('keydown',event=>{
    if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
    const buttons=[...list.querySelectorAll('button')],at=buttons.indexOf(root.activeElement),next=buttons[at+(event.key==='ArrowDown'?1:-1)];
    if(next){event.preventDefault();buttons[at].tabIndex=-1;next.tabIndex=0;next.focus()}
  },{signal});
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape'&&legendOpen){showLegend(false);info.focus()}},{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();note='描画が止まりました。ページを読み込み直すと戻ります。';tell()},{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{if(reduce.matches){from=null;t=goal;span=0;paint()}},{signal});
  doc.addEventListener('visibilitychange',run,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  sayStep();choose(index);compose();
  // The view opens close to the lamp's circle and steps back once, unless motion is reduced.
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  start(()=>{if(!opened&&!reduce.matches){opened=true;travel(1,TIMING.away,TIMING.hold)}else run()});
  return {step:()=>travel(goal>.5?0:1,goal>.5?TIMING.closer:TIMING.away),toggleLegend:()=>showLegend(!legendOpen)};
}
