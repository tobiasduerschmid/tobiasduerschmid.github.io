// Where the three friends are, second by second, in the one take at the window.
// Seconds of the film. Places in the frame of the round window: x to the right,
// y up, z out to sea. HEADING: 0 is nose up, a quarter turn to the right is
// nose to the right. TILT: above 0 the nose comes away from the glass.
//
// One line is one change of place, and film-swim-course.mjs finds the strokes for it.
const station=tilt=>(leave,at,x,y,z,heading,lean=tilt)=>{
  const across=Math.sin(heading),up=Math.cos(heading);
  return {leave,at,place:[x,y,z],nose:[across,up,lean],back:[-.29*across,.08,1]};
};

const m=station(-.24), l=station(.24), s=station(-.21);
export const courses={
  maker:[
    m(0,26,-1.27,.12,8.87,.78), m(28.6,31.4,-1.19,.24,8.93,.95), m(33.2,35.8,-1.28,.15,8.82,.68),
    m(37,39.2,-1.12,.22,8.81,.55),
    // The lamp catches. It holds it out to the others.
    m(41,43.4,-1.02,.41,8.83,.84), m(44.1,46.2,-1.13,.28,8.81,.80), m(46.7,48.9,-1,.25,8.87,.98),
    m(50.2,52.6,-1.18,.18,8.83,.77), m(53.2,57.4,-1.95,.18,8.92,.60),
    m(58.3,60.6,-1.95,.24,8.92,.60,-.12), m(63.6,66.8,-1.95,.14,8.92,.74), m(69,71.8,-1.93,.16,8.92,.95),
    m(74,76.4,-1.96,.14,8.92,.67), m(77.8,80.4,-1.93,.17,8.92,.90),
    // Up to the others for the evening's quarrel, and at the end close to them.
    m(85.4,88.4,-1.52,.26,8.95,.98), m(91.9,93.7,-1.12,-.30,9.02,.62,.42)
  ],
  listener:[
    l(0,26,.2,1.12,8.23,-2.02), l(28.9,31.4,.3,1.25,8.28,-2.31), l(33.4,36,.38,1.32,8.19,-1.95), l(37.7,40,.35,1.28,8.17,-2.28),
    // The light! Round to it with two strokes, and there is somebody to be greeted.
    l(41.6,43.3,.30,1.24,8.18,-.80), l(43.2,44.9,.1,.98,8.42,.50,.4),
    // Back, over the right, to see what the little one is doing down there.
    l(47,48.7,.25,1.08,8.32,1.85), l(48.6,50.5,.27,1.33,8.15,3.02), l(51.2,53,.09,1.31,8.16,3.42),
    l(53.4,56.8,.25,1.48,8.77,3.80,-.31), l(58.3,60.6,.72,1.52,8.70,3.90,-.31),
    // It becomes a Listener: in three strokes out of the shade and up to the sea.
    l(65.8,67.5,.42,1.62,8.5,4.70,.05), l(67.4,69.1,.54,1.30,8.47,5.75,.3), l(69.1,70.9,.5,1.2,8.57,6.45,.42),
    l(72.3,74.6,.2,1.44,8.62,6.84), l(75.2,78.2,-.62,1.99,8.35,8.27),
    // High over the Skeptic and round, to its own side of the lamp.
    l(84.9,86.8,.62,1.62,8.42,7.72,.05), l(86.7,88.3,1.97,1.51,8.28,6.52,.14), l(88.1,89.8,1.82,.49,8.50,5.30,.0),
    l(92.1,93.8,1.52,.66,8.62,5.06,.26)
  ],
  skeptic:[
    s(0,26,1.18,-.11,8.95,-.74), s(27.8,30,1.26,-.24,9.02,-.92), s(32,34.2,1.11,-.23,9.01,-.71), s(36.8,39,1.18,-.13,8.94,-.83),
    s(40,42.6,.79,-.33,9.07,-.95), s(43.8,45.9,1.02,-.27,9.06,-.42), s(46.8,49.2,.43,-.39,8.59,-.29),
    s(50.6,53,1.12,-.10,8.93,-.74), s(53.4,57.5,1.95,-.05,8.99,-.86), s(62,64.6,1.95,-.05,8.99,-.61),
    // Out of the Listener's way, and back.
    s(67.7,69.9,1.95,-.05,9.52,-.86), s(71.3,73.4,1.95,-.05,8.99,-.66),
    s(74.4,77.2,1.95,.25,8.99,-.23,-.08), s(80.6,83.2,1.95,-.04,8.99,-.28),
    // Under the lamp once more, as in the old days. It comes from the side, so that one sees its face.
    s(84.8,87.6,.72,-1.44,9.32,-.62), s(92,93.8,1.06,-.91,9.42,-1.02,.62)
  ]
};

/** Who looks at what, for heads now and for eyes later: [from, until, what]. The
 * names are those of the players; 'glass' is one's own reflection, 'sea' the open water. */
export const looks={
  maker:[[26.9,41,'lamp'],[41,43.0,'lamp'],[43.0,43.8,'skeptic'],[43.8,44.7,'listener'],[44.7,47.2,'fish'],[47.2,52,'skeptic'],[52,58,'lamp'],[58,60.4,'glass'],[60.4,66.5,'lamp'],
    [66.5,75.6,'listener'],[75.6,85.6,'skeptic'],[85.6,89.9,'lamp'],[89.9,90.8,'listener'],[90.8,91.8,'listener'],[91.8,92.9,'skeptic'],[92.9,99,'listener']],
  listener:[[26.9,41.9,'lamp'],[41.9,43.6,'lamp'],[43.6,47.1,'fish'],[47.1,53,'skeptic'],[53,66,'maker'],[66,71.6,'sea'],[71.6,75.2,'sea'],
    [75.2,85,'skeptic'],[85,88.4,'lamp'],[88.4,90.6,'maker'],[90.6,91.7,'skeptic'],[91.7,93.2,'lamp'],[93.2,99,'skeptic']],
  skeptic:[[26.9,42,'lamp'],[42,45.6,'lamp'],[45.6,47,'fish'],[47,52,'lamp'],[52,58,'lamp'],[58,66.5,'maker'],[66.5,75.2,'listener'],
    [75.2,80.5,'glass'],[80.5,85,'sea'],[85,90.2,'lamp'],[90.2,90.9,'maker'],[90.9,91.5,'listener'],[91.5,93.4,'lamp'],[93.4,99,'listener']]
};
