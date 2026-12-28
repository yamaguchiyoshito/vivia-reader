// 重 (prototype): a town where weight comes from being pointed at (DESIGN.md, 重).
// model.js reads the records and places the houses, city.js builds the shapes, and this module
// draws them with WebGL2 and moves the viewer. The houses are built once. Only the roped houses
// move, a little, in the shader; with reduced motion a frame is drawn only when the standing place
// or the choice changes.
// No line is drawn: a rope is a thin solid with a lit and a shaded side, a shadow is a soft patch.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {layoutCity,headline,sentence,restPose,streetPose,leePose,nearPose,footPose,orbitPose,dollyPose,rayPoint,travelTime,approachPose,openingPose,movePose,OPENING} from './model.js?v=weight2';
import {buildCity,SUN} from './city.js?v=weight2';
import {grimePicture,windowPicture,groundPicture} from './pictures.js?v=weight2';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const colour=hex=>[1,3,5].map(i=>lin(parseInt(hex.slice(i,i+2),16)/255));
// vivia greens and cream. HAZE is the air; the sky deepens a little overhead.
const HAZE=colour('#E7EBDF'),ZENITH=colour('#BFD2C6'),SKY_LIGHT=colour('#F4F6EE'),GROUND_LIGHT=colour('#B9C8B4'),SUN_LIGHT=colour('#FFF9EA');
const ROPE=colour('#8E9F93'),ROPE_CHOSEN=colour('#3F5549');

const ENCODE='vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));}';
const SOLID_VS=`#version 300 es
in vec3 aPos;in vec3 aNor;in vec3 aCol;in vec2 aUv;in vec3 aSway;
uniform mat4 uVP,uView,uSun;uniform vec3 uWind;uniform float uTime;
out vec3 vNor,vCol;out vec2 vUv;out float vDepth;out vec4 vSun;
// A roped house floats: it is not held taut. It wanders slowly downwind and back, across the wind and a
// little up and down, by sums of slow waves that never fall into step, at its own pace and by its own
// amount (some hardly move), slower on a longer rope; and the air comes in passing swells, so that
// neighbours do not move as one. The house moves whole. The rope follows less the nearer the roof it is
// tied to, and its belly fills as the house sinks and empties as it rises.
// aSway: [that roof's height, how far above it the rope ends, rope length + the house's own number].
vec3 drift(vec3 at){
  float own=fract(aSway.z)*6.2832,t=uTime/(1.+.045*floor(aSway.z));
  float u=clamp((at.y-aSway.x)/aSway.y,0.,1.),follow=u*u*(1.6-.6*u);
  float swell=.45+.55*sin(at.x*.021+at.z*.013-uTime*.19+own*.3);
  float amount=aSway.y*(.006+.034*fract(own*7.31))*swell;
  float along=(sin(t*.41+own)+.6*sin(t*.173+own*2.3)+.3*sin(t*.89+own*4.1))/1.9;
  float across=(sin(t*.29+own*3.1)+.5*sin(t*.127+own*5.3))/1.5;
  float rise=(sin(t*.23+own*1.3)+.4*sin(t*.53+own*2.9))/1.4;
  vec3 side=vec3(-uWind.z,0.,uWind.x);
  return (uWind*along+side*across*.8+vec3(0.,.4,0.)*rise)*amount*follow-uWind*4.*u*(1.-u)*amount*rise*.9;
}
void main(){vec4 p=vec4(aPos,1.);if(aSway.y>0.)p.xyz+=drift(aPos);gl_Position=uVP*p;vDepth=-(uView*p).z;vSun=uSun*p;vNor=aNor;vCol=aCol;vUv=aUv;}`;
// Light from the sky and the ground on every face, and one sun. Only the ground and the town take
// the town's shadow; a floating house drops a soft patch instead (the patch program below).
const SOLID_FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vNor,vCol;in vec2 vUv;in float vDepth;in vec4 vSun;
uniform sampler2D uMap;uniform sampler2DShadow uShadow;
uniform vec3 uSunDir,uSkyLight,uGroundLight,uSunLight,uHaze;uniform float uDensity,uShaded;
out vec4 o;${ENCODE}
void main(){vec3 n=normalize(vNor);float lit=1.;
  if(uShaded>.5){vec3 s=vSun.xyz/vSun.w*.5+.5;
    if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){lit=0.;float e=1.4/2048.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)lit+=texture(uShadow,vec3(s.xy+vec2(float(i),float(j))*e,s.z-.0016));lit/=9.;}}
  vec3 light=mix(uGroundLight,uSkyLight,.5*n.y+.5)*1.3+uSunLight*2.5*max(dot(n,uSunDir),0.)*lit;
  vec3 c=vCol*texture(uMap,vUv).rgb*light*.3183;
  c=mix(c,uHaze,1.-exp(-uDensity*uDensity*vDepth*vDepth));o=vec4(enc(c),1.);}`;
const DEPTH_VS=`#version 300 es
in vec3 aPos;uniform mat4 uSun;void main(){gl_Position=uSun*vec4(aPos,1.);}`;
const DEPTH_FS=`#version 300 es
precision highp float;void main(){}`;
const SKY_VS=`#version 300 es
in vec2 aPos;uniform vec3 uRight,uUp,uFront;out vec3 vRay;
void main(){vRay=uFront+uRight*aPos.x+uUp*aPos.y;gl_Position=vec4(aPos,1.,1.);}`;
const SKY_FS=`#version 300 es
precision highp float;in vec3 vRay;uniform vec3 uHaze,uZenith;uniform float uVeil;out vec4 o;${ENCODE}
void main(){float h=clamp(normalize(vRay).y,0.,1.);o=uVeil>0.?vec4(enc(uHaze),uVeil):vec4(enc(mix(uHaze,uZenith,pow(h,.9))),1.);}`;
const PATCH_VS=`#version 300 es
in vec3 aPos;in vec2 aUv;in vec2 aSoft;uniform mat4 uVP,uView;out vec2 vUv,vSoft;out float vDepth;
void main(){vec4 p=vec4(aPos,1.);gl_Position=uVP*p;vDepth=-(uView*p).z;vUv=aUv;vSoft=aSoft;}`;
const PATCH_FS=`#version 300 es
precision highp float;in vec2 vUv,vSoft;in float vDepth;uniform float uDensity;out vec4 o;
void main(){vec2 d=abs(vUv)-vec2(1.-vSoft.y);float sd=length(max(d,0.))+min(max(d.x,d.y),0.);
  o=vec4(.20,.30,.25,(1.-smoothstep(-vSoft.y*.9,vSoft.y,sd))*vSoft.x*exp(-uDensity*uDensity*vDepth*vDepth*1.6));}`;

// Column-major 4x4, as WebGL reads them.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function lookAt(eye,at){
  const f=unit(sub(at,eye)),r=unit(cross(f,[0,1,0])),u=cross(r,f);
  return {matrix:[r[0],u[0],-f[0],0, r[1],u[1],-f[1],0, r[2],u[2],-f[2],0, -dot(r,eye),-dot(u,eye),dot(f,eye),1],right:r,up:u,front:f};
}
const perspective=(fov,aspect,near,far)=>{const t=1/Math.tan(fov*Math.PI/360);return [t/aspect,0,0,0, 0,t,0,0, 0,0,(far+near)/(near-far),-1, 0,0,2*far*near/(near-far),0]};
const orthographic=(l,r,b,t,n,f)=>[2/(r-l),0,0,0, 0,2/(t-b),0,0, 0,0,-2/(f-n),0, -(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1];
const multiply=(a,b)=>{const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};

const css=`
:host{display:block;color:inherit}
.weight{position:relative}
/* View head: the tab names the view; the view shows one quiet row, a sentence and icons. */
.weight-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.weight-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.weight-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.weight-head button{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.weight-head button:last-child{margin-right:-8px}
.weight-head button[aria-pressed=true]{background:color-mix(in srgb,currentColor 12%,transparent)}
.weight-head svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.weight-stage:focus{outline:none}
.weight-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#E7EBDF;touch-action:pan-y;cursor:grab}
.weight-stage.over{cursor:pointer}
.weight-stage.held{cursor:grabbing}
.weight.narrow .weight-stage{aspect-ratio:390/700}
.weight-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.weight-stage>p{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:24px;font-size:13px;color:#263D30;text-align:center}
/* The most pointed-at pages are buttons for a keyboard and a screen reader. The stage itself takes the pointer. */
.weight-pages{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.weight-pages button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.weight-pages button:focus-visible,.weight-card a:focus-visible,.weight-card button:focus-visible,.weight-head button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.weight-card{position:absolute;z-index:2;width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(245,245,237,.95);color:#192822}
.weight-card[hidden],.weight-legend[hidden],.weight-tip[hidden]{display:none}
.weight.narrow .weight-card{left:12px;right:12px;bottom:72px;width:auto}
.weight-card button.weight-along{position:static;display:inline-block;width:auto;height:auto;min-height:24px;margin:4px 14px 0 0;border-radius:0;font:inherit;font-size:12px;line-height:24px;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.weight-places{position:absolute;z-index:2;left:12px;bottom:12px;display:flex;gap:4px;margin:0;padding:4px;border-radius:10px;background:rgba(245,245,237,.92)}
.weight-places button{width:60px;height:44px;padding:0;border:0;border-radius:7px;background:#C5CFC0 center/cover no-repeat;opacity:.66;cursor:pointer}
.weight-places button[aria-pressed=true]{opacity:1}
.weight-places button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.weight.narrow .weight-places button{width:52px}
.weight-tip{position:absolute;z-index:1;pointer-events:none;max-width:min(280px,calc(100% - 24px));margin:0;padding:3px 9px;border-radius:7px;background:rgba(25,40,34,.9);color:#F1EEE5;font:500 13px/1.5 var(--vv-serif,serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.weight-card b{display:block;font:500 17px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.weight-card p{margin:5px 0 0;font-size:12px;line-height:1.7;color:#3D5148;font-variant-numeric:tabular-nums}
.weight-card a{display:inline-block;min-height:24px;margin-top:4px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.weight-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.weight-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.weight-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(390px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.weight-legend dt{font-weight:600;white-space:nowrap}
.weight-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.weight-pages button:focus-visible,.weight-head button:focus-visible{outline-color:Highlight}}
`;
const MOVE=2600,LISTED=24;

function program(gl,vs,fs){
  const make=(type,text)=>{const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'shader');return s};
  const p=gl.createProgram();gl.attachShader(p,make(gl.VERTEX_SHADER,vs));gl.attachShader(p,make(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'program');
  const at={},un={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i++){const a=gl.getActiveAttrib(p,i);at[a.name]=gl.getAttribLocation(p,a.name)}
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const u=gl.getActiveUniform(p,i);un[u.name]=gl.getUniformLocation(p,u.name)}
  return {p,at,un};
}

// Everything that touches WebGL. Returns {draw(pose, chosen), size(), triangles} or throws.
function renderer(gl,doc,city){
  const solid=program(gl,SOLID_VS,SOLID_FS),depth=program(gl,DEPTH_VS,DEPTH_FS),sky=program(gl,SKY_VS,SKY_FS),patch=program(gl,PATCH_VS,PATCH_FS);
  const buffer=(data,target=gl.ARRAY_BUFFER,usage=gl.STATIC_DRAW)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,usage);return b};
  const picture=(source,repeat)=>{
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,side,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return t;
  };
  const white=doc.createElement('canvas');white.width=white.height=2;const ink=white.getContext('2d');ink.fillStyle='#fff';ink.fillRect(0,0,2,2);
  const maps={grime:picture(grimePicture(doc),true),windows:picture(windowPicture(doc),false),ground:picture(groundPicture(doc),true),white:picture(white,true)};
  // A solid: four attribute arrays in one vertex array object.
  const solidOf=mesh=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    for(const [name,data,size] of [['aPos',mesh.position,3],['aNor',mesh.normal,3],['aCol',mesh.color,3],['aUv',mesh.uv,2]]){
      buffer(data);gl.enableVertexAttribArray(solid.at[name]);gl.vertexAttribPointer(solid.at[name],size,gl.FLOAT,false,0,0);
    }
    if(mesh.sway){buffer(mesh.sway);gl.enableVertexAttribArray(solid.at.aSway);gl.vertexAttribPointer(solid.at.aSway,3,gl.FLOAT,false,0,0)}
    return {vao,first:mesh.first,count:mesh.count};
  };
  const meshes={};
  for(const [name,mesh] of Object.entries(city.meshes))meshes[name]=solidOf(mesh);
  const far=2000,plain=solidOf({first:6,count:6,position:new Float32Array([-far,0,far, far,0,far, far,0,-far, -far,0,far, far,0,-far, -far,0,-far]),
    normal:new Float32Array([0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0]),color:new Float32Array(18).fill(1),uv:new Float32Array([0,0,9,0,9,9,0,0,9,9,0,9])});
  // Ropes share the solid program: one colour, no picture.
  const ropeOf=(arrays,usage)=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const position=buffer(arrays.position,gl.ARRAY_BUFFER,usage);gl.enableVertexAttribArray(solid.at.aPos);gl.vertexAttribPointer(solid.at.aPos,3,gl.FLOAT,false,0,0);
    const normal=buffer(arrays.normal,gl.ARRAY_BUFFER,usage);gl.enableVertexAttribArray(solid.at.aNor);gl.vertexAttribPointer(solid.at.aNor,3,gl.FLOAT,false,0,0);
    const sway=buffer(arrays.sway,gl.ARRAY_BUFFER,usage);gl.enableVertexAttribArray(solid.at.aSway);gl.vertexAttribPointer(solid.at.aSway,3,gl.FLOAT,false,0,0);
    const index=buffer(arrays.index,gl.ELEMENT_ARRAY_BUFFER,usage);
    return {vao,position,normal,sway,index,count:arrays.index.length};
  };
  const ropes=ropeOf(city.ropes,gl.STATIC_DRAW);
  let chosenRopes=null;
  const patches=gl.createVertexArray();gl.bindVertexArray(patches);
  for(const [name,data,size] of [['aPos',city.shadows.position,3],['aUv',city.shadows.uv,2],['aSoft',city.shadows.soft,2]]){
    buffer(data);gl.enableVertexAttribArray(patch.at[name]);gl.vertexAttribPointer(patch.at[name],size,gl.FLOAT,false,0,0);
  }
  const screen=gl.createVertexArray();gl.bindVertexArray(screen);
  buffer(new Float32Array([-1,-1,3,-1,-1,3]));gl.enableVertexAttribArray(sky.at.aPos);gl.vertexAttribPointer(sky.at.aPos,2,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);

  // The town's shadow, from the one sun, drawn once: the town does not move.
  const sunView=lookAt(SUN,[0,0,0]).matrix,sunMatrix=multiply(orthographic(-110,110,-90,90,10,520),sunView),sunDir=unit(SUN);
  const shadow=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,shadow);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,2048,2048,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  const frame=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  gl.viewport(0,0,2048,2048);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);
  gl.useProgram(depth.p);gl.uniformMatrix4fv(depth.un.uSun,false,sunMatrix);
  gl.bindVertexArray(meshes.town.vao);gl.drawArrays(gl.TRIANGLES,0,meshes.town.count);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);

  let triangles=0;
  const bind=(unit,texture)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture)};
  function draw(pose,width,height,chosen,time=0){
    const view=lookAt(pose.eye,pose.at),vp=multiply(perspective(pose.fov,width/height,.5,8000),view.matrix),tan=Math.tan(pose.fov*Math.PI/360);
    triangles=0;
    gl.viewport(0,0,width,height);gl.clearColor(0,0,0,1);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const backdrop=veil=>{
      gl.useProgram(sky.p);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
      gl.uniform3fv(sky.un.uRight,view.right.map(v=>v*tan*width/height));gl.uniform3fv(sky.un.uUp,view.up.map(v=>v*tan));gl.uniform3fv(sky.un.uFront,view.front);
      gl.uniform3fv(sky.un.uHaze,HAZE);gl.uniform3fv(sky.un.uZenith,ZENITH);gl.uniform1f(sky.un.uVeil,veil);
      gl.bindVertexArray(screen);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    };
    backdrop(0);
    gl.useProgram(solid.p);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
    gl.uniformMatrix4fv(solid.un.uVP,false,vp);gl.uniformMatrix4fv(solid.un.uView,false,view.matrix);gl.uniformMatrix4fv(solid.un.uSun,false,sunMatrix);
    gl.uniform3fv(solid.un.uSunDir,sunDir);gl.uniform3fv(solid.un.uSkyLight,SKY_LIGHT);gl.uniform3fv(solid.un.uGroundLight,GROUND_LIGHT);
    gl.uniform3fv(solid.un.uSunLight,SUN_LIGHT);gl.uniform3fv(solid.un.uHaze,HAZE);gl.uniform1f(solid.un.uDensity,pose.haze);
    gl.uniform3f(solid.un.uWind,.9982,0,-.0599);gl.uniform1f(solid.un.uTime,time);gl.uniform1i(solid.un.uMap,0);gl.uniform1i(solid.un.uShadow,1);bind(1,shadow);
    const pieces=(mesh,first,count,map,shaded)=>{
      if(!count)return;
      gl.uniform1f(solid.un.uShaded,shaded?1:0);bind(0,map);gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,first,count);triangles+=count/3;
    };
    const whole=(mesh,shaded)=>{pieces(mesh,0,mesh.first,maps.grime,shaded);pieces(mesh,mesh.first,mesh.count-mesh.first,maps.windows,shaded)};
    const strands=(set,tone)=>{
      if(!set||!set.count)return;
      gl.uniform1f(solid.un.uShaded,0);bind(0,maps.white);gl.bindVertexArray(set.vao);
      gl.vertexAttrib3fv(solid.at.aCol,tone);gl.vertexAttrib2f(solid.at.aUv,0,0);
      gl.drawElements(gl.TRIANGLES,set.count,gl.UNSIGNED_INT,0);triangles+=set.count/3;
    };
    pieces(plain,0,6,maps.ground,true);
    whole(meshes.town,true);whole(meshes.moored,false);whole(meshes.drift,false);
    strands(ropes,ROPE);
    gl.useProgram(patch.p);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-2,-2);
    gl.uniformMatrix4fv(patch.un.uVP,false,vp);gl.uniformMatrix4fv(patch.un.uView,false,view.matrix);gl.uniform1f(patch.un.uDensity,pose.haze);
    gl.bindVertexArray(patches);gl.drawArrays(gl.TRIANGLES,0,city.shadows.position.length/3);
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.depthMask(true);
    // The chosen house is not made darker: the rest draws back into the air, and it is drawn again over it.
    if(chosen){
      backdrop(.36);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(solid.p);gl.enable(gl.CULL_FACE);
      for(const part of chosen.parts){
        const mesh=meshes[part.mesh];
        pieces(mesh,part.first,part.count,maps.grime,false);pieces(mesh,mesh.first+part.windowFirst*6,part.windowCount*6,maps.windows,false);
      }
      strands(chosenRopes,ROPE_CHOSEN);
    }
    gl.disable(gl.BLEND);gl.bindVertexArray(null);
    return vp;
  }
  function choose(set){
    if(chosenRopes){gl.deleteBuffer(chosenRopes.position);gl.deleteBuffer(chosenRopes.normal);gl.deleteBuffer(chosenRopes.sway);gl.deleteBuffer(chosenRopes.index);gl.deleteVertexArray(chosenRopes.vao);chosenRopes=null}
    if(set&&set.ropes.index.length)chosenRopes=ropeOf(set.ropes,gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
  }
  return {draw,choose,get triangles(){return triangles}};
}

// model: weightModel(railway, shelf, figures). With no page the plain is drawn empty and the head says so.
export function mountWeight(panel,model,{signal,lifecycle}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-weight';host.setAttribute('aria-label','重力');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','weight'),head=el('header','weight-head'),total=el('p','',headline(model));
  const info=el('button','weight-info'),places=el('div','weight-places'),tip=el('div','weight-tip');
  const stage=el('div','weight-stage'),canvas=el('canvas'),list=el('ul','weight-pages'),card=el('div','weight-card'),legend=el('dl','weight-legend');
  stage.tabIndex=-1;canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');
  // Where to stand: three small pictures of the view itself, within reach of the thumb.
  const PLACES=[['rest','全体を見る'],['street','通りに立って見上げる'],['lee','風下から街を振り返る']];
  places.setAttribute('role','group');places.setAttribute('aria-label','立つ場所');tip.hidden=true;tip.setAttribute('aria-hidden','true');
  const stands=PLACES.map(([name,label])=>{const b=el('button');b.type='button';b.dataset.place=name;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(name==='rest'));places.append(b);return b});
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  stage.append(canvas,list,tip,card,places,legend);head.append(el('h2','','重力'),total,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'重力',doc});

  // On a narrow view the far houses are smaller still, so more of them are built as one mass.
  const small=panel.getBoundingClientRect().width>0&&panel.getBoundingClientRect().width<620;
  const {street}=layoutCity(model),city=buildCity(model,small?{far:3,tiny:6}:{});
  legend.replaceChildren(...[
    ['地に着いた家','ほかのページから指されているページです。指された数が多いほど大きい。'],
    ['綱の先の家','ほかのページを指していて、まだどこからも指されていないページです。綱の先が、指している相手。綱の長さは、作ってからの日数です（指した日は記録にありません）。'],
    ['離れていく家','どこも指さず、どこからも指されていないページです。作ってからの日数ぶん、風下へ昇ります。同じ日のページは群れになります。'],
    ['綱の数','綱は一軒に一本だけ見せています。二つ以上を指す家の残り '+model.hidden+' 本は、その家か相手を選ぶと張られます。'],
    ['家の形','継ぎ足しは指しているページの数。屋根、色、窓は作った日ごとの手。大きさは書き出しの長さ。'],
    ['景色','街の並び、通り、束の開き方、綱のたわみ、床下、土、空、霞、影は景色で、データではありません。'],
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  // The pages most pointed at, as buttons.
  const listed=city.houses.filter(one=>one.house.kind==='ground').sort((a,b)=>b.house.w-a.house.w).slice(0,LISTED);
  list.replaceChildren(...listed.map((one,i)=>{
    const item=el('li'),button=el('button','',one.house.title+'。'+sentence(model,one.house));
    button.type='button';button.dataset.index=String(i);button.setAttribute('aria-pressed','false');item.append(button);return item}));
  const buttons=[...list.querySelectorAll('button')];

  let scene=null;
  try{
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true});
    if(!gl)throw new Error('webgl2');
    scene=renderer(gl,doc,city);
  }catch(error){
    stage.replaceChildren(el('p','','この端末では、この景色を描けませんでした。'));
    view.console?.warn?.('weight: '+error.message);
    return;
  }
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('weight',signal,()=>lifecycle?.active!==false);
  // place: 'rest' (the whole plume), 'street' (in the town, looking up), 'lee' (far downwind, looking
  // back) or 'free' (where the viewer went by pressing a house, looking round or coming nearer).
  let place='rest',narrow=null,pose=null,from=null,goal=null,began=0,span=0,opening=false,opened=false,raf=0,chosen=null,vp=null,size={w:0,h:0};
  const stand=name=>name==='street'?streetPose(street):name==='lee'?leePose(narrow):restPose(narrow);
  const target=()=>place==='free'&&pose?pose:stand(place);
  const mark=()=>stands.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.place===place)));
  const entry=new Map(city.houses.map(one=>[one.house.id,one]));
  let near=false,pictured=null;
  const project=p=>{
    const x=vp[0]*p[0]+vp[4]*p[1]+vp[8]*p[2]+vp[12],y=vp[1]*p[0]+vp[5]*p[1]+vp[9]*p[2]+vp[13],w=vp[3]*p[0]+vp[7]*p[1]+vp[11]*p[2]+vp[15];
    return w<=.5?null:{x:(x/w+1)/2*size.w,y:(1-y/w)/2*size.h,w};
  };
  // The air: seconds since the view was shown. With reduced motion it stays at 0 and nothing sways.
  const born=view.performance.now(),air=()=>reduce.matches?0:(view.performance.now()-born)/1000;
  function paint(swayOnly=false){
    const box=stage.getBoundingClientRect();if(!box.width||!box.height||!pose)return;
    const ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(box.height*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    size={w:box.width,h:box.height};
    vp=scene.draw(pose,width,height,chosen&&!opening?chosen.set:null,air());
    if(swayOnly)return;
    canvas.dataset.place=opening?'opening':raf?'moving':place;canvas.dataset.triangles=String(Math.round(scene.triangles));canvas.dataset.eye=pose.eye.map(v=>v.toFixed(2)).join(',');
    listed.forEach((one,i)=>{
      const spot=project(one.centre),on=spot&&spot.x>=0&&spot.x<=box.width&&spot.y>=0&&spot.y<=box.height;
      buttons[i].style.cssText=on?'left:'+spot.x.toFixed(1)+'px;top:'+spot.y.toFixed(1)+'px':'left:50%;top:50%';
      buttons[i].setAttribute('aria-pressed',String(chosen?.one===one));
    });
  }
  // The three pictures are the three views, drawn small once the view has come to rest.
  function picture(){
    if(pictured===narrow)return;pictured=narrow;
    for(const b of stands){canvas.width=240;canvas.height=176;scene.draw(stand(b.dataset.place),240,176,null,0);b.style.backgroundImage='url('+canvas.toDataURL('image/jpeg',.82)+')'}
  }
  function settle(){raf=0;opening=false;near=false;pose=goal;picture();paint();say();breathe()}
  // While nothing else moves, the roped houses sway: at most 30 frames a second, and not at all with
  // reduced motion or while the view is not shown.
  let breath=0,last=0;
  function sway(time){
    breath=0;if(raf||reduce.matches||signal?.aborted)return;
    if(time-last>=32){last=time;paint(true)}
    breath=frames.request(sway);
  }
  function breathe(){if(!breath&&!raf&&!reduce.matches&&lifecycle?.active!==false&&!doc.hidden)breath=frames.request(sway)}
  function frame(time){
    const passed=time-began;
    if(opening)pose=openingPose(passed/1000,narrow);else pose=(near?approachPose:movePose)(from,goal,passed/span);
    paint();
    if(passed<span&&!signal?.aborted)raf=frames.request(frame);else settle();
  }
  // Go to the standing place. With reduced motion, or while the view is not shown, at once.
  function go(withOpening=false,to=null){
    frames.cancel(raf);raf=0;goal=to||target();tip.hidden=true;
    if(reduce.matches||lifecycle?.active===false||doc.hidden||!pose&&!withOpening){settle();return}
    opening=withOpening;near=Boolean(to);from=pose;span=opening?OPENING*1000:to?travelTime(pose,goal):MOVE;began=view.performance.now();
    card.hidden=true;raf=frames.request(frame);
  }
  const free=()=>{if(place!=='free'){place='free';mark()}};
  function standAt(name){place=name;mark();if(chosen)choose(null);go()}
  // Pressing a house goes to it. along: the house the viewer came from, when a rope was followed down.
  function travel(one,along=null){
    if(!pose){choose(one);return}
    const floating=one.house.kind!=='ground';
    const to=along?footPose(one.centre,along.centre,pose.eye,one.radius):nearPose(one.centre,one.radius,pose.eye,{floating,coarse:Boolean(one.house.far||one.house.tiny)});
    free();choose(one);go(false,to);
  }
  // One frame at most for a hand that is still moving.
  let queued=0;
  const redraw=()=>{if(!queued)queued=frames.request(()=>{queued=0;if(!raf)paint()})};
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen)choose(null)};
  function choose(one){
    chosen=one?{one,set:city.chosen(one)}:null;
    scene.choose(chosen?.set);
    if(chosen)showLegend(false);
    paint();say();
  }
  function say(){
    if(!chosen||raf){card.hidden=true;return}
    const {house}=chosen.one,close=el('button'),origin=el('a','','原文をひらく');
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{choose(null);stage.focus({preventScroll:true})});
    origin.href=sourceURL(house.title);origin.target='_blank';origin.rel='noopener';
    // The rope is a way: down to the page this one points at, or up to a house that points here.
    const way=el('button','weight-along');way.type='button';
    let other=null,down=false;
    if(house.kind==='moored'){other=entry.get(model.ground[house.to[0]]?.id);down=true;way.textContent='指しているページへ降りる'}
    else if(house.kind==='ground'&&house.by){const here=model.ground.indexOf(house);other=city.houses.find(o=>o.house.kind==='moored'&&o.house.to.includes(here));way.textContent='指している家へ昇る'}
    if(other){const origin0=chosen.one;way.addEventListener('click',event=>{event.stopPropagation();travel(other,down?origin0:null);stage.focus({preventScroll:true})})}
    card.replaceChildren(el('b','',house.title),el('p','',sentence(model,house)),...(other?[way]:[]),origin,close);
    card.hidden=false;
    if(narrow){card.style.cssText='';return}
    const spot=project(chosen.one.centre)||{x:size.w/2,y:size.h/2},width=Math.min(300,size.w-24);
    const clear=Math.min(160,Math.max(34,(spot.w?seen(chosen.one,spot):0)+18));
    const left=spot.x+clear+width<size.w-12?spot.x+clear:Math.max(12,spot.x-clear-width);
    card.style.cssText='left:'+left.toFixed(0)+'px;top:'+Math.max(12,Math.min(size.h-150,spot.y-40)).toFixed(0)+'px';
  }
  // The stage is the control: the nearest house under the pointer; the air lets it go.
  const seen=(one,spot)=>one.radius*size.h/(2*Math.tan(pose.fov*Math.PI/360))/spot.w;
  function houseAt(x,y){
    // A house under the pointer, the nearest to the viewer; failing that, the house nearest the pointer
    // within a finger's width, so that a small far house can still be pressed.
    let best=null,beside=null;
    for(const one of city.houses){
      const spot=project(one.centre);if(!spot)continue;
      const away=Math.hypot(spot.x-x,spot.y-y);
      if(away<=Math.max(11,seen(one,spot))){if(!best||spot.w<best.w)best={one,w:spot.w}}
      else if(away<=22&&(!beside||away<beside.away))beside={one,away};
    }
    return (best||beside)?.one||null;
  }
  stage.addEventListener('click',event=>{
    if(event.target.closest('.weight-card,.weight-legend')||!vp)return;
    // A tap during the opening or a move ends it at the standing place.
    if(raf){frames.cancel(raf);settle();return}
    if(!legend.hidden){showLegend(false);return}
    if(dragged){dragged=false;return}
    const box=stage.getBoundingClientRect(),hit=houseAt(event.clientX-box.left,event.clientY-box.top);
    stage.focus({preventScroll:true});
    if(hit){airAt=0;if(hit!==chosen?.one)travel(hit);return}
    // The air lets a house go; the air pressed twice is the whole view again.
    const now=view.performance.now();
    if(now-airAt<380){airAt=0;standAt('rest');return}
    airAt=now;if(chosen)choose(null);
  },{signal});
  places.addEventListener('click',event=>{
    const b=event.target.closest('button');event.stopPropagation();if(!b)return;
    if(raf){frames.cancel(raf);raf=0}
    standAt(b.dataset.place);
  },{signal});
  // Looking round by dragging, coming nearer by the wheel or two fingers, a title under the pointer.
  let dragged=false,airAt=0,held=null,spread=0,idle=0;
  const fingers=new Map();
  const within=event=>!event.target.closest('.weight-card,.weight-legend,.weight-places');
  const at=event=>{const box=stage.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]};
  const pointAt=(x,y)=>houseAt(x,y)?.centre||rayPoint(pose,x/size.w*2-1,1-y/size.h*2,size.w/size.h);
  function nearer(x,y,factor){
    const next=dollyPose(pose,pointAt(x,y),factor);if(!next)return false;
    free();pose=goal=next;card.hidden=true;tip.hidden=true;redraw();
    view.clearTimeout(idle);idle=view.setTimeout(()=>{if(!raf&&!held)say()},260);
    return true;
  }
  stage.addEventListener('pointerdown',event=>{
    if(!within(event)||!vp||raf||!pose)return;
    fingers.set(event.pointerId,at(event));
    if(fingers.size===1){held={x:event.clientX,y:event.clientY,pose,moved:false};dragged=false}
    else{held=null;dragged=true;const [a,b]=[...fingers.values()];spread=Math.hypot(a[0]-b[0],a[1]-b[1])}
  },{signal});
  stage.addEventListener('pointermove',event=>{
    if(fingers.has(event.pointerId)){
      fingers.set(event.pointerId,at(event));
      if(fingers.size===2){
        const [a,b]=[...fingers.values()],wide=Math.hypot(a[0]-b[0],a[1]-b[1]);
        if(spread>0&&wide>0&&nearer((a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(.8,Math.min(1.25,spread/wide))))spread=wide;
        return;
      }
      if(!held)return;
      const dx=event.clientX-held.x,dy=event.clientY-held.y;
      if(!held.moved&&Math.hypot(dx,dy)<6)return;
      if(!held.moved){held.moved=true;dragged=true;stage.classList.add('held');stage.setPointerCapture?.(event.pointerId);card.hidden=true;tip.hidden=true}
      free();pose=goal=orbitPose(held.pose,-dx*.005,dy*.005);redraw();
      return;
    }
    if(event.pointerType!=='mouse'||raf||!vp||!within(event)){tip.hidden=true;stage.classList.remove('over');return}
    const [x,y]=at(event),hit=houseAt(x,y);
    stage.classList.toggle('over',Boolean(hit));
    if(!hit||hit===chosen?.one){tip.hidden=true;return}
    tip.textContent=hit.house.title;tip.hidden=false;
    tip.style.cssText='left:'+Math.max(12,Math.min(size.w-292,x+14)).toFixed(0)+'px;top:'+Math.max(12,y-34).toFixed(0)+'px';
  },{signal});
  const release=event=>{
    if(!fingers.delete(event.pointerId))return;
    if(held?.moved){stage.classList.remove('held');say()}
    held=null;spread=0;
  };
  stage.addEventListener('pointerup',release,{signal});stage.addEventListener('pointercancel',release,{signal});
  stage.addEventListener('pointerleave',()=>{tip.hidden=true;stage.classList.remove('over')},{signal});
  stage.addEventListener('wheel',event=>{
    if(!within(event)||!vp||raf||!pose||event.ctrlKey)return;
    const [x,y]=at(event);
    // At the end of the way the wheel is the page's again.
    if(nearer(x,y,Math.exp(Math.max(-60,Math.min(60,event.deltaY))*.004)))event.preventDefault();
  },{signal,passive:false});
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button||raf)return;
    event.stopPropagation();travel(listed[Number(button.dataset.index)]);
  },{signal});
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{
    if(event.key==='Escape'){if(!legend.hidden){showLegend(false);info.focus()}else if(chosen)choose(null);return}
    // The same moves from the keys, while the view holds the focus.
    if(!stage.contains(root.activeElement)||root.activeElement?.closest('.weight-card,.weight-places')||raf||!vp||!pose)return;
    const turn={ArrowLeft:[.14,0],ArrowRight:[-.14,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[event.key];
    if(turn){free();pose=goal=orbitPose(pose,turn[0],turn[1]);paint();say()}
    else if(event.key==='+'||event.key==='='||event.key==='-'){if(!nearer(size.w/2,size.h/2,event.key==='-'?1.25:.8))return}
    else if(event.key==='Home')standAt('rest');
    else return;
    event.preventDefault();
  },{signal});
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    // A new size is a new standing place: no move is shown for it. The opening is shown once.
    if(opening)return;
    frames.cancel(raf);raf=0;
    if(!opened&&lifecycle?.active!==false){opened=true;go(true)}else{goal=target();pictured=pictured===narrow?pictured:null;settle()}
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{if(raf){frames.cancel(raf);goal=target();settle()}else{paint();breathe()}},{signal});
  doc.addEventListener('visibilitychange',()=>breathe(),{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);frames.cancel(breath)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>{paint();breathe()});
}
