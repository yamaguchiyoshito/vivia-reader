import {FOG,MOON,WIND,linear,srgb,createNoiseVolume,cameraRay,integrateRay,renderSize} from './volume-model.js?v=situated2';
const vec=v=>'vec3('+v.map(x=>Number(x).toFixed(8)).join(',')+')';
const vertex=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const fragment=`#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D field;
uniform vec2 size;
uniform float aspect,time;
uniform int steps;
out vec4 color;
const vec3 moon=${vec(MOON)},wind=${vec(WIND)},tint=${vec(linear(FOG.tint))},sky=${vec(linear(FOG.sky))},ground=${vec(linear(FOG.ground))};
float noiseAt(vec3 p){return texture(field,p).r;}
float density(vec3 p){
  vec3 uv=p/vec3(192.,32.,192.);
  float a=time/30.,b=time/120.;
  vec3 warp=vec3(1.5,.2,1.5)*(2.*vec3(noiseAt(uv+vec3(a*.1,0.,b*.13)),noiseAt(uv+vec3(.37,a*.07,b*.11)),noiseAt(uv+vec3(b*.09,.63,a*.08)))-1.);
  vec3 q=(p-wind*time+warp)/vec3(192.,32.,192.);
  float n=.72*noiseAt(q)+.22*noiseAt(q*2.)+.06*noiseAt(q*4.);
  n=n*n*(3.-2.*n);n=n*n*(3.-2.*n);
  return .06*exp((1.6-max(p.y,0.))/3.2)*mix(.18,1.82,n);
}
vec3 toSrgb(vec3 v){return mix(12.92*v,1.055*pow(max(v,0.),vec3(1./2.4))-.055,step(vec3(.0031308),v));}
void main(){
  vec2 uv=gl_FragCoord.xy/size*2.-1.;
  vec3 d=normalize(vec3(uv.x*aspect*.41421356237,uv.y*.41421356237,1.));
  float distance=d.y<0.?min(60.,-1.6/d.y):60.,ds=distance/float(steps);
  float g=.75,phase=(1.-g*g)/(12.56637061436*pow(1.+g*g-2.*g*dot(d,moon),1.5));
  float T=1.;vec3 C=vec3(0.);
  for(int i=0;i<48;i++){
    if(i>=steps)break;
    vec3 p=vec3(0.,1.6,0.)+d*(float(i)+.5)*ds;
    float sigma=density(p),a=exp(-sigma*ds);
    vec3 S=.98*(.035+.35*exp(-sigma*3.2/moon.y)*phase)*tint;
    C+=T*S*(1.-a);T*=a;if(T<.01)break;
  }
  C+=T*mix(ground,sky,smoothstep(-.035,.035,d.y));
  float Y=dot(C,vec3(.2126,.7152,.0722));if(Y>.075)C*=.075/Y;
  color=vec4(toSrgb(C),1.);
}`;
function compile(gl,type,source){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);throw Error('Fog shader compilation failed')}
  return shader;
}
function gpu(canvas,volume){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 unavailable');
  const vs=compile(gl,gl.VERTEX_SHADER,vertex),fs=compile(gl,gl.FRAGMENT_SHADER,fragment),program=gl.createProgram();
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Fog program linking failed');
  const texture=gl.createTexture(),vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_3D,texture);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,key,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,64,64,64,0,gl.RED,gl.UNSIGNED_BYTE,volume);
  gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'field'),0);
  const uniforms=Object.fromEntries(['size','aspect','time','steps'].map(k=>[k,gl.getUniformLocation(program,k)]));
  return {
    paint(t,w,h,level,aspect){
      gl.viewport(0,0,w,h);gl.uniform2f(uniforms.size,w,h);gl.uniform1f(uniforms.aspect,aspect);
      gl.uniform1f(uniforms.time,t);gl.uniform1i(uniforms.steps,level.steps);gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){gl.deleteTexture(texture);gl.deleteVertexArray(vao);gl.deleteProgram(program)}
  };
}
function cpu(canvas,volume){
  const ctx=canvas.getContext('2d',{alpha:false});
  return {paint(t,w,h,level,aspect){
    if(!ctx)return;
    const image=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const d=cameraRay((x+.5)/w*2-1,1-(y+.5)/h*2,aspect),c=integrateRay(volume,d,t,24);
      const i=4*(y*w+x);for(let j=0;j<3;j++)image.data[i+j]=Math.round(255*srgb(c[j]));image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);
  },dispose(){}};
}
export function createVolumeRenderer(initial,seed,onStatic=()=>{}){
  const volume=createNoiseVolume(seed);
  let canvas=initial,backend,mode='webgl2',disposed=false,last='';
  function fallback(reason='performance'){
    if(mode==='static'||disposed)return;
    backend?.dispose();const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;
    mode='static';last='';backend=cpu(canvas,volume);canvas.dataset.fogMode=mode;canvas.dataset.fogReason=reason;onStatic();
  }
  try{backend=gpu(canvas,volume)}catch(error){fallback(error.message)}
  canvas.dataset.fogMode=mode;
  initial.addEventListener('webglcontextlost',event=>{event.preventDefault();fallback('context lost')});
  return {get volume(){return volume},get canvas(){return canvas},get mode(){return mode},fallback,
    draw(t,w,h,level){
      if(disposed||!w||!h)return;
      const [a,b]=mode==='static'?renderSize(w,h,{scale:1,budget:160**2},160):renderSize(w,h,level);
      const key=[t,a,b,level.name,w/h].join(':');if(key===last)return;last=key;
      if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
      backend.paint(t,a,b,level,w/h);
      canvas.dataset.fogMode=mode;canvas.dataset.fogQuality=mode==='static'?'static':level.name;
    },
    dispose(){disposed=true;backend?.dispose()}
  };
}
