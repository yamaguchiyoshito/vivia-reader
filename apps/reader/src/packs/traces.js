import {experience,pack,traces,zenji,kakkoku,tracesAmount,kakkokuAmount} from './plans.js';

export default pack('traces','痕跡','何をくり返し書いてきたか',false,'traces','traces',['traces'],[
  // 痕跡: what was written again and again. Not shown until the pack is added.
  experience('traces','覆字','shared','traces',()=>import('../experiences/traces/index.js'),traces,
    (m,panel,data,{signal,lifecycle})=>m.mountTraces(panel,data,{signal,lifecycle}),{amount:tracesAmount}),
  experience('zenji','全字','shared','traces',()=>import('../experiences/zenji/index.js'),zenji,
    (m,panel,data,{signal,lifecycle})=>m.mountZenji(panel,data,{signal,lifecycle})),
  // 各刻 (#kakkoku): each page a fragment that turns at the pace of its own interval.
  experience('kakkoku','各刻','shared','traces',()=>import('../experiences/kakkoku/index.js'),kakkoku,
    (m,panel,data,{signal,lifecycle})=>m.mountKakkoku(panel,data,{signal,lifecycle}),{amount:kakkokuAmount})
]);
