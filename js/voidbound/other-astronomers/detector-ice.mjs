// The second observatory. It hangs under the ice of the pole, in daylight that has come through metres of ice: white where the ice is thin, green where it is thick, dark under drifts of snow.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { inGlass } from './recording-mirror.mjs';
import { model, picture } from './assets.mjs';
import { ground } from './detector-ground.mjs';
import { laid } from './detector-light.mjs';
import { createSwimmer, signal } from './swimmer.mjs';
import { sequence } from './sea.mjs';
import { halos, shafts } from './detector-water.mjs';
import { standing } from './detector-array.mjs';

/** How strongly the sun comes through. It grows while we look. */
const sunlight = { polarNow:{ value:1 } };

/** The lower shell and cast collar share the dimensions in tools/models/deep-ice.py. */
const LEVEL = -7.6, BOWL = 1.95, SEAL_Y = LEVEL+.24;

/** GLSL: what one sees when one looks through this water in a direction, and what it leaves of a colour. */
const polarWater = /* glsl */`
  vec3 polarSea(float up) {
    vec3 level = vec3(.0018,.027,.104);
    return up > 0. ? mix(level,vec3(.019,.226,.264),smoothstep(0.,.6,up)) : mix(level,vec3(.0009,.0032,.023),smoothstep(0.,.75,-up));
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
  // One low shaft of sunlight comes through the seam and falls across the flower onto the detector.
  uniform float polarNow; const vec3 polarCrack = vec3(-6.4,-.5,2.3), polarFall = vec3(.6640,-.7090,-.2375), polarGold = vec3(1.,.60,.36);
  float polarBeam(vec3 p) {
    vec3 q = p-polarCrack; float t = dot(q,polarFall), d = length(q-polarFall*t)/(1.05+.045*t);
    return polarNow*(1.-smoothstep(.25,1.,d))*smoothstep(-.6,.3,t)*exp(-max(0.,t)*.035);
  }
`;

function iceSkin(map, hanging = false) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ ...sunlight, map:{ value:map } },
    vertexShader:`
      varying vec4 s; varying vec3 at, n;
      ${hanging ? 'attribute float light; uniform sampler2D map;' : 'attribute vec4 surface;'}
      void main() {
        ${hanging ? `
        vec4 p = instanceMatrix*vec4(position,1.); at = p.xyz; vec3 k = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); n = normalize(mat3(instanceMatrix)*(normal/(k*k)));
        // Light runs down inside the pillar and is lost on the way.
        float t = -position.y; s = vec4(1.,light*exp(-t*2.6),0.,.10+.16*t);
        // Uneven growth around the draining brine. Fade the displacement at the narrow tip.
        vec2 flutes = at.xz*.42+vec2(.025,-.048)*at.y;
        float runnel = textureLod(map,flutes,4.).b-.45;
        float ledge = textureLod(map,vec2(.12*(at.x+at.z),.38*at.y),4.).b-.45;
        at.xz += position.xz*(.38*runnel+.20*ledge)*smoothstep(.0,.45,1.-t)*k.x;` : `
        s = surface; at = position; n = normal;`}
        gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      varying vec4 s; varying vec3 at, n; uniform sampler2D map;
      ${polarWater}
      vec4 iceRelief(float often, vec3 w) {
        vec3 p = at*often, a = texture2D(map,p.zy).rgb, b = texture2D(map,p.xz+.37).rgb, c = texture2D(map,p.xy+.71).rgb; vec2 x = a.rg*2.-1., y = b.rg*2.-1., z = c.rg*2.-1.;
        return vec4(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.),dot(w,vec3(a.b,b.b,c.b)));
      }
      // Thin, bright lips over blue fissures. Both sides soften beyond pixel resolution.
      vec3 fissures(float fold, float grain) {
        float width = max(.0015, fwidth(fold));
        float edge = abs(fold);
        float ice = 1.-smoothstep(.003,.011+width,edge);
        float lip = 1.-smoothstep(.001,.004+width,abs(edge-.009));
        return (vec3(.33,.76,.88)*lip-vec3(.16,.26,.29)*ice)*grain*(.005/(.005+width));
      }
      void main() {
        // The relief lies on from three sides, so that nothing is drawn out on steep ice.
        vec3 m = normalize(n), eye = at-cameraPosition, w = m*m; w *= w; w /= w.x+w.y+w.z; float steep = 1.-smoothstep(.45,.75,abs(m.y));
        vec4 a = iceRelief(1./6.,w), b = iceRelief(.62,w), wide = iceRelief(.032,w);
        ${hanging ? `
        vec3 face = normalize(cross(dFdx(at),dFdy(at)));
        m = normalize(m+face*.38*sign(dot(m,face)));` : ''}
        vec3 rough = normalize(m+a.xyz*1.45+b.xyz*.72);
        // Deep fractures follow the pressure folds. Thin bands trace the layers of ice on the brine pillars.
        float pressure = wide.a+.17*a.a+.035*b.a+.014*at.y;
        float split = abs(pressure-.54);
        float seam = (1.-smoothstep(0.,.009+.42*min(.05,fwidth(pressure)),split))*(.32+.68*a.a);
        float bed = at.y*2.1+wide.a*4.+a.a*.62+b.a*.12;
        float strata = sin(6.283*bed)*(1.-smoothstep(.08,.46,fwidth(bed)));
        // Daylight comes through. Each metre takes more red than green; bubbles and the seams between the crystals scatter what is left.
        float metres = s.a*12., milk = .50*a.a+.25*b.a+.45*wide.a, lean = dot(rough-m,polarSun*vec3(1.,0.,1.));
        vec3 through = exp(-metres*vec3(.40,.130,.095))*vec3(.98,1.08,1.08)*s.g*.8*(1.05+1.5*milk)*(1.+.9*lean);
        through = through*.72+vec3(1.5,1.75,1.5)*s.b*s.b*(.6+.8*milk);
        // Whatever hangs down is lit by the bright ice round it, and looks blue where only the deep looks at it.
        float down = .5-.5*rough.y;
        vec3 fill = mix(vec3(.12,.34,.42),vec3(.004,.028,.070),smoothstep(.25,1.,down))*(.55+.6*milk)*s.r;
        // Thin places at the rim let the light of the bright ice behind them through, and so do whole pillars, most of all at their necks.
        float edge = pow(max(0.,1.-abs(dot(rough,normalize(eye)))),${hanging ? '1.6' : '3.'});
        vec3 colour = through*(.35+.65*s.r)*(1.-steep*.63)*1.35+fill*${hanging ? '1.05' : '.75'}+edge*vec3(.04,.12,.16)*s.r${hanging ? '*2.6*(.5+milk)' : ''};
        // Round the seam the ice itself is full of the low sun, and where the shaft or its reflection meets ice, it turns to rose gold.
        float near = distance(at,polarCrack);
        colour = colour*mix(vec3(.44,.58,.76),vec3(.72,.66,.60),exp(-near*near/60.))+polarNow*polarGold*(2.6*exp(-near*near/3.2)+.80*exp(-near*near/26.)+.16*exp(-near*near/150.))*(.45+1.1*milk+.8*lean)*s.r+polarGold*polarBeam(at)*2.2*(.4+milk);
        float grain = clamp(.94+1.12*(milk-.54)+.105*steep*strata,.55,1.5);
        colour *= grain*mix(vec3(.40,.61,.84),vec3(1.06),smoothstep(.22,.74,pressure));
        colour += vec3(.25,.56,.72)*(.66*seam+.15*s.b)*(.23+.77*s.g);
        float fold = wide.a+.085*a.a+.014*b.a+.029*at.y;
        vec3 cracks = fissures(fold-.46,.28+.72*a.a)+fissures(fold-.49,.32*b.a);
        // Soft trapped bubbles and a grazing reflection along the channels in the ice.
        float pockets = smoothstep(.73,.97,b.a)*smoothstep(.34,.69,a.a);
        colour = max(vec3(0.),colour+cracks*(.32+.68*s.r)+vec3(.30,.57,.60)*pockets*.48);
        ${hanging ? `
        vec3 channels = texture2D(map,at.xz*.42+vec2(.025,-.048)*at.y).rgb;
        float cuts = dot(channels.rg-.5,vec2(.8,-.6));
        float rim = pow(1.-clamp(abs(dot(m,normalize(eye))),0.,1.),2.);
        colour *= clamp(.73+.53*channels.b+1.8*cuts+.065*strata,.48,1.6);
        colour += vec3(.09,.40,.55)*rim*(.26+.9*channels.b)*(.36+s.g);` : ''}
        float glint = max(0.,dot(reflect(normalize(eye),rough),normalize(vec3(-.5,-.36,.78))));
        colour += vec3(.47,.79,.96)*pow(glint,38.)*(.09+.58*b.a);
        // The fracture catches a low amber reflection under its bright lip.
        // Keep the older ice blue even as the patch of sunlight opens up.
        float edgeLight = polarNow*exp(-near*near/33.)*(.14+seam+.30*edge);
        colour = mix(colour*vec3(.76,.88,1.08),colour,smoothstep(.0,.48,edgeLight));
        colour += vec3(1.55,.55,.066)*edgeLight*(.52+milk);
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  });
}

/** Lets a standard material live under the ice: soft bright light from above, one direction a little stronger, and a warm light in the calyx. FLESH: the skin of a builder of this tribe, paler than that of the people of the reef. */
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
      .replace('#include <lights_physical_fragment>', (flesh ? 'diffuseColor.rgb = mix(diffuseColor.rgb*1.5,vec3(.80,.72,.62)*(.45+1.5*sqrt(dot(diffuseColor.rgb,vec3(.33)))),.47);\n' : '') + '#include <lights_physical_fragment>')
      .replace('#include <lights_fragment_maps>', `
        vec3 iceN = inverseTransformDirection(normal,viewMatrix), iceR = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        IncidentLight day; day.visible = true; day.color = vec3(.90,1.40,1.65)*mix(.25,1.,iceOpen); day.direction = normalize((viewMatrix*vec4(polarSun,0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        day.color = polarGold*polarBeam(iceAt)*22.; day.direction = normalize((viewMatrix*vec4(-polarFall,0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        ${flesh ? 'reflectedLight.directDiffuse += day.color*skin.through*saturate(.2-dot(normal,day.direction))*1.1;' : ''}
        vec3 warmWay = vec3(0.,-3.9,0.)-iceAt; day.color = polarLamp*5.5/(dot(warmWay,warmWay)+.5)*iceOpen; day.direction = normalize((viewMatrix*vec4(normalize(warmWay),0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        ${flesh ? `// Backlight grazes the leading edges of the swimmer's wings.
        float rim = pow(1.-saturate(dot(normal,geometryViewDir)),3.);
        float facingCrack = max(0.,dot(iceN,normalize(polarCrack-iceAt)));
        reflectedLight.directDiffuse += vec3(1.65,.76,.128)*rim*(.22+.95*facingCrack);
        reflectedLight.directDiffuse += polarNow*skin.through*(.32+.86*facingCrack)*1.75;` : ''}
        float iceB = pow(1.-saturate(dot(normal,geometryViewDir)),5.);
        vec3 iceSoft = mix(polarSky(iceR),polarSky(normalize(iceN+vec3(0.,.15,0.)))*.7,smoothstep(.15,.8,material.roughness));
        reflectedLight.indirectSpecular += (iceSoft+vec3(.27,.34,.36))*(material.specularColor+(1.-material.specularColor)*iceB*(1.-material.roughness))*iceOpen*.8;
        reflectedLight.indirectDiffuse += material.diffuseColor*mix(polarSea(-.5),vec3(.34,.60,.52),smoothstep(-.7,.9,iceN.y))*iceOpen;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = polarLoss(outgoingLight,cameraPosition,iceAt);\n#include <opaque_fragment>');
  };
  return material;
}

/** Frost settles on the metal from above, thickest near the ice, and its needles hold on to every edge. */
const frosted = (metal, ice) => chill(new T.MeshStandardMaterial(), {
  uniforms:{ deepMetal:{ value:metal }, deepIce:{ value:ice } }, declareVertex:laid.declareVertex, vertex:laid.vertex(),
  declare:'uniform sampler2D deepMetal, deepIce;\n' + laid.declare,
  surface:`
    { vec3 w = laidWeight(); vec4 fine = laidRelief(deepMetal,1.1,w), wide = laidRelief(deepMetal,.27,w), needles = laidRelief(deepIce,.55,w), crystals = laidRelief(deepIce,1.9,w);
      vec3 up = inverseTransformDirection(normal,viewMatrix); bool lamp = laidTint.r > .97;
      float rime = lamp ? 0. : smoothstep(.50,.86,up.y*.42+.34*needles.a+.30*wide.a+.22*smoothstep(-7.,-1.,iceAt.y)+.18*laidSurface.y);
      float gilt = smoothstep(.26,.52,laidTint.r-laidTint.b);
      // Raised gold edges stay burnished. Patina remains in the sheltered grooves.
      float tarnish = smoothstep(.44,.88,.6*wide.a+.4*fine.a+.30*(1.-laidSurface.x));
      rime *= 1.-.82*gilt;
      vec3 alloy = mix(laidTint,vec3(.026,.115,.11),.67*tarnish);
      diffuseColor.rgb = mix(alloy*(.64+.63*wide.a),vec3(.60,.72,.72)*(.7+.5*crystals.a),rime);
      metalnessFactor = laidSurface.z*.82*(1.-rime); roughnessFactor = clamp(mix(laidSurface.w+(fine.a-.4)*.2,.72,rime),.05,1.); iceOpen = mix(1.,laidSurface.x,.80);
      // Gold ribs take a warm reflection from the lights set into the housing.
      totalEmissiveRadiance = laidTint*vec3(.13,.17,.19)*(1.-rime)*iceOpen;
      totalEmissiveRadiance += vec3(.70,.201,.022)*gilt*(.12+.88*iceOpen)*(1.-.76*tarnish);
      vec3 toLamp = normalize(vec3(0.,-3.9,0.)-iceAt);
      float glint = pow(saturate(dot(up,normalize(toLamp+normalize(cameraPosition-iceAt)))),24.);
      totalEmissiveRadiance += polarLamp*(.18+1.6*gilt)*glint*iceOpen*(1.-tarnish);
      float band = abs(iceAt.y+3.23);
      totalEmissiveRadiance += polarLamp*(.12+1.6*exp(-band*42.))*exp(-band*5.);
      normal = laidOn(normal,mix(fine.xyz*.9+wide.xyz*.4,(needles.xyz+crystals.xyz)*.9,rime));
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
function pressureHull(relief) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ ...sunlight, relief:{ value:relief } },
    vertexShader:chamberVertex,
    fragmentShader:`
      uniform sampler2D relief;
      varying vec3 at, n; ${polarWater}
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
        return mix(base,base*.48+enamel+lip,inset)*(1.-.83*groove);
      }
      void main() {
        vec3 finish = texture2D(relief,at.xy*.36+at.z*vec2(.22,-.17)).rgb;
        vec3 brushed = texture2D(relief,vec2(at.x-at.z,at.y)*vec2(.63,3.16)).rgb;
        vec2 polish = finish.rg-.5+.33*(brushed.rg-.5);
        vec3 d = normalize(at-cameraPosition), m = normalize(n+.13*vec3(polish,polish.y));
        m *= -sign(dot(m,d));
        float c = clamp(-dot(m,d),0.,1.), back = .04+.96*pow(1.-c,4.);
        vec3 h = normalize(polarSun-d), sum = polarSky(reflect(d,m))*back+vec3(1.6,2.2,1.9)*(pow(max(0.,dot(m,h)),700.)*4.+pow(max(0.,dot(m,h)),50.)*.05);
        sum += vec3(.05,.13,.12)*pow(1.-c,2.);
        vec3 g = normalize(-polarFall-d); sum += polarGold*polarBeam(at)*(.10+5.*pow(max(0.,dot(m,g)),220.)+.9*pow(1.-c,3.));
        // Each of the six lamp sockets leaves a tapered amber reflection below the seal.
        float depth = max(0., ${LEVEL.toFixed(2)}-at.y);
        float bearing = atan(at.z,at.x)+.80;
        float along = bearing+.028*polish.x;
        float source = .5+.5*cos(6.*along);
        // Each lamp reflects the bezel as a narrow caustic inside its broader pool.
        float arc = along+.015*finish.b+.022*sin(8.*depth);
        float caustic = pow(.5+.5*cos(6.*arc),152.);
        sum += polarLamp*exp(-depth*3.)*(.045+pow(source,20.)*.41+caustic*(.44+.68*finish.b));
        sum += vec3(.035,.24,.29)*(.15+.55*pow(source,5.))*exp(-depth*1.3);
        sum += vec3(.016,.094,.11)*brushed.b*finish.b*(.47+.8*source);
        sum *= .83+.37*brushed.b;
        sum = shellInlay(sum,bearing,brushed.b);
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
      uniform sampler2D iceMap;
      ${polarWater}
      float ribsAt(vec2 p) {
        if (dot(p,p) < .0001) return 0.;
        return .5+.5*cos(6.*(atan(p.y,p.x)+.80));
      }
      void main() {
        vec3 eye = normalize(cameraPosition-at), m = normalize(n);
        float cosI = clamp(dot(m,eye),0.,1.);
        float fresnel = wetReflection(cosI,1.76,0.);
        vec3 reflected = reflect(-eye,m);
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
        sky += lit*(vec3(.76,1.,1.25)*pow(ribs,146.)*3.9+polarGold*pow(ribs,32.)*.61);
        // Absorption increases where a ray misses the backing and passes
        // through the full depth of the solution. The cut edge scatters ice light.
        float chord = outerRadius*cosI;
        float inner = sqrt(max(0.,chord*chord-wall*(2.*outerRadius-wall)));
        float glass = chord-inner;
        float b2 = (outerRadius*outerRadius-chord*chord)*pow(1.333/1.45,2.);
        float path = sqrt(max(0.,pow(outerRadius-wall,2.)-b2))-sqrt(max(0.,support*support-b2));
        float pass = exp(-1.05*path-1.84*glass)*(1.-fresnel);
        float seal = exp(-17.*abs(at.y-(${SEAL_Y.toFixed(2)})));
        vec3 medium = vec3(.001,.013,.062)+vec3(.6,2.84,4.)*glass*glass*(.68+.62*drift);
        vec4 swimmer = reflectionOfOperator(at,m,.007);
        sky=sky*(1.-swimmer.a)+swimmer.rgb;
        vec3 colour = medium*(1.-pass-fresnel)+sky*fresnel;
        colour += polarLamp*seal*(.30+.56*pow(ribsAt(at.xz),34.));
        float opacity = max(.001,1.-pass);
        gl_FragColor = vec4(polarLoss(colour/opacity,cameraPosition,at)*opacity,opacity);
      }`,
  });
}

/** The sensor support and its fittings sit behind two concentric interfaces.
 * Trace a ray to the depth of the vertex, then offset its projection by the miss.
 * The glass-to-fluid rays remain below the critical angle over the entire array. */
const sensorOptics = /* glsl */`
  uniform float outerRadius, wall, centreY, seconds;
  varying vec3 at, n;
  varying float response;
  // One slow readout crosses the array from the swimmer's side. Each lens
  // lights as a unit, with weaker spill across the adjacent ceramic support.
  float readout(vec3 centre) {
    float arrival = 3.64+.79*(centre.x-centre.z)+.94*(centre.y+6.8);
    float t = seconds-arrival;
    return exp(-t*t*(t<0. ? 6. : 1.8));
  }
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
  uniform sampler2D metal;
  varying vec3 at, n;
  varying float response;
  const vec3 phosphor = vec3(.025,.82,1.34);
  ${polarWater}
  vec3 alloy(vec3 reflection, float polish) {
    vec3 grain = texture2D(metal,at.xy*1.73+at.z*vec2(.26,-.44)).rgb;
    vec3 ray = normalize(reflection+.085*(grain-.5));
    float shaft = pow(max(0.,dot(ray,-polarFall)),32.+polish*78.);
    float lamp = pow(max(0.,dot(ray,normalize(vec3(0.,-3.23,0.)-at))),45.);
    vec3 tint = mix(vec3(.59,.21,.052),vec3(1.,.65,.21),grain.b);
    vec3 light = .056+polarSky(ray)*1.28+polarGold*(.3+polarNow)*shaft*4.+polarLamp*lamp*6.;
    return tint*light*(.53+.75*polish);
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
  const shape = new T.LatheGeometry(profile,128);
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
        float sectors = atan(radial.x,radial.z+.00001)*24.;
        float notch = .5+.5*cos(sectors);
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
  const shape = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)),32);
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
        float cuts = .5+.5*cos(12.*angle);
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
        vec3 lens = vec3(.002,.012,.047)+coating*(.085+.20*seating+.63*catchLight);
        float glow = response*cosine*cosine;
        lens += glow*(phosphor*(.17+.74*seating)+vec3(.62,1.28,1.47)*exp(-16.*r*r));
        lens += sky*edge+vec3(.74,.97,1.)*pow(max(0.,dot(reflected,polarSun)),110.)*6.;
        lens += polarGold*polarNow*pow(max(0.,dot(reflected,-polarFall)),74.)*7.;
        vec3 colour = mix(housing,lens,smoothstep(11.,12.3,stepAlong));
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  });
  return standing(shape, finish, poses);
}

/** Fit a spherical cap inside the six tapering stays. The sensors and their backing share its centre. */
function detectionChamber(vessel, metal, iceMap, seconds, operator) {
  const housing = new T.Mesh(vessel, pressureHull(metal));
  housing.position.y = LEVEL+.02;
  const rise = 1.36, radius = (BOWL*BOWL+rise*rise)/(2*rise), offset = radius-rise;
  const windowShape = new T.SphereGeometry(radius,96,32,0,Math.PI*2,0,Math.acos(offset/radius));
  const support = radius-.43;
  const interior = {
    ...sunlight, seconds, metal:{ value:metal }, iceMap:{ value:iceMap },
    outerRadius:{ value:radius }, support:{ value:support },
    centreY:{ value:SEAL_Y-offset }, wall:{ value:.048 },
  };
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
function harpGlass(seconds) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, uniforms:{ ...sunlight, seconds },
    vertexShader:'attribute vec4 surface; varying vec3 at, n; varying vec2 on; varying float petal; void main() { vec4 p = instanceMatrix*vec4(position,1.); at = p.xyz; n = mat3(instanceMatrix)*normal; on = surface.xy; petal = float(gl_InstanceID); gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader:`
      uniform float seconds; varying vec3 at, n; varying vec2 on; varying float petal; ${polarWater}
      float lot(float x) { return fract(sin(x*127.1)*43758.5453); }
      void main() {
        vec3 d = normalize(at-cameraPosition), m = normalize(n), h = normalize(polarSun-d); float c = max(0.,-dot(m,d)), back = .05+.95*pow(1.-c,3.); bool edge = on.y < .01;
        vec3 sum = polarSky(reflect(d,m))*back*1.1+vec3(1.6,2.2,1.9)*pow(max(0.,dot(m,h)),180.)*1.6;
        // Light that the glass guides: steady and faint in the edges, single points in the strings.
        float number = floor(on.y*37.+.5)+petal*41., pace = .10+.10*lot(number+3.), run = fract(seconds*pace+lot(number))*2.4-.7, awake = step(.45,lot(number+7.));
        float gap = (abs(on.x*2.-1.)-run)*9.;
        float point = awake*exp(-gap*gap);
        sum += edge ? vec3(.62,.80,.62)*pow(c,3.)*(.34+.16*sin(on.x*9.-seconds*.7+petal)) : vec3(1.,.80,.49)*(.12+3.2*point)*(.4+.6*c);
        // The 36 glass strings end in little ferrules on the two longer bent tubes.
        // Match their positions along the curve in deep-ice.py, from .13 to .93.
        float seat = (on.x*.875-.05)*43.75;
        float joint = abs(fract(seat+.5)-.5);
        float pin = (1.-smoothstep(.028,.075+fwidth(seat),joint))*step(-.1,seat)*step(seat,35.1);
        // The two ridges of a crimp catch light around a darker inner gasket.
        float ridge = 1.-smoothstep(.009,.024+fwidth(seat),abs(joint-.039));
        if (edge) {
          // An internal reflection of the ceiling runs down each glass tube.
          float line = smoothstep(.78,.97,reflect(d,m).y);
          sum = sum*(.56+.42*back)+vec3(.35,.74,.87)*line*.53;
          sum = mix(sum,vec3(1.,.465,.104)*(.12+.72*ridge+1.25*back),pin);
        }
        // In the shaft the threads glitter.
        float lit = polarBeam(at); vec3 g = normalize(-polarFall-d); sum += polarGold*lit*(edge ? 1.8*(.25+pow(max(0.,dot(m,g)),30.)*8.) : 2.4+9.*pow(max(0.,dot(m,g)),12.)*(.5+.5*sin(on.x*60.+number*5.)));
        gl_FragColor = vec4(sum*exp(-distance(cameraPosition,at)*vec3(.050,.019,.016)),edge ? .24+back*.50+.20*pin : .24+back*.43);
      }`,
  });
}

/** Air under the ice: flat pools like quicksilver, bright at the rim where they mirror the ice, dark in the middle where they mirror the deep. */
function airPools(air) {
  const material = new T.ShaderMaterial({
    uniforms:{ ...sunlight },
    vertexShader:`varying vec3 at, n;
      void main() {
        vec4 p = modelMatrix*instanceMatrix*vec4(position,1.);
        at = p.xyz;
        n = normalize(transpose(inverse(mat3(instanceMatrix)))*normal);
        gl_Position = projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec3 at, n; ${polarWater}
      void main() {
        vec3 d = normalize(at-cameraPosition), m = normalize(n), ray = reflect(d,m);
        // Water to air: at grazing incidence the underside becomes a mirror.
        float facing = clamp(abs(dot(m,d)),0.,1.);
        vec3 ice = polarSky(normalize(d+vec3(0.,.48,0.)));
        vec3 pool = mix(polarSky(ray),ice,.27+.60*smoothstep(.54,.76,facing));
        pool += vec3(.42,.74,.84)*(pow(max(0.,dot(ray,polarSun)),65.)+.8*pow(1.-facing,3.));
        gl_FragColor = vec4(polarLoss(pool,cameraPosition,at),1.);
      }`,
  });
  return standing(new T.SphereGeometry(1, 16, 7), material, air.map(([x, y, z, r], i) => pose => {
    pose.position.set(x, y + r*.06, z); pose.scale.set(r*(.85 + .24*Math.sin(i*3.1)), r*.25, r*(.85 + .24*Math.cos(i*1.7))); pose.rotation.y = i;
  }));
}

/** The sun comes through a crooked seam, so its shaft is a bundle of strands, thin and wide, none quite like the other. BEFORE: those that hang nearer to us than the threads. */
const strands = [[-1.5, .9, .8, .13], [-.95, .5, 1.5, .10], [-.45, .1, .55, .22], [-.1, .2, 1.9, .10], [.25, -.3, .45, .24], [.7, -.2, 1.1, .13], [1.2, -.7, .5, .15], [1.9, -.9, 1.3, .06]];
const strand = ([x, z, wide, strength], i) => ({ at:[-6.75 + x, -.12, 2.42 + z], to:[7.2 + x*1.7 + .5*Math.sin(i*2.3), -15 - .8*(i % 3), -2.6 + z*1.7], wide:wide*1.7, strength:strength*3., colour:[1, .57 + .012*i, .33] });
const sunShafts = before => shafts(before ? strands.filter((_, i) => i % 3 === 1).map(strand) : [
  ...strands.filter((_, i) => i % 3 !== 1).map(strand),
  // A colder bundle under the far pressure ridge separates the near swimmer from the ice.
  ...[[-22, 9, .16],[-19, 1.9, .18],[-17.5, 4, .12],[-15, .8, .10],[-9, 8, .08],[1, 10, .11]].map(([x,wide,strength]) =>
    ({ at:[x,-1,-5], to:[x+17,-27,-14], wide, strength, colour:[.18,.61,.92] })),
  { at:[-15, -1, -11], to:[-3, -16, -15], wide:5, strength:.10, colour:[.42, .74, .88] }, { at:[8, -1, -18], to:[19, -15, -22], wide:5, strength:.08, colour:[.42, .74, .88] },
], { loss:[.03, .017, .021] });

/** Fine ice that floats in the water. One sees it where the sun strikes it. */
function motes(seconds) {
  const random = sequence(63), many = 2600, place = new Float32Array(3*many), side = new T.Vector3(.7, .55, .45);
  for (let i = 0; i < many; i++) {
    const t = 17*random(), a = 6.283*random(), r = (1.5 + .05*t)*Math.sqrt(random());
    place.set([-6.4 + .664*t + side.x*r*Math.cos(a), -.5 - .709*t + side.y*r*Math.cos(a), 2.3 - .2375*t + r*Math.sin(a)], 3*i);
  }
  const shape = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(place, 3)), size = { value:1080 };
  const cloud = new T.Points(shape, new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ ...sunlight, seconds, size },
    vertexShader:`
      uniform float seconds, size; varying float light; ${polarWater}
      void main() {
        float own = fract(position.x*91.7+position.z*37.3); vec3 p = position+vec3(.10*sin(seconds*.21+own*40.),-.05*seconds*(.3+own),.08*cos(seconds*.17+own*60.));
        vec4 v = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*v; float wide = (.007+.016*own*own)*projectionMatrix[1][1]*size/-v.z; gl_PointSize = max(1.6,wide);
        // A flake is a small mirror that turns slowly, so each has its moment.
        light = polarBeam(p)*(.25+1.6*pow(.5+.5*sin(seconds*(.5+own)+own*90.),6.))*min(1.,wide*wide/2.56);
      }`,
    fragmentShader:'varying float light; void main() { float r = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.72,.48)*light*pow(max(0.,1.-r),1.5)*1.5,1.); }',
  }));
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  cloud.onBeforeRender = renderer => { size.value = renderer.getDrawingBufferSize(new T.Vector2()).y; };
  return cloud;
}

function openWater() {
  const mesh = new T.Mesh(new T.SphereGeometry(140, 32, 24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{ ...sunlight },
    vertexShader:'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); }',
    fragmentShader:`varying vec3 d; ${polarWater} void main() { gl_FragColor = vec4(polarSea(normalize(d).y),1.); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return mesh;
}

/** Pillars, and spears of ice that grew round threads of sinking brine: between them the water is so cold that it shimmers. */
function pillars(ice, map) {
  const skin = iceSkin(map, true), group = new T.Group(), kinds = [[], [], [], [], [], []];
  ice.about.pillars.forEach(([x, y, z, r, long_, light], i) => {
    kinds[i % 3].push({ light:light*.8, pose(pose) { pose.position.set(x, y + 1.5, z); pose.scale.set(r, long_*1.15 + 1.2, r); pose.rotation.y = i*2.4; } });
  });
  // The stored heights sample a finer grid than the ceiling mesh. Embed each root
  // across that gap while preserving the position of its tip.
  const overlap = .70;
  ice.about.spears.forEach(([x, y, z, length, light], i) => kinds[3 + i % 3].push({
    light:light*1.2,
    pose(pose) {
      pose.position.set(x, y + .12 + overlap, z);
      pose.scale.set(.75, length + overlap, .75);
      pose.rotation.y = i*2.4;
    },
  }));
  kinds.forEach((those, i) => {
    const mesh = standing((i < 3 ? ice['pillar' + i] : ice['spear' + (i - 3)]).clone(), skin, those.map(({ pose }) => pose));
    mesh.geometry.setAttribute('light', new T.InstancedBufferAttribute(Float32Array.from(those, ({ light }) => light), 1));
    group.add(mesh);
  });
  return group;
}

/** Two of the tribe of the pole: one looks at the flower with open wings, one is on its way far behind. */
function tribe() {
  const group = new T.Group(), [first, second] = [17, 29].map((seed, far) => {
    const swimmer = createSwimmer({ seed, schoolSize:far });
    if (far) swimmer.mesh.setMatrixAt(0, new T.Matrix4());
    chill(swimmer.mesh.material, { flesh:true });
    swimmer.root.scale.setScalar(1.25);
    swimmer.mesh.frustumCulled = false;
    group.add(swimmer.root);
    return swimmer;
  });
  return { group, swim(seconds) {
    first.root.position.set(-2.7 + .08*seconds, -6.0 + .07*Math.sin(seconds*.7), 5.6 - .14*seconds);
    first.root.rotation.set(.30, -.42, -.62);
    first.swim(seconds, { energy:.7, glide:.35, bank:.25, reach:.5, ...signal(seconds, .55, 2, 1.14, 5.2) });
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
  const [ice, roof, relief, metal] = await Promise.all([model('deep-ice'), ground('deep-ceiling', rest), picture('deep-ice'), picture('deep-metal')]);
  const root = new T.Group(), light = sunShafts(false), front = sunShafts(true), people = tribe();
  const six = Array.from({ length:6 }, (_, k) => pose => { pose.rotation.y = k*Math.PI/3 + .80; });
  const harps = standing(ice.harps, harpGlass(light.seconds), six);
  const pools = airPools(ice.about.air), bronze = frosted(metal, relief);
  harps.renderOrder = 3;
  const chamber = detectionChamber(ice.vessel, metal, relief, light.seconds, operator);
  root.add(openWater(), new T.Mesh(roof.shape, iceSkin(relief)), pillars(ice, relief), standing(ice.flower, bronze, six), standing(ice.cradle, bronze, six), cradleLight(), harps, chamber, pools, people.group, light.mesh, front.mesh, motes(light.seconds));
  // The strands behind the threads are drawn before them.
  light.mesh.renderOrder = 1;
  return { root, refine(fineness) {
    roof.coarse(fineness < 2);
    pools.count = Math.round(ice.about.air.length*[.35, .6, 1][fineness]);
  }, update(seconds) {
    light.seconds.value = front.seconds.value = seconds;
    light.power.value = front.power.value = sunlight.polarNow.value = .30 + .70*T.MathUtils.smoothstep(seconds, .4, 4.2);
    people.swim(seconds);
  } };
}
