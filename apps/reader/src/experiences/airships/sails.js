// 空船: cloth for the sails of the chosen ship. Pure: no DOM, no WebGL.
// A sail is not moved by a formula. It is a grid of points that keep their distances (cloth does
// not stretch), held where the sail is bent to its spars, with weight, in a wind that pushes on
// each small face by how squarely the face stands to it. Everything seen (the belly, the edge
// drawing in, a wave running aft when the wind eases, the folds of a slack sail) comes out of
// that, and nothing is drawn on top. Turbulence changes the wind only; it never moves a point.
import {STRIDE} from './model.js?v=airships2';

const STEP=1/90,PASSES=7,DAMP=.992,GRAVITY=-9.8,DENSITY=.6,PUSH=2.3;

// The wind at a place and a time, in the ship's own frame (bow +x, up +y): from the quarter, so
// that it fills a square sail and a sail set fore and aft alike. It rises and falls slowly on two
// periods that do not line up, now and then drops to a lull, and carries slow eddies downwind.
export function windAt(x,y,z,time,phase=0,out=[0,0,0]){
  const slow=.5+.5*(.6*Math.sin(time*.37+phase)+.4*Math.sin(time*.23+phase*1.7));
  const lull=Math.min(1,Math.max(0,Math.sin(time*.21+phase*2.3)-.5)/.3),ease=1-.86*lull*lull*(3-2*lull);
  const eddy=1+.34*Math.sin(.9*(x*.72+z*.69)+.5*y-time*1.7+phase)+.16*Math.sin(1.7*y-.6*x-time*1.1);
  const v=5.6*(.42+.58*slow)*ease*eddy,veer=.3*Math.sin(time*.29+phase*.7);
  out[0]=v*(.72-veer*.69);out[1]=v*.04*Math.sin(time*.5+phase);out[2]=v*(.69+veer*.72);
  return out;
}

// desc: {nu,nv, flat(q,t)->[x,y,z] (the sail laid flat between its spars), uv(q,t)->[u,v],
//   surface, col, glow, held:[[iq,it]…] points bent to a spar, battens:[it…] rows stiffened by a
//   batten, tethers:[[iq,it,radius]…] points that may stray only so far from where they lie flat,
//   slack: how much wider the cloth is cut than the space between its spars}.
export function createCloth(desc,phase=0){
  const {nu,nv,flat,uv,surface,col,glow=.42,held=[],battens=[],tethers=[],slack=1.05}=desc;
  const cols=nu+1,rows=nv+1,n=cols*rows,id=(i,j)=>j*cols+i;
  const pos=new Float64Array(n*3),prev=new Float64Array(n*3),home=new Float64Array(n*3),w=new Float64Array(n).fill(1),force=new Float64Array(n*3),mass=new Float64Array(n);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const p=flat(i/nu,j/nv),k=id(i,j)*3;home[k]=p[0];home[k+1]=p[1];home[k+2]=p[2]}
  pos.set(home);prev.set(home);
  for(const [i,j] of held)w[id(i,j)]=0;
  const stiff=new Set(battens),links=[];
  const far=(a,b)=>Math.hypot(home[a*3]-home[b*3],home[a*3+1]-home[b*3+1],home[a*3+2]-home[b*3+2]);
  const link=(a,b,k,grow=1)=>links.push(a,b,far(a,b)*grow,k);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=id(i,j),rod=stiff.has(j);
    if(i<nu)link(a,id(i+1,j),1,rod?1:slack);
    if(j<nv)link(a,id(i,j+1),1,1.012);
    if(i<nu&&j<nv){link(a,id(i+1,j+1),.6,(1+slack)/2);link(id(i+1,j),id(i,j+1),.6,(1+slack)/2)}
    // Cloth bends easily; a batten does not bend at all, so its row is tied end to end as well.
    if(i<nu-1)link(a,id(i+2,j),rod?1:.12,rod?1:slack);
    if(j<nv-1)link(a,id(i,j+2),.12,1.012);
    if(rod)for(let k=3;i+k<=nu;k+=3)link(a,id(i+k,j),1);
  }
  const L=new Float64Array(links),tris=[];
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=id(i,j),b=id(i+1,j),c=id(i+1,j+1),d=id(i,j+1);tris.push(a,b,c,a,c,d)}
  // The weight of each point is the cloth around it.
  for(let t=0;t<tris.length;t+=3){const [a,b,c]=[tris[t],tris[t+1],tris[t+2]],area=triArea(home,a,b,c)*DENSITY/3;mass[a]+=area;mass[b]+=area;mass[c]+=area}
  const hold=tethers.map(([i,j,r])=>[id(i,j),r]);
  const vertices=new Float32Array(n*STRIDE),indices=new Uint32Array(tris);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const k=id(i,j)*STRIDE,t=uv(i/nu,j/nv);vertices[k+6]=t[0];vertices[k+7]=t[1];vertices[k+8]=col[0];vertices[k+9]=col[1];vertices[k+10]=col[2];vertices[k+11]=surface;vertices[k+12]=glow}
  const air=[0,0,0];let time=0,owed=0;

  function tick(){
    force.fill(0);
    for(let t=0;t<tris.length;t+=3){
      const a=tris[t]*3,b=tris[t+1]*3,c=tris[t+2]*3;
      const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const twice=Math.hypot(nx,ny,nz);if(twice<1e-9)continue;nx/=twice;ny/=twice;nz/=twice;
      windAt((pos[a]+pos[b]+pos[c])/3,(pos[a+1]+pos[b+1]+pos[c+1])/3,(pos[a+2]+pos[b+2]+pos[c+2])/3,time,phase,air);
      // The air as the face meets it: the wind less the face's own movement (this is what stills a sail).
      const rx=air[0]-(pos[a]-prev[a]+pos[b]-prev[b]+pos[c]-prev[c])/(3*STEP),ry=air[1]-(pos[a+1]-prev[a+1]+pos[b+1]-prev[b+1]+pos[c+1]-prev[c+1])/(3*STEP),rz=air[2]-(pos[a+2]-prev[a+2]+pos[b+2]-prev[b+2]+pos[c+2]-prev[c+2])/(3*STEP);
      const f=PUSH*(twice/2)*(nx*rx+ny*ry+nz*rz)/3;
      for(const p of [a,b,c]){force[p]+=nx*f;force[p+1]+=ny*f;force[p+2]+=nz*f}
    }
    for(let p=0;p<n;p++){
      if(!w[p])continue;const k=p*3,m=mass[p]||1e-3;
      for(let d=0;d<3;d++){const x=pos[k+d],v=(x-prev[k+d])*DAMP;prev[k+d]=x;pos[k+d]=x+v+(force[k+d]/m+(d===1?GRAVITY:0))*STEP*STEP}
    }
    for(let pass=0;pass<PASSES;pass++){
      for(let l=0;l<L.length;l+=4){
        const a=L[l],b=L[l+1],ka=a*3,kb=b*3,wa=w[a],wb=w[b];if(!wa&&!wb)continue;
        const dx=pos[kb]-pos[ka],dy=pos[kb+1]-pos[ka+1],dz=pos[kb+2]-pos[ka+2],d=Math.hypot(dx,dy,dz)||1e-9;
        const s=L[l+3]*(d-L[l+2])/d/(wa+wb);
        pos[ka]+=dx*s*wa;pos[ka+1]+=dy*s*wa;pos[ka+2]+=dz*s*wa;pos[kb]-=dx*s*wb;pos[kb+1]-=dy*s*wb;pos[kb+2]-=dz*s*wb;
      }
      for(const [p,r] of hold){const k=p*3,dx=pos[k]-home[k],dy=pos[k+1]-home[k+1],dz=pos[k+2]-home[k+2],d=Math.hypot(dx,dy,dz);
        if(d>r){const s=r/d;pos[k]=home[k]+dx*s;pos[k+1]=home[k+1]+dy*s;pos[k+2]=home[k+2]+dz*s}}
    }
    time+=STEP;
  }
  function write(){
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const p=id(i,j),k=p*STRIDE,a=id(Math.max(0,i-1),j)*3,b=id(Math.min(nu,i+1),j)*3,c=id(i,Math.max(0,j-1))*3,d=id(i,Math.min(nv,j+1))*3;
      const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[d]-pos[c],vy=pos[d+1]-pos[c+1],vz=pos[d+2]-pos[c+2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;
      vertices[k]=pos[p*3];vertices[k+1]=pos[p*3+1];vertices[k+2]=pos[p*3+2];vertices[k+3]=nx/l;vertices[k+4]=ny/l;vertices[k+5]=nz/l;
    }
    return vertices;
  }
  return {
    vertices,indices,count:n,
    // Time passes in equal steps whatever the frame rate; a slow frame is not made up for at once.
    advance(seconds){owed=Math.min(owed+seconds,4*STEP);let done=0;while(owed>=STEP){tick();owed-=STEP;done++}if(done)write();return done},
    // The sail as it stands after the wind has had it for a while: what a still picture shows.
    settle(seconds=5){for(let k=0;k<seconds/STEP;k++)tick();return write()},
    point:(i,j)=>{const k=id(i,j)*3;return [pos[k],pos[k+1],pos[k+2]]},
    get time(){return time},
  };
}
function triArea(p,a,b,c){
  const ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2];
  return Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;
}

// How a ship rides the air. Nothing here says where the ship is at a time: the ship has mass, it hangs
// below what lifts it, and so it comes back upright like a pendulum; the wind on its sails and sides
// heels it and trims it, and rising and sinking air lifts it, bow first. The wind is the same wind
// that fills its sails (windAt), and only the air is varied. A long ship answers slowly; sails damp
// the roll, as they do on a yacht.
//   heel   about the long axis, to leeward (rad)
//   trim   about the beam (rad)
//   heave  up and down (m)
//   yaw    the head falling off or coming up (rad)
const RIDE={step:1/30,most:6,v0:5};
const lift=(s,t,phase)=>.55*Math.sin(.19*t-.12*s+phase*1.3)+.3*Math.sin(.31*t-.2*s+phase*2.9)+.15*Math.sin(.53*t-.33*s+phase*.6);
export function createRide({L=10,sails=0,bag=false,phase=0}={}){
  const roll=3+.22*L,periods={heel:roll,trim:roll*1.6,heave:roll*2.4+4};
  const damp={heel:sails?.24:bag?.16:.1,trim:.3,heave:.42};
  const lean=sails?.045:bag?.026:.014,nose=sails?.012:.006,rise=.45+.035*L,swing=sails?.03:.012;
  const s={heel:0,trim:0,heave:0,yaw:0},v={heel:0,trim:0,heave:0},w=[0,0,0];let time=0,owed=0;
  const push=(k,want,dt)=>{const om=Math.PI*2/periods[k];v[k]+=(om*om*(want-s[k])-2*damp[k]*om*v[k])*dt;s[k]+=v[k]*dt};
  function step(dt){
    time+=dt;windAt(0,L*.3,0,time,phase,w);
    const beam=w[2]*Math.abs(w[2])/(RIDE.v0*RIDE.v0),along=w[0]*Math.abs(w[0])/(RIDE.v0*RIDE.v0);
    const fore=lift(L/2,time,phase),aft=lift(-L/2,time,phase);
    push('heel',lean*beam,dt);push('trim',-nose*along+.02*(fore-aft),dt);push('heave',rise*(fore+aft)/2,dt);
    // The head comes up into a gust and falls off in a lull; a hull turns slowly.
    s.yaw+=(-swing*(beam-.5)-s.yaw)*dt/(4+.3*L);
  }
  return {
    advance(seconds){owed+=Math.max(0,seconds);let n=0;while(owed>=RIDE.step&&n<RIDE.most){step(RIDE.step);owed-=RIDE.step;n++}if(owed>RIDE.step)owed=0;return n},
    settle(seconds=40){for(let t=0;t<seconds;t+=RIDE.step)step(RIDE.step)},
    get heel(){return s.heel},get trim(){return s.trim},get heave(){return s.heave},get yaw(){return s.yaw},get time(){return time},periods,
  };
}
