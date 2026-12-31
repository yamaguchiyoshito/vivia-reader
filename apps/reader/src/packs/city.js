import {experience,pack,catalog,shelf,landscape,relations,railway,zukan,garden,town,seams,wall,mountScene} from './plans.js';

export default pack('city','都市','どこへ行けるか',true,'map','town',['rail','map','garden','town'],[
  // 都市: where one can go.
  experience('rail','路線','day','city',()=>import('../experiences/rail/index.js'),railway,(m,panel,[index,books,catalog],ctx)=>{
    const stations=m.network(index,new Map(books.map(book=>[book.id,book.excerpt])),new Set(catalog.map(page=>page.id)));
    const host=panel.ownerDocument.createElement('div');
    host.id='vivia-project-rail';
    const shadow=host.attachShadow({mode:'open'});
    panel.replaceChildren(host);
    return m.mountWhole(shadow,stations,ctx.signal,
      {readPage:ctx.readPage,routeExcerpt:ctx.routeExcerpt,articlePreviewBody:ctx.articlePreviewBody,lifecycle:ctx.lifecycle,
        history:signal=>ctx.snapshot('railway-history',signal)});
  }),
  experience('map','地図','day','city',()=>import('../experiences/map/index.js'),landscape,
    (m,panel,data,{signal,lifecycle})=>m.mountMap(panel,data,signal,lifecycle)),
  experience('zukan','図鑑','day','city',()=>import('../experiences/zukan/index.js'),zukan,
    (m,panel,{records,reviewed},{signal,lifecycle})=>m.mountZukan(panel,records,{signal,lifecycle,reviewed})),
  experience('shoka','書架','day','city',()=>import('../experiences/shelf/index.js'),shelf,
    (m,panel,data,{signal,lifecycle})=>m.mountShelf(panel,data,signal,lifecycle)),
  experience('trail','道筋','day','city',()=>import('../experiences/trail/index.js'),relations,mountScene),
  experience('islands','浮島','day','city',()=>import('../experiences/islands/index.js'),relations,mountScene),
  experience('seams','継目','day','city',()=>import('../experiences/seams/index.js'),seams,
    (m,panel,data,ctx)=>m.mountSeams(panel,data,ctx)),
  experience('garden','石庭','shared','city',()=>import('../experiences/garden/index.js'),garden,
    (m,panel,data,{signal,lifecycle})=>m.mountGarden(panel,data,{signal,lifecycle})),
  experience('town','灯火','night','city',()=>import('../experiences/town/index.js'),town,
    (m,panel,data,{signal,lifecycle})=>m.mountTown(panel,data,{signal,lifecycle})),
  // 角 (#corner): alleys walked by hand; at the end a lit wall where a sentence written to someone
  // may be waiting. The alley is rendered ahead; only the sentence comes from the shelf.
  experience('corner','辻灯','night','city',()=>import('../experiences/corner/index.js'),shelf,
    (m,panel,books,{signal,lifecycle})=>m.mountCorner(panel,books,{signal,lifecycle}),{retry:'reload',errorDetails:true})
]);
