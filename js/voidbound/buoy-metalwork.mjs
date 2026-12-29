import { lenses } from './buoy-parts.mjs';

// The close passes use coordinates on the actual parts. Tool marks follow
// the lathe, reflections follow the ship, and the wear stays on the paint.
export const buoyMetalwork = `
#ifdef FILM_DETAIL
vec2 fromCamera() {
  return vec2(abs(local.x)-${lenses[1][0].toFixed(1)},local.y+${(-lenses[1][1]).toFixed(1)});
}

float bevelLine(float x, float radius, float pixel) {
  return clamp((radius-abs(x))/max(.001,pixel)+.5,0.,1.)*min(1.,2.*radius/max(.001,pixel));
}

// A turned recess around each tie-down, two rows of flush screw heads and
// non-slip ribs pressed into the steel beside the track for the clamp.
void deckHardware(vec2 deck, inout vec3 body, inout vec3 n, inout float rough) {
  vec2 bay = vec2(abs(deck.x)-57.,deck.y);
  vec2 tile = mod(bay+vec2(17.5,11.2),35.)-17.5;
  vec2 pitch = max(fwidth(deck),vec2(.001));
  float pixel = max(pitch.x,pitch.y);
  float channel = 17.5-abs(tile.y);
  float joint = 17.5-abs(tile.x);
  float head = length(vec2(abs(tile.x)-14.,abs(tile.y)-14.));
  float groove = bevelLine(joint,.16,pitch.x)+bevelLine(channel,.29,pitch.y);
  float lip = bevelLine(joint-.31,.10,pitch.x)+bevelLine(channel-.52,.14,pitch.y);
  float fastener = bevelLine(head-.84,.15,pixel)+bevelLine(head,.39,pixel);
  body *= 1.-.72*clamp(groove+fastener,0.,1.);
  body += vec3(.17,.16,.14)*(lip+.82*bevelLine(head-.60,.12,pixel));
  vec2 rib = vec2(deck.x*1.15,deck.y*.88);
  float within = (1.-smoothstep(2.8,3.4,abs(abs(bay.x)-28.)))*smoothstep(.5,2.,channel);
  float tread = stripe(rib.y,.35)*within;
  body *= 1.-.36*tread;
  rough = mix(rough,.6,within);
  float steep = sin(rib.y*6.2831853)*within*(1.-smoothstep(.22,.6,pixel));
  n = normalize(n+vec3(.16*sign(tile.x)*lip,0.,.23*steep));
}

// A thin raised edge around the name plates and cut lettering laid into
// the anodised metal. The screws have a shallow countersink.
vec3 namePlate(float ink, vec4 fine, vec2 at) {
  vec2 q = abs((at-.5)*vec2(30.,7.2));
  float pixel = max(.01,length(fwidth(local.xy)));
  float edge = length(max(q-vec2(14.3,2.9),vec2(0.)));
  float reveal = bevelLine(edge-.37,.045,pixel);
  float contact = 1.-smoothstep(.38,.9,length(q-vec2(14.1,2.7)));
  float brush = texture(grain,st.xy/vec2(48.,6.)).r;
  vec3 plate = vec3(.044,.060,.089)*(.36+.86*brush+.46*fine.g);
  plate += vec3(.19,.18,.16)*(reveal+.5*fine.b);
  plate *= 1.-.68*contact;
  return mix(plate,vec3(1.,.99,.93)*(.90+.18*fine.a),ink);
}

// Diameter and pitch in the same units as the profile in buoy-parts.
// Both steps on the retaining ring turn bright on the side facing a lamp.
vec3 lensMount(vec2 off, vec3 view, float ink, vec4 fine) {
  float r = length(off), pixel = length(fwidth(local.xy));
  vec2 outwards = off/max(.01,r);
  vec2 toLight = normalize(vec2(-.74,.68)+.6*(transpose(basis)*view).xy);
  float light = dot(toLight,outwards);
  float burnish = pow(abs(light),5.);
  float cut = bevelLine(r-12.20,.044,pixel)+bevelLine(r-13.60,.051,pixel);
  float streak = texture(grain,vec2(st.x/29.,st.y/6.)).r;
  vec3 plate = vec3(.045,.057,.078)*(.36+.64*streak+.92*burnish);
  plate += vec3(.42,.51,.67)*(cut*(.26+.65*burnish)+.11*fine.b);
  return mix(plate,vec3(.73,.72,.68)*(.90+.12*fine.a),ink);
}

// The ring and enamel plates lie too close to the heads of the screws
// for the deck-wide sun shadow to resolve their contact patches.
float counterbores(float radial, float distanceAlong, float radius) {
  float away = length(vec2(radial,distanceAlong));
  return .53+.47*smoothstep(.93*radius,1.94*radius,away);
}

float shellShade() {
  if (local.z < -68.) {
    float r = length(local.xy), turns = atan(local.y,local.x)/6.2831853;
    if (local.z < -80. && material == enamel) {
      // The two white rings around the handholds, twelve ribs, and latch.
      float outer = (fract(turns*12.)-.5)*21.31;
      float inner = (fract(turns*24.)-.5)*5.65;
      return counterbores(r-40.7,outer,1.)*counterbores(r-21.6,inner,.54);
    }
    if (material == metal) {
      float along = (fract(turns*48.)-.5)*6.15;
      return counterbores(1.3*(r-47.),along,.48);
    }
  }
  if (material == metal && local.y < -40. && local.z < -36.) {
    float barrel = length(fromCamera());
    return .46+.54*smoothstep(14.6,16.9,barrel);
  }
  return 1.;
}

// The short silver contacts run into thicker ribbons at each end. The
// blue coating on each wafer changes colour as the wings unfold.
vec3 cellGlass(vec2 cell, float tone, float share, vec3 n, vec3 view, inout vec3 body) {
  vec2 at = fract(cell)-.5;
  float facing = max(0.,dot(view,n));
  float contact = stripe(cell.x*3.,.13)*smoothstep(.34,.45,abs(at.y));
  float polar = .5+.5*cos(3.8*facing+2.1*tone+.15*at.y);
  vec3 glass = mix(vec3(.029,.063,.28),vec3(.032,.24,.32),polar);
  float ripple = dot(reflect(-view,n),normalize(sun-vec3(.25,.35,.14)));
  float flash = exp2(-28.*abs(ripple-.3));
  body += mix(vec3(.11,.082,.02),glass*(.14+.24*tone),share);
  body = mix(body,vec3(.56,.52,.46),contact*.70);
  return glass*share*((.06+.26*flash)*(.5+.7*tone)+.13*(1.-facing));
}

// The aluminium skin is stretched in gores. It lifts slightly on either
// side of each seam and takes a shallow impression from the frame behind.
void reflectorSkin(float r, inout vec3 body, inout vec3 n, inout float rough) {
  float turn = atan(local.y,local.x);
  float pleat = turn*24.;
  vec2 radius = local.xy/max(.01,r);
  float tie = stripe(r/7.5+.03,.045);
  float panel = .5+.5*cos(pleat);
  float fade = 1.-smoothstep(.35,2.5,length(fwidth(local.xy)));
  vec2 slope = vec2(-radius.y,radius.x)*.038*sin(pleat)+radius*.024*sin(.83776*r);
  n = bent(n,slope*fade);
  rough = .29+.075*panel;
  body *= .95-.18*panel+.11*tie;
  body *= mix(.55,1.,smoothstep(14.,21.,r)*smoothstep(0.,3.8,59.-r));
}

// The broad fields of the hangar are visible on every glossy surface.
// They are softer than the images in the lenses. Rougher paint picks up
// a little of the blue light, turned aluminium a much narrower glint.
vec3 benchLight(vec3 ray, float rough) {
  float width = .11+.75*rough;
  float top = (ray.y-.55+.11*ray.x)/width;
  float side = (ray.x+.58-.14*ray.y)/width;
  float edge = (ray.x-.78-.16*ray.y)/width;
  vec3 overhead = vec3(.34,.52,.84)*exp2(-top*top)*smoothstep(.54,1.,1.-abs(ray.x));
  vec3 left = vec3(.52,.69,.98)*exp2(-side*side)*(.30+.70*smoothstep(-.64,.55,ray.y));
  vec3 right = vec3(.84,.56,.29)*exp2(-edge*edge);
  return (overhead+left+right)*smoothstep(-.18,.65,-ray.z)*decked;
}
#endif
`;
