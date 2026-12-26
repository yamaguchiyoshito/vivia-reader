// 重 (#weight): the three stored pictures the shapes are covered with. All scenery.
//   grime: rain streaks and unevenness on walls and roofs
//   windows: 8 x 8 kinds of window; a row is one day's hand; the third column is a sliding door
//   ground: the plain, drawn so that its edges meet when repeated
export function grimePicture(doc){const cv=doc.createElement('canvas');cv.width=cv.height=512;const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,512,512);let sd=7;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  for(let i=0;i<260;i++){const px=R()*512,py=R()*512,r=10+R()*60;const g=x.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,`rgba(96,122,104,${.025+R()*.05})`);g.addColorStop(1,'rgba(96,122,104,0)');x.fillStyle=g;x.fillRect(px-r,py-r,2*r,2*r)}
  for(let i=0;i<420;i++){const px=R()*512,py=R()*512,l=20+R()*120,wd=1+R()*4;const g=x.createLinearGradient(0,py,0,py+l);g.addColorStop(0,`rgba(80,108,92,${.03+R()*.07})`);g.addColorStop(1,'rgba(80,108,92,0)');x.fillStyle=g;x.fillRect(px,py,wd,l)}
  return cv}

export function windowPicture(doc){const cv=doc.createElement('canvas');cv.width=cv.height=512;const x=cv.getContext('2d');let sd=11;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  for(let cy=0;cy<8;cy++)for(let cx=0;cx<8;cx++){const X=cx*64,Y=cy*64,kind=cx==2?6:[4,3,5,0,4,3,2,5][(cy+(cx>2?Math.floor(R()*8):0))%8];
    x.fillStyle=['#E9ECDF','#DDE5D6','#F1EFE4','#CFDACA'][Math.floor(R()*4)];x.fillRect(X,Y,64,64);          // 枠
    const g=x.createLinearGradient(0,Y+9,0,Y+55);g.addColorStop(0,'#587868');g.addColorStop(.45,'#3E5C4F');g.addColorStop(1,'#2C463B');x.fillStyle=g;x.fillRect(X+9,Y+9,46,46); // 硝子: 上が空を映して明るい
    const sh=x.createLinearGradient(0,Y+9,0,Y+24);sh.addColorStop(0,'rgba(20,34,28,.55)');sh.addColorStop(1,'rgba(20,34,28,0)');x.fillStyle=sh;x.fillRect(X+9,Y+9,46,15);      // 奥まった上の影
    const sl=x.createLinearGradient(X+9,0,X+20,0);sl.addColorStop(0,'rgba(20,34,28,.4)');sl.addColorStop(1,'rgba(20,34,28,0)');x.fillStyle=sl;x.fillRect(X+9,Y+9,11,46);       // 奥まった横の影
    x.fillStyle='rgba(233,236,223,.9)';
    if(kind==0||kind==1){x.fillRect(X+30.5,Y+9,3,46)} if(kind==1||kind==2){x.fillRect(X+9,Y+30,46,3)}
    if(kind==3){x.fillStyle='rgba(226,232,216,.82)';x.fillRect(X+9,Y+9,46*(.3+R()*.4),46)}                                       // 半分ひいた布
    if(kind==4){x.fillStyle='rgba(215,224,206,.9)';for(let i=0;i<6;i++)x.fillRect(X+9,Y+12+i*7.4,46,3.4)}                         // 鎧戸
    if(kind==5){x.fillStyle='rgba(120,150,130,.5)';x.fillRect(X+9,Y+38,46,17)}                                                    // 下半分の曇り
    if(kind==6){x.fillStyle='rgba(206,216,198,.95)';x.fillRect(X+9,Y+38,46,17);x.fillStyle='rgba(233,236,223,.9)';for(let i=1;i<4;i++)x.fillRect(X+9+i*11.5-1,Y+9,2,46);x.fillRect(X+9,Y+37,46,1.5);x.fillStyle='rgba(60,84,72,.5)';x.fillRect(X+20,Y+9,1,46);x.fillRect(X+43,Y+9,1,46)}
    x.fillStyle='rgba(70,96,82,.35)';x.fillRect(X+4,Y+57,56,3) }                                                                  // 窓台の下の汚れ
  return cv}

export function groundPicture(doc){const cv=doc.createElement('canvas');let sd=23;const R=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};cv.width=cv.height=1024;const x=cv.getContext('2d');x.fillStyle='#D3DDCB';x.fillRect(0,0,1024,1024);
 for(let i=0;i<900;i++){const px=R()*1024,py=R()*1024,r=20+R()*110;
  x.fillStyle=`rgba(${R()<.5?'120,150,128':'240,240,226'},${.03+R()*.05})`;const ro=R()*.5;for(const ox of [-1024,0,1024])for(const oy of [-1024,0,1024]){x.beginPath();x.ellipse(px+ox,py+oy,r*2.2,r,ro,0,7);x.fill()}}
 for(let i=0;i<60000;i++){x.fillStyle=`rgba(90,120,100,${R()*.07})`;x.fillRect(R()*1024,R()*1024,1.5,1.5)}
 return cv}
