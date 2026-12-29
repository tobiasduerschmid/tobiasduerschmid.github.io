// The ray-traced picture carries the pottery's uneven silhouette, painted
// stripes, tea and handles. Add only light that moves across the glaze
// with the eye and grain too fine for the atlas. All coordinates are on
// the object, including while it drifts past the instrument panel.
export const deskMaterials = `
#ifdef FILM_DETAIL
float ribbon(float distance_,float width) {
  float blur=width+.33*pixel;
  return exp2(-distance_*distance_/(blur*blur))*width/blur;
}
vec3 glaze(vec3 base, vec2 p, bool warm) {
  vec2 centre=warm ? vec2(1192.,417.) : vec2(900.,409.6);
  float radius=warm ? 107. : 97.4;
  vec2 q=p-centre;
  float u=clamp(q.x/radius,-1.,1.);
  float depth=sqrt(max(0.,1.-u*u));
  float height=q.y-(warm ? 3.3 : 1.9)*u;
  float angle=atan(u,.02+depth);
  vec2 at=vec2(radius*angle,height-11.*depth);
  float lip=length(vec2(q.x/radius,height/(warm ? 11.4 : 10.3)));
  float within=1.-smoothstep(.96,1.,abs(q.x/radius));
  float wall=within*smoothstep(-2.,4.,at.y)*(1.-smoothstep(204.,258.,at.y));
  float clear=1.-smoothstep(.69,.95,lip);
  float clay=grain(at*vec2(.38,.71));
  float fleck=grain(.83*at+5.7);
  float coarse=1.-smoothstep(.54,1.45,pixel);
  float grainLight=(.44*clay+.56*fleck-.5)*coarse;
  float pore=smoothstep(.80,.97,fleck)*smoothstep(.55,.89,clay)*coarse;
  base*=1.+wall*(.22*grainLight-.32*pore);
  // A small indentation where the glaze meets the lip bends the
  // reflected panel. A warmer edge comes from the opposite window.
  float roll=angle-.00052*drift+.012*grainLight+.0034*(grain(at*.24)-.5);
  float panel=ribbon((roll+.63)*radius,2.2);
  float sky=.27*ribbon((roll+.64)*radius,14.)+.34*ribbon((roll+1.17)*radius,5.);
  float gold=ribbon((roll-1.20)*radius,1.7)+.29*ribbon((roll-1.19)*radius,10.);
  vec3 reflection=vec3(.058,.108,.148)*(sky+.68*panel)+vec3(.43,.229,.053)*gold;
  base+=wall*reflection*(.79+grainLight)*(1.-base);
  // The meniscus remains stationary inside the cup as the camera passes.
  float tea=ribbon(height-4.3+4.5*u*u,.65)*ribbon(q.x-.18*drift,43.);
  float rim=ribbon(radius*(lip-1.),2.5)*smoothstep(-.86,.48,u);
  base+=(1.-base)*vec3(.51,.277,.092)*(.32*clear*tea+.38*rim);
  return base;
}

vec3 waxedWood(vec3 base,vec2 p,float z) {
  // Project through the same level lens that places the desk. The
  // varnish scatters the window along the grain, especially at the edge.
  vec2 wood=vec2((p.x-800.)*z/1200.,z);
  float bend=grain(wood*.007)*8.+.03*wood.x;
  float vein=grain(vec2(wood.x*.007,(wood.y+bend)*.25));
  float fine=grain(vec2(.086*wood.x,.96*wood.y+.12*bend));
  float pores=(.60*vein+.40*fine-.5)*(1.-smoothstep(.52,1.6,pixel));
  return base*(1.+.33*pores)+min(.5,base.r)*max(0.,pores)*vec3(.11,.078,.035);
}
#endif
`;
