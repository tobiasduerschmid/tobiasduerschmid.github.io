export const lipShape = `
// Divide the *same* aperture between the two margins. When the jaw
// is still, an isolated upper-lip raise must leave the lower edge in
// place (and vice versa). On mixed movements the hinge carries most
// of the opening. Both paths converge exactly at a bilabial seal.
float upperExcursion(float gap, float lift, float hinge, vec2 margins) {
  float upper=.46*margins.x, lower=.32*margins.y;
  float total=upper+lower;
  float local=total/(total+max(0.,hinge)*2.4+.0001);
  return mix(clamp(lift,0.,.35*gap),gap*upper/max(total,.0001),local);
}

// The lip corners gather on a rounded vowel, leaving a broad central
// oval. A funnel pushes forward without pinching the aperture shut.
float lipOpening(float u, float wide, float pucker) {
  float x = abs(u);
  float stretch = max(0.,1.-x*x)*(1.+(.035+.38*wide)*x*x);
  // The margins touch first at the corners of an O or W. Let that
  // contact advance towards the centre while the jaw remains open.
  float radius = .98-.36*pucker;
  float radial = x/radius;
  // Continue the curvature all the way out to contact. A flat
  // centre followed by a short taper puts elbows in the lower lip.
  // The contact tangent is shared by the two margins. In particular
  // the slope must tend to zero where pursed lips come back together.
  float oval = pow(max(0.,1.-radial*radial),1.47);
  float gather = smoothstep(.075,.58,pucker);
  return mix(stretch*(1.+.055*wide),oval,gather)*(1.-smoothstep(.83,1.,x));
}
`;

// Each view measures the two nasal wings, the base of the septum, and
// the distance to the upper lip in neutral image coordinates. Transition
// smoothly around the wings into the cheek, and down into the philtrum.
export const speechWeights = `
uniform vec4 nose;
float speechWeight(vec2 at) {
  float side = max(nose.x-at.x, at.x-nose.y);
  // Follow the curved base of the alae. The cheek starts sliding
  // higher than the philtrum. Spread its lift over the full pad.
  float wing = smoothstep(-.59*nose.w,.31*nose.w,side);
  vec2 outside = max(vec2(side*.67, at.y-nose.z+.48*nose.w*wing), vec2(0.));
  return smoothstep(0., nose.w*(1.+.48*wing), length(outside));
}
`;

// The aperture mesh supplies the two lip margins. Cast only the rays that
// pass between them, in the same units as the 724-pixel portrait. In this
// local frame +Y points down and +Z goes into the mouth.
export const mouthShader = `
uniform float tongue;
#ifndef RECEIVER
uniform float mouthLight;
uniform float incisorWear;
float oralPixel = .5;
#endif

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
  vec3 center = vec3(0.,drop+6.2-9.9*tongue,34.-18.*tongue);
  float axis = origin.x+ray.x*center.z;
  float groove = exp2(-.045*axis*axis);
  center.y += 1.36*groove;
  vec4 tip = oralSurface(ray,origin-center,vec3(24.,10.,13.));
  vec4 back = oralSurface(ray,origin-vec3(0.,drop+8.,49.),vec3(31.,15.,19.));
  float light = max(0.,dot(tip.xyz,vec3(.38,-.64,-.67)));
  float gloss = pow(max(0.,dot(tip.xyz,vec3(.22,-.83,-.51))),23.);
  vec3 mucosa = mix(dark, vec3(.24,.078,.074),
                    smoothstep(-.17,.21,back.w)*(.47-.4*back.y));
  vec3 rose = vec3(.405,.143,.132)*(.35+.76*light+.34*tongue-.167*groove);
  rose += vec3(.125,.076,.061)*gloss*(1.-.61*groove);
  float cheek = (.68+.32*tongue)*(1.-.58*smoothstep(10.,26.,abs(axis)));
  return mix(mucosa,rose,smoothstep(-.21,.27,tip.w)*cheek);
}

// Dental midline, viewing slope, residual cant and incisor height in the
// fitted lip frame. The bay shot already follows Mara's tilted lip seam.
vec4 dentalFrame() {
#ifdef RECEIVER
  if (phase<.5) return vec4(-10.,-.35,.01,2.6);
  return vec4(13.,.41,-.015,2.67);
#else
  return teeth;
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
  // Behind the canine the row goes on into the shade of the cheek. It would look
  // broken off there.
  for (int rank=3; rank>=0; rank--) {
    vec4 ends = rank==0 ? vec4(0.,0.,14.8,2.4) :
                rank==1 ? vec4(14.8,2.4,26.4,8.5) :
                rank==2 ? vec4(26.4,8.5,37.1,19.4) : vec4(37.1,19.4,43.4,33.);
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
      if (rank==3) tip = -1.72-.2*x-1.3*edge;
      float inside = direction*(bite-y)+tip;
      float coverage = smoothstep(-.55,.65,inside)*smoothstep(-.84,.13,margin);
#ifndef RECEIVER
      // A painted tooth brings its own edge, its gaps and the light on its enamel.
      vec3 tooth = vec3(1.,0.,0.);
      if (partsReady) {
        float height = direction*(bite-y)/size;
#ifdef LIFELIKE
        // A slight difference in the height and tilt of the two central
        // incisors. Keep the contact points fixed on the dental arch.
        if (upper && rank==0) {
          height += .21*s-.12*x;
          // The outer shoulder rounds off more on one side. Only
          // adjust the cutting edge, leaving the gum line in place.
          float wear = .32-.26*s+(.18+.09*s)*x+.31*edge;
          height -= incisorWear*wear*(1.-smoothstep(1.,5.,height));
        }
        if (upper && rank==1) height -= incisorWear*(.61+.27*s+.12*x)*(1.-smoothstep(2.,6.,height));
        if (upper && isolate) {
          // Round the outside shoulder into the next, shorter incisor.
          // Leave both contacts and the centre of the bite in place.
          float shoulder = smoothstep(.23,1.,x)*(.79+.16*s);
          height -= (shoulder+.26*edge)*(1.-smoothstep(0.,4.,height));
        }
#endif
        tooth = toothMap(s*(float(rank)+t),height,upper,oralPixel);
        coverage = tooth.g*smoothstep(-.5,.5,margin);
      }
#endif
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
#ifndef RECEIVER
      if (partsReady) {
        float turnedTo = max(0.,dot(normalize(vec3(s*(recess.y-recess.x)/(width.y-width.x),-.09,-1.)),vec3(.4,-.44,-.80)));
        ivory = mix(vec3(.775,.68,.575),vec3(.50,.215,.2),tooth.b)*(.55+.41*turnedTo)*tooth.r;
#ifdef LIFELIKE
        // The relief map supplies the enamel texture. Let the light roll
        // across the convex face and through its cooler, translucent edge.
        ivory *= (1.+.24*(lit-turnedTo))*mix(vec3(1.),vec3(.88,.94,.99),bevel);
        if (upper && isolate) {
          // Broad light rolls across the enamel. A narrow, cooler tip
          // transmits light from the inside of the mouth.
          float crown = bell((s*x+.32-.21*ray.x)/.64);
          float thin = 1.-smoothstep(.2,3.6,inside+.25*x);
          ivory *= (.85+.16*crown-.079*edge)*mix(vec3(1.),vec3(.86,.94,1.01),thin);
          ivory += vec3(.044,.046,.05)*gleam*(1.-bevel);
        }
#endif
      }
#endif
      float shadow = smoothstep(0.,21.,z-depth);
      ivory *= mix(vec3(1.),vec3(.31,.183,.153),shadow);
      ivory *= .967+.015*s-.16*exp2(-.64*margin*margin);
      if (upper) {
        // Enamel stays opaque in the shadow cast by the upper lip.
        // Only a risen tongue can obscure the cutting edge.
        ivory = mix(vec3(.135,.063,.054),ivory,exposure);
#ifdef LIFELIKE
        // The row runs back into the mouth, and less light reaches every further tooth.
        float back = smoothstep(7.,31.,abs(origin.x+ray.x*z));
        ivory *= mix(vec3(1.),vec3(.40,.31,.28),back);
#endif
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
#ifndef RECEIVER
  oralPixel = length(vec2(dFdx(aperture.y),dFdy(aperture.y)));
#endif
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
#ifdef LIFELIKE
  // Wide open, light falls in as far as the tongue, and the lower teeth stand a little over the lip.
  float wideOpen = smoothstep(7.,20.,span);
  lower -= 5.*wideOpen;
  dark = mix(dark,vec3(.150,.046,.044),wideOpen);
#endif
  vec3 shade = tongueSurface(ray,origin,dark,drop);
#ifndef RECEIVER
  // Deep in the mouth less light arrives than on the lips. A raised tip of
  // the tongue comes forward into it.
  shade *= mix(mouthLight,1.,smoothstep(.45,.9,tongue));
#ifdef LIFELIKE
  shade *= 1.+.35*wideOpen*(1.-tongue);
#endif
#endif
  // For TH the tongue tip slips between the incisors, just in front of
  // their cutting edges. The raised tongue on L stays behind the teeth.
  vec2 contact = origin.xy+ray.xy*9.-vec2(0.,upper);
  float reach = smoothstep(.67,1.,tongue);
  float tip = reach*smoothstep(-3.9,-1.5,contact.y-.026*contact.x*contact.x);
  shade = mix(shade,vec3(.41,.154,.14),tip*.61);
  shade *= .67+.33*max(tip,smoothstep(-.4,4.7,contact.y));
  vec3 under = dentalArc(ray,origin-vec3(6.8*mandible.y,0.,-4.9*mandible.z),shade,lower,false,1.);
  shade = mix(under,shade,smoothstep(.18,.85,tongue));
  // The upper arch stays fixed. On a quiet consonant the lip casts
  // a deep shadow across the enamel. F and V expose the cutting edge
  // even with a small gap, while rounded vowels hood the whole arch.
  // Light from the window reaches the teeth through a slit. The
  // angle it subtends at the arch grows quickly at first, then levels
  // off. Use the opening and the depth of the incisors in the same
  // units. This keeps a small change in gap from switching a whole
  // row of teeth from shadow to full light in a single frame.
  float top = span*v, bottom = span*(1.-v);
  float window = span*inversesqrt(span*span+81.);
  float exposed = mix(.16+.84*window,1.,dental*dental);
#ifndef RECEIVER
  // Painted enamel is the same white in a small opening. The lip shades it, but it does not turn grey.
  if (partsReady) exposed = mix(.42+.58*window,1.,dental*dental);
#endif
  exposed *= (1.-.84*lips.z)*(.77+.23*smoothstep(.15,6.6,top));
  // A smile draws the lips up and back until they lie on the teeth. Then no lip
  // stands out over them, and even a narrow gap shows them in full light.
  float bared = smoothstep(.12,.6,lips.w)*(1.-lips.z)*smoothstep(1.2,4.5,span);
  exposed = mix(exposed,.94,.8*bared);
#ifdef LIFELIKE
  // Keep the shadow of the upper lip as it lifts. The curved edge of
  // the lip moves over the teeth, including during a broad smile.
  if (isolate) exposed *= mix(.70,1.,smoothstep(.1,5.8,top+.42*u));
#endif
  shade = mix(dentalArc(ray,origin,shade,upper,true,exposed),shade,tip);
#ifndef RECEIVER
  // Soft light from the front falls on the bared teeth as on the face.
  // Even a lifted lip casts a soft shadow on the roots of the incisors.
  float fill = lifelike ? .34+.23*smoothstep(.3,5.,top) : .7;
  // The upper lip still occludes the root in a broad smile. Lose
  // progressively more fill as the tooth row turns behind the cheek.
  if (lifelike && isolate) fill *= .56*smoothstep(.0,4.8,top)*(1.-.56*abs(u));
  shade *= 1.+fill*optics.z*bared;
#endif
  // The light reaches farther under a raised lip on F/V and recedes
  // with protrusion. Measure the wet rim in pixels so it doesn't widen
  // into a stripe as the speaker opens their mouth.
  float light = smoothstep(-2.1,4.5-1.67*dental,top);
  light *= smoothstep(-1.8,3.65-.84*dental,bottom);
  light = mix(light,smoothstep(-.6,1.1,top)*smoothstep(-.6,1.,bottom),.85*bared);
  light *= 1.-smoothstep(.34,.94,abs(u));
  float seal = smoothstep(.18,3.05-.82*dental,span);
  float hood = 1.-.52*lips.z-.14*abs(u);
  vec3 rim = vec3(.139,.042,.045)*(.61+.39*v);
#ifndef RECEIVER
  rim *= mouthLight;
#endif
  // Reflected warmth from the lip roll falls off as it turns into
  // the cheek. Keep the moist edge broken up by the lip furrows.
  float ridges = sin(2.19*aperture.x+.56*sin(aperture.x))*.12;
  float wet = exp2(-.87*(bottom-.37)*(bottom-.37));
  rim += vec3(.106,.057,.053)*wet*(.81+ridges-.39*u*u)*seal;
#ifdef LIFELIKE
  // In the corner the two lips lie on each other. The gap ends there in their colour, not in a black point.
  vec3 corner = vec3(.33,.125,.115);
#ifndef RECEIVER
  // Deep corners receive less light too. A fixed pink patch here
  // stands out when the lip rolls cast the whole opening into shade.
  corner *= mix(.44,1.,smoothstep(.32,.5,mouthLight));
#endif
  rim = mix(rim,corner,smoothstep(.70,.96,abs(u)));
  seal *= 1.-smoothstep(.80,.97,abs(u));
#endif
  return mix(rim,shade,seal*(.149+.851*light)*hood);
}`;
