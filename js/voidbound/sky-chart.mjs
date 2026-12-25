// The chart of the weather and the sea around the ship on her first orbit. It is
// drawn the way the ship sees the ground: one axis is the bearing, the other the
// logarithm of the distance. So a texel is about as large as a pixel wherever one
// looks, and nothing in it repeats. Places on the ground are in hundredths of the
// radius of the planet, from the point below the ship, y towards the star.
const nearest = .55, farthest = 20.5;
// The bearing that has the finest texels, and how far to its sides they stay fine, in
// radians. The seam lies behind the ship, where no shot looks.
const middle = -.15, fine = 1.5;
const bent = bearing => bearing/Math.sqrt(1+(bearing/fine)**2);
const number = value => value.toFixed(6);

export const skyChart = `
const float nearest = ${number(nearest)}, reach = ${number(Math.log(farthest/nearest))};
// Ground at a slant is short in the picture, so the rows far away stand wider apart.
const float closer = 1.6;
const float chartMiddle = ${number(middle)}, chartFine = ${number(fine)}, chartWide = ${number(2*bent(Math.PI))};
vec2 chartAt(vec2 ground) {
  float bearing = mod(atan(ground.x,ground.y)-chartMiddle+3.14159265,6.2831853)-3.14159265, turned = bearing/chartFine;
  // Only who has left the ship sees what lies nearer or farther than the chart. There it goes on mirrored.
  float far = .5*log(max(1e-6,dot(ground,ground))/(nearest*nearest))/reach;
  far = abs(mod(far+1.,2.)-1.);
  return vec2(.5+bearing/(chartWide*sqrt(1.+turned*turned)),1.-pow(1.-clamp(far,.001,.999),closer));
}
vec2 groundAt(vec2 chart) {
  float across = (chart.x-.5)*chartWide, turned = across/chartFine;
  float bearing = chartMiddle+across/sqrt(max(1e-4,1.-turned*turned));
  return nearest*exp(reach*(1.-pow(1.-chart.y,1./closer)))*vec2(sin(bearing),cos(bearing));
}
// The wind carries clouds and sea along, and in a long stay comes back. So the
// ship never leaves the chart.
vec2 windDrift(float seconds) { return vec2(-.5,.056)*sin(.0155*seconds); }`;
