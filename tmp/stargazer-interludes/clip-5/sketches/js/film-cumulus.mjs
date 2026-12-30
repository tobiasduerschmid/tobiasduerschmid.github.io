// The volume shares its voxel centres and wind track with paradise/cloudbank.py.
import * as T from '/three/three.module.js';

export async function eveningCloud(){
  const response=await fetch('/assets/clip5/sets/evening-cumulus.bin');
  if(!response.ok)throw Error('Missing the Paradise cloud volume');
  const data=new Uint8Array(await response.arrayBuffer());
  if(data.length!==576*112*176)throw Error('Incomplete Paradise cloud volume');
  const texture=new T.Data3DTexture(data,576,112,176);
  texture.format=T.RedFormat;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export const vapour=`
  uniform highp sampler3D cumulus;
  const vec3 spacing=1./vec3(230.4,44.8,70.4);
  // As in Blender, Y points out to sea and Z points up.
  vec3 cloudAxes(vec3 v){return vec3(v.x,-v.z,v.y);}
  float fog(vec3 p){return textureLod(cumulus,p,0.).r;}
  bool cloudRay(vec3 dir,out vec3 start,out vec3 stepRay){
    if(dir.z>=-.32 || dir.y<.018 || dir.y>.395)return false;
    vec3 slope=cloudAxes(dir)/(-dir.z);
    start=(slope*181.8-vec3(204.*wind-38.2,181.8,4.8))*spacing;
    stepRay=slope*44.8*spacing;
    return max(start.x,start.x+stepRay.x)>0. && min(start.x,start.x+stepRay.x)<1.;
  }
  float starlight(vec3 dir){
    vec3 p,d;
    if(!cloudRay(dir,p,d))return 1.;
    float column=0.;
    for(int i=0;i<16;i++)column+=fog(p+d*((float(i)+.5)/16.));
    return exp(-.89*column);
  }
`;

export const scatter=`
  vec3 throughCloud(vec3 dir,vec3 background,float sunward){
    vec3 p,d;
    if(!cloudRay(dir,p,d))return background;
    vec3 light=cloudAxes(sunRay)*spacing;
    float transmission=1.;
    vec3 radiance=vec3(0.);
    // Light reaches the higher towers after the condensation base goes cold.
    float lastLight=smoothstep(-.142,.018,altitude);
    float red=smoothstep(-.052,.14,altitude);
    vec3 fire=mix(vec3(1.3,.096,.028),vec3(1.53,.622,.213),red);
    float forward=.61+3.4*sunward*sunward;
    const int steps=32;
    for(int i=0;i<steps;i++){
      vec3 q=p+d*((float(i)+.5)/float(steps));
      float depth=fog(q);
      if(depth<.003)continue;
      float opacity=1.-exp(-depth*(17.4/float(steps)));
      // Sample toward the sun, spending the most detail at the silver edge.
      float shadow=.72*fog(q+light*.81)+1.42*fog(q+light*2.1)
                   +3.1*fog(q+light*4.6)+5.4*fog(q+light*8.8)
                   +7.8*fog(q+light*15.3)+10.8*fog(q+light*24.2);
      float beam=exp(-.55*shadow)+.092*exp(-.137*shadow);
      float day=smoothstep(-.065,.035,altitude+.076*q.z);
      vec3 ambient=mix(vec3(.001,.002,.008),vec3(.043,.061,.118),lastLight);
      vec3 bounce=vec3(.068,.017,.012)*(1.-q.z)*lastLight;
      float direct=beam*day*forward+.038*lastLight;
      radiance+=(ambient*(.45+.84*q.z)+bounce+fire*direct)*transmission*opacity;
      transmission*=1.-opacity;
      if(transmission<.006)break;
    }
    return background*transmission+radiance;
  }
`;
