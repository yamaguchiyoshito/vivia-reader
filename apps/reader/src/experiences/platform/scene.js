// ホーム: the platform itself. The model makes the timetable; this lets one train come in, stand
// and leave, and lets the reader board it. It draws into the elements ./index.js made, and
// writes the head line, the slip and the list of the sitting's pages itself, as the train moves.
// The picture is drawn small and stretched, and it is not drawn again while nothing moves.
import {frameScheduler} from '../../runtime/animation/frames.js';
import {sourceURL} from '../../data/articles.js';
import {PLATFORM_SPEC as S,nextDeparture,formation,darkWindows,arrivalSeconds,timeline,headAt,doorAt,settleAt,movingAt,stopAt,wordsFor,clockLabel} from './model.js';
import {VERTEX,fragmentSource} from './shader.js';

// The WebGL picture. Returns null when the browser cannot draw it.
function createScene(canvas){
  let gl=null;
  try{gl=canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'})}catch{gl=null}
  if(!gl)return null;
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s};
  let program,texture,buffer;
  try{
    program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,VERTEX));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource()));
    gl.bindAttribLocation(program,0,'a');gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'link');
  }catch(error){return {failed:String(error?.message??error)}}
  gl.useProgram(program);
  buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const U=Object.fromEntries(['R','XH','LEN','NSLOT','T','YAW','FOC','DIM','DOOR','NIGHT','AGE','BOB','CAMP','TXT'].map(n=>[n,gl.getUniformLocation(program,n)]));
  texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  const pixel=new Uint8Array(4);
  return {
    // The blind: the title of the last page, written once for each train.
    blind(text,serif){
      const c=document.createElement('canvas');c.width=1024;c.height=256;const x=c.getContext('2d');if(!x)return;
      x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='center';
      let size=170,str=text;const font=()=>{x.font='500 '+size+'px '+serif};font();
      while(x.measureText(str).width>c.width-40&&size>110){size-=4;font()}
      while(x.measureText(str).width>c.width-40&&str.length>2)str=str.slice(0,-2)+'…';
      x.fillText(str,c.width/2,c.height/2+4);
      gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    },
    resize(w,h){if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}},
    draw(v){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(U.R,canvas.width,canvas.height);gl.uniform1f(U.XH,v.head??-1e4);gl.uniform1f(U.LEN,v.head===null?0:v.length);
      gl.uniform1f(U.NSLOT,v.slots);gl.uniform4f(U.DIM,v.dark[0],v.dark[1],v.dark[2],v.dark[3]);gl.uniform1f(U.NIGHT,v.night);
      gl.uniform1f(U.DOOR,v.head===null?0:v.door);gl.uniform1i(U.TXT,0);gl.uniform1f(U.AGE,v.age);
      gl.uniform3f(U.CAMP,v.narrow?.6:1.6,1.6,v.narrow?-2.0:-2.9);gl.uniform1f(U.BOB,v.head===null?0:v.bob);gl.uniform1f(U.T,v.t);
      gl.uniform1f(U.YAW,v.narrow?-1.12:-.84);gl.uniform1f(U.FOC,v.narrow?.80:.92);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      // A draw call returns before the picture is made. Reading one pixel waits for it, so the time is
      // the real cost and a slow machine is never handed frames faster than it can finish them.
      if(v.wait)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    },
    lost:()=>gl.isContextLost(),
    dispose(){gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program)}
  };
}

export function platformScene({host,panel,root},rows,{signal,lifecycle}){
  const frames=frameScheduler.client('platform',signal,()=>lifecycle?.active!==false);
  const $=id=>root.getElementById(id),stage=$('stage'),canvas=$('scene'),slip=$('slip'),ride=$('ride');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'),Q=[1,.75,.5,.4,.33,.25];
  let scene=createScene(canvas);
  if(!scene||scene.failed){stage.dataset.platformReason=scene?.failed??'webgl unavailable';scene=null;canvas.hidden=true}
  stage.dataset.platformPicture=scene?'webgl':'none';
  let W=0,H=0,narrow=false,quality=2,dropped=false,calm=0,slow=[],serif='serif';
  let index=0,row=rows[0],line=timeline(arrivalSeconds(row.pace)),form=formation(row.pages.length),dark=darkWindows(row.pages),words=wordsFor(row);
  let t=0,last=null,raf=0,active=false,visible=false,dirty=true,boarded=false,phase='',wasMoving=false;
  const still=()=>reduce.matches||!scene;
  // Without motion (or without the picture) the train is simply there, with its doors open.
  const standing=()=>line.a1+S.time.doorDelay+S.time.door+.2;
  function board(open){
    boarded=open&&!slip.hidden;ride.hidden=!boarded;slip.setAttribute('aria-expanded',String(boarded));
    const back=!boarded&&open===false&&root.activeElement===$('off');
    stage.classList.toggle('boarded',boarded);stage.dataset.platformBoarded=String(boarded);
    if(boarded)$('off').focus();else if(back)slip.focus();
  }
  function show(i,at){
    index=(i%rows.length+rows.length)%rows.length;row=rows[index];line=timeline(arrivalSeconds(row.pace));
    form=formation(row.pages.length);dark=darkWindows(row.pages);words=wordsFor(row);
    t=still()?standing():at;last=null;dirty=true;board(false);
    $('when').textContent=words.when;$('from').textContent=words.from;$('to').textContent=words.to;$('ride-when').textContent=words.when;
    const list=$('pages');list.replaceChildren(...row.pages.map(page=>{
      const li=document.createElement('li'),time=document.createElement('time'),a=document.createElement('a');
      time.textContent=clockLabel(page.clock);a.textContent=page.title;a.href=sourceURL(page.title);a.target='_blank';a.rel='noopener';
      if(!page.lit){li.className='dark';const note=document.createElement('small');note.textContent='まだ文がない';a.append(note)}
      li.append(time,a);return li}));
    scene?.blind(row.to,serif);
    stage.dataset.platformTrain=String(index);stage.dataset.platformPages=String(row.pages.length);stage.dataset.platformWindows=String(form.windows);
    paint();
  }
  function phaseAt(){return t<line.a0?'waiting':t<line.a1?'arriving':t<line.s1?'standing':'leaving'}
  function paint(){
    const now=phaseAt(),next=rows[(index+1)%rows.length];
    if(now!==phase){phase=now;stage.dataset.platformState=now}
    const text=t<line.a1-1.5?words.next:t<line.s1?words.here:wordsFor(next).next;
    if($('line').textContent!==text)$('line').textContent=text;
    const shown=still()?1:t<line.a1+.3?0:t<line.a1+1.5?(t-line.a1-.3)/1.2:t<line.s1-.2?1:Math.max(0,1-(t-line.s1+.2));
    slip.style.opacity=String(shown);
    if(slip.hidden!==(shown<=0)){slip.hidden=shown<=0;if(slip.hidden&&boarded)board(false)}
    if(scene&&dirty&&W&&H&&!scene.lost()){
      // A picture that will stay is drawn once at full size; a moving one at the size the machine keeps up with.
      // Where the machine had to go below half size, the still picture is held to twice the moving one.
      const moving=!still()&&movingAt(t,line),scale=moving?Q[quality]:dropped?Math.min(1,Q[quality]*2):1,head=headAt(t,line,stopAt(narrow,form.slots));
      const began=performance.now();
      scene.resize(Math.max(2,Math.round(W*scale)),Math.max(2,Math.round(H*scale)));stage.dataset.platformScale=String(scale);
      scene.draw({head,length:form.length,slots:form.slots,dark,night:row.tag==='終電'?.35:1,door:doorAt(t,line),age:row.age,bob:settleAt(t,line),t,narrow,wait:moving});
      dirty=false;if(moving)tune(performance.now()-began);
    }
    stage.dataset.platformTime=t.toFixed(2);
  }
  function step(dt){
    // A boarded train waits for the reader.
    if(boarded&&t>=line.a1&&t<line.s1)t=Math.min(t+dt,line.s1-S.time.door-1);else t+=dt;
    if(t>=line.end){show(index+1,0);return}
    const moving=movingAt(t,line);if(moving||wasMoving)dirty=true;wasMoving=moving;
  }
  function tune(ms){
    // The picture is drawn smaller on a machine that cannot keep up: at once after one very slow
    // frame, otherwise after four slow ones. It is made larger only while it never had to go down.
    stage.dataset.platformCost=ms.toFixed(0);
    if(ms>120&&quality<Q.length-1){quality++;dropped=true;slow=[];calm=0;return}
    slow.push(ms);if(slow.length<4)return;
    const m=[...slow].sort((a,b)=>a-b)[2];slow=[];
    if(m>42&&quality<Q.length-1){quality++;dropped=true;calm=0}
    else if(m<10&&!dropped&&quality>0&&++calm>=9){quality--;calm=0}
  }
  function frame(now){
    raf=0;if(!canRun())return;
    const dt=last===null?0:Math.min(.1,(now-last)/1000);last=now;
    if(dt>0)step(dt);
    paint();raf=frames.request(frame);
  }
  // The smoke test and review films step the same clock by hand.
  host.advance=seconds=>{for(let left=seconds;left>1e-9;left-=1/30)step(Math.min(1/30,left));dirty=true;paint()};
  // The smoke test asks for the longest train, the heaviest picture, whatever the hour it runs at.
  host.trains=()=>rows.map(r=>r.pages.length);host.arrive=i=>{show(i,0);run()};
  function canRun(){return active&&!signal.aborted&&lifecycle?.active!==false&&visible&&!panel.hidden&&!document.hidden&&!still()}
  function run(){if(raf){frames.cancel(raf);raf=0}last=null;slow=[];if(canRun())raf=frames.request(frame)}
  function resize(force){
    const box=stage.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);if(!w||!h)return;
    if(!force&&w===W&&h===H)return;
    W=w;H=h;narrow=W<620;serif=getComputedStyle(stage).getPropertyValue('--serif').trim()||'serif';
    dirty=true;paint();
  }
  function fit(){const header=document.querySelector('header');host.style.setProperty('--platform-offset',Math.ceil((header?.getBoundingClientRect().height??112)+28)+'px')}
  // つぎの電車へ: a standing train closes its doors and leaves; before that, the next one is announced.
  $('pass').addEventListener('click',()=>{
    if(still()){show(index+1,0);return}
    if(phase==='standing'){board(false);t=Math.max(t,line.s1-.5-S.time.door);dirty=true;paint()}
    else if(phase!=='leaving')show(index+1,0);
  },{signal});
  slip.addEventListener('click',()=>board(!boarded),{signal});
  $('off').addEventListener('click',()=>board(false),{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();scene=null;canvas.hidden=true;stage.dataset.platformPicture='none';stage.dataset.platformReason='context lost';show(index,0);run()},{signal});
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  let started=false;
  onActivate(activeSignal=>{
    active=true;fit();resize(true);
    const ro=new ResizeObserver(()=>{if(!activeSignal.aborted){fit();resize(false)}}),io=new IntersectionObserver(es=>{if(activeSignal.aborted)return;visible=es.at(-1).isIntersecting;run()});
    ro.observe(stage);io.observe(stage);
    document.addEventListener('visibilitychange',run,{signal:activeSignal});
    reduce.addEventListener('change',()=>{show(index,0);run()},{signal:activeSignal});
    document.fonts?.ready.then(()=>{if(!activeSignal.aborted){scene?.blind(row.to,serif);dirty=true;paint()}});
    activeSignal.addEventListener('abort',()=>{active=false;visible=false;run();ro.disconnect();io.disconnect()},{once:true});
    if(!started){started=true;const d=new Date();show(nextDeparture(rows,d.getHours()*60+d.getMinutes()),0)}else{dirty=true;paint();run()}
  });
  signal.addEventListener('abort',()=>{if(raf)frames.cancel(raf);scene?.dispose()},{once:true});
  // Escape lets the reader off the train; says whether it did.
  return {escape(){if(!boarded)return false;board(false);return true}};
}
