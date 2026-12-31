// 浮島: pages no link reaches, and a place to keep a link for one of them in this browser. There is no
// picture, so everything inside the frame is React. What is shown is worked out in one place (view)
// and drawn anew each time, as the screen always did: nothing on it survives a change.
import { createElement as h, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {frame, normalize, readState, routeArticlePreview, saveState, shufflePath, similarPages} from '../../data/relations.js';
import {sourceURL as url} from '../../data/articles.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';

const curatedConnections = new Map([
  ["アンドレイ・タルコフスキー『惑星ソラリス』",[{"kind":"対角線","target":"パーソナライズの逆説","question":"自分の履歴を外した推薦で初めて見えるものは何か？","reason":"海が観測者の記憶を返す像と、推薦が利用者の履歴を反映する構造が対応する。映画では生成された存在が自律する点で、推薦とは異なる。"},{"kind":"セレンディピティ","target":"夢の断片記憶","question":"観測者が同じ異常を報告したら、どこまでが外部の証拠になるか？","reason":"媒介は「出所より強く残る質感」。個人にとって確かな体験を、他者も確かめられる観測に変換できるかを問う。"},{"kind":"近い例","target":"時間認識が異なる他者との対話","question":"観測間隔を変えれば、沈黙に見えた現象を応答と判定できるか？","reason":"未知の他者との対話という共通点がある。相手の時間尺度に合わせて観測するという試し方を加える。"}]],
  ["ストルガツキー兄弟のSF小説『路傍のピクニック』",[{"kind":"対角線","target":"ユーザー理解資本","question":"行動ログだけを渡された後任は、行動を再現できても、どんなときに利用目的を誤るか？","reason":"ゾーンの遺留物と利用ログは、物や行動の痕跡から意図を推定する点で対応する。利用者には直接聞けるが、ゾーンの来訪者には聞けない。"},{"kind":"セレンディピティ","target":"The Engine of Scientific Discovery","question":"仕組みが分からない装置でも再現すれば証拠になるか。別原理で再観測する必要はあるか？","reason":"媒介は「仕組みを知らずに使える観測装置」。再現性と、観測装置の原理を説明できることを分けて考えられる。"},{"kind":"近い例","target":"アンドレイ・タルコフスキー『惑星ソラリス』","question":"「応答を理解できない」と「そもそも応答ではない」を区別するには何を観測するか？","reason":"異質な知性の痕跡が残る二つの事例を比べ、観測者に向けられた反応かどうかを切り分ける。"}]],
  ["時間圧（Time-pressure）",[{"kind":"対角線","target":"認識の直列化コスト","question":"尺を固定して受け手が組み立てる関係の数だけ変えると、時間の密度は変わるか？","reason":"ショットや発話の長さに対し、見る人や聞く人が再構成する関係の量が分かれる。発話の処理負荷と映像の時間圧は同じ尺度では測れない。"},{"kind":"セレンディピティ","target":"Bクイック攻撃現象","question":"実現を見せない予告は、その場面の時間を濃くするのか、後から振り返ったときに濃くするのか？","reason":"媒介は「未回収の期待」。ショットを見ている最中の強度と、その場面を思い出したときの強度を分けて問える。"},{"kind":"近い例","target":"映像のポエジア","question":"同じ素材を長回し版と分割版で見せたとき、どの瞬間に時間圧の差が現れるか？","reason":"映画の素材としての時間という共通点を、編集条件を変えて見比べられる具体例にする。"}]],
  ["The Engine of Scientific Discovery",[{"kind":"対角線","target":"川崎定理","question":"いま総当たりしている探索に、全体を試す前に候補を落とせる局所条件はあるか？","reason":"候補の全体を試す代わりに、一つの頂点の条件で可否を絞る構造を移せる。幾何の必要条件に比べ、実証研究の条件には測定誤差がある。"},{"kind":"セレンディピティ","target":"可聴的反実仮想歴史学","question":"生成した音を、歴史仮説を区別するために使える条件は何か？","reason":"媒介は「聴けなかったものを聴けるようにする装置」。観測手段の進歩と、生成条件に依存する証拠の強さを分けられる。"},{"kind":"近い例","target":"モデル化の意義","question":"道具が増やしたのは観測項目か、従来はできなかった比較や操作か？","reason":"モデルも観測道具も、何を扱えるかを変える。観測の追加と操作の追加を比較する。"}]],
  ["Origami Design Secrets",[{"kind":"対角線","target":"コマ割りとは時間に対する意味的な分節化","question":"同じ出来事でも、境界をどこに置くと読者の解釈が分かれるか？","reason":"折り線が紙の変形を制約するように、コマの境界が読者の補う時間を誘導する。読者の補完には複数の答えがあり、幾何の可否とは異なる。"},{"kind":"セレンディピティ","target":"美しさとは、選択されなかった可能性との関係","question":"同じ一枚の紙から折れた別案を先に見せると、完成形の美しさは変わるか？","reason":"媒介は「同じ制約下で見送った選択肢」。完成形だけを見た場合と、捨てた案を知った場合の評価を比較できる。"},{"kind":"近い例","target":"折り紙が解決する工学的問題","question":"収納容積・展開信頼性・必要面積のどの条件から、折り畳み方の候補を絞るべきか？","reason":"共通する幾何の設計を、狭い空間から広い面を展開する工学上の制約で具体化する。"}]],
  ["一瞬を見ることで全体に到達したいという欲",[{"kind":"対角線","target":"アリストテレスが詩を歴史よりも哲学的としたのは、詩が個別の事件を超え、人間の行為に内在する因果的な構造を表現できるため","question":"同じ一場面から複数の全体像を説明できるとき、何を追加で見れば区別できるか？","reason":"一場面と背後の因果構造の関係が、物語と観測に共通する。詩人が場面に託した構造と、観察者が推定する構造は一致するとは限らない。"},{"kind":"セレンディピティ","target":"10年前に読んだ書籍の一文に、今日の経験を通じて応答することがある","question":"同じ一文でも、どんな経験をした後なら全体を見通す入口になるか？","reason":"媒介は「後から意味が立ち上がる断片」。見る対象を固定し、読み手が積んだ経験の違いを比較できる。"},{"kind":"近い例","target":"「あれ」の認識含有量","question":"同じ一瞬から取り出せる情報のうち、観察者がすでに知っている文脈に依存するのはどの部分か？","reason":"短い入力から大きな意味を取り出す例。対象の情報と、受け手が補った情報を分けられる。"}]],
  ["11人目なんていないんだよ!",[{"kind":"対角線","target":"問題を数学のモデルの中で解き、現実に戻す","question":"事実を一つも変えずに、評価基準だけを変えると、どんな行動が可能になるか？","reason":"登場人物の集合を保ったまま問いを変えることが、対象を別のモデルで表す操作に対応する。数学の変換は整合性で評価できるが、集団には採用という別の条件がある。"},{"kind":"セレンディピティ","target":"プロダクトはピボットするが、対象ユーザーはピボットしない","question":"外れ値として除外した利用者を対象に含めたまま、価値仮説を組み直せるか？","reason":"媒介は「人を固定して問題設定を変える」。異物の特定から全員での生存へ移る視点を、価値仮説の見直しに持ち込む。"},{"kind":"近い例","target":"認識の相転移","question":"集団が同じ説明に納得する前に、協力行動だけが切り替わったことを何で観測できるか？","reason":"個人や事実の追加なしに認識の構造が変わる例。今回は協力行動という観測対象を加える。"}]],
  ["群衆のモラルは、群衆の中で一番低い人間にまで落ちる",[{"kind":"対角線","target":"計算的音楽文化進化","question":"最初の逸脱を黙認することと、模倣が簡単なことのどちらが伝播に効くか？","reason":"行動や様式の変異が、他者に許容され模倣される点が対応する。音楽での変異の拡大は、規範の悪化を意味しない。"},{"kind":"セレンディピティ","target":"前提がゼロリセットされるMtgに呼ばれたくない","question":"過去に逸脱を止めた判断と理由を次の集団に引き継ぐと、許容ラインは下がりにくくなるか？","reason":"媒介は「再集合のたびに失われる前提」。集団の当初の規範と、時間をまたいだ維持を分けて観察できる。"},{"kind":"近い例","target":"個人の認知容量と集団の共有認知容量は異なる","question":"守る規範を二、三点に絞って共有すると、誰かが逸脱したときに介入しやすくなるか？","reason":"集団で共有可能な前提が少ないという見方を、逸脱を見たときの介入の有無で試せる。"}]],
  ["認識空間とは何か",[{"kind":"対角線","target":"NASAの大型太陽電池パネル","question":"別の認識空間へ移す前に、一度「折り畳む」必要がある関係は何か？","reason":"同じ対象でも収納時と展開時で、許される操作と判定基準が変わる。物理的な折り畳みと違い、表現の圧縮では関係が失われることもある。"},{"kind":"セレンディピティ","target":"反実仮想音楽史の生成","question":"後世のジャンル名を評価から外すと、どの生成結果が当時の条件下であり得たと判断されるか？","reason":"媒介は「移送先の判定基準」。同じ音の候補を、現在の評価軸と当時の制約で判定し直せる。"},{"kind":"近い例","target":"知性の四つの演算能力","question":"対象・関係・操作を同じにして、妥当性の基準だけを変えた場合、どの能力が新たに必要になるか？","reason":"認識空間の定義を、空間内の操作、選択、移送、合成のうちどれが必要かという問いに具体化する。"}]],
  ["おかゆメモ",[{"kind":"対角線","target":"記憶の凝縮説","question":"原文と整形版を数日後に読み返すと、どちらから書いた時点では思いつかなかった問いが出るか？","reason":"経験から質感が残る過程と、メモを整形して読後感が変わる過程が対応する。忘却は自然に起きるが、メモの整形は手順を指定できる。"},{"kind":"セレンディピティ","target":"相手の考える力をバカにしない","question":"同じ断片から読み手二人が別々に立てた問いを、書き手自身の探索に使えるか？","reason":"媒介は「読み手が補う余白」。意図した問いと、補足を減らした結果として読み手から生まれた問いを比べられる。"},{"kind":"近い例","target":"認識表現の可搬性","question":"別の人が読み継げるようにするため、断片に添える最小限の文脈は何か？","reason":"断片が持つ意味を保ちながら、書き手以外が扱える表現に移す方法を具体化する。"}]]
]);
function islandTitleSupported(title){
  return typeof title==='string' && !!title.trim() && !/[\[\]\r\n]/.test(title) &&
    !/^\s*(?:\/|#|https?:\/\/|[*/_~-]+\s)/i.test(title) && !/\.icon$/i.test(title);
}
const islandCss=`
/* View head: the tab names the view; the view shows one quiet row. */
.view-heading{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
/* Sheet: the same paper as the other day views. relations.js is pinned, so its lighter sheet is replaced here. */
:host{--vv-paper:var(--vivia-ui-sheet,#F5F5ED);--vv-field:var(--vv-bg,#E9EEE3);padding-top:var(--vv-head-inset,8px);background:var(--vv-paper);border-radius:var(--vds-interface-radius-panel,16px)}
.view-heading{margin-inline:var(--vv-padding)}
.view-heading h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.view-heading span{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
  .islands{box-sizing:border-box;width:100%;margin:auto;padding:16px var(--vv-padding) 28px;background:var(--vv-paper);overflow-wrap:anywhere}
  .island-grid{display:grid;grid-template-columns:minmax(0,.87fr) minmax(0,1.4fr);gap:clamp(16px,3vw,34px);align-items:start}
  .islands h3,.islands h4{margin:0;font:600 21px/1.5 var(--vv-serif)}.islands small{font:12px/1.6 var(--vv-sans);color:var(--vv-subtle)}
  .island-seed{border-radius:var(--vds-interface-radius-panel,16px);border:1px solid var(--vv-rule);background:var(--vv-field);min-width:0}
  .island-map{position:relative;overflow:hidden;height:155px;border-radius:var(--vds-interface-radius-input,8px);background:radial-gradient(color-mix(in srgb,var(--vv-accent) 23%,transparent) .7px,transparent 1px) 0 0/10px 10px}
  .island-contours{position:absolute;inset:11% 15%;transform:rotate(-8deg)}
  .island-contours i{position:absolute;inset:var(--inset);background:color-mix(in srgb,var(--vv-accent) 4%,transparent);border:1px solid color-mix(in srgb,var(--vv-accent) 44%,transparent);border-radius:48% 52% 60% 40% / 52% 34% 66% 48%}
  .island-map b,.island-map em{position:absolute;left:50%;top:50%}.island-map b{right:0;border-top:2px dashed var(--vv-subtle)}.is-connected .island-map b{border-top:2px solid var(--vv-accent)}
  .island-map em{width:9px;height:9px;transform:translate(-50%,-50%);border:2px solid var(--vv-paper);outline:1px solid var(--vv-accent);border-radius:100%;background:var(--vv-accent)}
  .island-source{padding:4px 16px 14px}.island-source h3{margin:4px 0 8px}
  .island-pager,.island-option header{display:flex;gap:10px;align-items:center;justify-content:space-between}
  .island-pager{padding:9px 12px;border-top:1px solid var(--vv-rule)}.island-pager button+button{margin-left:6px}.islands button:disabled{opacity:.5;cursor:default}
  .island-pager>div{display:flex;align-items:stretch}.island-pager .island-shuffle{display:inline-grid;place-items:center;min-width:34px;padding:0 7px;color:var(--vv-accent)}
  .island-shuffle svg{display:block;width:17px;height:17px;pointer-events:none}
  @media(max-width:700px){.island-pager .island-shuffle{min-width:40px}}
  .island-targets>h3{padding-bottom:8px}.island-option{padding:12px;border-top:1px solid var(--vv-rule)}.island-option.selected{border-left:3px solid var(--vv-accent);background:var(--vv-field)}
  .island-option h4{font-size:18px}.island-option p,.island-targets>p{margin:10px 0;font-size:14px}.island-option header button{font-size:12px;flex-shrink:0}
  .island-line{background:var(--vv-paper);padding:9px 12px;border:1px solid var(--vv-rule);border-radius:var(--vds-interface-radius-input,8px)}.island-line strong{display:block}
  .islands .island-commit{margin-top:10px;background:var(--vv-action);color:var(--vv-on-active);border-color:var(--vv-action);font-weight:600}
  .island-search{display:grid;align-items:center;grid-template-columns:auto 1fr;gap:6px 12px;border-top:1px solid var(--vv-rule);padding-top:12px}.island-search input{min-width:0}
  .island-results{grid-column:1/-1;display:grid;gap:2px}.island-results button{text-align:left}.island-message{color:var(--vv-accent);margin:0 0 12px}
  @media(max-width:700px){.island-grid{grid-template-columns:1fr}.island-seed{display:grid;grid-template-columns:minmax(0,1fr) 88px}.island-map{grid-area:1/2;height:100%;min-height:82px}.island-contours{inset:16% 0}.island-source{grid-area:1/1;padding:9px}.island-source h3,.islands h4{font-size:17px}.island-pager{grid-column:1/-1}.island-pager button,.island-option button,.island-results button{min-height:40px}.island-commit{width:100%}.island-targets>h3{font-size:19px}.island-option{padding:9px}.island-option p{font-size:13px}}
`;

const recordPrefix = 'vivia-reader:island-link:';

const STROKE={fill:'none',stroke:'currentColor',strokeWidth:'1.8',strokeLinecap:'round',strokeLinejoin:'round'};
const Act=({label,onClick,disabled,className})=>h('button',{type:'button',className,disabled,onClick},label);
// A title that opens its page, with the preview bound to it as it is put on the page.
function Named({page,core}){
  return h('a',{href:url(page.title),ref:node=>{if(node)core.preview.bind(node,page,node.closest('.island-source,.island-option,.island-targets'))}},page.title);
}
function Saved({view,core}){
  if(!view.saved.length)return null;
  return h('details',{className:'island-saved'},h('summary',null,'このブラウザーに保存した接続（'+view.saved.length+'件）'),
    view.saved.map(([from,to])=>h(Act,{key:from.id,label:from.title+' → '+to.title,onClick:()=>core.openIsland(from)})));
}
// Looking for another page by name. What is typed lives only until the screen is drawn again.
function Search({core}){
  const [found,setFound]=useState(null);
  return h('div',{className:'island-search'},
    h('label',{htmlFor:'vivia-island-search'},'別の接続先を探す'),
    h('input',{type:'search',id:'vivia-island-search',placeholder:'記事名で検索',onInput:event=>setFound(core.search(event.target.value))}),
    h('div',{className:'island-results'},found===null?null:found.length
      ?found.map(page=>h(Act,{key:page.id,label:page.title,onClick:()=>core.choose(page,true)}))
      :h('small',null,'一致する記事がありません。')));
}
function Seed({view,core}){
  const {source,receipt}=view;
  return h('article',{className:'island-seed'+(receipt?' is-connected':'')},
    h('div',{className:'island-map','aria-hidden':'true'},
      h('div',{className:'island-contours'},[0,1,2,3,4].map(i=>h('i',{key:i,style:{'--inset':i*8+'%'}}))),h('b'),h('em')),
    h('div',{className:'island-source'},h('small',null,'接続する記事'),h('h3',null,h(Named,{page:source,core})),
      h('small',null,'入るリンク '+view.inbound+'　／　出るリンク '+(receipt?'1':'0'))),
    h('div',{className:'island-pager'},h('small',null,receipt?'接続済み':(view.position+1)+' / '+view.count+' 島'),
      h('div',null,
        receipt?h(Act,{label:'次の浮島へ',onClick:()=>core.turn(1),disabled:!view.count})
          :h(Fragment,null,h(Act,{label:'戻る',onClick:()=>core.turn(-1),disabled:view.count<2}),h(Act,{label:'次へ',onClick:()=>core.turn(1),disabled:view.count<2})),
        h('button',{type:'button',title:'浮島をシャッフル','aria-label':'浮島をシャッフル',className:'island-shuffle',disabled:!view.alternatives,onClick:core.shuffle},
          h('svg',{'aria-hidden':'true',viewBox:'0 0 24 24'},h('path',{d:shufflePath,...STROKE}))))));
}
function Targets({view,core}){
  if(view.receipt)return h('section',{className:'island-targets'},h('h3',null,'保存した接続'),h(Named,{page:view.receipt,core}),
    h('p',null,'このブラウザーの浮島に保存しました。'),h(Act,{label:'取り消す',onClick:()=>core.commit(view.receipt,true)}));
  return h('section',{className:'island-targets'},h('h3',null,'接続候補'),
    view.suggestions.length?null:h('p',null,'候補がありません。記事名から接続先を選べます。'),
    view.suggestions.map(({p,kind,reason})=>{
      const chosen=p===view.pick;
      return h('article',{key:p.id,className:'island-option'+(chosen?' selected':'')},
        h('header',null,h('div',null,h('small',null,kind),h('h4',null,h(Named,{page:p,core}))),
          chosen?null:h(Act,{label:'候補を選ぶ',onClick:()=>core.choose(p,false)})),
        chosen&&reason?h('p',null,reason):null,
        chosen?h('div',{className:'island-line'},h('small',null,'このブラウザーに保存するリンク'),h('strong',null,'['+p.title+']')):null,
        chosen?h(Act,{label:'この接続を保存',className:'island-commit',onClick:()=>core.commit(p)}):null);
    }),
    h(Search,{core}));
}
function Islands({core}){
  const [view,setView]=useState(null);core.show=setView;
  // Each drawing is a new screen: the key takes the old one away whole, so nothing typed, opened or
  // focused carries over, as before.
  return h('div',{className:'islands',ref:core.wrapper},h('div',{ref:core.content},view&&h(Fragment,{key:view.n},
    view.message?h('p',{className:'island-message',role:'status'},view.message):null,
    view.source?h('section',{className:'island-grid'},h(Seed,{view,core}),h(Targets,{view,core})):h('p',null,'リンクのない記事はありません。'),
    h(Saved,{view,core}))));
}

export function mount(panel, model, signal,lifecycle) {
  const {body, setSummary} = frame(panel, '浮島', islandCss + `
    .island-saved{margin-top:18px;padding-top:8px;border-top:1px solid var(--vv-rule)}
    .island-saved summary{cursor:pointer;font-size:14px}
    .island-saved button{display:block;margin:6px 0;text-align:left;overflow-wrap:anywhere}
  `);
  {const host=panel.firstElementChild,root=host.shadowRoot;withInfo('islands',attachFullscreen({scene:host,head:root.querySelector('.view-heading'),root,signal,lifecycle,label:'浮島',pad:false,sheet:true}),signal);}
  const all = model.pages, byId = model.byId;
  const byTitle = new Map(all.map(page => [page.title,page]));
  const originals = all.filter(page => !page.links.length && !model.incoming.has(page.id))
    .sort((a,b) => a.created-b.created || a.title.localeCompare(b.title,'ja'));
  const local = new Map();
  function syncLinks() {
    local.clear();
    try {
      for (const source of originals) {
        const target = localStorage.getItem(recordPrefix + source.id);
        if (target !== source.id && byId.has(target)) local.set(source.id,target);
      }
    } catch {}
  }
  syncLinks();
  const state = readState('islands') || {};
  let source, islands, drawn=0;
  const core={wrapper:{current:null},content:{current:null},show:null,preview:null};
  const root=createRoot(body);
  flushSync(()=>root.render(h(Islands,{core})));
  const content=core.content.current;
  const preview=core.preview=routeArticlePreview(core.wrapper.current, model.readArticle, 'island-preview',lifecycle);
  function remember(){saveState('islands', {source:source?.id,target:state.target});}
  function updateIslands() {
    const connected = new Set([...local.keys(), ...local.values()]);
    islands = originals.filter(page => !connected.has(page.id));
    if (!source || (!local.has(source.id) && !islands.includes(source))) source = islands[0];
  }
  source=byId.get(state.source);
  updateIslands();
  function commit(target, undo=false) {
    try {
      const originalId=source.id;
      const key=recordPrefix+originalId;
      syncLinks();updateIslands();
      if (undo) {
        if (source?.id===originalId && local.get(originalId)===target.id) localStorage.removeItem(key);
      } else if (source && islands.includes(source) && originalId===source.id) {
        localStorage.setItem(key,target.id);
      }
      state.message='';
      syncLinks();updateIslands();remember();draw();
    } catch {
      state.message='保存できませんでした。このサイトでブラウザーの保存領域を利用できるか確認してください。';draw();
    }
  }
  function openIsland(page) {
    source=page;state.target=null;state.message='';remember();draw();
  }
  function turn(step) {
    const at=islands.indexOf(source);
    openIsland(at<0?(islands.find(p=>p.id===state.next)||islands[0]):islands[(at+step+islands.length)%islands.length]);
  }
  const eligible=p=>p&&p.id!==source.id&&islandTitleSupported(p.title);
  // What the screen shows now. Working it out also keeps what the next visit starts from.
  function view(){
    const saved=[...local].map(([from,to])=>[byId.get(from),byId.get(to)]);
    const seen={n:++drawn,message:state.message,saved,source,count:islands.length};
    if(!source)return seen;
    const targetId=local.get(source.id);
    seen.receipt=targetId?byId.get(targetId):null;
    seen.inbound=[...local.values()].filter(id=>id===source.id).length;
    seen.position=islands.findIndex(p=>p.id===source.id);
    if(!seen.receipt)state.next=islands[(seen.position+1)%islands.length]?.id;
    seen.alternatives=islands.filter(page=>page.id!==source.id).length;
    if(seen.receipt)return seen;
    const suggestions=(curatedConnections.get(source.title)||[]).filter(c=>eligible(byTitle.get(c.target)))
      .map(c=>({p:byTitle.get(c.target),kind:c.kind,reason:c.reason}));
    if(!suggestions.length){
      const matches=similarPages(source.title,all.filter(eligible)).slice(0,3);
      for(const p of matches)suggestions.push({p,kind:'タイトル類似',reason:'記事名に共通する文字から選んだ候補です。本文は記事プレビューで確認できます。'});
    }
    const selected=byId.get(state.target);
    if(eligible(selected)&&!suggestions.some(c=>c.p.id===selected.id))suggestions.unshift({p:selected,kind:'記事名で選択',reason:''});
    seen.pick=eligible(selected)?selected:suggestions[0]?.p;
    state.source=source.id;state.target=seen.pick?.id;remember();
    seen.suggestions=suggestions;
    return seen;
  }
  function draw(){
    preview.close();
    setSummary(islands.length+'件 · 作成日の古い順');
    const seen=view();
    flushSync(()=>core.show(seen));
  }
  Object.assign(core,{commit,openIsland,turn,
    shuffle(){
      const alternatives=islands.filter(page=>page.id!==source.id);
      if(!alternatives.length)return;
      openIsland(alternatives[Math.floor(Math.random()*alternatives.length)]);
      content.querySelector('.island-shuffle')?.focus({preventScroll:true});
    },
    choose(page,fromSearch){state.target=page.id;draw();if(fromSearch)content.querySelector('.island-commit')?.focus();},
    search(text){
      const q=normalize(text);if(!q)return null;
      const matches=all.filter(p=>eligible(p)&&normalize(p.title).includes(q));
      matches.sort((a,b)=>Number(normalize(b.title)===q)-Number(normalize(a.title)===q)||a.title.localeCompare(b.title,'ja'));
      return matches.slice(0,12);
    }});
  draw();
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  onActivate(activeSignal=>{
    const before=JSON.stringify([...local]);syncLinks();
    if(before!==JSON.stringify([...local])){updateIslands();draw()}
    window.addEventListener('storage',event=>{
      if(event.key===null||event.key.startsWith(recordPrefix)){
        syncLinks();updateIslands();draw();
      }
    },{signal:activeSignal});
  });
  signal.addEventListener('abort',()=>{preview.dispose();root.unmount()},{once:true});
}
