// The sky is a temporary selection space, not a semantic map.
export const FIELD_SIZE=18;
export const MAX_ARTICLE_STARS=23;
export function sampleSky(pages,random=Math.random,count=FIELD_SIZE){
  const unique=[...new Map(pages.filter(p=>/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string'&&p.title.trim()).map(p=>[p.id,p])).values()];
  for(let i=unique.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];
  }
  return unique.slice(0,count);
}
const normalize=title=>title.replace(/_/g,' ').trim();
const links=page=>Array.isArray(page.links)?page.links:[];
function areLinked(a,b){
  return links(a).some(t=>typeof t==='string'&&normalize(t)===normalize(b.title))
    ||links(b).some(t=>typeof t==='string'&&normalize(t)===normalize(a.title));
}
// Direction is part of the evidence: "forward" means a links to b in the catalog.
export function linkDirection(a,b){
  const names=(from,to)=>links(from).some(t=>typeof t==='string'&&normalize(t)===normalize(to.title));
  const forward=names(a,b),backward=names(b,a);
  return forward&&backward?'both':forward?'forward':backward?'backward':null;
}
// Only real catalog edges count. Chance is explicitly not a semantic recommendation.
export function thirdStar(pages,a,b,excluded=new Set(),random=Math.random){
  if(!a||!b||a.id===b.id)return null;
  const pool=sampleSky(pages,random,pages.length).filter(p=>p.id!==a.id&&p.id!==b.id&&!excluded.has(p.id));
  let best=null,score=-1;
  for(const page of pool){
    const evidence=Number(areLinked(a,page))+Number(areLinked(b,page));
    if(evidence>score){best=page;score=evidence;if(score===2)break}
  }
  if(!best)return null;
  const relations=[a,b].map(endpoint=>({endpoint,direction:linkDirection(endpoint,best)})).filter(r=>r.direction);
  return {page:best,evidence:score,relations};
}
export function createConstellation(){
  const selected=new Set(),lines=[];
  let current=null,previous=null;
  return {
    selected,lines,get current(){return current},get previous(){return previous},
    select(id){
      if(id===current)return false;
      previous=current;
      if(previous&&!lines.some(([a,b])=>a===previous&&b===id||a===id&&b===previous))lines.push([previous,id]);
      selected.add(id);current=id;return true;
    },
    clear(){selected.clear();lines.length=0;current=null;previous=null}
  };
}
export function starPosition(index,compact,jitterX=0,jitterY=0){
  const cols=compact?4:6,rows=compact?6:4;
  return {x:((index%cols+.5+jitterX)/cols)*100,y:((Math.floor(index/cols)+.5+jitterY)/rows)*100};
}

// Randomize occupancy as well as local offsets so the field has no empty reserved row.
export function skySlots(random=Math.random){
  const slots=Array.from({length:24},(_,i)=>i);
  for(let i=slots.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];
  }
  return slots;
}

// A repeatable stream for "tonight's sky": the same seed gives every observer the same field.
export function seededRandom(seed){
  let hash=2166136261;
  for(const char of String(seed)){hash^=char.codePointAt(0);hash=Math.imul(hash,16777619)}
  let state=hash>>>0;
  return ()=>{
    state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^state>>>15,1|state);
    t=(t+Math.imul(t^t>>>7,61|t))^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
// A night belongs to the date of its evening in Japan: it runs from noon to the next noon.
export function skyNight(now=new Date()){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now.getTime()-12*3600*1000));
}

// 銀河 holds every page and link of the project. The sky reads one fact from it: how many links
// lie between two stars the observer has joined. data is data/galaxy.json; stars are named by id.
export function galaxyDistances(data){
  const index=new Map(data.stars.map(([id],i)=>[id,i])),near=data.stars.map(()=>[]);
  for(const [a,b] of data.lines){near[a].push(b);near[b].push(a)}
  // undefined: a star is not in the galaxy data. null: no way of links joins the two.
  return (from,to)=>{
    const start=index.get(from),goal=index.get(to);
    if(start===undefined||goal===undefined)return undefined;
    const steps=new Map([[start,0]]),queue=[start];
    for(const at of queue){
      if(at===goal)return steps.get(at);
      for(const next of near[at])if(!steps.has(next)){steps.set(next,steps.get(at)+1);queue.push(next)}
    }
    return null;
  };
}
// The distance is said in words, never drawn: positions in the sky stay chance.
export function galaxyNote(links){
  if(links===null)return '銀河では、この二つを結ぶリンクの道はありません。';
  if(!(links>=1))return '';
  return links===1?'銀河では、この二つは直接リンクでつながっています。':'銀河では、この二つはリンク'+links+'本ぶん離れています。';
}

const promptDirection={forward:'前者から後者へ',backward:'後者から前者へ',both:'相互'};
// The words the observer copies to ask another reader. The observer's lines stay provisional
// and only catalog links are called links, so the distinction survives outside the sky.
export function analysisPrompt({articles,lines,hollow=[]}){
  const name=title=>'記事'+(articles.findIndex(a=>a.title===title)+1)+'「'+title+'」';
  const drawn=lines.map(({from,to,direction})=>name(from)+' — '+name(to)+'（'+(direction?'既存リンク：'+promptDirection[direction]:'既存リンクなし')+'）');
  if(hollow.length===2)drawn.push(name(hollow[0])+' と '+name(hollow[1])+' のあいだに、まだ名前のない認識を一つ置きました。');
  const asks=[
    '線ごとに、二つの記事の関係を分析してください。共通する前提、食い違いや緊張、一方が他方の読み方をどう変えるかを、本文の該当箇所を引用して述べてください。',
    '「本文から直接言えること」「あなたの推論」「仮説」を分けて書いてください。',
    '関係を見いだせない線は、無理につなげずに「見いだせない」と書いてください。',
    '結んだ記事全体を通して浮かぶ主題や問いがあれば、仮説として挙げてください。',
  ];
  if(hollow.length===2)asks.push('名前のない認識について、それが何でありうるかを、根拠となる本文とともに仮説として三つまで挙げてください。');
  asks.push('最後に、この星座に加えると見え方が変わりそうな観点を、問いの形で二つ挙げてください。');
  const numbered=list=>list.map((text,i)=>(i+1)+'. '+text).join('\n');
  return [
    'あなたは、複数の文章のあいだの関係を読み解く読み手です。以下は、公開ノート「vivia」の記事のうち、私が星座のように線で結んだものです。',
    '# 前提\n- 線は私（観察者）が引いた暫定的な見立てです。記事どうしに関係があることの根拠ではありません。\n- 「既存リンク」と書いたものだけが、記事に実際にあるリンクです。\n- 本文は保存済みの原文です。本文にないことを、本文にあるかのように書かないでください。',
    '# 結んだ線\n'+numbered(drawn),
    '# 依頼\n'+numbered(asks),
    '# 記事\n'+articles.map((a,i)=>'## 記事'+(i+1)+'「'+a.title+'」\n出典：'+a.url+'\n<本文>\n'+a.text+'\n</本文>').join('\n\n'),
  ].join('\n\n')+'\n';
}
