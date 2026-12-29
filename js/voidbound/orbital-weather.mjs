// Fine weather in the coordinates of sky-chart.mjs. A film can approach
// from any direction. Keep the currents, the cloud deck and its shadows
// on the globe, even when the sea is just a sliver in a cabin window.
export const orbitalWeather = `
#ifdef FILM_DETAIL
// The chart stretches over many pixels in the foreground. Look slightly
// farther along the ray for the tops: see their illuminated crests above
// the shaded wall, with a soft shadow offset on the water below.
void cloudBanks(vec2 ground, vec2 at, vec4 chart, inout vec3 sky, inout float shade) {
  vec2 dx = dFdx(at), dy = dFdy(at);
  float near = 1.-smoothstep(5.,12.,length(ground));
  vec2 rise = ground*(.003+.004*chart.r);
  vec4 top = texture(forms,chartAt(at+rise));
  vec4 base = texture(forms,chartAt(at-.6*rise));
  // Bright cellular edges up close and thin, high, trailing cirrus.
  vec2 along = vec2(1.,-.34);
  mat2 shear = mat2(along,vec2(-along.y,along.x));
  vec2 streak = vec2(.19,.73);
  vec2 place = shear*at*streak;
  float ice = textureGrad(clouds,place+.35,shear*dx*streak,shear*dy*streak).r;
  float curl = textureGrad(clouds,at*1.62+.7,dx*1.62,dy*1.62).r
              -textureGrad(clouds,at*1.62+.7,dx*9.,dy*9.).r;
  float crest = top.r-base.r;
  float body = max(sky.x,top.r*.87);
  float opening = clamp(1.-sky.z,0.,1.);
  float wisps = .25*smoothstep(.15,.65,ice)*(.3+body);
  float pile = body+near*curl*body*(1.-body)*2.8;
  float cover = clamp(pile+wisps*(1.-pile),0.,1.);
  float light = sky.y/max(.035,sky.x);
  light = mix(light,1.33*top.g/max(top.r,.035),max(0.,top.r-sky.x));
  light += near*(.50*curl-.10*crest)+.33*max(-crest,0.);
  light *= 1.-.34*smoothstep(.05,.6,crest);
  light = mix(light,.62,wisps*(1.-pile)/max(cover,.025));
  // Keep the eye and the rotating spiral independent of the cloud chart.
  sky.xy = mix(sky.xy,vec2(cover,cover*clamp(light,.025,1.35)),opening);
  shade = max(shade,.75*base.r*(1.-top.r));
}

// Reflected sky lies deep under the wind-streaks. The facets facing
// the star leave a broken strip of gold along the specular track.
vec3 openSea(vec3 sea, vec2 at, vec4 chart, float daylight, float reflection, vec3 beam) {
  vec2 dx = dFdx(at), dy = dFdy(at);
  mat2 shear = mat2(.45,-.21,.09,.94);
  vec2 swell = shear*at+vec2(0.,.13*chart.b);
  float wind = textureGrad(clouds,swell,shear*dx,shear*dy).r;
  vec2 waves = vec2(.95,2.45);
  float ripple = textureGrad(clouds,at*waves+.52,dx*waves,dy*waves).r;
  float fleck = ripple-textureGrad(clouds,at*waves+.52,dx*waves*7.,dy*waves*7.).r;
  float streaks = wind-textureGrad(clouds,swell,shear*dx*14.,shear*dy*14.).r;
  float clear = smoothstep(.11,.62,chart.b);
  sea *= vec3(.85,.94,1.04)+vec3(.32,.43,.40)*streaks+.24*fleck;
  sea += vec3(.005,.11,.115)*clear*daylight*(.36+wind);
  float glitter = clamp(2.1*fleck+.87*streaks,-.52,.90);
  sea += beam*daylight*reflection*(glitter+.17*smoothstep(.39,.7,ripple));
  return max(vec3(0.),sea);
}
#endif
`;
