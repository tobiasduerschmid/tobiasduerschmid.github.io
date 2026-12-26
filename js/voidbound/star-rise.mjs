// The star comes up over the green world. SUNK is how far it stands below its usual place over the edge of the world, along the
// way up from there, in pixels of the window (1600 x 900). All light follows from that one number: the air at the edge glows first,
// then the shell shows behind it, and its light runs over the clouds towards us. At 0 the sky is the one of planet.mjs, to the pixel.
//
// HIGHER is how much of that is the world and not the star: so far its edge stands above its usual place. The ship flies around the
// world and keeps her bow on the star. So at dawn the star and all of the sky stand still, and the world rolls away under them.
/** The upper edge of the shell touches the edge of the world. */
export const touches = 240;
/** The first glow in the air, and by night nothing of the star at all. */
const glows = 640, night = 900;
export { night as nightSunk };

const declarations = `
// The ring and the air are so bright that the exposure would hide a part of a dim. This much has to go for the same share on the screen.
float evenShare() { return pow(sunlight(),1.9); }
uniform float sunk;
uniform float higher;
// The angle by which the ship is still behind on her way around the world. The edge lies 1.05 of the lens's length away.
float behindBy() { return higher/1323.; }
const float rolls = .25;
// How far the storm and the clouds have wandered since the dawn, on the ground, which counts in hundredths of the world's radius.
uniform vec2 wandered;
// How far the star has come up, from the first edge of its shell to its usual place, and before that how near the dawn is.
float risen() { return clamp(1.-sunk/${touches}.,0.,1.); }
float dawning() { float t = clamp((${glows}.-sunk)/${glows-touches}.,0.,1.); return t*t; }
// Along the edge of the world, away from where the star comes up.
float asideOf(vec2 p) { return dot(p-vec2(1040.,628.),vec2(.983,.184)); }
// How much of the light of the day has come to a place that lies DEPTH below the edge.
float dayAt(vec2 p, float depth) {
  if (sunk <= 0.) return 1.;
  float up = risen(), front = 1900.*pow(up,2.6)+220.*up, away = max(0.,depth)+.42*abs(asideOf(p));
  return mix(smoothstep(0.,.30,up)*smoothstep(0.,1.,(front-away)/(24.+.5*front)),1.,smoothstep(.8,1.,up));
}
// The first light has come a long way through the air. It is red, then gold, and then white.
vec3 firstLight(float day) { return mix(vec3(1.22,.74,.40),vec3(1.),smoothstep(.40,1.,risen()))*mix(vec3(1.30,.40,.10),mix(vec3(1.25,.74,.40),vec3(1.),smoothstep(.45,1.,day)),smoothstep(.0,.55,day)); }
// The air at the edge: the light of the star goes round the world in it, red in the thick air below, then gold, and blue on top.
vec3 twilight(vec2 p, float depth) {
  if (sunk <= 0.) return vec3(0.);
  float near = dawning(), up = risen(), a = asideOf(p)/mix(130.,430.,near), arc = exp(-a*a)*near*(1.-smoothstep(.10,.85,up));
  float high = max(0.,-depth), grown = mix(.45,1.,near), below = exp(-max(0.,depth)/3.5);
  vec3 air = vec3(1.9,.40,.030)*exp(-high/(5.*grown))+vec3(1.25,.62,.13)*exp(-high/(11.*grown))*(1.-exp(-high/3.))+vec3(.05,.24,.55)*exp(-high/(34.*grown))*(1.-exp(-high/14.));
  return 1.5*air*arc*below;
}
// How much of its blue the air has at this place. By night a faint line is left.
float airLit(vec2 p) {
  if (sunk <= 0.) return 1.;
  float up = risen(), a = asideOf(p)/(200.+500.*dawning()+2600.*up*up), arc = exp(-a*a);
  return mix(.045,1.,max(arc*(.07*dawning()+.85*smoothstep(.10,.60,up)),smoothstep(.55,1.,up)));
}
`;
// Clouds stand in each other's light as long as the star is low. DRIFTED is a place on the chart of the clouds.
const shadows = `
float longShadow(vec2 drifted) {
  float up = risen(), hidden = 0., reach = 3.4*(1.-up)+.15;
  if (sunk <= 0. || compact) return 1.;
  float own = textureLod(forms,chartAt(drifted),1.).r;
  // The star is wide, so a shadow gets softer and weaker on its way. Every pixel takes its samples at other places.
  float shift = lattice(gl_FragCoord.xy).x;
  for (int i = 0; i < 12; i++) {
    float t = (float(i)+shift)/12.;
    hidden += max(0.,textureLod(forms,chartAt(drifted+vec2(.18,.98)*reach*t),1.+3.*t).r-.6*own)*(1.-.8*t)/12.;
  }
  return mix(1.,exp(-7.*hidden),.85*smoothstep(1.,.55,up));
}
`;
const change = (text, from, to) => { if (text.split(from).length !== 2) throw new Error('The sky has changed: '+from.slice(0, 50)); return text.replace(from, () => to); };
// In a dim the bright clouds would lose less than the dark sea, because the exposure flattens what is bright. So the day is worked out
// in full light, and then all of it loses the same share on the screen. What shines of its own by night does not take part.
const dimming = `
vec3 dimmed(vec3 surface, float daylight) {
  float left = mix(1.,sunlight(),smoothstep(0.,.22,daylight));
  return left < 1. ? -log(1.-(1.-exp(-1.32*surface))*left)/1.32 : surface;
}
`;
function evenly(sky) {
  const from = sky.indexOf('vec3 planet(vec2 p,'), to = sky.indexOf('// The shell of plates around the star, from the pictures');
  const day = [
    ['  surface *= dark;', '  surface = dimmed(surface*dark,daylight);'],
    ['  surface += sunbeam*reflection', '  surface += sunlight()*sunbeam*reflection'],
    ['return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*dayFill(daylight)*dark,haze*.9);', 'return mix(surface,dimmed(vec3(.067,.284,.636)*(.15+.85*daylight)*dark,daylight),haze*.9);'],
  ].reduce((text, [a, b]) => change(text, a, b), sky.slice(from, to).replaceAll('sunlight()', '1.').replaceAll('*dayFill(daylight)*(', '*('));
  return change(sky.slice(0, from), '*dayFill(daylight);', ';')+dimming+day.replaceAll('*dayFill(daylight)', '')+sky.slice(to);
}
/** SKY is a shader or a part of one with the text of planet.mjs in it. Hand SUNK over with tellFarther of orbit-view.mjs. */
export const withRising = sky => evenly([
  ['// The world below is one shallow green ocean', declarations+'\n// The world below is one shallow green ocean'],
  ['vec3 planet(vec2 p,', shadows+'vec3 planet(vec2 p,'],
  // The ground belongs to the world and comes towards us as it rolls. A whole orbit in seconds would make the lit clouds flicker, so it goes only that share of the way that ROLLS says.
  ['length(ground)));', 'length(ground+vec2(0.,rolls*99.*sin(behindBy())))));'],
  ['down*radius-left;', 'down*radius;\n  center += (cos(behindBy())-1.)*center+sin(behindBy())*(forward*radius-down*tangent)-left;'],
  ['vec2 drifted = ground-windDrift(time);', 'ground += vec2(0.,(1.-rolls)*99.*sin(behindBy()))-wandered;\n  vec2 drifted = ground-windDrift(time);'],
  [': .05+.95*smoothstep(326.,1060.,p.x);\n  float glint', ': .05+.95*smoothstep(326.,1060.,p.x);\n  float day = dayAt(p,depth), dark = mix(.46,1.,max(day,smoothstep(.75,1.,risen())));\n  daylight *= sunk > 0. ? day*longShadow(drifted) : 1.;\n  float glint'],
  ['reflection)*sunlight();\n  vec3 sea = ocean(chart.b,daylight);', 'reflection)*sunlight()*firstLight(day);\n  vec3 sea = ocean(chart.b,daylight);'],
  ['  vapor += peach*daylight*', '  // What stands high has the light before the sea below it.\n  vapor += peach*firstLight(day)*mix(daylight,1.35*sqrt(daylight),sunk > 0. ? smoothstep(1.,.45,risen()) : 0.)*'],
  ['  surface += curtains(p,depth,dusk)*(1.-.6*sky.x);', '  surface *= dark;\n  surface += curtains(p+vec2(.184*higher,0.),depth,dusk)*(1.-.6*sky.x)*mix(1.5,1.,risen());'],
  ['return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*dayFill(daylight),haze*.9);\n}\n\n// The shell', 'return mix(surface,vec3(.067,.284,.636)*(.15+.85*daylight)*dayFill(daylight)*dark,haze*.9);\n}\n\n// The shell'],
  ['  vec2 sun = planetSun(0.,time);\n  // A sphere', '  vec2 sun = planetSun(0.,time)-(sunk-higher)*vec2(-.184,.983);\n  // A sphere'],
  // The gas and the ringed planet are as faint as the eye finds them by night. Only the small stars stand out.
  ['dazzled(off);', 'dazzled(off);\n    float eye = mix(.26,1.,smoothstep(0.,.9,risen()));\n    if (sunk > 0.) rgb = rgb/eye*mix(.30,1.,risen())+(1.-risen())*(.55*stars(p+636.,82.,1.37,.21)+.25*stars(p+118.,27.,.79,.24))/eye;'],
  ['rgb = ringed(rgb,near,sun);', 'rgb = ringed(rgb,near,sun);\n    rgb *= eye;'],
  ['p.x))*sunlight();\n  vec3 scattering', 'p.x))*evenShare()*airLit(p);\n  vec3 before = twilight(p,depth);\n  lit *= 1.-.85*min(1.,before.r);\n  vec3 scattering'],
  ['  rgb += dawn(off,depth);\n', '  rgb += dawn(off,depth)*(sunk > 0. ? dawning()*mix(exp(-max(0.,depth)/7.),1.,smoothstep(.35,1.,risen())) : 1.)+before;\n'],
  ['+vec3(.150,.140,.175));\n    float before = q.y', '+vec3(.150,.140,.175)*evenShare());\n    float before = q.y'],
  ['*open*sunlight()+1.3*ringEmber(orbit)+vec3(.150,.140,.175)*evenShare', '*open*evenShare()+1.3*ringEmber(orbit)+vec3(.150,.140,.175)*evenShare'],
].reduce((text, [from, to]) => change(text, from, to), sky));
