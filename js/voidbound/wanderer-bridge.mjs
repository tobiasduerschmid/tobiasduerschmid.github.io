// Command deck of the fourth film's ship.bin. Adjacent hull details sit
// inside the foot of the tower, so a spatial crop would bring them along.
// Each batch contains indexed quads in construction order. Ends exclusive.
export const bridgeQuads = {
  5: [13882,20822], 12: [6998,7087], // gallery plating, buttresses and spires
  19: [3486,3994], 26: [1516,1547], // neck and instruments
  30: [1501,1861], 32: [2565,3540], // glass and luminous rims
  49: [1396,2867],                  // handrails and roof equipment
};

// The complete chamber including its guide lights, without the broad
// collar of the other hull. Like the bridge, these are contiguous ranges
// of quads in ship.bin, grouped by material and by section of the ship.
export const hallQuads = {
  2:[9753,13667], 3:[9139,12496], // walls
  16:[3746,6107], 17:[3556,5715], 28:[2624,3216], // inner rim and machinery
  30:[1493,1501], 32:[0,1413], 34:[0,2006], // gallery, lights and deck
  39:[1557,1786], 40:[1584,1760], 46:[2796,3985], 47:[3612,4737], 58:[0,2489],
};
