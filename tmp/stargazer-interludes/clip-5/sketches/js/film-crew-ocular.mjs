import {lidSegments} from './crew/lids.mjs';

// The optical surface follows the articulated globe. Camera sampling and
// actual lamp positions stay shared with the rest of the face.

// Pupil radius as a fraction of the iris under the broad portrait key,
// phase of the synthesized fibres and spread of the wet reflection.
// These describe the person. Both eyes and every lens share one profile.
const optics={
  sophia: {pupil:.302,phase:1.73,spread:.43},
  mara:   {pupil:.283,phase:3.92,spread:.91},
  malik:  {pupil:.259,phase:5.14,spread:1.},
  captain:{pupil:.262,phase:2.47,spread:.64}
};

export function prepareCornea(finish,cabinMap,key){
  finish.defines.CORNEA=1;
  const profile=optics[key]??{pupil:.32,phase:1.,spread:.65};
  finish.uniforms.pupilRatio={value:profile.pupil};
  finish.uniforms.tissuePhase={value:profile.phase};
  finish.uniforms.tearSpread={value:profile.spread};
  // &eyeview=1…: one term of the eye alone, for looking at causes (lab only).
  const view=Number(new URLSearchParams(globalThis.location?.search??'').get('eyeview'));
  if(view)finish.defines.EYE_VIEW=view;
  if(cabinMap){
    const {width,height}=cabinMap.image;
    finish.uniforms.cabinMap={value:cabinMap};
    Object.assign(finish.defines,{
      ENVMAP_TYPE_CUBE_UV:1,CUBEUV_TEXEL_WIDTH:1/width,CUBEUV_TEXEL_HEIGHT:1/height,
      CUBEUV_MAX_MIP:(Math.log2(height)-2).toFixed(1)
    });
  }
}

export function ocularMaterial(lighting,sources,sourceCount){
  return `
  ${lighting}
  uniform vec3 center;
  uniform vec3 upperEdge[${lidSegments+1}],lowerEdge[${lidSegments+1}];
  uniform mat3 eyeToHead;
  uniform float irisRadius,filament[${sourceCount+1}];
  uniform float pupilRatio,tissuePhase,tearSpread;
  uniform vec3 colour;
  varying mat3 eyeWorld;
  ${sources}
  // Upper lamps inside a softbox. Resolve the two narrow luminous
  // openings separately, with the pixel cone folded into each radius.
  // This conserves their energy as the eye moves away from the lens.
  float pinpoint(vec2 delta,float radius,float cone){
    float area=radius*radius;
    float blur=area+cone*cone;
    return (area/blur)*exp(-dot(delta,delta)/blur);
  }
  float inCornea(vec3 ray,Ray source,float panel,float cone,float strength){
    vec3 up=abs(source.direction.y)>.996?vec3(0.,0.,1.):vec3(.002,1.,0.);
    vec3 across=normalize(cross(source.direction,up));
    vec3 rise=cross(across,source.direction);
    float span=max(.007,source.span);
    vec2 delta=vec2(dot(across,ray),dot(rise,ray));
    float front=smoothstep(.41,.73,dot(source.direction,ray));
    // The illuminated aperture in the native fixture is .612 by .242
    // of its enclosing disk. Integrate the rectangle over the pixel cone.
    vec2 halfSize=span*vec2(.54,.261);
    vec2 blur=vec2(cone+.014+.015*tearSpread);
    vec2 panelEdge=1.-smoothstep(halfSize-blur,halfSize+blur,abs(delta));
    vec2 energy=halfSize/max(halfSize,blur);
    float diffuser=panelEdge.x*panelEdge.y*energy.x*energy.y;
    // The large opening sits off centre. Both openings keep their order
    // as the panel crosses the axis, with a small change in foreshortening.
    vec2 slot=delta-vec2(-.324+.079*source.direction.x,-.045)*span;
    // Resolve the active area of a small bulb inside the panel. The
    // sampled area in pinpoint includes the pixel cone at distance.
    float radius=clamp((.094+.02*tearSpread)*span,.018,.047);
    float pin=pinpoint(slot*vec2(.94,1.06),radius,cone);
    float lip=pinpoint((slot+span*vec2(.036,-.068))*vec2(1.18,.81),radius*.78,cone);
    float point=.83*pin+.34*lip;
    vec2 companion=slot-vec2(1.24,.17)*span;
    float lamp2=pinpoint(companion*vec2(1.04,.794),radius*.796,cone);
    float brightness=.74/(.052+.73*span*span);
    float stripe=pinpoint(vec2(.594*delta.x,delta.y+.129*delta.x+.021*span),.161*span,cone);
    float fabric=(.017+.016*tearSpread)*diffuser+(.012+.025*tearSpread)*stripe;
    float core=smoothstep(.128,1.18,source.energy.g);
    float glass=.009*diffuser+strength*(.794*fabric+brightness*((.948+.613*core)*point+.476*lamp2));
    // A plain fixture is a luminous disk of angular radius span. A
    // surface that mirrors 2.5 % shows it at .025/span² of a white card
    // in its light: small lamps are far brighter than the white of the eye.
    float disk=pinpoint(delta,clamp(.7*span,.035,.3),cone);
    float face=min(1.7,.0137/(span*span));
    float radius2=clamp(.21*span,.018,.055);
    float hot=pinpoint(delta,radius2,cone);
    float density=clamp(.163/(.015+span*span),.4,8.);
    return front*mix(face*disk+strength*.884*density*hot,glass,panel);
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
  // five millimetres farther and stop a third of the light.
  float pastLids(vec2 height,vec2 proud,vec3 orbital,vec3 towards,float span){
    float h=height.x-orbital.y,b=orbital.y-height.y;
    float slope=towards.y/max(.18,towards.z);
    float soft=.3+1.9*span;
    float upper=smoothstep(-soft,soft,h-proud.x*slope);
    float lower=smoothstep(-soft,soft,b+proud.y*slope);
    float fringe=smoothstep(-1.4,1.4,h-(proud.x+5.)*slope);
    float lowerFringe=smoothstep(-1.2,1.2,b+(proud.y+3.)*slope);
    return upper*lower*mix(.64,1.,fringe)*mix(.84,1.,lowerFringe);
  }
  // Share of the room's even light that reaches the point between the
  // two rims: each is a wall that hides (1-cos e)/2 of the hemisphere,
  // e its elevation seen from the point. Brow and lashes add to the upper wall.
  float betweenLids(vec2 height,vec2 proud,vec3 orbital){
    float h=max(.02,height.x-orbital.y),b=max(.02,orbital.y-height.y);
    vec2 wall=proud+vec2(2.4,.5);
    return .5*(h*inversesqrt(h*h+wall.x*wall.x)+b*inversesqrt(b*b+wall.y*wall.y));
  }
  // The practical's orange is brought to the skin's calibrated white
  // point there (film-crew-light, cabinIrradiance). Tissue of the eye
  // stands in the same light.
  const vec3 practicalBalance=vec3(.941,1.374,1.563);

  vec3 eyeIrradiance(vec3 n,vec3 cap,vec3 v,vec2 iris,vec2 relief,vec3 orbital,out float mirror,out vec3 reflection){
    vec3 reflected=reflect(-v,cap);
    vec2 height,proud;
    lidRims(orbital,height,proud);
    mat3 worldToHead=eyeToHead*transpose(eyeWorld);
    vec3 incident=ambient*vec3(.38,.36,.332)*betweenLids(height,proud,orbital);
    mirror=pastLids(height,proud,orbital,worldToHead*reflected,.02);
    float footprint=.43*max(length(dFdx(reflected)),length(dFdy(reflected)));
    float sclera=smoothstep(4.12,6.43,length(iris));
    footprint=sqrt(footprint*footprint+.0091*sclera*sclera);
    reflection=ambient*vec3(.019,.021,.024)*smoothstep(-.28,.59,reflected.y);
    vec3 bulb=lampReturn(reflected,footprint);
    for(int i=0;i<=${sourceCount};i++){
      if(i!=${sourceCount}&&flux[i].x+flux[i].y+flux[i].z==0.)continue;
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec2 path=emitterPath(i,P,n,ray.direction,ray.span,false);
      float access=mix(mix(.146,.009,path.y),1.,path.x);
      vec3 lampEnergy=ray.energy;
      if(i==${sourceCount})reflection+=bulb*access;
      ray.energy*=access;
      // The white is a dense scattering tissue: it carries light round
      // its terminator as skin does. The lids shade it per fixture.
      vec3 facing=throughSkin(dot(n,ray.direction),ray.span);
      if(i==${sourceCount})facing*=practicalBalance;
      float open=pastLids(height,proud,orbital,worldToHead*ray.direction,ray.span);
      // Smoothly replace opaque sclera irradiance with refracted iris
      // radiance. A thin arc opposite a side light receives scatter through
      // the clear corneal rim, including when the viewer is off-axis.
      float r=length(iris);
      float lightIn=0.;
      if(r<6.43&&r>1.54){
        vec3 localLight=transpose(eyeWorld)*ray.direction;
        lightIn=onIris((iris+vec2(0.,.05))*(irisRadius/5.895),localLight,ray.span,relief);
        float side=clamp(-dot(iris/r,localLight.xy),0.,1.);
        float edge=exp(-6.1*(r-5.62)*(r-5.62));
        lightIn+=.49*edge*side*side*side*smoothstep(-.16,.31,localLight.z);
      }
      float zone=(1.-smoothstep(5.67,6.43,r))*smoothstep(1.54,2.44,r);
      vec3 illumination=mix(facing,vec3(lightIn),zone*0.84);
      incident+=.548*ray.energy*illumination*open;
      // What the lids keep off the white they return in part themselves:
      // lit skin beside the shadow, and light that travelled on under the
      // surface. Both carry the colour of blood.
      incident+=.548*ray.energy*facing*(1.-open)*vec3(.17,.085,.062)*(1.-zone);
      float panel=i==${sourceCount}?0.:smoothstep(.115,.374,ray.span);
      float glint=inCornea(reflected,ray,panel,footprint,filament[i]);
      float focus=smoothstep(.027,.23,ray.energy.r);
      float haze=lobe(cap,ray.direction,v,83.);
      vec3 sourceHue=mix(ray.energy,vec3(dot(ray.energy,vec3(.31,.54,.15))),panel*.66);
      // A key reflected near the lid subtends only part of the
      // diffuser. Preserve its small bright centre at an oblique angle.
      float aperture=mix(.26,1.,smoothstep(.0,.24,path.x));
      reflection+=sourceHue*glint+ray.energy*.009*haze*aperture;
      // A soft source can straddle the penumbra of the upper lashes.
      // The centre of the eye still receives a narrow specular ray.
      float slit=max(0.,path.x*(1.-path.x))*smoothstep(-.13,.28,dot(cap,ray.direction));
      reflection+=.58*slit*lampEnergy*glint;
      // Return from a luminous finishing rail. A finite pin broadens with
      // the local pixel cone, keeping a dim highlight when the head turns.
      if(i!=${sourceCount}){
        float gold=smoothstep(.02,.19,ray.energy.r-ray.energy.b);
        float width=clamp(.059+.83*footprint,.069,.163);
        vec3 r=reflected-ray.direction;
        vec3 across=normalize(cross(ray.direction,vec3(.002,1.,0.)));
        r-=.38*dot(r,across)*across;
        float catchlight=exp(-dot(r,r)/(width*width));
        float rail=ray.energy.r/(.71+ray.energy.r);
        reflection+=(.021+.021*filament[i])*gold*focus*rail*catchlight*vec3(1.,.723,.467);
      }
    }
    // Close to a rim the white sees lit skin where it would see the
    // room: what the lids hide of the sky comes back warm from them.
    float hidden=1.-betweenLids(height,proud,orbital);
    incident+=hidden*dot(incident,vec3(.27,.59,.14))*vec3(.30,.15,.11)*smoothstep(4.6,6.2,length(iris));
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
  // Lid landmarks are in the rotating globe's rest space. Its underside
  // receives warm bounce from the tear line and its top falls into shade.
  // The optical rim is not a symmetric parabola. Resolve the upper and
  // lower margins separately. The skin itself supplies the final occlusion.
  vec2 marginAt(float x){
    vec2 edge=vec2(upperEdge[0].y,lowerEdge[0].y);
    for(int i=0;i<${lidSegments};i++){
      vec2 left=vec2(upperEdge[i].x,lowerEdge[i].x);
      vec2 right=vec2(upperEdge[i+1].x,lowerEdge[i+1].x);
      vec2 apex=vec2(upperEdge[i+1].y,lowerEdge[i+1].y);
      vec2 amount=clamp((x-left)/max(vec2(.07),right-left),0.,1.);
      edge=mix(edge,apex,amount);
    }
    return edge;
  }
  float lidShadow(vec3 p,out float meniscus,out float nasal){
    vec3 orbital=eyeToHead*p;
    vec2 edge=marginAt(orbital.x);
    float h=edge.x-orbital.y;
    float b=orbital.y-edge.y;
    float gap=edge.x-edge.y;
    vec3 punctum=center.x<0.?lowerEdge[${lidSegments}]:lowerEdge[0];
    float corner=abs(orbital.x-punctum.x);
    nasal=(1.-smoothstep(.46,3.85,corner))*(1.-smoothstep(1.87,4.21,gap));
    nasal*=smoothstep(5.,11.,orbital.z);
    float width=clamp(.53*fwidth(b),.074,.29);
    meniscus=(1.-smoothstep(.079,.201+width,abs(b-.137)))*smoothstep(.37,1.91,gap);
    float opening=smoothstep(.41,6.41,gap);
    float cover=.098+.902*smoothstep(-.169,2.27,h);
    cover*=.481+.519*smoothstep(.014,1.47,b);
    return cover*(.334+.666*opening);
  }
  // Recover the height gradient in iris millimetres. This also works in
  // profile, where the pixel footprint on the iris is very anisotropic.
  vec2 stromaSlope(vec2 q,float height){
    vec2 dx=dFdx(q),dy=dFdy(q);
    float area=dx.x*dy.y-dy.x*dx.y;
    vec2 grad=dFdx(height)*vec2(dy.y,-dy.x)+dFdy(height)*vec2(-dx.y,dx.x);
    return clamp(grad*area/max(1.e-10,area*area),vec2(-.27),vec2(.27));
  }
  vec3 irisInk(vec2 q,out vec2 relief){
    float r=max(.0001,length(q));
    vec2 axis=q/r;
    float pixel=max(length(dFdx(q)),length(dFdy(q)));
    float angular=pixel/max(1.34,r);
    // Approximate adaptation to the room's sustained ambient level. Both
    // eyes share that signal. A glint, a blink or a near lamp cannot drive it.
    float aperture=5.895*(pupilRatio+.028+.065*(1.-smoothstep(.173,.319,ambient)));
    float t=clamp((r-aperture)/(5.895-aperture),0.,1.);
    float phase=tissuePhase+.753*sign(center.x);
    // The outer insertion stays fixed as the aperture changes. Fine
    // bundles curve around larger pockets and fade below the sample limit.
    float pocket=grain(vec3(8.*axis,phase+.81*t))-.5;
    float fold=grain(vec3(18.*axis+1.43*pocket,2.*phase+1.86*t))-.5;
    float bundle=fold*(1.-smoothstep(.82,2.17,18.*angular));
    float fibre=grain(vec3(54.*axis+2.41*fold,phase-2.3*t))-.5;
    fibre*=1.-smoothstep(.71,1.68,54.*angular);
    float collarDistance=t-.288-.131*pocket-.073*fold;
    float collar=exp(-176.*collarDistance*collarDistance);
    float crypt=smoothstep(.139,.411,pocket-.29*fold);
    crypt*=smoothstep(.09,.36,t)*(1.-smoothstep(.59,.82,t));
    float thread=.68*bundle+.59*fibre+.33*pocket;
    float rim=smoothstep(.776,.977,t+.095*pocket);
    float frill=r-aperture+.134*bundle+.037*pocket;
    float width=clamp(pixel*.72,.147,.51);
    float open=smoothstep(-width,width,frill);
    // Use the unfiltered relief here. Taking derivatives of the filtered
    // colour would require undefined higher-order screen derivatives.
    float height=(.061*collar+.014*fold-.084*crypt)*(1.-rim)*smoothstep(0.,.06,t);
    relief=stromaSlope(q,height);
    // Separate deeper, warm pigment from the raised pale fibres.
    vec3 base=colour*vec3(.923,.971,.856);
    vec3 pale=colour*vec3(.901,1.17,1.42);
    vec3 body=base*(.856+.89*thread-.31*crypt);
    body+=pale*(.119*collar+.097*max(fibre,0.));
    body*=1.061*(1.-.603*rim);
    return mix(vec3(.0112,.0087,.0083),body,open);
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
  vec3 scleraInk(vec3 p,float r){
    float corner=smoothstep(5.871,13.4,abs(p.x));
    float vessels=grain(p*vec3(.41,1.93,.53));
    float blood=corner*smoothstep(.58,.86,vessels+.18*grain(p*.7));
    float phase=tissuePhase+.753*sign(center.x)+1.41*sign(p.x);
    vec2 xy=vec2(abs(p.x),p.y+.353*(vessels-.5));
    float trunk=vesselFork(xy,.48+.74*cos(phase),phase);
    float lowerTwig=vesselFork(xy,-1.86+.47*sin(phase),phase+1.839);
    float vein=smoothstep(5.84,9.16,r)*(trunk+.76*lowerTwig);
    // Collagen of the white, a little warm; the conjunctiva over it
    // thickens and carries more blood towards the two corners.
    vec3 sclera=vec3(.352,.312,.284);
    sclera=mix(sclera,vec3(.33,.222,.196),.5*corner+.22*blood);
    sclera-=vec3(.02,.075,.08)*min(1.,vein);
    sclera*=.93+.05*grain(p*1.33)+.04*grain(p*3.74);
    // Under the clear rim of the cornea the white runs out into the
    // dark of the chamber: a soft grey-blue ring, no drawn line.
    sclera*=mix(vec3(.80,.84,.90),vec3(1.),smoothstep(5.9,7.6,r));
    return sclera;
  }
  void main(){
    vec3 n=normalize(N),V=normalize(cameraPosition-P);
    vec3 p=(local-center)*1000.;
    vec3 cap;
    vec2 q=behindCornea(p,n,V,cap);
    vec3 sclera=scleraInk(p,length(q));
    vec2 relief;
    vec3 tissue=irisInk(q,relief);
    vec3 pigment=mix(sclera,tissue,(1.-smoothstep(5.5,6.5,length(q)))*step(5.,p.z));
    // The white's edge lies over the root of the iris and the clear rim
    // of the cornea shows the dark chamber behind it at a slant: the
    // limbal ring. It is what outlines the iris from across a room.
    float limbal=(length(q)-5.86)/.46;
    pigment*=1.-.5*exp(-limbal*limbal)*step(5.,p.z);
    float meniscus,nasal;
    lidShadow(p,meniscus,nasal);
    vec3 glint;
    float mirror;
    vec3 incoming=eyeIrradiance(n,cap,V,q,relief,eyeToHead*p,mirror,glint);
    float o=dot(incoming,vec3(.27,.59,.14));
    // Soft return in the iris, brightest in the exposed annulus and
    // extinguished over the pupil. The limbal boundary keeps its density.
    float ring=smoothstep(2.03,3.81,length(q))*(1.-smoothstep(5.,6.27,length(q)));
    float penumbra=smoothstep(.028,.17,o)*(1.-smoothstep(.21,.57,o));
    vec3 radiance=pigment*incoming*(1.+ring*(.075+.493*penumbra));
    // A little indirect return passes through the clear lens and
    // illuminates the lower, upward-facing fibres opposite the key.
    float lowerArc=ring*smoothstep(-1.71,3.82,-q.y);
    float returnLight=.183*ambient+.086*min(o,.547);
    radiance+=tissue*returnLight*(.24+.96*lowerArc)*vec3(1.31,1.158,1.04);
    vec3 plate=normalize(pagePosition-P);
    radiance+=page*pigment*.51*max(0.,dot(n,plate));
    glint+=page*.331*lobe(cap,plate,V,671.);
    #ifdef ENVMAP_TYPE_CUBE_UV
      glint+=tearFilm(reflect(-V,cap));
    #endif
    float fresnel=pow(1.-clamp(dot(cap,V),0.,1.),5.);
    // Reflection on the corneal cap stays sharp. The reflected beam
    // spreads through the rougher tear film close to the corners.
    float lateral=smoothstep(4.02,7.19,length(q));
    // Near the limbus the abrupt change in curvature spreads a reflected
    // panel into a low-contrast arc. Keep bright points over the pupil.
    float falloff=1.-.693*lateral;
    glint*=falloff/(1.+4.1*lateral*dot(glint,vec3(.27,.59,.14)));
    vec3 wet=meniscus*(.005*warm*warmth*practical*bulbGain+.036*ambient*vec3(.77,.89,1.)+.411*glint+.016*incoming);
    // The concave edge of the tears catches broken slivers of key light
    // along the lower lid. Attenuate across the finite pixel footprint.
    float rimBreak=grain(6.2*local*vec3(107.,45.,41.));
    float line=meniscus*(.004+.641*smoothstep(.647,.831,rimBreak));
    wet+=line*vec3(.905,.906,1.)*(ambient+min(incoming.g,.81));
    glint*=min(2.22,1.092+19.*fresnel)*mirror;
    // The tiny conjunctival fold beside the nose is stationary in the
    // orbital frame. Its warm tissue and irregular wet reflection remain
    // distinct from the moving limbus and the white of the globe.
    vec3 bulb=radiance;
    float glimmer=smoothstep(.574,.824,rimBreak);
    vec3 lacrimal=vec3(.164,.052,.047)*(.49*incoming+.27*ambient);
    lacrimal+=glimmer*vec3(.42,.367,.316)*min(1.,o+.53*ambient);
    gl_FragColor=vec4(mix(bulb,lacrimal,.925*nasal)+wet+glint,reflectionMask);
    #ifdef EYE_VIEW
      #if EYE_VIEW==1
        gl_FragColor.rgb=.5*incoming;
      #elif EYE_VIEW==2
        gl_FragColor.rgb=vec3(.5*mirror);
      #elif EYE_VIEW==3
        vec2 height_,proud_;
        vec3 orbital_=eyeToHead*p;
        lidRims(orbital_,height_,proud_);
        gl_FragColor.rgb=vec3((height_.x-orbital_.y)/10.,(orbital_.y-height_.y)/10.,proud_.x/5.);
      #elif EYE_VIEW==6
        gl_FragColor.rgb=.25*radiance;
      #elif EYE_VIEW==7
        gl_FragColor.rgb=.25*incoming;
      #elif EYE_VIEW==5
        vec2 height_,proud_;
        vec3 orbital_=eyeToHead*p;
        lidRims(orbital_,height_,proud_);
        gl_FragColor.rgb=vec3(betweenLids(height_,proud_,orbital_));
      #elif EYE_VIEW==4
        gl_FragColor.rgb=.5*pigment;
      #endif
    #endif
  }`;
}
