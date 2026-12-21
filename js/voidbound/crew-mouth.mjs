export const lipShape = `
// The lip corners gather on a rounded vowel, leaving a broad central
// oval. A funnel pushes forward without pinching the aperture shut.
float lipOpening(float u, float wide, float pucker) {
  float x = abs(u);
  float stretch = max(0.,1.-x*x)*(1.+(.035+.38*wide)*x*x);
  // The margins touch first at the corners of an O or W. Let that
  // contact advance towards the centre while the jaw remains open.
  float radius = .91-.39*pucker;
  float radial = x/radius;
  // Continue the curvature all the way out to contact. A flat
  // centre followed by a short taper puts elbows in the lower lip.
  float oval = pow(max(0.,1.-radial*radial),.88);
  float gather = smoothstep(.075,.58,pucker);
  return mix(stretch*(1.+.055*wide),oval,gather)*(1.-smoothstep(.83,1.,x));
}
`;

// Work in the sagittal plane of this head, not the camera's YZ plane.
// The anterior mandible moves down and back as the hinge slides forward.
// Thin skin under the chin follows the same bone as the front of the chin,
// even where the measured depth falls away into the neck and background.
export const jawMotion = `
uniform vec4 jawJoint;
vec3 jawTravel(vec3 point, float u, float height) {
  vec3 front = vec3(jawJoint.w,0.,sqrt(1.-jawJoint.w*jawJoint.w));
  vec3 side = vec3(front.z,0.,-front.x);
  vec3 offset = point-jawJoint.xyz;
  float radius = phase==3. ? 136. : 160.;
  float reach = mix(dot(offset,front),radius-12.*u*u,smoothstep(29.,79.,height));
  vec2 arm = vec2(offset.y,reach);
  float gape = mandible.x;
  float angle = gape*(phase==3. ? .163 : .142);
  vec2 delta = turn(-angle)*arm-arm;
  float slide = 4.8*mandible.z+5.*gape*gape;
  return vec3(0.,delta.x,0.)+front*(delta.y+slide)+side*(6.8*mandible.y);
}
`;

// Each view measures the two nasal wings, the base of the septum, and
// the distance to the upper lip in neutral image coordinates. Transition
// smoothly around the wings into the cheek, and down into the philtrum.
export const speechWeights = `
uniform vec4 nose;
float speechWeight(vec2 at) {
  float side = max(nose.x-at.x, at.x-nose.y);
  vec2 outside = max(vec2(side*.67, at.y-nose.z), vec2(0.));
  return smoothstep(0., nose.w, length(outside));
}
`;

// The aperture mesh supplies the two lip margins. Cast only the rays that
// pass between them, in the same units as the 724-pixel portrait. In this
// local frame +Y points down and +Z goes into the mouth.
export const mouthShader = `
uniform float tongue;

// Nearest point on an ellipsoid and the signed distance of the projected
// silhouette. Keep the normal finite for rays in the antialiasing fringe.
vec4 oralSurface(vec3 ray, vec3 offset, vec3 radius) {
  vec3 q = offset/radius;
  vec3 d = ray/radius;
  float inv = 1./dot(d,d);
  vec3 closest = q-d*(dot(d,q)*inv);
  float h = 1.-dot(closest,closest);
  vec3 hit = closest-d*sqrt(max(0.,h*inv));
  return vec4(normalize(hit/radius),h);
}

vec3 tongueSurface(vec3 ray, vec3 origin, vec3 dark, float drop) {
  // The tip rolls up and forward independently of the back of the tongue.
  // Leave a shallow groove in the center as the sides make contact.
  vec3 center = vec3(0.,drop+4.5-8.2*tongue,31.-15.*tongue);
  float axis = origin.x+ray.x*center.z;
  float groove = exp2(-.045*axis*axis);
  center.y += .72*groove;
  vec4 tip = oralSurface(ray,origin-center,vec3(24.,10.,13.));
  vec4 back = oralSurface(ray,origin-vec3(0.,drop+8.,49.),vec3(31.,15.,19.));
  float light = max(0.,dot(tip.xyz,vec3(.38,-.64,-.67)));
  float gloss = pow(max(0.,dot(tip.xyz,vec3(.22,-.83,-.51))),23.);
  vec3 mucosa = mix(dark, vec3(.24,.078,.074),
                    smoothstep(-.17,.21,back.w)*(.47-.4*back.y));
  vec3 rose = vec3(.405,.143,.132)*(.35+.76*light+.34*tongue-.167*groove);
  rose += vec3(.125,.076,.061)*gloss*(1.-.61*groove);
  float cheek = 1.-.58*smoothstep(10.,26.,abs(axis));
  return mix(mucosa,rose,smoothstep(-.21,.27,tip.w)*cheek);
}

// Dental midline, viewing slope, residual cant and incisor height in the
// fitted lip frame. The bay shot already follows Mara's tilted lip seam.
vec4 dentalFrame() {
#ifdef RECEIVER
  if (phase<.5) return vec4(-10.,-.35,.01,2.6);
  return vec4(13.,.41,-.015,2.67);
#else
  if (phase==0.) return vec4(9.4,.31,.044,4.25);
  if (phase==1.) return vec4(11.4,.34,.076,5.1);
  if (phase==2.) return vec4(10.,.29,.025,4.12);
  return vec4(8.,.255,-.021,3.17);
#endif
}

// The incisors and canines share contact points on a curved arch in XZ.
// Project both ends of each crown through the same view ray so that the
// near teeth widen on a head turn without opening slots between them.
vec3 dentalArc(vec3 ray, vec3 origin, vec3 behind, float bite, bool upper, float exposure) {
  // Start on this arch's own depth plane. The lower arch follows the
  // mandible forward even when the lips hold a consonant closed.
  origin.xy -= ray.xy*origin.z;
  float direction = upper ? 1. : -1.;
  float size = upper ? 1.02 : .755;
  float depth = upper ? 9. : 14.;
  vec3 result = behind;
  for (int rank=2; rank>=0; rank--) {
    vec4 ends = rank==0 ? vec4(0.,0.,14.8,2.4) :
                rank==1 ? vec4(14.8,2.4,26.4,8.5) : vec4(26.4,8.5,37.1,19.4);
    vec2 width = ends.xz*size;
    vec2 recess = ends.yw*size+depth;
    for (int side=-1; side<=1; side+=2) {
      float s = float(side);
      vec2 bounds = s*width-ray.x*recess;
      float span = bounds.y-bounds.x;
      float t = (origin.x-bounds.x)/span;
      float margin = (.5-abs(t-.5))*abs(span);
      if (margin<-.84) continue;
      // A gently convex face rolls into a translucent cutting edge.
      float x = clamp(2.*t-1.,-1.,1.);
      float z = mix(recess.x,recess.y,t)-.85*(1.-x*x);
      float y = origin.y+ray.y*z;
      // Each central incisor meets its neighbour along a nearly flat
      // edge. Only the distal shoulder rounds off into the lateral.
      float edge = x*x;
      float tip = .08+.17*s-.11*s*x-.28*edge-(.71+.24*x)*edge*edge;
      if (rank==1) tip = -.97-.18*s-.13*x-.42*edge-.56*edge*edge;
      if (rank==2) tip = -1.16-.39*x-1.97*edge;
      float inside = direction*(bite-y)+tip;
      float coverage = smoothstep(-.55,.65,inside)*smoothstep(-.84,.13,margin);
      float bevel = 1.-smoothstep(.15,1.94,inside);
      float slope = (recess.y-recess.x+3.4*x)/(width.y-width.x);
      vec3 n = normalize(vec3(s*slope,direction*(.94*bevel-.088),-1.));
      float lit = max(0.,dot(n,vec3(.4,-.44,-.80)));
      vec3 halfLight = normalize(vec3(.71,-.26,-.66)-ray);
      float gleam = pow(max(0.,dot(n,halfLight)),73.);
      // Warmer dentine shows through the body of the tooth, while
      // the thin translucent edge picks up a cooler reflection.
      vec3 tint = mix(vec3(.752,.637,.558),vec3(.702,.659,.648),bevel);
      vec3 ivory = tint*(.42+.41*lit-.11*n.z)+vec3(.092,.085,.074)*gleam;
      float shadow = smoothstep(0.,21.,z-depth);
      ivory *= mix(vec3(1.),vec3(.31,.183,.153),shadow);
      ivory *= .967+.015*s-.113*exp2(-.79*margin*margin);
      if (upper) {
        // Enamel stays opaque in the shadow cast by the upper lip.
        // Only a risen tongue can obscure the cutting edge.
        ivory = mix(vec3(.135,.063,.054),ivory,exposure);
      } else {
        // The inner lip reflects red light onto the lower incisors.
        float visible = 1.-smoothstep(.15,4.8,inside);
        ivory *= vec3(.47,.35,.33)*(.64+.36*visible);
        coverage *= .66*visible;
      }
      result = mix(result,ivory,coverage);
    }
  }
  return result;
}

vec3 cavity(float u, float v, vec3 aperture) {
  float span = aperture.z;
  vec4 frame = dentalFrame();
  vec3 ray = vec3(frame.y+.12*posture.y,-.055+.10*posture.x,1.);
  vec3 origin = vec3(aperture.x-frame.x,aperture.y,0.);
  origin.y -= frame.z*origin.x;
  ray.y -= frame.z*ray.x;
  float drop = mandible.x*18.;
  float upper = frame.w;
  float lower = max(upper+.72,drop+1.42);
  vec3 dark = vec3(.102,.028,.028);
  vec3 shade = tongueSurface(ray,origin,dark,drop);
  // For TH the tongue tip slips between the incisors, just in front of
  // their cutting edges. The raised tongue on L stays behind the teeth.
  vec2 contact = origin.xy+ray.xy*9.-vec2(0.,upper);
  float reach = smoothstep(.67,1.,tongue);
  float tip = reach*smoothstep(-3.16,-1.06,contact.y-.013*contact.x*contact.x);
  shade = mix(shade,vec3(.396,.14,.13),tip*.29);
  shade *= .67+.33*max(tip,smoothstep(-.4,4.7,contact.y));
  vec3 under = dentalArc(ray,origin-vec3(6.8*mandible.y,0.,-4.9*mandible.z),shade,lower,false,1.);
  shade = mix(under,shade,smoothstep(.18,.85,tongue));
  // The upper arch stays fixed. On a quiet consonant the lip casts
  // a deep shadow across the enamel. F and V expose the cutting edge
  // even with a small gap, while rounded vowels hood the whole arch.
  float exposed = mix(.44+.56*smoothstep(.4,11.,span),1.,dental*dental);
  exposed *= (1.-.93*lips.z)*(.81+.19*smoothstep(.15,6.6,span*v));
  shade = mix(dentalArc(ray,origin,shade,upper,true,exposed),shade,tip);
  // The light reaches farther under a raised lip on F/V and recedes
  // with protrusion. Measure the wet rim in pixels so it doesn't widen
  // into a stripe as the speaker opens their mouth.
  float top = span*v, bottom = span*(1.-v);
  float light = smoothstep(-1.82,4.36-1.67*dental,top);
  light *= smoothstep(-1.04,3.87-.84*dental,bottom);
  light *= 1.-smoothstep(.34,.94,abs(u));
  float seal = smoothstep(.18,3.05-.82*dental,span);
  float hood = 1.-.52*lips.z-.14*abs(u);
  vec3 rim = vec3(.139,.042,.045)*(.61+.39*v);
  // Reflected warmth from the lip roll falls off as it turns into
  // the cheek. Keep the moist edge broken up by the lip furrows.
  float ridges = sin(2.19*aperture.x+.56*sin(aperture.x))*.12;
  float wet = exp2(-.87*(bottom-.37)*(bottom-.37));
  rim += vec3(.106,.057,.053)*wet*(.81+ridges-.39*u*u)*seal;
  return mix(rim,shade,seal*(.149+.851*light)*hood);
}`;
