/**
 * Mist on the ring and a breath of cool haze around the dark edge of the planet, for the camera that
 * passes. Both stay close to the colours of the place: the planet itself is not to look like
 * another one. Needs the uniforms time and from, the sampler ashBillows, and ringLight.
 */
export const wonders = `
// The haze over the edge of the globe, as high as HEIGHT.
vec3 coolHaze(float height) { return vec3(.10,.15,.26)*(.60*exp(-height*62.)+.16*exp(-height*17.)); }

// The mist lies on the ring as sheets one over the other. Each has a pattern of its own, so they move
// against each other as the camera passes, like a cloud with depth. PIXEL is the width of a pixel
// at a distance of 1.
vec4 mistSheet(vec3 ray, float high, float number, float before, float pixel) {
  float way = (high-from.y)/ray.y;
  if (way <= 0. || way > before) return vec4(0.);
  vec3 p = from+way*ray;
  float orbit = length(p.xz), there = smoothstep(1.10,1.50,orbit)*smoothstep(2.95,2.15,orbit);
  if (there <= 0.) return vec4(0.);
  // Seen flat, a pixel covers a long piece of it. Without this the mist would be a bundle of streaks.
  float slant = max(.03,abs(ray.y)), level = log2(max(1.,way*pixel*1024./slant)+3.);
  vec2 q = p.xz+number*vec2(.37,.61);
  float bank = textureLod(ashBillows,q*.27+vec2(.004,-.006)*time,max(2.,level-1.9)).r;
  float wisps = textureLod(ashBillows,q*.83+.24*bank+vec2(-.010,.008)*time,max(1.,level-.3)).b, fine = textureLod(ashBillows,q*2.3+.2*wisps+vec2(.016,.012)*time,max(1.,level+1.2)).g;
  float thick = there*smoothstep(.40+.03*number,.90,.60*bank+.32*wisps+.20*fine);
  float sunlit = starAt(p)*passing(p), ahead = max(0.,dot(ray,starWay)), a2 = ahead*ahead, a8 = a2*a2*a2*a2;
  float cover = (1.-exp(-thick*.026/slant))*smoothstep(.004,.040,from.y-high);
  // Golden towards the star, dusty beside it, and in the shadow the colour of embers with a little of the night.
  vec3 gold = mix(vec3(.46,.34,.25),vec3(1.7,.98,.42),smoothstep(0.,.75,a8))*sunlit*(.13+.40*a2*ahead+1.7*a8*a8);
  vec3 cold = vec3(.060,.050,.070)*(.45+1.2*wisps)+vec3(.20,.040,.014)*exp(-2.6*(orbit-1.2));
  return vec4(gold+cold,cover);
}
vec3 mistOver(vec3 rgb, vec3 ray, float before, float pixel) {
  if (ray.y > -1e-4) return rgb;
  // From the lowest to the highest.
  for (int k=0;k<4;k++) {
    float number = float(k);
    vec4 sheet = mistSheet(ray,.008+.020*number+.004*number*number,number,before,pixel);
    rgb = mix(rgb,1.-exp(-1.32*sheet.rgb),sheet.a);
  }
  return rgb;
}`;
