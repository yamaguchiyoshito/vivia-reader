// Pure book-form model for 書架: how one title becomes a spine, a cover or a flat
// book, and how a day's arrivals are grouped on the shelf. Everything is derived
// from the title and the arrival time alone, so a book always looks the same.
// Safe to import from Node.

// Colour families, each [cover, print] from deep to paper. A cluster is bound in one
// family so its cover and its spines read as one set; the print of the light tones is
// the family's own dark, so bands and caps repeat the cover colour of the deep books.
export const FAMILIES=[
  [['#436149','#faf3dc'],['#899473','#172a19'],['#d3dcc4','#2f4a36'],['#efe7cc','#36503c']],
  [['#52646a','#fbf5dd'],['#93a4a6','#1c2a2e'],['#d3dbd8','#33474d'],['#ece6d2','#3b4f55']],
  [['#8f4f38','#fbf1dc'],['#bd795e','#281f18'],['#e6cdbb','#5a2f20'],['#f0e4cf','#6b3a28']],
  [['#6b6a48','#faf3dc'],['#a9a27c','#24230f'],['#d6cdbb','#464638'],['#e5d8ae','#3b4132']],
];
export const PATTERNS=['plain','label','obi','rules','cap','frame'];
export const ARTS=['house','sprig','wave','orbit','ridge','rings','stars','moon'];
export const SESSION_GAP=90*60*1000;
// A flex line of the shelf: the tallest book plus the room a chosen book rises into.
export const ROW=262;

// name: [height, minimum width]
const FORMATS={thin:[188,28],bunko:[178,42],shinsho:[204,42],shiroku:[216,50],kiku:[236,58]};
const LADDER=['bunko','shinsho','shiroku','kiku'];
// [main size, main columns, subtitle columns]
const WITH_SUB=[[16,1,1],[16,2,1],[14,2,1],[14,1,2]];
const PLAIN=[[16,1],[16,2],[14,2],[14,3],[13,3],[13,4]];
const LINE=1.22;

export function hashOf(title){let h=0;for(const c of title)h=(Math.imul(h,31)+c.codePointAt(0))>>>0;return h;}
// A second, independent hash so shape does not follow colour.
function mix(title){let n=2166136261;for(const c of title)n=Math.imul(n^c.codePointAt(0),16777619);return n>>>0;}

// Length along the spine in em, letter-spacing included. Latin runs sideways in
// vertical text, so its length is its ordinary width; the classes are deliberately wide.
function unit(c){
  if(c===' ')return .36;
  if(c.codePointAt(0)>=0x80)return 1.05;
  if('mwMW'.includes(c))return 1.02;
  if(c>='A'&&c<='Z')return c==='I'||c==='J'?.5:.82;
  if(c>='a'&&c<='z')return 'ijltfr'.includes(c)?.46:.7;
  if(c>='0'&&c<='9')return .68;
  return .5;
}
export function unitsOf(text){let u=0;for(const c of text)u+=unit(c);return u;}

const segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'word'}):null;
const CLOSER=/^[、。，．・：；？！）」』】〕》〉…‥ー,.;:?!)\]}％%]+$/u;
const OPENER=/[（「『【〔《〈(\[{]$/u;
const PARTICLE=/^[\u3041-\u309f]{1,2}$/u;

// Units a line may break between: words, with particles and closing marks kept on
// the word before them and opening marks kept on the word after.
export function chunksOf(text){
  const parts=segmenter?Array.from(segmenter.segment(text),s=>s.segment):Array.from(text);
  const out=[];let glue=false;
  for(const p of parts){
    const last=out.length-1;
    if(last<0)out.push(p);
    else if(glue||/^\s+$/.test(p)||CLOSER.test(p)||(PARTICLE.test(p)&&unitsOf(out[last])<8))out[last]+=p;
    else out.push(p);
    glue=OPENER.test(p);
  }
  return out;
}

function fitting(chunks,cap){
  const out=[];
  for(const chunk of chunks){
    if(unitsOf(chunk.trimEnd())<=cap){out.push(chunk);continue;}
    let piece='';
    for(const c of chunk){
      if(piece&&unitsOf(piece+c)>cap){out.push(piece);piece='';}
      piece+=c;
    }
    if(piece)out.push(piece);
  }
  return out;
}
// Lines of at most `cap` units. `even` spreads the text over all columns.
function flow(text,cap,cols,even){
  const chunks=fitting(chunksOf(text),cap),lines=[];
  let i=0,rest=unitsOf(text);
  for(let left=cols;left>0&&i<chunks.length;left--){
    const ideal=even?rest/left:cap;let line='',used=0;
    while(i<chunks.length){
      const next=line+chunks[i],u=unitsOf(next.trimEnd());
      if(u>cap||(left>1&&line&&used+(u-used)/2>ideal))break;
      line=next;used=u;i++;
    }
    if(!line)return null;
    lines.push(line.trim());rest-=unitsOf(line);
  }
  return i===chunks.length?lines:null;
}
const lay=(text,cap,cols)=>{
  for(let n=1;n<=cols;n++){const lines=flow(text,cap,n,true)||flow(text,cap,n,false);if(lines)return lines;}
  return null;
};
function clipped(text,cap,cols){
  const chunks=fitting(chunksOf(text),cap),lines=[];let i=0;
  for(let n=0;n<cols;n++){
    let line='';
    while(i<chunks.length&&unitsOf((line+chunks[i]).trimEnd())<=cap)line+=chunks[i++];
    lines.push(line.trim());
  }
  let last=Array.from(lines[cols-1]);
  while(last.length&&unitsOf(last.join(''))>cap-1.05)last.pop();
  lines[cols-1]=last.join('')+'…';
  return lines;
}

// A trailing parenthesis, or the part after a colon or dash, is set as a subtitle.
export function splitSubtitle(title){
  let m=title.match(/^(.{2,}?)\s*([（(][^（()）]{2,}[）)])$/u);
  if(m)return [m[1],m[2]];
  m=title.match(/^(.{2,}?)(?:\s*[：―—]\s*|:\s+|\s+[-–]\s+)(.{2,})$/u);
  return m?[m[1],m[2]]:null;
}

// Set a title in a spine of `room` px. Returns the size and the columns, first
// column first; `truncated` is true only when the smallest setting still overflows.
export function typeset(title,room,sizes){
  const parts=sizes?null:splitSubtitle(title);
  if(parts)for(const [font,a,b] of WITH_SUB){
    const subFont=font===16?13:12,main=lay(parts[0],room/font,a),sub=main&&lay(parts[1],room/subFont,b);
    if(main&&sub&&main.length+sub.length<=3)
      return {font,subFont,truncated:false,columns:[...main.map(text=>({text,sub:false})),...sub.map(text=>({text,sub:true}))]};
  }
  const list=sizes||PLAIN;
  for(const [font,cols] of list){
    const lines=lay(title,room/font,cols);
    if(lines)return {font,subFont:font,truncated:false,columns:lines.map(text=>({text,sub:false}))};
  }
  const [font,cols]=list.at(-1);
  return {font,subFont:font,truncated:true,columns:clipped(title,room/font,cols).map(text=>({text,sub:false}))};
}

export function spineOf(title){
  const h=hashOf(title),f=mix(title),u=unitsOf(title);
  const pool=u<=7?['thin','bunko','shinsho','bunko','shiroku']:u<=16?['bunko','shinsho','shiroku','kiku']:u<=28?['shinsho','shiroku','kiku']:['shiroku','kiku','kiku'];
  let format=pool[f%pool.length];
  for(;;){
    let pattern=PATTERNS[(f>>>8)%PATTERNS.length];
    if(format==='thin'&&(pattern==='label'||pattern==='frame'))pattern='rules';
    const boxed=pattern==='label'||pattern==='frame';
    const height=FORMATS[format][0]+(f>>>12)%7;
    // Room above the time at the foot; a thin book carries no time.
    const room=height-(format==='thin'?34:boxed?61:55);
    const set=typeset(title,room,format==='thin'?[[14,1]]:null);
    if(set.truncated&&format!=='kiku'){format=LADDER[LADDER.indexOf(format)+1];continue;}
    const inner=set.columns.reduce((w,c)=>w+(c.sub?set.subFont:set.font)*LINE,0)+set.columns.length-1;
    const width=Math.max(FORMATS[format][1]+h%9,Math.ceil(inner+(boxed?23:17)));
    // Every spine but a thin one is wide enough for the arrival time at its foot.
    return {kind:'spine',format,pattern,height,width,...set};
  }
}

export function coverOf(title){
  const h=hashOf(title),f=mix(title),u=unitsOf(title);
  const type=u>20||f%5===0,height=216+(f>>>12)%21;
  const font=type?(u>34?14:u>14?16:20):(u>14?18:20);
  return {kind:'cover',layout:type?'type':'art',art:ARTS[h%ARTS.length],height,width:153,font,
    lines:type?Math.floor((height-72)/(font*1.4)):3};
}

const flatFits=title=>unitsOf(title)<=8;
export function flatOf(title){
  const h=hashOf(title),f=mix(title);
  return {kind:'flat',width:Math.max(132+f%5*8,Math.ceil(unitsOf(title)*15.5+32)),thick:30+h%3*4,shift:(f>>>4)%3*5};
}

// Arrange one day, oldest first. A silence of 90 minutes starts a new cluster; the
// first book of a cluster faces out, runs of short titles may lie flat as a pile,
// and the last upright book of a cluster may lean on its neighbour.
function clustersOf(list){
  const clusters=[];
  list.forEach((book,i)=>{
    const prev=list[i-1];
    if(!i||(book.at!==null&&prev.at!==null&&book.at-prev.at>=SESSION_GAP))clusters.push([]);
    clusters.at(-1).push(i);
  });
  return clusters;
}
// The [cover, print] pair of every book of a day. Families rotate from cluster to
// cluster, starting from the day's first title; the facing cover takes the deep tone.
export function tonesOf(list){
  const tones=[],first=list.length?mix(list[0].title):0;
  clustersOf(list).forEach((members,c)=>{
    const family=FAMILIES[(first+c)%FAMILIES.length];
    members.forEach((i,n)=>{tones[i]=family[n?(mix(list[i].title)>>>24)%family.length:0];});
  });
  return tones;
}
export function arrange(list){
  return clustersOf(list).map(members=>{
    const items=[{kind:'cover',index:members[0]}];
    for(let n=1;n<members.length;n++){
      const i=members[n],f=mix(list[i].title),next=members[n+1],third=members[n+2];
      if(next!==undefined&&f%3===0&&flatFits(list[i].title)&&flatFits(list[next].title)){
        const pile=[i,next];
        if(third!==undefined&&f%2===0&&flatFits(list[third].title))pile.push(third);
        items.push({kind:'pile',members:pile});n+=pile.length-1;
      }else items.push({kind:'spine',index:i,lean:false});
    }
    const last=items.at(-1),before=items.at(-2);
    if(members.length>=4&&last.kind==='spine'&&before.kind==='spine'&&(mix(list[last.index].title)>>>20)%3===0)last.lean=true;
    return items;
  });
}
