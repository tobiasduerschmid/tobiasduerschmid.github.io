import * as T from '/three/three.module.js';
import {lidSegments} from './crew/lids.mjs';
import {canthus} from './crew/canthus.mjs';

// The eye as an optical body: a clear bulging cornea that mirrors the lamps that are really there and refracts their light onto
// the iris beneath it; a white that is wet tissue, shaded by the two lids; the rim between them; the line of tears on the lower lid.
// Round 2 (30 December 2026) rewrote reflection, iris, white and shading; the refraction (behindCornea, onIris) is the older one.

// Per person: the iris (linear colour of its lit fibres, sampled from the front painting), the pupil's radius as a share of the
// iris under the portrait key, how far the lashes stand out before the lid (mm: they shade the eye and hide part of what it mirrors), and the phase that makes the fibres that person's own. Both eyes and every lens share them.
const optics={
  sophia: {pupil:.285,fringe:4.0,phase:1.73,iris:[.0205,.0097,.0068]},
  mara:   {pupil:.270,fringe:4.6,phase:3.92,iris:[.0500,.0185,.0037]},
  malik:  {pupil:.250,fringe:3.4,phase:5.14,iris:[.0260,.0105,.0043]},
  captain:{pupil:.262,fringe:1.2,phase:2.47,iris:[.0300,.0130,.0058]}
};

// Epic's scanned iris and white of the eye (tools/sets/eyes/eye_scan.py), one picture for everybody; colours stay each person's own.
let scan=null;
export function eyeScan(assets){
  return scan??=new T.TextureLoader().loadAsync(assets.face('eye-scan.png')).then(map=>{
    map.anisotropy=8;
    return map;
  }).catch(()=>null);
}
/** Gives the eyes of one person the scan; without it they keep the grown pattern. */
export function wearScan(finishes,map){
  if(!map)return;
  for(const finish of finishes){
    finish.uniforms.eyeScan={value:map};
    finish.defines.EYE_SCAN=1;
  }
}

export function prepareCornea(finish,cabinMap,key){
  finish.defines.CORNEA=1;
  const profile=optics[key]??{pupil:.27,phase:1.,iris:[.04,.018,.008]};
  finish.uniforms.pupilRatio={value:profile.pupil};
  finish.uniforms.tissuePhase={value:profile.phase};
  finish.uniforms.stroma={value:profile.iris};
  finish.uniforms.lashReach={value:profile.fringe??3.};
  finish.uniforms.pupilWidth={value:0};
  // &eyeview=1…: one term of the eye alone, for looking at causes (lab only).
  const view=Number(new URLSearchParams(globalThis.location?.search??'').get('eyeview'));
  if(view)finish.defines.EYE_VIEW=view;
  // &lamps=true: every lamp mirrored with its own size and light, nothing added (to be the only way once the lamps' sizes are fitted).
  if(new URLSearchParams(globalThis.location?.search??'').get('lamps')==='true')finish.defines.LAMP_TRUE=1;
  // &shell=0: without Epic's occlusion shell.
  if(new URLSearchParams(globalThis.location?.search??'').get('shell')==='0')finish.defines.NO_SHELL=1;
  if(cabinMap){
    const {width,height}=cabinMap.image;
    finish.uniforms.cabinMap={value:cabinMap};
    Object.assign(finish.defines,{
      ENVMAP_TYPE_CUBE_UV:1,CUBEUV_TEXEL_WIDTH:1/width,CUBEUV_TEXEL_HEIGHT:1/height,
      CUBEUV_MAX_MIP:(Math.log2(height)-2).toFixed(1)
    });
  }
}

/** The pupils of one person: DIAMETER of the opening in the iris in millimetres (`pose.pupil`); without one they answer the room's light alone. */
export function dilate(finishes,diameter){
  for(const {uniforms} of finishes)uniforms.pupilWidth.value=diameter>0?Math.min(8,Math.max(1.8,diameter)):0;
}

export function ocularMaterial(lighting,sources,sourceCount){
  return `
  ${lighting}
  uniform vec3 center;
  uniform vec3 upperEdge[${lidSegments+1}],lowerEdge[${lidSegments+1}];
  uniform mat3 eyeToHead;
  uniform float irisRadius,filament[${sourceCount+1}];
  uniform float pupilRatio,pupilWidth,tissuePhase,lashReach;
  uniform vec3 stroma;
  varying mat3 eyeWorld;
  ${sources}
  ${canthus}
  // A lamp seen in the wet surface. A lamp of angular radius s whose light a white card returns with brightness 1 has itself the
  // brightness 1/s²; the tear film mirrors 2.5 % of it. A soft lamp shows as its own shape, one per lamp, brighter where the bulb
  // stands behind the cloth (filament: how much). The pixel's cone widens edges and cores and takes their height down
  // by the same amount, so the light in them is the same in a close-up and across the table.
  float lampImage(vec3 ray,Ray source,float cone,float bulb){
    float facing=dot(source.direction,ray);
    if(facing<.3)return 0.;
    vec3 across=normalize(cross(vec3(.002,1.,0.),source.direction));
    vec3 rise=cross(source.direction,across);
    float s=max(.05,source.span);
    vec2 d=vec2(dot(across,ray),dot(rise,ray))/s;
    float c=cone/s,edge=.17+1.1*c;
    #ifdef SOPHIA_EYES
      // Same solid angle as the diffuser. The bulb is visible through
      // it as a small central region of higher radiance. Integrate the
      // incoming cone at the pixel, including the oblique view.
      vec2 edges=abs(d*vec2(1.,1.12));
      float dist=pow(edges.x*edges.x*edges.x+edges.y*edges.y*edges.y,1./3.);
      float blur=.14+c;
      float panel=(1.-smoothstep(.91-blur,.91+blur,dist))/(1.+c*c);
      float pin=smoothstep(10.,16.,bulb);
      float compact=1.-smoothstep(.195,.31,s);
      float emitter=max(compact,pin);
      float width=mix(emitterWidth,.014,pin)+.57*c*c;
      float hot=exp(-dot(d,d)/width)/width;
      float direct=smoothstep(.3,.45,facing)*lampReflectance/(s*s);

      float brightness=mix(.27,1.,emitter);
      return direct*mix(panel,hot,.75*emitter)*brightness*mix(1.,1.81,pin);
    #else
    #ifdef LAMP_TRUE
    // The lamp's own even picture in the tears: a soft field with round corners. Where a bulb shows through the cloth (filament) part of the
    // same light gathers in its middle. Its mean is 1 whatever the bulb: nothing is added to what the lamp gives the skin.
    vec2 q=abs(d*vec2(1.,1.12));
    float round_=pow(q.x*q.x*q.x+q.y*q.y*q.y,1./3.);
    float rim=.10+1.1*c;
    float cloth=1.-smoothstep(.88-rim,.88+rim,round_);
    float hot=.45*bulb/(bulb+3.),wide=.10+c*c;
    float core=hot/wide*exp(-dot(d,d)/wide);
    return smoothstep(.3,.45,facing)*min(1.6,.0137/(s*s))*((1.-hot)*cloth+core);
    #else
    // Until the lamps have the sizes fitted to the paintings (builder light): the older picture, which gathers more light than the lamp gives.
    // The key hangs behind a cloth: in the tears one soft bright field with round corners, brightest where the bulb stands behind the
    // cloth and running out towards its edge. The small lamp set beside the lens for the eyes alone (a strong bulb) is a round soft disk.
    float single=smoothstep(8.,12.,bulb);
    vec2 q=abs(d*vec2(1.,1.12));
    float round_=pow(q.x*q.x*q.x+q.y*q.y*q.y,1./3.);
    float rim=.13+1.1*c;
    float cloth=(1.-smoothstep(.74-rim,.74+rim,round_))*(.55+.75*exp(-dot(d,d)/(.30+c*c)));
    float opening=mix(cloth,1.-smoothstep(.62-2.*edge,.62+2.*edge,length(d)),single);
    float r2=mix(.075,.055,single),wide=r2+c*c;
    vec2 pane=d-vec2(0.,.12)*(1.-single);
    float core=r2/mix(r2,wide,.45)*exp(-dot(pane,pane)/wide);
    float level=min(.62,.0137/(s*s));
    // Only a strong lamp shows its bulb through the cloth; a weak fill is an even, dim panel. Across the table the lamp for the
    // eyes is three pixels wide: there its whole disk glows, as a bright point spreads in a lens.
    float shine=mix(smoothstep(.35,1.3,source.energy.g),1.,single);
    float panel=mix(1.5+1.15*min(bulb,6.)*shine,mix(3.,17.,smoothstep(.10,.30,c)),single);
    return smoothstep(.3,.45,facing)*level*(panel*opening+mix(7.+2.6*min(bulb,6.),6.+4.*min(bulb,12.),single)*core*shine);
    #endif
    #endif
  }
  // The portable lamp has a 72 mm glowing cylinder, a filament at its
  // centre, and a brighter ribbed band under the cap. Integrate its angular
  // footprint with a soft pixel kernel on the front of the cornea.
  vec3 lampReturn(vec3 ray,float footprint){
    vec3 centre=lamp-P;
    float t=dot(centre.xz,ray.xz)/max(.01,dot(ray.xz,ray.xz));
    if(t<=.01)return vec3(0.);
    vec3 offset=ray*t-centre;
    float distance=length(offset.xz);
    float blur=clamp(footprint*t,.005,.087);
    float core=exp(-distance*distance/(.00039+blur*blur));
    float shade=exp(-distance*distance/(.00146+blur*blur));
    float tube=1.-smoothstep(.088-.5*blur,.103+blur,abs(offset.y));
    float crown=exp(-pow(abs(offset.y-.09)/(.021+blur),2.));
    // The frosted cylinder is itself the lamp the face is lit by: its
    // whole face has the luminance that gives that light (about ninety
    // times a white card beside the eye), the filament shows through it.
    float strength=1.22*core*tube+.75*shade*tube+.57*shade*crown;
    float focus=.036/sqrt(.001296+.59*blur*blur);
    float level=max(.0,warmth*practical*bulbGain);
    return strength*focus*vec3(1.,.706,.448)*min(level,sqrt(level));
  }
  // Anterior eye optics in a common iris scale. Fit the clear corneal
  // dome as z = apex - r²/K. At the limbus continue into the original globe.
  // See Chiang & Burley, Plausible Iris Caustics and Limbal Arc Rendering.
  uniform float curvature;
  float depthToIris(vec2 point){
    return max(0.,3.52-dot(point,point)/curvature);
  }
  vec2 behindCornea(vec3 p,vec3 n,vec3 v,out vec3 surface){
    // The transparent cornea is wider than the pigmented annulus.
    // Retain its physical width as the iris diameter changes. In
    // particular the limbus must still refract rays at an oblique view.
    float radius=length(p.xy);
    float aperture=1.-smoothstep(5.55,7.17,radius);
    vec3 uvNormal=normalize(transpose(eyeWorld)*n);
    vec3 localCap=normalize(vec3(2.*p.xy,curvature));
    float window=smoothstep(3.8,8.25,p.z);
    vec3 cap=normalize(mix(uvNormal,localCap,aperture*window));
    surface=normalize(eyeWorld*cap);
    #ifdef SOPHIA_EYES
      // The normal of the smooth anterior tear film. A conic over
      // the sampled globe, continuous into the sclera at its skirt.
      float domeWeight=1.-smoothstep(6.956,7.56,radius);
      float convexity=mix(.63,1.11,smoothstep(5.76,7.38,radius));
      vec3 filmNormal=normalize(vec3(2.*p.xy,sqrt(max(8.,curvature*curvature-4.*convexity*radius*radius))));
      surface=normalize(eyeWorld*mix(uvNormal,filmNormal,domeWeight*window));
    #endif
    // The separation between the two surfaces varies through the
    // corneoscleral junction. Use the same refracted ray across it.
    vec3 ray=refract(-(transpose(eyeWorld)*v),cap,1./1.376);
    float travel=min(5.14,depthToIris(p.xy)/max(.139,-ray.z));
    vec2 hit=p.xy+ray.xy*travel*window;
    return hit*(5.895/irisRadius)-vec2(0.,.05);
  }

  // Refract a bundle from one fixture through the front of the cornea
  // to the tissue. The derivative of its footprint gives the concentration
  // of light on the iris. The reflected catchlight is a separate path.
  float onIris(vec2 point,vec3 light,float width,vec2 relief){
    if(light.z<=.02)return 0.;
    const float eta=1./1.376;
    const float air=1.-eta*eta;
    float curve=2./curvature;
    vec2 entry=point;
    float density=0.;
    // Two damped Newton corrections of the surface intersection. Light
    // arriving through the opaque edge cannot enter the clear aperture.
    for(int k=0;k<3;k++){
      vec2 slope=curve*entry;
      float norm2=1.+dot(slope,slope);
      float facing=light.z+dot(light.xy,slope);
      float root=sqrt(air*norm2+eta*eta*facing*facing);
      float u=(root-eta*facing)/norm2;
      float axial=eta*light.z+u;
      vec2 refracted=(eta*light.xy+u*slope)/axial;
      vec2 derivative=((air*slope+eta*eta*facing*light.xy)/root-eta*light.xy-2.*u*slope)/norm2;
      float depth=depthToIris(entry);
      mat2 ratio=mat2(u)+outerProduct(slope-refracted,derivative);
      mat2 jac=mat2(1.)+outerProduct(refracted,slope)-depth*curve/axial*ratio;
      float area=max(.133,determinant(jac));
      if(k<2){
        vec2 error=entry-depth*refracted-point;
        mat2 adj=mat2(jac[1].y,-jac[0].y,-jac[1].x,jac[0].x);
        entry-=.93*clamp(adj*error/area,vec2(-2.9),vec2(2.9));
      }else{
        float cone=clamp(width*depth,.23,.98);
        float open=1.-smoothstep(5.47-cone,6.19+cone,length(entry));
        float cosine=clamp(facing*inversesqrt(norm2),0.,1.);
        float trans=.975*(1.-pow(1.-cosine,5.));
        // Slope of the local stroma affects only light reaching the tissue.
        // The wet reflection still follows the smooth anterior surface.
        float facet=(1.-dot(refracted,relief))*inversesqrt(1.+dot(relief,relief));
        density=open*trans*max(0.,facing)*clamp(facet,.52,1.48)/mix(area,1.,.32*width);
      }
    }
    return min(2.65,density);
  }

  // The two lid margins where they cross this meridian of the orbit:
  // heights of the upper and lower rim, and how far each stands in front
  // of the point on the globe. Millimetres in the head's frame, measured
  // on the posed skin, so a blink, a squint and a turned eye all shade.
  void lidRims(vec3 orbital,out vec2 height,out vec2 proud){
    vec4 edge=vec4(upperEdge[0].yz,lowerEdge[0].yz);
    for(int i=0;i<${lidSegments};i++){
      vec2 left=vec2(upperEdge[i].x,lowerEdge[i].x);
      vec2 right=vec2(upperEdge[i+1].x,lowerEdge[i+1].x);
      vec2 amount=clamp((orbital.x-left)/max(vec2(.07),right-left),0.,1.);
      edge.xy=mix(edge.xy,upperEdge[i+1].yz,amount.x);
      edge.zw=mix(edge.zw,lowerEdge[i+1].yz,amount.y);
    }
    height=edge.xz;
    proud=max(vec2(.6),edge.yw-orbital.z);
  }
  // Share of a fixture that passes both lids and their lashes on its way
  // to this point (or, read backwards, of a reflection on its way out).
  // A rim that stands t in front of the globe throws its shadow t·tan
  // of the light's elevation down the white. The lashes reach about
  // lashReach millimetres farther and stop a third of the light.
  float pastLids(vec2 height,vec2 proud,vec3 orbital,vec3 towards,float span){
    float h=height.x-orbital.y,b=orbital.y-height.y;
    float slope=towards.y/max(.18,towards.z);
    float soft=.3+1.9*span;
    float upper=smoothstep(-soft,soft,h-proud.x*slope);
    float lower=smoothstep(-soft,soft,b+proud.y*slope);
    float fringe=smoothstep(-1.4,1.4,h-(proud.x+lashReach)*slope);
    float lowerFringe=smoothstep(-1.2,1.2,b+(proud.y+3.)*slope);
    return upper*lower*mix(.64,1.,fringe)*mix(.84,1.,lowerFringe);
  }
  #ifdef SOPHIA_EYES
  // At a grazing angle the upper shadow sweeps over several millimetres
  // of the white. Measure the apparent edge in the source's plane. The
  // disk projects a wider penumbra the deeper the rim stands above it.
  float diffusedRim(float original,vec2 height,vec2 proud,vec3 orbital,
                    vec3 towards,float span,float white){
    float z=max(.18,towards.z);
    vec2 stepTo=vec2(height.x-orbital.y,orbital.y-height.y);
    vec2 altitude=vec2(towards.y,-towards.y);
    vec2 ray=stepTo*z-proud*altitude;
    vec2 spread=span*sqrt(stepTo*stepTo+proud*proud);
    vec2 width=max(vec2((.30+1.9*span)*z),1.6*spread+vec2(0.45*length(towards.yz)));
    vec2 door=smoothstep(-width,width,ray);
    vec2 fringe=max(vec2(1.4,1.2)*z,width);
    vec2 hairs=smoothstep(-fringe,fringe,ray-vec2(lashReach,3.)*altitude);
    float pass=door.x*door.y*mix(.64,1.,hairs.x)*mix(.84,1.,hairs.y);
    // At about 70 degrees the projected width of a source above the
    // eye triples. Blend into the disk estimate before the upper
    // margin completely hides it.
    float angle=smoothstep(2.72,3.01,towards.y/z);
    return mix(original,pass,white*angle*smoothstep(0.,.18,towards.z));
  }
  #endif
  // How much of the open air in front of the eye a point sees between the two lids and their lashes. Upper lid, brow and lashes make
  // the deep soft shade in the top third of an open eye, the lower lid a thin one at its edge.
  float betweenLids(vec2 height,vec3 orbital){
    float h=max(0.,height.x-orbital.y),b=max(0.,orbital.y-height.y);
    float top=1.-exp(-(h+.1)/3.3),foot=1.-exp(-(b+.35)/.8);
    // Towards both corners the lids also close in from the side; the last three millimetres lie in their angle.
    float a=orbital.x-.5*(upperEdge[0].x+lowerEdge[0].x),c=.5*(upperEdge[${lidSegments}].x+lowerEdge[${lidSegments}].x)-orbital.x;
    float side=max(0.,min(a,c));
    return (.07+.93*top)*(.35+.65*foot)*(1.-.55*exp(-side/3.));
  }
  // Epic's occlusion shell (M_eye_occlusion_unified with the values of MI_eye_occlusion_unified, read out of the material's node graph by
  // film/crew-check/eyes/a1/graph.py): a thin skin over the globe, tied to both lids, that takes light off the eye under the upper lid and
  // beside the nose and lets the eye run out into the pink of the rims. Its chart is told from the posed rims (eyes/a1/chart.py: across to .017,
  // down to .06 of the shell's own), so it moves with every blink, look and rig without the mesh.
  float ball(float d,float radius,float hardness){return clamp((1.-d/radius)/(1.-hardness),0.,1.);}
  vec3 lidShell(vec3 orbital,vec2 height){
    float a=.5*(upperEdge[0].x+lowerEdge[0].x),b=.5*(upperEdge[${lidSegments}].x+lowerEdge[${lidSegments}].x);
    float s=clamp((orbital.x-a)/(b-a),0.,1.);
    if(center.x>0.)s=1.-s; // from the temple to the nose
    float u=.165+s*(.935+s*(-1.017+.887*s))-.14*exp(-s/.03);
    float v=clamp((height.x-orbital.y)/max(.2,height.x-height.y),0.,1.); // from the upper lid down
    float outer=u,inner=1.-u,top=v,foot=1.-v;
    float shade=1.-(1.-ball(inner,.2744,.708))*(1.-ball(top,.7504,.4864));
    shade*=(1.-ball(outer,.102,0.))*(1.-ball(inner,.2044,.3824))*(1.-ball(top,.1844,0.))*(1.-ball(foot,.05,0.));
    shade*=shade;
    float near=(1.-ball(outer,.319,.667))*(1.-ball(inner,.2988,.8038))*(1.-ball(top,.33,.78))*(1.-ball(foot,.2624,.734));
    float border=(1.-ball(outer,.088,.114))*(1.-ball(inner,.173,.5333))*(1.-ball(top,.11,.523))*(1.-ball(foot,.1408,.3264));
    float veil=1.-clamp(1.-border+near,0.,1.);
    return mix(vec3(1.),vec3(1.,.9047,.8963),veil)*mix(1.,.901*.75,shade);
  }
  // The practical's orange is brought to the skin's calibrated white point there (film-crew-light, cabinIrradiance).
  const vec3 practicalBalance=vec3(.941,1.374,1.563);

  vec3 unhidden=vec3(0.),passed=vec3(0.); // for &eyeview=7 and 8
  // Light that arrives at the tissue (iris through the cornea, white directly) and the lamps mirrored in the tears.
  vec3 eyeIrradiance(vec3 n,vec3 cap,vec3 v,vec2 iris,vec2 relief,vec3 orbital,out float air,out vec3 reflection){
    vec3 reflected=reflect(-v,cap);
    vec2 height,proud;
    lidRims(orbital,height,proud);
    proud=min(proud,vec2(3.2,2.6));
    mat3 worldToHead=eyeToHead*transpose(eyeWorld);
    air=betweenLids(height,orbital);
    float r=length(iris),white=smoothstep(5.3,6.6,r);
    // The bulging cornea gathers the room's light from a wide cone onto the iris.
    vec3 incident=ambient*vec3(.40)*air*mix(1.9,1.,white);
    #ifdef SOPHIA_EYES
      incident*=mix(.11,1.,white);
    #endif
    float fold=smoothstep(5.5,9.5,center.x<0.?orbital.x:-orbital.x);
    // The shadow map holds the lids too, whose shade is measured exactly here: ask it four millimetres before the globe (as lightBeforeEye does).
    vec3 before=P+.004*normalize(vec3(0.,.1,1.)*worldToHead);
    vec3 rounded=normalize(mix(n,vec3(0.,.1,1.)*worldToHead,.95*fold));
    #ifdef SOPHIA_EYES
      float mirror=pastLids(height,proud*shadowDepth,orbital,worldToHead*reflected,.10);
    #else
      float mirror=pastLids(height,proud,orbital,worldToHead*reflected,.06);
    #endif
    float cone=.5*max(length(dFdx(reflected)),length(dFdy(reflected)));
    // Tears lie thin and uneven on the white: a lamp breaks up there.
    cone=sqrt(cone*cone+.0001+.010*white); // Epic's cornea: roughness .075, refraction 1.41
    float fresnel=1.16+39.*pow(1.-clamp(dot(cap,v),0.,1.),5.);
    fresnel=min(fresnel,6.);
    vec3 bulbs=lampReturn(reflected,cone);
    for(int i=0;i<=${sourceCount};i++){
      bool portable=i==${sourceCount};
      if(!portable&&flux[i].x+flux[i].y+flux[i].z==0.)continue;
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec2 path=emitterPath(i,before,rounded,ray.direction,ray.span,false);
      float access=mix(mix(.146,.009,path.y),1.,path.x);
      vec3 towards=worldToHead*ray.direction;
      float open=pastLids(height,proud,orbital,towards,ray.span);
      #ifdef SOPHIA_EYES
        open=diffusedRim(open,height,proud,orbital,towards,ray.span,white);
      #endif
      // The white scatters light round its terminator as skin does.
      // Towards the nose the globe runs out into the fold beside it, which faces forward again: no edge of a ball shows there.
      vec3 facing=throughSkin(dot(rounded,ray.direction),ray.span);
      if(portable)facing*=practicalBalance;
      float lightIn=0.;
      if(r<6.43){
        vec3 localLight=transpose(eyeWorld)*ray.direction;
        lightIn=onIris((iris+vec2(0.,.05))*(irisRadius/5.895),localLight,ray.span,relief);
        // Light that enters at the rim leaves a glow on the far side.
        float side=clamp(-dot(iris/max(.01,r),localLight.xy),0.,1.);
        lightIn+=.55*exp(-1.1*(r-4.7)*(r-4.7))*side*side*smoothstep(-.16,.31,localLight.z);
      }
      lightIn=1.6*lightIn/(1.+.33*lightIn); // a caustic is bright, not white
      vec3 body=mix(vec3(lightIn)*(portable?practicalBalance:vec3(1.)),facing,smoothstep(5.67,6.43,r));
      vec3 energy=.548*ray.energy*access;
      // As on skin: the narrow blue strips must not turn the white of the eye violet.
      float cold=smoothstep(.1,.6,(ray.energy.b-ray.energy.r)/max(.001,ray.energy.b));
      #ifdef SOPHIA_EYES
        float neutral=mix(.306,.75,white);
      #else
        float neutral=.75;
      #endif
      energy=mix(energy,vec3(dot(energy,vec3(.27,.59,.14)))*vec3(.95,1.,1.05),neutral*cold);
      incident+=energy*body*open*mix(.45,1.,air);
      #ifdef SOPHIA_EYES
        // At the temple the side of the eye sees the lamp past the
        // rim of the orbit. Light entering through the vascular wall
        // returns predominantly in the red part of the spectrum.
        float temporal=smoothstep(.14,.52,sign(center.x)*towards.x);
        float spill=temporal*smoothstep(-.12,.47,towards.z)*mix(.33,1.,open);
        incident+=.66*energy.r*spill*air*(1.-white)*vec3(1.,.57,.115);
      #endif
      // What the lids keep off the white they return in part themselves, in the colour of blood.
      incident+=energy*facing*(1.-open)*vec3(.13,.07,.055)*white;
      vec3 seen=portable?bulbs:ray.energy*lampImage(reflected,ray,cone,filament[i]);
      #ifdef SOPHIA_EYES
        // A highly saturated blue source washes out in the centre
        // of its reflection. The soft fringe still has its colour.
        float burn=max(max(seen.r,seen.g),seen.b);
        seen=mix(seen,vec3(dot(seen,vec3(.26,.58,.16))),.95*smoothstep(.08,1.24,burn));
      #endif
      unhidden+=seen;
      // Nose, brow and hair can stand in the way of a lamp from the side. For one in front of the eye only the lids can, and
      // those are measured above; the shadow map is too coarse for that place.
      reflection+=seen*mix(.05+.75*smoothstep(.72,.90,towards.z),1.,smoothstep(.05,.5,path.x));
    }
    // The room itself in the wet surface: hardly more than a breath, lighter above.
    reflection+=ambient*mix(vec3(.015,.012,.009),vec3(.018,.022,.028),smoothstep(-.25,.6,reflected.y));
    passed=vec3(mirror);
    #ifdef SOPHIA_EYES
      reflection*=mix(1.,fresnel,.56)*mix(1.,mirror,rimWeight)*mix(1.,.22,white);
    #else
      reflection*=fresnel*mirror*mix(1.,.22,white);
    #endif
    // The brightest part of a lamp in the eye keeps its shape and its colour: it runs up to white softly instead of being cut off there.
    float peak=max(reflection.r,max(reflection.g,reflection.b));
    #ifdef SOPHIA_EYES
      float slope=1.-clamp(dot(cap,v),0.,1.);
      reflection*=mix(1.,.73,smoothstep(.08,.5,slope))/(1.+.035*peak);
      // Damping beneath the transparent limbus before the rougher sclera.
      float skirt=smoothstep(3.4,5.4,r)*(1.-smoothstep(6.,7.2,r));
      reflection*=1.-.293*skirt;
      // At the transition from cornea to sclera the tear film
      // scatters the return into a larger solid angle.
      float slant=1.-smoothstep(.17,.62,abs(dot(eyeWorld[2],v)));
      float visibleImage=mix(grazingReturn*6.0,1.,1.-slant);
      float core=smoothstep(.028,.64,peak);
      float narrow=mix(1.05,1.75,core);
      float pupilView=abs(dot(normalize(eyeWorld[2]),v));
      float arc=smoothstep(.75,.965,pupilView);
      float focus=arc*mix(.73,1.,mirror)*smoothstep(.16,.64,ambient);
      reflection*=visibleImage*mix(1.,narrow,focus);
      #ifdef RESOLVED_MENISCUS
        // The resolved film pools around the limbus. Compensate
        // for the wider footprint of a dim source in the tear film.
        reflection*=1.-0.04*(1.-smoothstep(.14,.57,ambient))*(1.-slant);
      #endif
      // Scatter out of the soft limb without dulling the filament.
      float halo=1.-smoothstep(.02,.32,peak);
      reflection*=1.-.52*halo*slant;
    #else
      reflection/=1.+.85*peak;
    #endif
    return incident;
  }
  #ifdef ENVMAP_TYPE_CUBE_UV
    #include <common>
    #include <cube_uv_reflection_fragment>
    uniform sampler2D cabinMap;
    // The 3D set's broad reflection probe is static. Exclude its image of
    // the portable lamp. The real bulb above is sampled at its moving pose.
    vec3 tearFilm(vec3 direction){
      vec3 fromTable=normalize(vec3(-.494,-.193,-.245));
      float portable=smoothstep(.89,.958,dot(direction,fromTable));
      vec3 panel=textureCubeUV(cabinMap,direction,.076).rgb;
      return .073*ambient*(1.-portable)*panel/(1.+.027*panel);
    }
  #endif
  // Recover the height gradient in iris millimetres. This also works in
  // profile, where the pixel footprint on the iris is very anisotropic.
  vec2 stromaSlope(vec2 q,float height){
    vec2 dx=dFdx(q),dy=dFdy(q);
    float area=dx.x*dy.y-dy.x*dx.y;
    vec2 grad=dFdx(height)*vec2(dy.y,-dy.x)+dFdy(height)*vec2(-dx.y,dx.x);
    return clamp(grad*area/max(1.e-10,area*area),vec2(-.27),vec2(.27));
  }
  #ifdef EYE_SCAN
    uniform sampler2D eyeScan;
  #endif
  // Fibres run from a frilled ring near the pupil (the collarette) to the root of the iris, over darker pockets; towards the root
  // the pigment closes to a dark band. Lit and shaded fibres are the relief that the refracted light below falls on.
  vec3 irisInk(vec2 q,out vec2 relief){
    float r=max(.0001,length(q));
    vec2 axis=q/r;
    float pixel=max(length(dFdx(q)),length(dFdy(q)));
    float angular=pixel/max(1.34,r);
    // Adaptation to the room's sustained light, the same in both eyes. A glint, a blink or a near lamp cannot drive it.
    float aperture=5.895*(pupilRatio+.028+.065*(1.-smoothstep(.173,.319,ambient)));
    // Asked for in millimetres. As in Epic's MF_pupilScale the tissue stretches evenly between the pupil's edge and the root of the iris, which
    // stays: the fibres of the scan below are read by that share, t.
    if(pupilWidth>0.)aperture=min(.5*pupilWidth/irisRadius,.86)*5.895;
    float t=clamp((r-aperture)/(5.895-aperture),0.,1.);
    float phase=tissuePhase+.753*sign(center.x);
    #ifdef EYE_SCAN
      // The scan turned by this eye's own angle; its pupil opens and closes with the room.
      float turn=1.7*phase,cs=cos(turn),sn=sin(turn);
      vec2 dir=vec2(cs*axis.x+sn*axis.y,cs*axis.y-sn*axis.x);
      vec2 at=dir*mix(.133,.467,t);
      vec3 cell=texture2D(eyeScan,vec2(.25,.5)+vec2(.5,1.)*at).rgb;
      vec2 lean=(cell.gb-.5)*2.;
      float in_=smoothstep(.02,.12,t)*(1.-smoothstep(.93,1.,t));
      relief=clamp(1.5*in_*vec2(cs*lean.x-sn*lean.y,sn*lean.x+cs*lean.y),vec2(-.45),vec2(.45));
      float fibres=mix(1.,2.*cell.r,in_);
      // Round the pupil the pigment is denser and warmer; towards the root it closes to a soft dark band.
      float depth_=pow(max(.02,fibres),1.75)*mix(.72,1.,smoothstep(.05,.42,t))*mix(1.,.34,smoothstep(.55,1.,t))
        // Epic's limbal ring: from .78 of the iris outwards, soft over a tenth, .58 of the light.
        *mix(1.,.58,smoothstep(.68,.88,r/5.895));
      vec3 warmth_=mix(vec3(1.10,.92,.80),vec3(.97,1.04,1.10),smoothstep(.1,.5,t));
      warmth_=mix(warmth_,vec3(.93,1.08,1.22),clamp(.7*(fibres-1.05),0.,.6));
      float edge_=clamp(pixel*.8,.06,.6);
      float rag=.16*(cell.r-.5);
      #ifdef SOPHIA_EYES
        float radial=grain(vec3(37.*axis,phase+2.*t))-.5;
        float streak=radial*in_*(1.-smoothstep(1.,2.8,37.*angular));
        float frill=smoothstep(.03,.2,t)*(1.-smoothstep(.25,.55,t));
        float roughHeight=max(.11,1.05*depth_)*(1.+.21*frill+.766*streak);
        vec3 ochre=stroma*warmth_*vec3(1.209,.912,.844);
        float mask=smoothstep(-edge_,edge_,r-aperture-rag);
        return mix(vec3(.0009,.0007,.0007),ochre*roughHeight,mask);
      #else
        return mix(vec3(.0009,.0007,.0007),stroma*max(.08,1.18*depth_)*warmth_,smoothstep(-edge_,edge_,r-aperture-rag));
      #endif
    #endif
    float pocket=grain(vec3(7.*axis,phase+.8*t))-.5;
    float bundle=grain(vec3(17.*axis+1.2*pocket,2.*phase+1.4*t))-.5;
    bundle*=1.-smoothstep(.9,2.4,17.*angular);
    float fibre=grain(vec3(46.*axis+2.*bundle,phase-1.6*t))-.5;
    fibre*=1.-smoothstep(.9,2.2,46.*angular);
    float ring=t-.27-.12*pocket-.06*bundle;
    float collar=exp(-150.*ring*ring);
    float crypt=smoothstep(.10,.36,pocket-.3*bundle)*smoothstep(.2,.4,t)*(1.-smoothstep(.65,.85,t));
    float height=(.055*collar+.03*bundle+.012*fibre-.08*crypt)*(1.-smoothstep(.8,1.,t))*smoothstep(0.,.06,t);
    relief=stromaSlope(q,height);
    float density=1.+1.05*bundle+.95*fibre+.35*pocket+.42*collar-.45*crypt;
    // Near the pupil the pigment behind shows through: warmer, a little darker.
    density*=mix(.78,1.,smoothstep(.02,.24,t));
    density*=1.-.72*smoothstep(.70+.05*pocket,1.,t);
    vec3 hue=mix(vec3(1.),vec3(.93,1.10,1.28),clamp(.5*collar+.6*max(fibre,0.),0.,1.));
    float width=clamp(pixel*.8,.10,.6);
    float open=smoothstep(-width,width,r-aperture+.10*bundle+.05*pocket);
    return mix(vec3(.0009,.0007,.0007),stroma*max(.12,density)*hue,open);
  }
  // Integrate a fine vessel over the projected pixel. Both the width
  // and the depth of colour diminish along its course to the limbus.
  float capillary(float distance,float width){
    float footprint=.44*fwidth(distance);
    float variance=width*width+footprint*footprint;
    return width*inversesqrt(variance)*exp(-distance*distance/variance);
  }
  float vesselFork(vec2 xy,float source,float phase){
    float t=clamp((12.8-xy.x)/6.7,0.,1.);
    float width=mix(.064,.022,t);
    float bend=.384*sin(phase+3.8*t)+.138*sin(17.*t-phase);
    float offset=xy.y-source-bend;
    float branch=smoothstep(.263,.941,t)*(.86+.29*sin(21.*t+phase));
    float tip=capillary(offset, width);
    float twig=capillary(offset-branch,.57*width)*smoothstep(.24,.53,t);
    return (tip+.663*twig)*(1.-smoothstep(.78,.993,t));
  }
  // The white: collagen under a thin wet skin that carries more blood towards both corners.
  vec3 scleraInk(vec3 p,vec3 orbital,float r){
    float vessels=grain(p*vec3(.41,1.93,.53));
    float phase=tissuePhase+.753*sign(center.x)+1.41*sign(p.x);
    vec2 xy=vec2(abs(p.x),p.y+.353*(vessels-.5));
    float trunk=vesselFork(xy,.48+.74*cos(phase),phase);
    float lowerTwig=vesselFork(xy,-1.86+.47*sin(phase),phase+1.839);
    float vein=smoothstep(5.84,8.4,r)*(trunk+.76*lowerTwig);
    // Distance to the nearer corner of the opening, in millimetres.
    float a=orbital.x-.5*(upperEdge[0].x+lowerEdge[0].x),b=.5*(upperEdge[${lidSegments}].x+lowerEdge[${lidSegments}].x)-orbital.x;
    bool noseFirst=center.x<0.;
    float nose=noseFirst?b:a,temple=noseFirst?a:b;
    float blood=max(1.-smoothstep(1.,9.,abs(nose)),.8*(1.-smoothstep(.5,6.,abs(temple))));
    vec3 sclera=vec3(.435,.362,.340);
    #ifndef EYE_SCAN
    sclera=mix(sclera,vec3(.375,.205,.18),.8*blood*(.75+.5*vessels));
    sclera-=vec3(.035,.13,.13)*min(1.,1.2*vein);
    #endif
    #ifdef EYE_SCAN
      // Fine vessels, the pinker rim and the cloudy white of the scan, laid on by the angle from the axis of the eye.
      float bend=asin(clamp(length(p.xy)/max(1.,length(p)),0.,1.)),spin=1.3*tissuePhase+2.1*sign(center.x);
      vec2 way=p.xy/max(.001,length(p.xy))*bend*(.165/.506);
      way=vec2(cos(spin)*way.x+sin(spin)*way.y,cos(spin)*way.y-sin(spin)*way.x);
      vec3 seen=texture2D(eyeScan,vec2(.75,.5)+vec2(.5,1.)*clamp(way,vec2(-.40),vec2(.40))).rgb*1.25;
      // Epic's white times its own multiplier; from .2 of the chart on, soft over .15, its corner colour; round the cornea a breath of blue.
      sclera=vec3(.505,.499,.497)*pow(seen,vec3(2.2))*vec3(1.10,1.078,1.078);
      float out_=length(way);
      sclera*=mix(vec3(1.),vec3(.65,.5525,.5525),smoothstep(.125,.275,out_));
      sclera*=mix(vec3(1.),vec3(.85,.892,1.),.5*(1.-smoothstep(.20,.24,out_)));
    #endif
    #ifndef EYE_SCAN
    sclera*=.92+.09*grain(p*1.33)+.05*grain(p*3.74);
    #endif
    // Towards the nose the white runs into the rosy tissue of the corner (lidEdge in film-crew-margin.mjs goes on from here).
    sclera=mix(vec3(.47,.375,.35),sclera,smoothstep(4.,8.5,nose));
    // The globe turns away and the lids close in towards both corners.
    sclera*=mix(.55,1.,smoothstep(0.,4.5,temple))*mix(.85,1.,smoothstep(0.,3.,nose));
    // Under the clear rim of the cornea the white runs out into the dark of the chamber: soft and grey-blue, no drawn line.
    #ifndef EYE_SCAN
    sclera*=mix(vec3(.60,.66,.74),vec3(1.),smoothstep(5.8,7.5,r));
    #endif
    #ifdef SOPHIA_EYES
      vec3 blushSclera=mix(vec3(1.),vec3(1.05,.86,.83),blood);
      sclera*=vec3(1.012,.835,.77)*blushSclera;
      sclera*=vec3(1.)-1.24*vec3(.03,.22,.24)*min(1.,1.3*vein);
    #endif
    return sclera;
  }
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    vec3 p=(local-center)*1000.;
    vec3 orbital=eyeToHead*p;
    vec3 cap;
    vec2 q=behindCornea(p,n,V,cap);
    float r=length(q),front=step(5.,p.z);
    vec2 relief;
    vec3 tissue=irisInk(q,relief);
    #ifdef EYE_SCAN
      #ifdef SOPHIA_EYES
        // Variation at the rim of the iris and the bluish translucency
        // of the limbus round it. Both turn with the eye.
        float edgeDist=r+.084*(grain(vec3(q*1.7,1.4))-.5);
        float raised=smoothstep(.06,.75,abs(dot(eyeWorld[2],V)));
        float edge=6.055-raised*0.09;
        float width=mix(.535,0.66,raised);
        float iris=(1.-smoothstep(edge-width,edge+width,edgeDist))*front;
      #else
        float iris=(1.-smoothstep(5.6,6.3,r))*front;
      #endif // sharper than Epic's mask (.063 of the chart, two millimetres): in the paintings the iris ends within half a millimetre
    #else
      float iris=(1.-smoothstep(5.55,6.35,r))*front;
    #endif
    vec3 pigment=mix(scleraInk(p,orbital,r),tissue,iris);
    // The limbal ring: the rim of the clear cornea seen at a slant.
    float limbal=(r-5.7)/.85;
    #ifndef EYE_SCAN
      pigment*=1.-.48*exp(-limbal*limbal)*front;
    #endif
    vec3 glint=vec3(0.);
    float air;
    vec3 incoming=eyeIrradiance(n,cap,V,q,relief,orbital,air,glint);
    #ifdef SOPHIA_EYES
      // Only light actually falling on the globe can scatter to
      // the margin. The occluded environment is already in incoming.
      float scatter=ambient/(ambient+.21);
      float incidence=clamp(dot(V,cap),0.,1.);
      vec3 irisLight=incoming*.756+vec3(.534)*scatter*air;
      float fluxLevel=dot(incoming,vec3(.27,.59,.14));
      float dim=1.-smoothstep(.16,1.01,fluxLevel);
      irisLight+=.55*dim*scatter*air;
      float trans=smoothstep(.1,.95,incidence);
      float limbusShade=exp(-pow(abs((r-6.18)/.68),2.))*front;
      pigment*=1.-.153*limbusShade;
      float oblique=1.-abs(dot(normalize(eyeWorld[2]),V));
      float path=1.-exp(-5.*oblique);
      float wall=1.-smoothstep(.1,.66,dot(eyeWorld[2],V));
      // The oblique optical path is longer through pigmented fibres.
      vec3 transmission=mix(vec3(1.),vec3(.716,.892,1.),path);
      float side=sign(center.x)*dot(eyeWorld[0],V);
      float far=smoothstep(.04,.42,-side);
      float facingEye=dot(eyeWorld[2],V);
      float hood=smoothstep(.57,.91,facingEye);
      float indoor=smoothstep(.15,.54,ambient);
      float density=0.83*mix(1.,0.85,smoothstep(.016,.25,oblique));
      irisLight*=transmission*mix(1.,density,hood*indoor);

      irisLight*=mix(vec3(1.),vec3(1.14,.942,.85),hood*indoor*(1.-.72*far));
      #ifdef RESOLVED_MENISCUS
        irisLight*=1.+0.2*hood*indoor*far*vec3(.89,-.32,-.21);
        incoming.r*=1.-mix(0.01,0.009,indoor)*hood;
      #endif
      float catchment=(1.-smoothstep(.11,.29,oblique))*smoothstep(.24,.8,incidence);
      incoming*=mix(vec3(1.),vec3(1.18,0.98,0.97),catchment*indoor);
      incoming*=1.-0.19*far*hood*indoor*(1.-smoothstep(7.4,11.,abs(orbital.x)));
      float surround=(1.-indoor)*hood*incidence;
      float outer=smoothstep(.045,.34,side);
      incoming*=mix(vec3(1.),vec3(1.29,1.38,1.35),surround*mix(0.1,1.,outer));
      float sideLight=smoothstep(.02,.27,oblique);
      float inward=smoothstep(2.4,6.6,-sign(center.x)*orbital.x);
      float hidden=sideLight*inward;
      float transition=exp(-pow(abs((r-7.4)/2.1),2.));
      incoming*=1.-.3*transition*hidden;
      // The light of a far rim diffuses in the sclera before
      // leaving it. A lit patch shows through a thin cover of vessels.
      incoming*=1.-.17*sideLight*smoothstep(4.95,7.2,r)*inward;
      incoming=mix(incoming*mix(.76,1.,trans)*mix(1.,1.15,wall),irisLight,iris);
      incoming*=1.-0.26*wall*(1.-iris);
    #endif
    vec3 radiance=pigment*incoming;
    vec3 plate=normalize(pagePosition-P);
    vec3 pale=mix(page,vec3(dot(page,vec3(.27,.59,.14)))*vec3(1.02,1.,.98),.8*(1.-iris));
    radiance+=pale*pigment*.51*air*max(0.,dot(n,plate));
    glint+=page*.331*lobe(cap,plate,V,671.);
    #ifdef ENVMAP_TYPE_CUBE_UV
      glint+=tearFilm(reflect(-V,cap))*air;
    #endif
    vec2 height,proud;
    lidRims(orbital,height,proud);
    #if !defined(SOPHIA_EYES) || defined(EYE_VIEW)
    // Where the lens looks up over the edge of the lid the line is seen where the edge ends, up to a millimetre higher on the globe.
    vec3 seenFrom=eyeToHead*transpose(eyeWorld)*V;
    float b=orbital.y-height.y-clamp(-proud.y*seenFrom.y/max(.3,seenFrom.z),0.,1.),gap=height.x-height.y;
    #endif
    #ifndef SOPHIA_EYES
    // Tears stand in the angle between the globe and the lower lid: a round bead about a third of a millimetre high. Being round it
    // mirrors every lamp in front of it somewhere along its height, so it is lit almost all along, brighter where the lid is wettest.
    float thick=max(.55*fwidth(b),.09);
    float bead=(1.-smoothstep(.07,.13+thick,abs(b-.10)))*smoothstep(.5,2.2,gap)*min(1.,.3/thick);
    float wetness=grain(vec3(.75*orbital.x+3.*tissuePhase,1.3,center.x>0.?4.:9.));
    float spill=.34+1.9*smoothstep(.40,.85,wetness);
    vec3 tears=bead*(spill*.36*incoming/max(.25,air)+.6*glint);
    #endif
    #ifndef NO_SHELL
    {
      vec3 shell=lidShell(orbital,height);
      radiance*=shell;
      #ifdef SOPHIA_EYES
        glint*=mix(vec3(1.),shell,.29);
      float lane=orbital.y-height.y;
      float wetLedge=exp(-pow(abs(lane/.73),2.))*smoothstep(.72,2.6,height.x-height.y);
      vec3 tissueBounce=air*(.016+.025*ambient)*vec3(1.,.51,.41);
      radiance+=wetLedge*tissueBounce*iris*smoothstep(3.24,5.4,r);
      #else
        glint*=shell;
      #endif
    }
    #endif
    #ifdef SOPHIA_EYES
      vec3 joined=innerCorner(radiance+glint,orbital,center.x>0.,eyeWorld*transpose(eyeToHead),1.-iris);
      float foldShadow=smoothstep(5.8,7.6,r)*smoothstep(3.,8.,-sign(center.x)*orbital.x);
      float meet=1.-smoothstep(4.86,8.56,fromNose(orbital,center.x>0.));
      float hiddenLimbus=1.-meet;
      joined*=1.-.244*foldShadow*sideLight*(1.-smoothstep(8.04,9.19,abs(orbital.x)))*hiddenLimbus;
      // A vascular border around the limbus is seen through a
      // longer path of tissue at grazing angles.
      float vesselPath=inward*sideLight*smoothstep(4.95,6.95,r)
        *(1.-smoothstep(8.2,9.57,abs(orbital.x)));
      joined*=mix(vec3(1.),vec3(.808,.676,.618),vesselPath*hiddenLimbus);
      float marginExtent=(1.-smoothstep(7.3,8.55,r))*(1.-smoothstep(8.,10.,abs(orbital.x)));
      joined*=1.-.375*inward*sideLight*marginExtent*smoothstep(5.2,6.36,r)*hiddenLimbus;
      gl_FragColor=vec4(joined,reflectionMask);
    #else
      gl_FragColor=vec4(radiance+glint+tears,reflectionMask);
    #endif
    #ifdef EYE_VIEW
      #if EYE_VIEW==1
        gl_FragColor.rgb=.5*incoming;
      #elif EYE_VIEW==2
        gl_FragColor.rgb=glint;
      #elif EYE_VIEW==3
        gl_FragColor.rgb=vec3(air);
      #elif EYE_VIEW==4
        gl_FragColor.rgb=pigment;
      #elif EYE_VIEW==5
        gl_FragColor.rgb=radiance;
      #elif EYE_VIEW==9
        // How near each spot comes to mirroring lamp 0 (yellow) and lamp 1 (blue): full within 6 degrees, gone at 50.
        vec3 m_=reflect(-V,cap);
        vec2 off_=vec2(acos(clamp(dot(illuminate(0,P).direction,m_),-1.,1.)),acos(clamp(dot(illuminate(1,P).direction,m_),-1.,1.)));
        off_=1.-smoothstep(vec2(.1),vec2(.9),off_);
        gl_FragColor.rgb=vec3(off_.xx,off_.y);
      #elif EYE_VIEW==7
        gl_FragColor.rgb=unhidden;
      #elif EYE_VIEW==8
        gl_FragColor.rgb=passed;
      #elif EYE_VIEW==10
        gl_FragColor.rgb=lidShell(orbital,height);
      #elif EYE_VIEW==6
        gl_FragColor.rgb=vec3(gap/12.,b/12.,proud.x/8.);
      #endif
    #endif
  }`;
}
