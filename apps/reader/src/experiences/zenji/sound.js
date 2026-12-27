// 全字: the sound. A strike is a round note that rises in 30 ms and is gone in a second and a
// half. When strikes run together each is softer and one held tone swells instead: fluctuation
// between 15 and 300 times a second is heard as roughness, so the border where beats turn into a
// tone is stepped over, not played. Nothing sounds before the reader presses play.
//
// What keeps it easy on the ear, each with its reason:
// - A note is a struck bar, not a pipe: its second partial is two octaves up (4×) and gone in a
//   tenth of a second, so the stroke is heard and the tail is one pure tone.
// - Notes that sound together are never a quarter of a critical band apart (see `pitches`).
// - The held tone is two voices a few cents apart: it breathes a few times a minute, far below
//   the rate that is heard as rough.
// - The whole is levelled, so that any five seconds are about as loud as any other, and nothing
//   is cut off: gains glide, and leaving the tab fades before the context is closed.
// A lone note is as loud as the held tone at its fullest: STRIKE sets the one against the other.
export const VOICES=24,RISE=.03,STRIKE=1,PARTIALS=[[1,1,.5],[4,.14,.085]],HELD=[[110,.6],[220,.2],[220*2**(5/12),.07]],CENTS=4;
export function createSound(view,{context=null}={}){
  const Context=view.AudioContext??view.webkitAudioContext;
  let ctx=null,bus=null,held=null,on=true,voices=0,master=null;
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
    bus.connect(soft);bus.connect(late);late.connect(echo);echo.connect(wet);wet.connect(soft);soft.connect(level);level.connect(master);master.connect(ctx.destination);
    held=ctx.createGain();held.gain.value=0;held.connect(bus);
    HELD.forEach(([pitch,part])=>{
      for(const side of [-1,1]){
        const tone=ctx.createOscillator(),gain=ctx.createGain(),place=ctx.createStereoPanner?.();
        tone.frequency.value=pitch;tone.detune.value=side*CENTS;gain.gain.value=part*.3;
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
    strike(pitch,pan,level,at=null){
      if(!ctx||!on||(at==null&&ctx.state!=='running')||level<.03||voices>=VOICES)return false;
      const t=at??ctx.currentTime,place=ctx.createStereoPanner?.();
      const out=place??ctx.createGain();if(place)place.pan.value=Math.max(-1,Math.min(1,pan*2-1))*.8;out.connect(bus);
      let last=null;
      for(const [times,part,fall] of PARTIALS){
        // The stroke's high partial is left off where it would only be hiss.
        if(pitch*times>3000)continue;
        const tone=ctx.createOscillator(),gain=ctx.createGain();tone.frequency.value=pitch*times;
        gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level*part*STRIKE,t+(times>1?.004:RISE));gain.gain.setTargetAtTime(0,t+(times>1?.004:RISE),fall);
        tone.connect(gain);gain.connect(out);tone.start(t);tone.stop(t+fall*7+RISE);last??=tone;
      }
      voices++;last.onended=()=>{voices--;out.disconnect()};
      return true;
    },
    hold(level,at=null){if(ctx&&held)held.gain.setTargetAtTime(level,at??ctx.currentTime,.4)},
    close(){
      if(!ctx)return;
      const old=ctx,gain=master;ctx=null;held=null;bus=null;master=null;voices=0;
      if(context)return;
      // Faded, then closed: a context closed while it sounds ends in a click.
      try{gain.gain.setTargetAtTime(0,old.currentTime,.015)}catch{}
      view.setTimeout(()=>old.close().catch(()=>{}),120);
    }
  };
}
