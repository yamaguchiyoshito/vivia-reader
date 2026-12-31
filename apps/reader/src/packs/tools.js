import {experience,TOOL_PACK,catalog,relations,observation,mountScene} from './plans.js';

// Tools belong to no pack and are shown inside whichever pack the reader is in.
// 試読 and 発見 stand first in the tab row; 観測 stands last.
export default Object.freeze({id:TOOL_PACK,
  first:Object.freeze([
  experience('shidoku','試読','shared','tool',()=>import('../experiences/reading/index.js'),catalog,(m,panel,pages,ctx)=>{
    const {signal,lifecycle,resumeId,savedPassage,readPage,routeExcerpt,sourceURL}=ctx;
    const resume=resumeId?{id:resumeId,passage:savedPassage(resumeId)}:null;
    return m.mountReader(panel,pages,{signal,lifecycle,readPage,routeExcerpt,url:sourceURL,resume});
  }),
  experience('discovery','発見','day','tool',()=>import('../experiences/discovery/index.js'),relations,mountScene)
  ]),
  last:Object.freeze([
  // Tools belong to no pack: they stay at the end of the tab row in every pack.
  experience('observe','観測','day','tool',()=>import('../experiences/observe/index.js'),observation,
    (m,panel,data,{signal})=>m.mount(panel,signal))
  ])
});
