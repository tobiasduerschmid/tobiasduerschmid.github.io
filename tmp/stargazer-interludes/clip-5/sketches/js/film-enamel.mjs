import * as T from '/three/three.module.js';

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
    float wetFilm(vec3 n,vec3 v,Ray ray,float rough){
      vec3 h=normalize(ray.direction+v);
      float nl=clamp(dot(n,ray.direction),0.,1.),nv=clamp(dot(n,v),.02,1.);
      float nh=clamp(dot(n,h),0.,1.),hv=clamp(dot(h,v),0.,1.);
      float alpha=rough*rough+.5*ray.span*ray.span;
      float a2=alpha*alpha;
      float d=nh*nh*(a2-1.)+1.;
      float distribution=a2/(3.14159*d*d);
      float visible=.5/max(.02,nl*sqrt(a2+(1.-a2)*nv*nv)+nv*sqrt(a2+(1.-a2)*nl*nl));
      float fresnel=.044+.956*pow(1.-hv,5.);
      // On the scale where a white diffuse body returns .548 of a fixture.
      return 1.72*distribution*visible*fresnel*nl;
    }
    vec3 oralLight(vec3 n,vec3 view,float tongue,vec3 q,vec2 depth,out vec3 spec){
      vec3 reflected=ambient*vec3(.391,.351,.304);
      spec=vec3(0.);
      for(int i=0;i<=${sourceCount};i++){
        Ray ray=illuminate(i,P);
        if(dot(ray.energy,ray.energy)<1.e-10)continue;
        vec2 path=emitterPath(i,P,n,ray.direction,ray.span,false);
        float exposure=min(throughLips(ray,q,depth),path.x);
        vec3 tissue=mix(vec3(.241,.146,.105),vec3(.027,.009,.006),path.y);
        vec3 body=mix(tissue,vec3(1.),exposure);
        reflected+=.55*ray.energy*body*throughSkin(dot(n,ray.direction),ray.span);
        spec+=ray.energy*wetFilm(n,view,ray,mix(.3,.46,tongue))*exposure;
      }
      return reflected;
    }
    vec3 crown(float r,float h,float upper,float grainValue){
      float tip=1.-smoothstep(.08,1.29,h);
      float ivory=smoothstep(1.,7.,h);
      float canine=smoothstep(13.,19.,r);
      // The translucent cutting edge sees a little of the dark palate.
      // Warm dentine shows through as the enamel thins towards the neck.
      vec3 body=mix(vec3(.701,.658,.593),vec3(.511,.434,.337),ivory*.71+canine*.27);
      body=mix(body,vec3(.395,.383,.366),tip*.72);
      body*=.976+.048*grainValue;
      float unit=mix(5.47,9.16,upper);
      float arc=(r+.00073*r*r*r)/unit;
      float crest=pow(abs(cos(arc*3.14159)),7.);
      float length=mix(7.55,8.24,upper)-.89*canine-1.93*crest;
      float tooth=1.-smoothstep(length-.62,length+.42,h);
      float seam=smoothstep(.84,1.,crest)*(.38+.62*smoothstep(2.,7.,h));
      vec3 gum=mix(vec3(.255,.043,.039),vec3(.355,.097,.082),grainValue);
      return mix(gum,body*(1.-.101*seam),tooth);
    }
    // A long path to the opening is lit increasingly by the inside of
    // the cheek. Carry a soft tissue return around the lateral incisors.
    struct MouthLight { float gain; vec3 bounce; };
    MouthLight recessLight(float r,float h,float tongue,float upper,float depth,vec2 room){
      float gap=smoothstep(.04,6.47,room.x+room.y);
      float lateral=smoothstep(6.81,18.42,r);
      float archEdge=mix(1.-.678*lateral,1.-.71*smoothstep(11.,24.,r),tongue);
      float neck=1.-.62*smoothstep(3.5,8.6,h);
      float margin=.46+.54*smoothstep(-.43,2.44,mix(room.y,room.x,upper));
      float edge=1.-smoothstep(.8,4.3,h);
      float exposure=mix(.241+.203*gap+.17*edge,.822+.178*edge,upper);
      float recess=exp(-.092*max(.0,depth-1.3));
      float direct=(.236+.622*gap)*archEdge*mix(neck*margin,1.,tongue);
      float proximity=1.-smoothstep(.03,2.31,min(room.x,room.y));
      vec3 reflected=mix(vec3(.193,.105,.071),vec3(.318,.090,.062),proximity);
      reflected+=lateral*vec3(.268,.068,.044);
      reflected+=(1.-upper)*vec3(.18,.067,.023);
      vec3 bounce=reflected*ambient*gap*mix(.47,1.,archEdge);
      float reach=mix(exposure,1.,tongue)*recess;
      return MouthLight(direct*reach,bounce*reach);
    }
    void main(){
      vec3 n=normalize(N),V=normalize(cameraPosition-P);
      vec3 p=(local-bite)*1000.;
      float upper=smoothstep(-.32,.36,masks.x);
      float tongue=smoothstep(.17,.69,masks.y);
      float r=abs(p.x),h=masks.z;
      float ground=grain(p*vec3(1.55,.28,1.23));
      vec3 enamel=crown(r,h,upper,ground);
      vec3 tissue=mix(vec3(.201,.033,.032),vec3(.379,.094,.079),ground);
      tissue*=.89+.11*smoothstep(.07,1.4,r);
      vec3 q=transpose(headBasis)*(posed-mouthOrigin)*1000.;
      vec4 rim=opening(q.x);
      vec2 room=vec2(rim.x-q.y,q.y-rim.y);
      vec2 depth=max(vec2(.61),rim.zw-q.z);
      vec3 spec;
      vec3 incident=oralLight(n,V,tongue,q,depth,spec);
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
      vec3 scattered=mix(incident,vec3(intensity),.2*(1.-tongue));
      // The film also mirrors the room in front of the mouth, faintly.
      float glance=.044+.956*pow(1.-clamp(dot(n,V),0.,1.),5.);
      vec3 mirrored=reflect(-V,n);
      spec+=glance*ambient*mix(vec3(.19,.17,.15),vec3(.42,.45,.5),smoothstep(-.3,.6,mirrored.y))*smoothstep(0.,2.,room.x+room.y);
      float seen=1.-.62*hollow;
      vec3 color=albedo*(scattered*energy.gain*seen+energy.bounce*(1.-.3*hollow))+spec*energy.gain*seen;
      #ifdef LIP_FILM
        // A close wet rim throws some of the room light back at the
        // incisal edge. The upper reflection falls off as the jaw opens.
        float gap=room.x+room.y;
        float lit=smoothstep(.2,4.,gap)*(1.-tongue);
        float closeRim=(1.-smoothstep(3.,9.,gap))*(1.-smoothstep(6.,14.,r));
        color+=albedo*ambient*lit*mix(.22*vec3(.15,.055,.033),
          .86*vec3(.38,.32,.29)*closeRim*seen,upper);
      #endif
      gl_FragColor=vec4(color,reflectionMask);
    }`;
}
