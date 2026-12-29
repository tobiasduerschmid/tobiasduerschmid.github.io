import { inkRows as rows, inkSize } from './buoy-finish.mjs';
import { buoyMetalwork } from './buoy-metalwork.mjs';
import { buoyOptics } from './buoy-optics.mjs';
import { deckEnd, deckShift, finish, lensRadius, lenses, noteAt, noteSize, post } from './buoy-parts.mjs';
import { filmDetail } from './film-detail.mjs';

// The light on the flight deck, on the arm and on the buoy. Finishes below 16 are those of
// the deck, which are cut from the pictures of the ship. The others are worked out here from
// the two grains of buoy-finish.mjs, so that they hold in a close-up.

export const launchVertex = `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 position;
layout(location=1) in vec3 facing;
layout(location=2) in vec4 surface; // two coordinates, how much sky it sees, and its finish
uniform mat3 basis;
uniform vec3 origin;
uniform mat3 look;
uniform vec3 from;
uniform float focal;
uniform vec3 sun;
uniform bool depthOnly;
uniform vec4 shaded; // the middle and the reach of the shadows
out vec3 local;
out vec3 place;
out vec3 shadowPosition;
// Taken inside the triangle: past the edge of a narrow bevel it would point anywhere.
centroid out vec3 normal;
out vec3 st; // along the surface, and how much sky it sees
flat out int material;
void main() {
  material = int(surface.w+.5);
  st = surface.xyz;
  local = position;
  normal = basis*facing;
  place = basis*position+origin;
  vec3 across = normalize(cross(sun,vec3(0.,1.,0.))), up = cross(across,sun), off = place-shaded.xyz;
  shadowPosition = vec3(dot(across,off),dot(up,off),-dot(sun,off))/shaded.w;
  vec3 eye = (place-from)*look;
  gl_Position = depthOnly ? vec4(shadowPosition,1.) : vec4(eye.xy*focal/vec2(800.,450.),eye.z-4.,eye.z);
}`;

const lens = i => `vec3(${lenses[i].map(v => v.toFixed(1)).join(',')})`;
const spot = (values, sign = 1) => `vec2(${values[0].toFixed(1)},${(sign*values[1]).toFixed(1)})`;
// Where a row of the picture with all the letters begins and ends, from its lower edge.
const share = pixels => (pixels/inkSize[0]).toFixed(5), high = ([top]) => (1-top/inkSize[1]).toFixed(5), low = ([top, tall]) => (1-(top+tall)/inkSize[1]).toFixed(5);
const names = Object.entries(finish).map(([name, number]) => `const int ${name} = ${number};`).join('\n');

export const launchFragment = `#version 300 es
precision highp float;
in vec3 local;
in vec3 place;
in vec3 shadowPosition;
centroid in vec3 normal;
in vec3 st;
flat in int material;
out vec4 color;
uniform mat3 basis;
uniform vec3 from;
uniform vec3 sun;
uniform float time;
uniform float starlight;
uniform float thrust;
uniform float pulse; // of the lamp on her mast
uniform vec3 awake; // how brightly each camera answers when somebody speaks of it, and how cold the heat camera looks
uniform vec3 below; // the light from below: the bright planet, or the ring
uniform float decked;
uniform sampler2D plating;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D letters;
uniform sampler2D leafArt;
uniform sampler2D crinkle; // foil: how steep in both directions, how high, and the square of the steepness
uniform sampler2D grain; // brushed streaks, smudges, scratches, and specks
uniform highp sampler2DShadow shadowMap;
${names}
${filmDetail}

// A work lamp on the portal, above and behind the camera.
const vec3 lamp = vec3(-120.,205.,-95.);
const vec3 starColour = vec3(3.2,1.72,.62), lampColour = vec3(1.,.80,.56);

// What a mirror sees: the bright planet below, the dark sky above and the star.
vec3 around(vec3 ray, float width) {
  float down = smoothstep(.16+width*.3,-.22-width*.3,ray.y-.12*ray.x);
  vec3 seen = mix(vec3(.035,.05,.10),below*1.12,down);
  // The ship stands behind the deck.
  seen *= mix(1.,mix(.38,1.,smoothstep(-.55,.25,ray.z)),decked);
  if (decked > 0.) {
    // What looks down over the deck mirrors its plates, not the sea.
    if (place.y > 0. && ray.y < 0.) {
      float away = place.y/max(-ray.y,.02);
      vec3 hit = place+ray*away;
      float soft = 10.+(.10+1.2*width)*away;
      float on = smoothstep(118.+soft,118.-soft,abs(hit.x-8.))*smoothstep(${deckEnd}.+soft,${deckEnd}.-soft,hit.z)*smoothstep(.0,.16+width*.4,-ray.y)*decked;
      seen = mix(seen,vec3(.30,.165,.075)*mix(.45,1.,starlight),on);
    }
    // And what looks back sees the lamps in the mouth of the hangar: a row above, and one at each side.
    if (ray.z < 0.) {
      // What stands in the hall behind them is lit in patches.
      float patches = .5+.5*sin(ray.x*7.+.8)*cos(ray.y*6.+ray.x*2.5);
      seen += decked*vec3(.21,.155,.10)*patches*patches*smoothstep(.0,-.5,ray.z)*smoothstep(.03,.10,width)*smoothstep(.5,.2,width);
      float away = (-70.-place.z)/min(ray.z,-.05);
      vec3 hit = place+ray*away;
      float soft = 5.+(.02+width)*away, row = (hit.y-190.)/soft, post = (abs(hit.x-8.)-140.)/soft;
      float high = smoothstep(150.+soft,150.-soft,abs(hit.x-8.)), tall = smoothstep(105.+soft,105.-soft,abs(hit.y-105.));
      // One can tell the lamps of the row apart where the mirror is sharp.
      float each = mix(1.,smoothstep(8.5,5.5,abs(mod(hit.x-8.+13.5,27.)-13.5))*1.7,smoothstep(9.,5.5,soft));
      seen += (vec3(1.05,.76,.47)*exp2(-row*row)*high*each+vec3(.42,.19,.04)*exp2(-post*post)*tall)*min(1.,9./soft)*decked;
    }
  }
  float limb = (ray.y-.10-.12*ray.x)/(.03+.2*width);
  seen += vec3(.10,.34,.60)*decked*exp2(-limb*limb)*smoothstep(-.3,.3,ray.z);
  float star = max(0.,dot(ray,sun));
  return seen+starColour*starlight*(exp2((star-1.)*(900.-860.*width))*1.6+.12*pow(star,9.));
}

${buoyOptics}

// The front lens of a camera: coated glass over dark rings, or the germanium of the
// heat camera, which light cannot pass and which looks like a warm mirror.
vec3 glassFront(vec3 view, bool heat, out vec3 shine) {
  vec3 middle = heat ? ${lens(1)} : ${lens(0)};
  vec2 off = (local.xy-middle.xy)/${lensRadius.toFixed(1)};
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    shine = objective(off,view,heat);
    return vec3(0.);
  }
#endif
  float r = length(off);
  vec3 n = basis*normalize(vec3(off*.62,-1.));
  float facing = clamp(dot(n,view),0.,1.), rim = pow(1.-facing,4.);
  vec3 ray = reflect(-view,n);
  vec3 mirrored = around(ray,.02);
  // The lamp and its second image on the inner glass.
  vec3 toLamp = normalize(lamp-place);
  float spark = exp2((dot(ray,toLamp)-1.)*1500.);
  vec3 inner = reflect(-view,basis*normalize(vec3(-off*.34,-1.)));
  float ghost = exp2((dot(inner,toLamp)-1.)*420.);
  vec3 side = transpose(basis)*view;
  vec2 deep = off-.42*side.xy/max(.25,-side.z);
  float d = length(deep);
  vec3 body;
  if (heat) {
    vec3 metal = mix(vec3(.52,.20,.10),vec3(.95,.58,.24),smoothstep(-.7,.9,off.y+.3*off.x));
    body = metal*(.10+.16*smoothstep(1.,.2,r));
    // Germanium gives everything that it mirrors its own colour.
    mirrored = vec3(dot(mirrored,vec3(.3,.5,.2)));
    shine = mirrored*mix(metal,vec3(1.,.9,.8),rim)*1.35+vec3(1.,.62,.30)*(1.2*spark+.25*ghost);
    float ring = smoothstep(.05,.0,abs(d-.52))+.6*smoothstep(.03,.0,abs(d-.74));
    body += metal*.10*ring;
    shine += vec3(.95,.24,.06)*awake.y*(.16+.5*exp2(-d*d*5.));
    shine = mix(shine,shine*vec3(.10,.30,.75)+vec3(.02,.17,.62)*(.13+.42*exp2(-d*d*5.)),awake.z);
    body *= mix(vec3(1.),vec3(.12,.30,.70),awake.z);
  } else {
    // Behind the glass the steps of the barrel, then the blades of the iris, whose
    // opening has seven corners, and nothing but dark beyond.
    vec2 tilt = side.xy/max(.25,-side.z);
    vec2 iris = off-.60*tilt;
    float turned = atan(iris.y,iris.x)+.35, blade = 6.2831853/7.;
    float corner = length(iris)*cos(mod(turned,blade)-.5*blade)/cos(.5*blade);
    float open = smoothstep(.375,.36,corner);
    float seam = smoothstep(.03,.0,abs(fract((turned+2.1*(length(iris)-.37))/blade)-.5)*length(iris));
    float barrel = .5+.5*cos(d*38.);
    vec3 steps = mix(vec3(.004,.005,.009),vec3(.034,.038,.054),barrel*smoothstep(.62,.95,d));
    vec3 metal = vec3(.030,.033,.045)*(.55+.9*fract(floor(turned/blade)*.37))*(1.-.65*seam)+vec3(.05,.05,.06)*smoothstep(.03,.0,abs(corner-.385));
    body = mix(mix(metal,steps,smoothstep(.70,.76,length(iris))),vec3(.001,.001,.003),open);
    vec3 coat = mix(vec3(.34,.20,1.),vec3(.08,.80,.60),smoothstep(.15,.95,r+.30*off.y));
    shine = mirrored*(coat*.55+rim)+vec3(1.,.95,.9)*1.5*spark+coat*(.7*ghost);
    // Every element deeper in the barrel gives back a smaller picture of its own.
    for (int i=1;i<4;i++) {
      float far = float(i);
      vec2 at = off-.17*far*tilt;
      float size = .86-.15*far, inside = smoothstep(size,size-.03,length(at));
      vec3 facet = basis*normalize(vec3(at*(i == 2 ? -.95 : .55+.25*far),-1.));
      vec3 colour = i == 1 ? vec3(.20,.62,.42) : i == 2 ? vec3(.72,.26,.60) : vec3(.70,.48,.16);
      shine += inside*colour*around(reflect(-view,facet),.05)*.20/far+colour*.10*smoothstep(.022,.0,abs(length(at)-size));
    }
    shine += coat*awake.x*(.10+.42*exp2(-d*d*7.));
  }
  float edge = smoothstep(.93,1.,r);
  shine *= 1.-.85*edge;
  return body*(1.-edge);
}

// How steep a metal's picture is at ST, along both of its axes and per unit of the set.
// UNIT is the length that the picture covers. The steps between the taps are never finer
// than a pixel, and they pass over the grain of the picture: a light that follows every
// grain is noise.
vec2 steepness(sampler2D metal, vec2 st, float unit) {
  float size = float(textureSize(metal,0).x), wide = size*max(length(dFdx(st)),length(dFdy(st)));
  float level = max(1.6,log2(max(1.,wide))+.5), apart = .75*exp2(level)/size;
  vec2 x = vec2(apart,0.), y = vec2(0.,apart);
  return vec2(textureLod(metal,st+x,level).r-textureLod(metal,st-x,level).r,
    textureLod(metal,st+y,level).r-textureLod(metal,st-y,level).r)/(2.*apart*unit);
}

// The share of a line from the middle of a tile outwards that lies in this pixel.
float line(float x, float from, float to) {
  float wide = fwidth(x), away = abs(fract(x)-.5);
  return smoothstep(from-.7*wide,to+.7*wide,away)*mix(1.,.5,smoothstep(.2,.8,wide));
}

// The share of a stripe that lies in this pixel. X counts stripes, WIDE is the share that is one.
float stripe(float x, float wide) {
  float blur = max(fwidth(x),1e-4), away = abs(fract(x)-.5);
  return mix(clamp((.5*wide-away)/blur+.5,0.,1.),wide,smoothstep(.4,1.,blur));
}

// A direction after the surface has been given a slope in its own two coordinates. Along the
// outline of a thing all of it lies within a few pixels and would only glitter.
vec3 bent(vec3 n, vec2 slope) {
  slope *= smoothstep(.02,.40,abs(dot(n,normalize(from-place))));
  vec3 x = dFdx(place), y = dFdy(place), a = cross(y,n), b = cross(n,x);
  float size = dot(x,a);
  vec3 steep = dot(slope,dFdx(st.xy))*a+dot(slope,dFdy(st.xy))*b;
  return normalize(n-steep*sign(size)/max(abs(size),1e-9));
}

${buoyMetalwork}

void main() {
  vec3 view = normalize(from-place);
  vec3 plain = normalize(cross(dFdx(place),dFdy(place)));
  if (dot(plain,view) < 0.) plain = -plain;
  vec3 n = normalize(normal);
  if (dot(n,plain) < 0.) n = -n;
  vec3 body, emission = vec3(0.), tint = vec3(1.);
  // How much it mirrors from the front, how much more at a grazing angle, and how it answers a lamp.
  float polish = 1., mirror = .10, grazing = .75, shine = .16, rough = .34, open = st.z;
  bool front = material == optical || material == infrared;
  if (material < 16) {
    // The deck and the portal are flat, and their pictures lie on them from outside.
    vec3 side = abs(n);
    int facet = side.x > .63 ? 0 : side.y > .63 ? 1 : 2;
    vec2 at = facet == 0 ? local.zy : facet == 1 ? local.xz : local.xy;
    bool runway = material == 11;
    float plates = runway ? 260. : 75., relief = .29;
    vec3 panel = texture(plating,at/plates+.35).rgb, pipe = texture(frame,at/88.).rgb;
    float seam = texture(alloy,at/82.).r, wear = textureLod(alloy,at/210.+.2,3.).r;
    body = pipe*.55+vec3(.05,.055,.07);
    polish = .5;
    if (material == 1) { body = panel*1.2; polish = .3; grazing = .22; }
    else if (material == 4) { body = pipe*.13; polish = .14; rough = .6; }
    else if (material == 5) {
      // Milled aluminium: clean, with a trace of use.
      body = mix(vec3(.34,.35,.37)*(.82+.3*wear),panel*.62,.22);
      polish = .95; rough = .20; relief = .08;
    } else if (material == 6 || material == 7) {
      // Along the runway the lamps lead out into space, one wave with every second beat.
      float lead = local.y < 1.2 && local.y > .3 ? .5+.7*pow(.5+.5*cos(.079*local.z-time*5.236),5.) : 1.;
      emission = lead*(material == 6 ? vec3(1.44,.66,.13) : vec3(1.15,1.12,1.));
    } else if (material == 8) {
      body *= .3;
      emission = vec3(.55,1.15,1.6)*thrust;
    } else if (runway) {
      float back = local.z-${deckShift.toFixed(1)};
      float gap = line(back/35.+.32,.465,.5);
      float lane = min(abs(local.x+57.),abs(local.x-57.));
      float scorched = (1.-smoothstep(6.,34.,lane+22.*seam))*(.6+.8*seam);
      vec4 fine = texture(grain,at/37.);
      body = (.075+.36*panel*seam/.6+vec3(.0,.012,.036))*(1.-gap*.78)*(1.-.45*scorched)*(.80+.40*fine.a)*(1.+.5*fine.b);
      polish = .26*(.7+.6*texture(grain,at/171.).g); rough = .36;
#ifdef FILM_DETAIL
      if (filmDetail() > 0. && facet == 1) deckHardware(vec2(local.x,back),body,n,rough);
#endif
      // The turntable stands so close over the deck that little light gets under its edge.
      open *= mix(.45,1.,smoothstep(34.,56.,length(place.xz-vec2(${post[0].toFixed(1)},${post[2].toFixed(1)}))));
    } else if (material == 12) {
      float across = (at.y+.94*at.x)*.17, width = max(.02,fwidth(across));
      float paint = 1.-smoothstep(.23-.5*width,.23+.5*width,abs(fract(across-.27)-.5));
      body = mix(vec3(.05),vec3(.93,.49,.095),mix(paint,.46,smoothstep(.35,1.,width)))*(.75+.4*wear)*(.86+.28*texture(grain,at/29.).g);
      relief = .1;
    }
    // Relief finer than a pixel would only shimmer.
    relief *= 1.-smoothstep(.10,.55,length(fwidth(at)));
    vec2 steep = material == 1 || runway ? steepness(plating,at/plates+.35,plates) : steepness(frame,at/88.,88.);
    vec3 slope = steep.x*basis[facet == 0 ? 2 : 0]+steep.y*basis[facet == 1 ? 2 : 1];
    n = normalize(n-relief*(slope-plain*dot(plain,slope)));
  } else if (!front) {
    vec4 fine = texture(grain,st.xy/23.), broad = texture(grain,st.yx/97.+.37);
    float smudge = broad.g, scratch = fine.b;
    if (material == foil) {
      // Foil over soft blankets: large dents, and in them small flat faces with sharp folds.
      vec4 fold = texture(crinkle,st.xy/43.);
      vec2 dent = texture(crinkle,st.yx/151.+.31).yx-.5, crease = 2.*fold.rg-1.;
      vec2 slope = crease*.95+dent*.85;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        // A second, much finer crumple in the film over the blanket.
        vec4 wrinkle = texture(crinkle,st.yx/11.+.47);
        slope += (wrinkle.gr-.5)*.48;
        fold.a += .08*wrinkle.a;
      }
#endif
      n = bent(n,slope);
      // What the distance blurs together is as rough as it was steep.
      float lost = max(0.,fold.a-dot(crease,crease));
      rough = sqrt(.024+.6*lost);
      body = vec3(.27,.110,.014)*(.80+.30*fold.b);
      tint = vec3(1.,.60,.22); mirror = .95; grazing = .20; shine = .85;
    } else if (material == metal || material == bright || material == titanium || material == graphite) {
      // The tool left streaks along the first coordinate.
      float streak = texture(grain,vec2(st.x/61.,st.y/7.)).r-.5;
      bool lustre = material == bright;
      n = bent(n,vec2(0.,streak*(lustre ? .06 : .13)));
      rough = lustre ? .13 : .27+.10*(smudge-.5);
      tint = lustre ? vec3(.86,.87,.90) : vec3(.74,.75,.78)*(.86+.28*smudge);
      body = tint*(lustre ? .10 : .19)*(1.+.3*streak);
      mirror = lustre ? .85 : .62; grazing = .25; shine = lustre ? .6 : .42;
#ifdef FILM_DETAIL
      if (filmDetail() > 0. && material != graphite) {
        vec4 tool = texture(grain,st.xy/vec2(21.,4.6));
        n = bent(n,vec2((fine.a-.5)*.043,(tool.r-.5)*.13));
        body *= 1.+.44*(tool.r-.5)+.21*(fine.a-.5)+.6*scratch;
        rough = max(.09,rough+.12*(tool.r-.5)-.06*scratch);
        open *= shellShade();
      }
#endif
      if (material == titanium) {
        float heat = clamp((local.z-17.4)/13.4+.10*(smudge-.5),0.,1.);
        tint = mix(mix(vec3(.80,.60,.34),vec3(.52,.32,.56),smoothstep(.05,.45,heat)),mix(vec3(.26,.40,.78),vec3(.60,.62,.66),smoothstep(.7,1.,heat)),smoothstep(.40,.75,heat));
        body = tint*.16;
      } else if (material == graphite) {
        // Dark paint, baked on.
        body = vec3(.105,.112,.128)*(.80+.40*smudge)+vec3(.10)*scratch;
        n = normalize(normal)*sign(dot(normal,plain));
        n = bent(n,(fine.ga-.5)*vec2(.05));
        tint = vec3(1.); mirror = .045; grazing = .42; shine = .10; rough = .36;
      }
    } else if (material == enamel || material == note || material == livery || material == orange) {
      // Paint: a skin that is not quite flat, a little dust, and hair-thin scratches.
      n = bent(n,(fine.ga-.5)*vec2(.045,.045));
      body = material == orange ? vec3(.86,.255,.040) : vec3(.70,.69,.655);
      body *= .84+.26*smudge+.07*(fine.a-.5);
      body = mix(body,material == orange ? vec3(.50,.19,.07) : vec3(.40,.395,.385),.18*scratch);
      mirror = .045; grazing = .45; shine = .14; rough = .24+.16*smudge;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        vec4 paint = texture(grain,st.xy/13.);
        body *= 1.+.13*(paint.a-.5)-.13*paint.b;
        rough += .19*(paint.g-.5);
        open *= shellShade();
      }
#endif
      if (material == livery) {
        // Her name on the leaf that lies outside while the wings are folded.
        vec2 at = (local.xy-vec2(-306.,0.))/vec2(81.,133.)+.5;
        body *= texture(leafArt,at).rgb*1.12;
      } else if (material == note) {
        // A marker on the enamel, already a little rubbed.
        vec2 at = (local.xy-${spot(noteAt)})/${spot(noteSize, -1)}+.5;
        float ink = texture(letters,vec2(at.x*${share(rows.note[2])},mix(${low(rows.note)},${high(rows.note)},clamp(at.y,.01,.99)))).r;
        body = mix(body,vec3(.016,.022,.065),ink*(.80+.24*smudge));
      }
    } else if (material == cells) {
      vec2 cell = local.xy/vec2(10.,11.), q = abs(fract(cell)-.5), width = max(fwidth(cell),vec2(1e-4));
      // Crystals cut from round bars have their corners off. Between them lies the amber film.
      vec2 inside = clamp((.482-q)/width+.5,0.,1.);
      float share = mix(inside.x*inside.y*clamp((.90-q.x-q.y)/max(width.x,width.y)+.5,0.,1.),.92,smoothstep(.3,.9,max(width.x,width.y)));
      float tone = fract(sin(dot(floor(cell),vec2(12.99,78.23)))*4375.85);
      float bars = stripe(cell.x*3.,.045), fingers = stripe(cell.y*30.,.16);
      // Each cell leans a hair, so no two gleam alike.
      n = bent(n,.05*(vec2(tone,fract(tone*7.13))-.5)+.02*(fine.ga-.5));
      body = mix(vec3(.16,.085,.03),vec3(.014,.036,.115)*(.75+.6*tone)+vec3(.20,.21,.23)*max(bars,.22*fingers),share);
      // Film that keeps the glare off lets only a blue sheen come back.
      float sheen = pow(1.-clamp(dot(n,view),0.,1.),2.);
      emission = vec3(.010,.028,.082)*(.35+.9*sheen)*(.7+.6*tone)*share*open;
      mirror = .11; grazing = .85; shine = .30; rough = .10+.05*smudge;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        emission += cellGlass(cell,tone,share,n,view,body)*open;
        mirror = .14;
        tint = mix(vec3(1.),vec3(.40,.70,1.),share*.72);
      }
#endif
    } else if (material == reflector) {
      float r = length(local.xy);
      float ring = stripe(r/7.5,.03);
      body = vec3(.66,.67,.68)*(.74+.36*smudge)*(1.-.25*ring);
      mirror = .05; grazing = .28; shine = .08; rough = .42;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        reflectorSkin(r,body,n,rough);
        mirror = .12; shine = .17;
      }
#endif
    } else if (material == lettering) {
      bool heat = local.x > 0.;
      vec2 at = (local.xy-(heat ? ${lens(1)} : ${lens(0)}).xy+vec2(15.,18.9+3.6))/vec2(30.,7.2);
      float ink = texture(letters,vec2(.5*at.x+(heat ? .5 : 0.),mix(${low(rows.names)},1.,at.y))).r;
      body = mix(vec3(.026,.027,.031),vec3(.93,.89,.80),ink);
      emission = vec3(.16,.15,.13)*ink;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        body = namePlate(ink,fine,at);
        emission += vec3(.035,.044,.050)*ink;
      }
#endif
      n = bent(n,(fine.ga-.5)*.04);
      mirror = .04; grazing = .35; shine = .10; rough = .30;
    } else if (material == engraved) {
      // Fine white letters around the front of each camera.
      bool heat = local.x > 0.;
      vec2 off = local.xy-(heat ? ${lens(1)} : ${lens(0)}).xy;
      float turn = fract(.75-atan(off.y,off.x)*.15915494), high = (length(off)-12.1)/1.6;
      float level = log2(max(1.,length(fwidth(local.xy))*.5*float(textureSize(letters,0).x)/81.));
      float ink = textureLod(letters,vec2(turn,heat ? mix(${low(rows.heatRing)},${high(rows.heatRing)},high) : mix(${low(rows.opticalRing)},${high(rows.opticalRing)},high)),level).r;
      body = vec3(.020,.021,.025)+vec3(.62,.60,.55)*ink;
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        body = lensMount(off,view,ink,fine);
        emission = vec3(.057,.061,.072)*ink;
      }
#endif
      n = bent(n,vec2(0.,.12*(texture(grain,vec2(st.x/61.,st.y/11.)).r-.5)));
      mirror = .05; grazing = .5; shine = .14; rough = .30;
    } else if (material == black || material == knurled || material == rubber) {
      body = vec3(.021,.022,.026)*(.8+.4*smudge);
      mirror = .05; grazing = .55; shine = .16; rough = .30;
      if (material == rubber) { body *= .8; rough = .55; mirror = .02; grazing = .2; shine = .04; }
      if (material == knurled) {
        // Two sets of grooves that cross, so that a glove finds a hold.
        vec2 groove = vec2(st.x+st.y,st.x-st.y)*1.9, width = fwidth(groove);
        vec2 slope = cos(groove*6.2831853)*(1.-smoothstep(.25,.8,width));
        n = bent(n,.42*vec2(slope.x+slope.y,slope.x-slope.y));
        rough = mix(.30,.46,smoothstep(.25,.8,max(width.x,width.y)));
        mirror = .16; shine = .25;
      }
    } else if (material == sleeve || material == cloth) {
      // Braid, and around the light bundle a cord every few turns.
      vec2 weave = vec2(st.y*1.6+st.x*1.2,st.y*1.6-st.x*1.2), width = fwidth(weave);
      float seen = 1.-smoothstep(.2,.7,max(width.x,width.y));
      vec2 thread = sin(weave*6.2831853)*seen;
      n = bent(n,.22*vec2(thread.x-thread.y,thread.x+thread.y));
      float cord = stripe(st.y/6.,.10);
      body = material == sleeve ? mix(vec3(.040,.042,.050),vec3(.16),cord) : mix(vec3(.46,.38,.25),vec3(.12,.10,.07),cord);
      body *= 1.+.22*thread.x*thread.y;
      mirror = .03; grazing = .25; shine = .06; rough = .45;
    } else if (material == marking) {
      // Paint on the deck, worn off where the pods set down.
      vec2 at = local.xz;
      vec4 worn = texture(grain,at/41.);
      vec3 plates = .10+.34*texture(plating,at/260.+.35).rgb;
      float left = smoothstep(.30,.52,worn.g*.75+.35*worn.a)*(1.-.7*worn.b);
      body = mix(plates*vec3(.55,.54,.56),vec3(.74,.72,.66)*(.80+.3*worn.a),left);
      mirror = .03; grazing = .2; shine = .08; rough = .45;
    } else if (material == print) {
      // Stickers. Those that warn are yellow.
      vec2 grid = st.xy, at = vec2(grid.x/6.*${share(rows.stickers[2])},mix(${high(rows.stickers)},${low(rows.stickers)},grid.y/4.));
      float ink = texture(letters,at).r;
      bool warns = grid.y > 2. && grid.y < 3. && grid.x < 3.;
      body = mix(warns ? vec3(.80,.50,.05) : vec3(.62,.62,.60),vec3(.035,.036,.045),ink);
      mirror = .05; grazing = .4; shine = .12; rough = .26;
    } else if (material == amberLens) {
      // A cap of ribbed glass with a row of small lamps behind it.
      vec2 at = st.xy;
      float hot = exp2(-2.6*dot(at*vec2(.8,1.),at*vec2(.8,1.))), rim = smoothstep(1.02,.72,max(abs(at.x),abs(at.y)));
      float rib = .90+.20*stripe(at.x*4.5,.5);
      body = vec3(.5,.2,.03);
      emission = mix(vec3(.62,.21,.022),vec3(1.65,.90,.27),hot)*rib*(.35+.65*rim);
#ifdef FILM_DETAIL
      if (filmDetail() > 0.) {
        float diodes = stripe(3.5*at.x+.5,.48)*(1.-smoothstep(0.,.53,abs(at.y)));
        emission *= .72+.42*hot+.65*diodes;
        n = bent(n,vec2(.11*sin(at.x*28.27),.004*at.y));
      }
#endif
      rough = .16; mirror = .06;
    } else {
      // The lamp on her mast: a hot core behind clear glass.
      float facing = clamp(dot(n,view),0.,1.);
      body = vec3(.05);
      emission = vec3(1.02,1.03,1.10)*(.30+(.35+1.25*pulse)*pow(facing,2.2));
      rough = .10; mirror = .08;
    }
  }

  float visibility = 1.;
  vec3 at = .5+.5*shadowPosition;
  if (max(max(abs(shadowPosition.x),abs(shadowPosition.y)),abs(shadowPosition.z)) < 1.) {
    vec2 texel = 1./vec2(textureSize(shadowMap,0));
    visibility = 0.;
    for (int y=0;y<3;y++) for (int x=0;x<3;x++) visibility += texture(shadowMap,at+vec3((vec2(x,y)-1.)*texel,-.0016));
    visibility /= 9.;
  }
  // Where the surface bends within a pixel, its gloss is that much wider. Otherwise
  // single pixels would light up and go out while the camera moves.
  vec3 bentX = dFdx(n), bentY = dFdy(n);
  rough = sqrt(rough*rough+min(.16,.35*(dot(bentX,bentX)+dot(bentY,bentY))));

  // Under the deck there is only the planet, above it the deck takes that light away.
  float shaded = decked > 0. && place.y > 0. ? decked*smoothstep(300.,30.,abs(place.x-8.))*smoothstep(330.,170.,place.z)*exp2(-place.y/150.) : 0.;
  float down = clamp(.5-.5*n.y,0.,1.), glimpsed = mix(down,down*down*down,decked);
  vec3 fill = (mix(vec3(.10,.13,.23),vec3(.19,.22,.28),down*decked)*mix(1.,1.-down,1.-decked)+below*mix(1.,.10,shaded)*glimpsed)*mix(.72,1.,starlight)*open;
  // Light of the star that the deck throws back.
  fill += vec3(.34,.20,.09)*shaded*max(0.,-n.y)*starlight;
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    float face = max(0.,dot(n,vec3(-.38,.33,-.86)));
    fill += vec3(.16,.23,.35)*face*open*decked;
  }
#endif
  float ndl = max(0.,dot(n,sun))*visibility;
  vec3 key = starColour*starlight;
  vec3 toLamp = lamp-place;
  float near = 1./(1.+dot(toLamp,toLamp)*.000028);
  toLamp = normalize(toLamp);
  vec3 work = lampColour*1.25*near*decked;
  float worked = max(0.,dot(n,toLamp));
  vec3 rgb = body*(fill+key*ndl+work*worked);
  float facing = clamp(dot(n,view),0.,1.), fresnel = pow(1.-facing,4.);
  vec3 ray = reflect(-view,n);
  float tight = 1./(rough*rough);
  vec3 gleam = key*visibility*pow(max(0.,dot(ray,sun)),tight)*(.5+tight*.012)
    +work*pow(max(0.,dot(ray,toLamp)),tight)*(.35+tight*.008);
  vec3 mirroredWorld = around(ray,rough);
#ifdef FILM_DETAIL
  if (filmDetail() > 0.) {
    mirroredWorld += benchLight(ray,rough)*(material == foil ? .43 : 1.);
    if (material == black || material == engraved || material == knurled) {
      mirroredWorld *= 1.85;
      mirror *= 1.42;
    }
  }
#endif
  // Gold film swallows the blue and most of the green, whatever stands before it.
  if (material == foil) mirroredWorld = mix(mirroredWorld,vec3(dot(mirroredWorld,vec3(.35,.5,.15))),.72);
  rgb += polish*tint*(mirroredWorld*(mirror+grazing*fresnel)*open+gleam*(shine+.5*fresnel));
  // Whoever looks towards the star sees its light run around the edges.
  rgb += key*visibility*.5*fresnel*smoothstep(.1,.95,-dot(view,sun));
  if (front) {
    vec3 mirrored;
    rgb = glassFront(view,material == infrared,mirrored)*(fill+work*worked+.4*key*ndl);
    rgb += mirrored;
  }
  color = vec4(min(rgb,vec3(.73))+.28*(1.-exp(-max(vec3(0.),rgb-.73)*3.6))+emission,1.);
}`;
