// How the ship looks from outside, near the star that counts: dark blue-grey steel, gold trim, hard light from
// ahead, deep shade with small lights of her own, and the sea far below in every polished edge.
//
// The place on her is counted in hull units: x to starboard, y up, z along the keel to the bow. This is the
// part of the shader that comes after the declarations of wanderer.mjs. It needs hullStrike and driveLight.
const declarations = `
in vec3 aboard;
uniform vec3 starStands;
uniform vec3 from;
// How far along her keel the lamps have gone out again, from the stern.
uniform float darkTo;
// How much of the space below her the green world still fills, 1 on her orbit. Away from it nothing is green.
uniform float seaShine;
// How bright her own lamps and windows look, 1 beside the light of the star. By night the eye has opened for them.
uniform float lampsLook;
// Deck after deck is switched off, from the stern up to DARKTO. A lamp glows on for a moment.
float lampsLeft(vec3 keel, float darkTo) {
  float since = (darkTo-keel.x-60.*sectionLuck(keel))/70.;
  return 1.-.97*smoothstep(0.,.5,since);
}
`;
const poly = values => values.slice(1).reduceRight((sum, v, i) => `(${values[i].toFixed(3)}+q*${sum})`, values.at(-1).toFixed(3));
/** Lamps of the crew on her decks: place, which way they shine, colour. */
const floods = [
  [[0,118,1000],[0,-1,-.3],[1.,.80,.55],1.], [[46,104,860],[.2,-1,0],[1.,.80,.55],.7], [[60,96,560],[.5,-.9,0],[.75,.88,1.],.7],
  [[70,92,300],[.5,-.9,.1],[1.,.80,.55],.8], [[30,112,150],[.3,-1,0],[.75,.88,1.],.7], [[112,30,650],[-.6,-.7,.2],[1.,.80,.55],.8],
  [[122,-6,470],[-.8,-.4,.4],[1.,.78,.52],.8], [[126,20,262],[-1,-.2,0],[.80,.90,1.],1.], [[-70,92,420],[-.5,-.9,0],[1.,.80,.55],.7],
];
const vec = v => `vec3(${v.map(x => x.toFixed(3)).join(',')})`;

const main = `
const int floodCount = ${floods.length};
const vec3 floodAt[floodCount] = vec3[](${floods.map(([at]) => vec(at)).join(',')});
const vec3 floodWay[floodCount] = vec3[](${floods.map(([, way]) => vec(way.map(v => v/Math.hypot(...way)))).join(',')});
const vec3 floodTint[floodCount] = vec3[](${floods.map(([,, tint, strong]) => vec(tint.map(v => v*strong))).join(',')});

float chance(vec2 p) { p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
// The share of a sample of width FOOT that a groove of half width W covers. D is the distance to its middle.
float groove(float d, float w, float foot) { return clamp((w-d)/foot+.5,0.,1.)*min(1.,2.*w/foot+.25); }

// What metal mirrors: the dark sky with a little of the remnant, the glow around the star, the thin blue
// air over the edge of the world, and below it the sea.
vec3 mirrored(vec3 ray, float rough) {
  float up = ray.y+.17, soft = .035+.55*rough;
  vec3 sky = mix(vec3(.010,.014,.030),vec3(.030,.018,.040),.5+.5*sin(3.*ray.x+1.7*ray.z));
  sky += vec3(.030,.040,.075)*smoothstep(-.2,.9,ray.y);
  vec3 sea = mix(vec3(.018,.085,.078),vec3(.050,.190,.165),smoothstep(-.9,-.1,ray.y)*(.5+.5*ray.z));
  vec3 seen = mix(sky,sea*seaShine,smoothstep(.5*soft,-.5*soft,up));
  seen += vec3(.08,.22,.60)*seaShine*(1.-.55*max(0.,dot(ray,starStands)))*exp(-up*up/(.0035+soft*soft*.35))*mix(1.,.35,rough);
  float away = 1.-dot(ray,starStands);
  // The golden sky around the star. Metal that is seen at a flat angle mirrors it, and that is her shine.
  seen += starlight*(vec3(1.,.52,.15)*2.4*exp(-away/(.035+.17*rough))+vec3(1.,.44,.11)*.34*exp(-away/.34));
  return seen;
}

void main() {
  vec3 p = aboard, dx = dFdx(p), dy = dFdy(p), flat_ = normalize(cross(dx,dy)), view = normalize(from-p);
  if (dot(flat_,view) < 0.) flat_ = -flat_;
  float foot = max(.02,.7*(length(dx)+length(dy))*.5+.3*max(length(dx),length(dy)));
  // How high this lies over her skin, and where around her.
  float q = clamp(p.z*.001,.03,1.6);
  float middle = ${poly([10.232, -37.884, 150.005, -109.814, 29.069])};
  float high = max(3.,${poly([59.024, 290.466, -1109.902, 1528.563, -928.882, 204.716])}), wide = max(3.,${poly([61.356, 382.216, -1245.194, 1624.658, -950.891, 200.367])});
  vec2 round_ = vec2(p.x/wide,(p.y-middle)/high);
  float rho = length(round_), lift = (rho-1.)*min(wide,high), turned = atan(round_.x,round_.y);
  bool skin = rho < 1.32 && p.z > 60. && abs(flat_.z) < .8;
  vec2 at;
  vec3 along = vec3(0.,0.,1.), across;
  if (skin) { at = vec2(p.z,92.*turned); across = normalize(vec3(p.y-middle,-p.x,0.)); }
  else if (abs(flat_.z) > .72) { at = p.xy; along = vec3(1.,0.,0.); across = vec3(0.,1.,0.); }
  else if (abs(flat_.y) > .62) { at = p.zx; across = vec3(1.,0.,0.); }
  else { at = p.zy; across = vec3(0.,1.,0.); }

  bool plated = material == 0. || material == 14. || material == 18. || material == 22.;
  bool recess = material == 1. || material == 15. || material == 17.;
  bool golden = material == 3. || material == 8. || material == 9. || material == 25.;
  vec3 keel = vec3(p.z,-p.y,p.x), base, glow = vec3(0.);
  float rough = .45, metal = .75, bump = 0., own = shade;
  // Deep places see little of the sky.
  float open_ = mix(.16,1.,smoothstep(-2.,9.,lift));
  if (!skin) open_ = 1.;

  // Plates: a photograph of real plates, which is large and calm, and what the years left on it.
  float tile = plated ? 310. : recess ? 128. : 96., lod = log2(max(1.,foot*1254./tile))-.35;
  vec2 st = at/tile+vec2(own*.0,.13);
  float e = max(foot,.3)/tile;
  vec3 worn = textureLod(alloy,at/620.+.37,max(2.,log2(max(1.,foot*1254./620.)))).rgb;
  float wear = smoothstep(.36,.62,worn.r), blotch = textureLod(alloy,at/170.+.71,5.2).r;
#ifdef SCULPTED_HULL
  if (material >= panels) {
    open_ = coatShip(p,dx,dy,view,flat_,base,glow,rough,metal);
    plated = material == panels;
    golden = material == brass;
  } else
#endif
  if (plated) {
    float t0 = textureLod(alloy,st,lod).r, t1 = textureLod(alloy,st+vec2(e,0.),lod).r, t2 = textureLod(alloy,st+vec2(0.,e),lod).r;
    vec3 slope = (t1-t0)*along+(t2-t0)*across;
    float tone = material == 22. ? own : material == 14. ? .42 : material == 18. ? .22 : .10;
    // From batch to batch the steel is a little lighter or darker, never another colour.
    base = mix(vec3(.074,.112,.176),vec3(.200,.268,.362),tone)*(.16+1.5*t0)*(.80+.45*blotch);
    base = mix(base,base*vec3(1.10,1.0,.90),.6*smoothstep(.45,.62,blotch));
    rough = mix(.30,.58,smoothstep(.40,.66,textureLod(alloy,at/210.+.19,3.6).r))+.10*(1.-t0);
    metal = .62;
    // Seams of her own size, and a bright worn line on the edge of each plate.
    if (material == 22. || material == 14.) {
      vec2 size = 1./max(fwidth(local)/foot,vec2(1e-5)), edge = min(local,1.-local)*size;
      float rim = min(edge.x,edge.y);
      float bare = clamp((1.15-rim)/foot+.5,0.,1.)*min(1.,1.6/foot);
      base = mix(base,vec3(.46,.44,.40),.42*bare*(.4+.6*wear));
      rough = mix(rough,.28,.6*bare);
    }
    vec3 bent = flat_-1.15*(slope-flat_*dot(slope,flat_))/max(1.,.55*foot);
    flat_ = normalize(mix(flat_,normalize(bent),smoothstep(2.6,.7,foot)*.9+.1));
  } else if (recess) {
    vec3 m0 = textureLod(frame,st,lod).rgb;
    float m1 = textureLod(frame,st+vec2(e,0.),lod).g-m0.g, m2 = textureLod(frame,st+vec2(0.,e),lod).g-m0.g;
    base = mix(vec3(.050,.062,.082),m0*vec3(.62,.74,.92),smoothstep(6.,1.,lift)*(skin ? 1. : .35))*(material == 15. ? .55 : 1.);
    rough = .42;
    metal = .7;
    vec3 slope = m1*along+m2*across;
    flat_ = normalize(flat_-.8*(slope-flat_*dot(slope,flat_))/max(1.,foot));
  } else if (golden) {
    float brushed = textureLod(alloy,at/240.+.21,max(3.2,lod)).r;
    base = vec3(.80,.52,.23)*(.44+.66*brushed)*(.60+.50*wear);
    // Bands of tarnish run around it, from the joints outwards.
    base *= mix(vec3(.62,.60,.66),vec3(1.),smoothstep(.36,.58,textureLod(alloy,at/vec2(150.,64.)+.53,4.4).r));
    if (material == 8.) base *= 1.-.45*smoothstep(.40,.5,abs(fract(local.x*29.)-.5));
    if (material == 9.) base *= 1.-.55*groove(abs(fract(local.x*24.)-.5)*14.,.35,foot);
    rough = .27+.20*wear;
    metal = 1.;
  } else if (material == 2. || material == 16.) {
    base = vec3(.33,.37,.42)*(.55+.55*wear);
    rough = .27+.2*wear;
    metal = .92;
  } else if (material == 26.) {
    float heat = clamp(own+.5*(wear-.5),0.,1.);
    base = mix(vec3(.62,.47,.27),mix(vec3(.38,.22,.34),vec3(.17,.26,.44),smoothstep(.5,1.,heat)),smoothstep(.1,.55,heat));
    rough = .30;
    metal = 1.;
  } else if (material == 23.) {
    float ivory = step(.5,own);
    base = mix(vec3(.010,.013,.020),vec3(.86,.80,.68),ivory);
    metal = 0.;
    rough = .9;
    float spill = exp2(-14.*(local.y-.5)*(local.y-.5))*smoothstep(0.,.07,local.x)*smoothstep(1.,.93,local.x);
    glow = mix(vec3(.060,.034,.012)*spill,vec3(2.0,1.55,.90),ivory);
  } else if (material == 24.) {
    base = mix(vec3(.03,.032,.036),vec3(.62,.36,.07),stripes(local.x+.8*local.y))*(.6+.5*wear);
    metal = 0.;
  } else if (material == 5.) {
    // A row of cabins behind panes. Each has its own lamp under its ceiling, or none tonight.
    float footprint = max(.02,fwidth(local.x)), cell = floor(local.x), inside = fract(local.x)-.5;
    float luck = chance(vec2(cell,3.+floor(at.y*.09))), tint = chance(vec2(cell,17.+floor(at.y*.09)));
    float pane = clamp((.36-abs(inside))/footprint+.5,0.,1.)*clamp((.42-abs(fract(local.y)-.5))/max(.02,fwidth(local.y))+.5,0.,1.);
    // Looking up from below one sees the lit ceiling, from above the floor.
    float ceiling = clamp(.55+(.5-fract(local.y))*.9-.8*view.y,0.,1.);
    float curtain = step(.72,chance(vec2(cell,41.)))*step(.05,inside);
    float strong = luck < .30 ? .06 : mix(1.0,2.9,tint)*(1.-.75*curtain);
    vec3 lamp = mix(vec3(1.,.54,.17),vec3(1.,.74,.36),chance(vec2(cell,7.)));
    if (luck > .975) lamp = vec3(.62,.82,1.);
    vec3 room = lamp*strong*(.45+.95*ceiling*ceiling);
    // Far away a row becomes its mean.
    float far = smoothstep(.45,1.4,footprint);
    glow = mix(room*pane,vec3(.95,.55,.19)*.62,far);
    base = vec3(.022,.028,.038);
    rough = mix(.45,.08,pane);
    metal = 0.;
    open_ = 1.;
  } else if (material == 4.) {
    float r = length(local), a = atan(local.y,local.x+.0001);
    float power = spool(1.);
    float vanes = pow(.5+.5*cos(24.*a+9.*r),3.), rings_ = halo((r-.78)*22.)+.7*halo((r-.52)*30.);
    vec3 hot = mix(vec3(.10,.42,1.),vec3(.80,.95,1.),smoothstep(.75,.05,r));
    glow = power*hot*(.35+1.9*exp2(-6.*r*r)+.65*rings_+.35*vanes*r)*(1.-.55*vanes*smoothstep(.25,.6,r));
    base = vec3(.05);
  } else if (material == 6.) {
    glow = vec3(1.,.64,.24)*1.9;
    base = vec3(.05);
  } else if (material == 19.) {
    glow = vec3(1.,.58,.18)*(.8+.7*chance(floor(at/9.)));
    base = vec3(.04);
  } else if (material == 7.) glow = blue*(.7+.4*sin(time*2.1));
  else if (material == 20. || material == 21.) {
    // Windings side by side. What current there is glows deep between them.
    float turn_ = local.x*5., gap = smoothstep(.30,.5,abs(fract(turn_)-.5)), shown = smoothstep(.7,.25,fwidth(turn_));
    glow = vec3(.10,.50,.80)*(material == 20. ? 2.2 : 1.1)*(.25+.9*thrust)*mix(.24,gap*gap,shown);
    base = mix(vec3(.10,.125,.16),vec3(.30,.235,.16),.5*wear)*(1.-.7*gap*shown);
  } else if (material >= 30.) {
    vec3 current = material < 32. ? lineCurrent(local.x,shade)*(1.+3.2*thrust) : .55*cabinLight(local.x,shade);
    bool source = material == 30. || material == 32.;
    glow = source ? energyThread(current,local.y,fwidth(local.y)) : .34*abs(local.y)*current;
    base = vec3(.03,.036,.046);
  } else if (material >= 27.) {
    glow = material == 27. ? vec3(1.5,.09,.05) : material == 28. ? vec3(.06,1.3,.42) : vec3(1.5,1.45,1.3)*strobeLight(time);
    base = vec3(.05);
  } else base = vec3(.10,.12,.15);
  float exposed = 1.;
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && material < 34.) exposed = finishHull(p,dx,dy,view,flat_,base,glow,rough);
#endif
  if (material != 4. && material < 27. || material >= 30.) glow *= powerBack(material,keel,waking)*lampsLeft(keel,darkTo);

  // The rock struck here. A shallow scuff dulls the intact plating.
  vec3 off = keel-strikePoint;
  float scuff = exp2(-dot(off,off)/350.)*(.65+.35*blotch);
  if (plated) { base *= 1.-.16*scuff; rough = mix(rough,.72,.26*scuff); }
  // Near her engines the steel has been baked for years: straw, then violet and blue.
  if (plated) {
    float baked = exp2(-max(0.,p.z-24.)/46.);
    base = mix(base,base*mix(vec3(1.25,.92,.62),vec3(.78,.74,1.22),smoothstep(.35,.9,baked+.35*(blotch-.5))),.75*baked);
  }

  // ---- Light ----
  vec3 n = flat_, seat = .5+.5*shadowPosition-vec3(0.,0.,.00018);
  vec2 texel = 1.15/vec2(textureSize(shadowMap,0));
  float lit = 0.;
  for (int i=0;i<8;i++) {
    float a = 2.399963*float(i)+.6, r = sqrt((float(i)+.5)/8.)*1.5;
    lit += .125*texture(shadowMap,seat+vec3(texel*r*vec2(cos(a),sin(a)),0.));
  }
  vec3 sun = starStands, key = (golden ? vec3(14.,7.6,2.2) : vec3(17.,6.7,1.35))*starlight;
  float facing = max(1e-3,dot(n,view)), toSun = dot(n,sun), direct = max(0.,toSun)*lit;
  vec3 mirror = mix(vec3(.045),base,metal), body = base*(1.-metal);
  // What is finer than a sample only makes the surface rougher, or it would sparkle.
  vec3 bend = fwidth(n);
  rough = clamp(sqrt(rough*rough+min(.30,.35*dot(bend,bend))),.10,1.);
  float alpha = rough*rough, wideSun = alpha+.05;
  vec3 half_ = normalize(view+sun);
  float nh = max(0.,dot(n,half_)), a2 = wideSun*wideSun, d = nh*nh*(a2-1.)+1.;
  float lobe = a2/(3.14159*d*d)*.25/max(.08,mix(facing*max(.02,toSun),1.,.5*alpha));
  vec3 fresnel = mirror+(1.-mirror)*pow(1.-max(0.,dot(view,half_)),5.);
  vec3 c = key*direct*(body*.9+fresnel*min(12.,1.15*lobe));
  // Dust scatters what comes at a flat angle, so lit steel is never black.
  c += key*direct*base*(golden ? .17 : material == 2. || material == 16. ? .22 : .25);
  // Edges and curves that turn away from us towards the star carry a bright line of gold.
  c += key*mix(vec3(.55),mirror,.4)*.50*lit*smoothstep(.05,.75,toSun)*pow(1.-facing,4.);
  // Sea, sky and the wide glow of the star, as far as this place sees them.
  float down = clamp(.5-.5*n.y,0.,1.);
  vec3 around = vec3(.024,.032,.060)*(.4+.6*(1.-down))+vec3(.020,.90,.560)*pow(smoothstep(.46,1.,down),1.6)*seaShine+vec3(.045,.110,.230)*seaShine*exp(-6.*(n.y+.15)*(n.y+.15))
    +vec3(.30,.115,.025)*starlight*pow(clamp(.5+.5*toSun,0.,1.),4.);
  c += around*(body+.55*base)*open_*1.9;
  vec3 ray = reflect(-view,n);
  vec2 split = vec2(1.-.55*rough,.0)+vec2(-.35*pow(1.-facing,4.),.5*pow(1.-facing,5.)*(1.-rough));
  float unhidden = open_*mix(1.,mix(.30,1.,lit),smoothstep(.35,.9,dot(ray,sun)));
  c += mirrored(ray,rough)*(mirror*split.x+split.y)*unhidden*1.7;
#ifdef SCULPTED_HULL
  if (material >= panels) {
    // An unlit return on the steel comes from the cold side of the sky.
    // The heavy tint of the ring belongs only on downward-facing metal.
    float sky = smoothstep(-.29,.9,ray.y);
    c += vec3(.036,.086,.18)*sky*open_*(.12+metal*base+.63*pow(1.-facing,3.));
  }
#endif
#ifdef FILM_DETAIL
  if (filmDetail() > 0. && material != 23.) {
    c += skimLight(view,n,rough,base)*mix(.24,1.,open_)*mix(.42,1.9,starlight);
  }
#endif
  // Lamps of the crew.
  for (int i=0;i<floodCount;i++) {
    vec3 to = floodAt[i]-p;
    float away = dot(to,to);
    if (away > 26000.) continue;
    to *= inversesqrt(away);
    float cone = smoothstep(.10,.85,-dot(to,floodWay[i])), power = cone*max(0.,dot(n,to))*520./(260.+away)*smoothstep(26000.,9000.,away);
    c += floodTint[i]*power*(base*1.3+mirror*.8*pow(max(0.,dot(ray,to)),14.))*lampsLeft(keel,darkTo)*min(lampsLook,6.);
  }
  // By night the floodlights along her decks lay warm pools on her flanks, on the arches and on the bridge. By day nobody sees them.
  if (lampsLook > 1.) {
    // Without the star she is nearly black. The world below draws one thin line along everything that turns towards it.
    c *= .16;
    c += vec3(.12,.55,.66)*seaShine*(1.6*pow(1.-facing,7.)+.10*pow(1.-facing,2.))*smoothstep(.46,.72,down);
    float pool = exp(-pow((mod(p.z+40.,472.)-118.)/46.,2.)), upper = smoothstep(-20.,70.,p.y), towards = max(0.,dot(n,normalize(vec3(sign(p.x)*.8,.75,.12))));
    c += (lampsLook-1.)*vec3(1.,.56,.21)*(base+.06*mirror)*towards*(.0035+.055*pool)*upper*lampsLeft(keel,darkTo);
  }
  // Her engines light what stands around them.
  float stern = exp2(-max(0.,p.z-2.)/22.)*spool(1.)*.62;
  c += vec3(.12,.48,1.)*stern*(base*(.25+1.3*max(0.,-n.z))+mirror*.35*pow(1.-facing,3.));
  // Where it is brightest gold stays gold and does not wash out to white.
  // Any brighter, and one could no longer read her name.
  c = c*exposed + glow*(material == 23. ? min(lampsLook,7.) : lampsLook);
  float peak = max(c.r,max(c.g,c.b));
  color = vec4(mix(1.-exp(-1.32*c),c/max(peak,1e-4)*(1.-exp(-1.32*peak)),.55),1.);
}`;

/** A finish for createWanderer, for the vertices of orbit-view.mjs. SHADOW is the size of her shadow map, FINEST asks for more samples. */
export const steel = { declarations, main, shadow:[4096,3072], finest:true };
/** The same for a weak computer. */
export const simpleSteel = { declarations, main, shadow:[2048,1536], finest:false };
