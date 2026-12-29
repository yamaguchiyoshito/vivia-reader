// 泡沫: the picture. Every bubble is a thin film that gives light back where it lies along the
// line of sight; nothing is outlined. A bubble is drawn as a small square in which each pixel
// finds where its ray meets the film, front and back. Two bubbles that share a film lose the
// parts inside each other, and the film between them is the disc where they meet, a little
// brighter at its rim where the liquid gathers (DESIGN.md, 泡沫).
// WebGL 2; without it, plain discs of light on a 2D canvas.

export const GROUND='#101C16',PITCH=.709,FAR=480,LENS=1470/1440;
const VERT=`#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 a0;
layout(location=2) in vec4 a1;
layout(location=3) in vec4 a2;
uniform vec3 eye,fw,rt,up;uniform vec3 view;
out vec4 v0;out vec4 v1;out vec4 v2;
void main(){
 v0=a0;v1=a1;v2=a2;
 vec3 c=a0.xyz;if(a0.w>.5&&a0.w<1.5)c.z=-c.z;
 vec3 rel=c-eye;float zc=dot(rel,fw);
 float size=a0.w>1.5?a1.w:max(a1.x,a1.y);
 float pr=size/max(zc,1.)*view.z*1.12+2.;
 vec2 s=vec2(dot(rel,rt),dot(rel,up))/max(zc,1.)*view.z+corner*pr;
 gl_Position=zc<5.?vec4(2.,2.,2.,1.):vec4(s/(view.xy*.5),0.,1.);
}`;
const COMMON=`
const vec3 IVORY=vec3(.8811,.8587,.7896),MUTED=vec3(.4812,.5731,.4142),DEEP=vec3(.00226,.00776,.00456);
const vec3 KEY=vec3(-.4489,-.2494,.8581),FILL=vec3(.6001,.3501,.7202);
uniform vec3 eye,fw,rt,up;uniform vec3 view;
float env(vec3 R){
 float z=R.z,top=pow(clamp((z-.35)/.55,0.,1.),2.)*.9;
 float key=pow(clamp(dot(R,KEY),0.,1.),260.)*9.,fill=pow(clamp(dot(R,FILL),0.,1.),90.)*1.6;
 return (.035+.06*pow(1.-abs(z),2.))*(.35+.65*clamp(z*1.5+.6,0.,1.))+top+key+fill;
}
vec3 ray(){vec2 p=(gl_FragCoord.xy-view.xy*.5)/view.z;return normalize(fw+p.x*rt+p.y*up);}
vec3 tone(vec3 c){return pow(clamp(1.-exp(-c*2.2),0.,1.),vec3(1./2.2));}
`;
const FRAG=`#version 300 es
precision highp float;precision highp sampler2D;
in vec4 v0;in vec4 v1;in vec4 v2;
uniform sampler2D state,adj;uniform float direct;uniform int adjWide;
out vec4 color;
${COMMON}
void main(){
 vec3 d=ray();
 if(v0.w>1.5){
  // The film two bubbles share.
  vec3 nv=v1.xyz,cc=v0.xyz;float den=dot(d,nv);
  if(abs(den)<1e-4)discard;
  float tt=dot(cc-eye,nv)/den;vec3 p=eye+d*tt;float rr=length(p-cc)/v1.w;
  if(tt<=0.||rr>=1.||p.z<=0.)discard;
  vec3 nn=den>0.?-nv:nv;float ndv=clamp(-dot(nn,d),0.,1.),Fr=.03+.97*pow(1.-ndv,3.2);
  float lum=Fr*env(reflect(d,nn))*1.3,soft=clamp((1.-rr)/.08,0.,1.),border=pow(clamp((rr-.72)/.28,0.,1.),2.)*.10,g=v2.x;
  float al=clamp(Fr*.6+.05+border,0.,1.)*soft*min(g,1.);
  vec3 col=mix(MUTED,IVORY,clamp(lum,0.,1.))*(lum+.035+border)*soft*g;
  color=direct>.5?vec4(tone(col),al):vec4(col,al);return;
 }
 bool mirror=v0.w>.5;
 vec3 c=v0.xyz;if(mirror)c.z=-c.z;
 vec3 sc=vec3(v1.x,v1.x,v1.y),oc=(eye-c)/sc,ds=d/sc;
 float A=dot(ds,ds),b=dot(ds,oc),disc=b*b-A*(dot(oc,oc)-1.);
 if(disc<=0.)discard;
 float sq=sqrt(disc),edge=clamp(sq/sqrt(A)/(min(v1.x,v1.y)*.16),0.,1.);
 float g=v1.w*v2.z,k=g*(mirror?.2:1.);
 int start=int(v2.x+.5),count=int(v2.y+.5);
 vec3 sum=vec3(0.);float alpha=0.;
 for(int side=0;side<2;side++){
  bool back=side==0;
  float tt=(back?-b+sq:-b-sq)/A;
  vec3 p=eye+d*tt,n=normalize((p-c)/(sc*sc));
  bool keep=mirror?p.z<0.:p.z>0.;
  if(keep&&!mirror)for(int q=0;q<24;q++){
   if(q>=count)break;
   int at=start+q;vec4 link=texelFetch(adj,ivec2(at%adjWide,at/adjWide),0);
   if(link.y<.5)continue;
   int j=int(link.x+.5);vec4 other=texelFetch(state,ivec2(j,0),0);float oz=texelFetch(state,ivec2(j,1),0).x;
   vec3 e=(p-other.xyz)/vec3(other.w,other.w,oz);
   if(dot(e,e)<=1.){keep=false;break;}
  }
  if(!keep)continue;
  vec3 nn=back?-n:n;float ndv=clamp(-dot(nn,d),0.,1.),Fr=.03+.97*pow(1.-ndv,3.2);
  vec3 Rf=reflect(d,nn);if(mirror)Rf.z=-Rf.z;
  float lum=Fr*env(Rf)*(back?.5:1.)*1.5,a=clamp(Fr*.85+lum*.25,0.,1.);
  vec3 col=mix(MUTED,IVORY,clamp(lum,0.,1.))*lum;
  if(!back&&v1.z>0.){
   // The more films a page shares, the whiter it clouds.
   float lit=.25+.75*clamp(n.z*.8+.2*dot(n,KEY),0.,1.);
   col+=IVORY*v1.z*lit;a=clamp(a+v1.z*.8,0.,1.);
  }
  a*=edge*min(k,1.);col*=edge*k;
  sum=sum*(1.-a)+col;alpha=alpha+a-alpha*a;
 }
 if(alpha<=0.)discard;
 color=direct>.5?vec4(tone(sum),alpha):vec4(sum,alpha);
}`;
const FULL=`#version 300 es
layout(location=0) in vec2 corner;void main(){gl_Position=vec4(corner,0.,1.);}`;
const WATER=`#version 300 es
precision highp float;out vec4 color;uniform float direct;
${COMMON}
void main(){
 vec3 d=ray();float dz=d.z;vec3 col=DEEP*.5;
 if(dz<-1e-4){
  float t=-eye.z/dz,fr=.02+.98*pow(1.-abs(dz),5.),far=exp(-t/1500.);
  vec3 water=DEEP+fr*(.05+.5*clamp(-dz,0.,1.))*MUTED*.25;
  col=water*far+DEEP*.6*(1.-far);
 }
 color=vec4(direct>.5?tone(col):col,1.);
}`;
const SHOW=`#version 300 es
precision highp float;out vec4 color;uniform sampler2D lit;
vec3 tone(vec3 c){return pow(clamp(1.-exp(-c*2.2),0.,1.),vec3(1./2.2));}
void main(){color=vec4(tone(texelFetch(lit,ivec2(gl_FragCoord.xy),0).rgb),1.);}`;

// Where the eye is: it looks at a point of the pool from a turn around it, a height and a distance.
export function cameraFor({target,turn,distance,pitch=PITCH},width,height){
 const cp=Math.cos(pitch),sp=Math.sin(pitch),eye=[target[0]+Math.sin(turn)*cp*distance,target[1]-Math.cos(turn)*cp*distance,target[2]+sp*distance];
 const fw=[target[0]-eye[0],target[1]-eye[1],target[2]-eye[2]],fl=Math.hypot(...fw);fw[0]/=fl;fw[1]/=fl;fw[2]/=fl;
 const rt=[fw[1],-fw[0],0],rl=Math.hypot(rt[0],rt[1])||1;rt[0]/=rl;rt[1]/=rl;
 const up=[rt[1]*fw[2]-rt[2]*fw[1],rt[2]*fw[0]-rt[0]*fw[2],rt[0]*fw[1]-rt[1]*fw[0]];
 // A narrow stage sees the same width of the pool; a low one the same height.
 const lens=LENS*Math.min(width,height*1.6);
 return {eye,fw,rt,up,lens,width,height};
}
export function project(cam,x,y,z){
 const rx=x-cam.eye[0],ry=y-cam.eye[1],rz=z-cam.eye[2],zc=rx*cam.fw[0]+ry*cam.fw[1]+rz*cam.fw[2];
 if(zc<5)return null;
 return {x:cam.width/2+(rx*cam.rt[0]+ry*cam.rt[1]+rz*cam.rt[2])/zc*cam.lens,y:cam.height/2-(rx*cam.up[0]+ry*cam.up[1]+rz*cam.up[2])/zc*cam.lens,scale:cam.lens/zc,depth:zc};
}
// The bubble under a point of the stage: the one whose disc the point is deepest in, with a
// margin so that a small bubble can be pressed.
export function pick(cam,motion,model,px,py,margin=14){
 let best=-1,score=1;
 for(let i=0;i<model.n;i++){
  if(!motion.shown[i])continue;
  const p=project(cam,motion.at[i*3],motion.at[i*3+1],motion.at[i*3+2]);if(!p)continue;
  const reach=Math.max(motion.rx[i],motion.rz[i])*p.scale+margin,d=Math.hypot(p.x-px,p.y-py)/reach;
  if(d<score){score=d;best=i}
 }
 return best;
}

export function createPainter(canvas,model){
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,premultipliedAlpha:false,powerPreference:'high-performance'});
 return gl?glPainter(gl,canvas,model):flatPainter(canvas,model);
}
function compile(gl,vs,fs){
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('foam shader: '+gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('foam program: '+gl.getProgramInfoLog(program));
 const at={};for(const name of ['eye','fw','rt','up','view','state','adj','direct','adjWide','lit'])at[name]=gl.getUniformLocation(program,name);
 return {program,at};
}
function glPainter(gl,canvas,model){
 const {n,nb,via,edges}=model,film=compile(gl,VERT,FRAG),water=compile(gl,FULL,WATER),show=compile(gl,FULL,SHOW);
 const floats=!!gl.getExtension('EXT_color_buffer_float');
 const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const most=n*2+edges.length,data=new Float32Array(most*12),inst=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,inst);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,inst);
 for(let k=0;k<3;k++){gl.enableVertexAttribArray(1+k);gl.vertexAttribPointer(1+k,4,gl.FLOAT,false,48,k*16);gl.vertexAttribDivisor(1+k,1)}
 gl.bindVertexArray(null);
 // What a pixel needs of the other bubbles: where each is and its two radii, and whom it shares a film with.
 const texture=(unit)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);return t};
 const wide=Math.max(1,n),state=new Float32Array(wide*2*4),stateTex=texture(0);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,wide,2,0,gl.RGBA,gl.FLOAT,state);
 const starts=new Int32Array(n);let total=0;for(let i=0;i<n;i++){starts[i]=total;total+=nb[i].length}
 const adjWide=1024,adjHigh=Math.max(1,Math.ceil(total/adjWide)),adj=new Float32Array(adjWide*adjHigh*4),adjTex=texture(1);
 for(let i=0;i<n;i++)nb[i].forEach((j,k)=>{adj[(starts[i]+k)*4]=j});
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,adjWide,adjHigh,0,gl.RGBA,gl.FLOAT,adj);
 let target=null,lit=null,tw=0,th=0;
 function buffer(width,height){
  if(!floats)return null;
  if(target&&tw===width&&th===height)return target;
  if(lit)gl.deleteTexture(lit);if(target)gl.deleteFramebuffer(target);
  lit=texture(2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,width,height,0,gl.RGBA,gl.HALF_FLOAT,null);
  target=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,lit,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(target);target=null;return null}
  tw=width;th=height;return target;
 }
 const order=new Uint32Array(n+edges.length),depth=new Float32Array(n+edges.length);
 const look=(program,cam,ratio)=>{
  gl.useProgram(program.program);gl.uniform3fv(program.at.eye,cam.eye);gl.uniform3fv(program.at.fw,cam.fw);gl.uniform3fv(program.at.rt,cam.rt);gl.uniform3fv(program.at.up,cam.up);
  gl.uniform3f(program.at.view,cam.width*ratio,cam.height*ratio,cam.lens*ratio);
 };
 // motion: what the model wrote. dim: per bubble, how much of its light is kept (a chosen page keeps its own).
 function paint(cam,motion,ratio,dim){
  const width=canvas.width,height=canvas.height,{at,rx,rz,shown,milk,joined}=motion,fbo=buffer(width,height),direct=fbo?0:1;
  let count=0;
  for(let i=0;i<n;i++){
   state[i*4]=at[i*3];state[i*4+1]=at[i*3+1];state[i*4+2]=at[i*3+2];state[i*4+3]=rx[i];state[(wide+i)*4]=rz[i];
   if(!shown[i]||rx[i]<=0)continue;
   depth[count]=Math.hypot(at[i*3]-cam.eye[0],at[i*3+1]-cam.eye[1],at[i*3+2]-cam.eye[2]);order[count++]=i;
  }
  const bubbles=count;
  for(let i=0;i<n;i++)for(let k=0;k<nb[i].length;k++)adj[(starts[i]+k)*4+1]=joined[via[i][k]]&&shown[nb[i][k]]?1:0;
  // The disc where two joined bubbles meet.
  const discs=[];
  for(let e=0;e<edges.length;e++){
   if(!joined[e])continue;
   const [i,j]=edges[e];if(!shown[i]||!shown[j])continue;
   const dx=at[j*3]-at[i*3],dy=at[j*3+1]-at[i*3+1],dz=at[j*3+2]-at[i*3+2],dl=Math.hypot(dx,dy,dz),ri=Math.sqrt(rx[i]*rx[i]*.67+rz[i]*rz[i]*.33),rj=Math.sqrt(rx[j]*rx[j]*.67+rz[j]*rz[j]*.33);
   if(dl>=ri+rj||dl<1e-6)continue;
   const x=(dl*dl+ri*ri-rj*rj)/(2*dl),a2=ri*ri-x*x;if(a2<=.05)continue;
   const cx=at[i*3]+dx/dl*x,cy=at[i*3+1]+dy/dl*x,cz=at[i*3+2]+dz/dl*x;
   discs.push([cx,cy,cz,dx/dl,dy/dl,dz/dl,Math.sqrt(a2),.5*((dim?dim[i]:1)+(dim?dim[j]:1))]);
   depth[count]=Math.hypot(cx-cam.eye[0],cy-cam.eye[1],cz-cam.eye[2]);order[count]=n+discs.length-1;count++;
  }
  const sorted=Array.from({length:count},(_,k)=>k).sort((a,b)=>depth[b]-depth[a]);
  let w=0;
  const bubble=(i,kind)=>{data[w]=at[i*3];data[w+1]=at[i*3+1];data[w+2]=at[i*3+2];data[w+3]=kind;data[w+4]=rx[i];data[w+5]=rz[i];data[w+6]=milk[i];data[w+7]=1;data[w+8]=starts[i];data[w+9]=nb[i].length;data[w+10]=dim?dim[i]:1;data[w+11]=i;w+=12};
  // What the water gives back first, then the foam from the far side to the near.
  // A bubble too small to be seen in the water is not given back by it.
  for(const k of sorted)if(k<bubbles&&rx[order[k]]*cam.lens>depth[k]*3)bubble(order[k],1);
  for(const k of sorted){
   if(k<bubbles)bubble(order[k],0);
   else{const d=discs[order[k]-n];data[w]=d[0];data[w+1]=d[1];data[w+2]=d[2];data[w+3]=2;data[w+4]=d[3];data[w+5]=d[4];data[w+6]=d[5];data[w+7]=d[6];data[w+8]=d[7];data[w+9]=data[w+10]=data[w+11]=0;w+=12}
  }
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,stateTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,wide,2,gl.RGBA,gl.FLOAT,state);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,adjTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,adjWide,adjHigh,gl.RGBA,gl.FLOAT,adj);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,width,height);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.bindVertexArray(vao);
  look(water,cam,ratio);gl.uniform1f(water.at.direct,direct);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.bindBuffer(gl.ARRAY_BUFFER,inst);gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,w));
  look(film,cam,ratio);gl.uniform1i(film.at.state,0);gl.uniform1i(film.at.adj,1);gl.uniform1i(film.at.adjWide,adjWide);gl.uniform1f(film.at.direct,direct);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,w/12);
  gl.disable(gl.BLEND);
  if(fbo){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(show.program);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,lit);gl.uniform1i(show.at.lit,2);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  gl.bindVertexArray(null);
  return {bubbles,films:discs.length};
 }
 return {kind:floats?'webgl2':'webgl2-direct',paint,lose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
// Without WebGL: each bubble a soft disc of light, far ones first.
function flatPainter(canvas,model){
 const ctx=canvas.getContext('2d');
 function paint(cam,motion,ratio,dim){
  const {at,rx,rz,shown,milk}=motion,list=[];
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=GROUND;ctx.fillRect(0,0,cam.width,cam.height);
  for(let i=0;i<model.n;i++){if(!shown[i])continue;const p=project(cam,at[i*3],at[i*3+1],at[i*3+2]);if(p)list.push([p.depth,p.x,p.y,Math.max(rx[i],rz[i])*p.scale,(.5+milk[i]*2)*(dim?dim[i]:1)])}
  list.sort((a,b)=>b[0]-a[0]);
  for(const [,x,y,r,light] of list){
   if(r<.3)continue;
   const g=ctx.createRadialGradient(x,y,r*.55,x,y,r);g.addColorStop(0,'rgba(185,200,174,'+(.05*light).toFixed(3)+')');g.addColorStop(.86,'rgba(241,238,229,'+Math.min(.8,.42*light).toFixed(3)+')');g.addColorStop(1,'rgba(241,238,229,0)');
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  return {bubbles:list.length,films:0};
 }
 return {kind:'2d',paint,lose(){}};
}
