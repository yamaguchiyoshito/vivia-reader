// 船: a small WebGL2 renderer for the sky of ships. One sun, the light of the sky, one shadow
// map round the place looked at, haze by distance and soft clouds that face the viewer.
// No library: the meshes come from model.js as flat arrays (STRIDE floats a vertex).
import {STRIDE,perspective,ortho,lookAt,multiply} from './model.js?v=airships2';

const COMMON=`#version 300 es
precision highp float;
vec3 toLin(vec3 c){return pow(c,vec3(2.2));}
vec3 toScreen(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c));}
vec3 fit(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return a/b;}
// A filmic curve, so that pale cloth in the sun keeps its tone instead of burning to white.
vec3 film(vec3 c){
  c*=1.05/.6;
  c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=fit(c);
  c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c;
  return clamp(c,0.,1.);
}`;
// How a sail moves in the wind, as a distance out of its own plane. Sails are surfaces 6 to 8
// (6 set fore and aft, 7 the same with battens, 8 square); qt is where on the sail: q from the
// fore edge aft (or along the yard), t from the foot to the head. T is time, s the ship's own phase.
// The wind is slow and never quite repeats. A sail is held at its yard and its boom. The head
// feels a gust first and the foot follows. Cloth fills as the wind rises; as it eases, a soft wave
// runs from the fore edge aft and dies. A sail on battens does not shake: each panel between two
// battens fills in its turn from the head down, and the whole sail leans a little about its mast.
const SWAY=`
vec2 sailQT(int k,vec2 uv){return k==8?vec2(uv.x/5.,uv.y):vec2(uv.y,k==7?uv.x/6.:uv.x);}
float gust(float x,float s){return .6*sin(x*.71+s)+.4*sin(x*.43+s*1.7);}
float sway(int k,vec2 qt,float T,float s){
  float q=clamp(qt.x,0.,1.),t=clamp(qt.y,0.,1.),pin=sin(3.14159*t);
  if(k==7){float n=floor(min(t*6.,5.)),p=fract(min(t*6.,5.999));
    return pin*(q-.38)*.45*gust(T-.6,s)+sin(3.14159*p)*sin(3.14159*q)*.6*(.55+.45*gust(T-.35*(5.-n),s));}
  float lag=T-.8*(1.-t),g=gust(lag,s),e=clamp((gust(lag-.3,s)-gust(lag+.3,s))/.4,0.,1.);e*=e;
  float across=sin(3.14159*(k==8?q:q*.9+.05));
  float run=k==8?sin(6.2832*(t*1.5+T*.45)+q*2.):sin(6.2832*(q*1.5-T*.45)+t*2.);
  return pin*across*g+pin*(k==8?across:.3+.7*q)*e*run*.45+smoothstep(.8,1.,k==8?abs(q*2.-1.):q)*pin*.06*sin(T*5.+t*11.+s)*(.5+.5*g);
}
// Where a point of a sail goes: out of its plane by sway, and, for a sail set fore and aft, a little
// along the ship as well, because cloth that fills draws its free edges in. Seen from abeam this is
// the part of the movement that shows in the outline.
vec3 billow(int k,vec2 uv,vec3 w){
  vec2 qt=sailQT(k,uv);float d=sway(k,qt,w.x,w.y)*w.z;
  if(k==8)return vec3(d,0.,0.);
  float t=clamp(qt.y,0.,1.);
  return vec3((qt.x-.4)*sin(3.14159*t)*gust(w.x-.8*(1.-t),w.y)*w.z*.9+smoothstep(.5,1.,qt.x)*d*.6,0.,d);
}`;
const MAIN_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec2 aUV;layout(location=3) in vec3 aCol;layout(location=4) in vec2 aKind;
uniform mat4 uVP,uModel,uLight;uniform vec3 uSway;
out vec3 vW,vN,vCol;out vec2 vUV;flat out vec2 vKind;out vec4 vL;`+SWAY+`
void main(){int k=int(aKind.x+.5);vec3 p=aPos;if(k>=6)p+=billow(k,aUV,uSway);vec4 w=uModel*vec4(p,1.);vW=w.xyz;vN=mat3(uModel)*aNor;vUV=aUV;vCol=aCol;vKind=aKind;vL=uLight*(w+vec4(normalize(vN)*.07,0.));gl_Position=uVP*w;}`;
const MAIN_FS=COMMON+`
precision highp sampler2DShadow;
in vec3 vW,vN,vCol;in vec2 vUV;flat in vec2 vKind;in vec4 vL;
uniform sampler2D uHull;uniform sampler2DShadow uShadow;
uniform vec4 uHullA,uHullB,uHullC,uLamp;uniform vec3 uEye,uSun;uniform float uFog,uSeed,uShade;uniform vec3 uSway;
out vec4 o;`+SWAY+`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  int k=int(vKind.x+.5);vec3 alb=vCol;
  // Cloth with letters dyed into it (6 a sail set fore and aft, 7 the same with battens, 8 a square
  // sail). The vertex colour says where the letters lie: their column in the picture, and how many
  // times the sail is wider and taller than they are. The picture holds what the dye leaves of the
  // cloth's own colour. Seen from behind the letters read backwards, as they do through cloth.
  vec3 dye=vec3(1.);float lift=0.;int sail=k;
  if(k>=6){
    lift=sway(k,sailQT(k,vUV),uSway.x,uSway.y)*uSway.z;
    vec2 qt=k==8?vec2(vUV.x/5.,vUV.y):vec2(vUV.y,k==7?vUV.x/6.:vUV.x);
    float qd=(qt.x-.5)*vCol.g+.5,lv=(qt.y-.5)*vCol.b+.5;
    vec4 c=texture(uHull,uHullC.xy+vec2(vCol.r+.1*(1.-clamp(qd,0.,1.)),1.-clamp(lv,0.,1.))*uHullC.zw);
    if(vCol.r>=0.&&qd>0.&&qd<1.&&lv>0.&&lv<1.)dye=mix(vec3(1.),c.rgb/max(c.a,.01),c.a);
    alb=vec3(.925,.906,.847);k=2;
  }
  if(k==1||k==4){vec4 r=k==1?uHullA:uHullB;alb=texture(uHull,r.xy+vec2(vUV.x,1.-vUV.y)*r.zw).rgb;}
  else if(k==2){
    // Cloth over ribs: each rib shows through as a soft darker band with a lighter flank; the
    // leading edge is bound darker; a few patches are sewn on.
    float f=fract(vUV.x),v=fract(vUV.y);
    // The battens of a battened sail are part of its cloth here, so that they move with it.
    if(sail==7){float bat=min(f,1.-f);alb=mix(vec3(.365,.435,.376),alb,smoothstep(.018,.034,bat));}
    alb=mix(alb,vec3(.275,.38,.298),.42*max(0.,1.-abs(f-.5)/.38));
    alb=mix(alb,vec3(1.),.2*max(0.,1.-abs(f-.88)/.2));
    alb=mix(alb,vec3(.208,.298,.239),.5*(1.-smoothstep(.045,.06,v)));
    alb=mix(alb,vec3(.208,.298,.239),.25*(1.-smoothstep(.006,.012,abs(v-.31))));
    vec2 g=vec2(vUV.x*.35,vUV.y*3.),c=floor(g),q=fract(g);float h=hash(c+uSeed);
    if(h>.86){vec2 lo=vec2(.12+.3*fract(h*7.),.18+.3*fract(h*13.)),hi=lo+vec2(.32,.36);
      if(all(greaterThan(q,lo))&&all(lessThan(q,hi)))alb=mix(vec3(.86,.84,.77),vec3(.725,.784,.682),fract(h*31.));
      else if(all(greaterThan(q,lo+.03))&&all(lessThan(q,hi+.05)))alb*=.86;}
  }else if(k==3){
    // Lapped planks: a shadow under each lap and a slightly different tone for each plank.
    float lap=fract(vUV.y),row=floor(vUV.y);
    alb*=(1.-.32*(1.-smoothstep(0.,.2,lap)))*(.93+.14*hash(vec2(row,floor(vUV.x*2.+3.*hash(vec2(row,uSeed))))));
  }
  alb*=dye;
  vec3 col;
  if(k==5)col=toLin(alb)*2.4;
  else{
    vec3 n=normalize(vN);
    // A moving sail is lit by its own slope: the height it has left its plane by tilts the normal.
    if(sail>=6){vec3 px=dFdx(vW),py=dFdy(vW),r1=cross(py,n),r2=cross(n,px);float det=dot(px,r1);
      n=normalize(abs(det)*n-sign(det)*(dFdx(lift)*r1+dFdy(lift)*r2)*sign(dot(n,mat3(1.)*(sail==8?vec3(1.,0.,0.):vec3(0.,0.,1.)))));}
    if(!gl_FrontFacing)n=-n;
    vec3 a=toLin(alb);
    float shade=1.;
    if(uShade>.5){vec3 p=vL.xyz/vL.w*.5+.5;
      if(all(greaterThan(p,vec3(0.)))&&all(lessThan(p,vec3(1.)))){
        vec2 t=1.2/vec2(textureSize(uShadow,0));p.z-=.0012;
        shade=.25*(texture(uShadow,vec3(p.xy+t*vec2(-.5,-.5),p.z))+texture(uShadow,vec3(p.xy+t*vec2(.5,-.5),p.z))+texture(uShadow,vec3(p.xy+t*vec2(-.5,.5),p.z))+texture(uShadow,vec3(p.xy+t*vec2(.5,.5),p.z)));}}
    vec3 sky=mix(vec3(.585,.665,.59),vec3(.79,.86,.79),.5+.5*n.y);
    col=a*(vec3(1.,.9,.72)*(3.1/3.14159)*max(dot(n,uSun),0.)*shade+sky*(1.7/3.14159))+vec3(.147,.133,.084)*vKind.y;
    if(uLamp.w>0.){vec3 l=uLamp.xyz-vW;float d=length(l),w=clamp(1.-pow(d/10.,4.),0.,1.);col+=a*vec3(1.,.87,.6)*(uLamp.w/3.14159)*max(dot(n,l/d),0.)*w*w/(d*d+.2);}
  }
  float dist=length(vW-uEye);
  col=mix(col,vec3(.76,.815,.74),1.-exp(-uFog*uFog*dist*dist));
  o=vec4(toScreen(film(col)),1.);
}`;
const DEPTH_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=2) in vec2 aUV;layout(location=4) in vec2 aKind;uniform mat4 uLight,uModel;uniform vec3 uSway;`+SWAY+`
void main(){int k=int(aKind.x+.5);vec3 p=aPos;if(k>=6)p+=billow(k,aUV,uSway);gl_Position=uLight*uModel*vec4(p,1.);}`;
const DEPTH_FS=`#version 300 es
precision highp float;void main(){}`;
const SKY_VS=`#version 300 es
out float vY;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vY=.5-.5*p.y;gl_Position=vec4(p,1.,1.);}`;
// The sky has no data: a pale band at eye level, deeper above and a little darker below.
const SKY_FS=`#version 300 es
precision highp float;in float vY;out vec4 o;
vec3 at(float y){
  vec3 a=vec3(.663,.753,.698),b=vec3(.776,.839,.784),c=vec3(.89,.918,.878),d=vec3(.945,.933,.898),e=vec3(.827,.863,.812),f=vec3(.702,.757,.694);
  return y<.3?mix(a,b,y/.3):y<.52?mix(b,c,(y-.3)/.22):y<.64?mix(c,d,(y-.52)/.12):y<.8?mix(d,e,(y-.64)/.16):mix(e,f,(y-.8)/.2);}
void main(){o=vec4(at(clamp(vY,0.,1.)),1.);}`;
const CLOUD_VS=`#version 300 es
layout(location=0) in vec2 aCorner;layout(location=1) in vec3 aAt;layout(location=2) in vec2 aSize;layout(location=3) in vec4 aTint;
uniform mat4 uVP;uniform vec3 uRight,uUp;uniform float uDrift;
out vec2 vUV;out vec4 vTint;
void main(){vec3 c=aAt;c.x=mod(c.x+uDrift+1100.,2200.)-1100.;vec3 w=c+uRight*aCorner.x*aSize.x*.5+uUp*aCorner.y*aSize.y*.5;
  vUV=aCorner*.5+.5;vTint=aTint;gl_Position=uVP*vec4(w,1.);}`;
const CLOUD_FS=COMMON+`
in vec2 vUV;in vec4 vTint;uniform sampler2D uCloud;out vec4 o;
void main(){float a=texture(uCloud,vec2((vTint.a+vUV.x)/5.,vUV.y)).a*.9;o=vec4(toScreen(film(toLin(vTint.rgb))),a);}`;

const SUN=[-60,90,50],SHADOW=2048;

export function createRenderer(canvas){
  let gl=null;
  try{gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'})}catch{}
  if(!gl)return null;
  const program=(vs,fs)=>{
    const p=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Ship shader: '+gl.getShaderInfoLog(s));
      gl.attachShader(p,s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('Ship program: '+gl.getProgramInfoLog(p));
    const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<n;i++){const name=gl.getActiveUniform(p,i).name;u[name]=gl.getUniformLocation(p,name)}
    return {p,u};
  };
  let main,depth,sky,cloud;
  try{main=program(MAIN_VS,MAIN_FS);depth=program(DEPTH_VS,DEPTH_FS);sky=program(SKY_VS,SKY_FS);cloud=program(CLOUD_VS,CLOUD_FS)}
  catch(error){console.warn(error);return null}
  const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE),aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  // The shadow map: depth seen from the sun, compared in the shader.
  const shadowTex=gl.createTexture(),shadowFbo=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SHADOW,SHADOW);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTex,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const empty=gl.createVertexArray();

  function mesh({vertices,indices}){
    const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer(),B=STRIDE*4;
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [loc,size,offset] of [[0,3,0],[1,3,3],[2,2,6],[3,3,8],[4,2,11]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,B,offset*4)}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);
    return {vao,count:indices.length,free(){gl.deleteVertexArray(vao);gl.deleteBuffer(vb);gl.deleteBuffer(ib)}};
  }
  function picture(source){
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return {tex,free(){gl.deleteTexture(tex)}};
  }
  let land=null,propeller=null,clouds=null;
  function setClouds(list,source){
    const quad=gl.createBuffer(),inst=gl.createBuffer(),vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,inst);
    for(const [loc,size,offset] of [[1,3,0],[2,2,3],[3,4,5]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,36,offset*4);gl.vertexAttribDivisor(loc,1)}
    gl.bindVertexArray(null);
    clouds={vao,inst,list,tex:picture(source).tex,key:''};
  }
  // Soft things are drawn far to near. The order is kept until the viewer turns.
  function orderClouds(eye,forward){
    const key=forward.map(v=>v.toFixed(2)).join();
    if(clouds.key===key)return;
    clouds.key=key;
    const far=c=>(c[0]-eye[0])*forward[0]+(c[1]-eye[1])*forward[1]+(c[2]-eye[2])*forward[2];
    const sorted=[...clouds.list].sort((a,b)=>far(b)-far(a)),data=new Float32Array(sorted.length*9);
    sorted.forEach((c,i)=>data.set(c,i*9));
    gl.bindBuffer(gl.ARRAY_BUFFER,clouds.inst);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
  }
  const IDENTITY=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],NONE=[0,0,0,0],NOSWAY=[0,0,0];
  // view: {eye,look,fov,fog,drift}. items: [{mesh,model,picture,a,b,seed,lamp,near,props:[model]}].
  function draw(view,items){
    const W=canvas.width,H=canvas.height;if(!W||!H)return;
    const {eye,look}=view,vp=multiply(perspective(view.fov,W/H,.5,3000),lookAt(eye,look));
    const sunDir=(()=>{const l=Math.hypot(...SUN);return SUN.map(v=>v/l)})();
    const light=multiply(ortho(-45,45,-40,40,10,260),lookAt([look[0]+SUN[0],look[1]+SUN[1],look[2]+SUN[2]],look));
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);
    // 1. what stands near the place looked at throws its shadow.
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFbo);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p);gl.uniformMatrix4fv(depth.u.uLight,false,light);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(2,4);
    for(const item of items){
      if(!item.near)continue;
      gl.uniformMatrix4fv(depth.u.uModel,false,item.model);gl.uniform3fv(depth.u.uSway,item.sway??NOSWAY);gl.bindVertexArray(item.mesh.vao);gl.drawElements(gl.TRIANGLES,item.mesh.count,gl.UNSIGNED_INT,0);
      if(propeller)for(const m of item.props??[]){gl.uniformMatrix4fv(depth.u.uModel,false,m);gl.bindVertexArray(propeller.vao);gl.drawElements(gl.TRIANGLES,propeller.count,gl.UNSIGNED_INT,0)}
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // 2. the sky, then everything solid.
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.depthMask(false);gl.useProgram(sky.p);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true);
    gl.useProgram(main.p);
    gl.uniformMatrix4fv(main.u.uVP,false,vp);gl.uniformMatrix4fv(main.u.uLight,false,light);
    gl.uniform3fv(main.u.uEye,eye);gl.uniform3fv(main.u.uSun,sunDir);gl.uniform1f(main.u.uFog,view.fog);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadowTex);gl.uniform1i(main.u.uShadow,1);
    gl.activeTexture(gl.TEXTURE0);gl.uniform1i(main.u.uHull,0);
    const one=(m,model,item)=>{
      gl.uniformMatrix4fv(main.u.uModel,false,model);
      gl.uniform4fv(main.u.uHullA,item?.a??NONE);gl.uniform4fv(main.u.uHullB,item?.b??NONE);gl.uniform4fv(main.u.uHullC,item?.c??NONE);gl.uniform4fv(main.u.uLamp,item?.lamp??NONE);
      gl.uniform3fv(main.u.uSway,item?.sway??NOSWAY);gl.uniform1f(main.u.uSeed,item?.seed??0);gl.uniform1f(main.u.uShade,item?.near?1:0);
      if(item?.picture)gl.bindTexture(gl.TEXTURE_2D,item.picture.tex);
      gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);
    };
    if(land)one(land,IDENTITY,null);
    for(const item of items){
      one(item.mesh,item.model,item);
      if(propeller)for(const m of item.props??[])one(propeller,m,{near:item.near,lamp:item.lamp});
    }
    // 3. the clouds over them.
    if(clouds){
      const f=[look[0]-eye[0],look[1]-eye[1],look[2]-eye[2]],l=Math.hypot(...f),forward=f.map(v=>v/l);
      const rl=Math.hypot(forward[2],forward[0])||1,right=[-forward[2]/rl,0,forward[0]/rl];
      const up=[right[1]*forward[2]-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]-right[1]*forward[0]];
      orderClouds(eye,forward);
      gl.useProgram(cloud.p);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
      gl.uniformMatrix4fv(cloud.u.uVP,false,vp);gl.uniform3fv(cloud.u.uRight,right);gl.uniform3fv(cloud.u.uUp,up);gl.uniform1f(cloud.u.uDrift,view.drift??0);
      gl.bindTexture(gl.TEXTURE_2D,clouds.tex);gl.uniform1i(cloud.u.uCloud,0);
      gl.bindVertexArray(clouds.vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,clouds.list.length);
      gl.disable(gl.BLEND);gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    return vp;
  }
  return {gl,limit,mesh,picture,draw,setClouds,
    setLand(data){land=mesh(data)},setPropeller(data){propeller=mesh(data)},
    lose(){gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
