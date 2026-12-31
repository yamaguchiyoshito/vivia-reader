import {experience,pack,look,foam,phase} from './plans.js';

export default pack('matter','物質','この記録は、どんな物質としてふるまうか',false,'foam','foam',['foam','phase'],[
  // 物質: how the record behaves as matter. Not shown until the pack is added.
  experience('foam','泡沫','shared','matter',()=>import('../experiences/foam/index.js'),foam,
    (m,panel,data,{signal,lifecycle})=>m.mountFoam(panel,data,{signal,lifecycle})),
  // 相転 (#phase): pages are flakes that never change; the day a page joins two islands, light crosses.
  experience('phase','相転','shared','matter',()=>import('../experiences/phase/index.js'),phase,
    (m,panel,data,{signal,lifecycle})=>m.mountPhase(panel,data,{signal,lifecycle}))
],
// Both pictures stand on the same deep green by day and by night (foam/render.js GROUND, the
// stage of 相転). What surrounds them takes that ground, so the pictures are not framed in paper.
look('dark',{bg:'#0B130F',paper:'#101C16',raised:'#192822',ink:'#F1EEE5',muted:'#B9C8AE',rule:'#34463A',sage:'#22332A',
  active:'#F1EEE5',action:'#F1EEE5','on-active':'#0B130F',control:'#7C927F',focus:'#F1EEE5',candidate:'#C6AC73',error:'#F0A38F'}));
