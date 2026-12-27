// What stands far behind the ship when she is seen from outside: the band of the Milky Way, and the remnant of a star that burst. Directions are those of the sky
// of the bridge window. The text goes into a painter that already holds orbitAround of planet.mjs, whose noises and stars it uses.

const unit = v => v.map(x => x/Math.hypot(...v)), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const literal = way => `vec3(${way.map(v => v.toFixed(5)).join(',')})`;

// The band of the Milky Way crosses the sky behind the ship, close to the Sun, and from there runs down to starboard. Before her it lies below the edge of the
// planet. ALONG it, ACROSS it and its MIDDLE, where it passes the Sun.
function bandThrough(homeWay) {
  const middle = unit([homeWay[0], homeWay[1]-.03, homeWay[2]]), level = unit(cross(middle, [0, 1, 0])), up = cross(level, middle), falls = 38*Math.PI/180;
  const along = level.map((v, i) => v*Math.cos(falls)-up[i]*Math.sin(falls));
  return { along, across:cross(along, middle), middle };
}
const milkyWay = band => `
// How much of the sky is free in this direction, above the edge of the green world. See outsideShip in planet.mjs.
float aboveTheEdge(vec3 ray) {
  vec3 forward = normalize(vec3(planetHorizon(0.,time)-frame*.5,lens)), down = normalize(cross(vec3(1.,.187,0.),forward));
  return smoothstep(0.,-.02,dot(ray,forward*.144+down*sqrt(1.-.144*.144))-.144);
}
float bandNoise(vec2 p) { return .52*noise(p)+.27*noise(p*2.1+7.)+.14*noise(p*4.3+19.)+.07*noise(p*8.9+31.); }
// Its glow is the light of stars too faint to tell apart, with dust before it in torn lanes.
vec3 milkyWay(vec3 ray) {
  float off = dot(ray,${literal(band.across)}), ahead = dot(ray,${literal(band.middle)});
  if (ahead < .1 || abs(off) > .42) return vec3(0.);
  float a = atan(dot(ray,${literal(band.along)}),ahead), large = bandNoise(vec2(a*3.1+3.,off*5.)), fine = bandNoise(vec2(a*13.+40.,off*17.));
  off += .05*(large-.5);
  float wide = .085+.05*exp(-a*a*3.), glow = exp(-off*off/(wide*wide))*(.45+1.1*large*large)+.20*exp(-abs(off)/.15);
  float torn = bandNoise(vec2(a*6.3+off*4.,off*26.+11.)), dust = smoothstep(.44,.68,torn+.35*(fine-.5))*exp(-pow((off+.008)/.075,2.));
  glow *= (1.-.80*dust)*(.40+1.2*fine);
  vec3 seen = glow*mix(vec3(.088,.122,.205),vec3(.205,.170,.142),exp(-off*off/(.4*wide*wide))*(.45+.55*exp(-a*a*2.)));
  vec2 at = vec2(a,off)*1260.;
  return smoothstep(.42,.26,abs(dot(ray,${literal(band.across)})))*smoothstep(.1,.42,ahead)*(seen+min(1.,1.5*glow)*(1.-.7*dust)*(stars(at,4.4,.42,.38)*.62+stars(at+300.,12.,.66,.32)*.95));
}`;
// The star that burst here long ago has left a bubble of gas, thin as a skin. One sees it most at its rim, where one looks along the skin, and there it glows in fine
// threads: blue where it runs into the thin gas around it, red where it has cooled behind. Its hollow is dark. The ship floats before it when she is alone.
const bubble = (() => {
  const degrees = Math.PI/180, azimuth = -38.885*degrees, rise = 20.92*degrees;
  const middle = [Math.sin(azimuth)*Math.cos(rise), Math.sin(rise), Math.cos(azimuth)*Math.cos(rise)], side = unit([middle[2], 0, -middle[0]]);
  return { middle, side, up:cross(middle, side) };
})();
const remnant = `
float corner(vec3 i) { return lattice(i.xy+i.z*vec2(37.,17.)).x; }
float lump3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  vec4 low = vec4(corner(i),corner(i+vec3(1.,0.,0.)),corner(i+vec3(0.,1.,0.)),corner(i+vec3(1.,1.,0.))), high = vec4(corner(i+vec3(0.,0.,1.)),corner(i+vec3(1.,0.,1.)),corner(i+vec3(0.,1.,1.)),corner(i+1.));
  vec4 v = mix(low,high,f.z); return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
// Threads: thin lines where a noise crosses its middle. X is the threads, Y the gas around them.
vec2 threads(vec3 q) {
  vec3 bent = q+.42*(vec3(lump3(q*2.1),lump3(q*2.1+13.),lump3(q*2.1+29.))-.5);
  float a = lump3(bent*2.6+5.), b = lump3(bent*5.7+17.), c = lump3(bent*12.+41.);
  float line = pow(1.-abs(2.*a-1.),9.)+.65*pow(1.-abs(2.*b-1.),7.)*(.3+a)+.35*pow(1.-abs(2.*c-1.),5.)*(.2+b);
  return vec2(line,.6*a+.4*b);
}
vec3 bubbleOf(vec3 ray) {
  // Towards the star its glare drowns the bubble.
  float clear = smoothstep(-.25,-.37,ray.x/length(ray.xz)), ahead = dot(ray,${literal(bubble.middle)}); if (ahead < .78 || clear == 0.) return vec3(0.);
  // It is drawn out a little, and dented where it has met thicker gas.
  vec2 at = turn(.24)*vec2(dot(ray,${literal(bubble.side)}),dot(ray,${literal(bubble.up)}))/ahead/vec2(.50,.345);
  float bearing = atan(at.y,at.x), c = cos(bearing), s = sin(bearing), dent = 1.+.24*(lump3(vec3(c,s,3.)*1.1+9.)-.5)+.12*(lump3(vec3(c,s,8.)*3.1)-.5);
  at /= dent; float r = length(at), rim = sqrt(max(0.,1.-r*r));
  if (r > 1.3) return vec3(0.);
  // How far one looks along the skin, before and behind.
  float skin = min(3.4,.42/max(.02,rim))*smoothstep(1.02,.985,r);
  // The threads run along the rim, as the shock has combed them.
  vec3 combed = vec3(c*r*1.05,s*r*1.05,rim*1.5)+vec3(0.,0.,1.9*r);
  vec2 fore = threads(combed), aft = threads(vec3(combed.xy*.9,-combed.z)+7.);
  // It is not equally thick everywhere: one side has run into a cloud and burns brightly.
  float gaps = lump3(vec3(c,s,21.)*2.3), thick = mix(.10,1.35,smoothstep(-.8,.95,sin(bearing-.9)+1.5*(gaps-.5)))*mix(1.,smoothstep(.18,.5,gaps),smoothstep(.8,1.,r));
  float light = (fore.x+aft.x)*skin*thick, gas = (fore.y+aft.y)*skin*skin*.30*thick;
  // Outside of the rim a faint blue shock runs ahead.
  float shock = exp(-max(0.,r-1.)*22.)*smoothstep(.97,1.02,r)*smoothstep(1.3,1.15,r)*.35*thick;
  vec3 hot = vec3(.20,.42,1.), cooled = vec3(1.,.20,.12);
  vec3 seen = light*mix(cooled,hot,smoothstep(.80,1.,r)*(.45+.55*fore.y))*.62+gas*mix(vec3(.50,.10,.22),vec3(.10,.17,.55),smoothstep(.72,1.,r))*.55+shock*vec3(.10,.20,.55);
  return clear*seen*mix(.26,.80,smoothstep(.60,1.,r));
}`;

/** The light of all that in the direction RAY, as `farBehind(ray)`. HOMEWAY is the way to the Sun, which the band passes. */
export const lonelySky = homeWay => `${milkyWay(bandThrough(homeWay))}
${remnant}
vec3 farBehind(vec3 ray) { return (1.-exp(-milkyWay(ray)-bubbleOf(ray)))*aboveTheEdge(ray); }`;
