// 全字: the sound. A strike is a round, low note that rises in 30 ms and is gone in a second and
// a half. When strikes run together each is softer and one held tone swells instead: fluctuation
// between 15 and 300 times a second is heard as roughness, so the border where beats turn into a
// tone is stepped over, not played. Nothing sounds before the reader presses play.
export const VOICES=24,RISE=.03;
export function createSound(view){
  const Context=view.AudioContext??view.webkitAudioContext;
  let ctx=null,bus=null,held=null,on=true,voices=0,master=null;
  function build(){
    ctx=new Context();
    master=ctx.createGain();master.gain.value=on?.5:0;
    const soft=ctx.createBiquadFilter();soft.type='lowpass';soft.frequency.value=3200;
    bus=ctx.createGain();
    // The room: two seconds of falling noise, made here, with the high part taken off.
    const length=Math.floor(ctx.sampleRate*2.2),room=ctx.createBuffer(2,length,ctx.sampleRate);
    let seed=7;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2147483648-1};
    for(let c=0;c<2;c++){
      const data=room.getChannelData(c);let last=0;
      for(let i=0;i<length;i++){last+=(random()-last)*.12;data[i]=last*Math.exp(-i/(ctx.sampleRate*.55))}
    }
    const echo=ctx.createConvolver(),wet=ctx.createGain();echo.buffer=room;wet.gain.value=.5;
    bus.connect(soft);bus.connect(echo);echo.connect(wet);wet.connect(soft);soft.connect(master);master.connect(ctx.destination);
    held=ctx.createGain();held.gain.value=0;held.connect(bus);
    [[110,.6],[220,.2],[330,.07]].forEach(([pitch,level])=>{
      const tone=ctx.createOscillator(),gain=ctx.createGain();tone.frequency.value=pitch;gain.gain.value=level*.55;
      tone.connect(gain);gain.connect(held);tone.start();
    });
  }
  return {
    get available(){return !!Context},
    get on(){return on},
    get state(){return ctx?.state??'none'},
    get voices(){return voices},
    // Called from a press, so that the browser lets it sound.
    wake(){if(!Context)return;if(!ctx)build();if(ctx.state==='suspended')ctx.resume()},
    set(value){on=value;if(master)master.gain.setTargetAtTime(on?.5:0,ctx.currentTime,.08)},
    strike(pitch,pan,level){
      if(!ctx||!on||ctx.state!=='running'||level<.03||voices>=VOICES)return false;
      const t=ctx.currentTime,place=ctx.createStereoPanner?.();
      const out=place??ctx.createGain();if(place)place.pan.value=Math.max(-1,Math.min(1,pan*2-1))*.8;out.connect(bus);
      let last=null;
      [[1,1,.5],[2,.3,.27],[3,.08,.13]].forEach(([times,part,fall])=>{
        const tone=ctx.createOscillator(),gain=ctx.createGain();tone.frequency.value=pitch*times;
        gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level*part,t+RISE);gain.gain.setTargetAtTime(0,t+RISE,fall);
        tone.connect(gain);gain.connect(out);tone.start(t);tone.stop(t+fall*7+RISE);last??=tone;
      });
      voices++;last.onended=()=>{voices--;out.disconnect()};
      return true;
    },
    hold(level){if(ctx&&held)held.gain.setTargetAtTime(level,ctx.currentTime,.4)},
    close(){if(ctx){ctx.close().catch(()=>{});ctx=null;held=null;bus=null;master=null;voices=0}}
  };
}
