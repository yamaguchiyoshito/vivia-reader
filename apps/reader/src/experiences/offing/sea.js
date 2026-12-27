// 沖 (prototype): the sea, worked out as a surface with height and painted by its slope
// (DESIGN.md, 沖). Long swells and short wind waves are summed; a longer wave runs faster, as
// on deep water, and a swell's crest is narrower than its trough. A point of the water shows
// the sky it mirrors, more of it the flatter the eye meets the water, and the dark of the
// water itself where a face turns toward the eye. The town is mirrored by the same faces, so
// its reflection is torn and drawn out by the waves. No line is drawn.
// Pure: it fills an array of pixels and touches no document.

const G=9.81,EYE=5.5,REACH=.4;   // metres above the water; the angle below the horizon at the lower edge
function rng(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// length in metres, height as a part of the length, bearing in degrees off straight toward
// the viewer, and whether the crest is sharpened (a swell) or left round (a wind wave).
const WAVES=[
  [46,.008,-22,1],[36,.006,58,1],[29,.009,31,1],[22,.007,-71,1],[17.5,.009,-52,1],[11,.010,12,1],
  [6.4,.013,-64,0],[4.1,.014,44,0],[2.7,.014,-33,0],[1.8,.014,68,0],[1.15,.013,-12,0],[.75,.012,56,0],
  [.5,.013,-70,0],[.36,.013,29,0],[.27,.012,-41,0],[.2,.011,76,0]   // hand-sized ripples, seen only near
].map(([length,steep,bearing,sharp],i)=>{
  const k=2*Math.PI/length,a=bearing*Math.PI/180;
  return {k,amp:length*steep,kx:k*Math.sin(a),ky:k*Math.cos(a),omega:Math.sqrt(G*k),sharp,phase:i*1.731,wind:sharp?0:1,length};
});
export const SEA_WAVES=Object.freeze(WAVES.map(w=>Object.freeze({length:w.length,speed:w.omega/w.k})));

const ZENITH=[176,190,172],LOW=[228,232,219],DEEP=[92,122,100],MIST=[220,228,212],FOAM=[241,238,229];

// width,height: the sea in samples, row 0 at the horizon. across: how many times wider one
// sample is than it is tall, on the screen.
export function createSea(width,height,across=1){
  const data=new Uint8ClampedArray(width*height*4),r=rng(77),T=64,table=Float32Array.from({length:T*T},()=>r());
  const noise=(u,v)=>{const ui=Math.floor(u),vi=Math.floor(v),tu=smooth(u-ui),tv=smooth(v-vi),x0=ui&63,x1=ui+1&63,y0=(vi&63)*T,y1=(vi+1&63)*T;
    return (table[y0+x0]*(1-tu)+table[y0+x1]*tu)*(1-tv)+(table[y1+x0]*(1-tu)+table[y1+x1]*tu)*tv};
  // Where each row lies on the water, and how much of each wave a sample there can still hold.
  const focal=height/Math.tan(REACH),dist=new Float32Array(height),keep=new Float32Array(height*WAVES.length);
  for(let j=0;j<height;j++){
    const angle=(j+.5)/height*REACH+.0035,z=EYE/Math.tan(angle);dist[j]=z;
    const tall=focal*EYE/(z*z);   // samples per metre along the line of sight
    WAVES.forEach((w,n)=>{keep[j*WAVES.length+n]=smooth(clamp((w.length*tall-1.6)/4,0,1))/(1+z/300)});
  }
  // clock: seconds. town: {data,width,height,horizon} — the picture of the stage at the sea's
  // sample size with the horizon at row `horizon`, how large the town stands in it (`size`, 1 when
  // near) and how much of it the haze leaves to be mirrored (`seen`), or null. shore[x]: the row of that picture
  // where the town meets the water in column x, or -1. A moving town also gives `stir`, `heading`,
  // and where it stands: `centre` (column), `half` (half its width in columns), `foot` (row).
  // drift: how far the viewer has moved over the water, in metres ({x,z}); the waves stay where they are.
  function draw(clock,town=null,shore=null,drift=null){
    const driftX=drift?.x??0,driftZ=drift?.z??0;
    const size=town?.size??1,seen=town?.seen??1,count=WAVES.length;
    // The town moving through the water: it pushes water ahead of it and sends waves out round
    // itself, more on the side it moves toward. `stir` is how hard (0 to 1), `heading` is 1 when
    // it comes toward the viewer and -1 when it goes off. Nothing is drawn for it: the slopes
    // of these waves are added to the sea's, and the same light falls on them.
    let stir=town?.stir??0,bodyX=0,bodyZ=0,half=1,deep=1,bodyK=0,bodyW=0,bodyA=0,bodyLength=1;const heading=town?.heading??1;
    if(stir>.004&&town.half>0){
      const row=clamp(Math.round(town.foot-town.horizon),0,height-1);bodyZ=dist[row];
      const per=bodyZ*across/focal;half=Math.max(.5,town.half*per);deep=half*.5;bodyX=(town.centre+.5-width/2)*per;
      const tall=focal*EYE/(bodyZ*bodyZ),length=Math.max(half*.8,5/tall);   // long enough to be seen at that distance
      bodyLength=length;bodyK=2*Math.PI/length;bodyW=Math.sqrt(G*bodyK);bodyA=stir*length*.02;
    }else stir=0;
    const sinP=new Float32Array(count),cosP=new Float32Array(count),sinD=new Float32Array(count),cosD=new Float32Array(count),gain=new Float32Array(count);
    for(let j=0,o=0;j<height;j++){
      const z=dist[j],step=z*across/focal,x0=(.5-width/2)*step,fog=1-Math.exp(-z/190);
      for(let n=0;n<count;n++){
        const w=WAVES[n],p=w.kx*(x0+driftX)+w.ky*(z+driftZ)-w.omega*clock+w.phase,d=w.kx*step;
        sinP[n]=Math.sin(p);cosP[n]=Math.cos(p);sinD[n]=Math.sin(d);cosD[n]=Math.cos(d);gain[n]=keep[j*count+n]*w.amp;
      }
      for(let i=0;i<width;i++,o+=4){
        const x=x0+i*step;
        // Wind lies on the water in patches that drift: there the short waves stand, elsewhere it is smooth.
        const gust=.3+.7*smooth(clamp(noise((x+driftX)*.012+clock*.02+9,(z+driftZ)*.006-clock*.035)*1.7-.35,0,1));
        let sx=0,sy=0,lift=0;
        for(let n=0;n<count;n++){
          const w=WAVES[n],s=sinP[n],c=cosP[n];
          if(gain[n]>0){
            const a=gain[n]*(w.wind?gust:1);
            // slope of a·cosθ, with the second harmonic that narrows a swell's crest
            const slope=w.sharp?-a*(s+2*w.k*a*1.3*s*c):-a*s;
            sx+=slope*w.kx;sy+=slope*w.ky;if(w.sharp)lift+=a*c;
          }
          sinP[n]=s*cosD[n]+c*sinD[n];cosP[n]=c*cosD[n]-s*sinD[n];
        }
        let churn=0;
        if(stir){
          const u=(x-bodyX)/half,v=(z-bodyZ)/deep,ring=Math.sqrt(u*u+v*v);
          if(ring>.75&&ring<7){
            const away=(ring-1)*half,ahead=.5-.5*heading*v/ring;   // 1 on the side the town moves toward
            const fall=Math.exp(-Math.max(0,away)/(half*2.6))*smooth(clamp((ring-.75)/.3,0,1));
            // The crests are not rings: the water they cross is uneven, so they run ahead here and lag there.
            const a=bodyA*fall*(.1+.9*ahead*ahead)*(.55+.9*noise(x*.09+31,z*.05+clock*.05)),slope=-a*bodyK*Math.sin(bodyK*(away+(noise(x*.02+7,z*.012+13)-.5)*bodyLength*1.5)-bodyW*clock);
            const gx=u/half,gy=v/deep,gl=1/Math.sqrt(gx*gx+gy*gy);
            sx+=slope*gx*gl;sy+=slope*gy*gl;churn=fall*ahead*stir;
          }
        }
        const inv=1/Math.sqrt(sx*sx+sy*sy+1),d=1/Math.sqrt(x*x+z*z+EYE*EYE),vx=-x*d,vy=-z*d,vz=EYE*d;
        const facing=Math.max(0,(-sx*vx-sy*vy+vz)*inv),up=clamp(2*facing*inv-vz,0,1);
        const mirror=.02+.98*Math.pow(1-facing,5),high=smooth(clamp(up*2.2,0,1));
        let r=LOW[0]+(ZENITH[0]-LOW[0])*high,g=LOW[1]+(ZENITH[1]-LOW[1])*high,b=LOW[2]+(ZENITH[2]-LOW[2])*high,wash=0;
        if(town&&shore){
          const edge=shore[i];
          if(edge>=0){
            const below=j+town.horizon-edge;
            if(below>=0){
              // The face that mirrors the sky here mirrors the town instead, a little off where a flat sea would.
              const row=Math.round(edge-below*1.12+sy*(26+below*5)*size),col=Math.round(i+sx*(10+below*2)*size);
              if(row>=0&&row<town.height&&col>=0&&col<width){
                const q=(row*town.width+col)*4,a=town.data[q+3]/255*clamp(1.15-below/(town.height*.62),0,1)*seen;
                r+=(town.data[q]-r)*a;g+=(town.data[q+1]-g)*a;b+=(town.data[q+2]-b)*a;
              }
              // Where the swell lifts against the rock the water whitens, unevenly, and falls back.
              // It comes in, stands a moment and draws back, each stretch of shore in its own time.
              const beat=clock*.8+noise(i*.07+5,2)*9,reach=(1.2+4.3*smooth((Math.sin(beat)+1)/2))*(1+stir*(heading>0?2.2:-.6));   // piled up on the side it moves toward, drawn off on the other
              if(below<reach)wash=clamp(.3+lift*1.4+stir*(heading>0?.9:-.25),0,1)*(.3+.7*smooth((Math.cos(beat)+1)/2))*smooth(clamp(noise(i*.21+3,clock*.3+i*.02)*2-.45,0,1))*(1-below/reach);
            }
          }
        }
        r=r*mirror+DEEP[0]*(1-mirror);g=g*mirror+DEEP[1]*(1-mirror);b=b*mirror+DEEP[2]*(1-mirror);
        if(wash){r+=(FOAM[0]-r)*wash*.7;g+=(FOAM[1]-g)*wash*.7;b+=(FOAM[2]-b)*wash*.7}
        data[o]=r+(MIST[0]-r)*fog;data[o+1]=g+(MIST[1]-g)*fog;data[o+2]=b+(MIST[2]-b)*fog;data[o+3]=255;
      }
    }
    return data;
  }
  return {width,height,data,draw};
}
