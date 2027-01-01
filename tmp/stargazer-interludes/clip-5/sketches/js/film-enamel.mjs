import * as T from '/three/three.module.js';

// Epic's maps for teeth, gums and tongue (tools/sets/eyes/epic_mouth.py), with the values of Epic's own material `MI_Teeth_MHC_UI`.
let scan=null;
export function mouthScan(assets){
  const load=(file,srgb)=>new T.TextureLoader().loadAsync(assets.face(file)).then(map=>{
    map.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
    map.anisotropy=8;
    return map;
  });
  return scan??=Promise.all([load('mouth-scan.jpg',true),load('mouth-tilt.png',false),
    fetch(assets.face('mouth-uv.bin')).then(r=>{if(!r.ok)throw Error('no mouth chart');return r.arrayBuffer();})]).catch(()=>null);
}
/** The mouth's points take their places in Epic's chart; they had none (the portraits never showed a mouth from inside). */
export function wearMouth(geometry,finish,maps,[from,to]){
  if(!maps)return;
  const [colour,tilt,chart]=maps,place=new Float32Array(chart),{uv,turning}=geometry.attributes;
  if(!turning||3*(to-from)!==place.length)return;
  for(let i=from,k=0;i<to;i++,k+=3){
    uv.setXY(i,place[k],place[k+1]);
    turning.setXYZ(i,0,0,place[k+2]);
  }
  Object.assign(finish.uniforms,{mouthColour:{value:colour},mouthTilt:{value:tilt}});
  finish.defines.MOUTH_SCAN=1;
}

// Keep both margins in head space. The lower lip can tuck several
// millimetres behind the upper lip on a laugh or a labiodental consonant.
export function lipOpening([above,below],corners=[]){
  const mouthEnds=corners.map(()=>new T.Vector3());
  const mouthBanks=corners.map(()=>new T.Vector4());
  const cheek=new T.Vector3();
  const upperRim=above.map(()=>new T.Vector3());
  const lowerRim=below.map(()=>new T.Vector3());
  const mouthOrigin=new T.Vector3(),headBasis=new T.Matrix3(),inverse=new T.Matrix3();
  function follow(position,tucks){
    mouthOrigin.fromBufferAttribute(position,above[3]);
    inverse.copy(headBasis).transpose();
    corners.forEach((id,i)=>{
      mouthEnds[i].fromBufferAttribute(position,id).sub(mouthOrigin).applyMatrix3(inverse).multiplyScalar(1000);
      const tuck=tucks?.[i];
      if(!tuck){
        mouthBanks[i].set(0,0,0,0);
        return;
      }
      // When the muscle forms the pocket, follow the actual crest
      // above that corner. Sub-millimetre folds escape the room shadow.
      cheek.fromBufferAttribute(position,tuck.crest).sub(mouthOrigin).applyMatrix3(inverse).multiplyScalar(1000);
      const depth=T.MathUtils.smoothstep(tuck.relief,.04,.52);
      mouthBanks[i].set(cheek.x,cheek.y,cheek.z,depth);
    });
    for(let i=0;i<above.length;i++){
      upperRim[i].fromBufferAttribute(position,above[i]).sub(mouthOrigin).applyMatrix3(inverse).multiplyScalar(1000);
      lowerRim[i].fromBufferAttribute(position,below[i]).sub(mouthOrigin).applyMatrix3(inverse).multiplyScalar(1000);
    }
  }
  return {fields:{mouthOrigin,headBasis,upperRim,lowerRim,...(mouthEnds.length?{mouthEnds,mouthBanks}:{})},follow};
}

// All three tissues are skinned geometry. Aperture measurements are in mm.
export function oralMaterial(lighting,sources,sourceCount){
  return `
    ${lighting}
    uniform vec3 bite;
    ${sources}
    uniform vec3 upperRim[7],lowerRim[7];
    uniform vec3 mouthOrigin;
    uniform mat3 headBasis;
    #ifdef MOUTH_SCAN
      uniform sampler2D mouthColour,mouthTilt;
    #endif
    varying vec3 posed;
    varying mat3 arch;
    // Vertical bounds and distances to the two lip planes, in that order.
    vec4 opening(float x){
      int k=0;
      for(int i=1;i<6;i++)if(2.*x>upperRim[i].x+lowerRim[i].x)k=i;
      vec3 top=upperRim[k],bottom=lowerRim[k];
      vec3 nextTop=upperRim[k+1],nextBottom=lowerRim[k+1];
      float left=.5*(top.x+bottom.x);
      float right=.5*(nextTop.x+nextBottom.x);
      float u=clamp((x-left)/max(.25,right-left),0.,1.);
      vec4 sampleAt=mix(vec4(top.y,bottom.y,top.z,bottom.z),
                        vec4(nextTop.y,nextBottom.y,nextTop.z,nextBottom.z),u);
      float over=max(left-x,x-right);
      sampleAt.xy=mix(sampleAt.xy,vec2(.5*(sampleAt.x+sampleAt.y)),smoothstep(0.,6.,over));
      return sampleAt;
    }
    // Integrate the part of a finite source visible through the wet rims.
    // A sum of independent top and bottom highlights would light a seal.
    float throughLips(Ray ray,vec3 q,vec2 depth){
      vec3 direction=transpose(arch)*ray.direction;
      if(direction.z<=.035)return 0.;
      vec2 travel=depth/max(.071,direction.z);
      vec2 across=q.x+travel*direction.x;
      vec2 top=opening(across.x).xy,bottom=opening(across.y).xy;
      vec2 heights=vec2(top.x,bottom.y);
      vec2 spread=clamp(.51+travel*(.134+.83*ray.span),vec2(.52),vec2(4.7));
      vec2 extent=smoothstep(-spread,spread,heights-q.y-travel*direction.y);
      float width=smoothstep(.0,.79,.5*(top.x-top.y+bottom.x-bottom.y));
      return width*max(.0,extent.x-extent.y)*smoothstep(.03,.38,direction.z);
    }
    // Saliva on enamel is a smooth film on a hard, smooth body (n = 1.62
    // under water: 4.4 % at normal incidence). A lamp shows in it as a
    // small clear highlight on the crown of each tooth; the film on the
    // tongue and gums lies on a rougher ground. GGX, widened by the lamp.
    float wetFilm(vec3 n,vec3 v,Ray ray,float rough,float base){
      vec3 h=normalize(ray.direction+v);
      float nl=clamp(dot(n,ray.direction),0.,1.),nv=clamp(dot(n,v),.02,1.);
      float nh=clamp(dot(n,h),0.,1.),hv=clamp(dot(h,v),0.,1.);
      float alpha=rough*rough+.5*ray.span*ray.span;
      float a2=alpha*alpha;
      float d=nh*nh*(a2-1.)+1.;
      float distribution=a2/(3.14159*d*d);
      float visible=.5/max(.02,nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
      float fresnel=base+(1.-base)*pow(1.-hv,5.);
      // On the scale where a white diffuse body returns .548 of a fixture.
      return 1.72*distribution*visible*fresnel*nl;
    }
    float gapOf(float x){vec2 lips=opening(x).xy;return max(0.,lips.x-lips.y);}
    #ifdef LIP_FILM
      uniform float lipActivity;
      // Project the two inner rims onto the unit circle centred on
      // the crown. Each edge has its own depth when the lips roll.
      float apertureLight(vec2 room,vec2 depth){
        float gap=room.x+room.y;
        vec2 edge=room*inversesqrt(depth*depth+room*room);
        float window_=clamp(.5*(edge.x+edge.y),0.,1.);
        float access=.13+.87*window_;
        return mix(1.,access,lipActivity*(1.-smoothstep(1.4,5.8,gap)));
      }
    #endif
    vec3 oralLight(vec3 n,vec3 wet,vec3 view,float tongue,float upper,vec3 q,vec2 depth,vec2 film,float indirect,out vec3 spec){
      vec3 reflected=indirect*ambient*vec3(.391,.351,.304);
      spec=vec3(0.);
      for(int i=0;i<=${sourceCount};i++){
        Ray ray=illuminate(i,P);
        if(dot(ray.energy,ray.energy)<1.e-10)continue;
        vec2 path=emitterPath(i,P,n,ray.direction,ray.span,false);
        // What the lips let through is measured exactly; the shadow map is too coarse for a mouth and only tells whether nose or hand hide the lamp.
        float exposure=min(throughLips(ray,q,depth),mix(path.x,1.,.62));
        vec3 tissue=mix(vec3(.241,.146,.105),vec3(.027,.009,.006),path.y);
        // The lower lip lies in the full light and hands part of it up to the front teeth, warm; enamel passes it on inside itself.
        tissue+=vec3(.46,.35,.28)*upper*smoothstep(.3,3.5,gapOf(q.x))*mix(.35,1.,path.x);
        vec3 body=mix(tissue*indirect,vec3(1.),exposure);
        reflected+=.55*ray.energy*body*throughSkin(dot(n,ray.direction),ray.span);
        spec+=ray.energy*wetFilm(wet,view,ray,film.x,film.y)
          // A share finds its way in by the open mouth whatever the lips measure, but only from lamps in front of it: the blue rim lamps behind
          // the head used to glitter on the palate.
          *mix(exposure,1.,.18*smoothstep(1.,5.,gapOf(q.x))*smoothstep(.15,.6,dot(arch[2],ray.direction)));
      }
      return reflected;
    }
    // One crown: enamel over dentine. The biting edge has no dentine behind it, there half a millimetre of clear enamel sees the dark of
    // the mouth; the neck is thin and warm. No two teeth of a row have quite the same colour.
    vec3 crown(float x,float h,float upper,float grainValue){
      float r=abs(x);
      float unit=mix(5.47,9.16,upper);
      float arc=(r+.00073*r*r*r)/unit;
      float crest=pow(abs(cos(arc*3.14159)),7.);
      float canine=smoothstep(13.,19.,r);
      float length=mix(7.55,8.24,upper)-.89*canine-1.93*crest;
      float tooth=1.-smoothstep(length-.62,length+.42,h);
      float own=grain(vec3(floor(arc)+.5,sign(x)*3.+7.*upper,2.5));
      vec3 body=mix(vec3(.800,.755,.680),vec3(.600,.480,.345),smoothstep(1.2,7.4,h)*.70+.20*canine);
      body*=mix(vec3(.90,.88,.84),vec3(1.04,1.04,1.03),own);
      // Growth lines run up the crown, faint; the enamel is a little cloudy.
      float cloud=grain(vec3(1.9*x,.35*h,4.+9.*upper));
      body*=.93+.12*cloud+.03*grainValue;
      float edge=1.-smoothstep(.10,.75,h+.25*(cloud-.5));
      body=mix(body,vec3(.40,.43,.45),.42*edge*(1.-.5*canine));
      vec3 gum=mix(vec3(.300,.070,.060),vec3(.430,.150,.125),grainValue);
      return mix(gum,body,tooth);
    }
    // A long path to the opening is lit increasingly by the inside of
    // the cheek. Carry a soft tissue return around the lateral incisors.
    struct MouthLight { float gain; vec3 bounce; };
    MouthLight recessLight(float r,float h,float tongue,float upper,float depth,vec2 room){
      float gap=smoothstep(.04,6.47,room.x+room.y);
      float lateral=smoothstep(9.,24.,r);
      // Only the front teeth stand at the opening. From the second tooth on the corner of the mouth and the cheek close the way for the light: in
      // the painting the second tooth has a fifth of the first one's light, the third next to nothing.
      float aside=(1.-tongue)*smoothstep(6.,15.,r)*(1.-.35*smoothstep(7.,24.,room.x+room.y));
      float archEdge=mix(1.-.62*lateral,1.-.71*smoothstep(11.,24.,r),tongue);
      float neck=1.-.62*smoothstep(3.5,8.6,h);
      float margin=mix(.46,.58,upper)+mix(.54,.42,upper)*smoothstep(-.43,2.44,mix(room.y,room.x,upper));
      float edge=1.-smoothstep(.8,4.3,h);
      float exposure=mix(.241+.203*gap+.17*edge,.822+.178*edge,upper);
      // Wide open the mouth is no slit any more: light comes in from a large part of the room, and its walls hand it on.
      float wide=smoothstep(7.,24.,room.x+room.y);
      float recess=exp(-mix(mix(.092,.05,upper*(1.-tongue)),.034,wide)*max(.0,depth-1.3));
      // The front teeth stand two to four millimetres behind the lip: what the key reaches of them it lights as it lights the face.
      float direct=mix(.236+.622*gap,.74+.30*gap,upper*(1.-tongue))*archEdge*mix(neck*margin,1.,tongue);
      float proximity=1.-smoothstep(.03,2.31,min(room.x,room.y));
      vec3 reflected=mix(vec3(.193,.105,.071),vec3(.318,.090,.062),proximity);
      reflected+=lateral*vec3(.268,.068,.044);
      reflected+=(1.-upper)*vec3(.18,.067,.023);
      vec3 bounce=reflected*ambient*gap*mix(.47,1.,archEdge)*(1.+2.2*wide);
      float reach=mix(exposure,1.,tongue)*recess;
      // The lower teeth stand in the shade of the upper ones and of the lip above them.
      // What light is left there has gone through lips and cheeks: it is red.
      float shut_=1.-(1.-.86*aside)*(1.-.52*(1.-upper)*(1.-tongue));
      bounce*=mix(vec3(1.),vec3(1.05,.62,.55),shut_);
      bounce*=1.-.45*shut_;
      direct*=1.-shut_;
      return MouthLight(direct*reach,bounce*reach);
    }
    void main(){
      vec3 n=normalize(N),V=normalize(cameraPosition-P);
      vec3 p=(local-bite)*1000.;
      float upper=smoothstep(-.32,.36,masks.x);
      float tongue=smoothstep(.17,.69,masks.y);
      float r=abs(p.x),h=masks.z;
      float ground=grain(p*vec3(1.55,.28,1.23));
      vec3 enamel=crown(p.x,h,upper,ground);
      // Saliva follows the surface below it: on enamel broad, hardly visible waves, on the tongue its small buds.
      float pixelSize=1000.*max(length(dFdx(posed)),length(dFdy(posed)));
      float buds=grain(p*vec3(2.6,2.6,2.6))+.6*grain(p*6.1);
      float wave=mix(.10*grain(p*vec3(.9,.7,.9)),.22*grain(p*vec3(.55,.55,.4))+.03*buds*(1.-smoothstep(.05,.16,pixelSize)),tongue);
      vec3 slope=vec3(dFdx(wave),dFdy(wave),0.);
      vec3 px=dFdx(P)*1000.,py=dFdy(P)*1000.;
      vec3 g1=cross(py,n),g2=cross(n,px);
      float area=dot(px,g1);
      vec3 wet=normalize(n-clamp(sign(area)*(slope.x*g1+slope.y*g2)/max(1.e-4,abs(area)),vec3(-.5),vec3(.5)));
      // Tongue: rose with a pale coat along the middle, redder at the rim, which turns down into the dark beside the teeth.
      float flat_=smoothstep(-.1,.75,dot(n,arch[1]));
      vec3 tissue=mix(vec3(.300,.075,.066),vec3(.470,.200,.170),(.35+.65*buds/1.6)*flat_);
      tissue*=mix(1.,.80+.20*smoothstep(.1,1.6,r),flat_);
      tissue*=1.-.80*smoothstep(7.,16.,r)*(1.-.4*flat_);
      // Its flanks fall away into the dark: a lit edge there would look like a gap between teeth.
      tissue*=smoothstep(.05,.75,dot(n,V));
      vec2 film=mix(vec2(.17,.044),vec2(.42,.044),tongue); // roughness, reflection seen head-on
      #ifdef MOUTH_SCAN
        // Epic's maps and values: gums x .65, a cooler thin biting edge; roughness .17, .25, .35; specular .35 for gums and tongue
        // (Unreal's scale: .08 of it is the reflection seen head-on). Faces that Epic's chart cuts keep the grown colour.
        float whole=1.-smoothstep(.0,.35,quarter.z);
        vec3 scanned=texture2D(mouthColour,st).rgb;
        float tooth=smoothstep(.36,.60,scanned.g/max(.02,scanned.r))*(1.-tongue);
        // Teeth: Epic multiplies the scan by .75 and lets light scatter inside it, which gives most of that back. This enamel has no such
        // scattering, so the scan is set to what a whole young tooth returns (L* about 84, a* 0, b* 13) and keeps enamel's own reflection
        // (refraction 1.62 under water); Epic's .0072 counts on a mirrored room that is not here.
        // Tone after the painting (clip 2 at 202 s): there a front tooth returns .40/.65/.80 of the lit chin's red, green and blue; with the scan as it
        // stands ours returned .64/.75/.75, the yellow of the review.
        vec3 toothTone=scanned*vec3(.78,.855,1.07);
        toothTone*=mix(vec3(1.),vec3(.847,.910,1.),1.-smoothstep(.15,1.1,h));
        enamel=mix(enamel,mix(scanned*vec3(.68,.65,.62),toothTone,tooth),whole);
        tissue=mix(tissue,scanned*smoothstep(.05,.75,dot(n,V)),whole);
        film=mix(film,mix(mix(vec2(.25,.028),vec2(.17,.044),tooth),vec2(.35,.028),tongue),whole);
        vec2 sx=dFdx(st),sy=dFdy(st),tilt=(texture2D(mouthTilt,st).rg*2.-1.)*whole;
        vec3 tangent=g1*sx.x+g2*sy.x,upward=g1*sx.y+g2*sy.y;
        float unit=inversesqrt(max(1.e-20,max(dot(tangent,tangent),dot(upward,upward))));
        vec3 lean=sign(area)*unit*(tangent*tilt.x-upward*tilt.y);
        wet=normalize(wet-lean);
        n=normalize(n-.18*lean); // light travels inside enamel: its own relief hardly shades it, the film above shows it
      #endif
      vec3 q=transpose(headBasis)*(posed-mouthOrigin)*1000.;
      vec4 rim=opening(q.x);
      vec2 room=vec2(rim.x-q.y,q.y-rim.y);
      // The lip is thinnest where the light passes it: its edge rolls outwards in front of the upper teeth.
      vec2 depth=max(vec2(.61),(rim.zw-q.z)*mix(1.,.66,upper*(1.-tongue)));
      float indirect=1.;
      #ifdef LIP_FILM
        indirect=apertureLight(room,depth);
      #endif
      vec3 spec;
      vec3 incident=oralLight(n,wet,V,tongue,upper*(1.-tongue),q,depth,film,indirect,spec);
      MouthLight energy=recessLight(r,h,tongue,upper,masks.w,room);
      // A groove between two teeth, the gum line and the folds of the
      // tongue see less of the mouth's opening than a crown does. Take
      // the bend of the surface from the mesh itself: where neighbouring
      // normals lean towards each other the place is hollow.
      vec3 across=dFdx(posed),down=dFdy(posed);
      float bend=(dot(dFdx(n),across)+dot(dFdy(n),down))/max(1.e-10,dot(across,across)+dot(down,down));
      float footprint=1000.*sqrt(max(dot(across,across),dot(down,down)));
      float resolved=1.-smoothstep(1.,3.,footprint);
      // The rounded rim of a crown turns into the groove beside it.
      float hollow=max(clamp(-bend*.002,0.,1.),.55*smoothstep(.3,1.,bend*.002)*(1.-tongue))*resolved;
      vec3 albedo=mix(enamel,tissue,tongue);
      float intensity=dot(incident,vec3(.26,.57,.17));
      vec3 scattered=mix(incident,vec3(intensity),.45*(1.-tongue));
      // The film also mirrors the room in front of the mouth, faintly.
      float glance=film.y+(1.-film.y)*pow(1.-clamp(dot(n,V),0.,1.),5.);
      vec3 mirrored=reflect(-V,n);
      spec+=glance*ambient*mix(vec3(.19,.17,.15),vec3(.42,.45,.5),smoothstep(-.3,.6,mirrored.y))*smoothstep(0.,2.,room.x+room.y);
      // Below, the lip's own shade lies on the wet edges: no sparks there. A tongue that rises behind the teeth sees the lamps only
      // through the gap; its film used to throw them back as one yellow slab.
      spec=min(spec*mix(.16,mix(.25,1.6,upper),1.-tongue),vec3(.9));
      float ridge=.44;
      #ifdef LIP_FILM
        ridge+=.115*lipActivity;
        // Only part of the transmitted light returns at the biting edge.
        float enamelEdge=(1.-tongue)*(1.-smoothstep(.02,1.36,h));
        float facet=smoothstep(.12,.92,1.-abs(dot(n,arch[2])));
        float contact=(1.-tongue)*facet*resolved;
        float lateral=smoothstep(4.,10.1,r);
        albedo*=1.-.405*contact*lipActivity;
        float enamelDepth=lipActivity*.83;
        albedo*=mix(vec3(1.),mix(vec3(.51,.61,.70),vec3(.72,.82,.90),lateral),enamelDepth*enamelEdge);
        albedo*=exp(-vec3(.72,.9,1.)*enamelDepth*(.23*lateral+.095*(1.-smoothstep(.2,2.,room.x)))*(1.-tongue));
      #endif
      float seen=1.-mix(ridge,.70,tongue)*hollow;
      vec3 color=albedo*(scattered*energy.gain*seen+energy.bounce*(1.-.3*hollow))+spec*energy.gain*seen;
      #ifdef LIP_FILM
        // A close wet rim throws some of the room light back at the
        // incisal edge. The upper reflection falls off as the jaw opens.
        float gap=room.x+room.y;
        float lit=smoothstep(.2,4.,gap)*(1.-tongue);
        float closeRim=(1.-smoothstep(3.,9.,gap))*(1.-smoothstep(6.,14.,r));
        color+=albedo*ambient*lit*mix(.22*vec3(.15,.055,.033),
          indirect*.86*vec3(.38,.32,.29)*closeRim*seen,upper);
      #endif
      gl_FragColor=vec4(color,reflectionMask);
    }`;
}
