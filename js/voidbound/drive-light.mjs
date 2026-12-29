import { keelPoint } from './wanderer-frame.mjs';

// The rings of the jump drive while they take up charge, and their light on
// the ship. Needs driveClock, archShape and passageCourse. KEEL is a
// place measured from the stern along the keel.
export const driveLight = `
const vec3 bowTip = vec3(${keelPoint([1286,378,0]).map(v => v.toFixed(2)).join(',')});
// Which arch a part belongs to, or -1. Other parts share their materials.
int archOf(vec3 keel) {
  for (int i=0;i<2;i++) {
    vec4 arch = arches[i];
    vec2 q = vec2(arch.y-keel.y,keel.z)/arch.zw;
    if (abs(keel.x-arch.x) < 34. && dot(q,q) > .62) return i;
  }
  return -1;
}
// TURN is the angle around the ring, 0 at its crown and .5 below the keel. The
// current enters at the feet of the arch. With every step it stands higher in
// the arch and deeper in the arms. Only the band inside the ring glows.
vec3 chargedBand(vec3 idle, vec3 keel, float turn, float t) {
  int i = archOf(keel);
  if (i < 0) return idle;
  // After the jump the rings cool down to darkness, not back to blue.
  idle *= 1.-smoothstep(collapseAt,emergedAt,t);
  vec2 both = archCharge(t);
  float charge = i == 0 ? both.x : both.y;
  float height = fromFeet(turn), awake = smoothstep(0.,.06,charge);
  float filled = awake*smoothstep(height-.03,height+.05,1.09*charge);
  float level = exp2(-abs(1.09*charge-height)*26.)*step(charge,.995)*awake;
  float strain = tension(t);
  // An even band of amber. Brighter than this it would burn out to white.
  vec3 hot = vec3(1.22,.58,.075)*(.95+.1*strain)*(.55+.45*smoothstep(0.,.8,charge));
  return mix(idle*mix(1.,.62,smoothstep(0.,.2,charge)),hot,filled)+gold*.6*level;
}
// The lamps are wired in sections. Each has its own draw from 0 to 1.
float sectionLuck(vec3 keel) {
  float section = floor(keel.x/70.)+13.*floor(keel.y/60.)+31.*floor(keel.z/60.);
  return fract(sin(section*12.9898+4.1)*4375.85);
}
bool fedByDrive(float material) {
  return material == 7. || material == 8. || material == 20. || material == 21. || material == 30. || material == 31.;
}
// The share of light after the repair of the air. What the drive feeds only
// glows, as long as the drive is offline. The cabins have been dark. Their decks
// get light again up to WAKING, a place along the keel that runs to the bow.
float powerBack(float material, vec3 keel, float waking) {
  if (fedByDrive(material)) return .2;
  float luck = sectionLuck(keel), since = (waking-keel.x-85.*luck)/70.;
  // A lamp catches at once and then warms up.
  float lit = .55*smoothstep(0.,.12,since)+.45*smoothstep(.1,1.6,since);
  return mix(material == 6. && luck > .62 ? .5 : .015,1.,lit);
}
// What is left of the light that the drive and the engines feed, once the rock
// has cut the power: 1 at first. The lamps falter twice, each section in its
// own time, and then one section after another goes out from the impact to the
// stern. Some of the lamps have cells of their own.
float powerLeft(float material, vec3 keel, float t) {
  float s = sinceHit(t);
  if (s <= 0.) return 1.;
  float luck = sectionLuck(keel);
  if (fedByDrive(material)) return 1.-smoothstep(.05+.75*luck,.24+.85*luck,s);
  float late = s-.35*luck;
  float falter = .8*smoothstep(.04,.14,late)*(1.-smoothstep(.24,.42,late))
               + .65*smoothstep(.72,.84,late)*(1.-smoothstep(.94,1.12,late));
  float dark = smoothstep(1.5,2.3,s-.0011*abs(strikePoint.x-keel.x)-.3*luck);
  bool cells = material == 6. && luck > .62;
  return (1.-falter)*(1.-(cells ? .45 : .99)*dark);
}
// The beam that opens the passage lights the bow, her name and the edge of
// the fore ring from ahead. It is a line, so it also reaches past an edge.
vec3 beamGlow(vec3 keel, vec3 normal, vec3 mirrored, float t) {
  vec2 beam = beamLight(t);
  float power = .55*beam.x+.75*beam.y;
  if (power <= 0.) return vec3(0.);
  vec3 d = bowTip+vec3(30.,0.,0.)-keel;
  float away = dot(d,d);
  d *= inversesqrt(away);
  float lit = max(0.,(dot(normal,d)+.35)/1.35)+.7*pow(max(0.,dot(mirrored,d)),10.);
  return vec3(.42,.62,1.)*power*lit*2.1/(1.+away/52000.);
}
// The light of both rings on a plate. It comes from the nearest place of each.
// The streaks inside send a soft shine of blue and gold along with them.
vec3 archGlow(vec3 keel, vec3 normal, vec3 mirrored, float t) {
  vec2 charge = archCharge(t);
  float sum = 0., share = spinShare(t);
  // Dark rings light nothing.
  if (charge.x+charge.y+share < .001) return vec3(0.);
  vec2 spin = ringSpin(t);
  vec3 shine = vec3(0.);
  for (int i=0;i<2;i++) {
    float a = ringAngle(arches[i],keel);
    vec3 d = onArch(arches[i],a)-keel;
    float away = dot(d,d);
    d *= inversesqrt(max(away,1.));
    float lit = max(0.,dot(normal,d))+.8*pow(max(0.,dot(mirrored,d)),12.);
    lit /= 1.+away/5200.;
    sum += charge[i]*lit;
    float passing = .5+.5*cos(2.*a-12.5663706*spin[i]);
    shine += lit*mix(vec3(.10,.42,1.),gold,smoothstep(.2,.8,passing));
  }
  return mix(deepGold,gold,.5)*sum*(1.25+.35*tension(t))+.42*share*shine;
}
`;
