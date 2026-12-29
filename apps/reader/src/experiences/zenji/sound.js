// 全字: the sound. A strike is a soft note that swells in a tenth of a second and is gone within a
// second. When strikes run together each is softer and one held tone swells instead: fluctuation
// between 15 and 300 times a second is heard as roughness, so the border where beats turn into a
// tone is stepped over, not played. Nothing sounds before the reader presses play.
//
// What keeps it easy on the ear, each with its reason:
// - A note is not a bell (ymgc on 2026-12-28: 「ベル感をやめたい」). A bell is a sudden onset, a
//   partial far above the tone, and one pure tone ringing long after. So the note swells (RISE),
//   its partials are the plain harmonics 2× and 3×, low and shorter than the tone, its tone is two
//   voices a few cents apart so that it is not one pure line, and it falls about as fast as it
//   is felt to have come, not three times as long.
// - ymgc then: 「rei harakami的な」. Taken as a way of making, not as any piece: a round note that
//   slides up into its pitch (GLIDE: cents below, and how fast it arrives), and an echo that
//   answers from the other side and then from this one, darker each time (ECHO: seconds between,
//   how much comes back, how much is sent). The echo is the room, not the record: only the first
//   sound of a note is a page.
// - A page that had lines added on a later day sounds backwards (BACK: seconds of swelling, how
//   slowly it lets go, and how loud it is beside a plain note): it grows from nothing, faster and faster, slides off its pitch and
//   stops, as a note played in reverse does. The hand came back to it; the sound comes back too.
//   It is the same record as the white characters. It begins when the page is made, so its
//   loudest moment is half a second after: a sound cannot begin before what it answers.
// - Notes that sound together are never a quarter of a critical band apart (see `pitches`).
// - The held tone is two voices a few cents apart: it breathes a few times a minute, far below
//   the rate that is heard as rough.
// - The whole is levelled, so that any five seconds are about as loud as any other, and nothing
//   is cut off: gains glide, and leaving the tab fades before the context is closed.
// A lone note is as loud as the held tone at its fullest: STRIKE sets the one against the other.
export const VOICES=24,RISE=.045,STRIKE=1.2,GLIDE=[40,.05],BACK=[1.3,.16,.55],THICK=.32,PULSE=[.25,500,2400],FAR=[1.4,.25],ECHO=[.36,.34,.3],PARTIALS=[[1,.5,.3,-1],[1,.5,.3,1],[2,.14,.2,0],[3,.04,.14,0]],HELD=[[110,.6],[220,.2],[220*2**(5/12),.07]],CENTS=4,SPREAD=3;
export function createSound(view,{context=null}={}){
  const Context=view.AudioContext??view.webkitAudioContext;
  let rooted=0,hiss=null,ctx=null,bus=null,held=null,on=true,voices=0,master=null,strikes=null,hall=null,drone=[];
  function build(){
    ctx=context??new Context();
    master=ctx.createGain();master.gain.value=on?.5:0;
    const soft=ctx.createBiquadFilter();soft.type='lowpass';soft.frequency.value=3200;soft.Q.value=.5;
    // Levelling: a slow, gentle squeeze, not a wall.
    const level=ctx.createDynamicsCompressor();level.threshold.value=-20;level.knee.value=18;level.ratio.value=2.5;level.attack.value=.05;level.release.value=.6;
    bus=ctx.createGain();
    // The room: three seconds of falling noise, made here, darker as it falls, heard 20 ms late.
    const length=Math.floor(ctx.sampleRate*3),room=ctx.createBuffer(2,length,ctx.sampleRate);
    let seed=7;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2147483648-1};
    for(let c=0;c<2;c++){
      const data=room.getChannelData(c);let last=0;
      for(let i=0;i<length;i++){const t=i/ctx.sampleRate;last+=(random()-last)*(.16*Math.exp(-t/1.2)+.02);data[i]=last*Math.exp(-t/.75)}
    }
    const echo=ctx.createConvolver(),wet=ctx.createGain(),late=ctx.createDelay(.1);echo.buffer=room;wet.gain.value=.45;late.delayTime.value=.02;
    hall=late;bus.connect(soft);bus.connect(late);late.connect(echo);echo.connect(wet);wet.connect(soft);soft.connect(level);level.connect(master);master.connect(ctx.destination);
    // The echo: left, then right, then left, each pass through a low-pass.
    if(ctx.createStereoPanner){
      const send=ctx.createGain(),dull=ctx.createBiquadFilter();send.gain.value=ECHO[2];dull.type='lowpass';dull.frequency.value=1800;
      const sides=[-1,1].map(side=>{const wait=ctx.createDelay(1),back=ctx.createGain(),place=ctx.createStereoPanner();wait.delayTime.value=ECHO[0];back.gain.value=ECHO[1];place.pan.value=side*.7;wait.connect(place);place.connect(soft);wait.connect(back);return {wait,back}});
      strikes=ctx.createGain();strikes.connect(send);send.connect(dull);dull.connect(sides[0].wait);sides[0].back.connect(sides[1].wait);sides[1].back.connect(sides[0].wait);
    }
    held=ctx.createGain();held.gain.value=0;held.connect(bus);
    HELD.forEach(([pitch,part])=>{
      for(const side of [-1,1]){
        const tone=ctx.createOscillator(),gain=ctx.createGain(),place=ctx.createStereoPanner?.();
        tone.frequency.value=pitch;tone.detune.value=side*CENTS;drone.push([tone,side]);gain.gain.value=part*.3;
        tone.connect(gain);if(place){place.pan.value=side*.35;gain.connect(place);place.connect(held)}else gain.connect(held);
        tone.start();
      }
    });
  }
  return {
    get available(){return !!(Context||context)},
    get on(){return on},
    get state(){return ctx?.state??'none'},
    get voices(){return voices},
    // Called from a press, so that the browser lets it sound.
    wake(){if(!Context&&!context)return;if(!ctx)build();if(ctx.state==='suspended')ctx.resume?.()},
    set(value){on=value;if(master)master.gain.setTargetAtTime(on?.5:0,ctx.currentTime,.08)},
    // `at` is for a context that is rendered ahead of time; the live one sounds now.
    // `shape` is what else the page carries (see `shapeOf`): back, length, thick, far.
    strike(pitch,pan,level,at=null,{back=false,length=1,thick=1,far=0}={}){
      if(!ctx||!on||(at==null&&ctx.state!=='running')||level<.03||voices>=VOICES)return false;
      const t=at??ctx.currentTime,place=ctx.createStereoPanner?.();
      const out=place??ctx.createGain();if(place)place.pan.value=Math.max(-1,Math.min(1,pan*2-1))*.8;out.connect(bus);if(strikes)out.connect(strikes);
      // After a long silence more of the note goes to the echo and the room, and it is a little louder.
      if(far>0){const more=ctx.createGain();more.gain.value=far*FAR[0];out.connect(more);more.connect(hall);if(strikes)more.connect(strikes);level*=1+far*FAR[1]}
      let last=null;
      // Two or three tones, each a fourth above the last and softer, share the loudness of one.
      const tones=[];for(let k=0;k<thick;k++)tones.push([2**(5*k/12),(k?THICK**k:1)/(thick>1?1.25:1)]);
      for(const [step,share] of tones)for(const [times,part,rate,side] of PARTIALS){
        const fall=rate*length,hz=pitch*step;
        // The tones above the first are plain: no harmonics of their own.
        if(step>1&&times>1)continue;
        // A harmonic is left off where it would only be hiss.
        if(hz*times>3000)continue;
        const tone=ctx.createOscillator(),gain=ctx.createGain();tone.frequency.value=hz*times;tone.detune.setValueAtTime(side*SPREAD-GLIDE[0],t);tone.detune.setTargetAtTime(side*SPREAD,t,GLIDE[1]);
        // Swelling: three steps toward the peak in RISE, with no corner at the start or the top.
        const peak=level*part*share*STRIKE;
        if(back){
          tone.detune.cancelScheduledValues(t);tone.detune.setValueAtTime(side*SPREAD,t);tone.detune.setTargetAtTime(side*SPREAD-GLIDE[0],t+BACK[0]-.1,.12);
          // Only the tone itself, quieter than a plain note, and let go slowly: ymgc found the
          // first one loud (「うるさい感が出た。膨らみを長くして緩め」).
          if(times>1)continue;
          gain.gain.setValueAtTime(peak*BACK[2]*.03,t);gain.gain.exponentialRampToValueAtTime(peak*BACK[2],t+BACK[0]);gain.gain.setTargetAtTime(0,t+BACK[0],BACK[1]);
          tone.connect(gain);gain.connect(out);tone.start(t);tone.stop(t+BACK[0]+BACK[1]*7);last??=tone;continue;
        }
        gain.gain.setValueAtTime(0,t);gain.gain.setTargetAtTime(peak,t,RISE/3);gain.gain.setTargetAtTime(0,t+RISE,fall);
        tone.connect(gain);gain.connect(out);tone.start(t);tone.stop(t+fall*7+RISE);last??=tone;
      }
      voices++;last.onended=()=>{voices--;out.disconnect()};
      return true;
    },
    // The beat: a breath of noise, far under the notes. `weight` is its place in the bar and
    // `bright` how much was written in the stretch it opens; it is duller when nothing was.
    pulse(weight,bright,at=null){
      if(!ctx||!on||(at==null&&ctx.state!=='running'))return false;
      if(!hiss){const length=ctx.sampleRate;hiss=ctx.createBuffer(1,length,ctx.sampleRate);const data=hiss.getChannelData(0);let seed=11;for(let i=0;i<length;i++){seed=(seed*1664525+1013904223)>>>0;data[i]=seed/2147483648-1}}
      const t=at??ctx.currentTime,source=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gain=ctx.createGain();
      source.buffer=hiss;source.loop=true;band.type='bandpass';band.frequency.value=PULSE[1]*(PULSE[2]/PULSE[1])**bright;band.Q.value=.9;
      gain.gain.setValueAtTime(0,t);gain.gain.setTargetAtTime(PULSE[0]*weight*(.6+.4*bright),t,.02);gain.gain.setTargetAtTime(0,t+.06,.09+.05*weight);
      source.connect(band);band.connect(gain);gain.connect(bus);source.start(t,(t*7.3)%.9);source.stop(t+1.2);source.onended=()=>gain.disconnect();
      return true;
    },
    // `root` is in semitones from A: the held tone glides there over a few seconds.
    hold(level,at=null,root=0){
      if(!ctx||!held)return;
      const t=at??ctx.currentTime;held.gain.setTargetAtTime(level,t,.4);
      if(root!==rooted){rooted=root;for(const [tone,side] of drone)tone.detune.setTargetAtTime(side*CENTS+root*100,t,1.5)}
    },
    close(){
      if(!ctx)return;
      const old=ctx,gain=master;ctx=null;held=null;bus=null;master=null;strikes=null;hall=null;drone=[];rooted=0;hiss=null;voices=0;
      if(context)return;
      // Faded, then closed: a context closed while it sounds ends in a click.
      try{gain.gain.setTargetAtTime(0,old.currentTime,.015)}catch{}
      view.setTimeout(()=>old.close().catch(()=>{}),120);
    }
  };
}
