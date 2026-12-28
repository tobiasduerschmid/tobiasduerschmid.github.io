import { ballRange, eyeLayers, sliverEnds, softRim } from './eye-layers.mjs';
import { materialShader } from './material.mjs';
import { globeRadius } from './pose-units.mjs';

// The eyeball turns about its centre and the pupil goes where it aims. Both
// eye shaders share this geometry. Lengths are in iris radii, from the place
// where the painter had the iris.
const turning = `
struct TurnedEye {
  vec2 travel;   // how far the iris has moved in the picture
  vec2 painted;  // the point of the painted ball that now lies here
  float depth;   // how far the ball stands out here
};
TurnedEye turnEye(vec2 p, vec2 aim, vec2 counter) {
  // Back-project the camera ray onto the globe and undo the two
  // rotations about its centre. The iris foreshortens on a side look.
  const float radius = ${globeRadius.toFixed(4)};
  float z = sqrt(max(0., radius*radius-dot(p,p)));
  // Undo yaw before pitch. At a diagonal fixation the horizontal
  // circle of rotation has shrunk by the cosine of the pitch.
  // The head's own turn comes off as an angle, so the eye keeps its
  // target however far off centre it already looks.
  float pitch = clamp(sin(asin(clamp(aim.y/radius,-.78,.78))-counter.y),-.78,.78);
  float cp = sqrt(1.-pitch*pitch);
  float yaw = clamp(sin(asin(clamp(aim.x/(radius*cp),-.78,.78))-counter.x),-.78,.78);
  float cy = sqrt(1.-yaw*yaw);
  return TurnedEye(radius*vec2(yaw*cp,pitch),
    vec2(p.x*cy-z*yaw, p.y*cp-(z*cy+p.x*yaw)*pitch), z);
}

// A reflection sits on the cornea and moves less than the iris behind it.
const float reflectionShare = .78;

// The catchlight follows the centre of curvature of the cornea, partway
// between the centre of the globe and the iris. Only a change of sightline
// separates it from the pupil. A nod while holding a gaze moves both together.
vec2 cornealTravel(vec2 travel, vec2 counter) {
  vec2 fixedGaze = -${globeRadius.toFixed(4)}*sin(counter);
  return mix(fixedGaze,travel,.58);
}

// The brightest light as a sharp point at \`offset\` from its middle. Convolve
// it over one pixel. Unresolved glints on a phone should fade smoothly rather
// than pop on alternate frames. In the foreshortened eye the projected iris is
// narrower, but the reflected lamp still occupies the same solid angle.
float lampPoint(vec2 offset, vec2 irisRadius, vec2 pixel) {
  vec2 width = vec2(.0039,.0055)*clamp(vec2(128.)/(irisRadius*irisRadius),1.,1.56);
  vec2 footprint = width+.20*pixel*pixel;
  vec2 spot = offset*inversesqrt(footprint);
  return exp2(-dot(spot,spot))*sqrt((width.x*width.y)/(footprint.x*footprint.y));
}

// The fine fibres of the iris at a point \`q\` of it.
float irisFibres(vec2 q, vec2 pixel) {
  vec2 fibre = vec2(.75,.742)+.242*clamp(q,vec2(-.96),vec2(.96));
  return reliefMap(fibre,300.*max(pixel.x,pixel.y));
}

// The pigment around the pupil bunches up in a broken ring (the
// collarette), then fans out into the dark rim. It turns with the eye.
// Use the same filtered photograph for its broad folds and fine fibres.
vec3 irisPigment(vec2 q, vec2 pixel, float seed) {
  float r = length(q), a = sin(seed), b = cos(seed);
  float grain = clamp(irisFibres(mat2(b,a,-a,b)*q,pixel),-.16,.16);
  float ridge = (r-.52-.34*grain-.022*sin(dot(q,vec2(13.,9.))+seed))/.085;
  float band = smoothstep(.32,.47,r)*(1.-smoothstep(.78,.98,r));
  float clear = 1.-smoothstep(.055,.16,max(pixel.x,pixel.y));
  return vec3(1.,.65,.38)*band*(.069+clear*(.065*exp2(-ridge*ridge)+.85*grain));
}

// The curved cornea picks up a broad, cool reflection of the cabin
// just below the lashes. Its arc slips past the iris as the eye turns.
float cabinReflection(vec2 pane) {
  vec2 arc = vec2(1.44*pane.x,5.7*(pane.y+.19-.30*pane.x*pane.x));
  return exp2(-dot(arc,arc));
}
`;

// Some irises were painted a little over the edge of the lower lid. When the
// eye looks away, that dark sliver must not stay on the lid. This is how much
// further down a point of the lid takes its skin from. It lies at `x` in the
// portrait, `below` the edge. It belongs in the vertex shader: a portrait takes
// half as long again once the fragment shader changes where it reads the plate.
export const irisOverLid = `
uniform vec2 overLid;
uniform vec4 paintedRims[2];
float irisOverLid(float x, float below) {
  bool right = x>ridge.x;
  vec4 rim = right ? paintedRims[1] : paintedRims[0];
  float sliver = (right ? overLid.y : overLid.x)*(1.-smoothstep(${sliverEnds.join()},abs(x-rim.x)/rim.z));
  return sliver*(1.-smoothstep(0.,5.+2.*sliver,below));
}
`;

// The portraits. Their paintings come apart into layers, see eye-layers.mjs,
// so the eye shows the painter's own iris, white and reflections at any gaze.
const layer = name=>eyeLayers.indexOf(name);
export const eyeball = `
${materialShader}
${turning}
uniform highp sampler2DArray eyeLayers;
// The part of the portrait that the layers of each eye cover, as its origin
// and inverse size, and the rim of each iris as the painter drew it.
uniform vec4 eyeFrames[2];
uniform vec4 paintedRims[2];

// Where a point of the eye lies between the lids, which may have moved.
struct BetweenLids {
  float height;    // 0 at the upper lid, 1 at the lower
  float sill;      // portrait units above the lower lid
  float aperture;  // 0 in the corners, 1 in the middle
  float blink;
};

vec4 eyeLayer(int eye, int layer, vec2 place, mat2 footprint) {
  vec4 frame = eyeFrames[eye];
  return textureGrad(eyeLayers,vec3((place-frame.xy)*frame.zw,float(${eyeLayers.length}*eye+layer)),
    footprint[0]*frame.zw,footprint[1]*frame.zw);
}

// What the wet eye mirrors of the light that falls on this face. It is as bright as its source however dark the room
// is, so it is added after the light of the room.
vec3 lampInEye = vec3(0.);
// The thing itself, see lampIn in portrait-pass.mjs.
#ifdef FILMED
uniform vec4 mirrorAt;
uniform vec4 mirrorLook;
uniform vec3 mirrorColour;
uniform vec4 mirrorWorld;
#endif

// \`rest\` is where this point lay before the lids moved. \`footprint\` holds
// how far st moves from one pixel to the next.
vec3 eyeball(int eye, vec2 rest, BetweenLids lids, vec4 iris, vec2 lamp, vec2 shift, vec2 counter, mat2 footprint) {
  vec2 across = abs(footprint[0])+abs(footprint[1]);
  vec2 p = (st-iris.xy)/iris.zw, pixel = across/iris.zw;
  TurnedEye turned = turnEye(p,shift/iris.zw,counter);
  vec4 rim = paintedRims[eye];
  // A little sharper than one texel per pixel, or the lights in the eye fade.
  mat2 sharp = .6*footprint;
  vec4 light = eyeLayer(eye,${layer('light')},rest,sharp);
  vec3 ball = ${ballRange.toFixed(2)}*eyeLayer(eye,${layer('ball')},rim.xy+turned.painted*iris.zw,sharp).rgb;
  vec2 pigment = turned.painted*iris.zw/rim.zw;
  float r = length(pigment);
  // In the side-lit close-up the plate already contains the lower lid
  // and its fine highlights. Adding a second meniscus reads as a tear.
  bool paintedLid = isolate && (lifelike || optics.y>0.);
  if (hasDetail) {
    if (isolate && lifelike) {
      float fibres = paintedLid ? irisScatter : 1.;
      ball = max(vec3(0.),ball+fibres*irisPigment(pigment,pixel,rim.x));
    }
    else {
      float grain = irisFibres(turned.painted,pixel);
      ball *= 1.+1.9*grain*smoothstep(.3,.5,r)*(1.-smoothstep(.85,1.,r));
    }
  }
  if (isolate && lifelike) {
    // Light that enters on one side of the cornea gathers on the other side of the iris and shows how deep it lies.
    vec2 fibre = turned.painted/max(.2,length(turned.painted));
    float gathered = pow(max(0.,-dot(fibre,normalize(sourceDirection))),1.6)*smoothstep(.34,.62,r)*(1.-smoothstep(.80,.97,r));
    // The pupil is a hole. A bright source would else lift it to grey.
    ball *= mix(.34,1.,smoothstep(.20,.47,r))*mix(.80,1.,smoothstep(.75,1.05,r));
    // The white is a warm grey, never the colour of skin, and round: darker towards the corners and under the lid.
    float outside = smoothstep(.98,1.12,r), aside = abs(p.x)/2.3;
    vec3 white = 3.*dot(ball,vec3(.3,.55,.15))*mix(vec3(1.04,.99,.955),vec3(1.03,.86,.81),smoothstep(.55,1.05,aside));
    white *= (1.-.42*smoothstep(.35,1.,aside))*mix(.58,1.,smoothstep(.02,.46,lids.height))*(1.-.12*smoothstep(.7,1.,lids.height));
    // Where the lids run together the ball lies deep between them, however close to the corner the iris was painted. At the
    // outer corner of the far eye the painted tissue begins early, with an edge: there the white runs into its colour.
    float outer = eye==1 ? smoothstep(0.,.6,p.x) : 0.;
    vec3 deep = mix(vec3(.45,.36,.33),vec3(.24,.13,.11),outer);
    deep = mix(deep,vec3(1.),smoothstep(mix(.05,.57,outer),mix(.62,.92,outer),lids.aperture))*mix(1.,mix(.55,1.,smoothstep(.0,.62,lids.height)),outer);
    ball = mix(ball,min(white,vec3(1.1))*deep,.9*outside);
    // Where the iris meets the white it has a dark soft rim. It shows where somebody looks.
    ball *= 1.-(.50-.11*softness)*exp2(-90.*(r-.95)*(r-.95));
    // A dark iris scatters less light. Leave the corneal reflections
    // independent so a small glint still moves over the pupil.
    ball *= mix(irisScatter,1.,.66+.34*outside);
    ball *= 1.+2.1*irisScatter*gathered*min(vec3(1.2),sourceColor);
    if (paintedLid) {
      // Preserve the dark iris under a lit window and the warm shade
      // the lashes cast over the top of the globe.
      ball *= mix(.94,1.,outside)*mix(vec3(.78,.72,.69),vec3(1.),smoothstep(.03,.58,lids.height));
    }
  }
  vec3 seen = ball*mix(vec3(light.a),light.rgb,smoothstep(${softRim.join()},r));
  // In the narrow slit of a blink the upper lashes cover the wet edge of the
  // lower lid and the reflections. Only the dark of the eye is left.
  float slit = smoothstep(.55,.92,lids.blink);
  // The skin of the corners and the edge of the lower lid lie in front.
  float skin = 1.-smoothstep(.055,.48,lids.aperture);
  float margin = paintedLid ? .94 : 1.5;
  seen = mix(seen,light.rgb,max(skin,.8*(1.-slit)*(1.-smoothstep(0.,margin,lids.sill))));

  // The upper lid and the rim of the cornea cover the reflections, too.
  vec2 pane = p-(isolate && lifelike ? cornealTravel(turned.travel,counter) : reflectionShare*turned.travel);
  vec3 glass = eyeLayer(eye,${layer('glass')},rim.xy+pane*iris.zw,sharp).rgb;
  float point = (.6+.52*optics.x)*lampPoint(pane-(lamp-rim.xy)/iris.zw,iris.zw,pixel);
  float uncovered = smoothstep(.02,.16,lids.height)*(1.-smoothstep(.9,1.,lids.height))
    *(1.-smoothstep(.86,1.04,r))*(1.-slit);
  // In a film the eye mirrors one thing, below. The small lamps of the painter's studio would be a second and a third.
#ifdef FILMED
  if (isolate) { glass *= .16; point *= .10; }
#endif
  seen += max(glass,vec3(.95,1.,1.06)*point)*uncovered;

#ifdef FILMED
  if (isolate) {
    // What this eye looks at, mirrored in the cornea. Towards the rim of that small round mirror things are pressed together.
    // The upper part of a low window can still show above the lower
    // lashes as the pupil follows the writing down the glass.
    vec2 centre = mirrorAt.xy;
    if (paintedLid) centre.y -= .13;
    vec2 off = pane-centre, outward = centre/max(.01,length(centre));
    off += outward*dot(off,outward)*.45*dot(pane,pane);
    off.y -= mirrorLook.w*off.x;
    vec2 q = off/mirrorAt.zw, unit = pixel/mirrorAt.zw;
    float e = length(q), soften = max(mirrorLook.x,1.4*max(unit.x,unit.y));
    float there = 1.-smoothstep(1.-soften,1.+soften,e), middle = exp2(-2.2*e*e);
    // The girders between the plates of the star, once a disc is large enough for them.
    vec3 rows = abs(fract(vec3(q.x,.5*q.x+.866*q.y,.5*q.x-.866*q.y)*1.45+.25)-.5);
    float girders = (1.-smoothstep(.02,.13,min(rows.x,min(rows.y,rows.z))))*(1.-smoothstep(.22,.55,max(unit.x,unit.y)));
    vec3 mirrored = mirrorColour*mix(vec3(1.),vec3(.80,.80,.86)+vec3(.35,.55,1.1)*middle,mirrorLook.y)*(1.-.30*max(0.,mirrorLook.z)*girders*(1.-.5*middle));
    // Or it is a row of upright stones with the dark between them.
    mirrored *= 1.-max(0.,-mirrorLook.z)*(.92-.92*smoothstep(-.1,.75,cos(11.6*q.x+1.1+.8*sin(3.*q.x)+.9*q.y)));
    // Under it the world, with a thin bright edge of air.
    float under = pane.y-mirrorWorld.w-.34*pane.x*pane.x+.16*pane.x, air = under/max(.05,1.3*pixel.y);
    vec3 below = mirrorWorld.rgb*(smoothstep(-.03,.08,under)*exp2(-1.3*max(0.,under))+vec3(.45,.80,1.0)*exp2(-air*air))*(1.-smoothstep(.70,.98,r));
    float cover = smoothstep(.05,.22,lids.height)*(1.-smoothstep(.93,1.,lids.height))*(1.-slit);
#ifdef LIFELIKE
    // A turn rolls the window towards the edge of the cornea. The lashes
    // shade it before the upper lid reaches it, especially in a downward look.
    cover *= (1.-smoothstep(.78,1.10,r))*(1.-skin)*mix(.50,1.,smoothstep(.11,.46,lids.height));
    // A pinpoint at the centre of the star, but keep the broad reflections
    // of the rows of stones in the library.
    float disc = 1.-smoothstep(.20,.38,max(mirrorAt.z,mirrorAt.w));
    float core = lampPoint(off,iris.zw,pixel);
    mirrored *= mix(.76,.38+.62*middle,disc);
    mirrored += disc*core*mirrorColour*vec3(.16,.28,.64);
    // At an oblique angle the far cornea sees a smaller window under
    // the outer lashes. Shade the centre as well as the outer glow.
    float shade = 1.-smoothstep(.08,.50,lids.height);
    float farEye = float(eye)*smoothstep(-.42,.58,p.x);
    mirrored *= 1.-softness*(.31+.24*shade);
    // Keep a pupil visible behind the broad reflections of the slabs.
    float slabs = clamp(-2.*mirrorLook.z,0.,1.);
    mirrored *= 1.-slabs*(.50-.27*smoothstep(.18,.60,r));
    mirrored += core*(.14*disc+.42*slabs)*vec3(1.,.94,.83)*max(mirrorColour.r,mirrorColour.g);
    mirrored *= (1.-.24*farEye)*(1.-softness*farEye*(.24+.32*shade));
    mirrored = mix(mirrored,vec3(max(mirrored.r,max(mirrored.g,mirrored.b))),softness*(.21+.37*core));
    if (paintedLid) {
      // A dark cornea shows the bright edge of a pane even when the
      // broad reflection of the room is dim. Both move with the gaze.
      float paneLight = lampPoint(off*1.45,iris.zw,pixel*1.45);
      vec2 edgeAt = off+vec2(min(.18,.74*mirrorAt.z),.018);
      float edge = lampPoint(edgeAt*1.85,iris.zw,pixel*1.85);
      float intensity = max(mirrorColour.r,max(mirrorColour.g,mirrorColour.b));
      mirrored = .48*mirrored + mix(mirrorColour,vec3(intensity),.74)
        *((.76+.92*slabs)*paneLight+.58*edge);
      cover *= 1.-smoothstep(.76,.98,lids.height);
    }
    below = (.72-.37*softness)*below+vec3(.078,.098,.125)*cabinFill*cabinReflection(pane);
#endif
    // A soft shine around it, from the room on the same side.
    vec2 glow = (pane-centre*1.1)*vec2(1.7,2.1);
    lampInEye = cover*(mirrored*there+below+.05*mirrorColour*exp2(-dot(glow,glow))*(1.-smoothstep(.84,1.05,r)));
  }
#endif

  // The film plates already have a wet margin. Add one only to the
  // simpler eyes, where there isn't a line to catch the light.
  if (!paintedLid) {
    float wet = (lids.sill-1.)/max(.55,.7*across.y);
    float meniscus = exp2(-wet*wet)*(1.-skin)*(1.-slit);
    seen += .16*light.a*meniscus;
    if (isolate && lifelike) {
      // It shines most where the light comes from, and runs together in the corner.
      float side = p.x-.86*sourceDirection.x+counter.x;
      float broken = .33+.67*smoothstep(-.4,.85,sin(7.*p.x+2.7*sin(4.1*p.x+float(eye))));
      lampInEye += .19*sourceColor*meniscus*broken*(.12+.88*exp2(-2.7*side*side));
    }
  }
  return seen*(1.-.57*lids.blink);
}
`;

// The large figures. They have no layers, so this shader separates the iris,
// the reflected cabin and the light on the whites at each pixel. Track the
// three separately so a glance never picks up the lashes or a second pupil.
export const cornea = `
${materialShader}
${turning}
vec3 eyeSurface(vec3 original, vec4 iris, vec2 highlight, vec2 shift,
                vec2 counter, float v, float aperture, float blink) {
  vec2 p = (st-iris.xy)/iris.zw;
  // Reflections and lid shade follow where the iris really ends up.
  TurnedEye turned = turnEye(p,shift/iris.zw,counter);
  vec2 q = turned.painted, travel = turned.travel;
  float r = length(q);
  vec2 pixel = fwidth(st)/iris.zw;
  float edge = .126+.44*max(pixel.x,pixel.y);
  bool bay=phase>.5;
  float key = bay ? .79 : .46;

  // Uncover the sclera under the old iris. Keep the two corners,
  // tear duct, capillaries and the asymmetry of the lighting. Sample
  // the exposed side of this globe along the same latitude.
  // Recover the colour of the light from the strip of sclera alongside
  // each iris. The occlusion from the eyelids belongs to the socket,
  // whereas the fine variations on the globe travel with the eye.
  vec3 reference = atlas(iris.xy+iris.zw*vec2(1.28,.22));
  float latitude = clamp(q.y*.86+.145,-.31,.44);
  float across = 1.12+.39*clamp(r-1.,0.,1.);
  vec3 donor = atlas(iris.xy+iris.zw*vec2(across,latitude));
  vec3 base = vec3(.62,.553,.518)*key;
  vec3 white = base + clamp(reference-base,vec3(-.13),vec3(.12))*.52;
  white += clamp(donor-reference,vec3(-.17),vec3(.17))*.43;
  float corner = 1.-smoothstep(.12,.98,aperture);
  float shade = smoothstep(-.08,.58,v)*(1.-.27*smoothstep(.69,.99,v));
  float depth = 1.-.22*smoothstep(.95,1.89,r);
  float diffuse = clamp((turned.depth+.36*p.x)/${globeRadius.toFixed(4)},.34,1.04);
  white *= (.31+.69*shade)*depth*(.55+.45*diffuse);
  white *= mix(vec3(1.),vec3(.61,.40,.34),corner);
  // Blend through the natural wet margin at the nasal and temporal
  // corners. Keep the photographic reflection out of the moving iris.
  // The old limbus and catchlight occupy the entire original iris.
  // Bring the plate back only on uncovered sclera, beyond that rim.
  float edgeLight = smoothstep(1.09,1.53,length(p));
  white = mix(white,original,edgeLight);
  float reflected = exp2(-36.*(v-.57)*(v-.57)-3.*(q.x-1.18)*(q.x-1.18));
  white += vec3(.024,.039,.057)*reflected*(1.-edgeLight);
  white *= 1.-.085*exp2(-20.*(r-1.)*(r-1.));

  // Use the photographed iris all the way to its dark rim. Only the
  // band between the two lids was visible in the source. Continue the
  // pigment into a newly revealed sector with the same radial fibres.
  vec2 sampleAt = vec2(q.x,clamp(q.y,-.43,.51));
  sampleAt *= min(1.,.91/max(length(sampleAt),.01));
  vec3 irisLight = atlas(iris.xy+iris.zw*sampleAt);
  vec3 grain = atlas(iris.xy+iris.zw*vec2(.71*q.x,.27+.12*q.y));
  vec3 pigment = min(irisLight,grain+vec3(.026,.015,.013));
  pigment = min(pigment,vec3(.253,.15,.102));
  // A dark, feathered limbus, a translucent brown lower arc and
  // the recessed pupil. Pigment is in shadow under the upper lid.
  float ring = smoothstep(.77,1.02,r);
  float scatter = smoothstep(-.39,.54,q.y)*shade;
  pigment += vec3(.096,.051,.032)*scatter;
  if (hasDetail) {
    pigment = max(vec3(0.),pigment+irisPigment(q,pixel,iris.x)*shade);
  }
  // In the bay the lamp is behind her. Let the soft light from below
  // pick up the fibres, without a bright annulus around the pupil.
  if (bay) {
    pigment *= vec3(.73,.78,.86)*(.81+.19*shade);
    white *= .91+.09*shade;
    edge += .061;
  }
  pigment *= (1.-.56*ring)*(.61+.39*shade);
  float pupil=bay ? smoothstep(.32,.61,r) : smoothstep(.31,.49,r);
  pigment = mix(.31*pigment+vec3(.014,.008,.007),pigment,pupil);
  vec3 eye = mix(pigment,white,smoothstep(1.01-edge,1.02+edge,r));

  // Recover the actual window reflection. The tear film keeps fine
  // glints over the limbus.
  vec2 reflection = p-(hasDetail ? cornealTravel(travel,counter) : reflectionShare*travel);
  vec3 glass = atlas(iris.xy+reflection*iris.zw);
  float window = (1.-smoothstep(.71,1.03,length(reflection)))*smoothstep(-.66,-.36,reflection.y)
    *(1.-smoothstep(.06,.32,reflection.y));
  // Keep only specular light here. Adding the brown pigment again
  // would leave a second, golden iris around the moving pupil.
  vec3 brown = vec3(1.,.64,.45)*min(glass.r,.11)*(1.-smoothstep(.10,.42,glass.g));
  vec3 sheen = max(vec3(0.),glass-brown-.012)*window;
  vec2 lamp = (highlight-iris.xy)/iris.zw;
  // Let the secondary cabin reflection sit behind the main catchlight.
  float core = exp2(-22.*dot(reflection-lamp,reflection-lamp));
  sheen *= 1.-.33*smoothstep(.26,.7,sheen.g)*(1.-core);
  vec3 pin = vec3(.95,1.,1.06)*(.6+.52*key)*lampPoint(reflection-lamp,iris.zw,pixel);
  float visible = smoothstep(.01,.18,v)*(1.-smoothstep(.82,.99,v));
  visible *= 1.-smoothstep(.55,.92,blink);
  if (hasDetail) visible *= 1.-smoothstep(.78,1.10,r);
  // A downcast eye comes under the shade of the following lid.
  visible *= 1.-smoothstep(.26,.66,travel.y)*(.37+.44*(1.-smoothstep(.03,.53,v)));
  vec2 sky = (reflection-vec2(.14,-.22))*vec2(1.58,4.25);
  vec3 fill = vec3(.043,.054,.075)*exp2(-dot(sky,sky))*key;
  if (hasDetail) fill = vec3(.062,.078,.10)*cabinReflection(reflection)*key;
  if (bay) {
    // The far eye catches less of the panel across the bridge of the nose.
    float panel=(iris.x>403. ? .55 : .71)*(.52+.48*smoothstep(.06,.4,v));
    pin*=panel;
    sheen*=panel;
    fill*=.86;
  }
  eye += (max(pin,sheen)+.14*min(pin,sheen)+fill)*visible;
  // A wet line runs along the edge of the lower lid, fixed to the
  // canthus. It fades as the lids come together.
  float water = 19.*(v-.91);
  eye += vec3(.17,.145,.126)*exp2(-water*water-2.1*(p.x-.71)*(p.x-.71))*(1.-blink)*(bay?.57:1.);
  float mask = smoothstep(.055,.48,aperture);
  float border = mask*smoothstep(.0,.075,v)*(1.-smoothstep(.92,1.,v));
  float oldIris = (1.-smoothstep(.96,1.14,length(p)))*mask;
  float lidShadow = .68+.32*smoothstep(.0,.16,min(v,1.-v));
  return mix(original,eye*lidShadow*(1.-.57*blink),max(oldIris,border));
}
`;
