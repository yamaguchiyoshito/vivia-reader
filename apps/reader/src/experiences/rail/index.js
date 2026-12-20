import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {mountHistory} from './history.js?v=history2';
// vivia-rail-module v3
const plan=[[36,11,14,"Intelligent UI",1641957984],[100,14,14,"比喩・類推",169281450],[101,17,12,"四つの演算",2747390349],[98,16,16,"空間間演算",1703782635],[136,18,16,"理論物理",912945523],[102,20,14,"空間選択",191192924],[32,23,14,"折り紙",4294000479],[33,25,12,"NASA",3934984041],[34,25,16,"川崎定理",3336202714],[97,16,18,"モデル化",4156075619],[96,13,18,"数学のモデル",1948058659],[137,21,18,"新しい知識",2115987254],[103,15,10,"空間間写像",2336911819],[104,17,10,"空間間合成",2887350139],[105,17,8,"セレンディピティ",1201981040],[41,7,14,"認識表現の可搬性",3481998000],[40,7,12,"形式変換",968915634],[39,9,12,"思考様式",3133042259],[37,11,10,"対話とFig",399258031],[156,13,12,"UIの作り手",4162404325],[38,11,17,"UIの設計",453912848],[149,9,16,"好奇心",2071843672],[119,4,14,"おかゆメモ",1670111631],[82,5,10,"認識の中継点",1281213845],[0,1,6,"惑星ソラリス",126410688],[86,1,8,"他者との対話",3222107730],[85,1,11,"時間的共在",1523258787],[84,0,9,"違う時間",2927387746],[80,3,8,"ヒカルの碁",3361473298],[77,5,6,"10年前の一文",1874304290],[81,3,10,"過去と未来",654633444],[71,5,4,"認識ストライド",1587597253],[83,7,8,"時を経て",3700281721],[69,3,4,"共同前進",590740167],[60,5,2,"前提の共有",2462285887],[72,7,4,"「あれ」",3943016640],[75,9,6,"遅延展開",1770165893],[68,1,4,"連帯と対話",2169154738],[70,3,2,"共同運動",3013507760],[59,7,0,"会話",3543581723],[53,7,2,"一瞬",1726431141],[73,9,2,"立つ位置",801359276],[76,7,6,"時間的拡張",2627441510],[219,5.9,5.1,"厨二病表現",2251812039],[74,9,4,"非対称性",3978001538],[58,5,0,"対話の往復",2674715273],[180,11,2,"主観",4248908127],[148,7,18,"上昇条件",131797694],[57,3,0,"一歩",4065203851],[181,13,2,"間主観性",2638676877],[147,5,18,"適応的制御",3986592182],[56,1,0,"けのび",936215630],[55,1,2,"フレンジー",3481505281],[146,2,18,"計算的セレンディピティ",1307268597],[17,17,6,"理解しやすさ",840432158],[16,15.5,4.5,"表現と認識",3224201889],[18,17,4,"認識の詩学",4057949958],[106,19,6,"メディア",1803732972],[15,13.8,4.5,"計算的詩学",1863451579],[19,17,2,"7つの操作",3601133529],[107,21,6,"パーソナライズ",3940144120],[14,12,4.5,"詩学",2086199516],[20,15,0,"認識の相転移",2152089381],[108,19,4,"推薦",2044384640],[109,21,4,"認識生成",2096014669],[13,10.3,6.2,"物語",1745645441],[21,12,0,"研究構想",3891152678],[110,21,2,"ジダン",2298993071],[111,23,0,"前提知識",1159963899],[114,23,2,"美しい数式",2475816123],[112,25,2,"美しさ",1588253020],[113,23,4,"美しいコード",686822476],[115,25,4,"目利き",1425438205],[116,25,6,"良さの発見",1252681234]];
const palette=[[0,86,4],[85,86,4],[84,85,4],[84,86,4],[80,81,4],[80,82,4],[80,86,4],[77,80,4],[77,83,4],[81,82,4],[82,83,4],[71,72,5],[71,77,4],[41,82,4],[41,119,0],[69,71,5],[69,70,5],[60,71,5],[72,73,5],[72,75,5],[72,76,5],[72,219,5],[75,76,5],[75,83,4],[40,41,0],[36,37,0],[36,38,0],[36,39,0],[36,41,0],[36,100,0],[36,149,0],[36,156,0],[68,69,5],[59,60,5],[59,73,5],[53,72,5],[73,74,5],[73,180,5],[74,75,5],[39,40,0],[37,39,0],[37,156,0],[100,101,1],[58,59,5],[180,181,5],[98,100,2],[98,136,2],[101,102,1],[101,103,1],[101,104,1],[148,149,0],[57,58,5],[97,98,2],[136,137,2],[102,136,2],[104,105,1],[147,148,0],[56,57,5],[55,57,5],[96,97,2],[32,33,0],[32,34,0],[32,102,0],[146,147,0],[17,18,3],[17,106,3],[17,105,3],[16,17,3],[18,19,3],[106,107,3],[15,16,3],[19,20,3],[107,108,3],[107,109,3],[14,15,3],[20,21,3],[108,109,3],[109,110,3],[13,14,3],[110,111,3],[110,114,3],[111,112,3],[111,114,3],[112,113,3],[112,114,3],[112,115,3],[113,114,3],[115,116,3]];
const corners={'84,85':[0,10],'41,82':[5,12],'100,101':[16,12],'101,102':[18,12],'136,137':[20,18]};
const norm=t=>t.replace(/_/g,' ').normalize('NFKC').trim().toLowerCase();
function keyFor(t){
let h=2166136261;
for(const a of t)h=Math.imul(h^a.codePointAt(0),16777619);
return h>>>0;
}
// Index only static geometry. Keep collisions in template order so that
// two articles can never claim the same preset station.
let presetByTitle;
function findPoint(title,all){
  if(!presetByTitle){
    presetByTitle=new Map();
    for(const row of plan){
      if(!presetByTitle.has(row[4]))presetByTitle.set(row[4],[]);
      presetByTitle.get(row[4]).push(row);
    }
  }
  return presetByTitle.get(keyFor(title))?.find(row=>!all.has(row[0]));
}
import {sourceURL as href} from '../../data/articles.js?v=r04c1';
// data: every page with the titles it links to. excerpts and local are optional: a short text per
// page id, and the ids whose full body is published with the Reader.
export function network(data,excerpts=new Map(),local=null){
const all=new Map(),exact=new Map(),fold=new Map(),seen=new Set();
let serial=300;
for(const p of data){
if(!p.title||seen.has(p.id)||/^(ymgc|settings|new|custom-scripts)$|\.icon$/i.test(p.title))continue;
if(!p.id||!Array.isArray(p.links))throw Error('リンク一覧の形式を確認してください。');
seen.add(p.id);
const point=findPoint(p.title,all),i=point?.[0]??serial++;
const node={i,point,title:p.title,pid:p.id,links:p.links,near:new Set(),body:excerpts.get(p.id)||'',local:!local||local.has(p.id)};
const t=norm(p.title);all.set(i,node);exact.set(p.title,i);fold.set(t,fold.has(t)?null:i);
}
for(const a of all.values())for(const t of a.links){
const j=exact.get(t)??fold.get(norm(t));
if(j==null||j===a.i)continue;
a.near.add(j);all.get(j).near.add(a.i);
}
return all;
}
// Geometry only. Connections always come from the current index.
// Coordinates are independent of viewport size. Retain only the most recent
// plan per component. Never cache canvas elements, route choices or excerpts.
const stationPlans=new Map();
function stationPlan(all,head,ids){
  const signature=JSON.stringify(ids.map(i=>{
    const n=all.get(i);
    return [i,n.title,n.point,[...n.near]];
  }));
  const entry=stationPlans.get(head);
  if(entry?.signature===signature)return entry.shape;
  const shape=scheme(all,head);
  if(stationPlans.size>=128)stationPlans.delete(stationPlans.keys().next().value);
  stationPlans.set(head,{signature,shape});
  return shape;
}
function scheme(all,origin){
const todo=new Set([origin]),seen=new Set(),order=new Map(plan.map((p,k)=>[p[0],k]));
while(todo.size){
const i=origin===36?[...todo].sort((a,b)=>(order.get(a)??999)-(order.get(b)??999))[0]:todo.values().next().value;
todo.delete(i);seen.add(i);
for(const j of all.get(i).near)if(!seen.has(j))todo.add(j);
}
const pts=new Map(),pairs=new Map(),bends={},edges=[],segments=[];
const dirs=[[1,0],[1,-1],[1,1],[0,1],[0,-1],[-1,0],[-1,1],[-1,-1]];
const id=(i,j)=>i<j?i+','+j:j+','+i;
function connect(i,j,k,b){
const key=id(i,j);
if(pairs.has(key))return;
pairs.set(key,k);edges.push([i,j,k]);
if(b){bends[[i,j]]=b;segments.push([pts.get(i),b],[b,pts.get(j)])}
else segments.push([pts.get(i),pts.get(j)]);
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function gap(p,a,b){
const u=b[0]-a[0],v=b[1]-a[1],x=p[0]-a[0],y=p[1]-a[1];
const f=Math.max(0,Math.min(1,(x*u+y*v)/(u*u+v*v||1)));
return Math.hypot(x-u*f,y-v*f);
}
for(const i of seen){const p=all.get(i).point;if(p)pts.set(i,p.slice(1,3))}
for(const [i,j,k] of palette)if(pts.has(i)&&all.get(i).near.has(j))connect(i,j,k,corners[[i,j]]);
if(!pts.size)pts.set(origin,[0,0]);
for(const [i,a] of pts)for(const j of all.get(i).near){
if(pairs.has(id(i,j)))continue;
let best=Infinity,bend;
if(!pts.has(j)){
let pick;
for(let r=2;!pick||r<5;r++){
for(const [dx,dy] of dirs){
const p=[a[0]+r*dx,a[1]+r*dy];let cost=r;
for(const [l,z] of pts){
if(i===l)continue;
if(dist(p,z)<1.55){cost=Infinity;break}
if(gap(z,a,p)<.65)cost+=100;
if(all.get(j).near.has(l))cost+=dist(p,z)*.6;
}
for(const [u,v] of segments)if(gap(p,u,v)<.7)cost+=100;
if(cost<best){best=cost;pick=p}
}
}
pts.set(j,pick);
}
const b=pts.get(j),x=b[0]-a[0],y=b[1]-a[1],d=Math.min(Math.abs(x),Math.abs(y)),u=d*Math.sign(x),v=d*Math.sign(y);
const opts=[[a[0]+u,a[1]+v],[b[0]-u,b[1]-v],[b[0],a[1]],[a[0],b[1]]];
if(!y)opts.push([a[0]+x/2,a[1]+x/2],[a[0]+x/2,a[1]-x/2]);
if(!x)opts.push([a[0]+y/2,a[1]+y/2],[a[0]-y/2,a[1]+y/2]);
best=Infinity;
for(const c of opts){
let cost=dist(a,c)+dist(c,b);
for(const [l,p] of pts)if(l!==i&&l!==j&&Math.min(gap(p,a,c),gap(p,c,b))<.6)cost+=50;
if(cost<best){best=cost;bend=dist(c,a)&&dist(c,b)?c:undefined}
}
const trunk=edges.find(e=>e[0]===i||e[1]===i);
connect(i,j,trunk&&i!==origin?trunk[2]:edges.length%6,bend);
}
const rows=[...seen].map(i=>{
const n=all.get(i),short=[...n.title];
return [i,...pts.get(i),n.point?.[3]??(short.length>9?short.slice(0,8).join('')+'…':n.title),n.title];
});
return {rows,edges,bends};
}
// vivia-rail-overview v2
const outlying=[
["漫画と時間",88,[[87,0,0,"潮見の思考",774295052],[89,0,2,"時間の操作",3085413963],[88,1,1,"漫画と時間",1975699251],[90,2,1,"コマ割り",951748376],[91,3,1,"時間の分節",2239570361],[92,4,0,"可変解像度",174004696],[93,5,0,"夢の断片",850742895],[94,6,1,"意味の保存",4086334372],[95,7,1,"再構成性",3841085557]]],["音楽史",25,[[183,0,0,"音楽史解説",2989614825],[25,1,0,"音楽史の生成",583304663],[26,2,1,"生成過程",2000924456],[27,3,1,"スーパーカー",4042162720],[28,4,1,"Suno",3917730463],[29,5,2,"生成音楽",574566597],[30,6,2,"文化進化",3548392293]]],["議事録",46,[[44,0,2,"再集合",3061509794],[45,1,1,"認識の保存",545675456],[46,2,1,"前提リセット",1156463400],[47,3,1,"認識の流通",913098671],[48,4,0,"議事録",2176439930],[49,2,0,"認知容量",1130370655]]],["理解資本",65,[[64,0,1,"ピボット",3075198237],[65,1,1,"ユーザー理解資本",3717448469],[66,3,1,"チーム解体",297458663],[67,2,0,"資本減損",1096247185],[232,4,2,"認識する能力",3823159976],[233,5,2,"認識の保存",2025858664]]],["Bクイック",122,[[126,0,1,"スティグラー",2440651410],[125,1,1,"エポニム",4189545885],[122,2,0,"Bクイック攻撃",2389879294],[123,3,0,"攻撃現象",1052155571],[124,4,1,"傑作",3123226076]]],["軸索誘導",143,[[141,0,0,"軸索誘導",264446961],[142,1,1,"軸索投射",533921444],[143,2,1,"逆強化学習",1400392267],[144,3,0,"報酬と好奇心",266691586],[145,3,2,"iFEP",1160467683]]],["神様のボート",250,[[246,0,1,"海にでる",2703948491],[249,1,0,"もう、いかなくちゃ",614445194],[250,1,1,"神様のボート",2018876709],[247,1,2,"箱の中",3829542873],[248,2,1,"シーソー",2407916069]]],["時間体験",8,[[4,0,1,"蓄積する時間",3263903421],[8,1,1,"時間体験設計",1107051997],[7,1,0,"PdM",3180494440],[9,2,1,"設計パターン",3797908822]]],["記憶の凝縮",128,[[127,0,1,"質感",2287754462],[128,1,1,"記憶の凝縮説",2157653588],[129,2,0,"クオリアの生成",3334299818],[130,3,0,"クオリア",1596900193]]],["カニカマ",208,[[207,0,0,"808",1168066967],[208,1,1,"カニカマと808",1494014266],[209,2,1,"偽物が本物を超える",1173217055],[210,1,2,"本物だから安い",1685702965]]],["dots",235,[[234,0,1,"隣り合う興味",2273092550],[235,1,1,"dots",548589481],[241,2,0,"関連性と新規性",1400741734],[243,2,2,"雑然性",3834916338]]],["詩学",5,[[6,0,0,"Mythos",2067170241],[5,1,1,"詩学",3833062567],[12,2,1,"詩と歴史",3211374275]]],["反実仮想",23,[[22,0,0,"反実仮想音楽史",212856145],[23,1,0,"音楽史の偶有性",2596724796],[24,2,1,"可聴的反実仮想",387638559]]],["認識の複利",78,[[79,0,1,"認識の複利",3911737050],[78,1,1,"Connecting the Dot",1845595045],[242,2,0,"経験の合流",2183518155]]],["共通認識",214,[[213,0,1,"循環参照",2357930870],[214,1,0,"共通認識",3676073232],[245,2,0,"認識の検証",1688344335]]],["AIとの対話",43,[[42,0,0,"前提の共有",392860378],[43,1,0,"AIとの対話体験",1999130370]]],["嘘の分類",220,[[52,0,0,"知らないふり",3052216626],[220,1,0,"嘘の分類学",3091873079]]],["直列化",62,[[61,0,0,"口語発話",2788472578],[62,1,0,"直列化コスト",2879331113]]],["人を育てる",133,[[132,0,0,"考える力",2251191046],[133,1,0,"人を育てる",4290134773]]],["逆問題",139,[[138,0,0,"生命科学",550414844],[139,1,0,"順問題と逆問題",265439811]]],["責任境界",153,[[152,0,0,"PRD",2886510737],[153,1,0,"責任境界",1825394884]]],["読書",155,[[154,0,0,"アクティブ読書",3724963776],[155,1,0,"読書の評価関数",3312052710]]],["踊り手",239,[[238,0,0,"Dance for Two",500136277],[239,1,0,"もう一人の踊り手",3385081618]]]
]; const fullMarkup=`<div  id="vv-fullnet" lang="ja">
<section aria-label="vivia 路線の全景">
<header><h2>路線</h2><span class="total"></span></header>
<div class="rail-tools" role="group" aria-label="路線の表示と駅の選択">
<button class="back cursor-interaction" type="button">全景</button><nav aria-label="駅数"></nav>
<div class="selectors"><select class="source cursor-interaction" aria-label="起点"></select><span class="from">から</span><select class="dest cursor-interaction" aria-label="駅名から記事を選ぶ"></select></div>
</div>
<div class="body"><div>
<div class="map" role="group" aria-label="記事の路線図">
<canvas aria-hidden="true"></canvas><div class="hits"></div>
</div>
<div class="focus" hidden><strong></strong><div class="zoom"><button aria-label="縮小" class="minus" type="button">−</button><button aria-label="拡大" class="plus" type="button">＋</button></div><span class="drag"></span><div class="ways" aria-live="polite"></div></div>
</div><footer role="region" aria-label="駅の記事プレビュー" tabindex="0"><small></small><a rel="noopener noreferrer" target="_blank"></a><div class="rail-content"><p></p></div></footer></div>
</section>
</div>
<style>
/* vivia. shared heading / rail controls */
:host(#vivia-project-rail) { width: min(1184px, calc(100vw - 32px), 100%); }
:host #vv-fullnet section {
--head-bg: var(--vivia-ui-sheet, #f5f5ed);
--head-line: color-mix(in srgb, var(--vivia-ui-line, #849889) 42%, var(--head-bg));
--pad: var(--vv-padding, clamp(12px,2vw,26px));
padding: var(--pad) var(--pad) 22px;
border: 0; border-radius: 0;
}
:host #vv-fullnet header {
position: relative; isolation: isolate;
align-items: baseline; justify-content: space-between;
gap: 4px 16px; min-height: 45px; padding-bottom: 10px;
background: var(--head-bg); border-bottom: 1px solid var(--head-line);
}
:host #vv-fullnet header::before {
content: ""; position: absolute; z-index: -1; pointer-events: none;
inset: calc(-1 * var(--pad)) calc(-1 * var(--pad)) 0;
background: var(--head-bg);
}
:host #vv-fullnet h2 { margin: 0; font: 500 20px/1.4 var(--vv-sans,system-ui); }
:host #vv-fullnet .total { margin: 0; font: 12px/1.5 var(--vv-sans,system-ui); font-variant-numeric: tabular-nums; }
:host #vv-fullnet .rail-tools {
display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
padding: 12px 0; border-bottom: 1px solid var(--rule);
}
:host #vv-fullnet .rail-tools nav:not(:empty) { display: flex; align-items: center; gap: 3px; }
:host #vv-fullnet .rail-tools button { border-radius: var(--vds-interface-radius-tab,999px); min-height: 44px; }
:host #vv-fullnet .rail-tools button[aria-pressed=true] { text-decoration: underline; text-underline-offset: .3em; }
:host #vv-fullnet .selectors { gap: 8px; }
:host #vv-fullnet .selectors:has(.source[hidden]) { flex: 1 1 120px; }
:host #vv-fullnet .selectors select { border: 1px solid var(--rule); border-radius: var(--vds-interface-radius-input,8px); }
:host #vv-fullnet .selectors .from { font-size: 13px; color: var(--muted); }
:host #vv-fullnet .rail-tools :is(button, select):focus-visible { outline: 2px solid var(--deep); outline-offset: 2px; }
:host #vv-fullnet .body > div { min-width: 0; }
@media(max-width:700px) {
:host #vv-fullnet header { min-height: 42px; }
:host #vv-fullnet .rail-tools { padding: 8px 0; }
}
@media(max-width:560px) {
:host #vv-fullnet header { display: grid; grid-template-rows: auto minmax(18px,auto); gap: 2px; }
:host #vv-fullnet .rail-tools { gap: 6px; }
:host #vv-fullnet .selectors { gap: 4px; }
}
@media(pointer:coarse) { :host #vv-fullnet .rail-tools button { min-height: 44px; } }
/* vivia. white rail */
:host(#vivia-project-rail) { color-scheme: inherit; }
:host #vv-fullnet {
color-scheme: inherit;
--paper:var(--vv-paper);
--ink:var(--vv-ink);
--muted:var(--vv-muted);
--deep:var(--vv-action);
--wash:var(--vv-bg);
--rule:var(--vv-rule);
}
:host #vv-fullnet .back[aria-pressed=true] { text-decoration: underline; text-underline-offset: .35em; }
#vv-fullnet{ --paper:light-dark(#fcfbf7,#202724);--ink:light-dark(#1d332c,#f2f6ed);--muted:light-dark(#53665e,#c3d0ca);--rule:light-dark(#d7ddd4,#46594e);--deep:light-dark(#255c44,#b0dfc1); --wash:light-dark(#e8f2e9,#2f463b);--single:light-dark(#7a7063,#d8c9af); --c0:light-dark(#315e91,#95beff);--c1:light-dark(#0b815e,#5dd5a4);--c2:light-dark(#cc5325,#ff9d61);--c3:light-dark(#9061a7,#d0a0ed);--c4:light-dark(#068593,#57cdcf);--c5:light-dark(#b34b69,#f893ae);--c6:light-dark(#357e77,#72c9b2); padding:clamp(4px,1vw,10px);font:14px/1.5 system-ui,sans-serif;color:var(--ink); } #vv-fullnet *{box-sizing:border-box}
#vv-fullnet section{background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:9px clamp(8px,2vw,16px) 12px} #vv-fullnet header,#vv-fullnet .focus,#vv-fullnet .ways{display:flex;align-items:center;gap:5px;flex-wrap:wrap} #vv-fullnet header{border-bottom:1px solid var(--rule);padding-bottom:7px;gap:4px 9px} #vv-fullnet h2{margin:0 3px 0 0;font:600 22px/1.5 "Yu Mincho",serif;color:var(--ink)} #vv-fullnet button,#vv-fullnet select{font:inherit;color:var(--ink);background:transparent;border:0;padding:6px 9px;min-height:38px} #vv-fullnet button:disabled{opacity:.45}
#vv-fullnet select{width:178px;margin-left:auto;max-width:100%;text-overflow:ellipsis;color:var(--ink);background:var(--paper)} #vv-fullnet .back{color:var(--deep);border-radius:5px} #vv-fullnet .back[aria-pressed=true]{color:var(--paper);background:var(--deep)} #vv-fullnet .ways button[aria-pressed=true]{color:var(--deep);font-weight:600;text-decoration:underline;text-underline-offset:4px} #vv-fullnet .focus{padding:8px 1px 0;min-height:46px} #vv-fullnet .ways{margin-left:auto;gap:2px} #vv-fullnet .ways button{font-size:13px;padding:4px 7px} #vv-fullnet .total,#vv-fullnet small,#vv-fullnet .ways span{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
#vv-fullnet .map{position:relative;isolation:isolate} #vv-fullnet canvas{display:block;width:100%;height:100%} #vv-fullnet .hits button{position:absolute;min-height:0;padding:0;border-radius:5px} #vv-fullnet footer{border-top:1px solid var(--rule);padding:10px 1px 0;min-height:84px;overflow-wrap:anywhere} #vv-fullnet small{display:inline-block;margin-right:9px} #vv-fullnet footer a{color:var(--ink);font:600 16px/1.45 "Yu Mincho",serif;text-decoration:underline;text-underline-offset:3px} #vv-fullnet p{margin:4px 0 0;color:var(--muted);display:block} #vv-fullnet [hidden]{display:none}
@media(max-width:550px){#vv-fullnet select{font-size:16px;min-width:120px;width:auto;flex:1}#vv-fullnet .total{margin-left:auto}#vv-fullnet .ways{justify-content:flex-end}} @media(max-width:435px){#vv-fullnet select{flex-basis:100%;min-width:0}} @media(pointer:coarse){#vv-fullnet header button,#vv-fullnet select,#vv-fullnet .ways button{min-height:44px}} :host{display:block;margin:auto;width:min(1184px,calc(100vw - 24px),100%);color-scheme:inherit} #vv-fullnet{padding:0} #vv-fullnet h2,#vv-fullnet footer a{font-family:var(--vv-serif,serif)} #vv-fullnet .map{overflow:hidden} #vv-fullnet .cursor-interaction,#vv-fullnet button{cursor:pointer} #vv-fullnet button:disabled{cursor:default}
#vv-fullnet header{gap:4px 6px} #vv-fullnet button:hover:not(.hits button):not([aria-pressed=true]):not(:disabled),#vv-fullnet select:hover{background:var(--wash)} #vv-fullnet .selectors{display:flex;align-items:center;min-width:0;flex:1 1 240px;justify-content:flex-end;gap:4px} #vv-fullnet .selectors select{flex:1 1 80px;min-width:0;max-width:238px;margin:0} #vv-fullnet nav button{padding-inline:8px;border-radius:5px} #vv-fullnet nav button[aria-pressed=true]{background:var(--deep);color:var(--paper)} #vv-fullnet .body{display:grid;grid-template-columns:minmax(0,1fr)} #vv-fullnet .focus{padding:0;min-height:44px;gap:2px} #vv-fullnet .zoom button{width:44px;font-size:18px}
#vv-fullnet .drag{color:var(--muted);font-size:13px} #vv-fullnet footer{align-self:start;background:var(--paper)} #vv-fullnet footer a{display:block} #vv-fullnet nav:empty{display:none} @media(max-width:800px){#vv-fullnet .selectors{flex-basis:100%}#vv-fullnet .selectors select{max-width:none}} @media(max-width:450px){#vv-fullnet nav button{padding-inline:5px;font-size:13px}#vv-fullnet header{gap:3px}#vv-fullnet .back{padding-inline:5px}} @media(min-width:1010px){ #vv-fullnet .body{grid-template-columns:minmax(0,1fr) 232px;gap:18px}
#vv-fullnet footer{align-self:stretch;position:static;padding:24px 0 12px 18px;border:0;border-left:1px solid var(--rule)} #vv-fullnet footer a{margin-top:7px} }
/* The diagram sets the desktop row height, even for very long articles. */
#vv-fullnet footer { min-width:0; min-height:0; overflow:auto; scrollbar-width:thin; }
#vv-fullnet footer:focus-visible { outline:2px solid var(--deep); outline-offset:-2px; }
#vv-fullnet footer p { margin:12px 0 0; white-space:pre-line; font:14px/1.75 var(--vv-sans,system-ui); }
#vv-fullnet footer img { display:block; width:100%; height:auto; max-height:185px;
  object-fit:contain; margin-top:13px; border-radius:4px; }
@media(min-width:1010px) {
  #vv-fullnet footer { contain:size; padding:18px 6px 8px 18px; }
}
@media(max-width:1009.98px) {
  #vv-fullnet footer { max-height:55vh; padding:14px 6px 12px; }
  #vv-fullnet footer img { max-height:24vh; }
}
</style>
`;
// Preserve the shared coordinates in overview and zoom.
const originalPlan=plan.slice(); for(const preset of outlying)plan.push(...preset[2]);
export function mountWhole(shadow,all,signal,{readPage,articlePreviewBody,routeExcerpt,lifecycle,history}){ if(!all.size){shadow.textContent='表示できる駅がありません。';return} const groups=[],presets=[['Intelligent UI',36,originalPlan],...outlying],singles=[],unseen=new Set(all.keys()); const articles=[],belongs=[],styles=[],adj=[],names=[],edges=[],bends={},sort=(i,j)=>all.get(i).title.localeCompare(all.get(j).title,'ja'); for(const [i,n] of all){ articles[i]=[n.title];adj[i]=[...n.near]; if(!unseen.delete(i))continue; if(!n.near.size){singles.push(i);continue} const ids=[i]; for(const j of ids)for(const q of all.get(j).near)if(unseen.delete(q))ids.push(q); const set=new Set(ids); let template=null,best=0; for(const p of presets){
const count=p[2].filter(r=>set.has(r[0])).length; if(count>best){template=p;best=count} } const fixed=new Set(template?.[2].map(r=>r[0])); const head=set.has(template?.[1])?template[1]:ids.slice().sort((a,b)=>all.get(b).near.size-all.get(a).near.size||sort(a,b))[0];
// Joined networks can share template coordinates. Reflow only the smaller one.
for(const j of ids)if(!fixed.has(j))all.get(j).point=null; const s=stationPlan(all,head,ids); Object.assign(bends,s.bends); for(const [j,x,y,t] of s.rows)names[j]=t; const name=head===template?.[1]?template[0]:names[head]; groups.push({name,head,first:head,ids:s.rows.map(r=>r[0]),nodes:s.rows,edges:s.edges,rank:template?presets.indexOf(template):999}); } groups.sort((a,b)=>b.ids.length-a.ids.length||a.rank-b.rank||sort(a.first,b.first)); const solo=groups.length; singles.sort(sort); if(singles.length)groups.push({name:'単独駅',head:singles[0],first:singles[0],ids:singles,edges:[]}); groups.forEach((g,k)=>{ for(const i of g.ids)belongs[i]=k; for(const e of g.edges){ if(k>0||g.rank>0)e[2]=6;
edges.push(e);styles[e[0]]=styles[e[1]]=e[2]; } }); shadow.innerHTML=fullMarkup;
// 路線の変遷 belongs to the overview: it sits below the diagram and is hidden inside a network.
const past=document.createElement('div');let chronicleView=null;if(history){const records=document.createElement('section');records.setAttribute('aria-label','路線の変遷');past.style.padding='0 var(--vv-padding, clamp(12px,2vw,26px)) 22px';past.append(records);shadow.append(past);chronicleView=mountHistory(records,history,signal)}
const root=shadow.querySelector('#vv-fullnet'),$=s=>root.querySelector(s),board=$('.map'),canvas=$('canvas'),ctx=canvas.getContext('2d'),hits=$('.hits'),choose=$('.dest'),ways=$('.ways'),source=$('.source'); const baseId=groups[0].head; let shown=new Set(),limit=0,zoom=1,offset=[0,0],drag=null,moved=false,snapshot=null; const btn=(t,fn,par)=>{const b=document.createElement('button');b.type='button';b.className='cursor-interaction';b.textContent=t;b.onclick=fn;par.append(b);return b}; let group=-1,selected=baseId,hot=null,hoverBox=null,page=0,which=0,routes=[],W,H,dpr,cur,frame,moving=false;
const C={},paths=()=>routes[which]||[];
const frames=frameScheduler.client('rail',signal,()=>lifecycle?.active!==false);
// Keep a few rendered bodies, including the selected station, for this visit only.
const pane=$('footer'),content=$('.rail-content'),recent=new Map();
let displayed,previewTimer,suspended=false;
function discard(entry){
  entry.abort.abort();
  entry.body.clear();
}
signal.addEventListener('abort',()=>{
  clearTimeout(previewTimer);
  for(const entry of recent.values())discard(entry);
  recent.clear();
},{once:true});
function article(i){
  const node=all.get(i);
  if(!articlePreviewBody){$('footer p').textContent=node.body||'';return}
  if(displayed?.node!==node){
    clearTimeout(previewTimer);
    previewTimer=null;
    if(displayed){
      displayed.scroll=pane.scrollTop;
      if(displayed.failed){discard(displayed);recent.delete(displayed.node.i)}
    }
    let entry=recent.get(i);
    if(entry)recent.delete(i);
    else{
      const abort=new AbortController();
      const body=articlePreviewBody(async ()=>{
        try{
          // A page without a published body shows its shelf excerpt; no file is requested for it.
          if(!node.local)throw Error('No published body');
          const page=await readPage(node.pid,abort.signal);
          return page;
        }catch(error){
          entry.failed=true;throw error;
        }
      },lines=>routeExcerpt(lines,Infinity,Infinity,'\n'));
      entry={node,abort,body,scroll:0};
    }
    recent.set(i,entry);
    if(recent.size>12){
      const oldest=[...recent.keys()].find(key=>key!==selected);
      discard(recent.get(oldest));recent.delete(oldest);
    }
    displayed=entry;
    content.replaceChildren(entry.body.media,entry.body.excerpt);
    pane.scrollTop=entry.scroll;
  }
  const entry=displayed;
  function interim(){
    if(!entry.done||entry.failed)
      entry.body.excerpt.textContent=node.body||(entry.failed?(node.local?'本文を読み込めませんでした。':'この記事の抜粋はありません。'):'本文を読み込み中…');
  }
  function load(){
    previewTimer=null;
    if(suspended||signal.aborted||entry.abort.signal.aborted)return;
    entry.started=true;
    entry.body.render(node).then(()=>{if(entry.abort.signal.aborted)return;entry.done=true;interim()});
    interim();
  }
  interim();
  if(!entry.started){
    if(i===selected){clearTimeout(previewTimer);load()}
    else if(!previewTimer)previewTimer=setTimeout(load,120);
  }
}
function footer(){ const i=hot??selected,g=belongs[i],a=$('footer a'); const type=g===solo?'単独駅':group===-1?(g===0?'最大の路線網':groups[g].name):i===groups[g].first?'起点':i===selected?'到着':'駅'; $('small').textContent=type+' · '+adj[i].length+'接続'; a.textContent=articles[i][0]+' ↗';a.href=href(articles[i][0]); article(i); }
function route(start,end,a=-1,b=-1,extra=0){ const q=[[start]],seen=[new Set([start]),new Set()]; for(const p of q){ const i=p.at(-1);if(i===end&&(!extra||p.length===extra))return p; if(extra&&p.length>=extra)continue; const next=seen[extra?p.length%2:0]; for(const j of adj[i]){ if(!shown.has(j)||next.has(j)||i===a&&j===b||i===b&&j===a)continue; next.add(j);q.push([...p,j]); } } }
function resetScale(){zoom=1;offset=[0,0]}
function arrange(g){ if(g.first===g.head)return g.ids; const ids=[g.first],seen=new Set(ids); for(const i of ids)for(const j of adj[i])if(!seen.has(j)){seen.add(j);ids.push(j)} return ids; }
function show(k,i=groups[k]?.first??baseId,animate=true,subset=0,scaled=false){ const previous=group,oldLimit=limit; const g=groups[k],home=k<0,linked=!home&&k!==solo,back=$('.back'); past.hidden=!home;if(home)chronicleView?.resize(); if(previous!==k||limit!==subset)resetScale(); limit=subset;group=k;hoverBox=hot=null;which=0;routes=[]; const stations=home?[...all.keys()]:linked?arrange(g):g.ids; shown=new Set(limit?stations.slice(0,limit):stations); if(!shown.has(i))i=g.first; selected=i; if(k===solo)page=Math.floor(singles.indexOf(i)/12); back.textContent=home?'全景':'← 全景へ';back.setAttribute('aria-pressed',home); const links=home?edges.length:g.edges.filter(e=>shown.has(e[0])&&shown.has(e[1])).length;
const nav=$('nav');nav.replaceChildren(); if(linked&&stations.length>8){ for(const n of [8,24].filter(n=>n<stations.length).concat(stations.length)){ const b=btn(n+'駅',()=>show(k,selected,true,n===stations.length?0:n),nav); b.setAttribute('aria-pressed',n===shown.size); } } $('.total').textContent=shown.size+'駅 · '+links+'区間'; source.hidden=$('.from').hidden=!linked; if(linked){ fillOptions(source,stations.slice(),''); source.value=String(g.first); source.onchange=()=>{g.first=Number(source.value);resetScale();show(k,g.first)}; } choose.setAttribute('aria-label',linked?'行き先':'駅名から選ぶ');
fillOptions(choose,[...shown].filter(j=>!linked||j!==g.first),linked?'行き先を選ぶ':'駅名から選ぶ'); choose.value=home||linked&&i===g.first?'':String(i); $('.focus').hidden=home;$('.zoom').hidden=!linked; if(!home&&k!==solo&&i!==g.first){ const p=route(g.first,i);routes.push(p); const t=route(g.first,i,-1,-1,p.length+1)||p.slice(1).map((s,j)=>route(g.first,i,s,p[j])).filter(Boolean).sort((a,b)=>a.length-b.length)[0]; if(t)routes.push(t); } ways.replaceChildren(); if(!home){ $('.focus strong').textContent=k===solo?'単独駅':''; if(k===solo){
const prev=btn('前へ',()=>show(k,singles[12*(page-1)]),ways);prev.disabled=!page; const s=document.createElement('span');s.textContent=(12*page+1)+'–'+Math.min(12*page+12,singles.length);ways.append(s); const next=btn('次へ',()=>show(k,singles[12*page+12]),ways);next.disabled=12*page+12>=singles.length; }else if(routes.length){ routes.forEach((p,index)=>{ const b=btn((index?'別経路 ':'最短 ')+(p.length-1)+'区間',()=>{ which=index;[...ways.children].slice(0,routes.length).forEach((b,z)=>b.setAttribute('aria-pressed',z===which));if(!moving)paint(cur)
},ways); b.setAttribute('aria-pressed',index===which); }); btn('全線',()=>{const scaled=zoom>1;resetScale();show(k,g.first,true,limit,scaled)},ways); } } footer();zoomUI();layout(animate&&(previous!==k||oldLimit!==limit||scaled)); }
function scene(){ const pts=[],tracks=[],titles=[],targets=[],boxes=[],captions=[],rules=[]; let height;
function net(k,x,y,w,h,cap){ const g=groups[k],rows=g.nodes.filter(r=>shown.has(r[0])),segments=g.edges.filter(e=>shown.has(e[0])&&shown.has(e[1])); const geom=rows.map(r=>r.slice(1,3)).concat(segments.map(([i,j])=>bends[[i,j]]).filter(Boolean)); const xx=geom.map(v=>v[0]),yy=geom.map(v=>v[1]),l=Math.min(...xx),r=Math.max(...xx),t=Math.min(...yy),b=Math.max(...yy); const s=zoom*Math.min(w/Math.max(1,r-l),b===t?cap:h/(b-t),cap); const pt=([a,b0])=>[x+w/2+offset[0]+(a-(l+r)/2)*s,y+h/2+offset[1]+(b0-(t+b)/2)*s]; const mini=group<0&&k!==0; const rad=mini?Math.min(3.1,s*.255):Math.min(7,s*.245); for(const [i,u,v] of rows)pts[i]=[...pt([u,v]),rad*(mini?1:adj[i].length>=3?1.28:1)];
for(const [i,j,color] of segments)tracks.push({i,j,color,m:bends[[i,j]]?pt(bends[[i,j]]):null,sw:mini?Math.min(2.45,s*.22):Math.min(6.6,s*.23)}); } if(group<0){ const split=W>=562&&solo>1,gap=26,left=split?(W-gap)*.47:W,rx=split?left+gap:0,rw=W-rx; const mh=solo?Math.min(left*.71+86,split?Math.max(266,innerHeight-354):490):0,ry=split?0:mh+2; const cols=rw>=420?4:3,rh=split?Math.max(59,Math.min(77,(innerHeight-270)/6)):58; const span=group<0&&groups[1]?.ids.length>=8?2:1; const nrows=Math.ceil((solo-1+span-1)/cols); const rend=solo>1?ry+41+rh*nrows:mh,sy=split?mh+5:rend+5; if(solo){ titles.push([0,0,left,'最大の路線網',groups[0].ids.length+'駅']);
net(0,15,56,left-30,mh-80,65);boxes.push([0,0,left,mh,0]); } if(solo>1)titles.push([rx,ry,rw,'独立した路線網',(solo-1)+'組 · '+(all.size-singles.length-groups[0].ids.length)+'駅']); let slot=0; for(let k=1;k<solo;k++){ const col=slot%cols,row=Math.floor(slot/cols),w=rw/cols*(k===1?span:1),x=rx+col*rw/cols,y=ry+41+row*rh; boxes.push([x,y,w,rh,k]);net(k,x+10,y+6,w-20,rh-31,groups[k].ids.length===2?28:18); captions.push([x+w/2,y+rh-12,groups[k].name,w-5,k]);slot+=k===1?span:1; } height=Math.max(mh,rend)+7; if(singles.length){ titles.push([0,sy,left,'単独駅',singles.length+'駅']); const nc=Math.min(34,Math.max(12,Math.floor(left/17))),nr=Math.ceil(singles.length/nc);
const dy=split?Math.max(16,Math.min(24,(rend-sy-41)/nr)):20; const sh=45+dy*nr;boxes.push([0,sy,left,sh,solo]); singles.forEach((i,j)=>pts[i]=[(j%nc+.5)*left/nc,sy+42+(Math.floor(j/nc)+.5)*dy,3.2]); height=Math.max(sy+sh,rend)+7; if(solo)rules.push([0,sy,left,sy]); } if(split)rules.push([left+gap/2,10,left+gap/2,height-10]); if(!split&&solo>1)rules.push([0,ry,W,ry]); }else if(group===solo){ const n=W>445?2:1,ids=singles.slice(page*12,page*12+12),w=W/n,h=n===1?44:65; height=Math.ceil(ids.length/n)*h+12; ids.forEach((i,j)=>{ const x=w*(j%n),y=6+h*Math.floor(j/n); pts[i]=[x+16,y+h/2,5];boxes.push([x,y,w,h,solo,i]); captions.push([x+33,y+h/2,articles[i][0],w-45,solo,i]); }); }else{
height=Math.min(Math.max(340,innerHeight-250),Math.max(270,W*.71+48)); const inset=W>=500?54:24; net(group,inset,42,W-2*inset,height-84,Math.min(W*.42,215)); pts.forEach(([x,y],i)=>{ const z=Math.min(44,...groups[group].ids.filter(q=>i!==q&&pts[q]).map(q=>.93*Math.hypot(x-pts[q][0],y-pts[q][1]))); const box=[x-z/2,y-z/2,z,z,group,i];targets.push(box);if(inside([x,y],height))boxes.push(box); }); } return {pts,targets,tracks,boxes,titles,rules,captions,height,labels:[]}; } const font=(n,b=false)=>{ctx.font=(b?'600 ':'400 ')+n+'px system-ui,sans-serif'};
function write(t,x,y,align,c,w=Infinity){ ctx.textAlign=align;ctx.fillStyle=c; if(ctx.measureText(t).width>w){ const s=[...t]; while(s.length&&ctx.measureText(s.join('')+'…').width>w)s.pop(); t=s.join('')+'…'; } ctx.fillText(t,x,y)
}
function paint(a,tween=false){ const {pts,tracks,boxes,titles,captions,rules}=a,road=paths(),set=new Set(road),quiet=!tween&&road.length>1; const tint=(c,alpha=1)=>{ctx.fillStyle=c;ctx.globalAlpha=alpha}; ctx.clearRect(0,0,W,H);ctx.textBaseline='middle';ctx.lineJoin=ctx.lineCap='round';
function dot(x,y,r,c,opacity=1){tint(c,opacity);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1}
for(const [x,y,w,h,k,i] of boxes){ if((group<0&&k===hoverBox)||(k===solo&&group===solo&&(i===selected||i===hot))){ tint(C.wash);ctx.beginPath();ctx.roundRect(x+1,y+1,w-2,h-2,6);ctx.fill()
} } for(const [x,y,u,v] of rules){ ctx.lineWidth=1;ctx.strokeStyle=C.rule;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
} for(const [x,y,w,t,num] of titles){ font(15,true);write(t,x+5,y+22,'left',C.ink); font(13);write(num,x+w-5,y+22,'right',C.muted)
} for(const [x,y,t,w,k,i] of captions){ const active=group<0?k===hoverBox:i===hot||i===selected; font(group<0?(w<93?12:13):14,active); write(t,x,y,group<0?'center':'left',active?C.deep:C.ink,w)
} const lit=e=>!quiet||set.has(e.i)&&set.has(e.j)&&Math.abs(road.indexOf(e.i)-road.indexOf(e.j))===1; const samples=obstacles(),blocked=[]; for(const e of [...tracks].sort((a,b)=>Number(lit(a))-Number(lit(b)))){ const {i,j,m,color,sw}=e,v=[pts[i],...(m?[m]:[]),pts[j]]; ctx.strokeStyle=C['c'+color];ctx.lineWidth=sw*(quiet&&lit(e)?1.25:1);ctx.globalAlpha=lit(e)?1:.23; ctx.beginPath();ctx.moveTo(v[0][0],v[0][1]); for(let z=1;z<v.length;z++){ const [x,y]=v[z-1],[u,w]=v[z];ctx.lineTo(u,w); if(tween||group<0&&belongs[i]!==0)continue; const n=Math.ceil(Math.hypot(x-u,y-w)/4); for(let q=0;q<=n;q++)samples.push([x+(u-x)*q/n,y+(w-y)*q/n,sw*.65+1]); } ctx.stroke(); } ctx.globalAlpha=1;
pts.forEach(([x,y,r],i)=>{ const k=belongs[i],hub=adj[i].length>=3,mini=group<0&&k>0,bold=i===hot||i===selected||group>=0&&k!==solo&&groups[k].first===i; const c=bold?C.deep:k===solo?C.single:hub?C.ink:C['c'+styles[i]]; if(bold&&!tween)dot(x,y,r+(mini?3:5),c,.23); dot(x,y,r+.4,C.paper); dot(x,y,r,c,quiet&&!set.has(i)&&!bold?.49:1); if(!bold){dot(x,y,Math.max(.8,r-Math.max(1.25,r*.25)),C.paper);if(hub&&r>=5)dot(x,y,r*.36,c)} if(bold&&r>4.5)dot(x,y,r*.36,C.paper); blocked.push([x-r-1,y-r-1,x+r+1,y+r+1]); }); if(tween||group===solo||solo===0)return; a.labels=[]; const pinned=[36,33,0,114,101,100,41,72,86,17,15,136,97,34,98,73,37,82,103,59,57];
const priority=i=>i===selected?-100:i===groups[belongs[i]].first?-99:set.has(i)?-98:pinned.includes(i)?pinned.indexOf(i):adj[i].length>=3?40:50; const todo=groups[Math.max(0,group)].ids.filter(i=>pts[i]&&(group<0?pinned.slice(0,9).includes(i)||i===baseId:group||shown.size<=24||zoom>1||priority(i)<(quiet?3:50))); todo.sort((i,j)=>priority(i)-priority(j)); const xmax=group<0?boxes[0][2]-1:W-1,ymin=group<0?37:1,ymax=group<0?boxes[0][3]-1:H-1; for(const i of todo){ const [x,y,r]=pts[i],bold=i===selected||set.has(i); if(x<0||x>W||y<0||y>H)continue; const size=group<0?12:W>430?14:12; font(size,bold); const candidates=[names[i]]; if(i===36)candidates.push('UI');
if(group>0&&names[i].length>3)candidates.push(names[i].slice(0,3)+'…'); search:for(const name of candidates){ const w=ctx.measureText(name).width,h=size+2; for(const l of [r+3,r+6,r+10])for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0],[1,1],[-1,1],[-1,-1],[1,-1]]){ const u=x+dx*(w/2+l*(dy?.72:1)),v=y+dy*(h/2+l*(dx?.72:1)),a0=u-w/2,b=v-h/2,c=u+w/2,d=v+h/2; if(a0<1||c>xmax||b<ymin||d>ymax)continue; if(blocked.some(([x,y,u,v])=>a0<u&&c>x&&b<v&&d>y))continue; if(samples.collides(a0,b,c,d))continue; write(name,u,v,'center',bold?C.deep:C.ink); blocked.push([a0-8,b-5,c+8,d+5]);a.labels.push([a0,b,c-a0,d-b,belongs[i],i]);break search; } } } }
function resizeCanvas(h){ H=Math.ceil(h);board.style.height=H+'px';if(canvas.width!==Math.ceil(W*dpr))canvas.width=Math.ceil(W*dpr);if(canvas.height!==Math.ceil(H*dpr))canvas.height=Math.ceil(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)
}
function activate(k,i){ show(k,i??groups[k].first,true,group===k?limit:0)
}
function hover(i,k=null){ if(moving||i===hot&&k===hoverBox)return; hot=i;hoverBox=k;footer();paint(cur)
}
// The visible buttons and the canvas share one translation while panning.
const hitNodes = new Map();
let panFrame=0, queued, bounds, shiftX=0, shiftY=0;
hits.style.cssText='position:absolute;left:0;top:0;width:100%;height:0';
function syncBoxes(a, fresh=false){
  if(fresh){
    shiftX=shiftY=0;hits.style.transform='';
    hitNodes.clear();hits.replaceChildren();
  }
  const visible=new Set(),add=document.createDocumentFragment();
  for(const [x,y,w,h,k,i] of a.boxes){
    const key=k+':'+i;
    visible.add(key);
    let b=hitNodes.get(key);
    if(!b){
      b=btn('',()=>activate(k,i),add);
      if(i!=null)b.setAttribute('aria-pressed',String(i===selected));
      b.setAttribute('aria-label',i!=null?articles[i][0]:groups[k].name+' · '+groups[k].ids.length+'駅を拡大');
      Object.assign(b.style,{left:(x-shiftX)+'px',top:(y-shiftY)+'px',width:w+'px',height:h+'px'});
      b.onfocus=()=>hover(i??groups[k].first,k);
      b.onblur=()=>hover(null);
      hitNodes.set(key,b);
    }
  }
  for(const [key,b] of hitNodes){
    const hide=!visible.has(key);
    if(b.hidden!==hide){b.hidden=hide;b.style.display=hide?'none':''}
  }
  if(add.childElementCount)hits.append(add);
}
function cancelPan(){
  frames.cancel(panFrame);panFrame=0;queued=null;drag=null;
}
function pan(){
  panFrame=0;
  if(!queued||signal.aborted||suspended)return;
  const dx=queued[0]-offset[0],dy=queued[1]-offset[1];
  offset=queued;queued=null;
  if(!dx&&!dy)return;
  const translate=p=>{p[0]+=dx;p[1]+=dy};
  cur.pts.forEach(translate);
  for(const track of cur.tracks)if(track.m)translate(track.m);
  cur.targets.forEach(translate);
  cur.boxes=cur.targets.filter(box=>inside(cur.pts[box[5]],cur.height));
  shiftX+=dx;shiftY+=dy;
  hits.style.transform='translate('+shiftX+'px,'+shiftY+'px)';
  paint(cur);syncBoxes(cur);
}
function inside([x,y],height){return x>=3&&y>=3&&x<=W-3&&y<=height-3}
function movePlan(dx,dy){
  queued=[dx,dy].map((v,k)=>Math.max(bounds[k][0],Math.min(bounds[k][1],drag.off[k]+v)));
  if(!panFrame)panFrame=frames.request(pan);
}
function finishPan(){
  if(queued){frames.cancel(panFrame);pan();}
  drag=null;
}
signal.addEventListener('abort',cancelPan,{once:true});
// Source names are fixed in a mounted graph. Preserve native options when
// the membership and the type of selector have not changed.
const optionSets=new WeakMap();
function fillOptions(select,ids,placeholder){
  const old=optionSets.get(select);
  if(old?.placeholder===placeholder&&old?.ids.size===ids.length&&ids.every(id=>old.ids.has(id)))return;
  optionSets.set(select,{placeholder,ids:new Set(ids)});
  const options=document.createDocumentFragment();
  if(placeholder)options.append(new Option(placeholder,''));
  for(const i of ids.sort(sort))options.append(new Option(articles[i][0],i));
  select.replaceChildren(options);
}
// Resolve all colors in a single style update. No DOM reads in pan().
function paletteColors(){
  if(C.ink)return;
  const keys=['paper','ink','deep','muted','wash','single','rule',...Array.from({length:7},(_,k)=>'c'+k)];
  const probes=keys.map(k=>{
    const probe=document.createElement('i');probe.hidden=true;
    probe.style.color='var(--'+k+')';return probe;
  });
  board.append(...probes);
  keys.forEach((k,i)=>C[k]=getComputedStyle(probes[i]).color);
  probes.forEach(p=>p.remove());
}
// Only inspect track samples in strips intersecting the candidate label.
function obstacles(){
  const bins=new Map();
  let padding=0;
  return {
    push(point){
      const strip=Math.floor(point[0]/32);
      if(!bins.has(strip))bins.set(strip,[]);
      bins.get(strip).push(point);
      padding=Math.max(padding,point[2]);
    },
    collides(a,b,c,d){
      for(let k=Math.floor((a-padding)/32);k<=Math.floor((c+padding)/32);k++){
        const bin=bins.get(k);if(!bin)continue;
        for(const [x,y,p] of bin)if(x>a-p&&x<c+p&&y>b-p&&y<d+p)return true;
      }
      return false;
    }
  };
}
function layout(animate=false){
  cancelPan();frames.cancel(frame);
  if(signal.aborted||suspended)return;
  W=board.clientWidth;if(!W)return;
  dpr=Math.min(3,devicePixelRatio||1);paletteColors();
  const prior=snapshot||cur,a=scene();cur=a;moving=true;hits.hidden=true;
function done(){ frame=0;moving=false;snapshot=null;resizeCanvas(a.height);paint(a);syncBoxes(a,true);hits.hidden=false; }
if(!animate||!prior||matchMedia('(prefers-reduced-motion:reduce)').matches){done();return}
const capture=()=>{const a=document.createElement('canvas');a.width=canvas.width;a.height=canvas.height;a.getContext('2d').drawImage(canvas,0,0);return a}; const before=capture();resizeCanvas(a.height);paint(a);const after=capture(); resizeCanvas(prior.height);ctx.clearRect(0,0,W,H);ctx.drawImage(before,0,0,before.width/dpr,before.height/dpr);
// Crossfade context only. Stations and bends share a single affine interpolation.
const start=performance.now(),common=prior.pts.map((p,i)=>p&&a.pts[i]?i:null).filter(i=>i!=null); const trackMap=new Map(prior.tracks.map(e=>[e.i+','+e.j,e])); const shared=a.tracks.filter(e=>trackMap.has(e.i+','+e.j)); if(!common.length){done();return} moving=true;
function tick(t){ const f=Math.max(0,Math.min(1,(t-start)/480)),v=f*f*f*(10-15*f+6*f*f),mix=(x,y)=>x+(y-x)*v; if(f>=1){done();return} const interp=(x,y)=>x.map((u,k)=>mix(u,y[k])); const pts=[]; for(const i of common)pts[i]=interp(prior.pts[i],a.pts[i]); const tracks=shared.map(e=>{ const p=trackMap.get(e.i+','+e.j); return {...e,sw:mix(p.sw,e.sw),m:e.m?interp(p.m,e.m):null}; }); const h=mix(prior.height,a.height); snapshot={pts,tracks,boxes:[],titles:[],captions:[],rules:[],height:h,labels:[]}; resizeCanvas(h);paint(snapshot,true); if(f<.13||f>.87){ ctx.globalAlpha=f<.13?1-f/.13:(f-.87)/.13; const layer=f<.13?before:after;
ctx.drawImage(layer,0,0,layer.width/dpr,layer.height/dpr);ctx.globalAlpha=1; } frame=frames.request(tick)
} frame=frames.request(tick)
}
function hit(e){ if(moving)return; const r=board.getBoundingClientRect(),x=e.clientX-r.x,y=e.clientY-r.y; const contains=([l,t,w,h])=>x>=l&&x<=l+w&&y>=t&&y<=t+h; const label=cur.labels.find(contains);if(label)return label.slice(4); const box=cur.boxes.find(contains);if(!box)return; const k=box[4];if(group>=0)return [k,box[5]]; let best=Infinity,j; for(const i of groups[k].ids){ const p=cur.pts[i],d=Math.hypot(p[0]-x,p[1]-y); if(d<best){best=d;j=i} } return [k,best<(k===0||k===solo?15:7)?j:undefined]
} board.addEventListener('click',e=>{ if(e.detail===0)return; if(moved||moving){e.stopPropagation();return} const h=hit(e);if(h){e.stopPropagation();activate(...h)} },true); board.onpointermove=e=>{ if(e.pointerType==='touch')return; const h=hit(e);canvas.classList.toggle('cursor-interaction',Boolean(h)); if(h)hover(h[1]??groups[h[0]].first,h[0]);else hover(null)
}; const zoomIn=$('.plus'),zoomOut=$('.minus');
function zoomUI(){ zoomIn.disabled=zoom>=4;zoomOut.disabled=zoom<=1; board.style.touchAction=zoom>1?'none':'auto'; $('.drag').textContent=zoom>1?'ドラッグで移動':''; }
function zoomTo(next){ if(!cur||group<0||group===solo)return; const p=cur.pts[selected],y=cur.height/2,s=next/zoom; offset=zoom===1?[(W/2-p[0])*s,(y-p[1])*s]:offset.map(v=>v*s); zoom=next;if(next===1)resetScale(); zoomUI();layout(true)
} zoomIn.onclick=()=>zoomTo(2*zoom);zoomOut.onclick=()=>zoomTo(zoom/2); board.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  moved=false;
  if(!moving&&zoom>1){
    drag={x:e.clientX,y:e.clientY,id:e.pointerId,off:offset.slice()};
    const points=cur.pts.filter(Boolean);
    bounds=[0,1].map(k=>{
      const values=points.map(p=>p[k]-offset[k]),mid=(k?cur.height:W)/2;
      return [mid-Math.max(...values),mid-Math.min(...values)];
    });
  }
};
board.onpointerup=board.onpointercancel=board.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId)finishPan();
};
const move=board.onpointermove; board.onpointermove=e=>{ if(drag?.id===e.pointerId){ const dx=e.clientX-drag.x,dy=e.clientY-drag.y; if(!moved&&Math.hypot(dx,dy)>4){moved=true;board.setPointerCapture(e.pointerId)} if(moved){movePlan(dx,dy);return;} } move(e)
}; board.onpointerleave=()=>{if(!moved)drag=null;hover(null)}; choose.onchange=()=>{ const z=choose.value===''?groups[group]?.first:Number(choose.value); if(z==null)return; const scaled=zoom>1;resetScale();show(belongs[z],z,true,limit,scaled); }; $('.back').onclick=()=>show(-1); root.onkeydown=e=>{if(e.key==='Escape'&&group>=0){if(zoom>1)zoomTo(1);else show(-1)}};
show(-1,baseId,false);
const palette={get matches(){return document.documentElement.dataset.appearance==='dark'}};
let dark=palette.matches;
const onActivate=lifecycle?.onActivate??(start=>start(signal));
onActivate(activeSignal=>{
  const returning=suspended;suspended=false;
  function checkSize(){if(activeSignal.aborted)return;chronicleView?.resize();if(board.clientWidth&&board.clientWidth!==W){resetScale();zoomUI();layout()}}
  if(returning){
    if(dark!==palette.matches){dark=palette.matches;for(const k of Object.keys(C))delete C[k]}
    if(board.clientWidth&&board.clientWidth!==W){resetScale();zoomUI()}
    layout();footer();chronicleView?.resize();
  }
  const resize=new ResizeObserver(checkSize);resize.observe(board);
  window.addEventListener('resize',checkSize,{signal:activeSignal});
  window.addEventListener('vivia-appearance-change',()=>{dark=palette.matches;for(const k of Object.keys(C))delete C[k];layout()},{signal:activeSignal});
  activeSignal.addEventListener('abort',()=>{
    suspended=true;resize.disconnect();frames.cancel(frame);frame=0;
    const pointer=drag?.id;cancelPan();
    if(pointer!=null&&board.hasPointerCapture(pointer))board.releasePointerCapture(pointer);
    clearTimeout(previewTimer);previewTimer=null;
    for(const [key,entry] of recent){
      if(entry.done&&!entry.failed)continue;
      discard(entry);recent.delete(key);if(displayed===entry)displayed=null;
    }
  },{once:true});
});
}
// end vivia-rail-overview v2
