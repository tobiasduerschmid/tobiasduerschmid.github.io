import { sunlightShader } from './scene-sun.mjs';

// The pilot's displays. The close view in holo-develop projects the same
// traces again at the finer pitch of its moving camera.
export const consoleDisplays = (large, pixel) => `const vec3 instrumentBlue = vec3(.052,.77,1.);
const vec3 instrumentGold = vec3(1.,.435,.087);

// The large edition of the plate has the grain of its metal and the marks on
// its screens painted in, see scripts/refine_voidbound_bridge.py.
bool finePlate() { return ${large}; }

float deckGlow(vec2 p,vec2 extent) {
  p /= extent;
  return exp2(-dot(p,p));
}

float deckLine(float d,float width) {
  float pixel = ${pixel};
  return (1.-smoothstep(max(0.,width-.56*pixel),width+.56*pixel,abs(d))) *
    min(1.,width*2./pixel);
}

// Work in the local glass plane. The two beveled bezels narrow slightly at
// the bottom, and the near edge of the desk sits higher on the inner side.
vec2 screenPoint(vec2 q) {
  float u = (q.x-174.)/118.;
  float v = (q.y-581.-2.*u)/(60.-4.*u);
  u = (q.x-174.-17.*v)/(118.-3.*v);
  return vec2(u-.5,v-.5)*vec2(118.,60.);
}

// The two long-range receivers share range marks but see different returns.
// A swept antenna leaves an exponentially decaying phosphor trace.
vec3 rangeScope(vec2 q,vec3 glass,float side,float t) {
  vec2 point = vec2(q.x*.73,q.y);
  float r = length(point);
  float bearing = atan(point.y,point.x+.0001);
  float heading = t*(.79+.093*side)+side*1.4;
  float age = mod(heading-bearing,6.2831853);
  float gate = 1.-smoothstep(24.6,25.2,r);
  float rings = deckLine(r-24.,.48)+.52*deckLine(r-16.,.37)+.38*deckLine(r-8.,.35);
  float ticks = deckLine(sin(18.*bearing)*1.32,.33)*smoothstep(21.,23.,r)*gate;
  float crosshair = deckLine(min(abs(q.x),abs(q.y)),.25)*gate;
  float sweep = (deckLine(min(age,6.2831853-age)*r,.48)+.45*exp(-1.72*age))*gate;
  vec3 emission = instrumentBlue*(rings*.55+ticks*.61+crosshair*.32+sweep*.88);
  // A slowly changing orbit and a second, fainter contact cross the scope.
  float angle = side*.83+t*.185;
  vec2 contact = vec2(17.*cos(angle),12.*sin(angle));
  vec2 d = point-contact;
  float returnLight = .54+.46*cos(heading-atan(contact.y,contact.x));
  emission += vec3(.67,.975,1.)*returnLight*
    (1.5*deckGlow(d,vec2(1.25))+.37*deckGlow(d,vec2(5.)));
  emission += instrumentGold*(deckLine(length(d)-2.9,.51)+
    deckGlow(point+contact*.71,vec2(1.27)))*.96;
  // Side strips carry narrow segmented bars rather than miniature labels.
  if (abs(q.x)>37.) {
    float index = floor((q.y+27.)/4.);
    float signal = sin(.9*t+index*1.8+side)+.5*sin(1.7*t+index*.74);
    float strip = deckLine(mod(q.y+27.,4.)-2.,.64)*smoothstep(0.,1.1,abs(q.x)-39.);
    float limit = 48.+4.3*signal;
    emission += mix(instrumentBlue,instrumentGold,step(0.,q.x)*step(3.,index))
      *strip*(1.-smoothstep(limit,limit+.8,abs(q.x)))*.81;
  }
  if (finePlate()) emission += instrumentBlue*.36*smoothstep(.7,1.,glass.g);
  vec3 face = glass*.29+vec3(.002,.042,.073)+emission;
  float reflection = deckGlow(vec2(q.x-.6*q.y-19.,q.y+25.),vec2(16.,27.));
  return face + vec3(.09,.113,.14)*reflection;
}

// Two pairs of smaller scopes show a scrolling carrier waveform and its
// envelope. Transform each inset separately to follow the console tilt.
vec3 signalScope(vec2 q,vec3 glass,float side,float t) {
  float carrier = q.x*.47+2.43*t+side;
  float amplitude = 2.1+5.*deckGlow(vec2(q.x-11.*sin(.82*t+side),0.),vec2(9.,1.));
  float trace = q.y-amplitude*(.66*sin(carrier)+.31*sin(2.64*carrier));
  float guides = deckLine(mod(q.y+3.,6.)-3.,.22)+deckLine(mod(q.x+3.,6.)-3.,.22);
  return glass*.37+vec3(.003,.055,.079)+instrumentBlue*
    (.19*guides+.71*deckLine(trace,.54)+.24*exp(-abs(trace)*.46));
}`;

// Physical bridge lighting for the final display-resolution pass. The bridge
// and survey views share the same consoles, seat and window surround.
export const consoleLight = `
uniform float count;
${sunlightShader}
${consoleDisplays('textureSize(plate,0).x > 2000', '1672./resolution.x')}

// Lamp centres are measured on the glass and on the rack under each desk.
// Each die has a bright centre inside the wider amber diffusion lens.
vec3 lampBank(vec2 q,float side,float t) {
  vec2 pos;
  vec2 pitch;
  vec2 grid;
  if (q.y>689.) {
    pos = q-vec2(208.8,725.7);
    pos.y += .107*pos.x;
    pitch = vec2(6.36,5.2);
    grid = vec2(8.,4.);
  } else if (q.x<446.) {
    pos = q-vec2(313.,585.4);
    pos.x -= .32*pos.y;
    pitch = vec2(12.7,4.64);
    grid = vec2(2.,5.);
  } else {
    pos = q-vec2(538.1,613.5);
    pos.x -= .23*pos.y;
    pitch = vec2(9.,4.87);
    grid = vec2(3.,5.);
  }
  vec2 cell = clamp(floor(pos/pitch+.5),vec2(0.),grid-1.);
  vec2 delta = pos-cell*pitch;
  float level = .52+.4*sin(.91*t+cell.x*.69+cell.y*1.23+side);
  float core = deckGlow(delta,vec2(1.5,.76));
  float halo = deckGlow(delta,vec2(3.2,2.47));
  return level*(vec3(1.,.81,.43)*core*.85+instrumentGold*halo*.33);
}

vec3 instruments(vec2 q,vec3 image,float side,float t) {
  vec2 face = screenPoint(q);
  vec2 inset = abs(face)-vec2(57.,28.);
  float dist = max(inset.x,inset.y);
  if (dist<1.) {
    vec3 scope = rangeScope(face,image,side,t);
    image = mix(image,scope,1.-smoothstep(-.45,.65,dist));
  }
  bool inboard = q.x>500.;
  vec2 small = q-(inboard ? vec2(623.,626.) : vec2(376.,618.));
  small.x -= small.y*(inboard ? .18 : .36);
  vec2 edge = abs(small)-(inboard ? vec2(26.,11.) : vec2(19.,12.));
  if (max(edge.x,edge.y)<.75) {
    image = mix(image,signalScope(small,image,side,t),1.-smoothstep(-.5,.75,max(edge.x,edge.y)));
  }
  float spill = deckGlow(face,vec2(89.,48.))+.53*deckGlow(small,vec2(47.,26.));
  image += vec3(.004,.097,.137)*spill*(.72+.15*cos(.93*t+side));
  // Drive only the amber switch caps already present on the plate, with
  // correlated changes in the switch matrix and the rack below it.
  float bank = smoothstep(.095,.45,image.r-image.b)*smoothstep(.3,.74,image.r);
  bank *= smoothstep(0.,15.,min(707.-q.x,755.-q.y));
  float col = floor((q.x-q.y*.28)*.12);
  float row = floor(q.y/5.);
  float power = sin(1.2*t+side+col*.47+row*.66);
  float energy = .75+.22*power;
  image *= 1.-bank*(1.-energy);
  image += instrumentGold*bank*(.19+.15*power);
  return image+lampBank(q,side,t);
}

vec3 lightDeck(vec2 p, vec3 original, float t) {
  vec2 px = p*vec2(1672.,941.);
  float side = px.x<836. ? -1. : 1.;
  vec2 q = vec2(min(px.x,1672.-px.x),px.y);
  // Keep the open view untouched. The final glazing mask covers the small
  // gaps between the instruments and the command seat.
  if (q.y<482. && q.y>53. && q.x>127.) return original;
  // Modulate the light falling on the set before drawing powered lamps
  // and scopes. The blue glass and lit switch caps are self-illuminated.
  float display = smoothstep(.06,.28,original.b-original.r);
  float lamp = smoothstep(.37,.72,original.r)*smoothstep(.08,.32,original.r-original.b);
  float reflected = 1.-max(display,lamp);
  // The set is lit through the window by the star and its sunlit planet.
  vec3 image = original*mix(1.,sunlight(),reflected);
  float sun = .78*sunlight();
  float metal = smoothstep(.045,.24,max(image.r,image.b))*(1.-smoothstep(.5,.94,image.r));
  // Directional relief from the fitted plate. Recesses stay dark, turned edges
  // catch the window. The small plate borrows its grain from the alloy texture.
  vec2 tex = vec2(p.x,1.-p.y);
  vec2 stepUV = vec2(.58,1.3)/vec2(1672.,941.);
  vec3 slope = textureLod(plate,tex-stepUV,0.).rgb - textureLod(plate,tex+stepUV,0.).rgb;
  float bevel = clamp(dot(slope,vec3(.5,.38,.12)),-.21,.29);
  float relief = 0.;
  if (!finePlate()) {
    vec2 brushed = vec2(p.x,p.y+.12*abs(p.x-.5))*vec2(4.8,7.2);
    relief = textureLod(alloy,brushed,0.).r-textureLod(alloy,brushed,2.6).r;
  }
  image += metal*(vec3(.65,.72,.87)*relief*.32 + vec3(1.,.77,.44)*bevel*.59*sun);
  if (q.y<550. && q.x<686.) {
    float lamps = smoothstep(.16,.51,image.r-image.b);
    image += lamps*instrumentGold*(.12+.11*sin(.61*t+.015*q.x));
    return image;
  }
  if (q.x<711. && q.y<756.) image = instruments(q,image,side,t);
  // The chair blocks the sun except along the headrest, shoulder and arms.
  if (q.x>680. && q.y<765.) {
    float shoulder = 784.-.56*clamp(q.y-499.,0.,16.)-.86*clamp(q.y-515.,0.,24.)
      -.33*clamp(q.y-585.,0.,49.);
    vec2 rim = vec2(q.x-shoulder,q.y-562.);
    float trim = deckGlow(rim,vec2(3.1,61.))+.23*deckGlow(rim,vec2(13.,57.));
    float high = deckGlow(q-vec2(815.,501.),vec2(36.,2.6));
    float arm = deckGlow(q-vec2(714.,633.),vec2(23.,5.2));
    float direct = smoothstep(.075,.44,image.r);
    vec3 bounce = side>0. ? vec3(1.,.51,.184) : vec3(.13,.45,.50);
    image += bounce*(trim*(.11+.56*direct)+arm*(.074+.24*direct))*sun;
    image += instrumentGold*(high*.57+.14*deckGlow(q-vec2(818.,511.),vec2(48.,24.)))*sun;
  }
  if (q.y>680.) {
    vec2 gleam = px-vec2(1002.+21.*sin(t*.36),750.);
    gleam.x += .43*gleam.y;
    float brass = smoothstep(.17,.59,image.r);
    image += vec3(1.,.58,.27)*sun*brass*deckGlow(gleam,vec2(41.,62.))*.53*smoothstep(680.,736.,q.y);
    float spill = deckGlow(q-vec2(252.,841.),vec2(51.,88.));
    image += instrumentBlue*spill*(.057+.032*sin(.86*t+side));
  }
  return image;
}

`;
