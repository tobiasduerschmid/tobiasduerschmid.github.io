import { filmDetail } from './film-detail.mjs';
import { basins, reliefHash } from './yard-relief.mjs';
import { approachLight } from './yard-roads.mjs';
import { yardLamps } from './yard-lamps.mjs';

// The survey already knows which parts of the crater floor see the Sun.
// Keep those shadows intact. The finer scales of the material respond to
// the light at the current frame, even when the preview changes resolution.
export const lunarRock = `
${filmDetail}
${yardLamps}
#ifdef FILM_DETAIL
precision highp int;
${reliefHash}
// Value and both derivatives in one lookup. Different orientations keep
// the grain from lining up with a row of the terrain map.
vec3 grain(vec2 p,float size,float span,mat2 turn,int seed) {
  vec2 q = turn*p/size;
  ivec2 i = ivec2(floor(q));
  vec2 t = fract(q), f = t*t*(3.-2.*t);
  vec4 h = vec4(lot(i,seed).x,lot(i+ivec2(1,0),seed).x,
                lot(i+ivec2(0,1),seed).x,lot(i+ivec2(1),seed).x)-.5;
  vec2 rows = mix(h.xz,h.yw,f.x);
  vec2 slope = (6.*t*(1.-t))*vec2(mix(h.y-h.x,h.w-h.z,f.y),rows.y-rows.x);
  // The layer height is proportional to size. Its slope is independent of it.
  return (1.-smoothstep(.32,1.,span/size))*vec3(mix(rows.x,rows.y,f.y),slope*turn);
}
const mat2 across = mat2(.8,.6,-.6,.8);
const mat2 along = mat2(.28,-.96,.96,.28);
const mat2 oblique = mat2(.96,.28,-.28,.96);

// The Moon has no air to scatter sunlight into these shadows. A face
// looking back at Earth gets a cool edge. Amber comes from the two gates.
vec3 reflectedLight(vec3 p,vec3 n) {
  vec3 earth = skyDirection(dockEarth)*vec3(1.,-1.,-1.);
  vec3 cool = vec3(.071,.143,.238)*takeoff.farEarth*max(0.,dot(earth,n));
  float lamp = lampsAt(p)*takeoff.dockLamps;
  vec3 warm = vec3(.145,.063,.021)*lamp*max(.12,-.57*n.y-2.4*n.z);
  return dustTint*(cool+warm+spillOnDust(p,n)*takeoff.dockLamps);
}

vec3 roughStone(vec3 p,vec3 n,vec3 view,float sun) {
  // Shear the grain through the rock. A break in the dark vein turns
  // from the top onto the side without a seam in the material.
  vec2 q = p.xz+p.y*vec2(.55,-1.74);
  float span = max(length(dFdx(q)),length(dFdy(q)));
  vec3 block = grain(q,1.54,span,across,135);
  vec3 vein = grain(q,.53,span,along,136);
  vec2 slope = block.yz+.66*vein.yz;
  vec3 fractured = normalize(n+.24*vec3(slope.x,dot(slope,vec2(.55,-1.74)),slope.y));
  float split = 1.-smoothstep(.0,.05+.11*span,abs(block.x+.18*vein.x));
  float tint = .52+.36*block.x+.22*vein.x-.12*split;
  vec3 lit = regolith(fractured,view,sun,lampsAt(p),.58);
  // Warm reflected light from the sun-facing dust below the rock.
  lit += vec3(.07,.065,.057)*sun*max(0.,n.z+.1);
  return tint*lit+reflectedLight(p,fractured)+.6*jetsOn(p,fractured);
}
#endif
`;

export const lunarDust = `
${lunarRock}
${approachLight}
#ifdef FILM_DETAIL
// The same impact positions as the survey. Fractures run down the wall
// into the bowl and fade into pale rays outside the lip.
const vec4 impacts[${basins.length}] = vec4[](
  ${basins.map(row => `vec4(${row.join(',')})`).join(',\n  ')});
float ejecta(vec2 p, float span, float grit) {
  float prominence = 0.;
  vec2 direction = vec2(0.);
  for (int i=0;i<impacts.length();i++) {
    vec4 crater = impacts[i];
    vec2 offset = (p-crater.xy)/crater.z;
    float wall = 1.-smoothstep(.06,.78,abs(length(offset)-1.));
    float weight = (.2+crater.w)*wall;
    if (weight>prominence) {
      direction = offset;
      prominence = weight;
    }
  }
  if (prominence==0.) return 0.;
  vec2 ray = normalize(direction);
  vec3 grooves = grain(17.*ray+grit,1.,span*.5,across,121);
  return prominence*(.5+grooves.x);
}

// Small chips sit just above the powder. They face the same grazing Sun as
// the full-sized stones. Keep both their crowns and shadows inside a cell.
vec3 chips(vec3 soil,vec2 p,float span,float sun,float density) {
  const float pitch = 6.8;
  vec2 q = p/pitch;
  vec4 l = lot(ivec2(floor(q)),137);
  float radius = .21+.34*l.z*l.z;
  if (l.w>density || span>2.*radius) return soil;
  vec2 offset = (fract(q)-vec2(.21,.38)-l.xy*vec2(.58,.38))*pitch/radius;
  float aa = max(.1,.55*span/radius);
  float weight = 1.-smoothstep(.7,2.,span/radius);
  vec2 toSun = normalize(vec2(yardLight().x,-yardLight().z));
  float run = clamp(-dot(toSun,offset),0.,2.55);
  float d = length(offset+run*toSun);
  float shadow = 1.-smoothstep(.72-aa,1.+aa,d+.08*run);
  // The view looks almost horizontally across the chips.
  vec2 crown = vec2(offset.x,.69*offset.y-.37);
  float edge = max(length(crown),1.21*abs((across*crown).x));
  float cover = 1.-smoothstep(.8-aa,.98+aa,edge);
  float face = smoothstep(.08,.52,dot(toSun,crown));
  vec3 stone = soil*(.28+.72*face)+sun*face*vec3(.53,.435,.359);
  return mix(soil*(1.-.86*weight*sun*shadow),stone,cover*weight);
}

vec3 fineSoil(vec3 place,vec3 slope,vec4 survey,vec3 nearby) {
  vec2 p = vec2(place.x,dockFocal-place.z);
  vec2 dx = dFdx(p), dy = dFdy(p);
  // At a shallow viewing angle a pixel is a long, narrow patch of ground.
  float area = abs(determinant(mat2(dx,dy)));
  float span = mix(sqrt(area),max(length(dx),length(dy)),.32);
  vec3 rock = grain(p,21.,span,across,126);
  vec3 shale = grain(p,5.1,span,along,127);
  vec3 gravel = grain(p,1.97,span,oblique,128);
  // The faces of the grains stand up out of the soil. Include height in
  // their coordinates or they look like long streaks at this grazing angle.
  vec2 face = vec2(p.x,.33*p.y-.71*place.y);
  float width = max(length(dFdx(face)),length(dFdy(face)));
  face += .41*vec2(gravel.x,shale.x);
  vec3 powder = grain(face,.72,width,across,129);
  if (filmDetail()>1.) powder += 1.14*grain(face,.35,width,along,130);
  float rays = ejecta(p,span,.55*gravel.x);
  float rubble = smoothstep(-.08,.42,rock.x+.43*shale.x+.49*rays);
  float rough = .48+.28*rubble+.42*rays;
  vec2 micro = .038*rock.yz+.071*shale.yz+rough*(.103*gravel.yz+.15*powder.yz);
  vec3 n = normalize(slope+vec3(-micro.x,0.,micro.y));
  // Only modulate the illuminated part of the survey. A low ridge cannot
  // turn a shadow cast by the ship into a bright fleck.
  float exposed = survey.a*smoothstep(.065,.23,survey.g);
  float scatter = clamp(3.56*dot(n-slope,yardLight()),-.81,.67);
  float tint = .98+.17*rock.x+.16*shale.x+.16*gravel.x+.22*powder.x+.22*rays;
  vec3 mineral = vec3(1.)+rock.x*vec3(.053,.012,-.094);
  vec3 lit = survey.rgb*(1.+exposed*scatter)+reflectedLight(place,n);
  // Inside a crater some light reaches a wall by way of the opposite
  // slope. The radiance of that ground is already in the survey mipmaps.
  float bank = smoothstep(.05,.43,length(slope.xz));
  lit += (.063+.19*bank)*max(vec3(0.),nearby-survey.rgb);
  vec4 apron = roadLight(place,n,true);
  lit = lit*apron.a+.34*apron.rgb;
  vec3 soil = mineral*tint*(lit+dustTint*jetsOn(place,n));
  return chips(soil,p,span,exposed,.27+.5*rubble+.54*rays);
}
#endif
`;
