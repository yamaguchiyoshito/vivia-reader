// ホーム: the picture, as one fragment shader (DESIGN.md, ホーム). Planes are met analytically,
// the train is a distance field; the room behind each window is found from the ray alone.
// Lengths are metres. No real railway's vehicle or livery is copied.
export const VERTEX='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const SOURCE=`precision highp float;
uniform vec2 R;
uniform float XH, LEN, NSLOT, T, YAW, FOC, DOOR, NIGHT, AGE, BOB;
uniform vec4 DIM;
uniform vec3 CAMP;
uniform sampler2D TXT;
const vec3 WARM=vec3(.98,.94,.84);
const float ZE=2.0;      // platform edge
const float ZN=2.45;     // train near side
const float ZF=5.05;     // train far side
const float ZC=3.75;     // track centre
const float ZW=5.9;      // low fence beyond the track
const float PIT=-1.1;
const float CAN=3.25;    // canopy height
const float PER=1.55;    // one window slot
const float NOSE=1.0;
const float CEND=-2.5;   // the canopy stops here: beyond it the platform is under the sky
const float SX0=-9.5;
const float SX1=-1.5;
const vec3 SL=vec3(-5.5,2.5,7.6);    // from the nose to the first slot
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float ss(float a,float b,float x){return smoothstep(a,b,x);}

// ---- the train: one window per page, one door per car --------------------
float slotKind(float i){ if(i<0.||i>=NSLOT) return -1.; float j=mod(i,9.); return (j<.5||abs(j-4.)<.5)?0.:1.; }
float glassAt(float x,float y,float grow){
  float s=(XH-NOSE-x)/PER, i=floor(s), f=fract(s), k=slotKind(i);
  if(k<0.) return 0.;
  float e=.012;
  if(k>.5){
    float wx=ss(.13-grow-e,.13-grow+e,f)*ss(.87+grow+e,.87+grow-e,f);
    float wy=ss(.95-grow*PER-e,.95-grow*PER+e,y)*ss(2.0+grow*PER+e,2.0+grow*PER-e,y);
    return wx*wy;
  }
  // a door of two leaves: the panes give a little light, the open gap gives all of it
  float open=.4*DOOR, fl=f<.5?f+open:f-open;
  float pane=(ss(.17,.18,fl)*ss(.43,.42,fl)+ss(.57,.58,fl)*ss(.83,.82,fl))*ss(1.0,1.02,y)*ss(1.9,1.88,y);
  float gap=step(abs(f-.5),open)*step(.02,y)*step(y,1.98)*step(.001,DOOR);
  return max(pane*.5*(1.-gap),gap);
}
float sdBox(vec3 q,vec3 b,float r){vec3 a=abs(q)-b;return length(max(a,0.))+min(max(a.x,max(a.y,a.z)),0.)-r;}
float sdTrain(vec3 p){
  p.y-=BOB;
  vec3 q=p-vec3(XH-LEN*.5,1.35,ZC);
  float rake=.10*max(q.y+.4,0.);
  float r=q.y>0.?.40:.12;
  float hz=1.3-.07*ss(-.75,-1.25,q.y)+.035*ss(.05,.0,abs(q.y-1.10));   // the skirt draws in; the gutter stands out
  vec2 dyz=abs(q.yz)-vec2(1.6,hz)+r;
  float dcs=length(max(dyz,0.))+min(max(dyz.x,dyz.y),0.)-r;
  float sl=(XH-NOSE-p.x)/PER;
  float fb=abs(fract(sl/9.+.5)-.5)*9.*PER;
  dcs+=.20*ss(.15,.09,fb)*step(4.5,sl)*step(sl,NSLOT-1.);            // bellows
  float cx=(mod(sl,9.)-4.5)*PER;
  if(sl>0.&&floor(sl/9.)*9.+9.<=NSLOT+.5){
    dcs=min(dcs,sdBox(vec3(cx,p.y-3.03,p.z-ZC),vec3(1.5,.11,.72),.04));                 // cooler
    float vx=(fract(sl/1.4)-.5)*1.4*PER;
    if(abs(cx)>2.3) dcs=min(dcs,sdBox(vec3(vx,p.y-2.99,abs(p.z-ZC)-.5),vec3(.26,.06,.15),.03)); // ventilators
  }
  dcs=min(dcs,length(vec2(p.y-2.90,p.z-(ZC-.98)))-.035);                                // a conduit along the roof
  float dx=abs(q.x)-(LEN*.5-rake);
  float re=.30; vec2 w=vec2(dcs+re,dx+re);
  float body=min(max(w.x,w.y),0.)+length(max(w,0.))-re;
  // at each end: the coupler, and the ribbed beam above it
  float ex=abs(q.x)-LEN*.5;
  body=min(body,sdBox(vec3(ex-.08,p.y+.26,p.z-ZC),vec3(.26,.11,.16),.03));
  body=min(body,sdBox(vec3(ex+.04,p.y-.02,p.z-ZC),vec3(.10,.07,1.12),.02));
  return body;
}
vec3 nTrain(vec3 p){vec2 e=vec2(.004,0.);
  return normalize(vec3(sdTrain(p+e.xyy)-sdTrain(p-e.xyy),sdTrain(p+e.yxy)-sdTrain(p-e.yxy),sdTrain(p+e.yyx)-sdTrain(p-e.yyx)));}

// a page that has no sentence yet keeps its light low
float litOf(float i){
  float j=mod(i,9.); float pg=floor(i/9.)*7.+(j<4.?j-1.:j-2.);
  float w=floor(pg/16.), b=pg-w*16.;
  float v=w<.5?DIM.x:w<1.5?DIM.y:w<2.5?DIM.z:DIM.w;
  return pg>63.5?1.:mod(floor(v/pow(2.,b)+.001),2.)>.5?.05:1.;
}
// light the windows throw on a surface point
float windowWash(vec3 p){
  if(p.x>XH+2.||p.x<XH-LEN-2.||(p.z>ZN-.01&&p.z<ZF+.01&&p.y>-.3)) return 0.;
  float d=abs(p.z-ZN)+abs(p.y-1.45)*.6;
  float sharp=0.;
  for(int k=-2;k<=2;k++){float xx=p.x+float(k)*.22*d; sharp+=glassAt(xx,1.45,.0);}
  sharp/=5.;
  float inRange=ss(XH+.5,XH-1.5,p.x)*ss(XH-LEN-.5,XH-LEN+1.5,p.x);
  float w=mix(sharp,.5*inRange,ss(.3,3.2,d));
  return w/(1.+.55*d*d);
}
vec3 lampPos(float k){return vec3(k*9.+3.5,CAN-.12,.7);}
vec3 headPos(){return vec3(XH+.1,.62,ZC);}
vec3 lampLight(vec3 p,vec3 n){
  vec3 c=vec3(.0045,.0075,.0068);
  float k0=min(floor((p.x-3.5)/9.+.5),-2.);
  for(int k=-1;k<=1;k++){
    vec3 L=lampPos(k0+float(k))-p; float r2=dot(L,L);
    c+=vec3(.78,.9,.86)*max(dot(n,normalize(L)),0.)/(r2+1.5)*.16;
  }
  vec3 L=SL-p; float r2=dot(L,L);
  c+=vec3(.78,.9,.86)*max(dot(n,normalize(L)),0.)/(r2+.5)*.20*step(ZW-.2,p.z);
  return c;
}
vec3 lightAt(vec3 p,vec3 n){
  vec3 c=lampLight(p,n);
  vec3 L=headPos()-p; float r2=dot(L,L);
  float ahead=ss(.0,3.,p.x-XH);
  float cone=pow(max(dot(normalize(-L),vec3(1.,-.03,0.)),0.),3.);
  c+=WARM*ahead*cone*max(dot(n,normalize(L)),0.08)*13./(r2+18.);
  vec3 tp=vec3(XH-LEN-.1,.5,ZC); L=tp-p; r2=dot(L,L);
  float behind=ss(0.,3.,(XH-LEN)-p.x);
  c+=vec3(.9,.16,.1)*behind*max(dot(n,normalize(L)),0.05)*.9/(r2+10.);
  c+=WARM*windowWash(p)*(.35+.65*max(n.y,-n.y*.8))*.62;
  // an open door lays its light across the platform
  if(DOOR>.001&&p.z<ZN&&p.y<.1){
    float sd=(XH-NOSE-p.x)/PER, jd=mod(floor(sd),9.), dz=ZN-p.z;
    float spread=.4*DOOR+dz*.16;
    float m=ss(spread+.10+dz*.45,spread-.10,abs(fract(sd)-.5))*step(-.5,slotKind(floor(sd)))*(1.-step(.5,slotKind(floor(sd))));
    c+=WARM*vec3(1.,.93,.80)*m*DOOR*.42/(1.+.9*dz*dz)*ss(3.4,.4,dz);
  }
  return c;
}
// the lamps as a brushed surface mirrors them: tight across the grain, long along it
vec3 lampGloss(vec3 p,vec3 rd){
  vec3 c=vec3(0.); float k0=min(floor((p.x-3.5)/9.+.5),-2.);
  for(int k=-1;k<=1;k++){
    vec3 L=lampPos(k0+float(k))-p; float r=length(L); vec3 v=rd-L/r;
    c+=vec3(.78,.9,.86)*exp(-(v.x*v.x*70.+v.y*v.y*5.+v.z*v.z*70.))/(1.+r*.25);
  }
  return c;
}
vec3 sky(vec3 d){
  float az=atan(d.x,d.z), el=d.y/max(length(d.xz),1e-3);
  vec3 glow=mix(vec3(.024,.029,.027),vec3(.0035,.006,.008),ss(0.,.45,el));
  glow*=.75+.6*vn(vec2(az*2.5+el*3.,el*9.));
  // low roofs, a few taller ones, all of it half dissolved in haze
  float u=az*120.; float c0=floor(u), f=fract(u);
  float hA=.005+.009*h1(c0)+.004*vn(vec2(az*9.,2.));
  float gable=(1.-abs(f-.5)*2.)*.004*step(.5,h1(c0+31.));
  float tall=step(.955,h1(c0+11.))*(.010+.018*h1(c0+5.))*ss(.0,.12,f)*ss(1.,.88,f);
  float roof=hA+gable+tall;
  float cov=ss(roof+.0014,roof-.0014,el);
  vec3 town=mix(vec3(.004,.006,.006),glow,.42);
  vec2 g=vec2(az*420.,el*900.); vec2 id=floor(g);
  float on=step(.9,h2(id))*ss(.5,.1,length(fract(g)-.5))*step(.001,el)*step(el,roof-.002);
  town+=mix(WARM,vec3(.7,.86,.9),step(.7,h2(id+3.)))*on*.045*NIGHT;
  vec3 c=mix(glow,town,cov);
  return mix(c,vec3(.0035,.005,.005),ss(.001,-.001,el));
}
// the room behind the glass (interior mapping: the ray goes on into a box)
vec3 interior(vec3 p,vec3 d,float lit){
  float z1=ZF-.09,y0=.02,y1=2.24;
  float s=(XH-NOSE-p.x)/PER, car=floor(s/9.);
  float xa=XH-NOSE-car*9.*PER, xb=xa-min(9.,NSLOT-car*9.)*PER;
  float t=(z1-p.z)/d.z; int m=1;
  if(d.y>0.){float ty=(y1-p.y)/d.y; if(ty<t){t=ty;m=2;}}
  if(d.y<0.){float ty=(y0-p.y)/d.y; if(ty<t){t=ty;m=3;}}
  if(d.x>0.){float tx=(xa-.06-p.x)/d.x; if(tx<t){t=tx;m=4;}}
  if(d.x<0.){float tx=(xb+.06-p.x)/d.x; if(tx<t){t=tx;m=4;}}
  // the long seat under the far windows
  float tb=(4.52-p.z)/d.z; vec3 qb=p+d*tb; if(tb<t&&qb.y<.93){t=tb;m=5;}
  if(d.y<0.){float tt=(.47-p.y)/d.y; vec3 q2=p+d*tt; if(tt<t&&q2.z>4.05&&q2.z<4.52){t=tt;m=8;}}
  // the rack over it, seen from below
  if(d.y>0.){float tt=(2.04-p.y)/d.y; vec3 q2=p+d*tt; if(tt<t&&q2.z>4.5){t=tt;m=10;}}
  // a pole, two rails, and the straps that hang from them
  float tp=(ZC-p.z)/d.z; vec3 qp=p+d*tp; float sp=(XH-NOSE-qp.x)/PER;
  if(tp<t&&abs(fract(sp+.5)-.5)*PER<.02&&mod(floor(sp+.5),2.)<.5){t=tp;m=6;}
  for(int k=0;k<2;k++){
    float zr=k==0?4.3:3.2;
    float tr=(zr-p.z)/d.z; vec3 qr=p+d*tr;
    if(tr<t){
      float fx=(fract(qr.x/.33)-.5)*.33;
      float strap=step(abs(fx),.011)*step(1.80,qr.y)*step(qr.y,2.07);
      float ring=step(abs(length(vec2(fx,qr.y-1.73))-.058),.013);
      if(abs(qr.y-2.08)<.013){t=tr;m=7;}
      else if(strap+ring>.5){t=tr;m=9;}
    }
  }
  vec3 q=p+d*t; vec3 col;
  float down=mix(.42,1.,ss(.1,2.1,q.y));               // the light comes from the ceiling
  if(m==1){
    float f=fract((XH-NOSE-q.x)/PER);
    float g=ss(.13,.15,f)*ss(.87,.85,f)*ss(1.02,1.04,q.y)*ss(1.98,1.96,q.y);
    col=vec3(.50)*down;
    if(g>.5){ col=sky(d)*1.2/(.72*lit)+vec3(.006)+vec3(.16)*ss(.05,.0,abs(q.y-1.9))+vec3(.03)*ss(1.5,1.98,q.y); down=1.; }
  }
  else if(m==2){ col=vec3(.5+2.6*ss(.11,.07,abs(q.z-ZC))); down=1.; }
  else if(m==3){ col=vec3(.17+.12*exp(-pow((q.z-ZC)*1.6,2.))); }
  else if(m==4){ col=vec3(.42)*down; col=mix(col,vec3(.08),ss(.42,.40,abs(q.z-ZC))*ss(1.98,1.95,q.y)); }
  else if(m==5){ col=vec3(.105,.20,.155)*(.75+.5*ss(.6,.93,q.y))*(.9+.2*vn(q.xy*vec2(40.,6.))); col*=1.-.5*ss(.012,.0,abs(fract(q.x/.46)-.5)-.488); }
  else if(m==8){ col=vec3(.12,.22,.17); }
  else if(m==10){ col=vec3(.30)*(.6+.4*step(.5,fract(q.z*22.))); }
  else if(m==6){ col=vec3(.42); }
  else if(m==7){ col=vec3(.45); }
  else { col=vec3(.44,.43,.40); }
  float ao=ss(0.,.3,min(abs(q.x-xa),abs(q.x-xb)))*.2+.8;
  vec3 tint=mix(vec3(.80,.88,.90),vec3(1.,.93,.80),ss(.3,1.,lit));  // warm when lit
  return WARM*tint*col*(m==1||m==4?down:1.)*ao*.72*lit/(m==2?1.:1.);
}
vec3 platformRefl(vec3 o,vec3 d){
  float tb=1e9; vec3 c=sky(d);
  if(d.y<0.){float t=-o.y/d.y; vec3 q=o+d*t; if(q.z<ZE){tb=t; c=vec3(.2)*lampLight(q,vec3(0,1,0))*3.2;}}
  if(d.y>0.){float t=(CAN-o.y)/d.y; vec3 q=o+d*t; if(q.z<2.3&&q.x<CEND&&t<tb){tb=t;
    c=vec3(.105)*(1.-.45*ss(.12,.06,abs(fract(q.x/3.)-.5)))*lampLight(q,vec3(0,-1,0))*2.6;
    float k0=min(floor((q.x-3.5)/9.+.5),-1.); vec3 lp=lampPos(k0);
    c+=vec3(.6,.72,.68)*ss(.62,.56,abs(q.x-lp.x))*ss(.08,.05,abs(q.z-lp.z))*.3;}}
  for(int k=0;k<8;k++){
    vec2 cc=vec2(-4.5-9.*float(k),1.2); vec2 oc=o.xz-cc; float a=dot(d.xz,d.xz),b=dot(oc,d.xz),c0=dot(oc,oc)-.0144;
    float disc=b*b-a*c0; if(disc>0.){float t=(-b-sqrt(disc))/a; float y=o.y+d.y*t;
      if(t>0.&&t<tb&&y>0.&&y<CAN){tb=t; vec3 q=o+d*t; c=vec3(.11)*lampLight(q,vec3((q.xz-cc)/.12,0.).xzy)*3.;}}
  }
  return c;
}
float segd(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
float REFLPASS=0.;
float inR(float x,float y,float x0,float x1,float y0,float y1,float e){return ss(x0-e,x0+e,x)*ss(x1+e,x1-e,x)*ss(y0-e,y0+e,y)*ss(y1+e,y1-e,y);}
vec3 trainShade(vec3 p,vec3 n,vec3 d){
  p.y-=BOB;
  float s=(XH-NOSE-p.x)/PER, i=floor(s), f=fract(s), kind=slotKind(i), y=p.y, j=mod(i,9.);
  bool side=n.z<-.6;
  float dist=length(p-CAMP), near=ss(1.7,3.8,.058*R.y*FOC/dist);   // ribs thinner than two pixels melt into the sheet
  // ---- relief: pressed ribs, sheets that are never quite flat
  float band=ss(.06,.10,y)*ss(.84,.80,y)+ss(2.08,2.12,y)*ss(2.40,2.36,y);
  vec3 nb=n;
  if(side){
    nb.y+=band*near*.75*cos(y/.058*6.2832);
    nb.x+=(vn(vec2(p.x*1.3,y*1.1))-.5)*.16+(vn(vec2(p.x*5.,y*3.))-.5)*.05;
    nb.y+=(vn(vec2(p.x*1.1+7.,y*1.4))-.5)*.10;
    nb=normalize(nb);
  }
  vec3 rd=reflect(d,nb);
  float fres=min(.05+.95*pow(1.-max(dot(-d,nb),0.),5.),.45);
  float grain=.94+.12*vn(vec2(p.x*.5,y*60.)); float matte=1.-ss(2.45,2.75,y);
  // ---- what time leaves: dust from the track, runs under the corners, soot on the roof
  float run=ss(.52,.8,vn(vec2(p.x*7.,y*.3+3.)))*ss(1.0,.3,y)*ss(-.2,.5,y);
  float grime=AGE*clamp(.75*ss(.75,-.25,y)*(.45+.55*vn(vec2(p.x*.7,y*2.)))+.55*run+.6*ss(2.5,3.0,y),0.,1.);
  float sheet=.90+.20*h1(i*3.7+(y>.9?1.:0.)+(y>2.05?2.:0.));          // each sheet a slightly different grey
  float alb=.20*grain*sheet*(1.-.62*grime);
  alb*=mix(1.,.55,ss(2.55,2.9,y));
  if(y>2.92) alb*=.75+.25*step(.5,fract(p.x/.09));                    // fins of the cooler
  float seam=ss(.010,.0,abs(f-.0)*PER)+ss(.010,.0,abs(1.-f)*PER);
  float rivet=ss(.011,.005,length(vec2((min(f,1.-f)-.03)*PER,(fract(y/.11)-.5)*.11)))*near*step(.84,y)*step(y,2.08);
  alb*=1.-.55*seam*step(-.5,kind);
  alb*=1.-.3*(ss(.012,.0,abs(y-.86))+ss(.012,.0,abs(y-2.06)));
  vec3 c=vec3(alb)*lightAt(p,nb)*3.2;
  c+=lampGloss(p,rd)*(.34+.6*fres)*grain*matte*(1.-.75*grime);
  c+=sky(rd)*fres*step(0.,rd.y)*.8*matte*(1.-.6*grime);
  c+=vec3(.010,.015,.017)*(max(nb.y,0.)*1.6*ss(2.3,2.7,y)+.5*ss(.02,.0,abs(y+.2)));
  if(side){
    vec3 top=lightAt(p,normalize(vec3(0.,1.,-.5)))*3.;
    float ledge=ss(.016,.0,abs(y-.905))+.8*ss(.014,.0,abs(y-2.47))+.5*ss(.012,.0,abs(y-.03));
    c+=vec3(.40)*top*ledge;
    c+=vec3(.5)*top*rivet;
    c*=1.-.45*ss(.05,.0,2.43-y)*step(y,2.43);                         // shade under the gutter
    // a hand rail at each side of a door
    if(kind>.5&&(abs(j-1.)<.5||abs(j-5.)<.5||abs(j-3.)<.5||j>7.5)){
      float hx=(abs(j-1.)<.5||abs(j-5.)<.5)?f-.045:f-.955;
      float bar=ss(.012,.006,abs(hx)*PER)*step(1.02,y)*step(y,1.52);
      float shd=ss(.05,.0,abs(hx*PER+.03))*step(1.0,y)*step(y,1.54);
      c*=1.-.4*shd*near; c=mix(c,vec3(.30)*top+lampGloss(p,rd)*.5,bar*near);
    }
    if(kind>.5){
      // the pane sits back in the wall: the ray goes on to it, and may land on the reveal instead
      float dep=.06; vec3 pg=p+d*(dep/max(d.z,.08)); float fg=(XH-NOSE-pg.x)/PER-i, yg=pg.y;
      float hole=inR(f,y,.115,.885,.935,2.015,.004);
      float pane=inR(fg,yg,.115,.885,.935,2.015,.003);
      float lit=litOf(i);
      vec3 room=interior(pg,d+vec3(0.,0.,1e-4),lit);
      vec3 glass=room+lampGloss(pg,rd)*.35+vec3(.012,.018,.017)*fres*4.;
      if(lit<.5) glass+=platformRefl(pg,reflect(d,n))*.55;
      float gasket=1.-inR(fg,yg,.127,.873,.953,1.997,.004);
      glass=mix(glass,vec3(.005),gasket);
      vec3 rev=vec3(alb)*(yg>2.015?lightAt(p,vec3(0,-1,0))*.9:yg<.935?top*1.9:lightAt(p,vec3(fg<.5?-1.:1.,0.,-.2))*2.2);
      rev+=WARM*.02*lit;
      c=mix(c,mix(rev,glass,pane),hole);
      // the blind that says where this train ends
      if(abs(j-2.)<.5||(NSLOT<3.5&&j<1.5)){
        vec2 tuv=vec2((.90-f)/.80,(y-2.115)/.25);
        if(tuv.x>-.03&&tuv.x<1.03&&tuv.y>-.12&&tuv.y<1.12){
          c=vec3(.012)*top;
          if(tuv.x>0.&&tuv.x<1.&&tuv.y>0.&&tuv.y<1.) c=mix(vec3(.004,.005,.005),WARM*vec3(1.,.95,.84)*1.15,texture2D(TXT,tuv).r);
        }
      }
    } else if(kind>-.5){
      float dep=.075; vec3 pd=p+d*(dep/max(d.z,.08)); float fd=(XH-NOSE-pd.x)/PER-i, yd=pd.y;
      float hole=inR(f,y,.095,.905,.0,2.0,.004);
      float inside=inR(fd,yd,.095,.905,.0,2.0,.003);
      c*=1.-.5*(inR(f,y,.07,.93,-.03,2.04,.004)-hole);                 // the frame round the door
      c+=vec3(.35)*top*ss(.02,.0,abs(y-2.07))*step(.06,f)*step(f,.94); // a drip rail over it
      float open=.4*DOOR, fl=fd<.5?fd+open:fd-open;
      float gap=step(abs(fd-.5),open)*step(.001,DOOR);
      float pane=inR(fl,yd,.17,.43,1.0,1.9,.004)+inR(fl,yd,.57,.83,1.0,1.9,.004);
      float prs=inR(fl,yd,.14,.46,.12,.86,.004)+inR(fl,yd,.54,.86,.12,.86,.004);  // a pressed panel in each leaf
      vec3 leaf=vec3(alb*(.86+.1*prs))*lightAt(pd,nb)*3.2+lampGloss(pd,rd)*(.25+.5*fres)*(1.-.6*grime);
      leaf*=1.-.75*ss(.008,.0,abs(fl-.5)*PER);
      leaf+=vec3(.25)*top*ss(.012,.0,abs(yd-.10))*step(.1,fl)*step(fl,.9);  // kick strip
      vec3 room=interior(pd,d+vec3(0.,0.,1e-4),1.);
      vec3 pglass=room*.55+lampGloss(pd,rd)*.35;
      pglass=mix(pglass,vec3(.005),1.-(inR(fl,yd,.18,.42,1.015,1.885,.004)+inR(fl,yd,.58,.82,1.015,1.885,.004)));
      leaf=mix(leaf,pglass,pane);
      vec3 rev=vec3(alb)*(yd>2.0?lightAt(p,vec3(0,-1,0))*.8:yd<.0?top*2.2:lightAt(p,vec3(fd<.5?-1.:1.,0.,-.2))*1.6);
      rev+=WARM*.05*DOOR;
      c=mix(c,mix(rev,mix(leaf,room*1.2,gap),inside),hole);
    }
  }
  if(abs(n.x)>.35){
    bool front=n.x>0.; float dz=p.z-ZC, az=abs(dz);
    vec3 top=lightAt(p,normalize(vec3(n.x,1.,0.)))*3.;
    // the door in the middle of the face, and a window at each side
    float gdoor=inR(az,y,-1.,.36,.08,2.14,.004);
    c*=1.-.6*(inR(az,y,-1.,.385,.05,2.17,.004)-gdoor);
    c*=mix(1.,.86,gdoor);
    float gwin=inR(az,y,-1.,.25,1.25,2.0,.005);
    float cab=inR(az,y,.46,1.03,1.25,2.05,.006);
    vec3 glassc=vec3(.007,.010,.010)+sky(rd)*fres*1.5+lampGloss(p,rd)*.3+WARM*.012;
    c=mix(c,vec3(.005),inR(az,y,.44,1.05,1.23,2.07,.004)-cab);
    c=mix(c,glassc,max(cab,gwin));
    float wip=ss(.012,.004,segd(vec2(az,y),vec2(.52,1.27),vec2(.86,1.74)));
    c=mix(c,vec3(.004),wip*cab);
    c+=vec3(.3)*top*(ss(.01,.004,abs(az-.42))*step(.35,y)*step(y,1.05));           // hand rails by the door
    c+=vec3(.25)*top*ss(.012,.0,abs(y-.10))*step(az,.36);
    float rib=.5+.5*cos((y+.02)/.045*6.2832); c*=mix(1.,.55+.9*rib,ss(.07,.05,abs(y-.0))*step(.2,abs(n.x)));
    vec2 fuv=vec2((dz+.66)/1.32,(y-2.33)/.27); if(!front) fuv.x=1.-fuv.x;
    if(fuv.x>-.03&&fuv.x<1.03&&fuv.y>-.1&&fuv.y<1.1){ c=vec3(.012)*top;
      if(fuv.x>0.&&fuv.x<1.&&fuv.y>0.&&fuv.y<1.) c=mix(vec3(.004,.005,.005),WARM*vec3(1.,.95,.84)*1.15,texture2D(TXT,fuv).r); }
    float rl=length(vec2(az-.78,y-.62));
    float disc=ss(.13,.10,rl);
    c=mix(c,vec3(.008),ss(.21,.19,rl)-ss(.15,.14,rl));          // the housing of the lamp
    c+=vec3(.3)*top*(ss(.225,.215,rl)-ss(.21,.20,rl));
    c+=(front?WARM*5.:vec3(.9,.12,.08)*1.1)*disc*(1.-.94*REFLPASS);
    float mk=ss(.05,.035,length(vec2(az-.86,y-2.22)));           // small marker lamps high at the corners
    c+=(front?WARM*.25:vec3(.9,.12,.08)*.5)*mk;
  }
  return c;
}
// what a ray sees
vec3 trace(vec3 o,vec3 d,float refl){
  float tb=1e9; int hit=0; vec3 n=vec3(0);
  if(LEN>0.){
    vec3 bmin=vec3(XH-LEN-.4,-.45,ZN-.06),bmax=vec3(XH+.4,3.25,ZF+.06);
    vec3 t0=(bmin-o)/d,t1=(bmax-o)/d; vec3 a=min(t0,t1),b=max(t0,t1);
    float tn=max(max(a.x,a.y),a.z),tf=min(min(b.x,b.y),b.z);
    if(tn<tf&&tf>0.){
      float t=max(tn,0.);
      for(int k=0;k<90;k++){float h=sdTrain(o+d*t); if(h<.0015){tb=t;hit=1;break;} t+=h*.7; if(t>tf)break;}
    }
    // what carries it: a dark mass between the body and the rails
    bmin=vec3(XH-LEN+.7,-.98,2.72);bmax=vec3(XH-.7,-.2,4.78);
    t0=(bmin-o)/d;t1=(bmax-o)/d;a=min(t0,t1);b=max(t0,t1);
    tn=max(max(a.x,a.y),a.z);tf=min(min(b.x,b.y),b.z);
    if(tn<tf&&tn>0.&&tn<tb){tb=tn;hit=7;}
  }
  if(d.y<0.){float t=-o.y/d.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z<ZE){tb=t;hit=2;}}
  if(d.y<0.){float t=(PIT-o.y)/d.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z>=ZE&&p.z<ZW){tb=t;hit=3;}}
  if(d.z>0.){float t=(ZW-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.y<0.&&p.y>PIT){tb=t;hit=4;}}
  if(d.y<0.){float t=-o.y/d.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z>=ZW&&p.z<9.2){tb=t;hit=10;}}
  if(d.z>0.){float t=(9.2-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.y<1.25&&p.y>0.){tb=t;hit=15;}}
  if(d.z>0.){float t=(8.5-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.y<2.6&&p.y>0.&&p.x>SX0&&p.x<SX1){tb=t;hit=11;}}
  if(d.y>0.){float t=(2.6-o.y)/d.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z>6.7&&p.z<8.5&&p.x>SX0-.3&&p.x<SX1+.3){tb=t;hit=12;}}
  if(d.z>0.){float t=(6.7-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.x>SX0-.3&&p.x<SX1+.3&&((p.y>2.6&&p.y<2.74)||(p.y>0.&&p.y<2.6&&(abs(p.x-SX0)<.05||abs(p.x-SX1)<.05||abs(p.x-(SX0+SX1)*.5)<.05)))){tb=t;hit=13;}}
  if(d.z>0.){float t=(8.05-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.x>-6.6&&p.x<-3.6&&((p.y>.40&&p.y<.47)||(p.y>0.&&p.y<.4&&abs(abs(p.x+5.1)-1.3)<.04))){tb=t;hit=14;}}
  if(d.y>0.){float t=(CAN-o.y)/d.y; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z<2.3&&p.x<CEND){tb=t;hit=5;}}
  if(d.x<0.){float t=(CEND-o.x)/d.x; vec3 p=o+d*t; if(t>0.&&t<tb&&p.z<2.3&&p.y>CAN&&p.y<CAN+.22){tb=t;hit=18;}}
  if(d.z<0.||d.z>0.){float t=(2.3-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.x<CEND&&p.y>CAN&&p.y<CAN+.22){tb=t;hit=18;}}
  if(d.z>0.){float t=(9.5-o.z)/d.z; vec3 p=o+d*t; if(t>0.&&t<tb&&p.y<6.2&&p.y>0.&&abs(fract(p.x/27.)-.5)*27.<.09){tb=t;hit=9;}}
  if(LEN>0.){
    float t=(ZC-o.z)/d.z; vec3 q=o+d*t; q.y-=BOB; float x0=XH-NOSE-PER*(NSLOT>6.?5.5:NSLOT*.5);
    if(t>0.&&t<tb&&q.y>3.0&&q.y<4.45&&abs(q.x-x0)<1.4){
      vec2 qq=vec2(q.x-x0,q.y);
      float dd=min(min(segd(qq,vec2(.55,3.1),vec2(-.55,3.72)),segd(qq,vec2(-.55,3.72),vec2(.2,4.34))),min(segd(qq,vec2(-.25,4.36),vec2(.65,4.36)),segd(qq,vec2(-.6,3.1),vec2(.6,3.1))));
      if(dd<.03){tb=t;hit=17;}
    }
  }
  // the columns that hold the canopy
  for(int k=0;k<8;k++){
    vec2 cc=vec2(-4.5-9.*float(k),1.2); vec2 oc=o.xz-cc; float a=dot(d.xz,d.xz),b=dot(oc,d.xz),c0=dot(oc,oc)-.0144;
    float disc=b*b-a*c0; if(disc>0.){float t=(-b-sqrt(disc))/a; float y=o.y+d.y*t;
      if(t>0.&&t<tb&&y>0.&&y<CAN){tb=t;hit=8;n=vec3((o.xz+d.xz*t-cc)/.12,0.).xzy;}}
  }
  vec3 p=o+d*tb; vec3 c;
  float fog=1.-exp(-tb*.010);
  if(hit==0) return sky(d);
  if(hit==1){ n=nTrain(p); c=trainShade(p,n,d); }
  else if(hit==7){
    float su=(XH-NOSE-p.x)/PER, cs=mod(su,9.)*PER, cl=min(9.,NSLOT-floor(su/9.)*9.)*PER;
    float wd=min(min(abs(cs-1.0),abs(cs-3.1)),min(abs(cs-(cl-1.0)),abs(cs-(cl-3.1))));
    float rr=length(vec2(wd,p.y+.52));
    float wheel=ss(.44,.42,rr);
    float fr=step(abs(p.y+.52),.09)*step(min(abs(cs-2.05),abs(cs-(cl-2.05))),1.75);
    float box=step(4.4,cs)*step(cs,cl-4.4)*step(p.y,-.28)*step(-.80,p.y)*step(.3,h1(floor(cs/1.2)+floor(su/9.)*7.))*step(.06,abs(fract(cs/1.2)-.5)*-1.+.5);
    float m=max(max(wheel,fr),box)*step(p.z,2.73);
    vec3 L=lightAt(p,vec3(0,0,-1));
    c=mix(vec3(.003),vec3(.05,.052,.05)*(1.+.6*box),m)*(.4+60.*L);
    c+=vec3(.25)*L*ss(.02,.0,abs(rr-.40))*wheel*8.;                      // the worn rim of a wheel
  }
  else if(hit==18){ c=vec3(.05)*lampLight(p,vec3(0,0,1))*3.+vec3(.003,.004,.004); }
  else if(hit==17){ c=vec3(.03)*lightAt(p,vec3(0,0,-1))*3.+vec3(.0015,.002,.002); }
  else if(hit==8){ c=vec3(.11,.115,.11)*lightAt(p,n)*3.+lampGloss(p,reflect(d,n))*.05; }
  else if(hit==10){ float wear=.7+.5*vn(p.xz*1.1); float alb=.17*wear; alb=mix(alb,.30*wear,ss(.04,.0,abs(p.z-ZW-.1)-.07)); c=vec3(alb)*lightAt(p,vec3(0,1,0))*3.2; }
  else if(hit==11){ c=vec3(.20,.21,.20)*(.8+.3*vn(p.xy*vec2(.8,2.)))*(1.-.3*ss(.01,.0,abs(fract(p.x/1.0)-.5)-.49))*lightAt(p,vec3(0,0,-1))*3.2; }
  else if(hit==12){ c=vec3(.12)*lightAt(p,vec3(0,-1,0))*3.; c+=vec3(.6,.72,.68)*ss(.55,.5,abs(p.x-SL.x))*ss(.06,.04,abs(p.z-SL.z))*.45; }
  else if(hit==13){ c=vec3(.05)*lightAt(p,vec3(0,0,-1))*3.+vec3(.003,.004,.004); }
  else if(hit==14){ c=vec3(.03)*lightAt(p,vec3(0,1,0))*3.+vec3(.002); }
  else if(hit==15){ float slat=.75+.25*ss(.02,.05,abs(fract(p.x/.9)-.5)); c=vec3(.09)*slat*lightAt(p,vec3(0,0,-1))*3.; }
  else if(hit==9){ c=vec3(.07)*lightAt(p,vec3(0,0,-1))*3.+vec3(.0025,.004,.004); }
  else if(hit==2){
    float joints=1.-.10*(ss(.02,.0,abs(fract(p.x/.6)-.5)-.47)+ss(.02,.0,abs(fract(p.z/.6)-.5)-.47));
    float wear=.75+.5*vn(p.xz*1.3)+.2*vn(p.xz*7.);
    float alb=.20*joints*wear;
    alb=mix(alb,.36*wear,ss(.04,.0,abs(p.z-1.92)-.07));
    float studs=ss(.07,.03,length(fract(p.xz/.15)-.5)*.15);
    alb=mix(alb,.30*wear*(.85+.3*studs),ss(.02,.0,abs(p.z-1.35)-.15));
    c=vec3(alb)*lightAt(p,vec3(0,1,0))*3.2;
    //REFL
    {
      float fr=.06+.6*pow(1.-max(-d.y,0.),4.);
      float puddle=ss(.42,.7,vn(p.xz*.55+3.));
      vec3 acc=vec3(0.); REFLPASS=1.;
      for(int k=0;k<3;k++){
        float j=float(k)-1.;
        vec3 rd=normalize(vec3(d.x,-d.y,d.z)+vec3((vn(p.xz*9.+j)-.5)*.004,0.,(vn(p.zx*7.+p.x*3.)-.5)*.02+j*.012*(1.-puddle*.7)));
        acc+=traceR(p+vec3(0,.002,0),rd,1.);
      }
      REFLPASS=0.;
      c+=acc/3.*fr*(.3+.7*puddle);
      if(LEN>0.){
        vec3 r0=normalize(vec3(d.x,-d.y,d.z)); vec3 sidev=normalize(cross(d,vec3(0,1,0)));
        for(int k=0;k<2;k++){
          bool head=o.x>XH;
          vec3 lp=(head?headPos():vec3(XH-LEN-.1,.62,ZC))+vec3(0,0,k==0?-.78:.78);
          if(head||o.x<XH-LEN){
            vec3 L=normalize(lp-p); vec3 dv=L-r0;
            float lat=dot(dv,sidev), along=length(dv-sidev*lat);
            float brk=.35+.65*vn(vec2(p.x*2.+p.z*5.,p.z*9.-p.x*3.))*(.6+.4*vn(p.xz*31.));
            float st=exp(-lat*lat*2600.)*exp(-along*along*26.)*brk;
            c+=(head?WARM*2.6:vec3(.9,.12,.08)*.5)*st*(.25+.75*puddle)/(1.+.02*length(lp-p));
          }
        }
      }
    }
    //ENDREFL
  }
  else if(hit==3){
    float sl=ss(.16,.12,abs(fract(p.x/.62)-.5))*step(abs(p.z-ZC),1.25);
    float bal=.5+.5*h2(floor(p.xz*26.));
    vec3 alb=mix(vec3(.11,.105,.10)*bal,vec3(.07,.062,.055),sl*.8);
    c=alb*lightAt(p,vec3(0,1,0))*3.;
    float rail=ss(.05,.02,abs(abs(p.z-ZC)-.72));
    float ahead=ss(0.,2.,p.x-XH), gone=ss(0.,2.,(XH-LEN)-p.x);
    float dist=max(p.x-XH,0.);
    vec3 glint=WARM*ahead*(.9/(1.+dist*.02)) + vec3(.9,.16,.1)*gone*.5/(1.+((XH-LEN)-p.x)*.05);
    glint+=vec3(.05,.07,.065)*(.5+.5*vn(vec2(p.x*.4,1.)));
    c=mix(c,vec3(.03)+glint*(.75+.25*vn(vec2(p.x*3.,p.z))),rail);
    c*=1.-.6*ss(.5,.0,p.z-ZE);
  }
  else if(hit==4){
    c=vec3(.06,.062,.06)*(.8+.3*vn(vec2(p.x*.5,p.y*2.)))*lightAt(p,vec3(0,0,-1))*3.;
  }
  else {
    float beam=1.-.45*ss(.12,.06,abs(fract(p.x/3.)-.5));
    c=vec3(.10,.11,.105)*beam*(.8+.3*vn(p.xz*2.))*lightAt(p,vec3(0,-1,0))*2.6;
    float k0=min(floor((p.x-3.5)/9.+.5),-1.); vec3 lp=lampPos(k0);
    float fix=ss(.62,.56,abs(p.x-lp.x))*ss(.08,.05,abs(p.z-lp.z));
    c+=vec3(.6,.72,.68)*fix*.3;
  }
  return mix(c,vec3(.010,.016,.015),fog);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;
  vec3 o=CAMP;
  vec3 f=normalize(vec3(sin(YAW),.02,cos(YAW)));
  vec3 r=normalize(cross(vec3(0,1,0),f)), u=cross(f,r);
  vec3 d=normalize(f*FOC+r*uv.x+u*uv.y);
  vec3 c=trace(o,d,0.);
  if(LEN>0.&&o.x>XH+.5){
    for(int k=0;k<2;k++){
      vec3 lp=headPos()+vec3(0,0,k==0?-.78:.78); vec3 L=lp-o; float dist=length(L); float a=max(dot(d,L/dist),0.);
      float near=1./(1.+dist*.02);
      c+=WARM*(pow(a,20000.)*4.+pow(a,2500.)*.5+pow(a,200.)*.05+pow(a,12.)*.006)*near*(.6+.4*near);
    }
  }
  c=1.-exp(-c*1.9);
  c=pow(c,vec3(1./2.2));
  c+=(h2(gl_FragCoord.xy+T)-.5)*.012;
  gl_FragColor=vec4(c,1.);
}
`;
// GLSL has no recursion: the mirror of the wet floor traces a copy of trace() without the mirror.
export function fragmentSource(){
  const a=SOURCE.indexOf('// what a ray sees'),b=SOURCE.indexOf('void main()'),body=SOURCE.slice(a,b);
  const plain=body.replace('vec3 trace(','vec3 traceR(').replace(/\/\/REFL[\s\S]*?\/\/ENDREFL/,'');
  return SOURCE.slice(0,a)+plain+body+SOURCE.slice(b);
}
