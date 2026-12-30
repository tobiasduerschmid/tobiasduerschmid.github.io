// The second observatory. It hangs under the ice of the pole, in daylight that has come through metres of ice: white where the ice is thin, green where it is thick, dark under drifts of snow.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave, finish, finishFor, organic } from './surface-detail.mjs';
import { inGlass } from './recording-mirror.mjs';
import { masterTexture, model, picture } from './assets.mjs';
import { ground } from './detector-ground.mjs';
import { airPockets, brinicles, underIce } from './detector-brine.mjs';
import { iceFissures, icePlanes } from './detector-fissures.mjs';
import { laid } from './detector-light.mjs';
import { play } from './builder-acting.mjs';
import { eyeDistance } from './builder-face.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { sequence } from './sea.mjs';
import { halos, shafts } from './detector-water.mjs';
import { standing } from './detector-array.mjs';
import { harpShapes, railGlaze, reflectedHarp } from './detector-harp.mjs';

/** How strongly the sun comes through. It grows while we look. */
const sunlight = { polarNow:{ value:1 } };

/** The lower shell and cast collar share the dimensions in tools/models/deep-ice.py. */
const LEVEL = -7.6, BOWL = 1.95, SEAL_Y = LEVEL+.24;

/** GLSL: what one sees when one looks through this water in a direction, and what it leaves of a colour. */
const polarWater = /* glsl */`
  vec3 polarSea(float up) {
    vec3 level = vec3(.0025,.012,.064);
    return up > 0. ? mix(level,vec3(.012,.181,.234),smoothstep(0.,.6,up)) : mix(level,vec3(.001,.0018,.014),smoothstep(0.,.64,-up));
  }
  /* The ice as one sees it in a mirror, or as light that falls on something: bright above, with darker drifts, nothing below. */
  vec3 polarSky(vec3 d) {
    float drift = .72+.28*sin(d.x*5.+1.7*sin(d.z*4.))*sin(d.z*6.+1.3);
    return mix(polarSea(d.y)*.9,vec3(.60,.94,.98)*drift,smoothstep(.12,.62,d.y));
  }
  vec3 polarLoss(vec3 colour, vec3 from, vec3 to) {
    vec3 way = to-from; float d = length(way);
    return colour*exp(-d*vec3(.050,.019,.016))+polarSea(way.y/d)*(1.-exp(-d*.030));
  }
  const vec3 polarSun = vec3(-.4196,.7993,-.4296), polarLamp = vec3(1.,.50,.165);
  // The cosine approximation can dip below -1 on the GPU. Squaring the
  // half-angle keeps the base of the caustic powers nonnegative at the troughs.
  float polarLobe(float halfPhase) {
    float wave = cos(halfPhase);
    return min(1.,wave*wave);
  }
  // One low shaft of sunlight comes through the seam and falls across the flower onto the detector.
  uniform float polarNow; const vec3 polarCrack = vec3(-6.4,-.5,2.3), polarFall = vec3(.6640,-.7090,-.2375), polarGold = vec3(1.,.60,.36);
  float polarBeam(vec3 p) {
    vec3 q = p-polarCrack; float t = dot(q,polarFall), d = length(q-polarFall*t)/max(.1,1.05+.045*t);
    return polarNow*(1.-smoothstep(.25,1.,d))*smoothstep(-.6,.3,t)*exp(-max(0.,t)*.035);
  }
  // The same break in the shelf lights the ice, the drifting crystals and the visitor.
  const vec3 lead = vec3(-7.45,-.6,6.45), downLight = normalize(vec3(.56,-.8,-.20));
  float skylight(vec3 p) {
    vec3 q = p-lead;
    float depth = max(0.,dot(q,downLight));
    vec3 offset = (q-depth*downLight)/(1.32+.06*depth);
    return exp(-dot(offset,offset)-.048*depth)*(.74+.26*polarNow);
  }
`;

// Cold light at the clear points of the pressure ridge, behind the harp.
// Measure the camera ray's closest approach to each shaft. Only scatter
// light between the camera and the first ice the ray meets.
const polarMist = /* glsl */`
  float shaft(vec3 d, float path, vec3 top, float aperture) {
    vec3 sun = downLight;
    vec3 q = cameraPosition-top, side = q-sun*dot(q,sun), across = d-sun*dot(d,sun);
    float t = -dot(side,across)/max(.01,dot(across,across));
    float down = dot(q+d*t,sun), span = aperture+.028*max(down,0.);
    vec3 offset = side+t*across, r = offset/span;
    float lit = smoothstep(0.,2.,down)*smoothstep(0.,4.,t)*smoothstep(-span,span,path-t);
    // The uneven edge of each opening casts a softer pattern with depth.
    float gap = dot(offset,vec3(-.55,-.52,.65))+.32*top.x-.20*top.z;
    float streak = .31*cos(4.4*gap+.84*sin(gap))+.14*cos(9.7*gap+.27*top.z);
    return lit*(1.+streak*exp(-.063*max(0.,down)))*exp(-dot(r,r)-.048*max(down,0.)-.014*max(t,0.));
  }
  vec3 mist(vec3 d, float path) {
    float cold = .116*shaft(d,path,vec3(-22.5,-1.6,5.75),3.9)
               + .098*shaft(d,path,vec3(-22.5,-2.5,7.9),.45)
               + .123*shaft(d,path,vec3(-15.,-1.3,5.12),.69)
               + .117*shaft(d,path,vec3(-18.4,-2.2,-.75),4.)
               + .144*shaft(d,path,vec3(-10.4,-2.2,-19.9),3.7)
               + .144*shaft(d,path,vec3(-7.1,-1.8,-14.5),.46)
               + .128*shaft(d,path,vec3(-3.4,-1.1,-17.4),1.9);
    float veil = .095*shaft(d,path,lead,1.32)
               + .15*shaft(d,path,lead+vec3(-.63,0.,.42),.13)
               + .082*shaft(d,path,lead+vec3(.77,0.,-.13),.09);
    return (vec3(.17,.37,.95)*cold+vec3(.055,.98,.89)*veil)*(.72+.28*polarNow);
  }
`;

function iceSkin(map, splits, hanging = false) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ ...sunlight, map:{ value:map }, splits:{ value:splits } },
    vertexShader:`
      attribute vec4 surface;
      ${hanging ? 'attribute vec4 stream;' : ''}
      // Sample the covered part of each thin triangle. An extrapolated
      // negative thickness would turn ice absorption into light.
      centroid varying vec4 s, flow; centroid varying vec3 at, n;
      void main() {
        at = position; n = normal; s = surface;
        flow = ${hanging ? 'stream' : 'vec4(0.)'};
        gl_Position = projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      centroid varying vec4 s, flow; centroid varying vec3 at, n;
      uniform sampler2D map;
      ${polarWater}
      ${polarMist}
      ${icePlanes}
      ${finishFor()}
      vec4 iceRelief(float often, vec3 w) {
        vec3 p = at*often, a = texture2D(map,p.zy).rgb, b = texture2D(map,p.xz+.37).rgb, c = texture2D(map,p.xy+.71).rgb;
        vec2 x = a.rg*2.-1., y = b.rg*2.-1., z = c.rg*2.-1.;
        return vec4(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.),dot(w,vec3(a.b,b.b,c.b)));
      }
      float layers(float phase) {
        return sin(phase)*(1.-smoothstep(.9,3.,fwidth(phase)));
      }
      // One crystal forms round another as the brine drains out.
      ${engrave(`
      float trappedAir(vec3 point) {
        vec3 cell = floor(point);
        float r = grainAt(cell);
        vec3 pore = fract(point)-.5-.47*(vec3(grainAt(cell+.2),grainAt(cell+.8),grainAt(cell+.5))-.5);
        float px = max(.018,length(fwidth(point))*.45);
        float edge = length(pore)-(.071+.156*r);
        float inside = 1.-smoothstep(-px,px,edge);
        float rim = 1.-smoothstep(.0,px+.054,abs(edge));
        return (rim+.36*inside)*(.54+.46*r)*seenAt(point);
      }
      `)}
      void main() {
        vec3 m = normalize(n), view = at-cameraPosition, d = normalize(view);
        vec3 w = m*m; w *= w; w /= w.x+w.y+w.z;
        vec4 wide = iceRelief(.032,w), a = iceRelief(1./6.,w), b = iceRelief(.62,w);
        // Clear seams run down the filaments, cutting across shelves of
        // milky early ice. Blend both at the foot of each pressure ridge.
        float run = flow.x, wall = smoothstep(.18,.86,1.+m.y);
        vec2 cuts = flow.zw*.115+vec2(.007,-.013)*at.y+.004*wide.xz;
        vec3 groove = texture2D(map,cuts).rgb;
        vec3 ribs = vec3(groove.r-.5,0.,groove.g-.5);
        float milk = .43*a.a+.24*b.a+.52*wide.a;
        float chalk = smoothstep(.39,.77,milk+.13*run*(groove.b-.46));
        vec3 rough = normalize(m+1.33*a.xyz+.79*b.xyz+.38*wide.xyz+run*ribs*2.3);
        float bed = at.y+.11*at.x-.036*at.z+.14*sin(.66*at.x+.73*at.z);
        bed += .215*wide.a+.069*a.a+.012*b.a;
        float strata = .68*layers(13.*bed)+.4*layers(43.*bed+wide.a*5.);
        vec2 cracks = fissures(at+.09*wide.xyz+.052*vec3(a.a,b.a,wide.a),wall,run);
        // Narrow tips are young clear ice. A mature split cannot run
        // across a thread of brine before the wall has thickened.
        cracks *= mix(1.,smoothstep(.048,.17,flow.y),run);
        float pores = smoothstep(.76,.98,b.a)*smoothstep(.47,.68,a.a);
        ${engrave(`
        vec3 plume = at*vec3(9.,1.4,9.)+.62*vec3(a.a,b.a,wide.a);
        float salt = mineral(plume);
        float grain = mineral(at*vec3(17.,28.,17.)+salt);
        float ice = seenAt(at*28.);
        pores += trappedAir(at*vec3(12.,8.,12.))*(.38+salt)*smoothstep(.38,.69,salt);
        // The ridges expose upright crystal walls. In the colder stem
        // thin growth rings lie on the inside of each larger shelf.
        strata += .25*layers(137.*bed+grain*2.)+.4*(salt-.5)*seenAt(plume);
        rough = raisedBy(rough,at,.004*salt-.0015*grain,ice);
        milk += .31*(grain-.5)*ice;
        `)}
        // Salt water to ice. Trace the refracted direction to a second
        // layer inside the sheet. At the critical angle reflection takes
        // over. Most of the light in old porous ice is scattered first.
        float facing = clamp(abs(dot(d,rough)),0.,1.);
        vec3 ray = refract(d,dot(d,rough)>0. ? -rough : rough,1.333/1.309);
        vec3 bounce = reflect(d,rough);
        float rim = (1.-facing)*(1.-facing), mirror = 1.-smoothstep(.175,.36,facing);
        float metres = max(0.,mix(s.a*12.*(1.08+.78*rim),.18+1.9*flow.y*(.37+.63*facing),run));
        vec3 path = at+ray*min(1.38,metres*.46)*(1.-mirror);
        vec3 inner = texture2D(map,(path.xz+.41*path.y*vec2(.63,-.82))*.163).rgb;
        vec2 sunward = at.xz-at.y*polarSun.xz/polarSun.y;
        vec3 caustic = texture2D(map,sunward*.22+.092*a.xz).rgb;
        float lens = dot(caustic.rg-.5,vec2(.84,-.55));
        float px = fwidth(lens);
        float focus = (1.-smoothstep(.0,.041+px,abs(lens)))*.046/(.046+px);
        float lean = dot(rough-m,polarSun*vec3(1.,0.,1.));
        float ripple = .69+.49*inner.b+.67*focus*caustic.b;
        float light = (.66+.83*milk)*max(.45,1.+.77*lean)*(.34+.66*s.r)*ripple;
        vec3 clear = exp(-metres*vec3(.48,.165,.092));
        vec3 through = vec3(.88,1.08,1.25)*s.g*clear*light*(1.26-.77*wall);
        through += vec3(1.27,1.5,1.46)*s.b*s.b*(.54+.81*milk);
        vec3 side = mix(vec3(.004,.026,.068),vec3(.086,.265,.38),wall)*s.r*(.51+.65*milk);
        vec3 colour = through+side+rim*vec3(.075,.21,.29)*(.62+1.05*run)*s.r;
        float depth = .52*wide.a+.27*a.a+.21*inner.b;
        colour *= mix(vec3(.41,.60,.88),vec3(1.10),smoothstep(.17,.69,depth));
        colour *= clamp(.95+1.21*(milk-.54)+.13*wall*strata+run*.37*(groove.b-.5),.48,1.57);
        colour += vec3(.34,.69,.78)*pores*(.27+.62*chalk);
        // The low winter sun enters through the thin lead. Thick, shaded
        // ice still shows the cold of the deep between suspended crystals.
        float r = distance(at,polarCrack), gold = polarNow*exp(-r*r/34.);
        colour *= mix(vec3(.39,.54,.76),vec3(.76,.70,.62),exp(-r*r/64.));
        // Let the shelves fall into indigo shadow between the two openings.
        float shelter = smoothstep(.28,1.,s.r)*smoothstep(.19,.74,depth);
        colour *= mix(vec3(.23,.18,.48),vec3(.67,.83,.94),shelter);
        colour += vec3(.30,2.53,2.11)*skylight(at)*ripple*(.46+milk)*s.r;
        colour += polarNow*polarGold*(7.1*exp(-r*r/2.8)+1.13*exp(-r*r/20.)+.10*exp(-r*r/140.))
          *max(.22,.45+milk+.71*lean)*ripple*s.r;
        colour += polarGold*polarBeam(at)*2.18*(.38+milk);
        colour += vec3(1.35,.51,.082)*gold*(.13+.29*rim+.18*chalk)*(.53+milk);
        float mirrorLight = (.19+.43*run)*(1.-.53*chalk)*(.65*mirror+.35*rim);
        colour = mix(colour,polarSky(bounce)*vec3(.62,.83,1.),mirrorLight);
        float glint = clamp(dot(bounce,polarSun),0.,1.);
        colour += vec3(.40,.77,.92)*pow(glint,44.)*(.11+.55*b.a);
        colour += vec3(.102,.25,.31)*run*rim*(.34+groove.b)*(.33+s.g);
        // A single mark steers the crystal's light and its absorption.
        // Fractures retain their blue core even across the warm lead.
        float facet = dot(a.xyz+.51*b.xyz,vec3(.72,-.46,-.58));
        float flute = dot(ribs,vec3(.62,0.,-.65));
        float cut = 1.71*facet+run*(3.4*flute+.070*strata);
        colour *= clamp(1.+cut,.50,1.53);
        colour += vec3(.22,.44,.50)*smoothstep(.10,.24,facet)*(.14+.61*chalk);
        colour *= 1.-vec3(.76,.53,.35)*min(1.,cracks.r*(.62+.93*a.a));
        colour += mix(vec3(.29,.68,.85),vec3(1.84,1.72,1.52),gold)*cracks.g
          *(.39+.54*chalk+.33*s.g)*(.55+.82*b.a);
        gl_FragColor = vec4(polarLoss(max(colour,vec3(0.)),cameraPosition,at)+mist(d,length(view)),1.);
      }`,
  });
}

// Keep the visitor's reef pigmentation. Only the local swimmers have pale skin.
const polarPigment = /* glsl */`
  #ifndef MARKED
    diffuseColor.rgb = mix(diffuseColor.rgb*1.5,vec3(.80,.72,.62)*(.45+1.5*sqrt(dot(diffuseColor.rgb,vec3(.33)))),.47);
  #endif
`;

// The shelf is a broad source. Its light returns from the iris, but passes
// through the thin parts of a wing according to the swimmer's tissue map.
const underLead = /* glsl */`
  float sunward = dot(iceN,-downLight);
  vec3 daylight = mix(vec3(.26,.48,.69),vec3(6.6,3.25,1.6),clearSky);
  reflectedLight.directDiffuse += skin.through*daylight*(.48+.52*saturate(-sunward));
  // Light reflected by the gilded rim fills the shadow on the lamp side.
  float bounce = saturate(.45+.55*dot(iceN,normalize(warmWay)));
  reflectedLight.indirectDiffuse += material.diffuseColor*vec3(1.54,.76,.40)*bounce*clearSky;
  reflectedLight.directDiffuse += skin.iris*daylight;
  reflectedLight.directSpecular += skin.above*vec3(.66,1.,1.16)*skin.open;
  float grazing = pow(1.-saturate(dot(normal,geometryViewDir)),3.);
  reflectedLight.directSpecular += grazing*skin.gloss*skin.open*
    mix(vec3(.023,.095,.15),vec3(1.35,.96,.47),clearSky)*saturate(.56+sunward);
`;

/** Soft daylight through the shelf and a warm light in the calyx. */
export function chill(material, { flesh = false, surface = '', declare = '', declareVertex = '', vertex = '', uniforms = {} } = {}) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.fog = false;
  material.customProgramCacheKey = () => key + 'ice' + flesh + surface;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, sunlight);
    shader.vertexShader = 'varying vec3 iceAt;\n' + declareVertex + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed,1.);
          #ifdef USE_INSTANCING
            q = instanceMatrix*q;
          #endif
          iceAt = (modelMatrix*q).xyz; }`);
    shader.fragmentShader = 'varying vec3 iceAt;\nfloat iceOpen = 1.;\n' + polarWater + declare + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + surface)
      .replace('#include <lights_physical_fragment>', (flesh ? polarPigment : '') + '#include <lights_physical_fragment>')
      .replace('#include <lights_fragment_maps>', `
        vec3 iceN = inverseTransformDirection(normal,viewMatrix), iceR = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        IncidentLight day; day.visible = true;
        float clearSky = skylight(iceAt);
        day.color = (vec3(.76,1.28,1.71)+clearSky*vec3(6.4,3.15,1.72))*mix(.25,1.,iceOpen);
        day.direction = normalize((viewMatrix*vec4(mix(polarSun,-downLight,clearSky),0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        day.color = polarGold*polarBeam(iceAt)*22.; day.direction = normalize((viewMatrix*vec4(-polarFall,0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        ${flesh ? 'reflectedLight.directDiffuse += day.color*skin.through*saturate(.2-dot(normal,day.direction))*1.1;' : ''}
        vec3 warmWay = vec3(0.,-3.9,0.)-iceAt; day.color = polarLamp*5.5/(dot(warmWay,warmWay)+.5)*iceOpen; day.direction = normalize((viewMatrix*vec4(normalize(warmWay),0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        ${flesh ? underLead : ''}
        float iceB = pow(1.-saturate(dot(normal,geometryViewDir)),5.);
        vec3 iceSoft = mix(polarSky(iceR),polarSky(normalize(iceN+vec3(0.,.15,0.)))*.7,smoothstep(.15,.8,material.roughness));
        reflectedLight.indirectSpecular += (iceSoft+vec3(.19,.29,.36))*mix(material.specularColor,vec3(material.specularF90),iceB*(1.-material.roughness))*iceOpen*.8;
        reflectedLight.indirectDiffuse += material.diffuseColor*mix(polarSea(-.5),vec3(.34,.60,.52),smoothstep(-.7,.9,iceN.y))*iceOpen;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = polarLoss(outgoingLight,cameraPosition,iceAt);\n#include <opaque_fragment>');
  };
  return material;
}

// The alloy and shell maps are shared with the other observatory. Recording
// adds the fine satin grain, polishing traces and individual nacre tablets.
async function instrumentSkins() {
  const [bronze,nacre,satin,polish,tablets]=await Promise.all([
    picture('stuff-bronze-kind'), picture('stuff-nacre-kind'),
    masterTexture('satin-metal'), masterTexture('optical-polish'), masterTexture('shell-tablets'),
  ]);
  return { bronzeSkin:{value:bronze}, shellSkin:{value:nacre}, satin:{value:satin}, polish:{value:polish}, tablets:{value:tablets} };
}

/** Frost settles on the metal from above, thickest near the ice, and its needles hold on to every edge. */
const frosted = (metal, ice, skins) => chill(new T.MeshStandardMaterial(), {
  uniforms:{ ...skins, deepMetal:{ value:metal }, deepIce:{ value:ice } }, declareVertex:laid.declareVertex, vertex:laid.vertex(),
  declare:'uniform sampler2D deepMetal, deepIce, bronzeSkin, satin;\n' + laid.declare + finishFor('bronze') + organic,
  surface:`
    { vec3 w = laidWeight(); vec4 fine = laidRelief(deepMetal,1.1,w), wide = laidRelief(deepMetal,.27,w), needles = laidRelief(deepIce,.55,w), crystals = laidRelief(deepIce,1.9,w);
      vec3 up = inverseTransformDirection(normal,viewMatrix); bool lamp = laidTint.r > .97;
      float rime = lamp ? 0. : smoothstep(.50,.86,up.y*.42+.34*needles.a+.30*wide.a+.22*smoothstep(-7.,-1.,iceAt.y)+.18*laidSurface.y);
      float gilt = smoothstep(.26,.52,laidTint.r-laidTint.b);
      // Raised gold edges stay burnished. Patina remains in the sheltered grooves.
      // Laid relief follows the casting. The salt grows across it in the
      // water, so even identical crimps on different petals age differently.
      vec3 oxide = grownOn(bronzeSkin,iceAt*1.89).rgb;
      float pocket = 1.-clamp(laidSurface.x,0.,1.);
      float tarnish = smoothstep(.29,.84,.34*wide.a+.22*fine.a+.72*oxide.g+.48*pocket);
      rime *= 1.-.82*gilt;
      vec3 alloy = mix(laidTint,laidTint*vec3(.94,.70,.52),gilt);
      alloy = mix(alloy,vec3(.015,.118,.102)*(.41+oxide.b),.82*tarnish);
      diffuseColor.rgb = mix(alloy*(.50+.39*wide.a+.61*oxide.b),vec3(.60,.72,.72)*(.7+.5*crystals.a),rime);
      metalnessFactor = laidSurface.z*.91*(1.-rime)*(1.-.71*tarnish);
      roughnessFactor = clamp(mix(laidSurface.w+.17*(oxide.r-.5)+.19*tarnish,.72,rime),.17,.92);
      iceOpen = mix(1.,laidSurface.x,.80);
      ${engrave(`
      vec4 brush = grownOn(satin,iceAt*2.8);
      float worked = (1.-rime)*metalnessFactor;
      roughnessFactor += .22*(brush.b-.51)*worked;
      diffuseColor.rgb *= 1.+.91*(brush.a-.50)*worked;
      normal = raisedBy(normal,-vViewPosition,.00034*brush.a,worked);
      `)}
      // Gold ribs take a warm reflection from the lights set into the housing.
      totalEmissiveRadiance = alloy*vec3(.09,.13,.15)*(1.-rime)*iceOpen;
      vec3 viewDir=normalize(cameraPosition-iceAt), bounce=reflect(-viewDir,up);
      float brushed=clamp(.22+.45*fine.a+.16*wide.a+.53*oxide.b,0.,1.);
      float plate=gilt*(.09+.91*iceOpen)*(1.-.76*tarnish);
      float gleam=pow(max(0.,dot(bounce,normalize(vec3(-.45,.27,.85)))),12.);
      float lightSide=.51+.49*up.y;
      totalEmissiveRadiance += vec3(.61,.186,.021)*plate*(.16+.74*lightSide+.84*gleam)*brushed;
      totalEmissiveRadiance += vec3(.072,.129,.165)*(1.-gilt)*max(.0,bounce.y)*brushed*iceOpen;
      vec3 toLamp = normalize(vec3(0.,-3.9,0.)-iceAt);
      float glint = pow(saturate(dot(up,normalize(toLamp+viewDir))),24.);
      totalEmissiveRadiance += polarLamp*(.18+1.6*gilt)*glint*iceOpen*(1.-tarnish);
      float band = abs(iceAt.y+3.23);
      totalEmissiveRadiance += polarLamp*(.12+1.6*exp(-band*42.))*exp(-band*5.);
      // A broad band of ice light bends around the cooler shoulders.
      float ridge=exp(-12.*abs(bounce.y-.32));
      totalEmissiveRadiance+=vec3(.20,.46,.61)*ridge*brushed*(1.-rime)*iceOpen;
      normal = laidOn(normal,mix(fine.xyz*.9+wide.xyz*.4,(needles.xyz+crystals.xyz)*.9,rime));
      ${finish('bronze','laidAt','metalnessFactor')}
      vec3 footprint=fwidth(normalize(laidN));
      roughnessFactor=pow(min(1.,pow(roughnessFactor,4.)+min(.014,.025*dot(footprint,footprint))),.25);
      if (laidSurface.z < .01 && !lamp) { iceOpen = .45+.55*iceOpen; float edge = 1.-abs(dot(normal,normalize(vViewPosition))); totalEmissiveRadiance = vec3(.30,.56,.46)*(.16+.75*edge*edge)*(.55+.45*up.y+.35*abs(up.x)); }
      if (lamp) { totalEmissiveRadiance = polarLamp*(2.+4.*pow(saturate(dot(normal,normalize(vViewPosition))),1.5)); diffuseColor.rgb = vec3(.02); } }`,
});

const chamberVertex = /* glsl */`
  varying vec3 at, n;
  void main() {
    vec4 p = modelMatrix*vec4(position,1.);
    at = p.xyz;
    n = normal;
    gl_Position = projectionMatrix*viewMatrix*p;
  }`;

/** The opaque lower housing carries the six warm lights in the cradle. */
function pressureHull(optics) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:optics,
    vertexShader:chamberVertex,
    fragmentShader:`
      uniform sampler2D metal, shellSkin, tablets, iceMap;
      varying vec3 at, n; ${polarWater}
      ${organic}
      ${reflectedHarp}
      // Follow the two curling ribs of the cast cradle (polar_cradle.py).
      // A dark groove beds the metal in the shell, with a fluted inlay in between.
      vec3 shellInlay(vec3 base, float azimuth, float grain) {
        float angle = abs(mod(azimuth+.523599,1.047198)-.523599);
        float arc = asin(clamp((${(LEVEL+.04).toFixed(2)}-at.y)/1.93,0.,1.));
        float spread = sin(arc*2.513274);
        float outer = .04+.42*spread, inner = .055+.29*spread;
        float radius = length(at.xz);
        float edge = min(abs(outer-angle),abs(inner-angle))*radius;
        float cover = smoothstep(0.,.14,arc)*(1.-smoothstep(1.18,1.28,arc));
        float groove = exp(-26.*edge)*cover;
        float inset = smoothstep(.007,.035,min(outer-angle,angle-inner))*cover;
        float line = 103.*arc+angle*17.;
        float tool = cos(line)*(1.-smoothstep(.9,3.14,fwidth(line)));
        vec3 enamel = vec3(.009,.124,.131)*(.29+.86*grain+.34*tool);
        vec3 lip = polarLamp*exp(-82.*abs(edge-.042))*(.12+.29*grain);
        base = mix(base,base*.48+enamel+lip,inset)*(1.-.83*groove);
        // A fluted leaf of blue enamel sits between the twin gold scrolls.
        // Its two bevels take the light at different angles.
        float depth=(arc-.78)*3.3;
        float leaf=length(vec2(angle*(8.1+2.2*depth),depth));
        float sampleWidth=fwidth(leaf);
        float clear=1.-smoothstep(.082,.34,sampleWidth);
        float edgeWidth=.034+.31*sampleWidth;
        float seal=exp(-pow(abs(leaf-.95)/edgeWidth,2.))+.61*exp(-pow(abs(leaf-.78)/edgeWidth,2.));
        float grating=cos(58.*leaf+1.2*depth)*(1.-smoothstep(.018,.060,sampleWidth));
        float pearl=exp(-3.6*leaf*leaf);
        vec3 glaze=vec3(.012,.121,.165)*(.29+.51*grain+.24*grating+1.74*pearl);
        base=mix(base,.51*base+glaze,clear*(1.-smoothstep(.94,1.1,leaf)));
        return base+vec3(.51,.226,.046)*clear*seal*(.41+.48*grain);
      }
      void main() {
        vec3 finish = texture2D(metal,at.xy*.36+at.z*vec2(.22,-.17)).rgb;
        vec3 brushed = texture2D(metal,vec2(at.x-at.z,at.y)*vec2(.63,3.16)).rgb;
        vec3 shell = grownOn(shellSkin,at*.74).rgb;
        float flake=shell.b;
        vec2 polish = finish.rg-.5+.33*(brushed.rg-.5);
        ${engrave(`
        vec4 mica=grownOn(tablets,at*1.46);
        flake=mix(mica.b,mica.a,.38);
        polish+=.18*(mica.rg-.5);
        `)}
        vec3 d = normalize(at-cameraPosition), m = normalize(n+.13*vec3(polish,polish.y));
        m *= -sign(dot(m,d));
        float c = clamp(-dot(m,d),0.,1.), back = .04+.96*pow(1.-c,4.);
        vec3 h = normalize(polarSun-d), sum = polarSky(reflect(d,m))*back+vec3(1.6,2.2,1.9)*(pow(max(0.,dot(m,h)),700.)*4.+pow(max(0.,dot(m,h)),50.)*.05);
        sum += vec3(.05,.13,.12)*pow(1.-c,2.);
        vec3 g = normalize(-polarFall-d); sum += polarGold*polarBeam(at)*(.10+5.*pow(max(0.,dot(m,g)),220.)+.9*pow(1.-c,3.));
        // Each of the six lamp sockets leaves a tapered amber reflection below the seal.
        float depth = max(0., ${LEVEL.toFixed(2)}-at.y);
        float bearing = dot(at.xz,at.xz)<1.e-8 ? 0. : atan(at.z,at.x)+.80;
        // The old shell was built up in layers under the cobalt glaze.
        // Growth fronts undulate around the bowl and catch light differently
        // as the eye moves. Fine contours vanish before a pixel spans a cycle.
        float layer=depth*29.+sin(6.*bearing+.76*depth)*2.1+6.2*shell.g+1.9*finish.b+1.3*flake;
        float crest=cos(layer)*(1.-smoothstep(.8,3.05,fwidth(layer)));
        float film=.5+.5*clamp(.38*crest+1.84*(shell.g-.4)+.84*(flake-.45),-1.,1.);
        vec3 cobalt=mix(vec3(.004,.013,.072),vec3(.015,.119,.132),film);
        vec3 colourShift=.78+.22*cos(vec3(4.8,7.1,9.2)*(c+shell.g*.44+flake*.17));
        sum+=cobalt*colourShift*(.32+.85*flake+.24*brushed.b);
        vec3 ray=reflect(d,m);
        vec2 roof=at.xz-ray.xz*at.y/max(.17,ray.y);
        float ice=texture2D(iceMap,roof*.092).b;
        sum+=smoothstep(.11,.78,ray.y)*(.021+.09*back)*polarSky(ray)*(.36+1.7*ice);
        sum+=reflectedHarp(at,ray)*(.026+.097*back);
        float along = bearing+.028*polish.x;
        float source = polarLobe(3.*along);
        // Each lamp reflects the bezel as a narrow caustic inside its broader pool.
        float arc = along+.015*finish.b+.022*sin(8.*depth);
        float caustic = pow(polarLobe(3.*arc),152.);
        sum += polarLamp*exp(-depth*3.)*(.045+pow(source,20.)*.41+caustic*(.44+.68*finish.b));
        sum += vec3(.035,.24,.29)*(.15+.55*pow(source,5.))*exp(-depth*1.3);
        sum += vec3(.016,.094,.11)*brushed.b*finish.b*(.47+.8*source);
        sum *= .745+.26*brushed.b+.29*flake;
        sum = shellInlay(sum,bearing,mix(brushed.b,flake,.56));
        sum *= 1.-.52*exp(-depth*10.);
        gl_FragColor = vec4(polarLoss(sum+vec3(.0008,.0035,.0055),cameraPosition,at),1.);
      }`,
  });
}

/** Sapphire pressure window. The inner and outer edges of the glass catch separate bands of light. */
function sapphire(optics, operator) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ ...optics, ...operator },
    vertexShader:chamberVertex,
    fragmentShader:`
      ${inGlass}
      varying vec3 at, n;
      uniform float outerRadius, support, wall;
      uniform sampler2D iceMap, polish;
      ${polarWater}
      ${reflectedHarp}
      float ribsAt(vec2 p) {
        if (dot(p,p) < .0001) return 0.;
        return polarLobe(3.*(atan(p.y,p.x)+.80));
      }
      void main() {
        vec3 eye = normalize(cameraPosition-at), m = normalize(n);
        float cosI = clamp(dot(m,eye),0.,1.);
        float fresnel = wetReflection(cosI,1.76,0.);
        vec3 reflected = reflect(-eye,m);
        float seal = exp(-17.*abs(at.y-(${SEAL_Y.toFixed(2)})));
        float haze = texture2D(iceMap,at.xz*.74+at.y*.13).b;
        ${engrave(`
        // The polished outer wall throws a second, weaker glint. Keep
        // the transmitted rays and the reflected operator in registration.
        vec4 cut=texture2D(polish,at.xz*1.15+at.y*vec2(.39,.27));
        vec3 rubbed=normalize(m+.044*vec3(cut.r-.5,cut.a-.54,cut.g-.5));
        reflected=reflect(-eye,rubbed);
        haze+=.96*(cut.a-.54)+cut.b;
        `)}
        // Seen through water, the sapphire has a low normal reflectance. At a
        // grazing angle it picks up the ice shelf and the crack in the ceiling.
        float glint = max(0.,dot(reflected,-polarFall));
        vec2 roof = at.xz-reflected.xz*at.y/max(.16,reflected.y);
        float ice = texture2D(iceMap,roof*.092).b;
        float drift = smoothstep(.23,.66,reflected.y);
        vec3 sky = polarSky(reflected)*mix(1.,.25+1.95*ice,drift);
        sky += polarGold*(polarNow+.5*polarBeam(at))*(3.*pow(glint,14.)+152.*pow(glint,490.));
        sky += vec3(.75,.96,1.)*(29.*pow(max(0.,dot(reflected,polarSun)),300.));
        // The curved window reflects the six gold-bound ribs through the ice light.
        vec3 ray = at+5.*reflected;
        float ribs = ribsAt(ray.xz);
        float lit = smoothstep(.07,.76,reflected.y)*smoothstep(.15,1.,length(ray.xz));
        sky += lit*(vec3(.76,1.,1.25)*pow(ribs,146.)*1.68+polarGold*pow(ribs,32.)*.52);
        sky += reflectedHarp(at,reflected);
        // Absorption increases where a ray misses the backing and passes
        // through the full depth of the solution. The cut edge scatters ice light.
        float chord = outerRadius*cosI;
        float inner = sqrt(max(0.,chord*chord-wall*(2.*outerRadius-wall)));
        float glass = chord-inner;
        float b2 = (outerRadius*outerRadius-chord*chord)*pow(1.333/1.45,2.);
        float path = sqrt(max(0.,pow(outerRadius-wall,2.)-b2))-sqrt(max(0.,support*support-b2));
        float pass = exp(-1.05*path-1.84*glass)*(1.-fresnel);
        vec3 medium = vec3(.001,.013,.052)+vec3(.6,2.84,4.)*glass*glass*(.68+.62*drift);
        // Subtle colour separation at the second sapphire interface.
        vec3 coating=.5+.5*cos(vec3(6.3,8.5,10.7)*cosI+glass*17.);
        medium+=vec3(.034,.085,.19)*coating*glass;
        medium+=vec3(.043,.148,.201)*haze*(.16+.93*seal+glass);
        sky+=vec3(.39,.72,1.)*pow(max(dot(normalize(reflected+.046*m),-polarFall),0.),81.)*.93;
        vec4 swimmer = reflectionOfOperator(at,m,.007);
        sky=sky*(1.-swimmer.a)+swimmer.rgb;
        vec3 colour = medium*(1.-pass-fresnel)+sky*fresnel;
        colour += polarLamp*seal*(.30+.56*pow(ribsAt(at.xz),34.));
        float opacity = max(.001,1.-pass);
        gl_FragColor = vec4(polarLoss(colour/opacity,cameraPosition,at)*opacity,opacity);
      }`,
  });
}

// One slow readout crosses the array from the swimmer's side. The lenses,
// the ceramic under them and the wash of light on the glass share one clock.
const sensorLight = /* glsl */`
  uniform float seconds;
  float readout(vec3 centre) {
    float arrival = 3.64+.79*(centre.x-centre.z)+.94*(centre.y+6.8);
    float t = seconds-arrival;
    return exp(-t*t*(t<0. ? 6. : 1.8));
  }
`;

/** The sensor support and its fittings sit behind two concentric interfaces.
 * Trace a ray to the depth of the vertex, then offset its projection by the miss.
 * The glass-to-fluid rays remain below the critical angle over the entire array. */
const sensorOptics = /* glsl */`
  ${sensorLight}
  uniform float outerRadius, wall, centreY;
  varying vec3 at, n;
  varying float response;
  void projectOptics(vec4 point, vec3 outward) {
    at = point.xyz;
    n = normalize(outward);
    vec3 p = at-vec3(0.,centreY,0.);
    vec3 eye = normalize(cameraPosition-at);
    vec3 transverse = p-eye*dot(p,eye);
    float height = sqrt(max(0.,outerRadius*outerRadius-dot(transverse,transverse)));
    vec3 entry = transverse+height*eye;
    vec3 glass = refract(-eye,entry/outerRadius,1.333/1.76);
    float inward = -dot(glass,entry);
    float lengthInGlass = inward-sqrt(max(0.,inward*inward-wall*(2.*outerRadius-wall)));
    vec3 exitPoint = entry+glass*lengthInGlass;
    vec3 fluid = refract(glass,normalize(exitPoint),1.76/1.45);
    float travel = dot(exitPoint-p,eye)/max(.1,-dot(fluid,eye));
    vec3 miss = exitPoint+fluid*travel-p;
    gl_Position = projectionMatrix*viewMatrix*vec4(at-miss,1.);
  }`;

/** Burnished brass catches a narrow glint along the cut edge and a wider blue reflection from the ice. */
const sensorMetal = /* glsl */`
  uniform sampler2D metal, bronzeSkin;
  varying vec3 at, n;
  varying float response;
  const vec3 phosphor = vec3(.025,.82,1.34);
  ${polarWater}
  vec3 alloy(vec3 reflection, float polish) {
    vec2 tool=at.xy*1.73+at.z*vec2(.26,-.44);
    vec3 grain = texture2D(metal,tool).rgb;
    vec3 age=texture2D(bronzeSkin,tool*.88).rgb;
    vec3 ray = normalize(reflection+.085*(grain-.5));
    float shaft = pow(max(0.,dot(ray,-polarFall)),32.+polish*78.);
    float lamp = pow(max(0.,dot(ray,normalize(vec3(0.,-3.23,0.)-at))),45.);
    vec3 tint = mix(vec3(.51,.17,.038),vec3(1.,.65,.21),grain.b);
    tint=mix(tint,vec3(.051,.21,.23),.76*age.g*(1.-.6*polish));
    vec3 light = .056+polarSky(ray)*1.28+polarGold*(.3+polarNow)*shaft*4.+polarLamp*lamp*6.;
    return tint*light*(.53+.75*polish)*(.71+.64*age.b);
  }`;

/** Turn two stepped tracks into the support for the receivers. Each has a dark
 * channel between a pair of raised metal lips, all part of the same mesh. */
function sensorMount(radius, optics) {
  const profile = [];
  function station(degrees, relief = 0) {
    const a = T.MathUtils.degToRad(degrees);
    profile.push(new T.Vector2(Math.cos(a)*(radius+relief),Math.sin(a)*(radius+relief)));
  }
  [0,7,14,21,27,31,35].forEach(a => station(a));
  const lip = [[2.2,0],[1.6,.014],[1.3,.041],[.8,.046],[.54,.015],[.43,-.012]];
  for (const [centre,bed] of [[39.5,[44,48,52]],[56.5,[61,65,70]],[77,[81,85,90]]]) {
    for (const [d,h] of lip) station(centre-d,h);
    for (const [d,h] of lip.slice().reverse()) station(centre+d,h);
    for (const a of bed) station(a);
  }
  const shape = new T.LatheGeometry(profile,opticsSize(128,320));
  const finish = new T.ShaderMaterial({
    uniforms:optics,
    vertexShader:`
      ${sensorOptics}
      uniform float support;
      varying float ridge;
      varying vec3 radial;
      void main() {
        ridge = length(position)-support;
        radial = normalize(position);
        vec4 surface = modelMatrix*vec4(position,1.);
        response = readout(surface.xyz);
        projectOptics(surface, normal);
      }`,
    fragmentShader:`
      ${sensorMetal}
      varying float ridge;
      varying vec3 radial;
      void main() {
        vec3 m = normalize(n), d = normalize(at-cameraPosition);
        vec3 ray = reflect(d,m);
        float grain = texture2D(metal,at.xz*1.36).b;
        vec3 ceramic = (vec3(.001,.005,.012)+polarSky(ray)*vec3(.012,.044,.064))*(.52+.9*grain);
        float lat=asin(clamp(radial.y,0.,1.));
        float lathe=cos(lat*304.)*(1.-smoothstep(.002,.009,fwidth(lat)));
        ceramic+=vec3(.004,.022,.038)*(.58+.37*lathe)*grain;
        float sectors = atan(radial.x,radial.z+.00001)*24.;
        float notch = polarLobe(.5*sectors);
        float joint = pow(notch,7.)*(1.-smoothstep(.7,3.,fwidth(sectors)));
        float lip = smoothstep(.01,.026,ridge);
        vec3 track = alloy(ray,lip)*mix(1.,.32,joint)*(.78+.33*grain);
        vec3 colour = mix(ceramic,track,lip)+phosphor*response*(.032+.10*lip);
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  });
  return new T.Mesh(shape,finish);
}

/** Cut a socket, stepped bezel and convex lens from one profile, then aim each lens outwards. */
function receivers(radius, optics) {
  const poses = [], axis = new T.Vector3(0,1,0);
  for (const [degrees,count,size,offset] of [[31,24,.15,0],[48,18,.165,.5],[65,10,.193,0],[90,1,.29,0]]) {
    const elevation = T.MathUtils.degToRad(degrees);
    for (let i = 0; i < count; i++) {
      const angle = (i+offset)*Math.PI*2/count+.80;
      const direction = new T.Vector3().setFromSphericalCoords(1, Math.PI/2-elevation, angle);
      poses.push(pose => {
        pose.position.copy(direction).multiplyScalar(radius);
        pose.quaternion.setFromUnitVectors(axis, direction);
        pose.scale.setScalar(size);
      });
    }
  }
  // Stations run from the shadow at the foot, over a retaining ring, into
  // the gasket and across the sapphire lens. Keep one mesh for all 53 heads.
  const profile = [
    [1.10,-.15],[1.10,.015],[1.04,.075],[.95,.085],[.94,.23],
    [1,.27],[.99,.35],[.89,.45],[.83,.46],[.79,.43],[.78,.32],
    [.70,.31],[.675,.37],[.57,.48],[.42,.565],[.22,.615],[0,.635],
  ];
  if (film.ultra) {
    // Spherical cap, tangent at the optical axis. The seat stations stay
    // in place because the shader reads their indices along the profile.
    profile.length = 13;
    const radius = (.675**2+.265**2)/(2*.265);
    for (let i=1; i<=20; i++) {
      const r = .675*(1-i/20);
      profile.push([r,.635-radius+Math.sqrt(radius*radius-r*r)]);
    }
  }
  const shape = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)),opticsSize(32,96));
  const finish = new T.ShaderMaterial({
    uniforms:optics,
    vertexShader:`
      ${sensorOptics}
      varying vec2 face;
      varying float stepAlong;
      void main() {
        mat4 head = modelMatrix*instanceMatrix;
        face = position.xz;
        response = readout(head[3].xyz);
        stepAlong = uv.y*${(profile.length-1).toFixed(1)};
        projectOptics(head*vec4(position,1.),mat3(head)*normal);
      }`,
    fragmentShader:`
      ${sensorMetal}
      varying vec2 face;
      varying float stepAlong;
      void main() {
        vec3 m = normalize(n), d = normalize(at-cameraPosition);
        vec3 reflected = reflect(d,m), sky = polarSky(reflected);
        float r = length(face), angle = atan(face.x,face.y+.00001);
        // Fine cuts around the retaining ring disappear as they fall below a pixel.
        float cuts = polarLobe(6.*angle);
        float sharp = 1.-smoothstep(.06,.23,fwidth(r));
        float flutes = 1.-.72*pow(cuts,3.)*sharp;
        float lip = smoothstep(4.,5.,stepAlong)*(1.-smoothstep(8.8,9.6,stepAlong));
        float seat = smoothstep(.8,1.5,stepAlong)*(1.-smoothstep(2.,3.1,stepAlong));
        vec3 lining = vec3(.002,.009,.019)+sky*.035;
        vec3 housing = mix(lining,alloy(reflected,lip),lip*flutes+.29*seat);
        housing += response*phosphor*(.036+.18*lip);
        // The dichroic coating shifts towards violet at grazing incidence.
        // An offset reflection on the back of the lens follows the sky.
        float cosine = clamp(-dot(m,d),0.,1.);
        float edge = .077+.72*pow(1.-cosine,3.);
        float catchLight = pow(max(0.,dot(reflected,-polarSun)),9.);
        float seating = smoothstep(.32,.49,r)*(1.-smoothstep(.5,.65,r));
        vec3 coating = mix(vec3(.125,.033,.38),vec3(.015,.57,.72),cosine*cosine);
        ${engrave(`
        // Thin films reflect different wavelengths at different angles.
        float optical = sqrt(1.-.54*(1.-cosine*cosine))*(1.+r*r*.086);
        coating *= 1.+.17*cos(vec3(17.2,20.6,24.8)*optical);
        housing *= 1.+.14*lip*cos(96.*angle)*(1.-smoothstep(.008,.034,fwidth(angle)));
        `)}
        vec3 lens = vec3(.002,.012,.047)+coating*(.085+.20*seating+.63*catchLight);
        float ring=exp(-pow(abs(r-.505)/(.026+.38*fwidth(r)),2.))*sharp;
        float iris=polarLobe(9.*angle+.91*r)*(1.-smoothstep(.032,.12,fwidth(angle)));
        lens+=coating*(.22*ring+.095*seating*iris);
        lens*=1.-.27*exp(-52.*r*r);
        float glow = response*cosine*cosine;
        lens += glow*(phosphor*(.40+1.68*seating+.47*ring)+vec3(2.15,4.2,4.7)*exp(-16.*r*r));
        lens += sky*edge+vec3(.74,.97,1.)*pow(max(0.,dot(reflected,polarSun)),110.)*6.;
        lens += polarGold*polarNow*pow(max(0.,dot(reflected,-polarFall)),74.)*7.;
        vec3 colour = mix(housing,lens,smoothstep(11.,12.3,stepAlong));
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  });
  return standing(shape, finish, poses);
}

/** Fit a spherical cap inside the six tapering stays. The sensors and their backing share its centre. */
function detectionChamber(vessel, metal, iceMap, seconds, operator, bands, skins) {
  const rise = 1.36, radius = (BOWL*BOWL+rise*rise)/(2*rise), offset = radius-rise;
  const windowShape = new T.SphereGeometry(radius,opticsSize(96,256),opticsSize(32,112),0,Math.PI*2,0,Math.acos(offset/radius));
  const support = radius-.43;
  const interior = {
    ...sunlight, ...skins, seconds, metal:{ value:metal }, iceMap:{ value:iceMap },
    outerRadius:{ value:radius }, support:{ value:support }, harpBands:{ value:bands },
    centreY:{ value:SEAL_Y-offset }, wall:{ value:.048 },
  };
  const housing = new T.Mesh(vessel, pressureHull(interior));
  housing.position.y = LEVEL+.02;
  const dome = new T.Mesh(windowShape, sapphire(interior, operator));
  dome.renderOrder = 2;
  const optics = new T.Group();
  optics.position.y = interior.centreY.value;
  optics.add(sensorMount(support,interior), receivers(support,interior), dome);
  const chamber = new T.Group();
  chamber.add(housing, optics);
  return chamber;
}

/** Harps of glass: clear tubes with bright rims. Along the strings run slow points of light, each the trace of one particle on its way to the edge. */
const reading = { petal:3, string:21 };
const sway = { amplitude:.004, speed:2.1, phase:.63 };

function harpGlass(seconds, iceMap, response) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, uniforms:{ ...sunlight, seconds, iceMap:{value:iceMap}, response },
    vertexShader:`
      attribute vec4 surface; attribute vec3 section, spine;
      varying vec3 at, n, gauge, tangentAlong; varying vec4 on; varying float petal;
      uniform float seconds;
      void main() {
        vec4 p=instanceMatrix*vec4(position,1.);
        petal=float(gl_InstanceID);
        gauge=section;
        tangentAlong=mat3(instanceMatrix)*spine;
        on=surface;
        // A current can move the centre of a string a few millimetres.
        // The end points and their tangents stay fixed in their pegs.
        float bow=4.*on.x*(1.-on.x);
        if (on.y>.5) p.y+=${sway.amplitude}*bow*bow*sin(${sway.speed}*seconds-${sway.phase}*on.y+petal);
        at=p.xyz; n=mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform vec2 response;
      ${sensorLight}
      varying vec3 at, n, gauge, tangentAlong; varying vec4 on; varying float petal; ${polarWater}
      ${railGlaze}
      float lot(float x) { return fract(sin(x*127.1)*43758.5453); }
      void main() {
        vec3 d = normalize(at-cameraPosition), m = normalize(n), h = normalize(polarSun-d); float c = clamp(-dot(m,d),0.,1.), back = .05+.95*pow(1.-c,3.); bool edge = on.y < .01;
        vec3 reflected=reflect(d,m);
        // Broaden a highlight on a subpixel string as its normal turns
        // through the pixel. Keep the same integrated light in the lobe.
        vec3 slope=fwidth(m);
        float focus=1./(1.+min(6.,5.6*dot(slope,slope)));
        float sheen=focus*pow(max(0.,dot(m,h)),86.*focus);
        vec3 sum = polarSky(reflected)*(.14+.77*back)+vec3(.81,1.4,1.46)*sheen;
        // Light that the glass guides: steady and faint in the edges, single points in the strings.
        // Keep the seed integral. Subpixel changes in perspective must
        // never change which strings are carrying a pulse.
        float number = floor(on.y+.5)+floor(petal+.5)*41., pace = .10+.10*lot(number+3.), run = fract(seconds*pace+lot(number))*2.4-.7, awake = step(.45,lot(number+7.));
        float gap = (abs(on.x*2.-1.)-run)*9.;
        float point = awake*exp(-gap*gap);
        float twist=on.x*(edge?113.:78.);
        float braid=dot(normalize(on.zw),vec2(cos(twist),sin(twist)));
        float fibre=pow(clamp(abs(braid),0.,1.),8.)*(1.-smoothstep(.7,3.1,fwidth(twist)+fwidth(braid)));
        float alpha;
        if (edge) {
          glazeRail(d,m,reflected,c,back,fibre,sum,alpha);
        } else {
          vec3 amber=mix(vec3(1.,.38,.095),vec3(1.,.82,.39),c);
          sum+=amber*(.173+.115*fibre+.36*back+3.2*point)*(.44+.56*c);
          alpha=.61+.24*back;
          // The struck string carries the bright core. A softer echo
          // spreads onto its neighbours before the next finger lands.
          if (abs(petal-${reading.petal}.)<.5 && response.y>0.) {
            float rows = abs(on.y-${reading.string}.);
            float travel = length(vec2(on.x-response.x,.084*rows));
            float age = response.y;
            float envelope = smoothstep(0.,.10,age)*(1.-smoothstep(.40,.92,age));
            float wave = travel-.78*age;
            sum += envelope*(amber*8.*exp(-390.*wave*wave-3.*rows)
              + vec3(.12,1.88,2.15)*exp(-94.*wave*wave-.48*rows));
          }
        }
        // Each arch catches the nearest part of the glowing dome. As
        // the glass turns only a thin band reflects it towards the eye.
        vec2 radial = normalize(at.xz)*1.52;
        vec3 source = vec3(radial.x,-6.8,radial.y);
        vec3 toDome = source-at;
        float catchLight = pow(clamp(dot(reflected,normalize(toDome)),0.,1.),8.*focus);
        sum += vec3(.06,1.36,1.68)*readout(source)*(.14+1.38*catchLight)
          *(.55+.45*fibre)/(1.+.09*dot(toDome,toDome));
        // In the shaft the threads glitter.
        float lit = polarBeam(at); vec3 g = normalize(-polarFall-d); sum += polarGold*lit*(edge ? 1.8*(.25+pow(max(0.,dot(m,g)),30.)*8.) : 2.4+9.*pow(max(0.,dot(m,g)),12.)*(.5+.5*sin(on.x*60.+number*5.)));
        gl_FragColor = vec4(sum*exp(-distance(cameraPosition,at)*vec3(.050,.019,.016)),alpha);
      }`,
  });
}

/** Air under the ice: flat pools like quicksilver, bright at the rim where they mirror the ice, dark in the middle where they mirror the deep. */
function airPools(air, map) {
  const material = new T.ShaderMaterial({
    uniforms:{ ...sunlight, map:{ value:map } },
    vertexShader:`
      attribute float clear;
      varying vec3 at, n; varying float sun, lip;
      void main() {
        vec3 cap = position;
        float orientation = instanceMatrix[3].x+instanceMatrix[3].z;
        cap.xz *= 1.+.044*sin(5.2*position.x+orientation)*cos(6.4*position.z-orientation);
        vec4 p = modelMatrix*instanceMatrix*vec4(cap,1.);
        at = p.xyz; sun = clear; lip = abs(cap.y);
        n = normalize(transpose(inverse(mat3(instanceMatrix)))*normal);
        gl_Position = projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 at, n; varying float sun, lip;
      uniform sampler2D map;
      ${polarWater}
      void main() {
        vec3 ripple = texture2D(map,at.xz*.48).rgb-.5;
        vec3 d = normalize(at-cameraPosition), m = normalize(n+.27*ripple);
        vec3 ray = reflect(d,m), pass = refract(d,m,1.333);
        // Above the critical angle for air the pool mirrors the deep.
        float facing = clamp(abs(dot(m,d)),0.,1.);
        float view = smoothstep(.63,.74,facing);
        vec3 crystal = texture2D(map,(at.xz+.056*pass.xz*view)*.19).rgb;
        vec3 ice = vec3(.31,.71,.99)*(.13+.76*sun)*(.65+.68*crystal.b);
        vec3 pool = mix(polarSky(ray)*vec3(.70,.83,.98),ice,.35+.59*view);
        float edge = 1.-smoothstep(.03,.19+.45*fwidth(lip),abs(lip-.32));
        float crescent = .27+1.23*max(0.,dot(m,normalize(vec3(.28,-.56,.79))));
        pool += vec3(.31,.62,.73)*edge*crescent*(.60+sun);
        float r = distance(at,polarCrack);
        pool += polarNow*polarGold*exp(-r*r/24.)*(.39+view*.56);
        pool += vec3(.53,.74,.84)*(.29*pow(1.-facing,3.)+pow(clamp(dot(ray,polarSun),0.,1.),54.));
        gl_FragColor = vec4(polarLoss(pool,cameraPosition,at),1.);
      }`,
  });
  const shape = new T.SphereGeometry(1,opticsSize(16,52),opticsSize(7,20));
  shape.setAttribute('clear',new T.InstancedBufferAttribute(Float32Array.from(air,q=>q.sun),1));
  const down = new T.Vector3(0,-1,0);
  return standing(shape,material,air.map(({ at,out,r },i)=>pose=>{
    pose.position.copy(at).addScaledVector(out,-.042*r);
    pose.quaternion.setFromUnitVectors(down,out);
    pose.rotateY(i);
    pose.scale.set(r*(.63+.11*Math.sin(i*2.1)),r*(.21-.14*r),r*(.55+.14*Math.cos(i*1.7)));
  }));
}

/** The sun comes through a crooked seam, so its shaft is a bundle of strands, thin and wide, none quite like the other. BEFORE: those that hang nearer to us than the threads. */
const strands = [[-1.5, .9, .8, .13], [-.95, .5, 1.5, .10], [-.45, .1, .55, .22], [-.1, .2, 1.9, .10], [.25, -.3, .45, .24], [.7, -.2, 1.1, .13], [1.2, -.7, .5, .15], [1.9, -.9, 1.3, .06]];
const strand = ([x, z, wide, strength], i) => ({ at:[-6.75 + x, -.12, 2.42 + z], to:[7.2 + x*1.7 + .5*Math.sin(i*2.3), -15 - .8*(i % 3), -2.6 + z*1.7], wide:wide*1.7, strength:strength*3., colour:[1, .57 + .012*i, .33] });
const sunShafts = before => shafts(strands.filter((_,i)=>(i%3===1)===before).map(strand), { loss:[.03,.017,.021] });

/** Small crystals drift down through the cool shadow. A concentrated
 * cloud catches the sun below the lead, where the new ice is thinnest. */
function motes(seconds) {
  const random = sequence(63), sunlit = 2600, open = sunlit+opticsSize(3900,12200);
  const many = open+opticsSize(420,1120);
  const place = new Float32Array(3*many), size = { value:1080 };
  for (let i=0;i<sunlit;i++) {
    const t = 17*random(), a = 6.283*random(), r = (1.5+.05*t)*Math.sqrt(random());
    place.set([-6.4+.664*t+.7*r*Math.cos(a),-.5-.709*t+.55*r*Math.cos(a),2.3-.2375*t+r*Math.sin(a)],3*i);
  }
  for (let i=sunlit;i<open;i++) {
    place.set([11.-41.*random(),-1.-21.*random(),11.-39.*random()],3*i);
  }
  // A slow fall of fine crystals below the narrow break in the shelf.
  for (let i=open;i<many;i++) place.set([random()-.5,random(),random()-.5],3*i);
  const shape = new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(place,3));
  const cloud = new T.Points(shape,new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ ...sunlight, seconds, size },
    vertexShader:`
      uniform float seconds, size;
      varying vec3 light;
      ${polarWater}
      void main() {
        float own = fract(position.x*91.7+position.z*37.3);
        bool crystal = gl_VertexID>=${open};
        vec3 p = crystal ? lead+downLight*position.y*16.+vec3(position.x,0.,position.z)*4.5 : position;
        p += vec3(.10*sin(seconds*.21+own*40.),-.05*seconds*(.3+own),.08*cos(seconds*.17+own*60.));
        vec4 v = viewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*v;
        float path = max(.1,-v.z);
        bool cold = gl_VertexID>=${sunlit};
        float radius = crystal ? .006+.014*own*own : cold ? .003+.011*own*own : .007+.016*own*own;
        float wide = radius*projectionMatrix[1][1]*size/path;
        // Subpixel flakes spread their energy over a softly filtered area.
        gl_PointSize = max(2.7,wide);
        float shine = .5+.5*sin(seconds*(.5+own)+own*90.);
        float exposure = min(1.,wide*wide/7.29)*smoothstep(1.6,4.1,path);
        light = vec3(1.,.72,.48)*polarBeam(p)*(.18+1.17*pow(clamp(shine,0.,1.),6.));
        if (cold) {
          vec3 glint = mix(vec3(.37,1.,.94),vec3(1.37,.84,.41),own*own)*skylight(p)*(.22+4.*shine*shine*shine);
          light += (vec3(.26,.72,1.)*(.048+.24*own*own)*(.36+.64*shine)+glint)*exp(-.03*path);
        }
        light *= exposure;
      }`,
    fragmentShader:`
      varying vec3 light;
      void main() {
        vec2 q = gl_PointCoord*2.-1.;
        float area = max(0.,1.-dot(q,q));
        gl_FragColor = vec4(light*area*area*area,1.);
      }`,
  }));
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  cloud.onBeforeRender = renderer => { size.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return cloud;
}

function openWater() {
  const mesh = new T.Mesh(new T.SphereGeometry(140, 32, 24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{ ...sunlight },
    vertexShader:'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); }',
    fragmentShader:`
      varying vec3 d;
      ${polarWater}
      ${polarMist}
      void main() {
        vec3 view = normalize(d);
        gl_FragColor = vec4(polarSea(view.y)+mist(view,140.),1.);
      }`,
  }));
  mesh.frustumCulled = false;
  // Let the opaque geometry reject hidden fragments of distant water.
  mesh.renderOrder = 5;
  return mesh;
}

// The astronomer checks one fibre at three points as the sensor dome wakes.
// Measure its actual swept cross sections at the selected detail level.
// The current bends the vertices, so interpolate the bend at the two
// adjacent rings in exactly the same way the rendered tube does.
function feelString(harps, response, spill) {
  const petal = new T.Matrix4(), ring = new T.Vector3(), stations = [];
  harps.getMatrixAt(reading.petal,petal);
  const { position,surface,section } = harps.geometry.attributes;
  for (let i=0;i<position.count;i++) {
    if (surface.getY(i)!==reading.string) continue;
    const t = surface.getX(i);
    if (t!==stations.at(-1)?.t) {
      const bow = 4*t*(1-t);
      stations.push({ t,centre:new T.Vector3(),count:0,bend:sway.amplitude*bow*bow,r:section.getY(i) });
    }
    const row = stations.at(-1);
    row.centre.add(ring.fromBufferAttribute(position,i));
    row.count++;
  }
  for (const row of stations) row.centre.divideScalar(row.count).applyMatrix4(petal);
  function contact(digit, at, t, radius) {
    const index = stations.findIndex(row=>row.t>=t);
    const a = stations[index-1], b = stations[index], f = (t-a.t)/(b.t-a.t);
    return { digit,at,t,radius, fibre:a.r, point:a.centre.clone().lerp(b.centre,f),
      bend:T.MathUtils.lerp(a.bend,b.bend,f), target:new T.Vector3() };
  }
  // Support radii towards the glass, measured on the posed fingertip
  // meshes in the builder's own metres. Each digit lifts clear before
  // its neighbour takes over. The outer pair steady the hand.
  // Reach past the near rail so each fingertip reads in the open span.
  const taps = [contact(2,1.94,.454,.00715),contact(1,2.91,.497,.00599),contact(3,3.92,.429,.00724)];
  const rests = [[.137,-.022,.119],[.077,-.04,.061],[.015,-.02,.050],
    [-.025,.019,.055],[-.083,.035,.093],[-.146,.019,.114]];
  const pads = rests.map(()=>new T.Vector3()), centre = new T.Vector3(), home = new T.Vector3();
  const towardPalm = new T.Vector3(.527,.133,.839).normalize(), inverse = new T.Matrix4();
  const rise = T.MathUtils.smoothstep;
  return (root,seconds)=>{
    // Settle upstream of the glass and peel away on the same side.
    const arrive = 1-rise(seconds,.08,1.83), leave = rise(seconds,4.81,7.65);
    root.position.set(-3.514-.18*arrive+.128*leave+.024*Math.sin(seconds*1.22),
      -6.288-.041*arrive-.092*leave+.016*Math.sin(seconds*1.68),
      5.005+.32*arrive+.235*leave+.018*Math.cos(seconds*1.18));
    root.updateMatrix();
    inverse.copy(root.matrix).invert();
    const wave = Math.sin(sway.speed*seconds-sway.phase*reading.string+reading.petal);
    for (const {point,target,bend,fibre,radius} of taps) {
      target.copy(point);
      target.y += bend*wave;
      target.applyMatrix4(inverse);
      // The rig solves a right hand, then mirrors it to the left.
      target.x = -target.x;
      target.addScaledVector(towardPalm,fibre/root.scale.x+radius);
    }
    home.set(.405,-.22,-.983).lerp(taps[0].target,(1-arrive)*(1-leave));
    home.z += .145*leave;
    centre.set(-.004,.065,.236).add(home);
    pads.forEach((p,i)=>{
      p.fromArray(rests[i]).add(home);
      p.z += .010*Math.sin(2.3*seconds+i*1.4);
      if (i===0 || i===5) {
        const side = i===0 ? 1 : -1;
        const brace = rise(seconds,1.45,1.9)*(1-rise(seconds,4.12,4.8));
        const lean = brace*(.5+.5*side*Math.cos((seconds-1.94)*Math.PI));
        p.x += side*(.011*brace-.040*lean);
        p.y -= .018*lean;
        p.z += .026*lean;
      }
    });
    response.value.set(0,-1);
    spill.intensity = 0;
    for (const { digit,at,t,target,point,bend } of taps) {
      const age = seconds-at;
      pads[digit].lerp(target,rise(age,-.45,0)*(1-rise(age,.20,.77)));
      if (age<0) continue;
      response.value.set(t,age);
      spill.position.copy(point);
      spill.position.y += bend*wave;
      spill.intensity = .085*rise(age,0,.10)*(1-rise(age,.15,.56));
    }
    return { centre,pads };
  };
}

/** The visiting astronomer checks the harp while a polar colleague passes behind. */
function tribe(harps,response) {
  const spill = new T.PointLight(0xffce74,0,.45);
  const touch = feelString(harps,response,spill);
  const group = new T.Group();
  group.add(spill);
  const astronomer = createSwimmer({ marked:true, seed:0, braced:true });
  const second = createSwimmer({ seed:29, schoolSize:1 });
  second.mesh.setMatrixAt(0, new T.Matrix4());
  for (const swimmer of [astronomer, second]) {
    for (const piece of swimmer.root.children) {
      if (piece.material.isMeshStandardMaterial) chill(piece.material, { flesh:piece===swimmer.mesh });
    }
    swimmer.root.scale.setScalar(1.25);
    swimmer.mesh.frustumCulled = false;
    group.add(swimmer.root);
  }
  return { group, astronomer, swim(seconds, dome) {
    astronomer.root.rotation.set(.30, -.42, -.62);
    const steady = T.MathUtils.smoothstep(seconds,.2,1.72)*(1-T.MathUtils.smoothstep(seconds,4.12,5.5));
    astronomer.swim(seconds, { energy:.7, glide:.35+.35*steady, bank:.25, right:.265,
      touch:touch(astronomer.root,seconds), ...signal(seconds, .55, 2, 1.14, 5.2) });
    play('ice', 'colleague', astronomer, seconds, { dome });
    second.root.position.set(-13 + .75*seconds, -6.8, -9);
    second.root.rotation.set(.05, -1.7, .1);
    const answer = signal(seconds, 3.1, 2, 1.25, 4.3);
    second.say(0, answer.speak, answer.tone);
    second.swim(seconds + 9, { energy:.8, phraseTime:answer.phraseTime });
  } };
}

/** Halos sit on the six socket centres cast into the cradle by polar_cradle.py. */
function cradleLight() {
  const lamps = Array.from({ length:6 }, (_, k) => {
    const a = k*Math.PI/3+.80;
    return { at:[2.044*Math.cos(a), LEVEL+.111, -2.044*Math.sin(a)], size:.92, strength:2.3 };
  });
  lamps.push({ at:[0,-3.23,0], size:1.2, strength:3.5 });
  return halos(lamps, { colour:[1,.42,.07] });
}

export async function createIce(rest, operator) {
  const [ice, roof, relief, metal, skins] = await Promise.all([model('deep-ice'), ground('deep-ceiling', rest), picture('deep-ice'), picture('deep-metal'), instrumentSkins()]);
  const root = new T.Group(), light = sunShafts(false), front = sunShafts(true);
  const six = Array.from({ length:6 }, (_, k) => pose => { pose.rotation.y = k*Math.PI/3 + .80; });
  const {glass,fittings,casting,bands}=await harpShapes(ice.harps,ice.flower,LEVEL,rest);
  const response = { value:new T.Vector2(0,-1) };
  const harps = standing(glass, harpGlass(light.seconds, relief, response), six);
  const people = tribe(harps,response);
  const pools = airPools(airPockets(ice.about.air,roof),relief), bronze = frosted(metal, relief, skins);
  const frost = await brinicles(ice,underIce(roof),rest);
  const fractures = await iceFissures(rest);
  harps.renderOrder = 3;
  root.add(standing(fittings,bronze,six));
  const chamber = detectionChamber(ice.vessel, metal, relief, light.seconds, operator, bands, skins);
  root.add(openWater(), new T.Mesh(roof.shape, iceSkin(relief,fractures)), new T.Mesh(frost,iceSkin(relief,fractures,true)),
    standing(casting, bronze, six), standing(ice.cradle, bronze, six), cradleLight(), harps, chamber, pools,
    people.group, light.mesh, front.mesh, motes(light.seconds));
  const dome = new T.Vector3();
  // The strands behind the threads are drawn before them.
  light.mesh.renderOrder = 1;
  return { root, focus:camera=>eyeDistance(camera, people.astronomer), refine(fineness) {
    roof.coarse(fineness < 2);
    pools.count = Math.round(pools.instanceMatrix.count*[.35, .6, 1][fineness]);
  }, update(seconds) {
    light.seconds.value = front.seconds.value = seconds;
    light.power.value = front.power.value = sunlight.polarNow.value = .30 + .70*T.MathUtils.smoothstep(seconds, .4, 4.2);
    people.swim(seconds, chamber.localToWorld(dome.set(0, LEVEL, 0)));
  } };
}
