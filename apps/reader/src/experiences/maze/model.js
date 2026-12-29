// 歩成 (#maze): a maze that is not there before it is walked. A room is one page, a door is one
// word. Which words open is decided by the rooms walked just before; what lies behind a door is
// decided when the door is made, and the doors not taken are never built behind.
// Pure: no DOM, no clock, no chance. The same walk always makes the same maze.

// Words too thin to be a door. They say nothing of what a page is about.
export const THIN=Object.freeze(['前者','後者','性質','場合','必要','可能','問題','重要','部分']);
export const CARRY=3,DOORS=3;
export const SIDES=Object.freeze([[1,0],[0,1],[-1,0],[0,-1]]);
const SLOTS=Object.freeze([-.27,.27]),CORRIDOR=30,MARGIN=34,GAPS=Object.freeze([58,110,170,240,320]);

export function hash(...parts){
  let h=2166136261;
  for(const ch of parts.join('|')){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}
  return h>>>0;
}

// pages: id → {id,title,chars,terms}; holders: word → ids. Only pages that hold a word can be rooms.
export function mazeIndex({unnamed,named,books,book}){
  const title=new Map(books.map(page=>[page.id,page.title])),chars=new Map((book?.pages??[]).map(page=>[page.id,page.chars]));
  const thin=new Set(THIN),terms=new Map(),holders=new Map();
  const hold=(word,id)=>{
    if(!title.has(id)||thin.has(word))return;
    if(!terms.has(id))terms.set(id,new Set());
    if(!holders.has(word))holders.set(word,new Set());
    terms.get(id).add(word);holders.get(word).add(id);
  };
  for(const word of unnamed?.words??[])for(const id of word.pages??[])hold(word.term,id);
  for(const word of named?.words??[])for(const id of [word.page,...(word.uses??[])])hold(word.term,id);
  const pages=new Map([...terms].map(([id,set])=>[id,Object.freeze({id,title:title.get(id),chars:chars.get(id)??0,terms:Object.freeze([...set].sort())})]));
  return {pages,holders:new Map([...holders].map(([word,set])=>[word,Object.freeze([...set].sort())])),total:books.length};
}

// What is carried: the words of the last rooms walked, the nearest heaviest.
export function carried(index,before){
  const weight=new Map(),recent=before.slice(-CARRY).reverse();
  recent.forEach((id,i)=>{for(const word of index.pages.get(id)?.terms??[])weight.set(word,(weight.get(word)??0)+CARRY-i)});
  return weight;
}

// The doors of a room: its words, the carried ones first; behind each, the unwalked page that
// holds the word and shares the most of what is carried. `before` is the walk up to this room.
export function doorsFor(index,id,before,walked){
  const page=index.pages.get(id);if(!page)return [];
  const weight=carried(index,before),tail=before.slice(-2).join('/'),taken=new Set(),doors=[];
  const words=[...page.terms].sort((a,b)=>(weight.get(b)??0)-(weight.get(a)??0)||index.holders.get(a).length-index.holders.get(b).length||hash(a,id,tail)-hash(b,id,tail));
  for(const word of words){
    let best=null,most=-1,tie=0;
    for(const to of index.holders.get(word)){
      if(to===id||walked.has(to)||taken.has(to))continue;
      let shared=0;for(const other of index.pages.get(to).terms)if(other!==word)shared+=weight.get(other)??0;
      const t=hash(to,id,tail);
      if(shared>most||(shared===most&&t>tie)){best=to;most=shared;tie=t}
    }
    if(best===null)continue;
    taken.add(best);doors.push({word,to:best,carried:(weight.get(word)??0)>0});
    if(doors.length===DOORS)break;
  }
  return doors;
}

// A room is as large as its page is long, between two sizes.
export function roomSize(page){
  const s=Math.min(1,Math.max(0,(Math.log((page.chars||400)+50)-Math.log(150))/(Math.log(6000)-Math.log(150)))),n=[...page.title].length;
  return {w:Math.round(190+110*s+(n>22?20:0)),h:Math.round(128+70*s+(n>30?24:0))};
}
const slotPoint=(room,slot)=>{
  const [dx,dy]=SIDES[slot>>1],t=SLOTS[slot&1];
  return {x:room.x+dx*room.w/2+(dx?0:t*room.w),y:room.y+dy*room.h/2+(dy?0:t*room.h),dx,dy};
};
export function doorPoint(room,slot){return slotPoint(room,slot)}
const apart=(a,b,m)=>a.x0>b.x1+m||a.x1<b.x0-m||a.y0>b.y1+m||a.y1<b.y0-m;
const boxOf=room=>({x0:room.x-room.w/2,x1:room.x+room.w/2,y0:room.y-room.h/2,y1:room.y+room.h/2});
export function corridorBox(a,b){
  return {x0:Math.min(a.x,b.x)-(a.dx?0:CORRIDOR/2),x1:Math.max(a.x,b.x)+(a.dx?0:CORRIDOR/2),y0:Math.min(a.y,b.y)-(a.dy?0:CORRIDOR/2),y1:Math.max(a.y,b.y)+(a.dy?0:CORRIDOR/2)};
}
// Where the room behind a door would be dug: straight out from the door, at the nearest distance
// where it touches nothing already there, set so that one of its own doors meets the corridor.
// null if the way is shut.
function digFrom(maze,room,slot,size,seed){
  const from=slotPoint(room,slot),{dx,dy}=from,side=slot>>1,entry=(((side+2)%4)<<1)|(hash(seed,'entry')&1),t=SLOTS[entry&1];
  for(const gap of GAPS){
    const x=dx?from.x+dx*(gap+size.w/2):from.x-t*size.w,y=dy?from.y+dy*(gap+size.h/2):from.y-t*size.h;
    const box=boxOf({x,y,...size}),end={x:dx?from.x+dx*gap:from.x,y:dy?from.y+dy*gap:from.y},way=corridorBox(from,end);
    const clear=maze.rooms.every(other=>apart(box,boxOf(other),MARGIN)&&(other===room||apart(way,boxOf(other),8)))
      &&maze.ways.every(other=>apart(box,other.box,12)&&apart(way,other.box,12));
    if(clear)return {x,y,gap,way,end,entry};
  }
  return null;
}

export function createMaze(index,start){
  const page=index.pages.get(start);if(!page)return null;
  const maze={index,rooms:[],ways:[],trail:[],current:-1};
  maze.rooms.push({id:start,title:page.title,x:0,y:0,...roomSize(page),used:new Set(),doors:[],scars:[],from:-1,word:''});
  arrive(maze,0);
  return maze;
}
// Entering a room makes its doors anew from what is carried now. Doors left from an earlier
// visit are gone; only their words stay in the wall.
function arrive(maze,at){
  const room=maze.rooms[at],walked=new Set(maze.rooms.map(r=>r.id)),before=maze.trail.map(i=>maze.rooms[i].id);
  maze.trail.push(at);maze.current=at;
  room.scars=[];room.doors=[];
  const free=[0,1,2,3,4,5,6,7].filter(slot=>!room.used.has(slot)).sort((a,b)=>hash(room.id,a,maze.trail.length)-hash(room.id,b,maze.trail.length));
  for(const door of doorsFor(maze.index,room.id,before,walked)){
    const size=roomSize(maze.index.pages.get(door.to));let pick=null;
    for(const slot of free){
      // One door a side while sides are left, so the doors do not crowd.
      if(room.doors.some(d=>d.slot>>1===slot>>1)&&free.some(s=>!room.doors.some(d=>d.slot>>1===s>>1)&&s>>1!==slot>>1&&digFrom(maze,room,s,size,door.to)))continue;
      const dig=digFrom(maze,room,slot,size,door.to);
      if(dig){pick={slot,dig,size};break}
    }
    if(!pick)continue;
    free.splice(free.indexOf(pick.slot),1);
    room.doors.push({...door,...pick});
  }
}
// Taking a door digs the room behind it. The doors not taken close; nothing is built behind them.
export function walk(maze,word){
  const at=maze.current,room=maze.rooms[at],door=room.doors.find(d=>d.word===word);
  if(!door)return false;
  const page=maze.index.pages.get(door.to),{dig,size,slot}=door,side=slot>>1;
  const made={id:door.to,title:page.title,x:dig.x,y:dig.y,...size,used:new Set(),doors:[],scars:[],from:at,word};
  const entry=dig.entry,from=slotPoint(room,slot),end=dig.end;
  room.used.add(slot);made.used.add(entry);
  room.scars=room.doors.filter(d=>d!==door).map(d=>({word:d.word,slot:d.slot}));room.doors=[];
  maze.rooms.push(made);
  maze.ways.push({from:at,to:maze.rooms.length-1,word,a:{x:from.x,y:from.y},b:{x:end.x,y:end.y},side,box:dig.way});
  arrive(maze,maze.rooms.length-1);
  return true;
}
// Going back to a room already dug. Its open doors close where one stood; it is entered anew.
export function goBack(maze,at){
  if(at===maze.current||!maze.rooms[at])return false;
  const left=maze.rooms[maze.current];
  left.scars=left.doors.map(d=>({word:d.word,slot:d.slot}));left.doors=[];
  arrive(maze,at);
  return true;
}
// How many steps ago each room was last stood in: 0 for the room one is in.
export function ages(maze){
  const last=new Map();maze.trail.forEach((room,i)=>last.set(room,i));
  return maze.rooms.map((_,i)=>maze.trail.length-1-(last.get(i)??0));
}
export function bounds(maze){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const room of maze.rooms){x0=Math.min(x0,room.x-room.w/2);x1=Math.max(x1,room.x+room.w/2);y0=Math.min(y0,room.y-room.h/2);y1=Math.max(y1,room.y+room.h/2)}
  return {x0,x1,y0,y1};
}
// The record of a walk: where it began and each act in order. Replaying it makes the same maze.
export function recordOf(maze,acts){return {start:maze.rooms[0].id,acts:acts.slice()}}
export function replay(index,record){
  const maze=record&&createMaze(index,record.start);if(!maze)return null;
  const acts=[];
  for(const act of Array.isArray(record.acts)?record.acts:[]){
    const done=typeof act==='string'?walk(maze,act):Number.isInteger(act)&&goBack(maze,act);
    if(!done)break;
    acts.push(act);
  }
  return {maze,acts};
}
// The room a day begins in: the same for everyone on the same day, among pages rich enough to
// have three doors.
// The room a walk starts in when the reader has not chosen one: fixed by the day, and by how many
// times another room was asked for. No random number is drawn.
export function startFor(index,day,turn=0){
  const rich=[...index.pages.values()].filter(page=>page.terms.length>=3).map(page=>page.id).sort();
  const from=rich.length?rich:[...index.pages.keys()].sort();
  return from.length?from[hash('day',turn?day+'#'+turn:day)%from.length]:null;
}

// The walks kept on the device: the one being walked first, then the ones left, newest first.
export const KEPT=6;
export function walksOf(value){
  const list=Array.isArray(value?.walks)?value.walks:typeof value?.start==='string'?[value]:[];
  return {
    walks:list.filter(walk=>typeof walk?.start==='string').slice(0,KEPT).map(walk=>({start:walk.start,acts:Array.isArray(walk.acts)?walk.acts:[]})),
    turn:Number.isInteger(value?.turn)&&value.turn>0?value.turn:0
  };
}
// A walk is put in front. A maze of one room holds nothing the reader did, so it is not kept behind.
export function openWalk(store,record){
  const rest=store.walks.filter(walk=>walk!==record&&walk.acts.length);
  return {...store,walks:[record,...rest].slice(0,KEPT)};
}

// The walk in words, to be carried out of the Reader by the reader's own hand. The Reader calls no
// model and sends nothing. What is joined here was not joined before the walk, and the order is
// part of it, so the prompt asks for one thing made of the whole way and not for a summary.
export function mazePrompt(maze,describe=()=>({})){
  const rooms=maze.rooms.map((room,i)=>{
    const {url='',excerpt=''}=describe(room)??{};
    return [
      (i+1)+'. 「'+room.title+'」'+(i?'（'+(room.from+1)+' の部屋の扉「'+room.word+'」から）':'（はじめの部屋）'),
      url,excerpt||'（抜粋なし）',
      room.scars.length?'選ばなかった扉: '+room.scars.map(scar=>scar.word).join('、'):''
    ].filter(Boolean).join('\n');
  });
  const here=maze.rooms[maze.current],open=here.doors.map(door=>door.word);
  const order=maze.trail.map(i=>i+1),went=order.some((n,i)=>i&&n<=order[i-1]);
  return [
    '次は、一人の書き手のページを、読む人が言葉の扉を一つずつ選んで歩いた道すじです。ページどうしは、もとからつながっていたのではありません。この順で歩いたから、つながりました。扉は、直前に通ってきた言葉から開いています。',
    ...rooms,
    went?'歩いた順（戻りを含む）: '+order.join(' → '):'',
    'いま居るのは '+(maze.current+1)+' の部屋です。'+(open.length?'開いている扉は「'+open.join('」「')+'」で、まだどれも選んでいません。':'ここは行き止まりです。'),
    '要約や共通点の列挙ではなく、この道すじ全体を一つのものに統合してください。',
    '1. この順で歩いたから初めて言える考えを、一文で名づけてください。順を入れ替えると成り立たなくなる所を、抜粋の記述に沿って示してください。',
    '2. 扉になった言葉が、部屋を移るたびに意味をどう変えたかを、扉ごとに一行で示してください。',
    '3. 選ばなかった扉のうち、この統合にいちばん欠けているものを一つ選び、そこを歩いていたら何が変わったかを述べてください。',
    '4. 統合した考えを、新しい一ページとして書いてください。題名と、本文を三文で。',
    'ページから読み取れることと、あなたの仮説を区別してください。抜粋がない部屋は資料不足として扱ってください。'
  ].filter(Boolean).join('\n\n');
}
