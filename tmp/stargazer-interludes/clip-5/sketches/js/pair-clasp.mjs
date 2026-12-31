// The fitted still pose is the reference for the glass hand and the
// spacing of the palms. The moving grip has to work through both turns
// of the child, with the adult's two thumbs opposing the smaller hand.
// Angles are in radians in the joint frames of tools/models/pair_hands.py.
export function movingGrip(fit) {
  const place=fit.place.map(row=>row.slice());
  // Seat the small pads against the hollow of the large palm. They stay
  // less than a millimetre off the skin as the forearms turn beneath it.
  place[1][3]=-.0595;
  const big=[
    [.85,.691,1.08,.77,.62],
    [.38,.195,.44,.31],
    [-.01,.105,.255,.22],
    [-.14,-.001,.10,.19],
    [-.295,-.065,.14,.20],
    [.92,.524,1.08,.84,.68]
  ];
  const thumb=[.54,-.38,.51,.21,.205];
  const small=[thumb,...fit.small.slice(1,5),thumb];
  // Fitted once more on 30 December 2026 to the rounder fingers of js/pair-soft-hands.mjs, joint by joint until js/pair-overlaps.mjs finds
  // skin on skin (tools: lab/ship-overlaps.html). By so much the two outer joints of each finger close farther than in the tables above.
  const closer=(fingers,by)=>fingers.map((joints,digit)=>joints.map((bend,i)=>i<joints.length-2?bend:bend+by[digit]));
  // The four long fingers lie round the small forearm: a little more bend at the knuckle and the next joint.
  const round=big.map((joints,digit)=>digit%5?joints.map((bend,i)=>bend+[0,.082,.04,0][i]):joints);
  return {big:closer(round,[.42,0,0,0,0,.38]),small:closer(small,[.08,0,0,0,0,0]),place,glass:fit.glass};
}
