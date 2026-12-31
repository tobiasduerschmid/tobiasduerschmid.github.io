// Who is where in the garden, second by second: the day of the gardeners (406 to 425 s) and the last evening
// (482 to 523 s). Seconds of the film. Places in metres on the bed: x to the right, y up, z towards the lens.
//
// One line is one change of place, and film-swim-course.mjs finds the strokes for it.
// A station: [leave, at, place, nose, back, strokes]. Without a nose it faces the way it swims.
export const stations=rows=>rows.map(([leave,at,place,nose,back,strokes])=>({leave,at,place,nose,back,strokes}));

// ---------------------------------------------------------------- by day

/** The stem that lay on the sand, and the ripple that a palm strokes smooth. */
export const nurslingAt={at:[-1.9,2.86],towards:[.96,0,.24],size:1.12};
export const rippleAt={at:[1.85,3.0],along:[-.80,-.60],strokes:[[406.55,407.75],[408.75,409.95],[411.2,412.6]]};

/** The way of the lamp to the table, and the little one that will not let it out of sight. */
export const bearer=stations([
  [,400,[-5.9,2.95,2.9],[.30,-.12,-1],[0,1,0]],
  [404.6,409.8,[-4.6,2.35,-1.6],,,3],
  [409,414.4,[-2.5,1.95,-6.9],,,3],
  [414.2,417.4,[-1.62,1.86,-9.0],[.1,-.2,-1],[0,1,.1]]
]);
export const follower=stations([
  [,400,[-7.6,3.6,3.0],[.5,-.1,-1],[0,1,0]],
  [405.0,408.6,[-7.0,3.4,-.4],,,3],
  [408,411.4,[-6.3,3.3,-3.2],,,2],
  [411,415,[-4.9,3.3,-6.4],,,3],
  [414.8,417.6,[-4.3,3.0,-8.4],[.75,-.25,-.7],[0,1,.1]]
]);

/** Those who only pass by: the number of the guest, its size, and its way. */
export const passing=[
  {guest:0,size:1.12,way:stations([[,400,[-9.6,3.3,-6.2],[1,0,-.1]],[403.6,411,[-1.2,5.45,-11.75],,,4],[410.4,419,[9.5,5.9,-11.9],,,4]])},
  {guest:10,size:1.08,way:stations([[,400,[10.8,3.4,-10.2],[-1,.05,-.2]],[405,412.4,[3.9,3.1,-13.8],,,4],[412,420,[-5.2,3.6,-14.8],,,4]])},
  {guest:11,size:1.05,way:stations([[,400,[8.7,2.5,-6.4],[-.7,-.2,.4]],[409.6,412.4,[7.4,2.35,-5.2],[-.8,-.35,.3]],[415,422,[1.2,3.0,-10.4],,,3]])},
  {guest:13,size:.66,way:stations([[,400,[9.7,3.1,-7.4],[-.8,-.1,.3]],[410.4,413,[8.5,2.7,-6.2],[-.8,-.3,.3]],[415.6,422.4,[2.7,3.4,-11.3],,,4]])}
];

/** Who looks at what by day, heads and eyes: [from, until, what]. They are careful people, and look up at the surface now and then as if to make sure. */
export const dayLooks={
  lifter:[[405,408.75,'bud'],[408.75,409.25,'smoother'],[409.25,409.75,'surface'],[409.75,414.6,'bud'],[414.6,426,'surface']],
  smoother:[[405,407.9,'palm'],[407.9,408.6,'surface'],[408.6,410.1,'palm'],[410.1,410.5,'edge'],[410.5,410.9,'start'],[410.9,412.8,'palm'],[412.8,413.3,'edge'],[413.3,414.2,'lifter'],[414.2,426,'surface']],
  bearer:[[405,407.2,'lamp'],[407.2,407.9,'surface'],[407.9,412,'table'],[412,426,'lamp']],
  follower:[[405,409.3,'lamp'],[409.3,410.2,'surface'],[410.2,426,'lamp']]
};

// ---------------------------------------------------------------- the last evening

/** One feeds a child from a bowl. PLACE is where the grown one is; everything else hangs on it. */
export const supper={
  parent:{guest:17,size:1.1},child:{guest:18,size:.70},
  place:[2.35,3.06,-4.75],
  // Each bite: when the hand takes it out of the bowl, when it is at the mouth, when it has gone.
  bites:[{takes:486.0,offers:487.4,gone:488.45},{takes:489.2,offers:490.3,gone:491.0}],
  // When the light comes, the bowl is forgotten and sinks.
  forgets:492.15
};
/** Two whose wing tips touch while they circle: round which place, about which axis, from when to when. */
export const circle={guests:[7,10],size:1.1,round:[-.35,4.0,-6.9],axis:[.24,.56,.80],from:478,turns:1.35,parts:[490.75,491.55]};

/** From the wonder to the joy: where somebody swims, one place after the other, each stroke before the last one is over.
 *  FROM: when it begins. EVERY: seconds between two strokes. PATH: places, and where the nose and the back look. On the way
 *  they bank towards the lens, for a wing seen from its edge is only a line. */
export const dance=(from,every,path)=>stations(path.map(([place,nose,back=[.32,.55,.8]],i)=>[from+i*every,from+i*every+Math.max(2,every+.85),place,nose,back,1]));
const toUs=[[.62,.10,.75],[-.1,1,-.1]];
/** Those whose joy has a way of its own, by the number of the guest. */
export const dances={
  // One races along the table, over the lamps, round its end and back behind it, and a child after it.
  15:dance(492.7,1.15,[[[-4.4,3.2,-7.3]],[[-1.2,2.35,-10.1]],[[2.7,2.4,-10.4]],[[5.9,2.7,-11.7]],[[3.4,3.6,-13.6]],[[-1.4,4.1,-13.9]]]),
  16:dance(494.8,1.15,[[[-1.4,3.7,-9.3]],[[1.8,2.5,-10.3]],[[5.0,2.6,-10.9]],[[5.6,3.2,-13.0]],[[2.6,3.4,-13.7]]]),
  // This one tumbles over the heads of the others.
  19:dance(493.0,1.25,[[[6.2,5.0,-5.2]],[[5.2,6.4,-6.6]],[[6.0,5.2,-4.2],...toUs],[[7.2,4.5,-5.2]],[[6.6,6.0,-6.2]]]),
  4:dance(493.2,1.3,[[[-4.5,5.2,-9.9]],[[-4.6,4.7,-8.65]],[[-4.95,5.3,-9.52],...toUs],[[-3.68,4.91,-8.58]],[[-4.31,5.25,-9.28]]]),
  5:dance(493.3,1.25,[[[-2.35,6.4,-11.7]],[[-2.7,6.2,-8.6],...toUs],[[-4.6,7.0,-9.6]],[[-3.2,7.4,-11.0]],[[-1.9,6.4,-9.2],...toUs]])
};
/** The child shoots up through the light, across, and down before our eyes. The grown one is after it all the way. */
export const chase={
  child:dance(492.9,1.2,[[[3.4,5.36,-3.8]],[[.65,6.2,-2.72]],[[.55,5.75,-1.85],...toUs],[[1.6,4.2,-1.2],...toUs],[[2.9,4.5,-2.6]],[[3.4,5.2,-4.8]]]),
  parent:dance(494.0,1.2,[[[2.2,3.5,-5.0]],[[1.5,4.26,-4.3]],[[.80,4.12,-3.38]],[[2.45,3.63,-4.98],...toUs],[[3.05,3.43,-5.27]]])
};
/** The two friends seize each other's hands and spin, over this place, from when to when. */
export const whirl={round:[3.85,4.12,-6.9],rises:.10,from:493.3,until:499.4,speed:2.53};

/** The one who stayed. He is the first to notice, and the only one who leaves. */
export const skeptic=stations([
  [,470,[-.62,2.32,-3.2],[-.74,.21,-.40],[.13,.84,1]],
  [475.5,478.6,[-.40,2.44,-3.42],[-.62,.16,-.55],[.1,.9,.9]],
  [483.6,486.8,[-.72,2.30,-3.28],[-.80,.24,-.30],[.16,.84,1]],
  // Light from above.
  [489.78,492.3,[-.46,2.78,-3.48],[-.10,1,-.42],[.05,.45,1],1],
  // Its friends! It whirls round once, so that everybody sees its face.
  [493.4,495.35,[-1.25,3.45,-3.9],[.05,1,-.1],[.95,.1,.1],1],
  // Its face to us, laughing, before it turns on.
  [494.45,496.4,[-.1,3.5,-1.4],[.62,.14,.76],[-.12,1,-.1],1],
  [495.7,497.65,[-1.2,3.3,-3.1],[-.2,1,.1],[-.95,.1,.2],1],
  [496.6,498.7,[-.75,3.0,-3.45],[-.1,1,-.3],[0,.42,1],1],
  [497.6,499.6,[-.34,2.92,-3.45],[.16,.97,-.36],[.12,.42,1]],
  // It's already on its way up. One line is one stroke now, and they come faster and faster.
  [499.6,503,[-.16,4.0,-4.1],[.20,.94,-.36],[-.05,.38,1],1],
  [501.4,504.7,[.05,5.3,-5.1],[.24,.92,-.38],[.12,.38,1],1],
  [503.1,506.2,[-.10,6.2,-5.8],[.30,.88,-.36],[0,.40,1],1],
  // Beside the white beam and not in it, so that the skin keeps its colours.
  // One look back at the garden and at the others.
  [504.5,507.2,[-.05,6.7,-6.3],[.82,.52,-.20],[-.38,.70,.8],1],
  [506.5,509.6,[-0.20,7.5,-7.72],[0.24,.91,-.39],[0.1,.42,1],1],
  [508.1,511.2,[0.16,8.4,-8.24],[0.23,.91,-.39],[-0.16,.42,1],1],
  [509.6,512.7,[0.32,9.2,-8.70],[0.22,.91,-.39],[0.16,.42,1],1],
  [511,514.1,[0.44,9.9,-9.11],[0.21,.91,-.39],[-0.14,.42,1],1],
  [512.4,515.35,[0.73,10.55,-9.48],[0.20,.91,-.39],[0.18,.42,1],1],
  [513.75,516.7,[1.00,11.15,-9.83],[0.19,.91,-.39],[-0.12,.42,1],1],
  [515.1,518.05,[1.25,11.7,-10.15],[0.18,.91,-.39],[0.14,.42,1],1],
  [516.4,519.35,[1.50,12.25,-10.47],[0.17,.91,-.39],[-0.12,.42,1],1],
  [517.65,520.55,[1.77,12.85,-10.81],[0.16,.91,-.39],[0.12,.42,1],1],
  [518.9,521.8,[2.18,13.5,-11.19],[0.15,.91,-.39],[0.32,.42,0.95],1],
  [520.1,523,[2.59,14.15,-11.57],[0.14,.91,-.39],[0.32,.42,0.95],1],
  [521.3,524.2,[3.01,14.8,-11.94],[0.13,.91,-.39],[0.32,.42,0.95],1]
]);

/** Who looks at what on the last evening. The other guests at the table have theirs in film-garden-joy.mjs, worked out from the moment when each one sees the light. */
export const eveningLooks={
  skeptic:[[470,484,'circle'],[484,489.7,'child'],[489.7,494.3,'light'],[494.3,496.5,'us'],[496.5,498.4,'child'],[498.4,505.1,'above'],[505.1,507,'child'],[507,530,'above']],
  parent:[[470,491,'child'],[491,493.4,'light'],[493.4,500.4,'child'],[500.4,530,'skeptic']],
  child:[[470,486.4,'bowl'],[486.4,491.3,'bite'],[491.3,495.6,'light'],[495.6,500.5,'parent'],[500.5,530,'skeptic']],
  one:[[470,490.7,'other'],[490.7,493,'light'],[493,500.4,'other'],[500.4,530,'skeptic']],
  other:[[470,491.4,'one'],[491.4,493.2,'light'],[493.2,500.4,'one'],[500.4,530,'skeptic']]
};

/** Whose eyes are sharp, as film-face-focus.mjs wants it: [from, whom]. null leaves the focus where the camera has it, on a flower. */
export const dayFocus=[[405,'lifter'],[413.1,null]];
export const eveningFocus=[[480,null],[486.45,['parent','child']],[491.2,'skeptic'],[493.5,['one','other']],[494.8,'skeptic'],[497.15,'child'],[498.7,'skeptic']];
