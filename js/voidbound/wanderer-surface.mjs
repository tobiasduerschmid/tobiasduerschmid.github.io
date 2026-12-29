import { filmDetail } from './film-detail.mjs';

// The launch camera and the orbit cameras use different kinds of light.
// Their materials share one drawing in ship coordinates (starboard, up,
// forward). Sizes below are in hull units, including the filter footprint.
export const hullSurface = `
${filmDetail}
#ifdef SCULPTED_HULL
uniform highp sampler2DArray finishes;

// The older hull uses the same brushed, bronze and enamel surfaces as the
// bridge. Project onto the axes of each casting in ship space so that the
// highlights stay on the surface through the camera cuts and jump.
float brushedMetal(vec2 position, vec3 along, vec3 across, vec3 dx, vec3 dy,
                   bool painted, float foot, inout vec3 base, inout vec3 n, inout float rough) {
  bool bronze = material == 3. || material == 8. || material == 9.;
  float layer = painted ? 0. : bronze ? 6. : 3.;
  float scale = painted ? 1./93. : bronze ? 1./48. : 1./66.;
  vec2 uv = position*scale;
  vec2 du = vec2(dot(dx,along),dot(dx,across))*scale;
  vec2 dv = vec2(dot(dy,along),dot(dy,across))*scale;
  vec3 colour = textureGrad(finishes,vec3(uv,layer),du,dv).rgb;
  vec3 form = textureGrad(finishes,vec3(uv,layer+1.),du,dv).rgb;
  vec3 finish = textureGrad(finishes,vec3(uv,layer+2.),du,dv).rgb;
  vec3 neutral = painted ? vec3(.69,.67,.65) : bronze ? vec3(.74,.58,.36) : vec3(.36);
  float show = 1.-smoothstep(.8,2.6,foot);
  base *= mix(vec3(1.),clamp(colour/neutral,.38,1.58),show*(painted ? .92 : .60));
  rough = clamp(rough+show*(.65*(finish.r-.52)-.06*finish.g),.17,.89);
  vec3 slope = along*(2.*form.x-1.)+across*(2.*form.y-1.);
  n = normalize(n+show*(slope-n*dot(n,slope))*(painted ? .83 : .61));
  return mix(1.,form.b,.72*show);
}
#endif
#ifdef FILM_DETAIL
vec3 plateBatch(vec2 index) {
  vec3 n = fract(index.xyx*vec3(.1031,.1030,.0973));
  n += dot(n,n.yxz+33.33);
  return fract((n.xxy+n.yxx)*n.zyx);
}

// Coverage of a strip, including when *both* edges are in one sample.
float inlay(float distance_, float radius, float span) {
  return clamp((radius-distance_)/span+.5,0.,1.)-clamp((-radius-distance_)/span+.5,0.,1.);
}

// The inner pane is set back in a gasket. Trace the view through it to the
// first wall of a cabin. A table, the ceiling luminaire and the shadow of
// the frame move past each other while the camera runs down a row.
void cabinGlass(vec2 windowUV, vec3 view, vec3 n, vec3 dx, vec3 dy, vec2 du, vec2 dv,
                inout vec3 base, inout vec3 glow, inout float rough) {
  vec2 span = max(abs(du)+abs(dv),vec2(.002));
  float fine = 1.-smoothstep(.10,.54,max(span.x,span.y));
  if (fine <= 0.) return;
  float handedness = sign(du.x*dv.y-dv.x*du.y);
  vec3 right = (dx*dv.y-dy*du.y)*handedness;
  vec3 up = (dy*du.x-dx*dv.x)*handedness;
  right *= inversesqrt(max(1e-18,dot(right,right)));
  up *= inversesqrt(max(1e-18,dot(up,up)));
  vec2 q = (fract(windowUV)-.5)*vec2(1.,sign(up.y));
  float facing = clamp(dot(n,view),.04,1.);
  vec3 ray = vec3(-dot(view,right),-dot(view,up)*sign(up.y),facing);
  vec2 aperture = vec2(.342,.408);
  vec2 frame = abs(q)-aperture;
  float edge = max(max(frame.x,frame.y),.7071*(frame.x+frame.y+.063));
  float pixel = max(span.x,span.y);
  float pane = clamp(.5-edge/pixel,0.,1.);
  float gasket = inlay(edge-.036,.012,pixel);
  // Ray-box intersection. The cabin is twice as deep as a half-pane.
  vec2 side = (aperture-sign(ray.xy)*q)/max(abs(ray.xy),vec2(.0001));
  float front = min(min(side.x,side.y),.73/ray.z);
  vec3 hit = vec3(q,0.)+front*ray;
  vec2 wall = hit.xy/aperture;
  float z = hit.z/.73;
  vec3 variation = plateBatch(vec2(floor(windowUV.x),71.));
  float ceiling = smoothstep(.87,1.,wall.y);
  float light = .32+.41*z+.28*wall.y;
  light += ceiling*(.37+1.7*inlay(z-.34,.086,pixel));
  light += 1.08*inlay(wall.y-.69,.054,2.6*pixel);
  light *= 1.-.50*inlay(abs(wall.x)-.79,.046,3.*pixel)*smoothstep(.9,1.,z);
  light *= .54+.46*smoothstep(.0,.21,z);
  vec2 table = q+.16*ray.xy/ray.z;
  float console = (1.-smoothstep(-.16-pixel,-.16+pixel,table.y))*smoothstep(.14,.18,hit.z);
  light = mix(light,.12+1.4*inlay(table.y+.19,.014,pixel),console);
  // A cabinet deeper in the cabin passes behind the console.
  vec2 cabinet = q+.43*ray.xy/ray.z;
  float cupboard = inlay(cabinet.x+mix(-.23,.23,variation.z),.09,pixel)
                   *inlay(cabinet.y+.13,.26,pixel)*smoothstep(.40,.46,hit.z);
  light *= 1.-.68*cupboard*(1.-console);
  // Illuminate only rooms that the current shot has switched on. A row
  // narrower than a pixel returns to the original integrated radiance.
  float blind = inlay(q.x-.06,.014,pixel)*step(.72,variation.g);
  glow *= mix(1.,pane*(1.-.83*blind)*light*(1.45+.53*variation.x),fine);
  base = mix(base,mix(vec3(.034,.047,.064)+gasket*vec3(.38,.32,.22),
                      vec3(.019,.050,.085),pane),fine);
  rough = mix(rough,mix(.36,.11,pane),fine);
}

// A lined ceramic throat and the ribs of two concentric injector rings.
// Only modulate the light from the existing spool and charge curves.
void injector(float pixel, inout vec3 base, inout vec3 glow) {
  float r = length(local), a = atan(local.y,local.x+.00001)/6.2831853;
  float fine = 1.-smoothstep(.04,.19,pixel);
  float ring = inlay(r-.805,.018,pixel)+.8*inlay(r-.58,.014,pixel);
  float slot = inlay(r-.861,.027,pixel)+inlay(r-.675,.030,pixel);
  float ribs = abs(fract(a*48.+.62*r)-.5);
  float blades = inlay(ribs,.13,pixel*9.)*smoothstep(.30,.75,r);
  float lip = inlay(r-.93,.016,pixel)+inlay(r-.719,.012,pixel);
  base *= 1.+fine*(lip+.56*blades-.6*slot);
  glow *= 1.+fine*(1.55*ring+.58*lip-.55*slot-.41*blades);
}

// Glass over the circular docking light, then the narrow bars along the
// hangar and drive. Keep the energy in a distant, unresolved bar constant.
void lampCover(vec3 p, float foot, vec2 du, vec2 dv, inout vec3 glow) {
  vec2 pixel = abs(du)+abs(dv);
  if (material == 6.) {
    vec3 port = keelSpace(vec3(695.,408.,93.));
    vec2 q = (p.zy-vec2(port.x,-port.y))/vec2(8.8,6.8);
    float r = length(q), width = foot/7.;
    if (r < 1.02 && abs(p.x-port.z) < 3.) {
      float glass = inlay(r-.56,.045,width)+.72*inlay(r-.83,.032,width);
      float ridge = inlay(r-.64,.037,width)+inlay(r-.39,.025,width);
      float core = exp2(-13.*r*r);
      glow *= mix(vec3(1.),vec3(.89+.76*glass-.72*ridge)+core*vec3(.68,1.54,3.2),
                  1.-smoothstep(.11,.27,width));
      return;
    }
  }
  // On a winding, both coordinates follow the turn. Cutting the edges of
  // that chart as if it were a rectangle would darken the crown of an arch.
  if (abs(du.x*dv.y-du.y*dv.x) < max(1e-9,.04*pixel.x*pixel.y)) {
    if (pixel.y < .0001) return;
    float gap = inlay(abs(fract(local.y)-.5)-.5,.044,max(.002,pixel.y));
    glow *= 1.055-.62*gap;
    return;
  }
  float fine = 1.-smoothstep(.13,.50,max(pixel.x,pixel.y));
  if (fine <= 0.) return;
  vec2 edge = min(fract(local),1.-fract(local));
  vec2 near_ = clamp((edge-.071)/max(vec2(.002),pixel)+.5,0.,1.);
  float lens = near_.x*near_.y;
  float hot = exp2(-34.*(edge.y-.5)*(edge.y-.5));
  glow *= mix(vec3(1.),.24+lens*(.82+hot*vec3(.19,.36,.62)),fine);
}

// Service panels cut into a larger casting. A hatch has a rubber seal
// inside a raised lip. The slats of a radiator have a steep, dark return.
void inspectionCover(vec2 q, vec2 halfSize, bool radiator, float foot,
                     inout float shade_, inout vec2 slope, inout float bare) {
  vec2 side = abs(q)-halfSize;
  float edge = max(max(side.x,side.y),.7071*(side.x+side.y+.84));
  float inside = clamp(.5-edge/foot,0.,1.);
  float seal = inlay(edge,.16,foot), rim = inlay(edge-.32,.13,foot);
  vec2 out_ = side.x > side.y ? vec2(sign(q.x),0.) : vec2(0.,sign(q.y));
  shade_ *= 1.-.77*seal;
  bare += rim*.56;
  slope += out_*.34*(rim-seal);
  if (radiator) {
    float shown = 1.-smoothstep(.29,.86,foot);
    float tooth = (fract(q.y/.93)-.5)*.93;
    shade_ *= mix(1.,.44+shown*(.48*inlay(tooth-.20,.16,foot)-.25*inlay(tooth+.16,.20,foot)),inside);
    slope.y += inside*shown*.48*inlay(tooth-.18,.17,foot);
  } else {
    float handle = abs(q.x)-halfSize.x+.83;
    float grip = inlay(handle,.32,foot)*inlay(q.y,.87,foot);
    shade_ *= 1.-inside*(.28+.38*grip);
    bare += .58*grip*inlay(handle,.11,foot);
  }
}

// Field-replaceable tiles have different sizes within each armour course.
// All the relief perturbs the same normal that sees the star, the lamps,
// the reflected sky and the bent light from the jump.
float machinedPlate(vec2 at, float foot, vec3 along, vec3 across, bool recess,
                    inout vec3 base, inout vec3 n, inout float rough) {
  vec2 pitch = recess ? vec2(24.,11.) : vec2(47.,21.);
  at.x += floor(at.y/pitch.y)*.37*pitch.x;
  vec2 group = floor(at/pitch);
  vec3 batch = plateBatch(group);
  vec2 size = pitch/(1.+step(vec2(.49,.66),batch.xy));
  vec2 index = floor(mod(at,pitch)/size);
  vec3 kind = plateBatch(2.*group+index+17.);
  vec2 h = .5*size, q = mod(at,size)-h, d = h-abs(q);
  float near_ = min(d.x,d.y), corner = .7071*(d.x+d.y-1.26);
  float edge = min(near_,corner);
  vec2 outward = d.x < d.y ? vec2(sign(q.x),0.) : vec2(0.,sign(q.y));
  if (corner < near_) outward = .7071*sign(q);
  float joint = clamp(.5+(.16-edge)/foot,0.,1.)*min(1.,.40/foot);
  float bevel = inlay(edge-.355,.176,foot);
  float stain = exp2(-.68*near_);
  float shade_ = (1.-.84*joint)*(1.-.28*stain);
  float bare = .27*bevel;
  vec2 slope = .31*bevel*outward+.031*(kind.xy-.5);
  // The bolts sit in countersunk holes. The recess, rim and head cover
  // different fractions of a pixel until the whole row disappears.
  if (foot < 1.05) {
    float pitch_ = size.x/round(size.x/3.6);
    vec2 hole = vec2(abs(mod(q.x,pitch_)-.5*pitch_),d.y-.97);
    float r = length(hole);
    float seen = 1.-smoothstep(.47,1.05,foot);
    float sink = inlay(r,.29,foot)*seen;
    float cap = inlay(r,.167,foot)*seen;
    shade_ *= 1.-.78*sink;
    bare += .79*cap;
    slope += .24*(hole/max(.01,r))*(cap-sink);
  }
  if (kind.z > (recess ? .36 : .72)) {
    inspectionCover(q,h*vec2(.58,.54),kind.z > .88 || recess,foot,shade_,slope,bare);
  }
  float shown = 1.-smoothstep(1.6,5.,foot);
  vec3 grade = mix(vec3(.80,.94,1.12),vec3(1.18,1.04,.89),kind.y);
  grade *= .72+.64*kind.x;
  base *= mix(vec3(1.),grade,shown);
  base = mix(base,vec3(.35,.38,.42),bare*shown*(recess ? .15 : .74));
  rough = clamp(rough+shown*(.17*(kind.x-.5)-.26*bare),.17,.83);
  vec3 bend = along*slope.x+across*slope.y;
  n = normalize(n+shown*(bend-n*dot(n,bend)));
  return mix(1.,shade_,shown);
}

// The broad, cold rim of the sky in the rolled steel. The smooth trim
// separates a narrow line of light from the softer reflection beneath.
// It follows the eye, so adjacent facets pick up the light in succession.
vec3 skimLight(vec3 view, vec3 n, float rough, vec3 base) {
  vec3 ray = reflect(-view,n);
  float facing = clamp(dot(n,view),0.,1.);
  float rim = 1.-facing;
  float horizon = ray.y+.13+.16*ray.z;
  float spread = rough*rough;
  float broad = halo((horizon-.15)/(.24+.64*spread));
  float line = halo(horizon/(.024+.34*spread));
  bool trim = material == 2. || material == 3. || material == 16. || material == 25. || material == 26.;
  float reflectivity = trim ? .86 : material == 5. ? .49 : .28;
  reflectivity *= 1.-.68*rough;
  vec3 tint = mix(vec3(.30,.51,.84),vec3(.85,.94,1.),line);
  vec3 metal = mix(vec3(.24),base/(.08+max(max(base.r,base.g),base.b)),.66);
  vec3 fresnel = mix(metal,vec3(1.),rim*rim*rim);
  return tint*fresnel*reflectivity*(.09+.36*broad+line*(.75+.72*rim));
}

// Castings already have bevels in the mesh. Round the last few centimetres
// of each broad face to catch light on the steel shoulders. Convert the UV
// gradients to the tangent plane, so the radius is stable as the eye moves.
void castEdge(vec3 dx, vec3 dy, vec2 du, vec2 dv, float foot, inout vec3 n, inout float rough) {
  if (foot > 1.25 || any(greaterThan(abs(local-.5),vec2(.5)))) return;
  vec3 tx = cross(dy,n), ty = cross(n,dx);
  float area = dot(dx,tx);
  if (abs(area) < .000001) return;
  vec3 u = (tx*du.x+ty*dv.x)/area, v = (tx*du.y+ty*dv.y)/area;
  vec2 rate = vec2(length(u),length(v));
  if (min(rate.x,rate.y) < .0001 || max(rate.x,rate.y) > .52) return;
  vec2 side = min(local,1.-local)/rate;
  float distance_ = min(side.x,side.y);
  float bevel = inlay(distance_-.106,.135,foot)*(1.-smoothstep(.57,1.25,foot));
  vec3 toward = side.x < side.y ? sign(local.x-.5)*u/rate.x : sign(local.y-.5)*v/rate.y;
  n = normalize(n+toward*(.54*bevel));
  rough = mix(rough,.24,.64*bevel);
}

// Even under the lamps, the dark backing stays well below the ivory
// letters. Anchor the two pools of light to the actual lamp positions.
void nameplate(vec3 p, float foot, inout vec3 base, inout vec3 glow, inout float rough) {
  vec2 fieldSize = vec2(222.,21.);
  vec2 edge = min(local,1.-local)*fieldSize;
  float rail = inlay(min(edge.x,edge.y)-.53,.12,foot);
  float pin = length(vec2((fract(local.x*24.)-.5)*fieldSize.x/24.,edge.y-1.27));
  float bolt = inlay(pin,.23,foot);
  float grain = textureLod(alloy,p.zy/vec2(83.,23.),log2(max(1.,foot*32.))).r;
  float field = .31+.18*grain+.22*rail+.43*bolt;
  base = mix(base,vec3(.082,.105,.151)*field,.92);
  rough = mix(.44,.22,rail);
  float down = (p.x > 0. ? local.y : 1.-local.y)*fieldSize.y;
  vec2 lamps = (local.x-vec2(.267,.733))*fieldSize.x/(8.+.94*down);
  vec2 lit = exp2(-lamps*lamps);
  float cone = (lit.x+lit.y)*exp2(-down*.12);
  glow = vec3(.075,.047,.021)*(.13+1.75*cone)*(.57+.82*grain);
}

// Return the fraction of the illumination left by small occluders. A
// gasket darkens reflections as well as paint, but never creates light.
float finishHull(vec3 p, vec3 dx, vec3 dy, vec3 view,
                 inout vec3 n, inout vec3 base, inout vec3 glow, inout float rough) {
  vec2 du = dFdx(local), dv = dFdy(local);
  float foot = max(.008,max(length(dx),length(dy)));
  if (material == 5.) {
    cabinGlass(local,view,n,dx,dy,du,dv,base,glow,rough);
    return 1.;
  }
  if (material == 4.) {
    injector(max(.001,max(length(du),length(dv))),base,glow);
    return 1.;
  }
  if (material == 6. || (material >= 19. && material <= 21.)) {
    lampCover(p,foot,du,dv,glow);
    return 1.;
  }
  if (material == 23. && shade < .5) {
    nameplate(p,foot,base,glow,rough);
    return 1.;
  }
  // Invert the projection of globe() in wanderer-mesh. A lens has a
  // bright centre and a shaded barrel. The light's timing is untouched.
  bool lamp = material == 7. || (material >= 27. && material < 30.);
  if (local.y > 12. && (material == 2. || material == 25. || lamp)) {
    float pole = sign(local.x);
    vec2 uv = local-vec2(pole*4.,16.);
    float r = dot(uv,uv);
    vec3 round_ = vec3(pole*(1.-r),2.*uv)/(1.+r);
    float fine = 1.-smoothstep(.09,.42,max(length(du),length(dv)));
    float facing = dot(round_,view);
    n = normalize(mix(n,facing < 0. ? -round_ : round_,fine));
    rough = mix(rough,lamp ? .12 : .23,fine);
    if (lamp && material != 29.) {
      float centre = pow(abs(facing),9.);
      float prism = inlay(round_.y-.15,.075,.04+foot*.46);
      glow *= mix(1.,.40+.86*abs(facing)+3.18*centre+1.62*prism,fine);
      glow += fine*centre*centre*max(glow.r,glow.g)*vec3(.71,.72,.51);
    }
    return 1.;
  }
  bool plates = material == 0. || material == 14. || material == 18. || material == 22.;
  bool recess = material == 1. || material == 15. || material == 17.;
  bool trim = material == 2. || material == 3. || material == 8. || material == 9.
           || material == 16. || material == 25. || material == 26.;
  if (foot > 5. || !(plates || recess || trim)) return 1.;
  vec3 flat_ = normalize(cross(dx,dy));
  vec3 along = vec3(0.,0.,1.), across = vec3(0.,1.,0.);
  if (abs(flat_.z) > .69) along = vec3(1.,0.,0.);
  else if (abs(flat_.y) > .63) across = vec3(1.,0.,0.);
  vec2 plane = vec2(dot(along,p),dot(across,p));
  float exposed = 1.;
  if (plates || recess) exposed = machinedPlate(plane,foot,along,across,recess,base,n,rough);
#ifdef SCULPTED_HULL
  if (foot < 2.6) exposed *= brushedMetal(plane,along,across,dx,dy,plates,foot,base,n,rough);
#endif
  // Brushing and the stain beneath it have independent scales. Filter
  // the rubbing marks out first as their grain goes below a sample.
  float lod = max(0.,log2(foot*17.));
  vec3 patina = textureLod(alloy,plane/76.+.38,lod).rgb;
  float brush = textureLod(alloy,plane/vec2(82.,21.)+.04,lod+1.).r-.48;
  float clean = 1.-smoothstep(.68,3.,foot);
  base *= 1.+clean*(patina.r-.48+.48*brush);
  rough = clamp(rough+clean*(.52*brush-(trim ? .092 : .036)),.16,.86);
  if (material == 14. || material == 16. || material == 18. || material == 22.) {
    castEdge(dx,dy,du,dv,foot,n,rough);
  }
  return exposed;
}
#endif
`;
