import { steel, paint, chrome, amber, black, lantern } from './yard-beams.mjs';

// Both the lamps and the pools of light under them follow this survey.
// Each road starts at a pressure door and runs diagonally towards the lens.
const depth = 1744, reach = 460, floor = 195, halfWidth = 56;
const sections = 18, rail = 49, lamp = 6;
const roads = [[717,-297],[1143,-527]].map(([door,run]) => [(door-836)*depth/1480,run]);

export function approaches({beam,light}) {
  for (const [start,run] of roads) {
    // Project each mark back into the drawing of the portal and the hoist.
    const at = (t,side,height=0) => {
      const d = depth-reach*t;
      const x = start+run*t+side;
      return [836+x*1480/d,470.5+(floor-height)*1480/d,1480-d];
    };
    for (let i=0;i<sections;i++) {
      const a = i/sections, b = (i+1)/sections;
      beam(at(a,0),at(b,0),2.7,halfWidth,steel);
      for (const side of [-1,1]) {
        const edge = side*rail;
        beam(at(a,edge,4),at(b,edge,4),1.5,2.2,chrome);
        beam(at(a,side*7,3),at(a+.028,side*7,3),.88,1.2,paint);
        light(...at(a,edge,lamp),1.72,i%4 ? amber : lantern);
        if (i%3===0) {
          beam(at(a,edge,2),at(a,edge,14),1.2,1.24,black);
          light(...at(a,edge,15),1.44,lantern);
        }
      }
    }
  }
}

export const approachLight = `
#ifdef FILM_DETAIL
const vec2 roads[${roads.length}] = vec2[](${roads.map(([start,run]) => `vec2(${start},${run}.)`).join(',')});
// The nearest lantern on the near rail is enough. At the middle of a
// span the next one takes over at the same distance. Alpha is the amount
// of the surrounding light that can reach the dust under a deck.
vec4 roadLight(vec3 p,vec3 n,bool soil) {
  vec4 light = vec4(0.,0.,0.,1.);
  float z = p.z-dockFocal+${depth}.;
  if (z< -43. || z>${reach+43}.) return light;
  for (int i=0;i<roads.length();i++) {
    vec2 at = vec2(p.x-roads[i].x,z), axis = vec2(roads[i].y,${reach}.);
    float reach = length(axis);
    vec2 direction = axis/reach;
    float side = dot(at,vec2(direction.y,-direction.x));
    float run = dot(at,direction);
    vec2 edge = vec2(max(-run,run-reach),abs(side)-${halfWidth}.);
    float gap = length(max(vec2(0.),edge));
    if (gap>40.) continue;
    if (soil) light.a *= 1.-.64*exp2(-.24*gap);
    vec2 from = at-vec2(sign(side)*${rail}.,0.);
    float stepSize = reach/${sections}.;
    float post = clamp(round(dot(from,direction)/stepSize),0.,${sections-1}.);
    vec2 d = direction*post*stepSize-from;
    vec3 way = vec3(d.x,${floor-lamp}.-p.y,d.y);
    float falloff = 1./(1.+.008*dot(way,way));
    float facing = .37+.63*max(0.,dot(n,way)/max(.1,length(way)));
    light.rgb += vec3(1.,.461,.163)*falloff*facing*(1.-smoothstep(23.,40.,gap))*takeoff.dockLamps;
  }
  return light;
}
#endif
`;
