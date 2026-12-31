// 船 (prototype): the pages that were mended on a later day, as ships in a sky that carries them
// like a sea (DESIGN.md, 船). One law is changed: the air floats a hull. Everything else is kept:
// a hull has planks, a wing has spars, a rudder steers, cloth sags and things cast shadows.
// A plank is one line of the page; a pale plank is a line written or changed on a later day than
// the page. This module is pure: the stored index, the fleet, the planking and the shapes.

export const SCHEMA=2,LEAD=5;
const JST=9*3600;
export const dayOf=seconds=>Math.floor((seconds+JST)/86400);
export function rng(seed){let s=seed|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.codePointAt(0),16777619);return h>>>0};
export const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- the stored index ---------- */
const IMAGE=/^\[(?:https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg)(?:\?\S*)?|https?:\/\/(?:i\.)?gyazo\.com\/\S+)\]$/i;
// One line of a page as a plank: how deep it is indented, what kind it is and its plain words.
// kind: 0 a line of text, 1 a heading, 2 a picture. A quoted line is cargo, not a plank.
export function lineOf(text){
  const raw=String(text),body=raw.trim(),indent=Math.min(9,raw.length-raw.trimStart().length);
  if(!body)return null;
  if(body.startsWith('>'))return {quote:true};
  const kind=IMAGE.test(body)?2:/^\[\*+ [^\]]+\]$/.test(body)?1:0;
  const plain=kind===2?'':body.replace(/\[\*+ ([^\]]+)\]/g,'$1').replace(/\[https?:\/\/\S+ ([^\]]+)\]/g,'$1')
    .replace(/\[([^\]]+?) https?:\/\/\S+\]/g,'$1').replace(/\[https?:\/\/[^\]]+\]/g,'').replace(/\[([^\]]+)\]/g,'$1').replace(/`/g,'').trim();
  return {quote:false,indent,kind,chars:kind===2?0:[...plain].length,plain};
}
// One line of a page as it is copied out (pagePrompt): a heading as "■ …", a picture as （画像）, a
// table row with its cells parted, a quoted line without its mark, emphasis without its brackets.
// Links keep their brackets, for a link added on a later day is part of what the later hand did; a
// link with a label keeps the label and drops the address. At most 400 characters.
export function copyLine(text){
  const body=String(text).trim(),head=/^\[\*+ ([^\]]+)\]$/.exec(body);
  const words=head?'■ '+head[1]:IMAGE.test(body)||/^\[https?:\/\/scrapbox\.io\/files\/[^\]\s]+\]$/.test(body)?'（画像）':body.replace(/^>\s*/,'').replace(/\t+/g,' | ')
    .replace(/\[\*+ ([^\]]+)\]/g,'$1').replace(/\[https?:\/\/\S+ ([^\]]+)\]/g,'[$1]').replace(/\[([^\]]+?) https?:\/\/\S+\]/g,'[$1]');
  return [...words].slice(0,400).join('');
}
// pages: [{id,created,lines:[{text,created,updated}]}], the first line being the title.
// A page is a ship when a plank of it was laid or changed on a later day (Japan time) than the
// page was made. The words of those planks are kept for the hull (at most 90 characters). Since
// schema 2 the page is kept too, for the copy icon alone: every line that is not empty, in the
// order of the page, as [mark, indent, day last changed, words]. mark: 0 as it was written,
// 1 there on the first day and changed on a later one, 2 added on a later day, 3 a quoted line.
// What a changed line said before is not public and is not kept.
export function buildShipPlates(pages,asOf){
  const ships=[];
  for(const page of pages){
    const born=dayOf(page.created),plates=[],words=[],whole=[];let quotes=0;
    for(const line of page.lines.slice(1)){
      const one=lineOf(line.text);
      if(!one)continue;
      const later=dayOf(line.created)>born||dayOf(line.updated)>born;
      whole.push([one.quote?3:dayOf(line.created)>born?2:later?1:0,one.quote?0:one.indent,dayOf(line.updated),copyLine(line.text)]);
      if(one.quote){quotes++;continue}
      plates.push([dayOf(line.updated),later?1:0,one.chars,one.indent,one.kind]);
      if(later)words.push([...one.plain].slice(0,90).join(''));
    }
    if(words.length)ships.push({id:page.id,plates,words,quotes,page:whole});
  }
  return {schemaVersion:SCHEMA,asOf,ships};
}
const whole=n=>Number.isInteger(n)&&n>=0;
// A file of schema 1 (no page kept) is still read: its ships fly, and have nothing to copy.
export function validShipPlates(data){
  return !!data&&(data.schemaVersion===SCHEMA||data.schemaVersion===1)&&Number.isFinite(data.asOf)&&Array.isArray(data.ships)&&data.ships.every(ship=>
    /^[a-f0-9]{24}$/.test(ship?.id)&&whole(ship.quotes)&&Array.isArray(ship.plates)&&Array.isArray(ship.words)&&
    ship.plates.every(p=>Array.isArray(p)&&p.length===5&&p.every(whole)&&p[1]<=1&&p[4]<=2)&&
    ship.words.every(w=>typeof w==='string'&&[...w].length<=90)&&ship.words.length===ship.plates.filter(p=>p[1]).length&&ship.words.length>0&&
    (data.schemaVersion===1?ship.page===undefined:Array.isArray(ship.page)&&ship.page.length>=ship.plates.length&&
      ship.page.every(l=>Array.isArray(l)&&l.length===4&&whole(l[0])&&l[0]<=3&&whole(l[1])&&l[1]<=9&&whole(l[2])&&typeof l[3]==='string'&&[...l[3]].length<=400)));
}

/* ---------- the fleet ---------- */
const same=title=>String(title).toLowerCase().replace(/[\s_]/g,'');
// data: the stored index. shelf: [{id,title,created}]. railway: [{id,title,links}] or null.
// now: seconds. A page that left the shelf is not drawn. The first ship is the one mended last.
export function fleetModel(data,shelf,railway,now){
  const books=new Map((shelf??[]).map(book=>[book.id,book])),today=dayOf(now);
  const pointed=new Map(),points=new Map();
  if(Array.isArray(railway)){
    const ids=new Map(railway.map(page=>[same(page.title),page.id]));
    for(const page of railway){
      const to=new Set((page.links??[]).map(link=>ids.get(same(link))).filter(id=>id&&id!==page.id));points.set(page.id,to.size);
      for(const id of to)pointed.set(id,(pointed.get(id)??0)+1);
    }
  }
  const ships=[];
  for(const stored of data?.ships??[]){
    const book=books.get(stored.id);if(!book)continue;
    let w=0;
    const plates=stored.plates.map(p=>({days:Math.max(0,today-p[0]),later:p[1]===1,chars:p[2],indent:p[3],kind:p[4],text:p[1]?stored.words[w++]:''}));
    const later=plates.filter(p=>p.later),text=plates.filter(p=>p.kind===0),ago=[...new Set(later.map(p=>p.days))].sort((a,b)=>a-b);
    ships.push({id:stored.id,title:book.title,created:book.created,age:Math.max(0,today-dayOf(book.created)),plates,later:later.length,
      mended:ago,last:ago[0],fresh:ago[ago.length-1]<=1,lit:ago[0]<=1,
      heads:plates.filter(p=>p.kind===1).length,pictures:plates.filter(p=>p.kind===2).length,depth:Math.max(0,...plates.map(p=>p.indent)),
      quotes:stored.quotes,pointed:pointed.get(stored.id)??0,points:points.get(stored.id)??0,chars:plates.reduce((a,p)=>a+p.chars,0),
      mean:text.reduce((a,p)=>a+p.chars,0)/Math.max(1,text.length),lines:later.filter(p=>p.text).slice(0,2).map(p=>p.text),page:stored.page??null});
  }
  ships.sort((a,b)=>a.last-b.last||b.later-a.later||(a.id<b.id?-1:1));
  // The ship that flies near is the one mended last among those with five or more later planks,
  // so that the first picture shows what the view is about. The rest keep their order.
  const lead=ships.findIndex(ship=>ship.later>=LEAD);
  if(lead>0)ships.unshift(...ships.splice(lead,1));
  return {asOf:data?.asOf??null,ships,planks:ships.reduce((a,s)=>a+s.later,0),town:Math.max(0,books.size-ships.length)};
}
export const headline=model=>model.ships.length?model.ships.length+'隻の船。あとの日に張り替えた板は '+model.planks+'枚。':'あとの日に直したページは、まだありません。';
export const daysAgo=d=>d===0?'今日':d===1?'昨日':d+'日前';
// What the copy icon on a ship's sheet copies: the whole page in its own order, every line marked
// as written that day, changed on a later day or added on a later day, as one text for ChatGPT
// (owner, 2026-12-31). What a changed line said before is not known, and whether the change was to
// its words, its indent or a link is not known either: the text says both and forbids restoring
// the old words by guessing. It asks what the later hand did to the page and which one line to
// mend next; it does not ask for the mended line, which is the writer's to write. The screen says
// none of this itself. The Reader calls no model and sends nothing.
const dateOf=day=>new Date(day*86400000).toISOString().slice(0,10);
const MARK=['元','直','足','引'];
export function pagePrompt(ship,url=''){
  const page=ship?.page??[],mended=page.filter(l=>l[0]===1||l[0]===2);
  if(!ship?.title||!mended.length)return '';
  const born=dayOf(ship.created),days=[...new Set(mended.map(l=>l[2]))].sort((a,b)=>a-b),last=days[days.length-1];
  const count=mark=>page.filter(l=>l[0]===mark).length,quoted=count(3)>0;
  const base=Math.min(...page.filter(l=>l[0]!==3&&!l[3].startsWith('■ ')).map(l=>l[1]),9);
  const many=days.length>1;
  const row=l=>MARK[l[0]]+(many&&(l[0]===1||l[0]===2)?' '+dateOf(l[2]).slice(5):'')+'｜'+'　'.repeat(l[0]===3||l[3].startsWith('■ ')?0:Math.max(0,l[1]-base))+l[3];
  return [
    '次は、一人の書き手が書いた一ページです。題は「'+ship.title+'」。書いた日は '+dateOf(born)+' で、'+(many?'あとの '+days.length+' 日に手が戻りました。最後は ':'')+(last-born)+' 日後の '+dateOf(last)+(many?' です。':' に手が戻りました。')+
      page.length+' 行のうち '+mended.length+' 行に、あとの日の手が入っています（直した行 '+count(1)+'、足した行 '+count(2)+'）。行はページの上からの順です。',
    ['行頭の印の意味は次のとおりです。','元｜書いた日のままの行','直｜書いた日にあった行を、あとの日に直した行','足｜あとの日に足した行',
      ...(quoted?['引｜ほかの人の文を引いた行。書き手の言葉ではありません']:[]),...(many?['「直」と「足」の印の横の月日は、その行に最後に手が入った日です。']:[])].join('\n'),
    '直す前の文は残っていません。「直」の行は直したあとの姿です。変わったのが言葉なのか、字下げなのか、リンクなのかは、記録からは分かりません。行頭の空白は字下げ、[ ] は別のページへのリンク、■ は見出しです。',
    ['「'+ship.title+'」',url].filter(Boolean).join('\n'),
    page.map(row).join('\n'),
    '要約や感想ではなく、あとの日の手がこのページに何をしたかを読んでください。',
    '1. 「直」と「足」の行を一つずつ取り上げ、その行がページの中でしている仕事を一行で示してください。言い切る、名づける、条件を付ける、例を足す、ほかの行につなぐ、など。その行の言葉に沿ってください。',
    '2. 「元」の行だけを続けて読んだページと、いまのページとで、言っていることはどこが違いますか。一つの文で言い切ってください。違いがなければ、そう示してください。',
    '3. あとの日の手は、ページのどこに集まり、どこには入っていませんか。手が入らなかったまとまりを、見出しで挙げてください。',
    '4. あとの日の行が言い始めたことと、噛み合わなくなった「元」の行はありますか。あれば一行だけ、そのまま引いてください。無理に見つけず、なければそう示してください。',
    '5. 次に手を入れる行を一つ選んでください。その行をそのまま引き、いまのページのどの行と噛み合わないのかを示してください。直した文は書かないでください。直すのは書き手です。',
    '行から読み取れることと、あなたの仮説を区別してください。直す前の文を推測で復元しないでください。'
  ].join('\n\n');
}

/* ---------- planking: which line lies where on the side of the hull ---------- */
const weight=p=>p.kind===2?5:Math.min(90,Math.max(p.kind===1?8:4,p.chars))*(p.later?2.2:1);
// Rows from the sheer down to the keel; within a row the lines follow one another from stern to bow
// in the order of the page. A plank is as long as its line; a mended plank is a little longer.
export function planking(ship){
  const total=ship.plates.reduce((a,p)=>a+weight(p),0),count=clamp(Math.round(Math.sqrt(total/9)),3,14);
  const rows=Array.from({length:count},()=>[]);let c=0;
  for(const plate of ship.plates){const w=weight(plate);rows[Math.min(count-1,Math.floor((c+w/2)/total*count))].push({plate,w});c+=w}
  for(const row of rows){
    if(!row.length)row.push({plate:null,w:1});
    const t=row.reduce((a,x)=>a+x.w,0);let x=0;
    for(const q of row){q.u0=x/t;x+=q.w;q.u1=x/t}
  }
  return rows;
}

/* ---------- the shape of a ship ---------- */
// The size follows the page: the length its characters, the wing the length of its lines.
// The hull is the hand of the yard: pages made on the same day share a bow, a stern and a bottom.
export function yardForm(day){
  const y=rng(hash('yard'+day)),pick=n=>Math.floor(y()*n);
  return {rake:[0,.07,.15][pick(3)],stern:pick(3),full:.42+.4*y(),shift:.68+.2*y(),rise:.1+.32*y(),poop:.04+.26*y(),vee:.5+.7*y(),step:true,wide:1,
    bottom:pick(3),tail:pick(3),rig:pick(3),castle:y()<.4};
}
const BARGE={rake:0,stern:1,full:.3,shift:.9,rise:.08,poop:.05,vee:.15,step:false,wide:1.3,bottom:2,tail:2,rig:0,castle:false};
// The build of a ship follows what the page is mostly made of.
//   barge: half quoted lines or more.      skiff: three lines or fewer, no picture.
//   airship: nine headings or more.        tower: mostly indented lines, two steps deep or more.
//   tall: no picture, no headings, long.   boat: the rest, a flying boat.
export function shipShape(ship){
  const r=rng(hash(ship.id)),L0=7+6.2*Math.log10(1+ship.chars/100),br=sm(8,42,ship.mean);
  const n=ship.plates.length,late=ship.plates.map((p,i)=>p.later?i/n:-1).filter(x=>x>=0),inside=ship.plates.filter(p=>p.indent>0).length/n;
  const kind=ship.quotes*2>=n?'barge':n<=3&&!ship.pictures?'skiff':ship.heads>=9?'airship':inside>=.5&&ship.depth>=2&&ship.heads<2?'tower':!ship.pictures&&L0>=10&&ship.heads<2?'tall':'boat';
  const barge=kind==='barge',air=kind==='airship',tower=kind==='tower',wing=kind==='boat'||barge||tower;
  const L=L0*(air?.62:tower?.86:1),heads=Math.min(air?12:7,ship.heads),bag=heads>=2;
  const yard=yardForm(dayOf(ship.created)),form=barge?BARGE:kind==='tall'?{...yard,bottom:1}:tower?{...yard,wide:1.22,full:Math.min(yard.full,.5)}:yard;
  const paint=Math.floor(r()*6),S={L,B:L*(.2+.1*br)*form.wide,D:L*(.15+.06*br),form};
  // Short lines: short wings, one over another. Long lines: one long wing.
  const planes=barge||tower?1:ship.mean<24?(n>=12&&ship.mean<19?3:2):1;
  const masts=kind==='tall'?[[.85,.58,.15],[.56,.7,.19],[.25,.56,.16]]:kind==='skiff'?[[.56,.8,.3]]:barge||ship.pictures>0||!wing?[]:L<10?[[.88,.42,.13]]:[[.88,.42,.13],[.2,.5,.16]];
  return {...S,kind,wing,env:L0,br,heads,bag,paint,barge,planes,twin:!air&&ship.heads>=9,
    span:!wing?S.B*.6:barge?L*.34:L*(.55+1.25*br)*(bag?.85:1)*(tower?.55:1),chord:L*(.25+.05*br)*(planes>1?.8:1),
    house:barge||kind==='skiff'?0:tower?1:L<=9?0:Math.min(3,ship.depth),levels:tower?2+Math.min(3,ship.depth):0,awning:kind!=='skiff'&&!barge&&!tower&&L>9&&ship.depth===0,
    masts,sails:masts.length,hulls:Math.min(3,ship.mended?.length??1),
    tail:kind!=='skiff'&&late.length>=2&&late.filter(x=>x>=.66).length>=late.length*.6,boats:kind==='skiff'?0:Math.min(4,ship.points??0),
    struts:2+Math.min(3,ship.depth),wires:Math.min(8,ship.pointed),engines:barge?0:ship.pictures>0?1+Math.min(2,ship.pictures-1):0,cargo:Math.min(8,ship.quotes)};
}
const FORM={rake:0,stern:0,full:.62,shift:.78,rise:.24,poop:.14,vee:1,step:true,wide:1,bottom:0,tail:0,rig:0,castle:false};
export function section(S,u){
  const {B,D}=S,f=S.form??FORM,uu=clamp(u,.001,.999);let hb=B/2*Math.pow(Math.sin(Math.PI*Math.pow(uu,f.shift)),f.full);
  if(f.stern===1)hb=Math.max(hb,B/2*.66*(1-sm(.02,.34,u)));
  // A stern castle: the deck steps up abaft the cabin.
  const sheer=D*(.42+f.rise*Math.pow(sm(.72,1,u),2)+f.poop*(1-sm(0,.4,u))+(f.castle?.3*(1-sm(.19,.23,u)):0)),kf=-D*(.58-.72*sm(.78,1,u));
  const ka=D*.22+(-D*.46-D*.22)*Math.pow(Math.min(1,u/.48),.8);
  // The bottom: a flying boat's step, a long keel that runs deep, or a flat floor.
  const keel=f.bottom===1?-D*(.12+.5*Math.pow(Math.sin(Math.PI*Math.pow(uu,.8)),.5)):f.bottom===2?-D*.44*sm(0,.16,u)*(1-sm(.8,1,u)):ka+(kf-ka)*(f.step?sm(.45,.5,u):sm(.15,.7,u));
  const dead=D*.24*f.vee*(f.bottom===2?.3:1)*sm(0,.2,u)*(1-.5*sm(.85,1,u));
  return {hb,sheer,keel,dead};
}
// Along the ship: a raked bow reaches forward at the deck, a counter reaches aft.
export const along=(S,u,v)=>{const f=S.form??FORM;return (u-.5)*S.L+f.rake*S.L*(v-.25)*sm(.7,1,u)-(f.stern===2?.1*S.L*v*(1-sm(0,.22,u)):0)};
export function hullPoint(S,u,v){
  const {hb,sheer,keel,dead}=section(S,u);
  return [along(S,u,v),keel+dead+v*(sheer-keel-dead),hb*(.74+.26*Math.sin(v*Math.PI*.7))];
}

/* ---------- meshes: position 3, normal 3, uv 2, colour 3, surface 1, glow 1 ---------- */
export const STRIDE=13;
// surface: 0 plain, 1 hull side (port picture), 2 cloth over ribs, 3 lapped planks, 4 hull side (starboard), 5 its own light
const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const INK={forest:hex('#192822'),panel:hex('#263D30'),active:hex('#354C3D'),line:hex('#465A4B'),muted:hex('#46614C'),aline:hex('#849889'),
  sage:hex('#B9C8AE'),ivory:hex('#F1EEE5'),cloth:hex('#ECE7D8'),dark:hex('#1B241F'),iron:hex('#2B352F'),spar:hex('#5D6F60'),rope:hex('#A9B49F')};
export const PAINTS=[INK.panel,INK.active,INK.muted,INK.line,hex('#2F4A44'),hex('#3D4F43')];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

export function meshBuilder(lean=false){
  const v=[],ix=[];
  // A sheet of (nu+1)×(nv+1) points; at(s,t) gives [x,y,z] or [x,y,z,u,v]. wrap joins t=0 and t=1.
  function sheet(nu,nv,at,{col=[.5,.5,.5],surface=0,glow=0,wrap=false}={}){
    const base=v.length/STRIDE,row=nv+1;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      const p=at(i/nu,j/nv);
      v.push(p[0],p[1],p[2],0,0,0,p[3]??i/nu,p[4]??j/nv,col[0],col[1],col[2],surface,glow);
    }
    const P=k=>{const o=(base+k)*STRIDE;return [v[o],v[o+1],v[o+2]]};
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const a=i*row+j,b=a+row;
      for(const [p,q,s] of [[a,b,a+1],[b,b+1,a+1]]){
        ix.push(base+p,base+q,base+s);
        const n=cross(sub(P(q),P(p)),sub(P(s),P(p)));
        for(const k of [p,q,s]){const o=(base+k)*STRIDE;v[o+3]+=n[0];v[o+4]+=n[1];v[o+5]+=n[2]}
      }
    }
    if(wrap)for(let i=0;i<=nu;i++){const a=(base+i*row)*STRIDE,b=(base+i*row+nv)*STRIDE;for(let k=3;k<6;k++)v[a+k]=v[b+k]=v[a+k]+v[b+k]}
    for(let k=base;k<v.length/STRIDE;k++){const o=k*STRIDE,n=unit([v[o+3],v[o+4],v[o+5]]);v[o+3]=n[0];v[o+4]=n[1];v[o+5]=n[2]}
  }
  const frame=(A,B)=>{const d=unit(sub(B,A)),e1=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0]));return [e1,cross(d,e1)]};
  function rod(A,B,rad=.05,col=INK.spar,sides=5,o={}){
    const [e1,e2]=frame(A,B);if(lean)sides=3;
    sheet(1,sides,(s,t)=>{const a=t*Math.PI*2;return add(lerp(A,B,s),add(scale(e1,Math.cos(a)*rad),scale(e2,Math.sin(a)*rad)))},{col,wrap:true,...o});
  }
  const path=(points,rad,col,sides=4)=>{for(let i=1;i<points.length;i++)rod(points[i-1],points[i],rad,col,sides)};
  // A line that hangs under its own weight between two points.
  function sag(A,B,drop,rad=.025,col=INK.iron){
    const mid=lerp(A,B,.5);mid[1]-=drop;
    path(Array.from({length:9},(_,i)=>{const t=i/8;return add(add(scale(A,(1-t)*(1-t)),scale(mid,2*t*(1-t))),scale(B,t*t))}),rad,col);
  }
  // A body turned about an axis from A to B; radius(q) along it.
  function turned(A,B,radius,col,{nu=8,nv=8,squash=[1,1],...o}={}){
    const [e1,e2]=frame(A,B);if(lean){nu=Math.min(nu,4);nv=Math.min(nv,5)}
    sheet(nu,nv,(s,t)=>{const a=t*Math.PI*2,r=radius(s);return [...add(lerp(A,B,s),add(scale(e1,Math.cos(a)*r*squash[0]),scale(e2,Math.sin(a)*r*squash[1]))),s,t]},{col,wrap:true,...o});
  }
  const pod=(C,len,rad,col,o)=>turned(add(C,[-len/2-rad,0,0]),add(C,[len/2+rad,0,0]),q=>rad*Math.pow(Math.sin(Math.PI*clamp(q,.02,.98)),.5),col,o);
  const ball=(C,rad,col,o)=>turned(add(C,[0,-rad,0]),add(C,[0,rad,0]),q=>rad*Math.sin(Math.PI*clamp(q,.02,.98)),col,{nu:6,nv:8,...o});
  // A box about C; turn is a function on a point about the centre (or nothing).
  function box(C,[w,h,d],col,turn=p=>p,o={}){
    const corner=(x,y,z)=>add(C,turn([x*w/2,y*h/2,z*d/2]));
    for(const [a,b,c] of [[0,1,2],[1,2,0],[2,0,1]])for(const side of [-1,1]){
      const at=(s,t)=>{const p=[0,0,0];p[a]=side;p[b]=s*2-1;p[c]=t*2-1;return corner(...p)};
      sheet(1,1,at,{col,...o});
    }
  }
  return {sheet,rod,path,sag,turned,pod,ball,box,
    done:()=>({vertices:new Float32Array(v),indices:new Uint32Array(ix)})};
}
const rotZ=a=>p=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a),p[2]];
const rotY=a=>p=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
const rotX=a=>p=>[p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];

// Where the letters lie across their band of the picture (planks.js paints them there).
// Where the letters of sail i lie across their band of the picture (planks.js paints them there):
// a column a tenth of the band wide (the shader knows this tenth), which on the cloth is
// LETTERS.tall times as tall as it is wide.
export const LETTERS={sail:i=>[.1*i,.1*i+.1],tall:2.5};
// What a ship has in letters besides its name on the hull: up to three lines written on a later day,
// one for each sail.
const letters=(text,most)=>{const c=[...String(text??'').replace(/\s+/g,' ').trim()];return c.length>most?[...c.slice(0,most-1),'…']:c};
export function shipLetters(ship){
  const lines=[];
  for(const p of ship.plates){if(lines.length===3)break;if(!p.later||!p.text||/https?:|[$\\]/.test(p.text))continue;const c=letters(p.text.replace(/^[\s#>\-・*\[\]]+/,''),24);if(c.length>=4)lines.push(c)}
  return {lines};
}
// One ship in its own space: the bow toward +x, up +y. detail: 0 far, 1 near (wires, the crew).
// Returns the mesh, where the propellers turn, where the lamp hangs and how far the ship reaches.
// loose: leave the sails out and say how each is bent to its spars (rig), for cloth that moves (sails.js).
export function shipMesh(ship,detail=1,{loose=false}={}){
  const S=shipShape(ship),{L,B,D,span,chord,heads,bag}=S,r=rng(hash(ship.id)+3),hi=detail>0,m=meshBuilder(!hi),NU=hi?64:18;
  const paint=PAINTS[S.paint],old=Math.log(1+ship.age)/Math.log(31),body=mix(paint,INK.aline,.06+.2*old);
  // The two sides carry the planks; the bottom and the deck close the hull. A page mended on a second
  // day has a second, smaller hull lashed alongside, and on a third day one on the other side.
  const stepped=S.form.bottom===0&&S.form.step;
  const hull=(k,dx,dy,dz)=>{
    const P=p=>[p[0]*k+dx,p[1]*k+dy,p[2]*k+dz],n=k<1?Math.round(NU/2):NU;
    for(const side of [1,-1]){
      m.sheet(n,hi?10:4,(s,t)=>{const u=.002+s*.996,p=hullPoint(S,u,t);return [...P([p[0],p[1],side*p[2]]),u,t]},{col:body,surface:side>0?1:4});
      m.sheet(n,1,(s,t)=>{const u=.002+s*.996,h=section(S,u),x=along(S,u,0);return P(t?[x,h.keel+h.dead,side*h.hb*.74]:[x,h.keel,0])},{col:mix(paint,INK.forest,.45)});
      m.sheet(n,1,(s,t)=>{const u=.002+s*.996,h=section(S,u),x=along(S,u,1),w=h.hb*(.74+.26*Math.sin(Math.PI*.7));return P(t?[x,h.sheer+h.hb*.22,0]:[x,h.sheer,side*w])},{col:hex('#8D9686')});
    }
    // A transom closes a stern that was cut square.
    if(S.form.stern===1)m.sheet(hi?6:2,1,(s,t)=>{const p=hullPoint(S,.002,s);return P([p[0]-.02,p[1],(t*2-1)*p[2]])},{col:mix(paint,INK.forest,.3)});
  };
  hull(1,0,0,0);
  for(let i=1;i<S.hulls;i++){
    const side=i%2?1:-1,k=.56,dz=side*(B*.5+B*k*.5+1.1+L*.03),dy=D*.42*(1-k);hull(k,-L*.04,dy,dz);
    const yb=dy+section(S,.5).sheer*k+.12;
    for(const u of [.3,.5,.7]){const a=section(S,u),x=along(S,u,1);m.rod([x,a.sheer+.1,side*a.hb*.9],[x*k-L*.04,yb,dz],.085,INK.spar,6)}
    // A deck of slats between the two.
    const a0=section(S,.34),a1=section(S,.66);
    m.sheet(1,1,(q,t)=>{const u=.34+.32*q,a=section(S,u);return [along(S,u,1)*(1-t*(1-k))-t*L*.04,(a.sheer+.16)*(1-t)+(yb+.06)*t,side*a.hb*.95*(1-t)+(dz-side*section(S,u).hb*k*.6)*t,q*3,t*6]},{col:hex('#8D9686')});
  }
  if(stepped){const h=section(S,.48);m.box([(.48-.5)*L,h.keel+h.dead*.5+D*.03,0],[.1,D*.1,h.hb*1.3],mix(paint,INK.forest,.6))}
  // A long keel carries a fin under it; the yard that builds them so does not cut a step.
  if(S.form.bottom===1)m.sheet(hi?10:4,1,(q,t)=>{const u=.24+.5*q,h=section(S,u);return [along(S,u,0),h.keel-t*D*.2*Math.sin(Math.PI*clamp(q,.04,.96)),0]},{col:mix(paint,INK.forest,.55)});
  const at=(u,zf,dy=0)=>{const h=section(S,u);return [along(S,u,1),h.sheer+h.hb*.22*(1-Math.abs(zf))+dy,h.hb*zf]};
  const cloth={col:INK.cloth,surface:2,glow:.42},lettered=(kind,i,wide,tall)=>({col:[i<0?-1:LETTERS.sail(i)[0],wide,tall],surface:kind,glow:.42}),word=hi?shipLetters(ship):{lines:[]},dyed=word.lines.length,rig=[];
  // The wing: cloth over ribs, longer where the lines of the page are longer.
  const air=S.kind==='airship',wy=D*.42+1.25+L*.03+(air?1.5:0),uw=.6,wc=at(uw,0,wy);
  const wingY=(x,z)=>{const k=Math.abs(z)/span;return .13*chord*(1-Math.pow(2*x/chord,2))*(1-.5*k)+k*k*span*.075};
  const wingX=(x,z)=>{const k=Math.abs(z)/span;return x*(1-.5*k*k*k)-k*k*chord*.35};
  const planes=S.planes,gap=chord*.62,lift=(planes-1)*gap;
  const onWing=(x,z,dy=0,p=0)=>add(wc,[wingX(x,z)+p*chord*.16,wingY(x,z)+dy+p*gap,z]);
  const ribs=Math.max(7,Math.round(span/.9))*2;
  for(let p=0;p<(S.wing?planes:0);p++){
    m.sheet(hi?36:12,hi?10:3,(s,t)=>{const z=(s*2-1)*span,x=(t-.5)*chord;return [...onWing(x,z,0,p),s*ribs,1-t]},cloth);
    for(const side of [1,-1])m.path(Array.from({length:hi?13:5},(_,k)=>onWing(chord*.5,side*span*k/(hi?12:4),-.02,p)),.07,INK.spar,5);
    // Posts between one wing and the next.
    if(p)for(const side of [1,-1])for(const q of hi?[.28,.6,.9]:[.6])for(const x of hi?[-.3,.3]:[0])m.rod(onWing(x*chord,side*span*q,.02,p-1),onWing(x*chord,side*span*q,-.04,p),.04);
  }
  // Struts stop at a fitting under the wing; a deeper indent means more of them.
  for(let k=0;k<(S.wing?S.struts:0);k++)for(const side of [1,-1]){
    const z=span*(.16+.5*k/Math.max(1,S.struts-1)),top=onWing((k%2?-.3:.3)*chord,side*z,-.1);
    const foot=at(uw+.06-.12*(k%2),side*.9);m.rod(foot,top,.055);if(hi){m.ball(top,.11,INK.iron);m.ball(foot,.12,INK.iron)}
  }
  // Bracing wires: one for each page that points at this one (at most eight).
  if(detail&&S.wing)for(let k=0;k<S.wires;k++){
    const side=k%2?-1:1,z=span*(.35+.55*((k>>1)+1)/Math.ceil(S.wires/2+.5));
    m.sag(at(uw+(k%4<2?.24:-.28),side*.9),onWing(0,side*z),.1,.016);
  }
  if(S.wing)for(const side of [1,-1]){const z=span*.86,f=add(wc,[-chord*.3,wingY(0,z)-1,side*z]);m.pod(f,L*.06,.2+L*.008,paint);m.rod(f,add(f,[.15,1,0]),.035)}
  // The envelope: one long body of cloth over hoops, a bay for each heading.
  let top=wc[1]+.6+lift;
  if(bag){
    // Six headings or more: two slimmer bodies side by side, the bays shared between them.
    const twin=S.twin,bays=twin?Math.ceil(heads/2):heads,bl=air?S.env*1.18:L*(.74+.035*heads),R=air?S.env*.165:L*(twin?.088:.115),by=wc[1]+(S.wing?wingY(0,0)+lift:0)+R*.9,prof=q=>Math.pow(q,.55)*Math.pow(1-q,.42)/.563;
    for(const off of twin?[-1,1]:[0]){
      const z0=off*R*1.22;
      m.sheet(hi?44:14,hi?18:7,(s,t)=>{const fr=(s*bays)%1,pinch=1-.045*Math.exp(-Math.pow(Math.min(fr,1-fr)/.09,2)),rad=R*prof(clamp(s,.003,.997))*pinch,a=t*Math.PI*2;
        return [(s-.42)*bl+L*.02,by+Math.cos(a)*rad*.92,z0+Math.sin(a)*rad*1.12,s*bays,t*3]},{...cloth,glow:.4,wrap:true});
      m.rod([L*.05-bl*.4,by-R*.9,z0],[L*.05+bl*.4,by-R*.9,z0],.07);
      if(detail)for(let k=0;k<bays;k+=2)for(const side of off?[off]:[1,-1]){
        const q=(k+.5)/bays;m.sag([(q-.42)*bl+L*.02,by-R*prof(q)*.6,z0+side*R*prof(q)*.85],at(clamp(.5+(q-.42)*.75,.1,.93),side*.96),.04,.013,INK.rope);
      }
    }
    if(air){
      // Four fins at the tail of the envelope, and lines down to the car all along it.
      const xf=(.17-.42)*bl+L*.02,fl=bl*.14,fr=R*.72;
      for(let k=0;k<4;k++){const a=k*Math.PI/2+Math.PI/4,c=Math.cos(a),sn=Math.sin(a);
        m.sheet(hi?4:2,1,(q,t)=>{const rr=R*prof(clamp(.17-.13*q,.005,1))*.9+(t?fr*(1-.75*q*q)*Math.sin(Math.PI*clamp(q+.12,0,1)):0);return [xf-q*fl-(t?fl*.25:0),by+c*rr*.92,sn*rr*1.12,q*4,t]},{...cloth,glow:.4})}
      if(detail)for(const q of [.3,.42,.54,.66])for(const side of [1,-1])m.sag([(q-.42)*bl+L*.02,by-R*prof(q)*.75,side*R*prof(q)*.6],at(clamp(.5+(q-.48)*1.9,.08,.94),side*.9),.03,.014,INK.rope);
    }
    if(hi){
      const e=rng(hash(ship.id)+11),zs=twin?[-1,1]:[0],on=(q,a,z0,k=1.012)=>{const rad=R*prof(clamp(q,.02,.98))*k;return [(q-.42)*bl+L*.02,by+Math.cos(a)*rad*.92,z0+Math.sin(a)*rad*1.12]};
      for(const off of zs){
        const z0=off*R*1.22;
        // Cloth laid over a tear, a little proud and a tone apart; older ships carry more of them.
        for(let k=0;k<3+Math.round(old*5);k++){
          const q0=.14+.7*e(),a0=(e()-.5)*4.2,dq=.02+.03*e(),da=.14+.2*e(),tone=mix(INK.cloth,e()<.5?INK.sage:INK.aline,.22+.3*e());
          m.sheet(2,2,(u,v)=>on(q0+dq*u,a0+da*v,z0,1.014),{col:tone,glow:.3});
        }
        // The band along each side where the lines are made fast, and a seam along the top.
        for(const a of off?[off*2.1]:[2.1,-2.1])m.path(Array.from({length:17},(_,k)=>on(.1+.8*k/16,a,z0,1.01)),.04,INK.rope,4);
        m.path(Array.from({length:17},(_,k)=>on(.06+.88*k/16,0,z0,1.008)),.03,INK.aline,3);
      }
      // Sand in bags under the keel of the envelope, to be let go.
      for(let k=0;k<(air?6:2);k++){const q=.3+.4*(k+.5)/(air?6:2),P=[(q-.42)*bl+L*.02,by-R*prof(q)*.92,(k%2?-1:1)*R*.12];
        m.rod(P,add(P,[0,-.5,0]),.012,INK.rope,3);m.pod(add(P,[0,-.66,0]),.05,.13,INK.sage,{nu:5,nv:6});}
    }
    if(twin)for(const q of [.2,.5,.8])m.rod([(q-.42)*bl+L*.02,by,-R*1.22],[(q-.42)*bl+L*.02,by,R*1.22],.05);
    top=by+R;
  }
  // Engines: one for a page with a picture, set under the root of the wing; two small ones in the
  // leading edge when there are more pictures.
  const props=[];
  if(S.engines){
    const k=.8+L*.02,P=add(wc,[chord*.62,wingY(chord*.4,0)-.5*k,0]);
    for(const sx of [-1,1])for(const sz of [-1,1])m.rod(add(P,[sx*.45*k,.2*k,sz*.2*k]),add(wc,[chord*.3+sx*.3,wingY(chord*.3,0),sz*.5*k]),.045);
    for(const side of [1,-1])m.rod(at(.7,side*.5),add(P,[0,-.3*k,side*.3*k]),.05);
    m.pod(add(P,[-.15*k,-.05*k,0]),1.1*k,.36*k,mix(paint,INK.forest,.2),{nu:10,nv:10});
    m.box(P,[1.3*k,.5*k,.45*k],hex('#33443A'));
    if(hi)for(let c=0;c<6;c++)for(const side of [-1,1]){
      const base=add(P,[(-.5+c*.2)*k,.14*k,side*.12*k]);
      m.rod(base,add(base,[0,.3*k,side*.14*k]),.09*k,INK.iron,6);
      m.rod(add(P,[(-.5+c*.2)*k,.3*k,side*.3*k]),add(P,[(-.75+c*.2)*k,.36*k,side*.42*k]),.03,INK.dark,4);
    }
    m.box(add(P,[.5*k,-.02,0]),[.12*k,.8*k,.75*k],hex('#586A5C'));
    props.push({at:add(P,[.86*k,0,0]),size:k,phase:r()*6});
    for(let q=0;q<S.engines-1;q++){
      const z=(q%2?1:-1)*span*.24,N=add(onWing(chord*.5,z,.02),[.1,0,0]);
      m.pod(N,.7,.2,hex('#47584C'));props.push({at:add(N,[.62,0,0]),size:.52,phase:r()*6});
    }
  }
  // The rudder is one of the laws that were not changed. A yard hangs it as a tall fin, as two fins at
  // the ends of the tailplane, or as a ship's rudder under the stern with a low fin.
  {const tp=at(.035,0,0),fh=D*.95+1.1,fl=L*.15,q2=(a,b,c,t)=>add(add(scale(a,(1-t)*(1-t)),scale(b,2*t*(1-t))),scale(c,t*t));
    const lead=t=>q2([fl*.55,0,0],[fl*.1,fh*.75,0],[-fl*.35,fh,0],t),trail=t=>t<.5?q2([-fl*.3,0,0],[-fl*.42,fh*.2,0],[-fl*.6,fh*.55,0],t*2):q2([-fl*.6,fh*.55,0],[-fl*.75,fh*.98,0],[-fl*.35,fh,0],t*2-1);
    const fin=(O,k)=>{m.sheet(hi?10:5,1,(s,t)=>{const p=add(O,scale(add(t?trail(s):lead(s),[0,-.1,0]),k));return [...p,s*5,t]},{...cloth,glow:.4});
      m.rod(add(O,scale([fl*.55,0,0],k)),add(O,scale([-fl*.35,fh,0],k)),.05)};
    const kind=S.form.tail;
    if(kind===0){fin(tp,1);m.box(add(tp,[-fl*.3,fh*.62,0]),[L*.085,.05,B*1.25],hex('#E4DFCF'),p=>p,{glow:.3})}
    else if(kind===1){
      const w=B*.78,y=fh*.3;m.box(add(tp,[-fl*.25,y,0]),[L*.085,.05,w*2],hex('#E4DFCF'),p=>p,{glow:.3});
      for(const side of [1,-1]){fin(add(tp,[-fl*.05,y-fh*.2,side*w]),.62);m.rod(add(tp,[0,0,side*B*.12]),add(tp,[-fl*.25,y,side*w*.7]),.045)}
    }else{
      fin(tp,.5);const h=section(S,.012),x=along(S,.012,.5),bl=L*.075,top=h.sheer-.1,bot=h.keel+h.dead*.5-D*.08;
      m.sheet(1,hi?6:2,(q,t)=>[x-.05-q*bl*(.55+.45*t),top+(bot-top)*t,0,q*2,t*6],{col:mix(paint,INK.aline,.14),surface:3});
      m.rod([x-.04,top+.5,0],[x-.04,bot,0],.06);m.rod([x-.04,top+.45,0],[x+L*.05,top+.6,0],.04);
      if(hi)for(const q of [.25,.6,.9])m.box([x-.1,top+(bot-top)*q,0],[.3,.07,.14],INK.iron);
    }
  }
  // The cabin is the side planking carried up and turned over into a roof, abaft the wing.
  let chimney=null;
  if(S.house){
    const u0=.1,u1=.4,hh=1.55,wall=mix(paint,INK.aline,.14);
    const rise=u=>Math.pow(Math.sin(Math.PI*clamp((u-u0)/(u1-u0),0,1)),.42);
    for(const side of [1,-1])m.sheet(hi?24:8,hi?8:4,(s,t)=>{
      const u=u0+s*(u1-u0),h=section(S,u),w=h.hb*(.74+.26*Math.sin(Math.PI*.7)),k=rise(u),up=Math.min(1,t/.6),over=Math.max(0,(t-.6)/.4);
      const y=h.sheer+hh*k*(up*.86+.14*Math.sin(over*Math.PI/2)),z=w*(1-.1*up*k)*(1-over*over*.999);
      return [(u-.5)*L,Math.max(y,h.sheer+h.hb*.22*(1-z/Math.max(.01,w))*(1-k)),side*z,s*3,t*8];
    },{col:wall,surface:3});
    // Round windows: lit when the page was mended today or yesterday.
    if(hi||ship.lit)for(const side of [1,-1])for(const u of [.2,.25,.3]){
      const h=section(S,u),w=h.hb*(.74+.26*Math.sin(Math.PI*.7)),C=[(u-.5)*L,h.sheer+hh*rise(u)*.5,side*(w*(1-.05*rise(u))+.06)];
      m.turned(add(C,[0,0,-side*.08]),add(C,[0,0,side*.03]),q=>.23,mix(wall,INK.forest,.45),{nu:1,nv:12});
      m.turned(add(C,[0,0,-side*.08]),add(C,[0,0,side*.045]),q=>.15*(1-q*.2),ship.lit?[.6,.585,.5]:INK.forest,{nu:2,nv:12,surface:ship.lit?5:0});
    }
    chimney=at(.2,.4,hh+.75);m.rod(at(.2,.4,hh*.2),chimney,.075,mix(paint,INK.forest,.5),6);
    if(hi)for(const side of [1,-1]){
      const rail=Array.from({length:7},(_,q)=>at(.42+.14*q/6,side*.97,.62));
      m.path(rail,.03,INK.spar);for(let q=0;q<7;q+=2)m.rod(at(.42+.14*q/6,side*.97,0),rail[q],.028);
    }
  }
  // A deeper indent: a house on the cabin, and a bridge over that.
  if(S.house>=2||S.kind==='tower'){
    const wall=mix(paint,INK.aline,.14),glass=ship.lit?[.6,.585,.5]:INK.forest,tw=S.kind==='tower',w=section(S,.27).hb*1.25,c=at(tw?.25:.27,0,.95);
    // Walls that stand, then turn over into the roof, as the cabin does; the ends are closed.
    const hut=(C,l,h,d)=>{
      const prof=t=>{const a=clamp((t-.3)/.4,0,1)*Math.PI;return t<.3?[-d/2,h*.7*t/.3]:t>.7?[d/2,h*.7*(1-t)/.3]:[-d/2*Math.cos(a),h*.7+h*.3*Math.sin(a)]};
      m.sheet(hi?4:1,hi?12:6,(q,t)=>{const [z,y]=prof(t);return [C[0]+(q-.5)*l,C[1]+y,C[2]+z,q*2,t*9]},{col:wall,surface:3});
      for(const e of [-1,1])m.sheet(hi?12:6,1,(q,t)=>{const [z,y]=prof(q);return [C[0]+e*l/2,C[1]+y*t,C[2]+z]},{col:mix(wall,INK.forest,.2)});
      for(const side of [1,-1])for(const k of [-1,0,1]){
        const W=[C[0]+k*l*.3,C[1]+h*.45,C[2]+side*d/2];
        if(hi){m.box(W,[l*.2,h*.3,.045],mix(wall,INK.forest,.5));m.box(add(W,[0,-h*.16,side*.05]),[l*.22,.035,.12],INK.spar);m.rod(add(W,[0,-h*.12,side*.04]),add(W,[0,h*.12,side*.04]),.014,INK.spar,3)}
        m.box(W,[l*.16,h*.24,.06],glass,p=>p,{surface:ship.lit?5:0});
      }
      m.box([C[0]+l/2,C[1]+h*.5,C[2]],[.06,h*.24,d*.6],glass,p=>p,{surface:ship.lit?5:0});
    };
    if(S.kind==='tower'){
      // Indented lines, level on level: a house for each step, each on a floor that reaches past it.
      for(let k=0;k<S.levels;k++){
        const ck=add(c,[L*.01*k,k*1.38-.1,0]),l=L*.24*(1-.1*k),d=w*1.08*(1-.09*k);
        m.box(add(ck,[0,-.03,0]),[l*1.16,.07,d*1.34],hex('#8D9686'));hut(ck,l,1.42,d);
        if(hi){
          // Knees under each floor, a ladder up the after end, and a stovepipe where somebody cooks.
          if(k)for(const side of [1,-1])for(const e of [-1,1])m.rod(add(ck,[e*l*.5,-.06,side*d*.62]),add(ck,[e*l*.42,-.62,side*d*.5]),.035,INK.spar,4);
          const la=add(ck,[-l*.58-.05,-.02,(k%2?-1:1)*d*.2]);
          for(const z of [-.16,.16])m.rod(add(la,[0,-1.38,z]),add(la,[0,.05,z]),.022,INK.spar,3);
          for(let q=0;q<5;q++)m.rod(add(la,[0,-1.2+q*.27,-.16]),add(la,[0,-1.2+q*.27,.16]),.018,INK.spar,3);
          if(k%2===0){const sp=add(ck,[l*.3,1.3,(k%4?-1:1)*d*.28]);m.rod(sp,add(sp,[0,.75,0]),.05,mix(paint,INK.forest,.5),5);m.rod(add(sp,[0,.75,0]),add(sp,[.16,.86,0]),.05,mix(paint,INK.forest,.5),5)}
        }
        if(hi&&k)for(const side of [1,-1])m.path([add(ck,[-l*.58,0,side*d*.64]),add(ck,[-l*.58,.5,side*d*.64]),add(ck,[l*.58,.5,side*d*.64]),add(ck,[l*.58,0,side*d*.64])],.028,INK.spar);
      }
    }else hut(c,L*.13,1.5,w);
    if(S.house>=3){
      const c2=add(c,[L*.015,1.42,0]),deck=hex('#8D9686');hut(c2,L*.075,1.05,w*.62);
      // The wings of the bridge reach past the side, with a rail.
      m.box(add(c2,[0,.03,0]),[L*.05,.06,w*2.3],deck);
      for(const side of [1,-1])m.rod(add(c2,[0,0,side*w*1.1]),at(.3,side*.96,.2),.04);
      if(hi)for(const side of [1,-1])for(const dx of [-1,1])m.path([add(c2,[dx*L*.025,.03,side*w*.32]),add(c2,[dx*L*.025,.55,side*w*.32]),add(c2,[dx*L*.025,.55,side*w*1.13]),add(c2,[dx*L*.025,.03,side*w*1.13])],.03,INK.spar);
    }
  }
  // No indent at all: an open deck under a cloth.
  if(S.awning){
    const w=section(S,.26).hb*.8,P=[[.16,1],[.16,-1],[.36,1],[.36,-1]].map(([u,z])=>at(u,z*.8,0)),hgt=1.45;
    for(const q of P)m.rod(q,add(q,[0,hgt,0]),.04);
    m.sheet(hi?6:2,hi?6:2,(s,t)=>{const a=lerp(P[1],P[0],t),b=lerp(P[3],P[2],t),q=lerp(a,b,s);return [q[0],q[1]+hgt-.22*Math.sin(s*Math.PI)*Math.sin(t*Math.PI),q[2],s*4,t]},cloth);
  }
  // Written on at the end: a gallery built out past the stern, and a band where the new work begins.
  if(S.tail){
    const e=at(.012,0,-.08),l=L*.085,w=Math.max(.9,section(S,.06).hb*1.5),h=section(S,.012);
    m.box(add(e,[-l*.5,0,0]),[l*1.15,.07,w],INK.cloth,p=>p,{glow:.3});
    for(const side of [1,-1]){
      m.rod(add(e,[-l*.95,0,side*w*.42]),[e[0],h.keel+(h.sheer-h.keel)*.35,side*h.hb*.4],.045);
      if(hi)m.path([add(e,[0,.6,side*w*.48]),add(e,[-l*1.05,.6,side*w*.48]),add(e,[-l*1.05,.6,0])],.03,INK.spar);
      if(hi)for(const q of [0,.5,1])m.rod(add(e,[-l*1.05*q,0,side*w*.48]),add(e,[-l*1.05*q,.6,side*w*.48]),.028);
      m.path(Array.from({length:hi?9:4},(_,k)=>{const p=hullPoint(S,.22,k/(hi?8:3));return [p[0],p[1],side*(p[2]+.02)]}),.04,INK.spar,4);
    }
  }
  // A boat on davits for each page this one points at (at most four).
  for(let i=0;i<S.boats;i++){
    const side=i%2?-1:1,u=.455-.15*(i>>1),h=section(S,u),out=h.hb+.6,y=h.sheer+1.15,x=along(S,u,1),bl=Math.min(2,L*.12);
    for(const dx of [-1,1]){const foot=at(u+dx*.028,side*.95);m.path([foot,[foot[0],y,foot[2]],[x+dx*bl*.42,y+.08,side*out]],.045,INK.iron);
      if(hi)m.rod([x+dx*bl*.42,y+.08,side*out],[x+dx*bl*.42,y-.6,side*out],.012,INK.rope,3)}
    // An open boat: half a shell, a little sheer at the ends, a thwart across it.
    const C=[x,y-.62,side*out],bc=mix(PAINTS[(S.paint+1+i)%6],INK.sage,.62),bw=q=>.33*Math.pow(Math.sin(Math.PI*clamp(q,.03,.97)),.6);
    m.sheet(hi?10:4,hi?6:3,(s,t)=>{const a=Math.PI*(1+t),q=bw(s);return [C[0]+(s-.5)*bl,C[1]+Math.sin(a)*q*1.1+.1*Math.pow(2*s-1,2),C[2]+Math.cos(a)*q]},{col:bc});
    m.sheet(hi?10:4,hi?6:3,(s,t)=>{const a=Math.PI*(2-t),q=bw(s)*.93;return [C[0]+(s-.5)*bl,C[1]+Math.sin(a)*q*1.1+.1*Math.pow(2*s-1,2)+.01,C[2]+Math.cos(a)*q]},{col:mix(bc,INK.forest,.45)});
    if(hi)m.box([C[0],C[1]-.03,C[2]],[.09,.03,.58],INK.cloth);
  }
  // A page without a picture has no engine: it goes under sail. The rig is the yard's.
  for(let i=0;i<S.sails;i++){
    const [u,hf,wf]=S.masts[i],foot=at(u,0,0),hm=bag?Math.max(1.3,wc[1]+wingY(0,0)+lift-L*.02-foot[1]):L*hf,w=L*wf,x0=foot[0],y0=foot[1]+(u>.1&&u<.4&&S.house?1.9:.75),hs=Math.max(.9,foot[1]+hm-y0-.1);
    m.rod(foot,add(foot,[0,hm,0]),.075,INK.spar,6);
    if(hi){
      // Shrouds to each side with rungs to climb by, and a stay forward.
      const head=add(foot,[0,hm*.88,0]);
      for(const side of [1,-1]){
        const a=at(clamp(u-.035,.03,.97),side*.95),b=at(clamp(u+.012,.03,.97),side*.95);
        m.rod(a,head,.014,INK.rope,3);m.rod(b,head,.014,INK.rope,3);
        for(let k=1;k<7;k++){const t=k/9;m.rod(lerp(a,head,t),lerp(b,head,t),.01,INK.rope,3)}
        for(const q of [a,b])m.box(add(q,[0,.08,0]),[.09,.16,.07],INK.iron);
      }
      m.rod(head,at(clamp(u+.1,.03,.985),0,.05),.012,INK.rope,3);
      m.ball(add(foot,[0,hm,0]),.09,INK.spar);
    }
    if(S.form.rig===0){
      // Square sails on yards across the ship, a smaller one over a larger.
      for(const [ya,yb,ww] of hs>2.6?[[0,.56,1],[.6,1,.7]]:[[0,1,1]]){
        const W=Math.max(1.6,B*1.5)*ww,a=y0+hs*ya,b=y0+hs*yb;
        // A line written on a later day is dyed into the lower sail, large and pale; a square sail shows it ahead and astern.
        const wd=Math.min(W*.92,(b-a)*.9/LETTERS.tall);
        const dress=lettered(8,i<dyed&&ya===0?i:-1,W/wd,(b-a)/(wd*LETTERS.tall));
        m.rod([x0+.07,b,-W/2-.1],[x0+.07,b,W/2+.1],.05);
        if(loose){
          // Bent to its yard along the head; the foot is free and held by its two corners, each on a sheet.
          const nu=10,nv=10;
          rig.push({nu,nv,...dress,slack:1.1,flat:(q,t)=>[x0+.07,a+(b-a)*t,(q-.5)*W],uv:(q,t)=>[q*5,t],held:[...Array.from({length:nu+1},(_,k)=>[k,nv]),[0,0],[nu,0]]});
          for(const sd of [1,-1])m.rod([x0+.07,a,sd*W/2],ya?[x0+.07,a-.25,sd*W*.6]:at(clamp(u-.06,.03,.97),sd*.9,.05),.012,INK.rope,3);
        }else{
          m.sheet(hi?6:2,hi?5:2,(q,t)=>[x0+.07+W*.16*Math.sin(Math.PI*q)*Math.sin(Math.PI*clamp(t,.08,.92)),a+(b-a)*t,(q-.5)*W*(1-.08*Math.sin(Math.PI*t)),q*5,t],dress);
          m.rod([x0+.07,a,-W/2],[x0+.07,a,W/2],.04);
        }
      }
    }else{
      // Fore and aft: a lugsail on a yard, or a sail stiffened with battens that stands like a fan.
      const fan=S.form.rig===2,C=fan?[[x0+w*.38,y0],[x0-w*.72,y0+hs*.06],[x0+w*.3,y0+hs*.74],[x0-w*.8,y0+hs]]:[[x0+w*.5,y0],[x0-w*.62,y0+hs*.1],[x0+w*.36,y0+hs*.72],[x0-w*.4,y0+hs]];
      const at2=(q,t)=>{const a=lerp([...C[0],0],[...C[1],0],q),b=lerp([...C[2],0],[...C[3],0],q),p=lerp(a,b,t);return [p[0],p[1],.07+w*.14*Math.sin(Math.PI*q)*Math.sin(Math.PI*clamp(t,.1,.9))]};
      // A line written on a later day is dyed into the sail, large and pale, and runs off its edges.
      const span=Math.hypot(C[2][0]-C[0][0],C[2][1]-C[0][1]),wd=Math.min(w*.94,span*.9/LETTERS.tall);
      const dress=lettered(fan?7:6,i<dyed?i:-1,w*1.1/wd,span/(wd*LETTERS.tall));
      m.rod(at2(0,1),at2(1,1),.05);
      if(loose){
        const nu=12,nv=fan?18:14,flat=(q,t)=>{const p=at2(q,t);return [p[0],p[1],.07]},head=Array.from({length:nu+1},(_,k)=>[k,nv]);
        // A lugsail is bent to its yard and held at the two corners of its foot. A battened sail is
        // bent to its yard; each batten is held to the mast where it crosses it, and the boom's
        // after end is on the sheet. The other battens swing as far as their own short lines let them.
        if(fan){const im=Math.round(nu*(C[0][0]-x0)/(C[0][0]-C[1][0])),rows=[0,3,6,9,12,15];
          rig.push({nu,nv,...dress,slack:1.07,flat,uv:(q,t)=>[t*6,q],held:head,battens:[...rows,nv],tethers:[...rows.map(j=>[im,j,.1]),[nu,0,.22],...rows.slice(1).map(j=>[nu,j,.3+.05*j])]})}
        else{rig.push({nu,nv,...dress,slack:1.09,flat,uv:(q,t)=>[t,q],held:[...head,[0,0],[nu,0]]});m.rod(at2(0,0),at2(1,0),.045)}
      }else{
        m.sheet(hi?5:2,hi?8:3,(q,t)=>[...at2(q,t),t*(fan?6:1),q],dress);
        m.rod(at2(0,0),at2(1,0),.045);
      }
      if(hi){
        // The sheet that holds the sail down to the deck (the patches are in the cloth itself).
        m.rod(at2(1,0),at(clamp(u-wf*.75,.03,.97),.5,.05),.012,INK.rope,3);
      }
    }
  }
  // A tall ship carries a spar over the bow and a sail set on a stay from it.
  if(S.kind==='tall'){
    const a=at(.97,0,.05),tip=add(a,[L*.15,L*.045,0]),f=at(S.masts[0][0],0,0),head=add(f,[0,L*S.masts[0][1]*.78,0]),tack=add(f,[L*.035,.9,0]);
    m.rod(a,tip,.06,INK.spar,6);m.rod(tip,head,.016,INK.rope,3);
    m.sheet(hi?5:2,hi?5:2,(q,t)=>{const e=lerp(tip,tack,q),p=lerp(e,head,t);return [p[0],p[1],.05+L*.02*Math.sin(Math.PI*q)*Math.sin(Math.PI*t)*(1-t),q,t*4]},cloth);
  }
  if(L>12&&S.kind!=='tall'){const x=at(.5,0,0)[0]-L*.04,mast=[x,top+1.6,0];
    m.rod([x,bag?top-.4:wc[1]+wingY(0,0)+lift,0],mast,.05);m.turned([x,top+.85,0],[x,top+1.35,0],q=>.32+.1*q,INK.spar,{nu:1,nv:8});
    m.sheet(1,1,(s,t)=>[x-.05-s*1.4,top+1.4+t*.3,0],{col:INK.sage});
  }
  // An open cockpit forward and its screen.
  {const cp=at(.8,0,.02),rad=Math.min(.55,B*.2);
    m.turned(add(cp,[0,-.06,0]),add(cp,[0,.1,0]),()=>rad,INK.dark,{nu:1,nv:12});
    m.box(add(cp,[.5,.25,0]),[.05,.5,Math.min(1,B*.4)],INK.sage,rotZ(-.5));
  }
  // Cargo on the deck: one case for each quoted line (at most eight).
  const cases=[INK.sage,INK.aline,hex('#D9D4C3'),INK.muted,hex('#9AA890'),hex('#6F8273')];
  for(let i=0;i<S.cargo;i++){
    const s=.32+.22*r(),turn=rotY((r()-.5)*.5);
    m.box(at(.58+.1*((i%4)/3),(i%2?-.35:.35)*(1-.3*r()),s/2-.05+(i>3?.42:0)),[s*(1+.6*r()),s,s*(1+.3*r())],cases[Math.floor(r()*6)],turn);
  }
  if(hi){
    const e=rng(hash(ship.id)+23),dark=mix(paint,INK.forest,.5),skiff=S.kind==='skiff';
    // A wale along each side under the deck, and rungs let into the side to come aboard by.
    for(const side of [1,-1]){
      m.path(Array.from({length:33},(_,k)=>{const p=hullPoint(S,.03+.94*k/32,.86);return [p[0],p[1],side*(p[2]+.035)]}),.045,dark,4);
      for(let k=0;k<5;k++){const p=hullPoint(S,.515,.3+.13*k);m.rod([p[0]-.16,p[1],side*(p[2]+.05)],[p[0]+.16,p[1],side*(p[2]+.05)],.022,INK.iron,3)}
    }
    // A rail on stanchions round the open deck forward (and aft, where no cabin stands).
    const runs=skiff?[]:S.house||S.kind==='tower'?[[.6,.93]]:[[.07,.38],[.6,.93]];
    for(const [u0,u1] of runs)for(const side of [1,-1]){
      const n=Math.max(3,Math.round((u1-u0)*L/1.1)),pts=Array.from({length:n+1},(_,k)=>at(u0+(u1-u0)*k/n,side*.97,.62));
      m.path(pts,.03,INK.spar,4);m.path(pts.map(p=>add(p,[0,-.3,0])),.016,INK.rope,3);
      for(let k=0;k<=n;k++)m.rod(at(u0+(u1-u0)*k/n,side*.97,0),pts[k],.028,INK.spar,4);
    }
    // Posts to make fast to, at the bow and the quarters; an anchor catted at the bow.
    for(const [u,z] of [[.93,.45],[.93,-.45],[.08,.6],[.08,-.6]]){const b=at(u,z,0);m.rod(b,add(b,[0,.32,0]),.06,INK.iron,6);m.rod(add(b,[-.12,.24,0]),add(b,[.12,.24,0]),.03,INK.iron,4)}
    if(!skiff){
      const p=hullPoint(S,.9,.72),A=[p[0],p[1],p[2]+.12];
      m.rod(add(A,[0,.5,0]),add(A,[0,-.35,0]),.035,INK.iron,4);m.path([add(A,[-.24,-.2,0]),add(A,[-.12,-.36,0]),add(A,[.12,-.36,0]),add(A,[.24,-.2,0])],.035,INK.iron,4);
      m.rod(add(A,[-.16,.42,0]),add(A,[.16,.42,0]),.03,INK.iron,4);m.rod(add(A,[0,.5,0]),at(.9,.9,.05),.014,INK.rope,3);
      // A hatch with its coaming on the foredeck, a coil of rope, a cask or two.
      const hc=at(.74,0,.07),hw=Math.min(1.1,section(S,.74).hb*.9);
      m.box(hc,[L*.06,.14,hw],dark);m.box(add(hc,[0,.085,0]),[L*.055,.04,hw*.92],INK.cloth,pnt=>pnt,{glow:.3});
      for(const q of [-.3,0,.3])m.rod(add(hc,[q*L*.055,.11,-hw*.46]),add(hc,[q*L*.055,.11,hw*.46]),.02,INK.spar,3);
      const cr=at(.86,(e()<.5?-1:1)*.42,.03);
      for(let k=0;k<3;k++)m.path(Array.from({length:11},(_,q)=>{const a=q/10*Math.PI*2;return add(cr,[Math.cos(a)*(.26-.05*k),.03+k*.045,Math.sin(a)*(.26-.05*k)])}),.03,INK.rope,4);
      for(let k=0;k<1+Math.floor(e()*3);k++){const b=at(.66+.05*k,(k%2?-1:1)*(.5+.2*e()),0);
        m.turned(b,add(b,[0,.5,0]),q=>.17*(1+.22*Math.sin(Math.PI*q)),mix(INK.muted,INK.aline,e()*.6),{nu:4,nv:8});
        for(const q of [.14,.36])m.turned(add(b,[0,q,0]),add(b,[0,q+.03,0]),()=>.2,INK.iron,{nu:1,nv:8})}
    }else{
      // A skiff: two thwarts, a pair of oars laid along them, a tiller.
      for(const u of [.42,.66]){const a=at(u,0,-.1),w=section(S,u).hb*1.5;m.box(a,[.24,.05,w],INK.cloth,pnt=>pnt,{glow:.3})}
      for(const side of [1,-1]){const a=at(.34,side*.45,.02),b=at(.78,side*.3,.1);m.rod(a,b,.03,INK.spar,4);m.box(lerp(a,b,.94),[.5,.03,.16],INK.spar,rotY(side*.1))}
      const t=at(.05,0,.12);m.rod(t,add(t,[L*.09,.14,0]),.03,INK.spar,4);
    }
  }
  // Somebody was aboard today or yesterday: a lamp, a figure at the rail and washing on a line.
  let lamp=null;
  if(ship.lit&&detail){
    const foot=at(.47,.72,-.25);
    // A small rounded shadow of a person, not a likeness.
    m.turned(add(foot,[0,.05,0]),add(foot,[0,1.05,0]),q=>.13*Math.pow(Math.sin(Math.PI*clamp(q,.04,.96)),.45),INK.panel,{nu:8,nv:10,squash:[1,1.4]});
    m.turned(add(foot,[.01,1.02,0]),add(foot,[.01,1.2,0]),q=>.09*Math.sin(Math.PI*clamp(q,.05,.95)),INK.panel,{nu:8,nv:10});
    lamp=at(.45,0,1.2);m.ball(lamp,.13,[1,.965,.86],{surface:5});
    const a=at(.44,.5,.4),b=add(a,[L*.12,1.1,0]);m.sag(a,b,.35,.018);
    const linen=[INK.ivory,INK.sage,hex('#D9D4C3'),INK.aline];
    for(let i=1;i<6;i++){const p=lerp(a,b,i/6.5),w=.35+.3*r(),h=.5+.4*r(),y=p[1]-.33*Math.sin(i/6.5*Math.PI);
      m.sheet(1,1,(s,t)=>[p[0]+(s-.5)*w,y-t*h,p[2]+(s-.5)*w*.4],{col:linen[i%4]})}
  }
  const made=m.done();let crown=0;for(let k=1;k<made.vertices.length;k+=STRIDE)if(made.vertices[k]>crown)crown=made.vertices[k];
  return {...made,crown,rig,shape:S,props,lamp,chimney,reach:Math.max(L/2,span,air?S.env*.62:0,S.sails?L*.45:0)};
}
// One propeller of unit size, turning about x.
export function propellerMesh(){
  const m=meshBuilder();
  for(const side of [1,-1])m.box([0,side*.62,0],[.06,1.25,.2],hex('#C9C2AD'),rotY(side*.5));
  m.ball([0,0,0],.13,INK.dark);
  return m.done();
}

/* ---------- the places of the ships ---------- */
// The first ship flies near; the rest keep a lane that bends away to the horizon in two files.
// The order along the lane is the order of the fleet: the ship mended last is nearest.
export function stations(count,narrow){
  const R=rng(11),out=[narrow?[0,0,0,-1.25]:[4,1,0,-1.02]];
  for(let i=0;i<count-1;i++){
    const t=(i+.5)/Math.max(1,count-1),z=-300-t*620,x=(narrow?60:40)-t*(narrow?300:760)+Math.sin(t*3.3)*(-z*.04),y=(narrow?10:-14)+t*(narrow?90:50);
    out.push([x+(R()-.5)*26,y+(i%2?14-z*.03:-4)+(R()-.5)*9,z+(i%2?-150:0)+(R()-.5)*40,.9+(R()-.5)*.5]);
  }
  return out;
}
export const VIEW={wide:{eye:[-15,-1,44],look:[1,1.5,0],fov:36},narrow:{eye:[-6,-10,64],look:[0,5,0],fov:46}};
// Standing beside a chosen ship: its whole side, read from stern to bow.
// `crown` is how high the ship stands over its own origin (its cloth, its banner): the eye stands
// off far enough to have all of it, and looks at the middle of what there is.
export function besidePose(place,L,narrow,crown=0){
  const h=place[3],side=[Math.sin(h),0,Math.cos(h)],fw=[Math.cos(h),0,-Math.sin(h)],P=place.slice(0,3);
  const tall=crown+L*.2,off=narrow?L*3.4:Math.max(L*1.3,tall/.58),mid=Math.max(L*.13,(crown-L*.2)/2);
  return {eye:add(add(add(P,scale(side,off)),scale(fw,L*.12)),[0,narrow?L*.14:mid+L*.04,0]),
    look:add(add(P,scale(fw,narrow?0:L*.06)),[0,narrow?-L*.35:mid,0]),fov:narrow?46:36};
}

/* ---------- scenery: the land below, the harbour town and the clouds ---------- */
const HILLS=[[-10,-170,34,7000],[120,-300,26,9000],[-160,-330,22,8000]];
export const ground=(x,z)=>-92+HILLS.reduce((a,c)=>a+c[2]*Math.exp(-((x-c[0])**2+(z-c[1])**2)/c[3]),0)+2.5*Math.sin(x*.05)*Math.cos(z*.04);
export const PIERS=[[-2,-150,-.5,62],[-34,-158,-2.4,48],[18,-186,.35,54],[128,-282,-.9,50],[-150,-312,-1.9,44]];
// A house for each page that was never mended, gathered on the hills round the harbour.
export function landMesh(houses){
  const m=meshBuilder(),r=rng(9);
  m.sheet(120,90,(s,t)=>{const x=(s-.5)*2600,z=-700+(t-.5)*1900;return [x,ground(x,z),z]},{col:hex('#86977F')});
  const walls=[INK.ivory,INK.sage,hex('#D9D4C3'),hex('#CDD6C4')],roofs=[INK.muted,INK.panel,INK.line,INK.aline,INK.spar];
  let i=0,row=0;
  while(i<houses){
    const hill=HILLS[r()<.72?0:r()<.5?1:2],rad=9+4.2*Math.floor(row/2)*(.6+.8*r()),a0=r()*6.28,arc=.8+2.2*r(),step=2.6/rad;let a=a0;
    while(a<a0+arc&&i<houses){
      if(r()<.2){a+=step*(4+9*r());continue}
      const x=hill[0]+Math.cos(a)*rad*1.35,z=hill[1]+Math.sin(a)*rad,s=1.4+1.1*r(),hh=s*(.8+.8*r()),w=s*(.9+.7*r()),y=ground(x,z)-.2,turn=rotY(-a+(r()-.5)*.25);
      const wall=scale(walls[Math.floor(r()*4)],.86+.14*r()),roof=roofs[Math.floor(r()*5)],C=[x,y+hh/2,z];
      m.box(C,[s,hh,w],wall,turn);
      // A hipped roof: four slopes to one point.
      const eave=(sx,sz)=>add([x,y+hh,z],turn([sx*s*.56,0,sz*w*.56])),peak=[x,y+hh+s*.45,z];
      for(const [p,q] of [[[1,1],[1,-1]],[[1,-1],[-1,-1]],[[-1,-1],[-1,1]],[[-1,1],[1,1]]])m.sheet(1,1,(u,t)=>t?peak:u?eave(...q):eave(...p),{col:roof});
      i++;a+=step*(w/1.6+.25+.5*r());
    }
    row++;
  }
  for(const [x,z,ang,len] of PIERS){
    const y=ground(x,z)+1.2,turn=rotY(ang),wood=hex('#6F7F6C'),dark=hex('#33443A');
    m.box(add([x,y,z],turn([len/2,0,0])),[len,.5,4.2],wood,turn);
    for(let k=4;k<len;k+=7)for(const side of [1,-1]){
      const p=add([x,y,z],turn([k,0,side*1.7])),drop=Math.min(60,y-ground(p[0],p[2])+2);
      m.box([p[0],y-drop/2,p[2]],[.5,drop,.5],dark);
    }
  }
  {const x=26,z=-150,y=ground(x,z),dark=hex('#33443A');m.box([x,y+11,z],[1.4,22,1.4],dark);m.box([x+6,y+21.5,z],[20,.8,.8],dark,rotZ(.12))}
  return m.done();
}
// Clouds are soft discs that face the viewer: a floor under the ships, a few high ones, and banks
// that hide most of the town. Each: [x,y,z,width,height,r,g,b,picture].
export function cloudField(){
  const r=rng(5),out=[];
  const bank=(x,y,z,s,n)=>{
    const far=sm(100,900,-z);
    for(let i=0;i<n;i++){
      const dy=(r()-.35)*s*.36,up=sm(-.25,.25,dy/s),picture=Math.floor(r()*5);
      const col=mix(mix([128,146,134],[250,248,240],up),[226,234,226],far*.75).map(c=>c/255),k=s*(.45+.6*r())*(1-.5*up*r());
      out.push([x+(r()-.5)*s*1.7*(1-.5*up),y+dy,z+(r()-.5)*s*.5,k*1.5,k,...col,picture]);
    }
  };
  for(let i=0;i<34;i++){const z=-90-r()*900;bank((r()-.5)*(-z*1.6+200),-34-r()*30-(-z)*.03,z,40+90*r(),16)}
  for(let i=0;i<9;i++){const z=-200-r()*700;bank((r()-.5)*(-z*1.5),30+r()*90,z,50+70*r(),10)}
  for(const [x,y,z,s,n] of [[-80,-30,-60,50,18],[70,-36,-50,44,16],[-70,-48,-170,60,22],[95,-52,-200,70,24],[10,-58,-260,80,24],[-150,-50,-260,70,20],[60,-44,-120,36,14]])bank(x,y,z,s,n);
  return out;
}

/* ---------- small matrices (column major) ---------- */
export function perspective(fovDeg,aspect,near,far){
  const f=1/Math.tan(fovDeg*Math.PI/360),n=1/(near-far);
  return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*n,-1,0,0,2*far*near*n,0];
}
export function ortho(l,r,b,t,n,f){return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
export function lookAt(eye,target,up=[0,1,0]){
  const z=unit(sub(eye,target)),x=unit(cross(up,z)),y=cross(z,x);
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*eye[0]+x[1]*eye[1]+x[2]*eye[2]),-(y[0]*eye[0]+y[1]*eye[1]+y[2]*eye[2]),-(z[0]*eye[0]+z[1]*eye[1]+z[2]*eye[2]),1];
}
export function multiply(a,b){
  const o=new Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return o;
}
// Where a ship stands: a turn about y (heading), then a pitch and a roll, then its place.
export function pose([x,y,z],heading,pitch=0,roll=0){
  const cy=Math.cos(heading),sy=Math.sin(heading),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  // R = Ry · Rx · Rz
  return [cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,0, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,0, sy*cx,-sx,cy*cx,0, x,y,z,1];
}
export function project(m,p){
  const w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];
  return [(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w,(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w,w];
}
