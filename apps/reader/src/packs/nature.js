import {experience,pack,catalog,landscape,world,strata,galaxy,branches,seeds,mountScene} from './plans.js';

// 自然: what grew.
export default pack('nature','自然','何が育ったか',true,'strata','rain',['strata','dive','galaxy','shoreline'],[
  experience('strata','堆層','day','nature',()=>import('../experiences/strata/index.js'),strata,
    (m,panel,{records,reviewed},{signal,lifecycle})=>m.mountStrata(panel,records,{signal,lifecycle,reviewed})),
  // 雨景 is the same rain by day and by night, like 庭: it stays when the environment changes.
  experience('rain','雨景','shared','nature',()=>import('../experiences/rain/index.js'),landscape,
    (m,panel,data,{signal,lifecycle})=>m.mountRain(panel,data.pages,signal,lifecycle)),
  experience('branches','冬梢','day','nature',()=>import('../experiences/branches/index.js'),branches,
    (m,panel,data,{signal})=>m.mountBranches(panel,data,{signal})),
  experience('ripple','波紋','night','nature',()=>import('../experiences/ripple/index.js'),seeds,
    (m,panel,data,{signal,lifecycle})=>m.mountRipple(panel,data,signal,lifecycle),{retry:'reload',errorDetails:true}),
  // 水底 falls into one article: its sentences gather in the water, are read, and rise into the light.
  experience('dive','水底','night','nature',()=>import('../experiences/dive/index.js'),seeds,
    (m,panel,data,{signal,lifecycle})=>m.mountDive(panel,data,signal,lifecycle),{retry:'reload',errorDetails:true}),
  experience('shoreline','波際','night','nature',()=>import('../experiences/shoreline/index.js'),world,mountScene),
  experience('sky','星空','night','nature',()=>import('../experiences/sky/index.js'),catalog,
    (m,panel,pages,ctx)=>m.mountSky(panel,pages,ctx)),
  experience('galaxy','銀河','night','nature',()=>import('../experiences/galaxy/index.js'),galaxy,
    (m,panel,model,ctx)=>m.mountGalaxy(panel,model,ctx)),
  experience('fog','霧中','night','nature',()=>import('../experiences/fog/index.js'),catalog,
    (m,panel,pages,ctx)=>m.mountFog(panel,pages,ctx))
]);
