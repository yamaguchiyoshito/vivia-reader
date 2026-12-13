// DOM construction only; private strings never enter HTML or URL attributes.
export function el(tag,text=null,cls=null){
 const n=document.createElement(tag);if(text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;
}
export function button(text,click){const b=el('button',text);b.type='button';b.addEventListener('click',click);return b}
export function section(title){const s=el('section',null,'section');s.append(el('h2',title));return s}
export const date=x=>x?String(x).slice(0,10):'不明';
export const stage=x=>({interest_seed:'関心の萌芽',proto_dividual_candidate:'形成途上候補',contextual_practice_candidate:'形成途上候補',formation_candidate:'形成条件成立候補'}[x]??x);
export const statusLabel=x=>({accepted_by_self:'本人承認',rejected:'棄却',held:'保留',revision_requested:'訂正あり',needs_revalidation:'再確認',unreviewed:'未レビュー',not_emitted:'今回未生成'}[x]??x);
const edgeLabel=x=>({trajectory_progression:'経路内の変化',interest_antecedent_candidate:'関心の先行候補',cross_object_continuity_candidate:'対象を越えた継続候補',context_transfer_candidate:'文脈転用候補',method_transition_candidate:'方法変容候補',branch_candidate:'分岐候補',merge_candidate:'融合候補'}[x]??x);
const fields={object_key:'関心キー',objective_key:'目的キー',label:'名称',earliest_version_at:'最古の資料時点',earliest_evaluated_cutoff:'最初の評価時点',context_key:'文脈',method_key:'方法',independent_units:'独立根拠数',span_days:'観測期間（日）',current_gate_met:'現在も条件成立',window_days:'比較窓（日）',split_at:'比較境界',divergence:'分布差',relation_kind:'系譜候補',comparison:'順逆比較',meaning:'解釈の制約'};
function tag(text,proto=false){return el('span',text,proto?'tag proto':'tag')}
export function pager(p,move){
 const n=el('div',null,'pager');
 n.append(button('前へ',()=>move(Math.max(0,p.offset-p.limit))),el('span',p.total?((p.offset+1)+'–'+Math.min(p.total,p.offset+p.items.length)+' / '+p.total):'0 件'),button('次へ',()=>move(p.offset+p.limit)));
 n.firstChild.disabled=p.offset===0;n.lastChild.disabled=p.offset+p.limit>=p.total;return n;
}
export function evidenceButton(refs,open){const b=button('根拠を見る（'+refs.length+'）',()=>open(refs));b.disabled=!refs.length;return b}
function notice(text){return el('p',text,'muted')}
export function renderCoverage(target,v){
 const c=v.coverage,stats=el('div',null,'stats');
 for(const [label,value] of [['関心経路',v.counts.tracks],['形成条件成立候補',v.counts.formed],['形成途上候補',v.counts.proto],['独立根拠',c.independent_units]]){const n=el('span',label+' ');n.append(el('strong',value));stats.append(n)}
 const d=el('details');d.append(el('summary','観測範囲とソースの取得状況'),notice('資料時点 '+date(v.cutoff)+' / 知識時点 '+date(v.knowledge_cutoff)+'。日付不明の資料 '+c.undated_records+' 件、未来版 '+c.future_version_records+' 件（選択した保存時点全体）。'));
 for(const s of c.sources)d.append(notice(s.source_id+' · '+s.status+' · 最終成功 '+date(s.last_success_at)));
 target.replaceChildren(stats,notice('現在の抽出ルールで再構成した仮説です。観測されない期間から休眠や消滅を推定しません。'),d);
}
export function renderTracks(target,v,select,move){
 const nodes=[];
 for(const t of v.tracks.items){const b=button('',()=>select(t.track_ref));b.className='track-button';b.setAttribute('aria-current',String(t.track_ref===v.detail?.track_ref));b.append(el('strong',t.label),el('span',date(t.first_version_at)+' 〜 · '+t.units+' 根拠'),el('span',t.formed+' 成立候補 / '+t.proto+' 形成途上'));nodes.push(b)}
 target.replaceChildren(...(nodes.length?nodes:[notice('この時点に観測された関心経路はありません。')]),pager(v.tracks,move));
}
function distribution(rows){
 const n=el('div');for(const r of rows){const m=el('meter');m.min=0;m.max=1;m.value=r.probability;m.setAttribute('aria-label',r.label);n.append(el('p',r.label+' '+Math.round(r.probability*100)+'%'),m)}return n;
}
export function renderDetail(target,d,{openEvidence,moveEdges}){
 if(!d){target.replaceChildren(notice('左の関心経路を選択してください。'));return}
 const head=section(d.label);head.append(notice('最古の資料時点 '+date(d.first_version_at)+' / 独立根拠 '+d.units+' 件。起源の確定日ではありません。'),evidenceButton(d.signal_refs,openEvidence));
 const time=section('形成タイムライン'),line=el('div',null,'timeline');
 for(const t of d.timeline){const i=el('div',null,'item');i.append(el('p',date(t.cutoff),'date'),el('h3',t.observed?t.formed?'形成条件成立候補 '+t.formed+' 件':t.proto?'形成途上候補 '+t.proto+' 件':'関心が観測された':'この時点では未生成'),notice(t.objectives.length?'目的候補：'+t.objectives.join(' / '):'目的候補：未観測'));line.append(i)}
 time.append(notice('サンプリングされた評価時点の変化。実際の形成日は不明。'),line);
 const obj=section('目的変数の変遷');
 for(const o of d.objectives.items){const i=el('div',null,'item');i.append(el('h3',o.label),notice(date(o.first_version_at)+' 〜 '+date(o.last_independent_version_at)+' · '+o.units+' 独立根拠'),evidenceButton(o.signal_refs,openEvidence));obj.append(i)}
 if(!d.objectives.total)obj.append(notice('目的変数の根拠は未観測。'));
 if(d.objectives.total>d.objectives.items.length)obj.append(notice('先頭 '+d.objectives.items.length+' / '+d.objectives.total+' 件を表示。'));
 const changes=section('目的の転換点候補');
 for(const c of d.changes.items){const i=el('div',null,'item'),dist=el('div',null,'distribution'),a=distribution(c.before),b=distribution(c.after);a.prepend(el('h4','前の期間'));b.prepend(el('h4','後の期間'));dist.append(a,b);i.append(el('h3',date(c.split_at)+' · '+c.window_days+' 日窓'),notice('JSD '+c.divergence.toFixed(3)+' — 分布の差。因果・置換を確定しない。'),dist,evidenceButton(c.signal_refs,openEvidence));changes.append(i)}
 if(!d.changes.total)changes.append(notice('十分な独立根拠を持つ分布変化候補はありません。'));
 if(d.changes.total>d.changes.items.length)changes.append(notice('先頭 '+d.changes.items.length+' / '+d.changes.total+' 件を表示。'));
 const proto=section('形成途上・成立候補');
 for(const c of d.candidates.items){const i=el('div',null,'item');i.append(tag(stage(c.stage),c.stage!=='formation_candidate'),el('h3',c.context+' × '+c.method),notice(c.units+' 独立根拠 · '+c.span_days+' 日'),notice(Object.entries(c.gates).map(([k,v])=>k+'：'+(v?'成立':'未成立')).join(' / ')),evidenceButton(c.signal_refs,openEvidence));proto.append(i)}
 if(!d.candidates.total)proto.append(notice('文脈と方法が結びついた候補は未観測。'));
 if(d.candidates.total>d.candidates.items.length)proto.append(notice('先頭 '+d.candidates.items.length+' / '+d.candidates.total+' 件を表示。'));
 const gene=section('分人の系譜');gene.append(notice('起源不明の関連経路 '+d.genealogy.unknown_ancestry+' 件。矢印は時間方向の候補であり因果ではありません。'));
 if(d.genealogy.groups===null)gene.append(notice('分岐・融合の集約は保存時点の最終時点でのみ表示します。'));
 else{for(const g of d.genealogy.groups.items)gene.append(notice(edgeLabel(g.kind)+' · '+g.peers+' 経路 · '+g.independent_units+' 独立根拠'));if(d.genealogy.groups.total>d.genealogy.groups.items.length)gene.append(notice('分岐・融合は先頭30件を表示。'))}
 for(const e of d.genealogy.edges.items){const i=el('div',null,'item'),diagram=el('div',null,'edge-diagram');
  for(const [j,n] of [e.from,e.to].entries()){if(j)diagram.append(el('span','→','edge-arrow'));const box=el('div',null,'edge-node');box.append(el('p',date(n.cutoff),'date'),el('strong',n.object),el('p',[n.context,n.method].filter(Boolean).join(' × ')),notice(stage(n.stage)));diagram.append(box)}
  i.append(el('h3',edgeLabel(e.kind)),diagram,notice(e.shared.join(' / ')),evidenceButton(e.signal_refs,openEvidence));gene.append(i)}
 if(!d.genealogy.edges.total)gene.append(notice('この時点で表示可能な系譜関係は未観測。'));
 gene.append(pager(d.genealogy.edges,moveEdges));target.replaceChildren(head,time,obj,changes,proto,gene);
 if(d.semantic_overlay){const overlay=section('本人採用済みの意味的接続');overlay.append(notice('現在の同一シグナル版における補助経路。形成条件・分人IDは変更しません。'),notice(d.semantic_overlay.components+' 経路 / '+d.semantic_overlay.accepted_links+' 接続 / '+d.semantic_overlay.distinct_unit_links+' 独立単位間 / '+d.semantic_overlay.shared_or_unresolved_links+' 共有・未解決単位間'));for(const r of d.semantic_overlay.items)overlay.append(linkCard(r));if(d.semantic_overlay.accepted_links>d.semantic_overlay.items.length)overlay.append(notice('先頭20件を表示。意味的接続タブで全件を確認できます。'));target.append(overlay)}
}
export function renderEvidence(target,result,move){
 const nodes=[];
 for(const s of result.items){const i=el('article',null,'item');i.append(el('h3',s.label+' · '+s.axis),el('blockquote',s.anchor.quote),notice(s.method+' / '+s.anchor.evidence_id+' / '+s.anchor.segment_id+' ['+s.anchor.start+'–'+s.anchor.end+']'));nodes.push(i)}
 target.replaceChildren(...nodes,pager(result,move));
}
function assertionView(assertion){
 const d=el('div',null,'assertion');
 if(!assertion){d.append(notice('今回の仮説は未生成。'));return d}
 const dl=el('dl');
 for(const [k,v] of Object.entries(assertion))if(v===null||['string','number','boolean'].includes(typeof v)){dl.append(el('dt',fields[k]??k),el('dd',v===null?'不明':String(v)))}
 d.append(dl);
 const more=el('details');more.append(el('summary','構造化された主張の詳細'),el('pre',JSON.stringify(assertion,null,2)));d.append(more);return d;
}
function field(label,node){const l=el('label',label);l.append(node);return l}
function reviewForm(c,submit){
 const form=el('form',null,'review-form'),decision=el('select');
 for(const [value,title] of [['','判断を選択'],['accept','承認'],['revise','訂正'],['hold','保留'],['reject','棄却']]){const o=el('option',title);o.value=value;decision.append(o)}
 decision.required=true;
 const note=el('textarea');note.maxLength=4000;
 const correction=el('div',null,'stack');correction.hidden=true;
 const statement=el('textarea');statement.maxLength=4000;
 const from=el('input'),to=el('input');from.type='date';to.type='date';
 const dates=el('div',null,'date-fields');dates.append(field('開始（任意）',from),field('終了（任意）',to));
 correction.append(field('本人の認識・訂正内容',statement),dates);
 const consent=el('input');consent.type='checkbox';consent.required=true;
 const confirm=el('label','本人の明示的な判断として記録する');confirm.prepend(consent);
 const save=el('button','判断を保存');save.type='submit';
 decision.addEventListener('change',()=>{correction.hidden=decision.value!=='revise';statement.required=decision.value==='revise'});
 form.append(field('判断',decision),field('補足（任意）',note),correction,confirm,save);
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!form.reportValidity())return;
  const f=from.value||null,t=to.value||null;
  if(decision.value==='revise'&&f&&t&&f>t){to.setCustomValidity('終了日は開始日以降にしてください');to.reportValidity();to.setCustomValidity('');return}
  const patch=decision.value==='revise'?{statement:statement.value.trim(),valid_time:f||t?{from:f,to:t,precision:f&&f===t?'day':'range'}:null}:null;
  save.disabled=true;
  try{await submit({claim_id:c.claim_id,revision_id:c.revision_id,decision:decision.value,note:note.value.trim()||null,correction:patch})}finally{save.disabled=false}
 });
 return form;
}
export function renderReviews(target,r,{filter,setFilter,move,openEvidence,submit,prepare}){
 const s=section('形成史に対する本人レビュー');
 s.append(notice('AIの仮説と本人の判断は別々の履歴です。過去のスナップショットへの新規判断はこのUIでは行いません。'));
 if(!r.batch_id){s.append(notice('この保存時点のレビューバッチは未準備。'));if(r.writable)s.append(button('レビュー候補を準備',prepare));target.replaceChildren(s);return}
 const controls=el('div',null,'review-controls'),select=el('select');
 for(const [v,t] of [['priority','優先レビュー（上位20件）'],['all','すべての主張'],['needs_revalidation','再確認'],['unreviewed','未レビュー'],['accepted_by_self','本人承認'],['revision_requested','訂正あり'],['held','保留'],['rejected','棄却'],['not_emitted','今回未生成']]){const o=el('option',t);o.value=v;select.append(o)}
 select.value=filter;select.addEventListener('change',()=>setFilter(select.value));controls.append(field('表示する主張',select),notice('優先候補 '+r.priority_total+' 件 · '+(r.writable?'現在の改訂に判断を記録可能':'閲覧専用')));s.append(controls);
 for(const c of r.claims.items){
  const i=el('article',null,'review-claim');i.append(tag(statusLabel(c.status)),el('h3',c.kind_label),assertionView(c.assertion));
  if(c.latest_review){const h=c.review_of_current_revision??c.latest_review;i.append(notice('本人の判断：'+statusLabel(h.status)+' / '+date(h.reviewed_at)),el('p',h.note??''));if(h.correction){i.append(el('blockquote',h.correction.statement));if(h.correction.valid_time)i.append(notice(date(h.correction.valid_time.from)+' 〜 '+date(h.correction.valid_time.to)))}}
  if(c.signal_refs.length)i.append(evidenceButton(c.signal_refs,openEvidence));
  if(r.writable&&c.revision_id)i.append(reviewForm(c,submit));s.append(i);
 }
 if(!r.claims.total)s.append(notice('該当する主張はありません。'));
 s.append(pager(r.claims,move));target.replaceChildren(s);
}


const linkKind=x=>({purpose:'目的との関連',approach:'方法との関連',execution:'実践との関連',objective_evolution:'目的変容候補',method_continuity:'方法の継続候補',context_transfer:'文脈の転用候補'}[x]??x);
function linkCard(r){
 const i=el('article',null,'item semantic-link-card'),diagram=el('div',null,'edge-diagram');
 for(const [j,n] of [r.from,r.to].entries()){
  if(j)diagram.append(el('span','→','edge-arrow'));
  const box=el('div',null,'edge-node');box.append(el('p',date(n.source_version_at),'date'),el('strong',n.label),notice(n.axis));diagram.append(box);
 }
 i.append(tag(statusLabel(r.status)),el('h3',linkKind(r.kind)),notice(r.scope_label+' / '+r.gap_days+' 日 / '+(r.independence==='distinct_support_units'?'独立単位間':'共有・未解決単位間（独立根拠ではない）')),diagram,notice(r.provenance.rationale));
 const detail=el('details');detail.append(el('summary','両端の原文根拠'));
 for(const n of [r.from,r.to])detail.append(el('h4',date(n.source_version_at)+' · '+n.label),el('blockquote',n.anchor.quote),notice(n.anchor.evidence_id+' / '+n.anchor.segment_id+' ['+n.anchor.start+'–'+n.anchor.end+']'));
 i.append(detail);
 const report=r.review_of_current_revision??r.latest_review;
 if(report){i.append(notice('本人の判断：'+statusLabel(report.status)+' / '+date(report.reviewed_at)+(r.review_of_current_revision?'':'（以前の改訂）')));if(report.note)i.append(el('p',report.note));if(report.correction)i.append(el('blockquote',report.correction))}
 return i;
}
function linkReviewForm(r,submit){
 const form=el('form',null,'review-form semantic-review-form'),decision=el('select'),note=el('textarea'),correction=el('textarea'),consent=el('input'),save=el('button','接続の判断を保存');
 for(const [v,t] of [['','判断を選択'],['accept','承認'],['revise','訂正'],['hold','保留'],['reject','棄却']]){const o=el('option',t);o.value=v;decision.append(o)}
 decision.required=true;note.maxLength=4000;correction.maxLength=4000;consent.type='checkbox';consent.required=true;save.type='submit';
 const correctionField=field('本人の訂正・異なる解釈',correction);correctionField.hidden=true;
 decision.addEventListener('change',()=>{correctionField.hidden=decision.value!=='revise';correction.required=decision.value==='revise'});
 const confirm=el('label','本人の明示的な判断として記録する');confirm.prepend(consent);
 form.append(field('判断',decision),field('補足（任意）',note),correctionField,confirm,save);
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!form.reportValidity())return;save.disabled=true;
  try{await submit({link_ref:r.link_ref,revision_ref:r.revision_ref,decision:decision.value,note:note.value.trim()||null,correction:decision.value==='revise'?correction.value.trim():null})}finally{save.disabled=false}
 });
 return form;
}
export function renderLinkReviews(target,catalog,r,{snapshot,mode,filter,scope,setSnapshot,setMode,setFilter,setScope,move,submit}){
 const s=section('意味的接続の探索・本人レビュー');s.append(notice('資料間の関連を検証します。承認は関係の本人評価であり、因果や人格形成の確定ではありません。'));
 if(!r){s.append(notice('接続履歴がありません。ローカルで build-formation-links.mjs を実行してください。'));target.replaceChildren(s);return}
 const controls=el('div',null,'review-controls'),makeSelect=(name,values,current,change)=>{
  const n=el('select');n.id=name;
  for(const [v,t] of values){const o=el('option',t);o.value=v;n.append(o)}n.value=current;n.addEventListener('change',()=>change(n.value));return n;
 };
 controls.append(field('接続の保存時点',makeSelect('link-snapshot',catalog.snapshots.map(x=>[x.snapshot_ref,x.recorded_at.slice(0,19).replace('T',' ')+' UTC / 資料 '+date(x.source_cutoff)]),snapshot,setSnapshot)),field('時間軸',makeSelect('link-clock',[['retrospective','現在から見た接続'],['known_at_cutoff','当時取得済みの根拠のみ']],mode,setMode)),field('対象範囲',makeSelect('link-scope',[['','すべて'],...r.scopes.map(x=>[x.key,x.label])],scope??'',v=>setScope(v||null))),field('状態',makeSelect('link-filter',[['pending','要判断'],['all','すべて'],['accepted_by_self','本人承認'],['needs_revalidation','再確認'],['unreviewed','未レビュー'],['revision_requested','訂正あり'],['held','保留'],['rejected','棄却']],filter,setFilter)));
 s.append(controls,notice((r.writable?'現在の接続改訂に判断を記録可能':'閲覧専用')+' / レビュー時点 '+(r.review_through==='latest'?'最新':r.review_through)+' / 今回未生成の既往判断 '+r.not_emitted_count+' 件'),notice(Object.entries(r.counts).map(([k,v])=>statusLabel(k)+' '+v+' 件').join(' / ')||'対象なし'));
 const c=section('採用済みの接続経路');
 c.append(notice('承認された接続だけを連結。独立根拠の件数や形成条件は変更しません。'));
 for(const x of r.components.items)c.append(el('p',date(x.first_version_at)+' 〜 '+date(x.last_version_at)+' / '+x.link_refs.length+' 接続 / '+x.independent_units+' 根拠単位 / '+x.axes.join(' · ')));
 if(!r.components.total)c.append(notice('採用済み経路はまだありません。'));
 if(r.components.total>r.components.items.length)c.append(notice('先頭20 / '+r.components.total+' 経路を表示。'));s.append(c);
 for(const row of r.rows.items){const i=linkCard(row);if(r.writable)i.append(linkReviewForm(row,submit));s.append(i)}
 if(!r.rows.total)s.append(notice('該当する接続はありません。'));
 s.append(pager(r.rows,move));target.replaceChildren(s);
}
