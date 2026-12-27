// 沖 (prototype): paints the town's faces once into a picture with a clear background
// (DESIGN.md, 沖). Light and shadow are worked out, not drawn: a depth buffer from the viewer,
// a second one from the sun for the cast shadows, and the depth around a point for the dark
// of corners. No line is drawn. Pure: it returns pixels and touches no document.
import {CAMERA} from './model.js?v=offing4';

const norm=v=>{const l=Math.hypot(v[0],v[1],v[2]);return [v[0]/l,v[1]/l,v[2]/l]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function basis(direction){
  const d=norm(direction),r=norm(cross(d,[0,0,1])),u=cross(r,d);
  return [r,u,d];
}
export const SUN=norm([-.5,-.45,.74]);   // from the upper left, in front
const MIST=[220,228,212],AMBIENT=[.31,.37,.37],SUNLIGHT=[1.2,1.12,.95];

// Rows of a matrix that takes a world point to (x on the picture, y on the picture, depth).
function frame(direction,flip){
  let [r,u,d]=basis(direction);
  if(flip&&r[0]<0)r=r.map(v=>-v);
  return {r,u,d};
}
function extent(quads,rows,flag){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const q of quads){
    if(!(q.flag&flag))continue;
    for(const [s,t] of q.tri?[[0,0],[1,0],[0,1]]:[[0,0],[1,0],[0,1],[1,1]]){
      const p=[q.p[0]+q.a[0]*s+q.b[0]*t,q.p[1]+q.a[1]*s+q.b[1]*t,q.p[2]+q.a[2]*s+q.b[2]*t];
      const x=dot(rows.r,p),y=-dot(rows.u,p);
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
    }
  }
  return {x0,x1,y0,y1};
}
// Fills depth (and, when given, which face and where on it) for every face the flag allows.
function rasterise(quads,rows,scale,ox,oy,width,height,flag,depth,face,fu,fv){
  for(let index=0;index<quads.length;index++){
    const q=quads[index];if(!(q.flag&flag))continue;
    const sx=dot(rows.r,q.p)*scale+ox,sy=-dot(rows.u,q.p)*scale+oy,sd=dot(rows.d,q.p);
    const ax=dot(rows.r,q.a)*scale,ay=-dot(rows.u,q.a)*scale,ad=dot(rows.d,q.a);
    const bx=dot(rows.r,q.b)*scale,by=-dot(rows.u,q.b)*scale,bd=dot(rows.d,q.b);
    const det=ax*by-ay*bx;if(Math.abs(det)<1e-6)continue;
    const minX=Math.max(0,Math.floor(Math.min(sx,sx+ax,sx+bx,sx+ax+bx))),maxX=Math.min(width-1,Math.ceil(Math.max(sx,sx+ax,sx+bx,sx+ax+bx)));
    const minY=Math.max(0,Math.floor(Math.min(sy,sy+ay,sy+by,sy+ay+by))),maxY=Math.min(height-1,Math.ceil(Math.max(sy,sy+ay,sy+by,sy+ay+by)));
    const limit=q.tri?1.02:2;
    for(let y=minY;y<=maxY;y++){
      const dy=y+.5-sy;
      for(let x=minX;x<=maxX;x++){
        const dx=x+.5-sx,u=(dx*by-dy*bx)/det,v=(ax*dy-ay*dx)/det;
        if(u<0||v<0||u>1||v>1||u+v>limit)continue;
        const z=sd+u*ad+v*bd,i=y*width+x;
        if(z>=depth[i])continue;
        depth[i]=z;
        if(face){face[i]=index;fu[i]=u;fv[i]=v}
      }
    }
  }
}
function boxBlur(source,width,height,radius){
  const r=Math.max(1,Math.round(radius)),mid=new Float32Array(source.length),out=new Float32Array(source.length);
  for(let y=0;y<height;y++){
    let sum=0;const row=y*width;
    for(let x=-r;x<=r;x++)sum+=source[row+Math.min(width-1,Math.max(0,x))];
    for(let x=0;x<width;x++){mid[row+x]=sum/(2*r+1);sum+=source[row+Math.min(width-1,x+r+1)]-source[row+Math.max(0,x-r)]}
  }
  for(let x=0;x<width;x++){
    let sum=0;
    for(let y=-r;y<=r;y++)sum+=mid[Math.min(height-1,Math.max(0,y))*width+x];
    for(let y=0;y<height;y++){out[y*width+x]=sum/(2*r+1);sum+=mid[Math.min(height-1,y+r+1)*width+x]-mid[Math.max(0,y-r)*width+x]}
  }
  return out;
}

// quads: the faces from buildTown. width: the width in pixels that all the faces are fitted
// to; the picture returned is cut to what is painted, so it is a little narrower. shadowSize: the side
// of the sun's depth buffer. Returns {width,height,data} with data as RGBA bytes; a pixel with
// no face on it is clear.
// per: pixels to a unit of the town, in place of width. owners: also return `owner`, the page
// (quad.page) painted at each pixel or -1, so that a room can be chosen.
export function renderTown(quads,width,{shadowSize=2048,per=0,owners=false}={}){
  const cam=frame([-Math.sin(CAMERA.azimuth)*Math.cos(CAMERA.elevation),Math.cos(CAMERA.azimuth)*Math.cos(CAMERA.elevation),-Math.sin(CAMERA.elevation)],true);
  const sun=frame(SUN.map(v=>-v),false);
  const seen=extent(quads,cam,1);
  if(!Number.isFinite(seen.x0))return {width:0,height:0,data:new Uint8ClampedArray(0)};
  if(per>0)width=Math.max(8,Math.ceil((seen.x1-seen.x0)*per)+4);
  const scale=(width-4)/(seen.x1-seen.x0),height=Math.max(1,Math.ceil((seen.y1-seen.y0)*scale)+4),ox=2-seen.x0*scale,oy=2-seen.y0*scale;
  const lit=extent(quads,sun,3),ls=(shadowSize-4)/Math.max(lit.x1-lit.x0,lit.y1-lit.y0),lx=2-lit.x0*ls,ly=2-lit.y0*ls;
  const shadow=new Float32Array(shadowSize*shadowSize).fill(1e9);
  rasterise(quads,sun,ls,lx,ly,shadowSize,shadowSize,3,shadow);
  const count=width*height,depth=new Float32Array(count).fill(1e9),face=new Int32Array(count).fill(-1),fu=new Float32Array(count),fv=new Float32Array(count);
  rasterise(quads,cam,scale,ox,oy,width,height,1,depth,face,fu,fv);
  let near=Infinity,far=-Infinity;
  for(let i=0;i<count;i++)if(face[i]>=0){if(depth[i]<near)near=depth[i];if(depth[i]>far)far=depth[i]}
  const flat=new Float32Array(count);
  for(let i=0;i<count;i++)flat[i]=face[i]>=0?depth[i]:far+6;
  const k=Math.max(.35,Math.min(2.2,scale/23)),closeBlur=boxBlur(flat,width,height,5*k),wideBlur=boxBlur(flat,width,height,26*k);
  const taps=[[0,0]];
  for(let t=0;t<8;t++){const a=t*Math.PI/4;taps.push([1.6*Math.cos(a),1.6*Math.sin(a)])}
  const data=new Uint8ClampedArray(count*4),span=Math.max(1e-3,far-near);
  for(let i=0;i<count;i++){
    const index=face[i];if(index<0)continue;
    const q=quads[index],u=fu[i],v=fv[i];
    let r=q.c[0],g=q.c[1],b=q.c[2];
    if(q.streak){const f=1-q.streak+q.streak*Math.min(1,v*1.6);r*=f;g*=f;b*=f}
    if(q.dec){
      const uu=u*Math.hypot(q.a[0],q.a[1],q.a[2]),vv=v*Math.hypot(q.b[0],q.b[1],q.b[2]);
      for(const mark of q.dec){
        if(uu<mark[0]||uu>mark[2]||vv<mark[1]||vv>mark[3])continue;
        if(!mark[4]){r*=.35;g*=.35;b*=.35}
        else{const f=.8+.5*Math.min(1,Math.max(0,(vv-mark[1])/(mark[3]-mark[1])));r=mark[4][0]*f;g=mark[4][1]*f;b=mark[4][2]*f}
      }
    }
    const wx=q.p[0]+u*q.a[0]+v*q.b[0],wy=q.p[1]+u*q.a[1]+v*q.b[1],wz=q.p[2]+u*q.a[2]+v*q.b[2];
    if(wz<0)continue;   // under the water: the sea is painted by the view
    const px=(sun.r[0]*wx+sun.r[1]*wy+sun.r[2]*wz)*ls+lx,py=-(sun.u[0]*wx+sun.u[1]*wy+sun.u[2]*wz)*ls+ly,pd=sun.d[0]*wx+sun.d[1]*wy+sun.d[2]*wz;
    let open=0;
    for(const [tx,ty] of taps){
      const ix=Math.min(shadowSize-1,Math.max(0,Math.floor(px+tx))),iy=Math.min(shadowSize-1,Math.max(0,Math.floor(py+ty)));
      if(pd<=shadow[iy*shadowSize+ix]+.3)open++;
    }
    const shade=Math.min(1,Math.max(0,(open/taps.length-.2)/.6)),lambert=Math.max(0,dot(q.n,SUN))*shade,up=q.n[2]>.5?1.3:1;
    const ao=1-.55*Math.min(1,Math.max(0,(flat[i]-closeBlur[i])/1.6))-.4*Math.min(1,Math.max(0,(flat[i]-wideBlur[i])/7));
    const wet=.8+.2*Math.min(1,Math.max(0,(wz+.2)/1.4));   // darker where the rock meets the water
    const haze=.16*Math.pow((depth[i]-near)/span,1.5);       // the far side of the town is a little paler
    r=r*(AMBIENT[0]*up+SUNLIGHT[0]*lambert)*ao*wet;g=g*(AMBIENT[1]*up+SUNLIGHT[1]*lambert)*ao*wet;b=b*(AMBIENT[2]*up+SUNLIGHT[2]*lambert)*ao*wet;
    const o=i*4;
    data[o]=r*(1-haze)+MIST[0]*haze;data[o+1]=g*(1-haze)+MIST[1]*haze;data[o+2]=b*(1-haze)+MIST[2]*haze;data[o+3]=255;
  }
  // Only what is painted is kept: the rock under the water leaves no margin.
  let x0=width,x1=-1,y0=height,y1=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return {width:0,height:0,data:new Uint8ClampedArray(0)};
  const w=x1-x0+1,h=y1-y0+1,cut=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)cut.set(data.subarray(((y+y0)*width+x0)*4,((y+y0)*width+x0+w)*4),y*w*4);
  if(!owners&&!per)return {width:w,height:h,data:cut};
  const out={width:w,height:h,data:cut,per:scale};
  if(owners){
    const owner=out.owner=new Int32Array(w*h).fill(-1);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y+y0)*width+x+x0;if(data[i*4+3]&&face[i]>=0)owner[y*w+x]=quads[face[i]].page??-1}
  }
  return out;
}

// The town turned over in the water: each column is mirrored about its own lowest painted
// pixel, so the leaning shore meets its reflection everywhere. Returns {width,height,data,shore}
// where shore[x] is that lowest row, smoothed, and the reflection starts at row 0 of the result.
export function reflectTown(picture,squash=.7){
  const {width,height,data}=picture,shore=new Float32Array(width);let last=-1;
  for(let x=0;x<width;x++){
    let y=height-1;while(y>=0&&!data[(y*width+x)*4+3])y--;
    shore[x]=y;if(y>=0)last=y;
  }
  if(last<0)return {width,height:0,data:new Uint8ClampedArray(0),shore};
  for(let x=0;x<width;x++)if(shore[x]<0){   // a column with no town takes the nearest shore
    let l=x,r=x;while(l>=0&&shore[l]<0)l--;while(r<width&&shore[r]<0)r++;
    shore[x]=l>=0&&r<width?shore[l]+(shore[r]-shore[l])*(x-l)/(r-l):l>=0?shore[l]:shore[r];
  }
  const smooth=new Float32Array(width),radius=Math.max(2,Math.round(width/70));
  for(let x=0;x<width;x++){let sum=0,n=0;for(let k=-radius;k<=radius;k++){sum+=shore[Math.min(width-1,Math.max(0,x+k))];n++}smooth[x]=sum/n}
  let top=Infinity;for(let x=0;x<width;x++)if(smooth[x]<top)top=smooth[x];
  top=Math.floor(top);
  const depth=Math.ceil(height*squash),out=new Uint8ClampedArray(width*depth*4);
  for(let x=0;x<width;x++)for(let y=0;y<depth;y++){
    const below=top+y-smooth[x];if(below<0)continue;
    const sy=Math.round(smooth[x]-below/squash);if(sy<0)continue;
    const s=(sy*width+x)*4,o=(y*width+x)*4;
    if(!data[s+3])continue;
    out[o]=data[s];out[o+1]=data[s+1];out[o+2]=data[s+2];out[o+3]=255;
  }
  return {width,height:depth,data:out,shore:smooth,top};
}
