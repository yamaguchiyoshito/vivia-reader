import {experience,pack,foam,phase} from './plans.js';

export default pack('matter','物質','この記録は、どんな物質としてふるまうか',false,'foam','foam',['foam','phase'],[
  // 物質: how the record behaves as matter. Not shown until the pack is added.
  experience('foam','泡沫','shared','matter',()=>import('../experiences/foam/index.js'),foam,
    (m,panel,data,{signal,lifecycle})=>m.mountFoam(panel,data,{signal,lifecycle})),
  // 相転 (#phase): pages are flakes that never change; the day a page joins two islands, light crosses.
  experience('phase','相転','shared','matter',()=>import('../experiences/phase/index.js'),phase,
    (m,panel,data,{signal,lifecycle})=>m.mountPhase(panel,data,{signal,lifecycle}))
]);
