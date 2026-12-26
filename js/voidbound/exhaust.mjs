import { ignition, impact, cutoff, secondsPerFilm } from './flight-time.mjs';

// Hot, fast core inside a slower turbulent boundary. Sample the material
// noise in coordinates travelling aft so filaments are carried by the flow.
// Once she can leave her first orbit, UNDER_WAY is defined, see createWanderer.
export const engineLight = `
#ifdef UNDER_WAY
uniform float thrust; // how hard her engines burn there
#endif
float enginePower(float bank, float t) {
  if (amount == 0.) return mix(.092,.72,takeoff.engines);
#ifdef UNDER_WAY
  if (phase == 4.) return .02+.94*thrust*(1.+.023*sin(4.4*t+bank)+.012*cos(8.2*t-bank));
#endif
  // On her first orbit the drive is offline.
  if (phase == 4.) return .02;
  float burn = .72+.18*smoothstep(.14,3.9,t);
  if (phase == 0.) burn = mix(.092,burn,takeoff.engines);
  if (phase==2.) {
    // Malik opens the throttle on "Jumping now". The bells cut out in
    // succession as the impact cuts electrical power after emergence.
    float throttle = smoothstep(${ignition}-.16,${ignition}+.21,t);
    float surge = .22+.81*throttle;
    burn = mix(surge,.025,smoothstep(${impact.toFixed(1)}+bank*${(.12/secondsPerFilm).toFixed(5)},${cutoff},t));
  } else if (phase>1.5) {
    burn = (.96+.16*smoothstep(.8,5.9,t))*
           (1.-.98*smoothstep(6.36+bank*.22,8.26,t));
  }
  return burn*(1.+.023*sin(4.4*t+bank)+.012*cos(8.2*t-bank));
}

float spool(float bank) { return enginePower(bank,time); }

vec3 exhaustTint() {
  return phase>1.5 && phase<3.5 ? vec3(.042,.93,.84) : blue;
}

// Before she lifts, the bells only glow.
vec3 pilotLight() { return blue*.047*halo(length(local)/12.); }

vec3 bloom() {
  if (material == 13.) {
    float power = (.61 + .31*sin(time*2.5))*spool(1.)+.12;
    return power * amber * (.51*halo(length(local)/10.) + .21*halo(local.x/33.)*halo(local.y/1.3));
  }
  if (amount == 0. && takeoff.engines == 0.) return pilotLight();
  float d = max(0.,-local.x), y = local.y;
  // When the drive opens or shuts down, the change travels aft through
  // each trail. Light on the nozzle itself responds immediately.
  float power = enginePower(material-10.,phase==2. ? time-d/1280. : time);
  vec3 tint = exhaustTint();
  float flare = halo(y/1.32)*halo(local.x/46.);
  // Let the first gas grow out of that glow.
  if (amount == 0.) power *= takeoff.pilot;
  vec3 lens = tint*.36*halo(length(local)/24.)+vec3(.24,.48,.65)*flare*.31;
  if (local.x>0.) return power*lens;
  float gust = time-(d/(phase>1.5 ? 248. : 194.));
  vec2 flow = vec2(.64*gust+material,.033*y+.37*material);
  float shear = textureLod(alloy,flow*.32,2.6).r-.48;
  float ripple = sin(11.*gust+material)+.56*cos(5.9*gust-y*.33);
  float width = 6.7+d*(.073+.009*ripple);
  float v = (y+d*.052*(shear+.26*ripple))/width;
  float gas = textureLod(alloy,flow*.77+vec2(.15*shear,.032*ripple),1.6).g;
  float core = exp2(-v*v*2.9)*(.77+.4*gas);
  float rays = 0.;
  for (int i=0;i<7;i++) {
    float strand = float(i)-3.;
    float bend = strand*.314 + .093*sin(gust*6.7+3.6*strand+material);
    float l = (v-bend-.18*shear)*19.;
    rays += exp2(-l*l)*(.14+.15*sin(9.*gust+strand*.71)+.35*gas);
  }
  float edge = abs(v)-1.-.12*shear;
  float sheath = exp2(-edge*edge*27.)*(.29+.39*gas);
  float attenuation = exp2(-d/(34.+47.*power))*smoothstep(0.,9.,d);
  vec3 plume = tint*(.52*exp2(-.42*v*v)+.73*core+sheath+.79*rays);
  plume += vec3(.64,.9,1.)*core*.78*exp2(-d/39.);
  return power*(lens+attenuation*plume);
}
`;
