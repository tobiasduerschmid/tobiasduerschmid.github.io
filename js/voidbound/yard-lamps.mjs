// A fan in the lens of the yard camera. The Moon itself has no atmospheric
// haze. All of these rays vanish when the shuttle crosses the Sun.
export const yardRays = `
#ifdef FILM_DETAIL
vec3 craneRays(vec2 d,float distance) {
  vec2 axis = vec2(.8,.6);
  float across = dot(d,axis);
  float reach = abs(across);
  float offset = sign(across)*dot(d,vec2(-axis.y,axis.x));
  float u = offset/(24.+reach);
  // Groups of narrow rays inside a softer streak. The finite disc rounds
  // the core so the fine lines stay resolved on the way into the Sun.
  vec4 q = (u-vec4(-.33,-.17,.052,.31))*vec4(12.,23.,8.,13.);
  float blades = dot(exp2(-q*q),vec4(.36,.32,.44,.35));
  float streak = exp2(-3.5*u*u)*(.228+.145*cos(u*46.)+.069*cos(u*93.));
  float wing = .165*exp2(-3.8*u*u);
  // A few longitudinal scratches in the front glass throw finer traces
  // towards the high rail. They are deliberately weaker over the ship.
  float high = .18*exp2(-76.*(u+.46)*(u+.46))+.23*exp2(-520.*(u+.57)*(u+.57));
  float falloff = exp2(-distance/(across<0. ? 225. : 152.));
  return vec3(1.,.615,.296)*(blades+streak+wing+high)*smoothstep(0.,28.,reach)*falloff;
}
#endif
`;

// Lamp positions in the same station frame as the pressure doors and the
// outer apron. Positive y is down, positive z towards the camera.
export const yardLamps = `
#ifdef FILM_DETAIL
float reflectedLamp(vec3 p,vec3 n,vec3 source,float radius) {
  vec3 d = source-p;
  float square = max(.01,dot(d,d));
  float facing = max(0.,dot(n,d)*inversesqrt(square));
  return (.12+.88*facing)/(1.+square/(radius*radius));
}
vec3 spillOnDust(vec3 p,vec3 n) {
  // Three banks of work lights cast pools across the floor and the crater
  // rim. The pits and scarps facing away from their fixtures stay dark.
  if (p.z< -342. || p.z>875.) return vec3(0.);
  float aisle = reflectedLamp(p,n,vec3(-140.,162.,-236.),75.)
              + reflectedLamp(p,n,vec3(361.,162.,-236.),75.);
  float crane = reflectedLamp(p,n,vec3(18.,95.,-12.),118.);
  float walk = reflectedLamp(p,n,vec3(-279.,118.,364.),88.);
  float lit = .75*aisle+.41*crane+.32*walk;
  return vec3(1.,.521,.212)*lit*smoothstep(-342.,-195.,p.z)*(1.-smoothstep(536.,875.,p.z));
}
#endif
`;

// Keep the spill of the high work lights on their own metal. Positions
// along the sloping service rail come from the original crane drawing.
export const craneLight = `
#ifdef FILM_DETAIL
vec3 litGantry(vec3 rgb,vec2 pos,vec3 n,vec3 r,float polish,float occlusion,
               float visibility,float bevel,float edge,float heat) {
  float x = pos.x-836.;
  float rail = 171.+.278*x-.000075*x*x;
  float above = pos.y-rail;
  float fromDeck = 553.-.02*pos.x-pos.y;
  float reach = length(pos-dockSun);
  float light = exp2(-reach/340.);
  vec3 amber = vec3(1.,.492,.167);
  float rim = smoothstep(.08,.78,dot(n,yardLight())+.33);
  // The flanges facing the low sun catch a fine line of light along the
  // mill scale. Keep a cooler reflection of Earth in the recessed beams.
  float lit = visibility*rim*(.18+.82*light);
  float edgeLight = (.31+.62*polish)*bevel+.52*edge+.12;
  rgb += vec3(1.,.711,.37)*lit*edgeLight;
  // Back-light grazes the two near arcs and the undersides of the
  // upper crane. Only the thin rolled edges catch its reflection.
  float crane = (1.-smoothstep(29.,66.,abs(above)))+.8*(1.-smoothstep(214.,358.,pos.x));
  float glint = light*crane*polish*(bevel+.16*edge)*(.46+.54*abs(n.y));
  rgb += vec3(1.,.611,.246)*glint*(.37+.63*visibility);
  float metal = (.48+.52*occlusion)*(.31+.45*polish+bevel);
  // Paired lamps underneath the overhead crane, a second bank along
  // the service deck and the low, recessed tunnel entrances.
  float under = exp2(-abs(above-18.)*.049);
  float span = abs(mod(pos.x-106.+20.,40.)-20.);
  float upper = under*(.21+.55*exp2(-span*span*.014));
  float along = abs(mod(pos.x-302.+17.,34.)-17.);
  float strip = exp2(-abs(fromDeck+17.)*.036)*(.26+.54*exp2(-along*along*.013));
  float gate = min(abs(pos.x-717.),abs(pos.x-1143.));
  float bay = exp2(-abs(pos.y-626.)*.047-gate*.018);
  float railLamp = upper*max(.18,.65-.47*n.y);
  float reflection = .5+.5*max(0.,r.y);
  float deck = strip*(.48+.52*max(0.,n.y))+.51*bay;
  rgb += amber*metal*(railLamp+deck)*reflection*takeoff.dockLamps;
  rgb += vec3(.18,.076,.012)*heat*polish;
  return rgb;
}
#endif
`;
