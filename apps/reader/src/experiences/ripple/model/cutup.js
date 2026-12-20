// The residue as raw material: fragments only, cut loose from their articles. No title, no URL
// and no original order leave the Reader; the order below is drawn afresh at every copy.
export function cutupFragments(texts,random=Math.random){
  const seen=new Set(),list=[];
  for(const text of texts){
    const value=String(text??'').replace(/\s+/g,' ').trim();
    if(value&&!seen.has(value)){seen.add(value);list.push(value)}
  }
  for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  return list;
}
export function cutupPrompt(texts,random=Math.random){
  const fragments=cutupFragments(texts,random);
  return [
    '以下は、複数の文章から切り出した断片です。出典・文脈・元の順序は意図的に取り除いてあります。',
    'カットアップ（文章を切り刻み、偶然に任せて並べ直す手法）で、これらの断片だけを素材に新しい文章を作ってください。',
    '',
    '# 手順',
    '1. 各断片を、句や節の単位でさらに切り分ける。',
    '2. 切り分けた片を、意味のつながりを考えずに無作為に並べ替える。',
    '3. 並べ替えた順のまま、助詞と句読点の最小限の調整だけでつなぎ、一つの文章にする。',
    '',
    '# 条件',
    '- 素材にない語句を足さない（つなぎの助詞と句読点を除く）。',
    '- 元の文を復元しない。断片がどの文章にあったかを推測・説明しない。',
    '- 意味が通るように並べ直さない。偶然にできたつながりをそのまま残す。',
    '- 要約・解釈・解説・題名を付けない。出力はカットアップした文章だけにする。',
    '- 互いに異なる並べ替えで 3 篇作り、1・2・3 の番号を付ける。',
    '',
    '# 断片（'+fragments.length+'片）',
    ...fragments.map(text=>'- '+text)
  ].join('\n');
}
