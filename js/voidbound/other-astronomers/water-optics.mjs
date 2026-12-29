// How light travels in the builders' sea. Every material with fog is given this in place of the plain fog of Three.js,
// so nobody has to do anything to stand in the water. Without underWater() a scene keeps its ordinary fog.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export const waterIndex = 1.34;

/** Direction to a source seen through a level sea. Both vectors point towards the source. */
export function refractedSun(inAir, inWater) {
  // Snell's law scales the horizontal component of the unit vector.
  const x = inAir.x/waterIndex, z = inAir.z/waterIndex;
  return inWater.set(x, Math.sqrt(1-x*x-z*z), z);
}

/** What the water is like in the scene that is being drawn. underWater() fills it in just before its scene is drawn. */
export const water = {
  here:0, fine:2, clock:0, surface:38, sees:0, brightness:1, lagoon:0, master:0,
  toSun:new T.Vector3(0, 1, 0), veil:new T.Color(), halo:new T.Color(), clear:new T.Vector3(), down:new T.Vector3(), sunDown:new T.Vector3(),
  net:new T.DataArrayTexture(new Uint8Array([90]), 1, 1, 1),
};
water.net.format = T.RedFormat;
water.net.needsUpdate = true;

export const optics = `
  struct Water {
    float here, fine, clock, surface;      // metres above zero at which the sea ends
    float sees, brightness;          // depth and light at which the surroundings were painted
    float lagoon, master;            // clear afternoon water, recorder optics
    vec3 toSun, veil, halo;          // veil: light that hangs in the water just below the surface; halo: the same round the sun, in its colour
    vec3 clear, down, sunDown;       // what one metre takes: on the way to the eye, from the daylight, from the sun
    highp sampler2DArray net;
  };
  uniform Water water;

  // Light in the water comes from above and from the side of the sun. Downwards there is almost none.
  // A reflected ray can stray a few ulps past the vertical. At the
  // downward pole a negative square root would poison the water mipmaps.
  float glow(vec3 v) { float up=clamp(.5+.5*v.y,0.,1.); return mix(.03,2.4,up*sqrt(up)); }
  float roundSun(vec3 v) {
    float s=clamp(.5+.5*dot(v,water.toSun),0.,1.), s2=s*s, s8=s2*s2*s2*s2, s32=s8*s8*s8*s8;
    return (.22*s2*s2+1.3*s8*s8+3.4*s32*s32)*smoothstep(-.75,.35,v.y);
  }
  // Light that the water itself sends to the eye over a way of S metres from a place DEPTH metres deep.
  vec3 between(float depth,vec3 v,float s) {
    vec3 k=max(water.clear-water.down*v.y,water.clear*.35);
    float deep=max(depth,0.);
    vec3 hangs=water.veil*glow(v)*exp(-water.down*deep)+water.halo*roundSun(v)*exp(-mix(water.down,water.down.ggg,.7)*deep);
    return hangs*(1.-exp(-k*s))*water.clear/k;
  }
  float netPicture(vec2 q,float shift,float lod) {
    float t=fract(water.clock/8.+shift)*64., i=floor(t);
    float a=textureLod(water.net,vec3(q,i),lod).r, b=textureLod(water.net,vec3(q,mod(i+1.,64.)),lod).r;
    float root=mix(a,b,t-i);
    if (water.master>.5) {
      // Reconstruct irradiance between exposures on the eight-second loop.
      // Clamping the cubic keeps a bright crossing from inventing a flash.
      float prev=textureLod(water.net,vec3(q,mod(i+63.,64.)),lod).r;
      float next=textureLod(water.net,vec3(q,mod(i+2.,64.)),lod).r;
      float u=t-i;
      root=clamp(mix(a,b,u*u*(3.-2.*u))+.5*u*(1.-u)*mix(b-prev,a-next,u),min(a,b),max(a,b));
    }
    return 8.6*root*root;
  }
  // The moving net of sunlight. It is sharp below the surface and dissolves with depth, because the sun is no point.
  float sunNet(vec3 p,float soften) {
    float deep=max(water.surface-p.y,0.);
    vec2 q=p.xz+water.toSun.xz/water.toSun.y*deep;
    float blur=.012+.0052*deep+soften, lod=log2(blur*42.7);
    float fine=netPicture(q/12.,0.,lod);
    if (water.fine<.5) return mix(1.,fine,1./(1.+.026*deep));
    float wide=netPicture(q.yx*vec2(-1.,1.)/31.7,.37,max(lod-1.4,0.));
    if (water.master>.5 && deep<25.) {
      // A cross sea focuses the short waves into finer streaks. At depth
      // the apparent width of the sun erases this last layer entirely.
      vec2 ripples=mat2(.8,.6,-.6,.8)*q/4.7;
      float glints=netPicture(ripples,.69,lod+1.35);
      fine*=1.+.18*(glints-1.)*(1.-smoothstep(4.,25.,deep));
    }
    return mix(1.,fine*(.35+.65*wide),1./(1.+.026*deep));
  }
  vec3 sunLeft(vec3 p) { return exp(-water.sunDown*max(water.surface-p.y,0.)/max(water.toSun.y,.25)); }
  vec3 sunInWater(vec3 p) {
    // The warm colour follows just the crests of the existing caustics.
    // The open shade and the blue light between the folds remain cool.
    float net=sunNet(p,0.), crest=water.lagoon*smoothstep(1.05,1.62,net);
    return sunLeft(p)*net*(1.+vec3(.17,.055,-.045)*crest);
  }
  vec3 daylightLeft(vec3 p) { return water.brightness*exp(water.down*(water.sees-max(water.surface-p.y,0.))); }
  // The eye gets used to the colour of the water and still sees lamplight as warm, so lamps lose less of their red than they really would.
  vec3 lampTakes() { return mix(water.clear,water.clear.ggg,.6); }
  vec3 lampInWater(float metres) { return exp(-lampTakes()*metres); }
`;

const { ShaderChunk:chunk, ShaderLib, UniformsLib } = T;
const must = (text, from, to) => { if (!text.includes(from)) throw Error('Three.js has changed: ' + from); return text.replace(from, to); };

chunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying highp vec3 vWet;\n#endif';
chunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth=-mvPosition.z; vWet=cameraPosition+mvPosition.xyz*mat3(viewMatrix);\n#endif';
chunk.fog_pars_fragment += `
#ifdef USE_FOG
  varying highp vec3 vWet;
  ${optics}
#endif`;
chunk.fog_fragment = `
#ifdef USE_FOG
  if (water.here>.5) {
    vec3 way=vWet-cameraPosition; float metres=length(way);
    gl_FragColor.rgb*=exp(-water.clear*metres);
    #ifndef ONLY_LIGHT
      vec3 before=between(water.surface-cameraPosition.y,way/metres,metres);
      #ifdef CLEAR_LIGHT
        before*=gl_FragColor.a; // of what one looks through, only the part that hides something
      #endif
      gl_FragColor.rgb+=before;
    #endif
  } else {
    ${chunk.fog_fragment.replace(/#ifdef USE_FOG|#endif\s*$/g, '')}
  }
#endif`;
chunk.lights_fragment_begin = must(must(must(chunk.lights_fragment_begin,
  'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #if defined( USE_FOG ) && ( UNROLLED_LOOP_INDEX < 1 )
      if (water.here>.5 && any(notEqual(directLight.color,vec3(0.)))) directLight.color*=sunInWater(vWet);
    #endif`),
  'getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight );
    #ifdef USE_FOG
      if (water.here>.5) directLight.color*=lampInWater(distance(pointLight.position,geometryPosition));
    #endif`),
  'getSpotLightInfo( spotLight, geometryPosition, directLight );', `getSpotLightInfo( spotLight, geometryPosition, directLight );
    #ifdef USE_FOG
      if (water.here>.5) directLight.color*=lampInWater(distance(spotLight.position,geometryPosition));
    #endif`);
chunk.lights_fragment_maps += `
#if defined( USE_FOG ) && defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )
  if (water.here>.5) {
    vec3 daylight=daylightLeft(vWet);
    iblIrradiance*=daylight;
    #ifdef RE_IndirectSpecular
      radiance*=daylight;
    #endif
    #ifdef STANDARD
      // Whatever stands between us and the sun has a bright edge: the skin of life on it, and thin rims, throw light forwards.
      float edge=1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.), before=max(dot(normalize(vWet-cameraPosition),water.toSun),0.);
      if (before>0. && any(notEqual(water.halo,vec3(0.)))) {
        reflectedLight.directSpecular+=water.halo*exp(-water.down.g*max(water.surface-vWet.y,0.))*sunNet(vWet,.05)*edge*edge*edge*(.25+before)*before*before*9.;
      }
    #endif
  }
#endif`;
// The water itself is handed on, not copied: Three.js copies only what it knows.
UniformsLib.fog.water = { value:water };
for (const { uniforms } of Object.values(ShaderLib)) if (uniforms.fogColor) uniforms.water = { value:water };
