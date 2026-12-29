// The miniature reef in the marked vessel. The same light field grounds
// its colonies, colours the wet sand and lights the sides of the rocks.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sunlight } from './cosmos-sunlight.mjs';
import { opticsSize } from './light-fineness.mjs';
import { garden } from './cosmos-garden.mjs';
import { minnows } from './cosmos-minnows.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

const sand = /* glsl */`
  vec4 lightAt=texture2D(map,bed.xz*across+.5);
  float distanceFromCentre=length(bed.xz);
  float edge=1.-smoothstep(1.43,2.31,distanceFromCentre);
  float ridge=smoothstep(-1.755,-1.45,bed.y);
  float dunes=sin(7.*bed.x+1.45*sin(5.1*bed.z-2.*bed.x)+.65*cos(bed.x*17.+bed.z));
  float ripples=54.*bed.x+9.*bed.z+2.6*dunes+sin(16.*bed.z+8.*bed.x);
  float crest=cos(ripples)*(1.-smoothstep(.96,3.,fwidth(ripples)));
  float dust=.5+.5*sin(3.2*bed.x-4.6*bed.z+1.3*dunes);
  vec3 sand=mix(vec3(.022,.065,.084),vec3(.114,.118,.076),dust)*(.96+.115*crest);
  float bands=sin(27.*bed.y+2.8*bed.x+7.3*bed.z+1.35*dunes);
  vec3 rock=mix(vec3(.025,.046,.076),vec3(.066,.153,.159),.46+.22*bands+.26*dust);
  diffuseColor.rgb=mix(sand,rock,ridge);`;

const strata = /* glsl */`
  vec3 lightNormal=normal;
  ${engrave(`
  vec3 silt=diffuseColor.rgb;
  float fine=roughnessFactor;
  shellSand(bed,-vViewPosition,silt,fine,lightNormal);
  basaltGrain(bed,-vViewPosition,diffuseColor.rgb,roughnessFactor,normal);
  float crack=mineral(bed*vec3(11.,4.,11.)+.41*dunes);
  float moss=smoothstep(.46,.83,crack+.22*mineral(bed*41.));
  diffuseColor.rgb*=mix(vec3(.74,.81,.86),vec3(1.35,1.48,1.12),moss);
  normal=normalize(mix(lightNormal,normal,ridge));
  roughnessFactor=mix(fine,roughnessFactor,ridge);
  diffuseColor.rgb=mix(silt,diffuseColor.rgb,ridge);
  `)}
  // Moving pools of sunlight in the channels. The brightest fine lines
  // dissolve into the larger pools as the camera leaves the glass.
  vec2 run=bed.xz+bed.y*vec2(.63,.71);
  vec2 flow=run*6.7+sin(run.yx*4.3+clock*.54)+.36*cos(11.*run-clock*.42);
  float rip=sin(flow.x+clock*.24)+cos(flow.y-clock*.33)+sin(flow.x*.83+flow.y*1.27);
  float lines=exp(-16.*rip*rip)*(1.-smoothstep(.24,.85,fwidth(rip)));
  float pool=.94+.21*rip+.83*lines;
  float sky=lightAt.r*mix(.42,1.,edge);
  float sunlight=sky*mix(.19,1.,lightAt.g)*pool;
  vec3 base=diffuseColor.rgb;
  diffuseColor.rgb*=sunlight;
  // Light returned by the water and the two colours of living coral.
  totalEmissiveRadiance+=base*vec3(.12,.25,.35)*sky;
  totalEmissiveRadiance+=vec3(.012,.041,.055)*sky*lightAt.g*lines;
  totalEmissiveRadiance+=sky*(vec3(.002,.148,.154)*lightAt.b+vec3(.321,.091,.012)*lightAt.a);
  // Blue survey lines make this world recognisable inside its vessel.
  float phase=bed.y*42.+2.4*sin(bed.x*4.7+bed.z*6.1)+1.5*sin(bed.z*13.+bed.y*4.);
  float path=abs(sin(.5*phase)), width=fwidth(phase);
  float thread=(1.-smoothstep(.011,.083+.28*width,path))*(1.-smoothstep(.59,2.1,width));
  float haze=exp(-8.*path*path)*(1.-smoothstep(1.,4.,width));
  float ink=mix(.15,1.,ridge)*edge*(.57+.43*sky);
  totalEmissiveRadiance+=vec3(.035,.31,.52)*ink*(.18*haze+.35*thread);`;

// Filter in the lamp's coordinates. A screen-space rotation would leave
// a moving grain on the sand where light falls through a narrow leaf.
const penumbra = /* glsl */`
  #if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
    float plantShadow(sampler2DShadow depth, vec2 size, float intensity, float bias, float radius, vec4 point) {
      vec3 p=point.xyz/point.w;
      if (any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
      const int halfWidth=${opticsSize(1,2)};
      vec2 stepBy=radius/(size*float(halfWidth));
      float total=0., seen=0.;
      for (int x=-halfWidth; x<=halfWidth; x++) for (int y=-halfWidth; y<=halfWidth; y++) {
        float w=float((halfWidth+1-abs(x))*(halfWidth+1-abs(y)));
        seen+=w*texture(depth,vec3(p.xy+vec2(x,y)*stepBy,p.z+bias));
        total+=w;
      }
      return mix(1.,seen/total,intensity);
    }
    #define getShadow plantShadow
  #endif
`;

function geology({ map, width }, clock) {
  const material = new T.MeshStandardMaterial({ map, roughness:.78 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{ clock, across:{ value:1/width } });
    const point = 'varying vec3 bed;\n';
    shader.vertexShader = point+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbed=position;');
    shader.fragmentShader = point+'uniform float clock, across;\n'+finishFor('rock','sand')+shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>','#include <shadowmap_pars_fragment>\n'+penumbra)
      .replace('#include <map_fragment>',sand)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+strata);
  };
  return material;
}

export async function terrarium(floor, sun, rest = () => {}) {
  const clock = { value:0 }, bed = await sunlight(floor.geometry, rest);
  floor.material = geology(bed,clock);
  // Only living things and small rocks need a real-time shadow. The
  // mountains' broad penumbra has already been stored in the sand.
  floor.receiveShadow = sun.castShadow = true;
  const shadow = sun.shadow, size = opticsSize(512,1024);
  Object.assign(shadow.camera,{ left:-3, right:3, bottom:-3.35, top:2.65, near:.4, far:12 });
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(size,size);
  shadow.radius = size*.0024;
  shadow.intensity = .82;
  shadow.bias = -.0002;
  shadow.normalBias = .005;
  garden(floor,bed,clock);
  minnows(floor,clock);
  return seconds => { clock.value = seconds; };
}
