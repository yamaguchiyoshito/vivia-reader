// 各刻, the picture on the GPU (DESIGN.md, 各刻). The scene hands over triangles in CSS pixels,
// each corner with how much light it carries. They are drawn as light only, at the full
// resolution of the screen with smoothed edges; the light that spills past an edge and the
// softness of the near layer are real blurs, done in a few small passes. Colour comes last:
// the more light, the nearer to ivory. No library. Without WebGL2 on a GPU this returns null and
// the scene draws on a 2D canvas as before.
const VERT=`#version 300 es
in vec2 p;in float a;uniform vec2 size;out float light;
void main(){light=a;gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);}`;
const FRAG=`#version 300 es
precision mediump float;in float light;out vec4 o;void main(){o=vec4(light,0.,0.,1.);}`;
const QUAD=`#version 300 es
in vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
// One direction of a Gaussian, five reads standing for nine.
const BLUR=`#version 300 es
precision mediump float;in vec2 uv;uniform sampler2D t;uniform vec2 step;out vec4 o;
void main(){float v=texture(t,uv).r*.2270270270;
v+=(texture(t,uv+step*1.3846153846).r+texture(t,uv-step*1.3846153846).r)*.3162162162;
v+=(texture(t,uv+step*3.2307692308).r+texture(t,uv-step*3.2307692308).r)*.0702702703;
o=vec4(v,0.,0.,1.);}`;
const JOIN=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D sharp,b2,b4,b8,near;uniform vec3 ground,low,high;uniform vec4 spill;out vec4 o;
float grain(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  float i=texture(sharp,uv).r+spill.x*texture(b2,uv).r+spill.y*texture(b4,uv).r+spill.z*texture(b8,uv).r+spill.w*texture(near,uv).r;
  i=1.-exp(-1.35*i);                       // a shoulder: bright places gather, they do not clip
  vec3 c=mix(ground,mix(low,high,min(1.,i*1.15)),i);
  c+=(grain(gl_FragCoord.xy)-.5)/255.;     // one step of grain, so a slow falloff has no bands
  o=vec4(c,1.);}`;

// A browser that would run WebGL without a GPU is slower at this than the 2D canvas, so it is
// refused unless `anyway` (for checks).
export function createPainter(canvas,{ground,low,high,anyway=false}){
  let gl=null;
  try{gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,failIfMajorPerformanceCaveat:!anyway})}catch{gl=null}
  if(!gl)return null;
  const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s};
  const program=(vs,fs,names)=>{
    const pr=gl.createProgram();gl.attachShader(pr,compile(gl.VERTEX_SHADER,vs));gl.attachShader(pr,compile(gl.FRAGMENT_SHADER,fs));
    gl.bindAttribLocation(pr,0,'p');gl.bindAttribLocation(pr,1,'a');gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr)||'program');
    return {pr,u:Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(pr,name)]))};
  };
  let shard,blur,join,mesh,meshBuffer,quad,targets=null,width=0,height=0,lost=false;
  const texture=(w,h)=>{
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,w,h);
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
    return {t,f,w,h};
  };
  const pair=(w,h)=>({a:texture(w,h),b:texture(w,h),w,h});
  function build(){
    shard=program(VERT,FRAG,['size']);blur=program(QUAD,BLUR,['t','step']);
    join=program(QUAD,JOIN,['sharp','b2','b4','b8','near','ground','low','high','spill']);
    mesh=gl.createVertexArray();gl.bindVertexArray(mesh);meshBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,meshBuffer);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,12,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,12,8);
    quad=gl.createVertexArray();gl.bindVertexArray(quad);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.bindVertexArray(null);targets=null;width=height=0;
  }
  function drop(){
    if(!targets)return;
    for(const x of [targets.sharp,targets.b2.a,targets.b2.b,targets.b4.a,targets.b4.b,targets.b8.a,targets.b8.b,targets.near.a,targets.near.b,targets.nearIn]){gl.deleteTexture(x.t);gl.deleteFramebuffer(x.f)}
    gl.deleteRenderbuffer(targets.ms.r);gl.deleteFramebuffer(targets.ms.f);targets=null;
  }
  function size(w,h){
    if(w===width&&h===height&&targets)return;
    drop();width=w;height=h;
    const part=d=>[Math.max(1,Math.round(w/d)),Math.max(1,Math.round(h/d))];
    // The sharp picture is drawn with four samples a pixel and then resolved: edges do not crawl.
    const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,Math.min(4,gl.getParameter(gl.MAX_SAMPLES)),gl.R8,w,h);
    const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,r);
    targets={ms:{r,f},sharp:texture(w,h),b2:pair(...part(2)),b4:pair(...part(4)),b8:pair(...part(8)),near:pair(...part(4)),nearIn:texture(...part(4))};
  }
  const fill=(target,vertices,count,cssW,cssH)=>{
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);gl.viewport(0,0,target.w,target.h);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
    if(!count)return;
    gl.useProgram(shard.pr);gl.uniform2f(shard.u.size,cssW,cssH);gl.bindVertexArray(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,meshBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,count*3),gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.TRIANGLES,0,count);gl.disable(gl.BLEND);
  };
  // Blur `from` into pair.a through pair.b; `reach` widens the steps.
  const soften=(from,to,reach)=>{
    gl.useProgram(blur.pr);gl.bindVertexArray(quad);gl.activeTexture(gl.TEXTURE0);gl.uniform1i(blur.u.t,0);gl.viewport(0,0,to.w,to.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,to.b.f);gl.bindTexture(gl.TEXTURE_2D,from.t);gl.uniform2f(blur.u.step,reach/to.w,0);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,to.a.f);gl.bindTexture(gl.TEXTURE_2D,to.b.t);gl.uniform2f(blur.u.step,0,reach/to.h);gl.drawArrays(gl.TRIANGLES,0,3);
  };
  build();
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;build()});
  const rgb=c=>c.map(v=>v/255);
  return {
    // `sharp` and `near` are {vertices: Float32Array of x, y, light; count}. cssW × cssH is the stage.
    draw(sharp,near,cssW,cssH){
      if(lost||gl.isContextLost())return false;
      size(canvas.width,canvas.height);
      const T=targets;
      fill({f:T.ms.f,w:width,h:height},sharp.vertices,sharp.count,cssW,cssH);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,T.ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,T.sharp.f);
      gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      soften(T.sharp,T.b2,1);soften(T.b2.a,T.b4,1);soften(T.b4.a,T.b8,1);
      // The near layer is drawn small and blurred twice: it is out of focus, not merely faint.
      fill(T.nearIn,near.vertices,near.count,cssW,cssH);soften(T.nearIn,T.near,1);soften(T.near.a,T.near,2);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);gl.useProgram(join.pr);gl.bindVertexArray(quad);
      [T.sharp.t,T.b2.a.t,T.b4.a.t,T.b8.a.t,T.near.a.t].forEach((t,k)=>{gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t)});
      gl.uniform1i(join.u.sharp,0);gl.uniform1i(join.u.b2,1);gl.uniform1i(join.u.b4,2);gl.uniform1i(join.u.b8,3);gl.uniform1i(join.u.near,4);
      gl.uniform3fv(join.u.ground,rgb(ground));gl.uniform3fv(join.u.low,rgb(low));gl.uniform3fv(join.u.high,rgb(high));
      gl.uniform4f(join.u.spill,.55,.5,.35,1);
      gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(null);
      return true;
    },
    release(){drop();gl.getExtension('WEBGL_lose_context')?.loseContext()}
  };
}
