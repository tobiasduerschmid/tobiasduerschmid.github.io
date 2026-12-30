// The fitted still pose is the reference for the glass hand and the
// spacing of the palms. The moving grip has to work through both turns
// of the child, with the adult's two thumbs opposing the smaller hand.
// Angles are in radians in the joint frames of tools/models/pair_hands.py.
export function movingGrip(fit) {
  const place=fit.place.map(row=>row.slice());
  // Seat the small pads against the hollow of the large palm. They stay
  // less than a millimetre off the skin as the forearms turn beneath it.
  place[1][3]=-.05595;
  const big=[
    [.85,.691,1.08,.77,.62],
    [.38,.195,.44,.31],
    [-.01,.118,.28,.24],
    [-.14,-.001,.10,.19],
    [-.295,-.065,.14,.20],
    [.92,.524,1.08,.84,.68]
  ];
  const thumb=[.54,-.38,.51,.21,.205];
  const small=[thumb,...fit.small.slice(1,5),thumb];
  return {big,small,place,glass:fit.glass};
}
