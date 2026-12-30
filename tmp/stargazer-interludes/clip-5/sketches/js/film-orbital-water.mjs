import {sphereGrain} from './film-bay-grain.mjs';

// Resolve roughness in the rotating planet's frame. Each octave occupies
// different axes, so the increasingly fine wind lanes retain no grid.
// The inputs are radii and the projected footprint of a pixel in radii.
const wind=sphereGrain+`
  float fetchBand(vec3 p,float scale,float footprint){
    float seen=1.-smoothstep(.25,.83,footprint*scale);
    if(seen<=0.)return 0.;
    return seen*seaNoise(p*scale);
  }
  vec2 swellField(vec3 p,float footprint){
    const mat3 turn=mat3(.36,.80,-.48, -.48,.60,.64, .80,0.,.60);
    float wide=fetchBand(p,17.4,footprint);
    vec3 coast=turn*p+vec3(.47,.68,.25);
    float fetch=fetchBand(coast,43.7,footprint);
    vec3 current=turn*coast+vec3(.007,.014,-.012)*wide
                 +vec3(-.004,.003,.006)*fetch;
    float wind=fetchBand(current,98.6,footprint);
    vec3 swirl=turn*current+.0029*wind;
    float waves=fetchBand(swirl,217.7,footprint);
    float caps=fetchBand(turn*swirl,478.5,footprint);
    float tint=1.32*wide+.87*fetch+.59*wind+.30*waves;
    float rough=.35*fetch+.77*wind+.77*waves+.61*caps;
    return vec2(tint,clamp(.5+rough,0.,1.));
  }
`;

// The planet lens is shared with a different film. Keep its ray/sphere
// intersection, storm centres, cloud shadows and atmospheric extinction.
export function orbitalWater(source){
  const result=source
    .replace('void main(){',wind+'\n  void main(){')
    .replace('float gleam=pow(',`
      vec2 waterPattern=swellField(p,grain);
      float gleam=pow(`)
    .replace('textureLod(gas,p*9.,0.).r','waterPattern.y')
    .replace('(wisps(p*3.1,1.)+wisps(p*9.,.7))','waterPattern.x')
    // Shear the turbulent eddies by their position on this globe before
    // evaluating any of the cloud heights, including the shadow rays.
    .replace('float f=.95, w=.78, sum=0.;',`
      q+=.0062*sin(21.7*q.yzx+13.3*q.zxy)+.0021*sin(57.8*q.zxy-31.7*q);
      float f=.95, w=.78, sum=0.;`)
    .replace('2.37*air+vec3(.32,.15,.27)','2.37*air+vec3(.32,.15,.27)+.091*(bank-.5)');
  if(!result.includes('waterPattern=swellField') || result.includes('gas,p*9.') || result.includes('wisps(p*3.1')){
    throw Error('Planet shader is missing the Paradise ocean surface');
  }
  return result;
}
