import { finishes } from './wanderer-fit.mjs';

// The sculpt is in keel/up/starboard coordinates. Carry its smooth normals,
// wear masks and the diffuse light baked in the yard into the cameras'
// common frame (starboard/up/keel). Other passes need only position.
export const hullInputs = `
#ifdef FILM_DETAIL
layout(location=3) in vec3 side;
layout(location=4) in vec4 marks;
layout(location=5) in vec4 lamps;
out vec3 deckNormal;
centroid out vec4 finishMark;
centroid out vec4 deckLight;
#endif
void readFinish() {
#ifdef FILM_DETAIL
  deckNormal = side.zyx;
  finishMark = marks;
  deckLight = vec4(12.*lamps.rgb*lamps.rgb*vec3(1.4,1.02,.62),lamps.a);
#endif
}
`;

// The geometry owns its UVs. In particular each metre along a window
// gallery has the same scale as it does when seen from a shuttle.
export const hullCoating = `
#ifdef SCULPTED_HULL
in vec3 deckNormal;
centroid in vec4 finishMark;
centroid in vec4 deckLight;
const float panels = ${finishes.plates}., works = ${finishes.works}., brass = ${finishes.bronze}.;
const float panes = ${finishes.glass}., bulbs = ${finishes.lamp}.;

void gallery(vec3 dx, vec3 dy, vec3 view, vec3 n, vec2 du, vec2 dv,
             inout vec3 base, inout vec3 glow, inout float rough) {
  vec2 strip = vec2(local.x/1.6,local.y);
  float width = max(.002,abs(du.x)+abs(dv.x));
  vec3 room = plateBatch(vec2(floor(local.x/4.8),19.*step(0.,n.x)));
  vec3 light = mix(vec3(1.,.44,.12),vec3(1.,.74,.39),room.y);
  if (room.y > .95) light = vec3(.49,.77,1.);
  float lit = step(.24,room.x)*mix(.22,1.,step(.38,room.x))*(.60+.80*room.z);
  lit = mix(lit,.72,smoothstep(2.,7.,width));
  float edge = abs(fract(strip.x)-.5)*1.6;
  float pane = mix(clamp((.71-edge)/width+.5,0.,1.),.86,smoothstep(.6,1.6,width));
  base = vec3(.023,.042,.068);
  rough = .14;
  glow = light*lit*pane*(1.56+.48*smoothstep(.45,3.,width));
  if (filmDetail() > 0.) {
    cabinGlass(strip,view,n,dx,dy,du/vec2(1.6,1.),dv/vec2(1.6,1.),base,glow,rough);
  }
}

vec3 castRelief(vec3 n, vec3 dx, vec3 dy, vec2 du, vec2 dv, vec2 slope) {
  vec3 a = cross(dy,n), b = cross(n,dx);
  vec3 s = a*du.x+b*dv.x, t = a*du.y+b*dv.y;
  float scale = inversesqrt(max(1e-16,max(dot(s,s),dot(t,t))));
  return normalize(n+scale*(s*slope.x+t*slope.y));
}

// The light sources of this film move. Only the light from her own
// fittings travels with the ship. The main shader handles the sun,
// the planet, the engine glow, the power loss and the scuff.
float coatShip(vec3 p, vec3 dx, vec3 dy, vec3 view,
               inout vec3 n, inout vec3 base, inout vec3 glow,
               inout float rough, inout float metal) {
  vec2 du = dFdx(local), dv = dFdy(local);
  n = normalize(deckNormal);
  if (dot(n,view)<0.) n = -n;
  metal = 0.;
  if (material == panes) {
    gallery(dx,dy,view,n,du,dv,base,glow,rough);
    return 1.;
  }
  if (material == bulbs) {
    glow = mix(vec3(1.,.42,.12),vec3(1.,.68,.36),finishMark.r)
      *2.4*(.25+1.5*finishMark.r)*(.55+.45*abs(dot(n,view)));
    base = vec3(.04);
    rough = .22;
    return 1.;
  }
  float open_ = clamp(finishMark.a+deckLight.a,0.,1.);

  float layer = 3.*(material-panels);
  vec3 colour = textureGrad(finishes,vec3(local,layer),du,dv).rgb;
  vec3 form = textureGrad(finishes,vec3(local,layer+1.),du,dv).rgb;
  vec3 kind = textureGrad(finishes,vec3(local,layer+2.),du,dv).rgb;
  float uneven = .5;
  vec3 fine = vec3(.5);
  if (filmDetail() > 0.) {
    fine = textureGrad(finishes,vec3(local.yx*5.3+.37,layer+2.),du.yx*5.3,dv.yx*5.3).rgb;
    uneven = textureGrad(finishes,vec3(local*.23+finishMark.r,layer+2.),du*.23,dv*.23).r;
    n = castRelief(n,dx,dy,du,dv,(form.xy*2.-1.)*1.15);
  }
  // Albedo is sRGB. Channels holding normal, roughness, metal and
  // occlusion were authored in linear light.
  vec3 paint = pow(colour,vec3(2.2));
  float bright = material == panels ? .78 : material == works ? 1.1 : 1.02;
  float gun = material == panels ? 1.-smoothstep(.24,.36,finishMark.r) : 0.;
  float worn = smoothstep(.55,1.,finishMark.g)*smoothstep(.36,.62,fine.r+.35*(uneven-.5));
  float dirt = finishMark.b*smoothstep(.2,.8,uneven+.3*finishMark.b);
  vec3 bare = material == brass ? vec3(.86,.56,.25) : material == works ? vec3(.30,.30,.31) : vec3(.36,.35,.34);
  base = paint*bright*(.30+1.30*finishMark.r)*(.80+.9*(uneven-.42))*(.90+.2*fine.b);
  base = mix(base,vec3(.13,.145,.17)*(.6+1.1*dot(paint,vec3(.6))),gun);
  base = mix(base*(1.-.62*dirt),bare,worn*.75);
  rough = clamp(mix(kind.r-.16*gun+.12*dirt+.1*(fine.r-.5),.36,worn),.16,.96);
  metal = max(max(kind.g*(material == brass ? .50 : material == works ? .70 : 1.),worn*.8),gun*.5);
  if (material == panels) {
    // Cool enamel in shadow separates the skin from the brass above it.
    base *= mix(vec3(.78,.92,1.16),vec3(.97,1.,1.04),gun);
    float foot = max(length(dx),length(dy));
    if (filmDetail() > 0. && foot < 1.8) {
      // The large prefabricated sections carry inspection covers. Lay
      // them in metres, with the same filtered bevels as the flight rig.
      vec3 across = abs(n.x)>abs(n.y) ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
      float access = smoothstep(.58,.92,max(abs(n.x),abs(n.y)));
      access *= 1.-smoothstep(.68,1.8,foot);
      vec3 plate = base, tilted = n;
      float satin = rough;
      float joint = machinedPlate(vec2(p.z,dot(p,across)),max(.012,foot),vec3(0.,0.,1.),across,
                                  false,plate,tilted,satin);
      base = mix(base,plate*joint,.54*access);
      n = normalize(mix(n,tilted,.64*access));
      rough = mix(rough,satin,access);
    }
  }
  glow = deckLight.rgb*(.26*base+.022);
  return mix(.50,1.,open_)*mix(.48,1.,form.b);
}
#endif
`;
