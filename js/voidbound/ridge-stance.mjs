// The original coat, head and feet all face the same direction. Turn at
// the hips first, carry the collar with the ribs, and let the eyes lead
// a much smaller movement about the base of the skull.
export const stance = `
vec3 farPose(vec3 p) {
  float lift=ease(.73,3.52), find=ease(5.87,7.98);
  float inhale=breath();
  float weight=1.-smoothstep(548.,763.,st.y);
  float spine=1.-smoothstep(329.,546.,st.y);
  vec3 hip=unproject(vec3(1007.,534.,0.),false);
  vec3 move=vec3(-4.+6.*lift-3.*find,0.,3.*lift);
  vec3 neck=unproject(vec3(1013.,311.,0.),false);
  mat2 balance=turn(-.012+.021*lift-.012*find);
  mat2 shoulder=turn(-.029+.054*lift+.02*find);
  vec3 rise=vec3(0.,-2.3,1.9)*inhale;
  // Transform the section normals by the inverse transpose of unproject.
  surfaceNormal.xy/=1.-rest.z/focal(false);
  surfaceNormal.z+=dot(rest.xy-centre,surfaceNormal.xy)/focal(false);
  if (part>=8.) {
    vec3 skull=p-neck;
    float upper=part==8. ? 1.-smoothstep(293.,312.,st.y) : 1.;
    mat2 tilt=turn((-.108+.092*lift+.046*find)*upper);
    mat2 yaw=turn((-.041+.052*lift+.033*find)*upper);
    mat2 pitch=turn((.031-.045*lift-.03*find)*upper);
    skull.xy=tilt*skull.xy;
    skull.xz=yaw*skull.xz;
    skull.yz=pitch*skull.yz;
    surfaceNormal.xy=tilt*surfaceNormal.xy;
    surfaceNormal.xz=yaw*surfaceNormal.xz;
    surfaceNormal.yz=pitch*surfaceNormal.yz;
    p=skull+neck;
  }
  p-=hip;
  p.xy=mix(p.xy,balance*p.xy,spine);
  p.xz=mix(p.xz,shoulder*p.xz,spine);
  surfaceNormal.xy=mix(surfaceNormal.xy,balance*surfaceNormal.xy,spine);
  surfaceNormal.xz=mix(surfaceNormal.xz,shoulder*surfaceNormal.xz,spine);
  p+=hip+move*weight+rise*spine;
  if (part==6.) {
    // Separate at the hips and keep both soles flat. The rear foot
    // stays a little further down the slope throughout the weight shift.
    float leg=control.y*smoothstep(604.,813.,st.y);
    p.x+=16.*leg;
    p.z+=9.*leg;
  }
  if (part==9.) {
    float s=smoothstep(1040.,1170.,st.x);
    float wind=sin(2.42*story-3.45*s)+.28*sin(5.25*story-5.*s);
    p+=vec3(6.*s*wind,10.*s*wind,14.*s*sin(story*2.8-s));
  }
  return p;
}`;

// Suppress the amber baked into the opposite shoulder. Relight from
// the same lantern as the instrument, preserving the blue night fill.
// The atlas carries folds finer than the mesh, including the cuffs.
export const clothLight = `
vec3 wideLight(vec3 rgb) {
  vec3 n=normalize(surfaceNormal);
  vec3 sky=vec3(.42,.68,1.)*(.014+.048*max(0.,dot(n,normalize(vec3(.29,-.95,.21)))));
  if (part==9.) return rgb+sky*.50;
  vec2 size=vec2(textureSize(plate,0));
  vec4 fold=textureLod(plate,materialUV(st-vec2(2.6,-.7),part,size),1.35);
  float bevel=1.-fold.a;
  float lit=illuminance(point);
  float rim=1.-smoothstep(0.,.6,edge);
  if (part==8.) {
    float cheek=spot((st-vec2(979.,286.))/vec2(19.,15.));
    float ear=spot((st-vec2(997.,286.))/vec2(14.,12.));
    return rgb+sky+tungsten*lit*(cheek*(4.3+4.*rim+6.*bevel)+1.36*ear);
  }
  bool coat=part==7.;
  float side=smoothstep(1002.,coat?1052.:1031.,st.x);
  float amber=max(0.,rgb.r-rgb.b);
  float key=smoothstep(.013,.18,amber)*side;
  vec3 cool=vec3(.146,.222,.348)*rgb.r+(coat?vec3(.053,.012,.008):vec3(.009,.012,.024));
  float crease=clamp(9.*(rgb.r-fold.r/max(.001,fold.a)),-.55,1.45);
  rgb=mix(rgb,cool,key);
  float facing=max(0.,dot(n,normalize(lamp-point)));
  float wrap=1.-smoothstep(coat?939.:962.,coat?1031.:1014.,st.x);
  float light=lit*wrap*(.57+6.8*facing*facing+3.4*rim+6.*bevel)*(1.+crease);
  // The warm highlight rolls off even on the shiny piping of the boots.
  light*=(1.06+rgb.r*4.);
  light=.83*(1.-exp(-1.74*light));
  vec3 tint=coat?vec3(1.,.38,.082):tungsten;
  // Keep shadow detail on the folds that face the sky.
  return rgb+tint*light+sky*(.59+clamp(3.*rgb.r+crease,0.,.91));
}`;
