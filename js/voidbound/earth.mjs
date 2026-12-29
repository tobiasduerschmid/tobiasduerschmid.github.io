import { orbitalSun, earthMotion, orbitExposure, sunlightShader } from './scene-sun.mjs';
import { skyMotion } from './discovery.mjs';
import { earthGlobe } from './earth-globe.mjs';
import { earthLight } from './earth-light.mjs';
import { filmDetail } from './film-detail.mjs';
import { layerLookups } from './earth-layers.mjs';
import { starPoint } from './star-points.mjs';

// Shared orbit for Earth Control, the title and Wanderer's departure.
// The airglow, two weather shells and ground use separate sphere intersections.
export const earthShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D clouds;
uniform sampler2D nebula;
uniform float time;
uniform float phase;
uniform float count;
uniform vec2 resolution;
${sunlightShader}

${orbitalSun}
${earthMotion}
${earthGlobe}
${layerLookups}
mat2 rotate(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float sq(float x) { return x*x; }
float radial(vec2 d, vec2 r) { return exp2(-dot(d/r,d/r)); }
float random(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
  q += dot(q,q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

${starPoint}
vec3 stars(vec2 p, float cell, float size, float pick) {
  p /= cell;
  vec2 tile = floor(p);
  float brightness = random(tile + 55.);
  vec2 center = .2 + .6 * vec2(random(tile),random(tile+22.));
  vec2 d = (fract(p) - center)*cell;
  float radius = max(starSpot * 1672./resolution.x, size * brightness);
  float star = starPoint(d, radius) + .12 * starPoint(d, radius*3.8);
  return mix(vec3(.48,.69,1.),vec3(1.,.87,.67),center.y) *
         (star * size/radius * smoothstep(pick,1.,brightness));
}

${skyMotion}
${filmDetail}
// The crest of a cloud sees the sunrise before the ground beneath it.
struct Dawn { float light; float gold; float crest; vec3 sun; vec3 crestSun; };
${earthLight}
// The Moon, a ball of rock with the Sun almost behind it. D is the way from its
// middle in units of its radius, PIXEL the size of a pixel in them.
vec3 moon(vec3 sky, vec2 d, float pixel) {
  float r = length(d);
  if (r > 1.+pixel) return sky;
  vec3 n = vec3(d,sqrt(max(0.,1.-r*r)));
  const vec3 toSun = vec3(.878,.105,-.467);
  float light = max(0.,dot(n,toSun)), seas = textureLod(clouds,d*.13+vec2(.37,.58),4.).r;
  float craters = textureLod(clouds,d*.61+vec2(.11,.23),3.).r;
  vec3 rock = mix(vec3(.86,.80,.72),vec3(.40,.39,.40),smoothstep(.22,.50,seas))*(.72+.62*craters);
  vec3 seen = rock*(2.*pow(light,.60)+vec3(.030,.038,.056)); // earthlight on the dark side
#ifdef FILM_DETAIL
  if (filmDetail()>0.) seen=lunarLight(n,toSun,rock,pixel);
#endif
  return mix(sky,seen,clamp((1.-r)/pixel+.5,0.,1.));
}

// The sky behind Earth is one distant plane. Around the star that counts hangs the
// old remnant that the ship later sees from its middle, here smaller and fainter.
vec3 sky(vec2 p, float launch) {
  vec2 pos = p + skyTrack(launch) + vec2(0.,takeoff.sky);
  vec2 target = pos - vec2(744.,170.);
  vec2 st = vec2(.5325,.491)+vec2(target.x,-target.y)/vec2(1930.,819.);
  vec3 veil = texture(nebula,1.-abs(1.-abs(st))).rgb;
  float milky = dot(veil,vec3(.3,.5,.2));
  float haze = texture(clouds,pos*vec2(.00047,.00092)+vec2(.18,.41),1.8).r;
  vec3 sky = vec3(.003,.011,.026) + vec3(.004,.008,.013)*haze + .60*veil*sqrt(veil);
  sky += stars(pos,21.,.49,.76)*(.26+.7*milky) + stars(pos+93.,63.,.84,.71)*.6;
  sky += stars(pos+67.,48.,.6,.77)*.34;
  sky = moon(sky,(pos-vec2(1112.6,89.4))*vec2(1.,-1.)/19.6,1672./(19.6*resolution.x));
  // At twelve light-years the whole aperture falls inside one point.
  // Integrate transmitted flux before lens bloom and sensor saturation.
  // Most of what is seen is spill and diffraction around a small white
  // core, so the star visibly shrinks while its core stays saturated.
  if (launch > .5 && dot(target,target) < 24000.) {
    float aperture = sunlight();
    float focus = 5.*radial(target,vec2(1.7)) + .8*radial(target,vec2(6.5));
    float scatter = .62*radial(target,vec2(15.)) + .24*radial(target,vec2(40.));
    float streaks = .95*radial(target,vec2(64.,.95)) + .5*radial(target,vec2(1.,42.));
    vec3 flux = vec3(.73,.92,1.) * aperture * (focus + scatter + streaks);
    sky += (1.-sky)*(1.-exp(-flux));
  }
  return sky;
}

// What a spot gets of the morning. The blue light of the sky comes first and
// reaches far. Then the low Sun floods the land with gold: "gold" is how much
// of it arrives on the ground, "crest" on the clouds, which see the Sun earlier.
// Rose at the border of the light, then copper, then gold.
vec3 sunColour(float gold) {
  return mix(mix(vec3(.60,.20,.26),vec3(1.,.38,.11),smoothstep(.02,.34,gold)),vec3(1.,.61,.23),smoothstep(.35,1.,gold));
}
Dawn dawnAt(vec2 delta, float depth, vec2 toSun, float launch) {
  // During the fall at launch the Sun still waits behind the horizon.
  float along = dot(delta*vec2(1.,-1.),normalize(vec2(1.,-toSun.x/toSun.y)));
  float light = dawnLight(along,depth,takeoff.sunrise-1.);
  // Over America the dawn stands still.
  float moment = launch > .5 ? 14. : time;
  float gold = sunGold(delta,0.,moment)*takeoff.sunrise, crest = sunGold(delta,48.,moment)*takeoff.sunrise;
  return Dawn(light,gold,crest,sunColour(gold),sunColour(crest));
}

// How far the Sun stands to the east and to the north of this spot.
vec2 sunOnMap(vec3 ground, vec3 sunRay) {
  vec3 axis = vec3(earthRotation[0].y,earthRotation[1].y,earthRotation[2].y);
  vec3 east = normalize(cross(axis,ground));
  return vec2(dot(sunRay,east),dot(sunRay,cross(ground,east)));
}

vec3 land(vec3 ground, vec2 slope, vec2 toSun, float shade, Dawn dawn, float launch) {
  // Slopes that face the Sun catch more of it, and it reaches high snow first.
  // Grazing light picks out every ridge.
  float rise = dot(slope,toSun), snow = highSnow(ground);
  float light = min(1.,dawn.light+.18*snow*smoothstep(0.,.2,dawn.light));
  float gold = min(1.,dawn.gold+.5*snow*smoothstep(0.,.15,dawn.crest));
  vec3 lit = (ground*vec3(.49,.58,.635)+vec3(.01,.029,.05))*(.26+.68*light*(1.-.45*dawn.gold)*max(0.,1.+1.6*rise))*(1.-.35*shade);
  lit += vec3(.096,.053,.017)*sandyDesert(ground)*(1.-.67*light);
  // Dusk keeps the colours of the land: green forests, rose deserts, white peaks.
  float green = min(1.,smoothstep(0.,.10,ground.g-.5*(ground.r+ground.b))+.6*(1.-smoothstep(.10,.30,ground.r)));
  float sand = sandyDesert(ground);
  lit += (1.-launch)*max(0.,1.+3.2*rise)*(1.-.4*shade)*(vec3(.0035,.0217,.0105)*green*(1.-sand)*(1.-.5*dawn.gold)
    + vec3(.0298,.0182,.0196)*sand + vec3(.07,.084,.1085)*snow);
  // Over America the Moon stands higher and shows dry land in its own brown.
  lit += launch*(1.-light)*ground*vec3(.115,.082,.050)*max(0.,1.+3.5*rise);
  // Forests lose their green in light this warm, and bright sand must not burn out.
  float grey = dot(ground,vec3(.3,.5,.2));
  vec3 warm = mix(ground,vec3(1.12,.95,.80)*grey,.365)*(1.34-.67*grey)*(1.-.35*(1.-launch)*sand);
  return lit+warm*1.35*dawn.sun*gold*clamp(1.+2.6*rise,.12,2.8)*(1.-.8*shade);
}

vec3 water(vec3 ground, float bank, float shade, Dawn dawn) {
  vec3 deep = vec3(.010,.073,.159)+dawn.light*(vec3(.012,.158,.229)*(1.-.45*dawn.gold)+vec3(.001,.034,.036));
  deep *= 1.-.4*dawn.gold;
  return mix(deep,mix(turquoise,1.3*ground,.35)*(.26+.68*dawn.light),.85*bank)*(1.-.3*shade)
    + vec3(.12,.060,.018)*dawn.gold*(1.-.8*shade);
}

// Single lamps are amber, the bright middle of a city is nearly white. How new
// they are changes from one region to the next. Film holds back in the middle,
// so that its streets stay apart, and a thin glow lies around them.
// They still shine at dawn, but not in full daylight.
vec3 cities(float lamps, float glow, float modern, Dawn dawn) {
  vec3 tone = mix(vec3(1.,.56,.19),vec3(1.,.82,.55),smoothstep(.1,1.,lamps)*.8+.2*modern);
  // White in the middle of a city, with a golden glow that runs together along the coasts.
  return (tone*(.50*lamps/(lamps+.12)+.87*lamps*lamps)+vec3(1.,.95,.8)*.28*lamps*lamps*lamps+vec3(1.,.50,.12)*glow*(.50+.19*sqrt(glow)))
    * (1.-.45*dawn.light)*(1.-smoothstep(.25,.8,dawn.gold))*cityStrength;
}

// Path of the Sun on the water, and on anything else that shines a little: a
// bright core in a wide, soft shine without a border.
float glitter(vec2 delta, float depth, float launch) {
  float away = (delta.x+.16*depth)/(19.+.17*depth);
  float wide = 1.+.55*away*away, near = delta.x/90.;
  // Below the Sun itself, where it is in the picture, every bay blazes.
  return ((.55/(wide*wide)+.6*exp2(-5.*away*away))*exp2(-depth*.0054)+.95*(1.-launch)*exp2(-near*near-depth*.016))*takeoff.sunrise;
}

// Light and cover of the clouds over a spot. Thin borders let the ground through.
// "edge" and "swell" say how much a bank falls off towards the Sun, over a short
// and over a long way.
vec4 weather(float bank, float edge, float swell, float glint, float air, float glow, Dawn dawn) {
  float body = .5+.5*bank;
  // Moonlight and the blue sky come from everywhere, so they hardly show a form.
  vec3 vapor = mix(vec3(.196,.244,.333),vec3(.50,.535,.595),dawn.light*(1.-.5*dawn.gold))*body*clamp(1.+1.05*edge+.7*swell,.57,1.46);
  // The low Sun gives them bright flanks and long shaded sides.
  float facing = clamp(.50+1.9*edge+2.4*swell,.05,2.);
  // Thin borders glow when the light comes through them.
  facing += .25*smoothstep(.04,.3,bank)*smoothstep(.75,.3,bank);
  vapor += dawn.crestSun*dawn.crest*1.25*facing*body;
  // The towns below shine up into it.
  vapor += vec3(1.,.50,.15)*(.62*glow+.75*sqrt(glow)*smoothstep(.03,.5,bank)*clamp(.75+2.2*edge,.3,1.8))*(1.-dawn.light);
  return vec4(vapor+dawn.crestSun*glint*.35,cloudiness(bank));
}

// The tall clouds of earth-painting.mjs: cool in their shade, gold where the Sun
// reaches their tops, and the towns below shine up into their feet.
vec4 tallClouds(float top, float light, float glow) {
  float crown = smoothstep(.15,.85,top);
  vec3 shaded = mix(vec3(.075,.105,.170),vec3(.23,.28,.37),crown)*(.80+.3*light);
  vec3 gold = mix(vec3(1.,.42,.08),vec3(1.,.68,.27),light)*(.10+.95*light*light)*(.30+.70*crown);
  return vec4(shaded+.35*takeoff.sunrise*gold+vec3(.49,.245,.073)*glow*(1.-crown),.82*smoothstep(0.,.33,top));
}

// Bright colours lose their strength slowly, as on film, instead of turning white.
vec3 film(vec3 light) {
  const float straight = .55;
  return min(light,straight)+(1.-straight)*(1.-exp(-max(vec3(0.),light-straight)/(1.-straight)));
}

vec3 earth(vec2 q, float depth, vec2 delta, float launch) {
  // The moments at which the map lies exactly where earth-views.mjs puts it.
  // Earth turns by less than a pixel around them.
  float elapsed = time - mix(3.4,${orbitExposure},launch);
  // The ground passes below her along the limb. The light stays.
  float radius = orbitRadius(launch);
  mat2 slide = rotate(takeoff.ground/radius);
  vec2 surfaceQ = slide*q;
  vec2 turned = vec2(earthTurns(elapsed),0.);
  vec2 drift = cloudDrift(elapsed);
  vec3 spot = globePoint(surfaceQ,1.);
  vec2 st = restingSpot(spot,turned);
  // The Sun is so far away that every spot sees it in the same direction.
  vec2 sunSpot = orbitSun(time,launch);
  vec2 toSun = (sunSpot-orbitCenter(time,launch))*vec2(1.,-1.)/radius;
  Dawn dawn = dawnAt(delta,depth,toSun,launch);
  vec3 sunRay = sunOver(slide*toSun);

  // Clouds float above the ground and are seen past it from the ship. They lie
  // over their own shadows, which reach far away from a low Sun and get softer.
  vec3 low = globePoint(surfaceQ,1.0017);
  vec2 cloud = restingSpot(low,turned+drift);
  vec2 sunward = restingSpot(normalize(low+.0015*sunRay),turned+drift)-cloud;
  vec4 skyHere = texture(weatherLayer,cloud);
  float bank = skyHere.r;
  // Limit the height gradient to the neighbouring texels. Perspective
  // stretches the sheet near the horizon, but must not split a crest.
  float extent=length(sunward*vec2(textureSize(weatherLayer,0)));
  vec2 slope=sunward/max(1.,extent/1.45);
  float edge = 1.5*(bank-texture(weatherLayer,cloud+slope).r);
  float swell = textureLod(weatherLayer,cloud,3.).r-textureLod(weatherLayer,cloud+4.*slope,3.).r;
  // One soft penumbra per bank. Do not stamp the contours of two
  // displaced cloud masks into the coastline.
  float shade = cloudiness(textureLod(weatherLayer,cloud+2.65*slope,2.8).r);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    bank=foldCloud(cloud,bank);
    edge=.83*edge+.67*(texture(weatherLayer,cloud-slope).r-skyHere.r)+.87*(bank-skyHere.r);
    swell=.61*swell+.39*(textureLod(weatherLayer,cloud-4.*slope,3.).r-textureLod(weatherLayer,cloud,3.).r);
  }
#endif

  vec4 ground = texture(groundLayer,st);
  vec4 detail = texture(detailLayer,st);
  // While the planet falls past the ship, small lamps smear as on film, by the
  // same width at every size. Sharp ones would sparkle from frame to frame.
  float falling = 1.-smoothstep(.6,1.,takeoff.sunrise);
  float lamps = falling > 0. ? mix(detail.r,spread(detailLayer,st,4.).r,falling) : detail.r;
  // A little sharper than a mipmap would have it. The settled camera hardly moves.
  if (lampsIn > 0.) lamps = mix(lamps,texture(fineLamps,st,-.6).r,lampsIn*(1.-falling));
  vec3 surface = mix(land(ground.rgb,2.*detail.ba-1.,sunOnMap(spot,sunRay),shade,dawn,launch),
                     water(ground.rgb,smoothstep(.02,.45,detail.g),shade,dawn),smoothstep(.2,.8,ground.a));
  // A thin glow lies around the lamps, a wide one in the clouds above them.
  float plate = float(textureSize(detailLayer,0).y)*(1.-sheetDepth.w)/((1.-sheetDepth.y)*radius);
  float glow = spread(detailLayer,st,4.*plate).r, wide = spread(detailLayer,st,12.*plate).r;
  vec2 place = geography(spot,turned.x);
  float modern = smoothstep(.3,.7,textureLod(clouds,place*vec2(13.,7.),3.).r);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // Resolve streets within each pool without introducing or moving a
    // single lamp. Preserve the built-in shutter during the fast ascent.
    float local=spread(detailLayer,st,2.3).r;
    float clarity=(1.-falling)*smoothstep(.02,.18,lamps);
    lamps=max(0.,lamps+.22*clarity*(lamps-local));
    glow*=.94+.27*modern;
    surface+=vec3(.46,.21,.073)*wide*(1.-dawn.gold)*.39;
  }
#endif
  surface += cities(lamps,glow,modern,dawn);
  float glint = glitter(delta,depth,launch);
  // Two swells that cross at an angle. One alone would show the mirrored
  // edges of its picture as a pattern on the sea.
  vec2 sea = place*vec2(2.,1.);
  float waves = texture(clouds,sea*83.).r*texture(clouds,rotate(.7)*sea*131.).r*2.3;
  surface += mix(vec3(1.,.50,.19),vec3(1.,.74,.38),glint)*glint*(.05+.95*ground.a)*(.72+.95*waves)*(1.-.7*shade);
  // The Moon lays a faint shine on the Pacific.
  surface += launch*ground.a*vec3(.020,.032,.050)*radial(delta+sunSpot-vec2(170.,850.),vec2(230.,120.))*(.6+waves);

  float air = exp2(-depth*.0082);
  vec4 sky = weather(bank,edge,swell,glint,air,wide,dawn);
  // The storm is a closed deck and stands out white.
  sky.rgb += skyHere.a*(vec3(.025,.030,.039)+takeoff.sunrise*vec3(.027,.017,.009)*clamp(1.+3.*edge,.2,2.4));
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    surface+=ground.a*bayLight(sea,dawn.light,glint,smoothstep(.02,.45,detail.g),shade,waves);
    if (launch<.5) {
      surface+=ground.a*takeoff.sunrise*sunPath(delta,depth,waves,shade);
      sky.rgb=mix(sky.rgb,grazingLight(sky.rgb,bank,edge,swell,skyHere.a,glint,air,dawn),takeoff.sunrise);
    }
  }
#endif
  surface = mix(surface,sky.rgb,sky.a);
  vec4 tall = tallClouds(skyHere.g,skyHere.b,wide);
  surface = mix(surface,tall.rgb,tall.a);

  // Blue air thickens towards the horizon and takes the contrast. Around the Sun it is warm.
  float haze = exp2(-depth*.022);
  surface *= 1.-.42*haze*(1.-dawn.gold);
  surface += vec3(.025,.115,.183)*air*(.42+dawn.light*(1.-.6*dawn.gold));
  surface += dawn.sun*dawn.gold*.16*haze;
  float amber = radial(delta,vec2(312.,262.))*takeoff.sunrise;
  // A little richer in colour, as on film.
  surface = max(vec3(0.),mix(vec3(dot(surface,vec3(.3,.55,.15))),surface,1.10-.10*launch));
  return film(surface*mix(vec3(1.),vec3(1.40,1.04,.72),amber));
}

// Close to the Sun one looks through layers of air: deep orange on the ground, then
// gold, then a pale yellow that fades into the blue.
vec3 dawnLayers(vec2 delta, float height) {
  vec3 layers = vec3(1.,.36,.08)*exp2(-sq((height-1.)/6.))
              + vec3(.80,.50,.14)*exp2(-sq((height-11.)/7.))
              + vec3(.46,.42,.22)*exp2(-sq((height-22.)/9.))
              + vec3(.02,.09,.24)*exp2(-sq((height-38.)/12.));
  return layers*exp2(-sq(delta.x/360.));
}

// The passage forms at the end of the navigation shot and stays open
// until the pilot takes Wanderer through.
vec3 aperture(vec3 scene, vec2 delta, float time) {
  float open = smoothstep(2.38,5.91,time);
  if (open > .001) {
    vec2 d = rotate(.23)*delta/vec2(139.,175.)/open;
    float r = length(d);
    float angle = atan(d.y,d.x);
    float curl = angle - 1.63*log(r+.1)+time*.54;
    vec2 spiral = vec2(cos(curl),sin(curl));
    float field = texture(clouds,spiral*.55*r+.18*r+time*.039).r;
    float silk = texture(clouds,spiral*1.89*r-.09*time).r;
    float ring = abs(r - .963 -.074*field - .016*silk);
    scene *= 1.-open*(1.-smoothstep(.68,1.11,r))*.9;
    vec3 tint = mix(vec3(.018,.25,.89),vec3(.57,.19,1.),.47+.44*spiral.y);
    scene += open*tint*((.4+field)*exp2(-2.*ring) + (silk*2.+field*1.5)*exp2(-ring*7.));
    scene += open*vec3(.74,1.,1.2)*exp2(-ring*84.)*(1.4+silk);
    // Keep the lens streak local to the aperture as it opens.
    scene += open*vec3(.044,.14,.44)*radial(delta,vec2(228.*open,4.6));
  }
  return scene;
}

void main() {
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1672.,941.);
  float launch = phase < 0. ? 1. : 0.;
  vec2 center = orbitCenter(time,launch);
  float radius = orbitRadius(launch);
  vec2 q = (p-center)*vec2(1.,-1.)/radius;
  float depth = (1.-length(q))*radius;
  vec2 delta = p-orbitSun(time,launch);
  // The air column grows optically thick toward the limb, concealing
  // foreshortened terrain before the first dark pixels of open space.
  float pixel = 1672. / resolution.x;
  float width = 2.6 + pixel;
  float ground = smoothstep(-width,width,depth);
  float day = smoothstep(-1460.,-350.,delta.x);
  float edge = max(0.,depth);
  float sunlight = radial(delta,vec2(252.,83.))*takeoff.sunrise;
  vec3 air = mix(vec3(.008,.055,.1),vec3(.23,.69,.96), day);
  air = mix(air,vec3(1.,.597,.228),sunlight);
  vec3 scene;
  if (depth > 0.) {
    scene = earth(q,depth,delta,launch);
    scene = mix(air,scene,smoothstep(0.,32.,edge));
  } else {
    scene = sky(p,launch);
    scene = mix(scene,air,exp2(depth*.086));
  }
  // Molecular scatter just above the ground, with a broader and softer
  // blue veil away from the grazing sun. Both tails meet at the same color.
  float a = abs(depth);
  vec3 limb = vec3(.014,.082,.181) * exp2(-a*.024)
            + vec3(.125,.184,.188) * exp2(-a*.24)
            + (1.-launch)*(vec3(.0225,.117,.189)*exp2(-a*.11)+vec3(.09,.189,.207)*exp2(-a*.5));
  scene += limb * (.04 + .96*day) * (1.-sunlight);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // A sliver of airglow above the denser Rayleigh layer. The bands
    // follow Earth's curved limb as it slips away at launch.
    float high=depth+.024*radius;
    float band=exp2(-sq(high/(.003*radius)));
    float blue=exp2(-sq((depth+7.)/8.));
    scene+=(vec3(.017,.052,.044)*band+vec3(.019,.049,.107)*blue)
      *(.21+.79*day)*(1.-sunlight);
    // Thin sunlit layers hug the actual horizon. On the night side the
    // upper air stays blue while the first direct light is copper.
    if (launch<.5) {
      float along=exp2(-sq(delta.x/293.))*takeoff.sunrise;
      float stratum=exp2(-sq((depth+3.)/(2.8+pixel)));
      float mist=exp2(-sq((depth+12.)/11.));
      vec3 dusk=vec3(.69,.24,.032)*mist+vec3(.81,.54,.18)*stratum;
      scene*=1.-along*exp2(-sq(depth/34.))*vec3(.0,.27,.51);
      scene+=(1.-scene)*dusk*along;
    }
  }
#endif
  if (launch > .5 && depth < 60.) scene = 1.-(1.-min(scene,vec3(1.)))*(1.-.78*dawnLayers(delta,-depth));
  // Light scattered along the atmospheric tangent. The lens resolves
  // diffraction across both the horizon and the foreground hull later.
  float skyLight = 1.-.66*ground;
  // Over Europe the Sun is larger, in a deeper gold.
  float rich = .45*(1.-launch);
  vec3 scatter = mix(vec3(1.,.316,.065),vec3(1.,.27,.035),rich)*(radial(delta,vec2(264.,148.))*(.39+.22*rich) +
    radial(delta,vec2(122.,85.))*.81*skyLight);
  scatter += mix(vec3(1.,.58,.199),vec3(1.,.43,.075),rich)*radial(delta,vec2(72.,42.))*(1.13+.6*rich);
  float direct = (launch > .5 ? 1. : mix(.68,1.,dawn(time)))*takeoff.sunrise;
#ifdef FILM_DETAIL
  if (filmDetail()>0. && launch<.5) {
    // Let the gold fall off to burnt orange before reaching the blue
    // of space. Keep the horizon bright but the ocean legible below it.
    scatter*=mix(vec3(1.45,.91,.48),vec3(.58,.38,.23),ground);
    scatter+=vec3(1.,.31,.042)*radial(delta,vec2(173.,22.))*.58;
  }
#endif
  scene = 1.-(1.-min(scene,vec3(1.)))*exp2(-scatter*1.12*direct);
  scene += vec3(.324,.366,.388)*radial(delta,vec2(24.,17.)*(1.+.5*rich))*(1.+rich)*direct;
  scene += vec3(.69,.74,.78)*(1.-smoothstep(9.-pixel,9.+pixel,length(delta))) * (1.-ground)*takeoff.sunrise;
  float edgeShade = .66+.34*smoothstep(25.,520.,p.x);
  scene *= mix(vec3(.55,.69,.77),vec3(1.),edgeShade * (.78+.22*smoothstep(0.,290.,p.x)));
  scene += (random(gl_FragCoord.xy)-.5)*.006;
  // The drive starts building the field before the pilot takes us through.
  if (phase == 1. && time > 4.18) {
    vec2 gate = p-vec2(1500.-12.*(time-4.18),205.);
    scene = aperture(scene,gate*.90, min(6.,time-1.80));
  }
  color = vec4(scene,1.);
}
`;
