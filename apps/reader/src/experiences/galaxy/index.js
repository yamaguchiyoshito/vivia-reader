// 銀河: every page as a star and every link as a line, with the day as a control (DESIGN.md, 銀河).
// Positions come from data/galaxy.json; this file only draws them and answers the observer.
import {skyAt,lastEpoch,clampEpoch,summary,dayLabel,searchStars,describeStar,chronicle,tween,fitView,zoomView,nearestStar,constellationFrom,constellationView,ringRadius,streamOf,streamsAt,luminosity,brightest,fromOutside,joinedEpoch,arrivals,DEPTH,depths,placer,project,clampTilt,crowding,leanView,openView,constellationDepths,ownDepths,timeShape,momentAt,placesAt,appeared,ORBIT,orbits,orbitAt,reachAt,flattening} from './model.js?v=galaxy12';
import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';

// The night material of 星空: field, ink, muted and rule. Gold is the possibility accent and marks
// only a candidate: a star whose title resembles the observer's and that no link reaches.
const COLOR={field:'#101C16',ink:'#F1EEE5',muted:'#B9C8AE',rule:'#465A4B',candidate:'#C6AC73'};
// Seen whole, only the largest galaxies are named, so that names do not cover the light.
const FAR_NAMED_GALAXIES=3,LABELLED_NEIGHBOURS=16,LISTED_STREAMS=12;
export const GALAXY_MOTION=Object.freeze({leanMs:320,tweenMs:700,stepMs:1100,glideMs:700,glideMost:1400});
const NAMED_GALAXIES=8,NAMED_MIN_STARS=6,LISTED=8,TITLE_LENGTH=22;
// Half-lengths (px) and strengths of the arc under a star in 星座, laid over each other so its ends fade.
const SEIZA_ARC=[[46,.05],[26,.08],[12,.11]];
// Where a star stands in 星座 it keeps a short arc; behind it lies the way it came in the last days, three
// strokes over each other (width, share of the strength) so that it is a band of light and not a drawn line.
const SEIZA_STAND=[10,.1],SEIZA_WAY=[[5,.22],[2.2,.4],[.9,.8]],SEIZA_WAY_LIGHT=.2;
// The controls lie on the field, which is the night material whatever the page's appearance.
const GLASS='rgba(16,28,22,.72)',EDGE='rgba(185,200,174,.28)',LIFT='rgba(38,61,48,.9)';
// What each mark says, in a few words: shown from its icon in full screen, where the caption is outside.
const GALAXY_LEGEND=[['光','ページ。線の多いページほど明るい'],['線','ページ間のリンク'],['闇','まだ結ばれていないページ'],['光条','その日いちばん明るい五つ'],['奥行き','奥ほど古く、手前ほど新しいページ。深く傾けると横からの姿になり、上ほど古い'],['近さ','リンクの引き合いで決まる配置。距離の尺度ではない'],['光の帯','時間。明るい日ほど多くのページが生まれ、小さな光は銀河が合流した日']];
const SEIZA_LEGEND=[['中心','観測点。ここが光源'],['明るさ','観測点からリンクが近い星ほど明るい'],['弧','観測点からのリンクの数。星の立つところと、この'+ORBIT.trail+'日に星が観測点のまわりを通ってきた道に描く'],['平たい光','書いた日より後に手が入ったページ。日がたってから手が入ったページほど平たい'],['奥行き','傾けると、奥ほど古く、手前ほど新しいページ。同じ弧の星でも書いた時期が違えば離れる'],['明るい線','観測点からの最短の道。近い道ほど太い'],['金の輪','リンクはなく、題名が似た星'],['光の帯','時間。明るい日ほど多くのページが生まれ、小さな光は銀河が合流した日']];
const ICON={info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',search:'<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',plus:'<path d="M12 6v12M6 12h12"/>',minus:'<path d="M6 12h12"/>',
  fit:'<circle cx="12" cy="12" r="5.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  play:'<path d="M8.5 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',pause:'<path d="M8 5v14M16 5v14"/>'};
const drawn=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+paths+'</svg>';
const shortDay=day=>{const [,month,date]=day.split('-');return Number(month)+'/'+Number(date)};

const css=`
:host{display:block;color:var(--vv-ink);font:14px/1.6 var(--vv-sans)}
*{box-sizing:border-box}
.galaxy{display:grid;gap:14px}
.galaxy-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px}
h2{margin:0;font:600 22px/1.4 var(--vv-serif)}
h3{margin:0;font:600 18px/1.45 var(--vv-serif)}
.galaxy-head p{margin:0;color:var(--vv-muted);font-variant-numeric:tabular-nums}
button,input{font:inherit;color:inherit}
button{min-height:44px;padding:0 14px;border:1px solid var(--vv-control);border-radius:6px;background:var(--vv-paper);cursor:pointer}
button:hover{background:var(--vv-raised)}
:focus-visible{outline:2px solid var(--vv-focus);outline-offset:2px}
.galaxy-workspace{position:relative}
.galaxy-map{position:relative;min-width:0}
.galaxy-stage{position:relative;min-width:0;scroll-margin-top:184px;--bar:62px;color:${COLOR.ink}}
.galaxy-icon,.galaxy-dial{display:grid;place-items:center;width:44px;min-width:44px;height:44px;min-height:44px;padding:0;border:1px solid ${EDGE};border-radius:22px;background:${GLASS};color:${COLOR.ink};cursor:pointer}
.galaxy-icon:hover,.galaxy-dial:hover{background:${LIFT}}
.galaxy-stage :focus-visible{outline:2px solid ${COLOR.ink};outline-offset:2px}
.galaxy-icon svg,.galaxy-dial svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.galaxy-find{position:absolute;top:12px;left:12px;z-index:2;display:flex;align-items:center;border-radius:22px}
.galaxy-find.open{background:rgba(16,28,22,.88);box-shadow:0 0 0 1px ${EDGE}}
.galaxy-find.open:focus-within{box-shadow:0 0 0 2px ${COLOR.ink}}
.galaxy-find.open .galaxy-icon{border-color:transparent;background:none}
.galaxy-find input{width:260px;min-width:0;height:44px;padding:0 18px 0 2px;border:0;border-radius:22px;background:none;color:${COLOR.ink}}
.galaxy-find input:focus-visible{outline:0}
.galaxy-find input::placeholder{color:${COLOR.muted}}
.galaxy-find input[hidden]{display:none}
.galaxy-full{position:absolute;top:12px;right:12px;z-index:2}
.galaxy-legend{display:none}
.galaxy-info{position:absolute;top:12px;right:64px;z-index:2}
.galaxy-find{max-width:calc(100% - 132px)}
.galaxy-legend:not([hidden]){display:grid;gap:6px 12px;grid-template-columns:auto minmax(0,1fr);position:absolute;top:68px;left:12px;z-index:2;width:min(360px,calc(100% - 24px));max-height:calc(100% - 68px - var(--bar) - 30px);overflow:auto;margin:0;padding:14px 16px;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94);font-size:13px;line-height:1.6}
.galaxy-legend dt{color:${COLOR.ink};font-weight:600;white-space:nowrap}
.galaxy-legend dd{margin:0;color:${COLOR.muted}}
.galaxy-pad{position:absolute;right:12px;bottom:calc(var(--bar) + 20px);z-index:1;display:grid;gap:8px;justify-items:center}
.galaxy-zoom{display:grid;border:1px solid ${EDGE};border-radius:22px;background:${GLASS}}
.galaxy-zoom .galaxy-icon{border:0;background:none}
.galaxy-zoom .galaxy-icon:hover{background:${LIFT}}
.galaxy-fit[hidden]{display:grid;visibility:hidden}
.galaxy-dial{touch-action:none;cursor:ns-resize}
.galaxy-dial[hidden]{display:none}
.galaxy-time{position:absolute;left:12px;right:12px;bottom:10px;z-index:1;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 16px;align-items:center;min-height:var(--bar);padding:8px 20px 8px 8px;border:1px solid ${EDGE};border-radius:31px;background:${GLASS}}
.galaxy-time output{color:${COLOR.muted};font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap}
.galaxy-track{position:relative;height:44px;margin-inline:8px}
.galaxy-track:has(input:focus-visible){outline:2px solid ${COLOR.ink};outline-offset:4px;border-radius:4px}
.galaxy-track input{position:absolute;top:0;left:-8px;width:calc(100% + 16px);height:44px;margin:0;opacity:0;cursor:pointer}
.galaxy-track input::-webkit-slider-thumb{width:16px}
.galaxy-track input::-moz-range-thumb{width:16px}
.galaxy-band,.galaxy-lit,.galaxy-lit i,.galaxy-join,.galaxy-thumb,.galaxy-ends,.galaxy-tip{position:absolute;pointer-events:none}
.galaxy-band{left:0;right:0;top:17px;height:2px;border-radius:1px;background:var(--ahead)}
.galaxy-lit{inset:0;clip-path:inset(-12px calc(100% - var(--at)) -12px -12px)}
.galaxy-lit i{left:0;right:0;top:17px;height:2px;border-radius:1px;background:var(--lit)}
.galaxy-lit i:first-child{top:14px;height:8px;border-radius:4px;filter:blur(3px)}
.galaxy-join{top:18px;width:var(--reach);height:var(--reach);translate:-50% -50%;border-radius:50%;background:radial-gradient(${COLOR.ink} 0 1.5px,rgba(241,238,229,.42) 2.5px,rgba(241,238,229,0) 70%)}
.galaxy-join.ahead{opacity:.32}
.galaxy-thumb{left:var(--at);top:5px;width:1.5px;height:26px;translate:-50% 0;background:${COLOR.ink}}
.galaxy-ends{left:0;right:0;bottom:-2px;display:flex;justify-content:space-between;color:${COLOR.muted};font-size:11px;line-height:1.2;font-variant-numeric:tabular-nums;opacity:.8}
.galaxy-tip{bottom:50px;translate:-50% 0;padding:2px 12px;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94);font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.galaxy-tip[hidden]{display:none}
.galaxy-view{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:0 0 10px}
.galaxy-view p{margin:0;flex:1 1 240px}
.galaxy-view[hidden]{display:none}
.galaxy-results{position:absolute;top:62px;left:12px;z-index:3;width:min(360px,calc(100% - 24px));margin:0;padding:4px;list-style:none;max-height:min(260px,calc(100% - 150px));overflow:auto;border:1px solid ${EDGE};border-radius:12px;background:rgba(16,28,22,.94)}
.galaxy-results button{width:100%;text-align:start;border:0;border-radius:8px;background:transparent;color:inherit}
.galaxy-results button:hover{background:${LIFT}}
.galaxy-results li:not(:has(button)){padding:8px 14px;color:${COLOR.muted}}
canvas{display:block;width:100%;height:clamp(320px,72dvh,860px);background:${COLOR.field};outline:1px solid var(--vv-rule);border-radius:3px;touch-action:none;cursor:grab}
canvas.dragging{cursor:grabbing}
.galaxy-detail{display:grid;align-content:start;gap:12px;min-width:0;padding-inline-start:20px;border-inline-start:1px solid var(--vv-rule);overflow-wrap:anywhere}
.galaxy-detail p{margin:0}
.galaxy-detail small,.galaxy-key,.galaxy-chronicle small{color:var(--vv-muted);font-size:13px;font-variant-numeric:tabular-nums}
.galaxy-detail a{color:inherit;text-underline-offset:.18em}
.galaxy-excerpt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden;font:15px/1.9 var(--vv-serif)}
.galaxy-near{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.galaxy-near button{min-height:44px;text-align:start}
.galaxy-streams{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.galaxy-streams button{width:100%;text-align:start;padding-block:8px}
.galaxy-streams button[aria-pressed=true]{background:var(--vv-action);color:var(--vv-on-active);border-color:var(--vv-action)}
.galaxy-streams small{display:block}
.galaxy-streams button[aria-pressed=true] small{color:inherit}
h4{margin:6px 0 0;font:600 14px/1.5 var(--vv-sans)}
.galaxy-key{margin:0;padding-top:14px;border-top:1px solid var(--vv-rule)}
.galaxy-chronicle{display:grid;gap:10px;padding-top:14px;border-top:1px solid var(--vv-rule)}
.galaxy-chronicle ol{display:grid;gap:14px;margin:0;padding:0;list-style:none}
.galaxy-chronicle li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 16px;align-items:start}
.galaxy-chronicle ul{display:grid;gap:4px;margin:0;padding:0;list-style:none}
.galaxy-chronicle b{font-weight:600}
/* On a wide page the field takes the whole width, so the galaxy is seen in its breadth; the chosen star's
   words are a sheet laid on the field, beside the controls, and nothing is shown until a star is chosen. */
@media(min-width:701px){
  .galaxy:not(.big) .galaxy-detail{position:absolute;z-index:1;top:calc(68px + var(--over,0px));right:68px;width:min(320px,calc(100% - 148px));max-height:calc(100% - 162px - var(--over,0px));overflow:auto;padding:16px;border:1px solid var(--vv-rule);border-radius:12px;background:var(--vv-paper)}
  .galaxy:not(.big) .galaxy-detail.empty{display:none}
  /* The sheet opens small: the title, the line of links and the button to stand on the star; its button opens the rest, and the cross closes it. */
  .galaxy-detail:not(.open)>:not(h3,h3+small,.galaxy-stand,.galaxy-more,.galaxy-close){display:none}
  .galaxy-detail>h3,.galaxy-detail>h3+small{padding-inline-end:80px}
  .galaxy-detail .galaxy-more,.galaxy-detail .galaxy-close{display:grid;place-items:center;position:absolute;top:4px;right:4px;width:44px;min-height:44px;padding:0;border:0;border-radius:22px;background:transparent}
  .galaxy-detail .galaxy-more{right:48px}
  .galaxy-detail .galaxy-more svg,.galaxy-detail .galaxy-close svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
}
@media(max-width:700px){
  .galaxy-detail{padding:12px 0 0;border-inline-start:0;border-top:1px solid var(--vv-rule)}
  .galaxy-stage{--bar:76px}
  .galaxy-time{grid-template-columns:auto minmax(0,1fr);padding-inline-end:14px}.galaxy-time output{grid-area:1/2;justify-self:end;line-height:1.2}.galaxy-track{grid-area:2/2}
  .galaxy-time button{grid-row:1/3}
  .galaxy-chronicle li{grid-template-columns:minmax(0,1fr)}
  canvas{height:max(320px,66svh)}
}
.galaxy-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:${COLOR.field};overflow:hidden;overscroll-behavior:contain}
.galaxy-expanded::backdrop{background:${COLOR.field}}
.galaxy.big{display:block;position:relative;width:100%;height:100dvh;margin:0;overflow:hidden;background:${COLOR.field}}
.galaxy.big .galaxy-head,.galaxy.big .galaxy-key,.galaxy.big .galaxy-chronicle{display:none}
.galaxy.big .galaxy-workspace{display:block;height:100%}
.galaxy.big .galaxy-map{display:flex;flex-direction:column;height:100%}
.galaxy.big .galaxy-view{margin:0;padding:max(8px,env(safe-area-inset-top)) 12px 8px;background:var(--vv-paper)}
.galaxy.big .galaxy-stage{flex:1;min-height:0}
.galaxy.big canvas{height:100%;outline:0;border-radius:0}
.galaxy.big .galaxy-detail{position:absolute;z-index:1;top:calc(68px + var(--over,0px));right:12px;width:min(320px,calc(100% - 24px));max-height:calc(100% - 68px - var(--over,0px) - 300px);overflow:auto;padding:16px;border:1px solid var(--vv-rule);border-radius:12px;background:var(--vv-paper)}
.galaxy.big .galaxy-detail.empty{display:none}
.galaxy-more,.galaxy-close{display:none}
@media(max-width:700px){
  .galaxy.big .galaxy-detail{top:auto;left:12px;right:68px;bottom:106px;width:auto;max-height:32%;padding:12px 16px}
  .galaxy.big .galaxy-detail.open{max-height:min(60%,calc(100% - 190px))}
  .galaxy.big .galaxy-detail>h3,.galaxy.big .galaxy-detail>h3+small{padding-inline-end:84px}
  .galaxy.big .galaxy-more,.galaxy.big .galaxy-close{display:grid;place-items:center;position:absolute;top:4px;right:4px;width:44px;min-height:44px;padding:0;border:0;border-radius:22px;background:transparent}
  .galaxy.big .galaxy-more{right:48px}
  .galaxy.big .galaxy-more svg,.galaxy.big .galaxy-close svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
  .galaxy.big .galaxy-detail:not(.open)>:not(h3,h3+small,.galaxy-more,.galaxy-close){display:none}
}
`;

export function mountGalaxy(panel,model,{signal,sourceURL,lifecycle,galaxyFocus}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-galaxy';host.setAttribute('aria-label','銀河');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(text,act,cls)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',act,{signal});return b};
  const wrap=el('section','galaxy'),head=el('header','galaxy-head'),total=el('p');total.setAttribute('aria-live','polite');
  head.append(el('h2','','銀河'),total);
  if(!model.days.length){wrap.append(head,el('p','','表示できるページがありません。'));root.replaceChildren(el('style','',css),wrap);return}

  // Time.
  const icon=(paths,label,act,cls)=>{const b=button('',act,'galaxy-icon'+(cls?' '+cls:''));b.innerHTML=drawn(paths);b.title=label;b.setAttribute('aria-label',label);return b};
  // Time is a band of light: brighter where more pages were born, with a small light on a day galaxies joined.
  // The native range lies over it unseen, so the keyboard and a screen reader work it as before.
  const story=chronicle(model),shape=timeShape(model,story),last=lastEpoch(model),along=day=>last?day/last*100:50;
  const time=el('div','galaxy-time'),track=el('div','galaxy-track'),slider=el('input'),shown=el('output'),tip=el('span','galaxy-tip');tip.hidden=true;
  slider.type='range';slider.min='0';slider.max=String(last);slider.step='any';slider.setAttribute('aria-label','日付');
  const band=strength=>'linear-gradient(to right,'+(shape.light.length>1?shape.light:[shape.light[0],shape.light[0]]).map((light,day,all)=>'rgba(241,238,229,'+strength(Math.pow(light,2.5)).toFixed(3)+') '+(day/(all.length-1)*100).toFixed(2)+'%').join(',')+')';
  track.style.setProperty('--lit',band(light=>.1+.9*light));track.style.setProperty('--ahead',band(light=>.05+.17*light));
  const lit=el('span','galaxy-lit');lit.append(el('i'),el('i'));
  const joins=shape.joined.map((count,day)=>{if(!count)return null;const node=el('span','galaxy-join');node.style.left=along(day)+'%';node.style.setProperty('--reach',14+4*Math.min(count,4)+'px');return node});
  const ends=el('span','galaxy-ends');ends.setAttribute('aria-hidden','true');ends.append(el('span','',shortDay(model.days[0])),el('span','',shortDay(model.days[last])));
  track.append(el('span','galaxy-band'),lit,...joins.filter(Boolean),el('span','galaxy-thumb'),ends,slider,tip);
  const told=day=>'新しいページ '+shape.born[day]+(shape.joined[day]?'　合流 '+shape.joined[day]:'');
  const tell=day=>{tip.textContent=shortDay(model.days[day])+'　'+told(day);tip.style.left='clamp(96px,'+along(day)+'%,calc(100% - 96px))';tip.hidden=false};
  const play=icon(ICON.play,'再生',()=>playing?stop():start());
  time.append(play,track,shown);

  // Field.
  const workspace=el('div','galaxy-workspace'),map=el('div','galaxy-map');
  const search=el('input');search.type='search';search.placeholder='ページ名で検索';search.setAttribute('aria-label','銀河のページ名検索');
  const results=el('ul','galaxy-results');results.hidden=true;
  const canvas=el('canvas');canvas.setAttribute('role','img');
  const detail=el('aside','galaxy-detail');detail.setAttribute('aria-live','polite');detail.setAttribute('aria-label','選んだ星');
  const context=canvas.getContext('2d');
  // A star's light is two soft discs drawn once and reused: a steep core and a wide, faint halo.
  const disc=stops=>{
    const sprite=doc.createElement('canvas');sprite.width=sprite.height=128;
    const paint=sprite.getContext('2d'),fall=paint.createRadialGradient(64,64,0,64,64,64);
    for(const [at,alpha] of stops)fall.addColorStop(at,'rgba(241,238,229,'+alpha+')');
    paint.fillStyle=fall;paint.fillRect(0,0,128,128);return sprite;
  };
  const CORE=disc([[0,1],[.25,.36],[1,0]]),HALO=disc([[0,1],[.5,.3],[1,0]]);
  // Tilting: far is past. The buttons step the tilt; dragging with Shift held tilts by hand.
  // The dial is the field seen from the side of the observer: a circle face-on, flatter as it leans back,
  // between the two pivots of its level axis. It is a slider: drag it up or down, press it for one step, or use the arrow keys.
  const dial=el('div','galaxy-dial');dial.tabIndex=0;dial.title='傾き';
  for(const [name,value] of [['role','slider'],['aria-label','傾き'],['aria-orientation','vertical'],['aria-valuemin','0'],['aria-valuemax',String(DEPTH.max)]])dial.setAttribute(name,value);
  const showTilt=to=>{
    const turn=to*Math.PI/180;dial.setAttribute('aria-valuenow',String(Math.round(to)));dial.setAttribute('aria-valuetext','傾き'+Math.round(to)+'度');
    dial.innerHTML=drawn('<ellipse cx="12" cy="12" rx="7" ry="'+(7*Math.cos(turn)).toFixed(2)+'"/><path d="M1.5 12h3M19.5 12h3"/>');
  };
  const setTilt=(next,animate)=>{
    const to=clampTilt(next);showTilt(to);follow=leaning?follow:atHome()?'whole':atOpen()?'open':null;
    if(animate&&!reduced.matches){leanFrom=tilt;leanTo=to;leanStarted=view.performance.now();leaning=true}else{tilt=to;leaning=false;hold()}
    drawSoon();
  };
  const aim=()=>leaning?leanTo:tilt;let turning=null;
  dial.addEventListener('pointerdown',event=>{if(event.button!==0)return;dial.setPointerCapture(event.pointerId);turning={y:event.clientY,from:aim(),moved:false}},{signal});
  dial.addEventListener('pointermove',event=>{
    if(!turning)return;const dy=turning.y-event.clientY;
    if(turning.moved||Math.abs(dy)>4){turning.moved=true;setTilt(turning.from+dy*.6,false)}
  },{signal});
  dial.addEventListener('pointerup',()=>{const done=turning;turning=null;if(done&&!done.moved)setTilt(done.from>=DEPTH.max?0:done.from+DEPTH.step,true)},{signal});
  dial.addEventListener('pointercancel',()=>{turning=null},{signal});
  dial.addEventListener('keydown',event=>{
    const to={ArrowUp:aim()+DEPTH.step,ArrowRight:aim()+DEPTH.step,ArrowDown:aim()-DEPTH.step,ArrowLeft:aim()-DEPTH.step,Home:0,End:DEPTH.max}[event.key];
    if(to!==undefined){event.preventDefault();setTilt(to,true)}
  },{signal});
  // Search opens from its icon; the fit button shows only once the reader has left the whole view.
  const find=el('div','galaxy-find'),seek=icon(ICON.search,'ページ名で検索',()=>openFind(search.hidden));search.hidden=true;seek.setAttribute('aria-expanded','false');
  const openFind=open=>{search.hidden=!open;find.classList.toggle('open',open);seek.setAttribute('aria-expanded',String(open));if(open)search.focus();else results.hidden=true};
  find.append(seek,search);
  const fit=icon(ICON.fit,'全体に戻す',()=>{camera=frameView();draw()},'galaxy-fit'),zooms=el('div','galaxy-zoom'),pad=el('div','galaxy-pad');
  zooms.append(icon(ICON.plus,'拡大',()=>zoom(1.25)),icon(ICON.minus,'縮小',()=>zoom(.8)));pad.append(dial,zooms,fit);
  const full=button('',()=>{},'galaxy-icon galaxy-full'),expanded=el('dialog','galaxy-expanded');expanded.setAttribute('aria-label','銀河の全画面表示');
  const legend=el('dl','galaxy-legend');legend.hidden=true;legend.setAttribute('aria-label','凡例');
  // Only one of the legend and the opened sheet is shown, so that on a narrow screen neither covers the other.
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&sheetOpen){sheetOpen=false;describe()}};
  const info=icon(ICON.info,'凡例',()=>showLegend(legend.hidden),'galaxy-info');info.setAttribute('aria-expanded','false');
  // Escape closes the legend, not the full screen around it.
  info.addEventListener('keydown',event=>{if(event.key==='Escape'&&!legend.hidden){event.stopPropagation();event.preventDefault();showLegend(false)}},{signal});
  const stage=el('div','galaxy-stage');stage.append(canvas,find,results,info,full,legend,pad,time);
  const viewBar=el('div','galaxy-view'),viewText=el('p');viewText.setAttribute('aria-live','polite');viewBar.hidden=true;
  viewBar.append(viewText,button('銀河に戻る',()=>observe(-1)));
  map.append(viewBar,stage);workspace.append(map,detail);
  const SEIZA_KEY='星座は、一つの星に立って見た同じ星々です。方向は銀河でその星が見える向き、観測点からの距離がリンクの数で、遠いほど間隔が詰まります。星の立つところに淡い弧があり、星を選ぶとその星の弧が光って、リンクの数が出ます。時間を動かすと、星は観測点のまわりを弧に沿って回り、リンクが増えて道が短くなった日に内側の弧へ移ります。弧の尾は、この'+ORBIT.trail+'日に星が通ってきた道です。回るのは、リンクの引き合いで銀河での位置が変わるからで、配置の計算の結果です。書いた日より後に手が入ったページは、光が弧に沿って平たくなり、日がたってから手が入ったページほど平たくなります。観測点が光源で、リンクが近い星ほど明るくなります。明るい線は観測点からの最短の道で、近い道ほど太く、金の輪はリンクのない、題名が似た星です。観測点を変えると、星もリンクも同じまま形が変わります。星座も銀河と同じに傾けられます。奥行きはページの古さで、正面では隣に並ぶ星が、傾けると書いた時期の違いだけ離れ、正面に戻すと形がそろいます。';
  const GALAXY_KEY='光はページ、線はページ間のリンク。線の多いページほど明るく、その日いちばん明るい五つに光条が付きます。淡い光の輪をまとう光条は、ほかの銀河と一緒に合流してきたページです。暗い部分は、まだ結ばれていないページです。リンクで結ばれたページの集まりを銀河と呼び、線が最も多いページの名で呼びます。位置はリンクの引き合いから決まり、日ごとに前日の位置から動きます。銀河が合流した日は、入ってきた星が前日の位置から光の筋を引きます。奥行きはページの古さで、奥ほど古く、手前ほど新しいページです。深く傾けると銀河を横から見た姿になり、厚みが時間で、上ほど古いページです。右下の楕円を上下にドラッグするか、Shiftを押しながらの上下ドラッグで傾きを変えられます。下の光の帯は時間です。ページが多く生まれた日ほど明るく、銀河が合流した日に小さな光が灯ります。線は、そのリンクを含む行が書かれた日に現れます。削除されたページとリンクは過去にも現れません。';
  const key=el('p','galaxy-key',GALAXY_KEY);

  let epoch=lastEpoch(model),sky=skyAt(model,epoch),selected=-1,observer=-1,seen=null;
  // 星座 in time: the figure of every day for the observer, and where each star stands at the time drawn (angle, distance, how far it has appeared).
  let orbit=null,turnNow=new Float32Array(0),farNow=new Float32Array(0),shownNow=new Float32Array(0);
  // The stream shown on the field: a body of the lineage, and which stars of the day belong to it.
  let sheetFor=-1,sheetOpen=false;
  let stream=-1,marked=null,bright=brightest(sky),arrived=arrivals(model,sky);
  const mark=()=>{marked=stream<0?null:Uint8Array.from({length:sky.stars},(_,i)=>Number(streamOf(model,sky,i)===stream))};
  const target=()=>seen?seen.positions:model.frames[epoch];
  let width=0,height=0,ratio=1,camera=null,frame=0,timer=0,playing=false;
  let positions=Float32Array.from(model.frames[epoch]),origin=positions,started=0,moving=false;
  // Time runs between the days too: `clock` is the day and the part of the next that is shown, `part` how far
  // the day drawn (`epoch`) has come in. A glide carries `clock` to a whole day; playing carries it on evenly.
  let clock=epoch,part=1,earlier=epoch?skyAt(model,epoch-1):null,was=earlier?brightest(earlier):[];
  let gliding=false,glideFrom=clock,glideTo=clock,glideStarted=0,glideMs=0,ticked=0;
  const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');
  // The field leans back a little, so the galaxy shows the depth of its history; 星座 is seen flat.
  const depth=depths(model),ownDepth=ownDepths(model);let tilt=DEPTH.initial,leanFrom=tilt,leanTo=tilt,leanStarted=0,leaning=false,seenAt=null;
  const lean=()=>tilt;let seenDepth=null;
  // On a wide screen the chosen star's sheet lies at the right of the field; 星座, which always has its observer chosen, is fitted in the room it leaves.
  const SHEET_ROOM=400,wide=view.matchMedia('(min-width:701px)'),sheetBeside=()=>wide.matches&&width>2*SHEET_ROOM;
  // What the field is leaning about, and the depth of each star in it: the galaxy about its middle, 星座 about its observer.
  const pivot=()=>seen?seen.centre:undefined,deep=()=>seen?seenDepth:depth,span=()=>seen?DEPTH.thickness*2*seen.radius:undefined;
  const where=index=>placer(tilt,model.width,model.height,pivot())(positions[2*index],positions[2*index+1],deep()[index]);
  // The whole view leaves the time control clear, so the field is fitted above it.
  let below=0;
  const frameView=()=>{const clear=Math.max(160,height-below);return seen?leanView(model,tilt,sheetBeside()?width-SHEET_ROOM:width,clear,40,seen):leanView(model,tilt,width,clear)};
  const atHome=()=>{if(!camera||!width)return false;const home=frameView();return Math.abs(camera.scale-home.scale)<1e-3&&Math.abs(camera.x-home.x)<1&&Math.abs(camera.y-home.y)<1};
  // A whole view stays the whole view while the field leans: it is fitted again at each angle.
  let follow=null;
  // The galaxy opens from inside: wider than the frame, centred on the middle of its linked pages as they stand.
  const opening=()=>{
    const clear=Math.max(160,height-below),last=lastEpoch(model),at=model.frames[last],linked=skyAt(model,last).near,place=placer(tilt,model.width,model.height);
    let sx=0,sy=0,count=0;
    for(let i=0;2*i<at.length;i++)if(linked[i]?.length){const [x,y]=place(at[2*i],at[2*i+1],depth[i]);sx+=x;sy+=y;count++}
    return openView(model,tilt,width,clear,count?[sx/count,sy/count]:undefined);
  };
  const atOpen=()=>{if(!camera||!width||seen)return false;const open=opening();return Math.abs(camera.scale-open.scale)<1e-3&&Math.abs(camera.x-open.x)<1&&Math.abs(camera.y-open.y)<1};
  const hold=()=>{if(follow)camera=follow==='open'?opening():frameView()};

  function draw(){
    frame=0;if(!width||!height||!camera)return;
    if(gliding){
      const progress=Math.min(1,(view.performance.now()-glideStarted)/glideMs),eased=progress*progress*(3-2*progress);
      if(progress>=1)gliding=false;
      setTime(progress>=1?glideTo:glideFrom+(glideTo-glideFrom)*eased);
      if(gliding&&!frame)frame=view.requestAnimationFrame(draw);
    }else if(playing&&!timer){
      // Playing runs evenly through the days, without a halt on each.
      const now=view.performance.now(),passed=Math.min(100,now-ticked);ticked=now;
      setTime(clock+passed/GALAXY_MOTION.stepMs);
      if(clock>=lastEpoch(model))stop();else if(!frame)frame=view.requestAnimationFrame(draw);
    }
    if(!moving&&!seen)positions=placesAt(model,epoch,part,positions);
    if(seen){
      // Partway into a day the stars of 星座 are on their way round the observer; the title candidates stand where they stand on the day.
      const count=sky.stars,to=seen.positions;
      if(turnNow.length!==count){turnNow=new Float32Array(count);farNow=new Float32Array(count);shownNow=new Float32Array(count)}
      if(!moving&&positions.length!==to.length)positions=new Float32Array(to.length);
      for(let i=0;i<count;i++){
        const at=orbitAt(orbit,i,epoch,part);
        turnNow[i]=at?at[0]:NaN;farNow[i]=at?at[1]:NaN;shownNow[i]=at?at[2]:1;
        if(moving)continue;
        positions[2*i]=at?seen.centre[0]+at[1]*Math.cos(at[0]):to[2*i];positions[2*i+1]=at?seen.centre[1]+at[1]*Math.sin(at[0]):to[2*i+1];
      }
      seenDepth=constellationDepths(model,ownDepth,{radius:reachAt(model,orbit,epoch,part)},observer);
    }
    if(moving){
      const progress=(view.performance.now()-started)/GALAXY_MOTION.tweenMs;
      positions=tween(origin,target(),progress,positions.length===target().length?positions:undefined);
      if(progress>=1)moving=false;else if(!frame)frame=view.requestAnimationFrame(draw);
    }
    if(leaning){
      const progress=Math.min(1,(view.performance.now()-leanStarted)/GALAXY_MOTION.leanMs),eased=progress*(2-progress);
      tilt=leanFrom+(leanTo-leanFrom)*eased;hold();
      if(progress>=1)leaning=false;else if(!frame)frame=view.requestAnimationFrame(draw);
    }
    fit.hidden=atHome();
    seenAt=project(positions,deep(),tilt,model.width,model.height,seenAt,pivot(),span());
    const {place,size,far}=seenAt,spot=placer(tilt,model.width,model.height,pivot()),thin=crowding(tilt);
    const g=context,{scale,x:ox,y:oy}=camera,X=i=>place[2*i]*scale+ox,Y=i=>place[2*i+1]*scale+oy;
    g.setTransform(ratio,0,0,ratio,0,0);g.fillStyle=COLOR.field;g.fillRect(0,0,width,height);
    const stroke=(from,to,color,alpha,lineWidth,keep)=>{
      g.globalAlpha=alpha;g.strokeStyle=color;g.lineWidth=lineWidth;g.beginPath();
      for(let i=from;i<to;i++){const line=model.lines[i];if(keep&&!keep(line))continue;g.moveTo(X(line.a),Y(line.a));g.lineTo(X(line.b),Y(line.b))}
      g.stroke();
    };
    // Lines of earlier days, then the lines that appeared on the day shown, then those of the chosen star.
    // Partway into a day: how far a star born on it has appeared, and the lines a star holds on the way from the day before.
    const olderStars=sky.stars-sky.newStars,born=i=>part<1&&i>=olderStars?appeared(i-olderStars,sky.newStars,part):1;
    const linesOf=i=>{const now=sky.near[i].length;if(part>=1)return now;const then=earlier&&i<earlier.stars?earlier.near[i].length:0;return then+(now-then)*part};
    const older=sky.lines-sky.newLines,shown=line=>positions[2*line.a]===positions[2*line.a]&&positions[2*line.b]===positions[2*line.b];
    if(seen){
      // Distance is a faint arc only where a star stands on it: a full circle through empty sky has no
      // datum and reads as a target. Arcs of neighbours run together, so a layer of stars reads as one sweep.
      // The arc leans with the field and lies at its star's own depth, so it stays under its star; arcs of
      // one ring that were written at different times come apart as the field leans, and close again face-on.
      const point=(turn,distance,i)=>{const [x,y]=spot(seen.centre[0]+distance*Math.cos(turn),seen.centre[1]+distance*Math.sin(turn),seenDepth[i]);return [x*scale+ox,y*scale+oy]};
      const arc=(i,reach,alpha,lineWidth)=>{
        const radius=farNow[i],angle=turnNow[i],half=Math.min(Math.PI,reach/(radius*scale)),steps=Math.max(2,Math.ceil(half*radius*scale/5));
        g.globalAlpha=alpha;g.lineWidth=lineWidth;g.beginPath();
        for(let k=0;k<=steps;k++)g.lineTo(...point(angle-half+2*half*k/steps,radius,i));
        g.stroke();
      };
      g.strokeStyle=COLOR.ink;g.lineCap='round';
      // 公転: behind each star lies the way it came round the observer in the last days, brightest at the star and
      // fading into the past; a star that did not move has only the short arc it stands on. While the figure is
      // being entered (the stars are on their way from the galaxy) the ways wait.
      // Seen small the ways lie close together and would pile into a haze, so they thin with the scale.
      const small=Math.min(1,Math.pow(scale/.45,1.3));
      for(let i=0;i<sky.stars&&!moving;i++){
        if(!(seen.hops[i]>0)||!(turnNow[i]===turnNow[i]))continue;
        arc(i,SEIZA_STAND[0],SEIZA_STAND[1]*shownNow[i],1);
        let turn=turnNow[i],distance=farNow[i],time=clock;
        for(let day=Math.ceil(clock)-1;day>=0;day--){
          const before=orbit.angle[day][i];if(!(before===before))break;
          const far=orbit.radius[day][i],old=clock-(time+day)/2;if(old>=ORBIT.trail)break;
          const length=Math.hypot((turn-before)*(far+distance)/2,distance-far)*scale;
          if(length>.6){
            const steps=Math.max(1,Math.ceil(length/6)),light=SEIZA_WAY_LIGHT*Math.pow(1-old/ORBIT.trail,1.6)*small;g.beginPath();
            for(let k=0;k<=steps;k++){const f=k/steps;g.lineTo(...point(before+(turn-before)*f,far+(distance-far)*f,i))}
            for(const [lineWidth,share] of SEIZA_WAY){g.lineWidth=Math.max(.7,lineWidth*small);g.globalAlpha=light*share;g.stroke()}
          }
          turn=before;distance=far;time=day;
        }
      }
      // The chosen star's distance is a band of light on its own stretch of arc; the number is written beside it.
      if(selected>=0&&selected<sky.stars&&seen.hops[selected]>0&&turnNow[selected]===turnNow[selected])for(const [lineWidth,alpha] of [[12,.05],[6,.09],[1.5,.34]])arc(selected,96,alpha,lineWidth);
      g.lineCap='butt';
      const way=line=>seen.parent[line.a]===line.b||seen.parent[line.b]===line.a;
      // Near ways are drawn heavier than far ones, so the figure reads outwards from the observer.
      const far=line=>Math.max(seen.hops[line.a],seen.hops[line.b])>2;
      // A line to a star the links reach only on the day drawn appears with that star.
      const arriving=line=>shownNow[line.a]<1||shownNow[line.b]<1,settled=line=>shown(line)&&!arriving(line);
      stroke(0,sky.lines,COLOR.muted,.4,1,line=>settled(line)&&!way(line));
      stroke(0,sky.lines,COLOR.ink,.5,1,line=>settled(line)&&way(line)&&far(line));stroke(0,sky.lines,COLOR.ink,.95,1.7,line=>settled(line)&&way(line)&&!far(line));
      if(part<1)stroke(0,sky.lines,COLOR.ink,.5*part,1,line=>shown(line)&&arriving(line)&&way(line));
    }else if(part<1){
      // Partway into a day its lines appear in the order they were made, and those of the day before settle from ink to grey.
      stroke(0,older,COLOR.muted,.24*thin,.8);
      if(earlier)stroke(earlier.lines-earlier.newLines,older,COLOR.ink,.65*(1-part),1.2);
      g.strokeStyle=COLOR.ink;g.lineWidth=1.2;
      for(let i=older;i<sky.lines;i++){
        const line=model.lines[i],alpha=.65*appeared(i-older,sky.newLines,part)*Math.min(born(line.a),born(line.b));if(!alpha)continue;
        g.globalAlpha=alpha;g.beginPath();g.moveTo(X(line.a),Y(line.a));g.lineTo(X(line.b),Y(line.b));g.stroke();
      }
    }else{stroke(0,older,COLOR.muted,.24*thin,.8);stroke(older,sky.lines,COLOR.ink,.65,1.2)}
    if(selected>=0&&selected<sky.stars)stroke(0,sky.lines,COLOR.ink,1,2,line=>shown(line)&&(line.a===selected||line.b===selected));
    // Seen from afar the stars are drawn smaller, so that the lines between them stay visible.
    const near=Math.max(.4,Math.min(1,scale*1.5));
    // Light adds up where stars stand close, which gives a galaxy its body; the dark between is kept.
    const glow=(x,y,lum,big=1,soft=0,fade=1)=>{
      g.globalCompositeOperation='lighter';
      // Seen from very far the halos would pile up into white, so they shrink and fade with the scale.
      const farness=Math.min(1,Math.max(.5,scale/.3));
      let r=Math.max((16+lum*6)*farness,(34+lum*16)*scale)*big;g.globalAlpha=Math.min(1,.017+lum*.0075)*(scale<.5?Math.min(1.25,scale/.3):1)*thin*fade;g.drawImage(HALO,x-r,y-r,2*r,2*r);
      // A far star has the same light spread over a softer core.
      r=Math.max(3,(5+lum*4.5)*scale)*big*(1+soft*.8);g.globalAlpha=Math.min(1,.42+lum*.085)/(1+soft*1.3)*fade;g.drawImage(CORE,x-r,y-r,2*r,2*r);
      g.globalCompositeOperation='source-over';
    };
    // A streak of light from where a star stood to where it stands, bright at the head.
    const streak=(fromX,fromY,i,alpha)=>{
      const x=X(i),y=Y(i);if(!(x===x&&fromX===fromX)||Math.hypot(x-fromX,y-fromY)<2)return;
      const fade=g.createLinearGradient(fromX,fromY,x,y);fade.addColorStop(0,'rgba(241,238,229,0)');fade.addColorStop(1,'rgba(241,238,229,'+alpha+')');
      g.globalAlpha=1;g.strokeStyle=fade;g.lineWidth=1.4;g.beginPath();g.moveTo(fromX,fromY);g.lineTo(x,y);g.stroke();
    };
    const spikes=(x,y,lines,alpha=1)=>{
      const reach=Math.max(14,(10+lines*3.2)*1.6*Math.max(.5,Math.min(1.4,scale)));
      g.globalAlpha=alpha;g.lineWidth=1.1;
      for(const [dx,dy] of [[1,0],[0,1]]){
        const ray=g.createLinearGradient(x-dx*reach,y-dy*reach,x+dx*reach,y+dy*reach);
        ray.addColorStop(0,'rgba(241,238,229,0)');ray.addColorStop(.5,'rgba(241,238,229,.7)');ray.addColorStop(1,'rgba(241,238,229,0)');
        g.strokeStyle=ray;g.beginPath();g.moveTo(x-dx*reach,y-dy*reach);g.lineTo(x+dx*reach,y+dy*reach);g.stroke();
      }
    };
    if(!seen&&epoch>0){
      // The stars whose galaxy joined on the day shown come in from where they stood the day before.
      const before=model.frames[epoch-1];
      for(const i of arrived){const [x,y]=spot(before[2*i],before[2*i+1],depth[i]);streak(x*scale+ox,y*scale+oy,i,.5)}
    }
    for(let i=0;i<sky.stars;i++){
      const x=X(i),y=Y(i);if(!(x>=-60&&y>=-60&&x<=width+60&&y<=height+60))continue;
      if(seen&&seen.hops[i]<0){
        // A candidate is a hollow gold ring: shape as well as colour (VDS-COL-003).
        g.globalAlpha=1;g.strokeStyle=COLOR.candidate;g.lineWidth=1.5;g.beginPath();g.arc(x,y,4.5,0,6.2832);g.stroke();continue;
      }
      if(seen){
        // The observer is the source of light: a star is brighter the fewer links away it stands.
        const lum=i===observer?4.6:Math.max(.5,3.4-(seen.hops[i]-1)*.55),fade=shownNow[i],flat=flattening(model.stars[i].turned);
        const r=i===observer?3:Math.max(1,(2.6-seen.hops[i]*.4)*Math.max(.6,near)),dot=i===selected?Math.max(r,3):r;
        if(flat>1){
          // 自転: a page its writer came back to turns on itself, and its light is flattened along its arc
          // (the observer's, across the screen), as a fast-turning star's is. The same light, in another shape.
          const wide=Math.sqrt(flat),lies=i===observer?0:Math.atan2(y-Y(observer),x-X(observer))+Math.PI/2;
          g.save();g.translate(x,y);g.rotate(lies);g.scale(wide,1/wide);glow(0,0,lum,size[i],0,fade);
          g.globalAlpha=fade;g.fillStyle=COLOR.ink;g.beginPath();g.arc(0,0,dot,0,6.2832);g.fill();g.restore();continue;
        }
        glow(x,y,lum,size[i],0,fade);
        g.globalAlpha=fade;g.fillStyle=COLOR.ink;g.beginPath();g.arc(x,y,dot,0,6.2832);g.fill();continue;
      }
      const degree=linesOf(i),fade=born(i);if(!fade)continue;
      if(!degree){g.globalAlpha=.5*fade;g.fillStyle=COLOR.muted;g.beginPath();g.arc(x,y,i===selected?3:Math.max(.7,1.1*near),0,6.2832);g.fill();continue}
      glow(x,y,luminosity(degree),size[i],far[i],fade);
      const r=Math.max(.9,Math.min(3,1+Math.sqrt(degree)*.45)*near)*size[i]*(1-far[i]*.3);
      g.globalAlpha=(1-far[i]*.45)*fade;g.fillStyle=COLOR.ink;g.beginPath();g.arc(x,y,i===selected?Math.max(r,3):r,0,6.2832);g.fill();
    }
    // Spikes mark the few brightest stars of the day, or the observer; a band of light, a bright star that came from outside.
    if(seen){if(X(observer)===X(observer))spikes(X(observer),Y(observer),12)}
    else{
      // Partway into a day the spikes pass from the brightest of the day before to those of the day.
      if(part<1)for(const i of was)if(!bright.includes(i)&&X(i)===X(i))spikes(X(i),Y(i),linesOf(i),1-part);
      for(const i of bright){
      const x=X(i),y=Y(i),rise=part<1&&!was.includes(i)?part:1;if(!(x===x))continue;
      spikes(x,y,linesOf(i),rise);
      if(fromOutside(model,sky,i)){
        // A soft band of light, not a drawn ring: nearly unseen from afar, it rises as the reader comes near.
        const reach=Math.max(9,22*near),band=g.createRadialGradient(x,y,reach*.45,x,y,reach);
        band.addColorStop(0,'rgba(241,238,229,0)');band.addColorStop(.6,'rgba(241,238,229,.2)');band.addColorStop(1,'rgba(241,238,229,0)');
        g.globalAlpha=rise;g.fillStyle=band;g.beginPath();g.arc(x,y,reach,0,6.2832);g.fill();
      }
      }
    }
    if(marked){
      // The stars of the chosen stream carry a ring, and the lines among them are ink: shape, not colour alone.
      stroke(0,sky.lines,COLOR.ink,.95,1.6,line=>shown(line)&&marked[line.a]&&marked[line.b]);
      const joined=joinedEpoch(model,stream),before=joined!==null&&joined>0&&joined<=epoch&&joined!==epoch&&!seen?model.frames[joined-1]:null;
      if(before)for(let i=0;2*i<before.length&&i<sky.stars;i++)if(marked[i]){const [x,y]=spot(before[2*i],before[2*i+1],depth[i]);streak(x*scale+ox,y*scale+oy,i,.35)}
      g.globalAlpha=1;g.strokeStyle=COLOR.ink;g.lineWidth=1;
      for(let i=0;i<sky.stars;i++){
        if(!marked[i])continue;
        const x=X(i),y=Y(i);if(!(x>=-8&&y>=-8&&x<=width+8&&y<=height+8))continue;
        g.beginPath();g.arc(x,y,Math.max(3.2,5*near),0,6.2832);g.stroke();
      }
    }
    g.globalAlpha=1;g.font='12px system-ui, sans-serif';g.textBaseline='middle';
    // The larger galaxies carry their name beside their centre, largest first; a name that would
    // cover another, or leave the field, is not drawn.
    g.fillStyle=COLOR.muted;const taken=[];
    // The chosen star's title is drawn last and over the rest, so its place is kept free of other names.
    const held=selected>=0&&selected<sky.stars&&X(selected)===X(selected);
    if(held){g.font='600 13px system-ui, sans-serif';taken.push({left:X(selected)+13,top:Y(selected),w:g.measureText(model.stars[selected].title).width});g.font='12px system-ui, sans-serif'}
    if(seen){
      // The observer and, while they are few, the stars one link away carry their titles, nearest first;
      // a long title is cut short, so that it does not reach back over the middle of the figure.
      const named=[observer,...(sky.near[observer].length<=LABELLED_NEIGHBOURS?sky.near[observer]:[]),...seen.similar].filter(i=>i!==selected);
      for(const i of named){
        const title=model.stars[i].title,text=title.length>TITLE_LENGTH?title.slice(0,TITLE_LENGTH)+'…':title,w=g.measureText(text).width,left=Math.min(X(i)+9,width-w-6),top=Y(i)-11;
        if(left<4||top<10||top>height-10||taken.some(box=>left<box.left+box.w+8&&box.left<left+w+8&&Math.abs(top-box.top)<16))continue;
        taken.push({left,top,w});
        g.globalAlpha=.78;g.fillStyle=COLOR.field;g.fillRect(left-3,top-9,w+6,18);g.globalAlpha=1;g.fillStyle=i===observer?COLOR.ink:COLOR.muted;g.fillText(text,left,top);
      }
    }
    for(const galaxy of seen?[]:sky.galaxies.slice(0,near<.75?FAR_NAMED_GALAXIES:NAMED_GALAXIES)){
      if(galaxy.members.length<NAMED_MIN_STARS||galaxy.hub===selected)continue;
      const text=model.stars[galaxy.hub].title+' · '+galaxy.members.length,w=g.measureText(text).width;
      const left=Math.min(X(galaxy.hub)+8,width-w-6),top=Y(galaxy.hub)-10;
      if(left<4||top<10||top>height-10||taken.some(box=>left<box.left+box.w+8&&box.left<left+w+8&&Math.abs(top-box.top)<16))continue;
      taken.push({left,top,w});
      g.globalAlpha=.78;g.fillStyle=COLOR.field;g.fillRect(left-3,top-9,w+6,18);g.globalAlpha=1;g.fillStyle=COLOR.muted;g.fillText(text,left,top);
    }
    if(selected>=0&&selected<sky.stars&&X(selected)===X(selected)){
      const x=X(selected),y=Y(selected);
      g.strokeStyle=COLOR.ink;g.lineWidth=1.5;g.beginPath();g.arc(x,y,8,0,6.2832);g.stroke();
      g.fillStyle=COLOR.ink;g.font='600 13px system-ui, sans-serif';g.fillText(model.stars[selected].title,x+13,y);
      if(seen&&seen.hops[selected]>0){g.fillStyle=COLOR.muted;g.font='12px system-ui, sans-serif';g.fillText('リンク'+seen.hops[selected]+'つ',x+13,y+17)}
    }
  }
  const drawSoon=()=>{if(!frame)frame=view.requestAnimationFrame(draw)};
  function zoom(factor,x=width/2,y=height/2){if(camera){camera=zoomView(camera,factor,x,y);drawSoon()}}

  function link(star){
    const a=el('a','',star.title+(star.reviewed?'':' ↗'));
    if(star.reviewed)a.href='#shidoku/'+star.id;else{a.href=sourceURL(star.title);a.target='_blank';a.rel='noopener'}
    return a;
  }
  // On a narrow page the sheet is under the field: standing on a star from there brings the field back into view, below the tabs.
  const showField=()=>{const box=stage.getBoundingClientRect();if(box.top<0||box.bottom>view.innerHeight)stage.scrollIntoView({block:'start',behavior:reduced.matches?'auto':'smooth'})};
  function describe(){
    // On a narrow screen in full screen the sheet opens small (title and links) and is opened by its button.
    if(selected!==sheetFor){sheetFor=selected;sheetOpen=false}
    detail.classList.toggle('empty',selected<0);detail.classList.toggle('open',sheetOpen);
    if(selected<0){detail.replaceChildren(el('small','','星を選ぶか、ページ名を検索してください。'));return}
    const star=model.stars[selected],heading=el('h3');heading.append(link(star));
    const facts=describeStar(model,sky,selected);
    if(!facts){detail.replaceChildren(heading,el('small','',dayLabel(sky.day)+'にはまだ現れていません。現れた日は'+dayLabel(model.days[star.epoch])+'です。'));return}
    const parts=[heading,el('small','',(facts.neighbours.length?facts.neighbours.length+'個の星と接続':'どの星とも結ばれていない')+' · 現れた日 '+facts.born)];
    if(seen&&star.turned)parts.push(el('p','','書いて'+star.turned+'日後に手が入ったページ'));
    if(seen&&selected!==observer)parts.push(el('p','',seen.hops[selected]>0?'観測点「'+model.stars[observer].title+'」からリンク'+seen.hops[selected]+'つ':
      seen.similar.includes(selected)?'観測点とリンクはなく、題名が似ている星':'観測点「'+model.stars[observer].title+'」からはリンクをたどっても届かない星'));
    if(selected!==observer)parts.push(button('この星から見る',()=>{observe(selected);showField()},'galaxy-stand'));
    if(facts.galaxy)parts.push(el('p','',facts.galaxy.isHub?'銀河「'+facts.galaxy.name+'」でいちばん明るい核（'+facts.galaxy.stars+'個の星）':'銀河「'+facts.galaxy.name+'」の星（'+facts.galaxy.stars+'個の星）'));
    if(star.excerpt)parts.push(el('p','galaxy-excerpt',star.excerpt));
    if(facts.galaxy){
      // 銀河の成り立ち: the galaxy's own body and the galaxies it took in; one can be shown on the field.
      const streams=streamsAt(model,sky,sky.group[selected]),mine=streamOf(model,sky,selected),own=streams.find(entry=>entry.body===mine);
      if(streams.length>1){
        parts.push(el('p','',own.own?'この銀河の本体に加わった星':dayLabel(own.joined)+'に合流した銀河「'+own.name+'」から来た星'));
        const list=el('ul','galaxy-streams');
        for(const entry of streams.slice(0,LISTED_STREAMS)){
          const item=el('li'),choice=button(entry.own?'本体　'+entry.stars+'個の星':'「'+entry.name+'」　'+entry.stars+'個の星',()=>{stream=stream===entry.body?-1:entry.body;mark();describe();drawSoon()});
          choice.setAttribute('aria-pressed',String(stream===entry.body));
          choice.append(el('small','',entry.own?'合流した銀河を除いた、この銀河そのもの':dayLabel(entry.joined)+'に合流'));
          item.append(choice);list.append(item);
        }
        if(streams.length>LISTED_STREAMS)list.append(el('li','','ほか'+(streams.length-LISTED_STREAMS)+'件'));
        parts.push(el('h4','','この銀河の成り立ち'),el('small','','選ぶと、その出身の星に輪が付きます。'),list);
      }
    }
    if(facts.neighbours.length){
      const list=el('ul','galaxy-near');list.setAttribute('aria-label','つながる星');
      for(const next of facts.neighbours){const item=el('li');item.append(button(next.title,()=>choose(next.index,true)));list.append(item)}
      parts.push(list);
    }
    const more=button('',()=>{sheetOpen=!sheetOpen;if(sheetOpen)showLegend(false);describe();detail.querySelector('.galaxy-more')?.focus()},'galaxy-more'),label=sheetOpen?'説明を閉じる':'説明を開く';
    more.innerHTML=drawn(sheetOpen?'<path d="M6 9l6 6 6-6"/>':'<path d="M6 15l6-6 6 6"/>');more.title=label;more.setAttribute('aria-label',label);more.setAttribute('aria-expanded',String(sheetOpen));
    const close=button('',()=>{choose(-1,false);canvas.focus()},'galaxy-close');close.innerHTML=drawn('<path d="M7 7l10 10M17 7L7 17"/>');close.title='選んだ星を閉じる';close.setAttribute('aria-label','選んだ星を閉じる');
    detail.replaceChildren(...parts,more,close);
  }
  // Standing on a star (or, with -1, back outside the galaxy): the same stars take other places.
  function look(){
    seen=observer>=0?constellationFrom(model,sky,observer,model.frames[epoch]):null;seenDepth=seen?constellationDepths(model,ownDepth,seen,observer):null;
    orbit=seen?orbit?.observer===observer?orbit:orbits(model,observer):null;
    viewBar.hidden=observer<0;
    // In full screen the chosen star's sheet stands below the bar that names the observer.
    wrap.style.setProperty('--over',(viewBar.hidden?0:viewBar.offsetHeight)+'px');key.textContent=observer<0?GALAXY_KEY:SEIZA_KEY;
    legend.replaceChildren(...(seen?SEIZA_LEGEND:GALAXY_LEGEND).flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
    if(observer>=0)viewText.textContent=seen?'観測点「'+model.stars[observer].title+'」から見た星座　届く星 '+seen.reach+(seen.rings?' · 最も遠い星までリンク'+seen.rings+'つ':'')+(seen.similar.length?' · 題名が似た星 '+seen.similar.length:'')
      :'観測点「'+model.stars[observer].title+'」は'+dayLabel(sky.day)+'にはまだ現れていません。銀河を表示しています。';
  }
  function move(animate){
    origin=Float32Array.from(positions);moving=animate&&!reduced.matches;started=view.performance.now();
    if(!moving)positions=Float32Array.from(target());
  }
  function observe(index){
    // Stepping into or out of 星座 lets the day drawn come in whole, so that the stars cross between the two figures from a whole day.
    const went=playing;playing=false;view.clearTimeout(timer);timer=0;gliding=false;
    if(part<1){clock=epoch;part=1;showTime()}
    observer=index;if(index>=0)selected=index;
    look();move(true);
    if(width)camera=frameView();
    describe();drawSoon();
    if(went)start();
  }
  function choose(index,centre){
    selected=index;
    if(centre&&index>=0&&index<sky.stars&&camera&&positions[2*index]===positions[2*index]){
      const scale=Math.max(camera.scale,Math.min(1.2,camera.fit*3));
      // The star is brought to the middle of the field that the sheet leaves free.
      const [x,y]=where(index),free=sheetBeside()?width-SHEET_ROOM:width;
      camera={...camera,scale,x:free/2-x*scale,y:height/2-y*scale};
    }
    describe();
    // The sheet lies on the field: a chosen star that would stand under it is brought out beside it.
    if(index>=0&&index<sky.stars&&camera&&positions[2*index]===positions[2*index]&&view.getComputedStyle(detail).position==='absolute'){
      const [x,y]=where(index);
      const sheet=detail.getBoundingClientRect(),field=canvas.getBoundingClientRect(),sx=x*camera.scale+camera.x+field.left,sy=y*camera.scale+camera.y+field.top;
      if(sx>sheet.left-28&&sx<sheet.right+28&&sy>sheet.top-28&&sy<sheet.bottom+28&&sheet.left-field.left>120)camera={...camera,x:camera.x-(sx-(sheet.left-28))};
    }
    drawSoon();
  }
  // The day drawn changes: what is said of the day follows it.
  function enter(day){
    const had=Boolean(seen);epoch=day;sky=skyAt(model,epoch);bright=brightest(sky);arrived=arrivals(model,sky);
    earlier=epoch?skyAt(model,epoch-1):null;was=earlier?brightest(earlier):[];mark();look();
    if(had!==Boolean(seen)&&width)camera=frameView();
    if(!results.hidden)listMatches();
    describe();
  }
  // Any time between the first day and the last, as the hand or the play brings it.
  function setTime(next){
    const moment=momentAt(model,next);clock=moment.at;part=moment.part;
    if(moment.epoch!==epoch)enter(moment.epoch);
    showTime();drawSoon();
  }
  const smooth=()=>!reduced.matches;
  // To a whole day: gliding through the days between; where motion is reduced, at once.
  function setEpoch(next,animate){
    const day=clampEpoch(model,next);
    if(animate&&smooth()){
      if(day===clock){gliding=false;return}
      moving=false;glideFrom=clock;glideTo=day;glideStarted=view.performance.now();
      glideMs=Math.min(GALAXY_MOTION.glideMost,GALAXY_MOTION.glideMs*Math.max(.4,Math.sqrt(Math.abs(day-clock))));gliding=true;drawSoon();return;
    }
    gliding=false;if(day===epoch&&part===1)return;
    const same=day===epoch;clock=day;part=1;if(!same)enter(day);move(animate);showTime();drawSoon();
  }
  function showTime(){
    slider.value=String(clock);shown.textContent=dayLabel(sky.day);slider.setAttribute('aria-valuetext',dayLabel(sky.day)+'、'+told(epoch));
    track.style.setProperty('--at',along(clock)+'%');joins.forEach((node,day)=>node?.classList.toggle('ahead',day>clock));
    total.textContent=summary(sky);canvas.setAttribute('aria-label',summary(sky)+'。星は検索から選べます。');
  }
  const showPlay=()=>{play.innerHTML=drawn(playing?ICON.pause:ICON.play);const label=playing?'停止':'再生';play.title=label;play.setAttribute('aria-label',label);play.setAttribute('aria-pressed',String(playing))};
  // Stopping partway into a day lets that day come in.
  function stop(){const was=playing;playing=false;view.clearTimeout(timer);timer=0;showPlay();if(was&&part<1)setEpoch(epoch,true)}
  function start(){
    gliding=false;if(clock>=lastEpoch(model))setEpoch(0,false);
    playing=true;showPlay();
    if(smooth()){ticked=view.performance.now();drawSoon();return}
    // Where motion is reduced, the days are stepped.
    const step=()=>{if(!playing)return;if(epoch>=lastEpoch(model)){stop();return}setEpoch(epoch+1,true);timer=view.setTimeout(step,GALAXY_MOTION.stepMs)};
    timer=view.setTimeout(step,GALAXY_MOTION.stepMs);
  }
  // The hand moves time between the days as well; let go, it comes to rest on the nearest day.
  slider.addEventListener('input',()=>{stop();gliding=false;if(smooth())setTime(slider.value);else setEpoch(slider.value,false);tell(epoch)},{signal});
  slider.addEventListener('change',()=>{setEpoch(Math.round(clock),true)},{signal});
  // The keys step by whole days.
  slider.addEventListener('keydown',event=>{
    const from=gliding?glideTo:Math.round(clock),to={ArrowRight:from+1,ArrowUp:from+1,ArrowLeft:from-1,ArrowDown:from-1,PageUp:from+7,PageDown:from-7,Home:0,End:lastEpoch(model)}[event.key];
    if(to===undefined)return;
    event.preventDefault();stop();setEpoch(to,true);tell(clampEpoch(model,to));
  },{signal});
  // Pointing at a day names it; nothing is said only here (the chronicle below holds the same).
  slider.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse')return;const box=track.getBoundingClientRect();
    tell(clampEpoch(model,Math.round((event.clientX-box.left)/Math.max(1,box.width)*last)));
  },{signal});
  for(const type of ['pointerleave','blur'])slider.addEventListener(type,()=>{tip.hidden=true},{signal});

  function listMatches(){
    const {matches,more}=searchStars(model,sky,search.value);
    results.hidden=!search.value.trim();results.replaceChildren();
    for(const star of matches){const item=el('li');item.append(button(star.title,()=>{results.hidden=true;choose(star.index,true)}));results.append(item)}
    if(!matches.length)results.append(el('li','',dayLabel(sky.day)+'の時点で一致するページがありません。'));
    if(more)results.append(el('li','','ほか'+more+'件。ページ名を続けて入力してください。'));
  }
  search.addEventListener('input',listMatches,{signal});
  search.addEventListener('keydown',event=>{
    // Escape closes the search, not the full screen around it.
    if(event.key==='Escape'){event.stopPropagation();openFind(false);seek.focus()}
    if(event.key==='Enter'){const first=results.querySelector('button');if(first){event.preventDefault();first.click()}}
  },{signal});

  // Pointing: drag to move, two fingers to scale, a press without movement to choose.
  const pointers=new Map();let gesture=null;
  const at=event=>{const box=canvas.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]};
  const spread=()=>{const [p,q]=[...pointers.values()];return {d:Math.hypot(p[0]-q[0],p[1]-q[1])||1,x:(p[0]+q[0])/2,y:(p[1]+q[1])/2}};
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||!camera)return;
    const point=at(event);pointers.set(event.pointerId,point);canvas.setPointerCapture(event.pointerId);
    gesture=pointers.size===2?{pinch:spread(),moved:true}:{start:point,camera,moved:false,tilt:event.shiftKey?tilt:null};
    canvas.classList.add('dragging');
  },{signal});
  canvas.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId)||!gesture)return;
    const point=at(event);pointers.set(event.pointerId,point);
    if(pointers.size===2&&gesture.pinch){const now=spread();camera=zoomView(camera,now.d/gesture.pinch.d,now.x,now.y);gesture.pinch=now;drawSoon();return}
    if(pointers.size!==1||!gesture.start)return;
    const dx=point[0]-gesture.start[0],dy=point[1]-gesture.start[1];
    if(gesture.tilt!==null&&gesture.tilt!==undefined){if(gesture.moved||Math.abs(dy)>5){gesture.moved=true;setTilt(gesture.tilt+dy*.3,false)}return}
    if(gesture.moved||Math.hypot(dx,dy)>5){gesture.moved=true;camera={...camera,x:gesture.camera.x+dx,y:gesture.camera.y+dy};drawSoon()}
  },{signal});
  const release=event=>{
    if(!pointers.delete(event.pointerId))return;
    const done=gesture;if(!pointers.size){gesture=null;canvas.classList.remove('dragging')}else gesture={start:[...pointers.values()][0],camera,moved:true};
    if(event.type!=='pointerup'||!done||done.moved)return;
    const [x,y]=at(event);choose(nearestStar(seenAt?seenAt.place:positions,sky.stars,camera,x,y,event.pointerType==='touch'?22:13),false);
  };
  canvas.addEventListener('pointerup',release,{signal});canvas.addEventListener('pointercancel',release,{signal});
  canvas.addEventListener('dblclick',()=>{camera=frameView();drawSoon()},{signal});
  canvas.addEventListener('wheel',event=>{
    // On the page the wheel scrolls unless Ctrl or ⌘ is held; in full screen there is nothing to scroll.
    if(!event.ctrlKey&&!event.metaKey&&!screen?.isExpanded())return;
    event.preventDefault();zoom(event.deltaY<0?1.15:1/1.15,...at(event));
  },{passive:false,signal});

  // 銀河の変遷: what joined, what changed its centre and what began, newest first.
  const record=el('section','galaxy-chronicle');record.setAttribute('aria-label','銀河の変遷');
  const days=el('ol');record.append(el('h3','','銀河の変遷'),el('small','','銀河が合わさった日、いちばん明るい核が交代した日、新しい銀河が生まれた日。日付を選ぶと、その日の空に移ります。'),days);
  const listed=(items,say)=>{const lines=items.slice(0,LISTED).map(say);if(items.length>LISTED)lines.push('ほか'+(items.length-LISTED)+'件');return lines};
  for(const event of story){
    const item=el('li'),facts=el('ul');
    const add=(label,text)=>{const line=el('li');line.append(el('b','',label),' '+text);line.style.display='block';facts.append(line)};
    for(const text of listed(event.merged,m=>m.from.map(part=>'「'+part.name+'」（'+part.stars+'）').join('と')+'が合わさり、「'+m.into+'」（'+m.stars+'）になった'))add('合体',text);
    for(const text of listed(event.recentred,r=>'「'+r.from+'」から「'+r.to+'」へ（'+r.stars+'個の星）'))add('いちばん明るい核の交代',text);
    if(event.founded.length)add('新しい銀河',listed(event.founded,f=>'「'+f.name+'」（'+f.stars+'）').join('、'));
    item.append(button(dayLabel(event.day),()=>{stop();setEpoch(event.epoch,true);canvas.scrollIntoView({block:'nearest'})}),facts);days.append(item);
  }
  if(!days.children.length)days.append(el('li','','まだ変遷はありません。'));

  wrap.append(head,workspace,record,key);root.replaceChildren(el('style','',css),wrap,expanded);
  // Full screen keeps the field, the search, time, the controls and the chosen star; the rest waits outside.
  const screen=signal?bindFullscreen({scene:wrap,root,expanded,button:full,signal,lifecycle,doc,onChange(big){if(!big)showLegend(false)}}):null;full.hidden=!screen;

  const resizer=new view.ResizeObserver(()=>{
    const nextW=canvas.clientWidth,nextH=canvas.clientHeight;if(!nextW||!nextH||(nextW===width&&nextH===height))return;
    const fitted=camera&&Math.abs(camera.scale-camera.fit)<1e-4,opened=!seen&&(!camera||atOpen());
    // A view the reader has moved keeps its middle when the field changes size (as it does for full screen).
    const dx=width?(nextW-width)/2:0,dy=height?(nextH-height)/2:0;
    width=nextW;height=nextH;ratio=Math.min(view.devicePixelRatio||1,2);below=time.offsetHeight+20;
    wrap.style.setProperty('--over',(viewBar.hidden?0:viewBar.offsetHeight)+'px');
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const home=frameView();
    camera=opened?opening():!camera||fitted?home:{...camera,fit:home.fit,x:camera.x+dx,y:camera.y+dy};
    draw();
  });
  resizer.observe(canvas);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()},{signal});
  signal?.addEventListener('abort',()=>{resizer.disconnect();stop();if(frame)view.cancelAnimationFrame(frame)},{once:true});

  showTime();showPlay();showTilt(tilt);look();
  describe();
  // Arriving from 星空 with two stars the observer joined there: stand on the one stood on there
  // and choose the other, on the latest day, so the links between them can be counted as rings.
  const arrive=()=>{
    const pair=galaxyFocus?.pair;if(!pair)return;
    galaxyFocus.pair=null;
    const [from,to]=pair.map(id=>model.stars.findIndex(star=>star.id===id));
    if(from<0||to<0)return;
    stop();setEpoch(lastEpoch(model),false);observe(from);choose(to,false);
  };
  if(lifecycle)lifecycle.onActivate(arrive);else arrive();
}
