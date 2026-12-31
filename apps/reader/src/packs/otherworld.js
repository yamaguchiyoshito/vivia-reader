import {experience,pack,shelf,maze,seatrain,world,offing,towers,weight,sprawl,section,airships,cities,wall,mountScene,towersAmount} from './plans.js';

export default pack('otherworld','異界','見えていないものは何か',false,'section','towers',['section','airships','sprawl','towers'],[
  // 異界: what is not seen. Not shown until the pack is added.
  experience('section','断面','day','otherworld',()=>import('../experiences/section/index.js'),section,
    (m,panel,model,{signal,lifecycle})=>m.mountSection(panel,model,{signal,lifecycle})),
  experience('cities','群街','day','otherworld',()=>import('../experiences/cities/index.js'),cities,
    (m,panel,data,{signal,lifecycle})=>m.mountCities(panel,data,{signal,lifecycle})),
  experience('airships','空船','day','otherworld',()=>import('../experiences/airships/index.js'),airships,
    (m,panel,data,{signal,lifecycle})=>m.mountAirships(panel,data,{signal,lifecycle})),
  experience('weight','重力','day','otherworld',()=>import('../experiences/weight/index.js'),weight,
    (m,panel,model,{signal,lifecycle})=>m.mountWeight(panel,model,{signal,lifecycle})),
  experience('wall','巨壁','day','otherworld',()=>import('../experiences/wall/index.js'),wall,
    (m,panel,data,{signal,lifecycle})=>m.mountWall(panel,data,{signal,lifecycle})),
  experience('sprawl','増殖','day','otherworld',()=>import('../experiences/sprawl/index.js'),sprawl,
    (m,panel,data,{signal,lifecycle})=>m.mountSprawl(panel,data,{signal,lifecycle})),
  experience('offing','雲居','day','otherworld',()=>import('../experiences/offing/index.js'),offing,
    (m,panel,data,{signal,lifecycle})=>m.mountOffing(panel,data,{signal,lifecycle})),
  experience('towers','言塔','night','otherworld',()=>import('../experiences/towers/index.js'),towers,
    (m,panel,data,{signal,lifecycle})=>m.mountTowers(panel,data,{signal,lifecycle}),{amount:towersAmount}),
  experience('wandering','散策','night','otherworld',()=>import('../experiences/wandering/index.js'),world,mountScene,
    {retry:'replace',errorMessage:'散策を読み込めませんでした。',errorDetails:true}),
  // ホーム (#platform): each train is one sitting; it leaves at the clock time the sitting began.
  experience('platform','列車','night','otherworld',()=>import('../experiences/platform/index.js'),shelf,
    (m,panel,books,{signal,lifecycle})=>m.mountPlatform(panel,books,signal,lifecycle),{retry:'reload',errorDetails:true}),
  // 歩成 (#maze): nothing is there before it is walked. A door is a word; the doors not taken are never built behind.
  experience('maze','歩成','shared','otherworld',()=>import('../experiences/maze/index.js'),maze,
    (m,panel,data,{signal,lifecycle})=>m.mountMaze(panel,data,{signal,lifecycle})),
  // 海線 (#seatrain): a train over a shallow sea that does not come back. Stations are pages, the track is the first link.
  experience('seatrain','海線','shared','otherworld',()=>import('../experiences/seatrain/index.js'),seatrain,
    (m,panel,data,{signal,lifecycle})=>m.mountSeatrain(panel,data,{signal,lifecycle}))
]);
