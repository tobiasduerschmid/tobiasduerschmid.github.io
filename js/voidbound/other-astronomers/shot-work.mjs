// Work for The Other Astronomers, independent of the computer playing it.
// Each band starts at a local second, so retiming an earlier cut moves it too.
// Each pair is thousands of primitives (point sprites count .35) and calls
// across ALL passes at that level. Rounded from renderer.info on a half-second
// walk through the film, using the upper quartile within each camera move.
//
// The two other terms are relative weights, never milliseconds. The first
// scales with the picture area (overdraw, shading, depth of field and bloom).
// The second is work in separate targets such as the star's shadow, the
// operator, water and the room in the glass. The curved window fills more
// of the screen during the approach, even as the city disappears behind us.
const passes = {
  terrain:[1.7,2.4,2.9, .5,1,1.5],
  bay:[1.3,2,2.4, 0,.5,1],
  portrait:[1.4,2,2.7, .2,.4,.6],
  plate:[1.2,1.9,2.5, .2,.4,.6],
  glaze:[1.9,2.6,3.3, .6,.8,1.4],
  reef:[2,2.7,3.4, .5,1,1.5],
  garden:[2.2,3,3.8, .6,1,2],
  city:[1.7,2.2,2.7, .3,.7,1.2],
  approach:[2.5,3.1,4.1, .5,1,1.5],
  pane:[3.7,4.6,5.7, .9,1.4,2.5],
  close:[6,7,8.2, 1,1.8,3],
  deep:[.9,1.1,1.4, 0,.2,.4],
  eye:[1,1.4,1.8, .5,1,1.5],
  stars:[1.2,1.5,1.8, 0,0,0],
  particles:[1.3,1.6,2, .2,.3,.5],
  room:[1.5,2.2,2.7, .3,.5,1],
  map:[1,1.3,1.7, .2,.3,.6],
  ice:[1.4,1.8,2.2, .2,.5,1],
  fan:[1.7,2.1,2.6, .3,.8,1.2],
  launch:[2.1,2.5,3.1, .6,1,1.8],
  suit:[1.8,2.3,3, .4,.9,1.5],
  weld:[2.1,2.7,3.2, .5,1,1.6],
  shell:[1.3,1.6,1.9, .3,.4,.6],
};

function band(at, kind, ...counts) {
  const weights = passes[kind];
  return [at,...[0,1,2].map(i => [counts[2*i],counts[2*i+1],weights[i],weights[3+i]])];
}

export const shotWork = {
  return:[band(0,'terrain',100,24,240,35,240,35), band(2.35,'bay',170,43,480,61,480,61)],
  sophia:[band(0,'portrait',320,22,460,29,600,29)],
  glass:[band(0,'plate',430,40,570,47,700,47), band(4,'glaze',430,50,560,57,690,57)],
  library:[band(0,'plate',230,46,350,53,460,53), band(3.8,'glaze',110,25,170,32,1590,60)],
  reef:[band(0,'reef',560,101,780,120,2060,198)],
  mind:[band(0,'reef',410,96,920,170,1840,194), band(4,'garden',600,100,860,127,2360,197)],
  spots:[band(0,'city',550,102,1460,137,3770,186)],
  window:[
    band(0,'city',530,116,1280,142,3570,208),
    band(5.7,'approach',690,134,1640,144,4420,228),
    band(7,'pane',690,138,1630,148,2240,161),
    band(9.6,'close',700,152,1660,167,2390,192),
    band(11.92,'pane',510,114,1380,122,1790,127),
    band(24.2,'deep',490,71,1060,79,1690,84),
  ],
  descent:[band(0,'deep',900,69,1120,75,2430,75)],
  detector:[band(0,'deep',520,41,780,48,1600,48), band(10.6,'eye',480,41,690,48,1510,48)],
  origin:[
    band(0,'eye',440,53,670,63,1410,63),
    band(1.2,'stars',10,13,30,18,50,18),
    band(8.5,'particles',100,21,370,26,550,26),
    band(15.6,'eye',420,41,620,48,1320,48),
  ],
  watch:[band(0,'room',380,78,840,94,990,94)],
  measure:[band(0,'map',370,78,820,91,920,91)],
  count:[band(0,'map',330,72,770,85,870,85)],
  recognition:[band(0,'room',400,81,850,94,960,94)],
  ice:[band(0,'ice',590,39,690,44,1120,44)],
  other:[band(0,'map',350,75,820,91,960,91)],
  meaning:[band(0,'room',420,85,880,98,1030,98)],
  crowd:[band(0,'garden',370,95,970,117,1630,133)],
  listen:[band(0,'garden',670,131,1410,150,2440,159), band(0.67,'fan',320,44,500,50,1080,50)],
  everywhere:[band(0,'fan',320,44,500,50,1050,50)],
  silent:[band(0,'fan',300,45,430,51,930,51)],
  check:[band(0,'glaze',350,45,450,53,620,53)],
  simulation:[band(0,'stars',120,47,140,55,190,55)],
  tide:[band(0,'fan',300,41,660,49,1110,49)],
  models:[band(0,'particles',590,43,1370,51,1500,51)],
  gravity:[band(0,'particles',600,44,1380,52,1940,60)],
  record:[band(0,'glaze',230,44,330,52,500,52)],
  launch:[band(0,'launch',550,52,740,66,1880,74), band(11.4,'ice',490,30,600,37,1400,53)],
  building:[
    band(0,'suit',430,22,780,44,1050,44),
    band(9.52,'weld',570,34,1030,60,1120,65),
    band(12.17,'shell',1730,45,1730,54,1730,54),
  ],
  star:[band(0,'stars',0,3,0,4,0,4)],
  child:[band(0,'pane',520,119,1390,127,1870,132)],
  question:[band(0,'plate',90,21,140,29,230,29), band(12,'glaze',150,29,240,37,410,37)],
};
