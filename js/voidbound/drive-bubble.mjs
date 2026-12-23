// The drive keeps a long bubble of quiet space around the ship. Its edge
// bends the light of the passage behind it. Nothing else marks it.
// Needs jumpCamera, passageCourse, passageWalls and noise().
export const driveBubble = `
const float bubbleLength = 770., bubbleWidth = 330.;

// Measures space so that the bubble becomes a sphere of radius 1.
vec3 inBubble(vec3 v, vec3 axis, float strain) {
  vec3 along = axis*dot(v,axis);
  return along/(bubbleLength*(1.-.09*strain)) + (v-along)/(bubbleWidth*(1.-.15*strain));
}

// x: how far the line of sight passes from the middle of the bubble. 1 is the
// edge. yz: how fast that grows per film pixel. The edge gives a little
// from the start. Under strain the bubble tightens and its edge trembles.
vec3 bubbleEdge(vec2 p, float t) {
  vec3 middle = jumpLocalEye(shipMiddle,t);
  vec3 axis = normalize(jumpLocalEye(shipMiddle+vec3(1000.,0.,0.),t)-middle);
  float strain = tension(t), count = beat(t);
  vec3 look = inBubble(vec3((p-filmCenter)*vec2(1.,-1.),focalLength),axis,strain);
  vec3 center = inBubble(middle,axis,strain);
  float reach = dot(center,look)/dot(look,look);
  vec3 miss = center-look*reach;
  float edge = length(miss);
  vec2 growth = -reach/max(edge,1e-4)*inBubble(miss,axis,strain).xy*vec2(1.,-1.);
  // Only the light close to the edge shows the tremble.
  float close = (.3+.7*strain)*(1.-smoothstep(.12,.3,abs(edge-1.)));
  if (close > 0.) {
    vec2 lap = normalize(p-filmCenter-focalLength*middle.xy/middle.z*vec2(1.,-1.))*2.6;
    edge += close*.055*(noise(lap+40.+vec2(0.,1.3*count))+.5*noise(lap*2.7+60.-vec2(1.9*count,0.))-.75);
  }
  return vec3(edge,growth);
}

// How far the clouds are pushed off the edge, in film pixels.
const float calmPush = 62., strainPush = 26.;
// How bright the light stands where a cloud presses against the edge.
const float calmThread = 1.2, strainThread = 1.5;
// How sharply the clouds may fold at the edge, from 0 to 1. A full fold cuts
// them off along a line.
const float deepestFold = .55;
// The walls are too far away to press until "four".
float pressure(float t) { return smoothstep(4.,7.,beat(t)); }

struct BentLight {
  vec2 shift;    // from the line of sight to where its light comes from, in film pixels
  float squeeze; // how many pixels of the passage share one pixel here
  float shade;   // what the quiet space inside takes away
  float thread;  // where the light piles up along the edge
};
BentLight bentLight(vec2 p, float t) {
  float power = passageLight(t), strain = tension(t);
  vec3 bubble = bubbleEdge(p,t);
  float slope = max(1e-5,length(bubble.yz));
  vec2 outward = bubble.yz/slope;
  float away = (bubble.x-1.)/slope;
  // The clouds are pushed off the edge and crowd together outside. Inside
  // they spread out again. The push is the same on both sides of the edge, so
  // that no seam is left to draw the outline.
  float push = calmPush+strainPush*strain;
  // While the passage is calm the bend has no crease at the edge. The clouds
  // fold there only once the walls press.
  float firm = pressure(t), folded = deepestFold*firm;
  float crowd = .62*push, spread = 1.2*push;
  float bend, squeeze = 1.;
  if (away > 0.) {
    float fold = exp(-away/crowd), curve = exp(-away*away/(push*push));
    bend = push*mix(curve,fold,folded);
    squeeze += mix(2.*away/push*curve,push/crowd*fold,folded);
  } else {
    bend = push*exp(-away*away/(spread*spread));
  }
  float quiet = (.62+.12*strain)*smoothstep(-4.,75.,-away);
  // The walls press unevenly. In places the thread is wide, in others it is
  // gone. It is sharper towards the ship than towards the wall.
  float press = smoothstep(.28,.74,noise(outward*2.3+20.+.22*beat(t)));
  float thread = firm*press*(away < 0. ? exp2(-away*away/(3.+9.*press)) : exp2(-away/(2.+7.*press+3.*strain)));
  return BentLight(-outward*bend*power,mix(1.,squeeze,power),quiet*power,thread*power);
}
// The thread is the light of the cloud that presses against the edge. Where
// only the dark lies behind it, there is none.
vec3 brightThread(BentLight bent, vec3 gas, float strain) {
  float pressing = smoothstep(.08,.40,dot(gas,vec3(.3,.5,.2)));
  return gas*pressing*bent.thread*(calmThread+strainThread*strain);
}
`;
