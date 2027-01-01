// The hair, skin and metalwork sample the same soft fixtures. Fibre tangents,
// the turn of a lock, and the roughness of its surface control its reflection.
import * as T from '/three/three.module.js';
import {lampOcclusion,shadowUniforms} from './film-crew-shadow.mjs';
import {crewLights,emitters,sourceCount} from './film-crew-light.mjs';
import {hairsOnTheWay} from './film-groom-depth.mjs';
import {marksMatte} from './film-hair-matte.mjs';
import {follows} from './crew/follow.mjs';
import {keepsOff} from './film-groom-shade.mjs';
import {carriedRoots} from './film-groom-roots.mjs';
import {EPIC_HAIR,fibreModel,scatterTexture} from './film-groom-fibre.mjs';

// A stored byte of the groom's depth field is exp(-depth/DEPTH_SCALE).
export const DEPTH_SCALE=3;

export function dressingLight(light,origin){
  const center=new T.Vector3(origin[0]+.25,origin[2]+.27,-origin[1]-.25);
  const {uniforms,dim}=crewLights(light);
  return {uniforms:{...shadowUniforms(),...uniforms,center:{value:center}},dim};
}

const sources=`
  uniform vec3 lamp;
  uniform float warmth;
  const vec3 warm=vec3(1.,.578,.326);
  ${emitters}
  ${lampOcclusion}
`;

// Add the finite lamp disks in place of point sources. The set's reflection
// probe still supplies the surroundings on polished metal and the ear moulds.
export function windowLight(shader,uniforms){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=`uniform vec3 center;
    varying vec3 gearDirection;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      gearDirection=mat3(modelMatrix)*(position-center);
    `);
  shader.fragmentShader=sources+'varying vec3 gearDirection;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 panelNormal=inverseTransformDirection(normal,viewMatrix);
    vec3 eye=inverseTransformDirection(vViewPosition,viewMatrix);
    vec3 world=cameraPosition-eye*length(vViewPosition);
    vec3 outward=normalize(gearDirection);
    float nv=clamp(dot(panelNormal,eye),.003,1.);
    vec3 f0=mix(vec3(.041),diffuse,metalnessFactor);
    vec3 ground=diffuse*(1.-.47*metalnessFactor);
    vec3 returnLight=ambient*(ground*vec3(.51,.53,.58)+reflectedLight.indirectSpecular);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,world);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      float path=strandVisibility(i,world,outward,ray.direction,ray.span);
      vec3 h=eye+ray.direction;
      h*=inversesqrt(max(.00001,dot(h,h)));
      float nl=dot(panelNormal,ray.direction);
      float nh=clamp(dot(panelNormal,h),0.,1.);
      float vh=clamp(dot(eye,h),0.,1.);
      // Broaden GGX over the lamp disk. The roughness also enters the
      // normalization and masking, keeping the reflection off the dark rim.
      float disk=.68*ray.span;
      float incidence=clamp(.5*(nl+sqrt(nl*nl+disk*disk)),0.,1.);
      float alpha=roughnessFactor*roughnessFactor;
      float a2=clamp(alpha*alpha+.4*disk*disk,.003,1.);
      float d=1.-(1.-a2)*nh*nh;
      float mask=nv*sqrt(a2+(1.-a2)*incidence*incidence)
        +incidence*sqrt(a2+(1.-a2)*nv*nv);
      float spec=.2122*a2*incidence/(d*d*max(.018,mask));
      vec3 fresnel=mix(f0,vec3(1.),pow(1.-vh,5.));
      vec3 glint=ray.energy*fresnel*spec;
      // Subpixel bevels should keep a reflection of the fixture without
      // turning the entire transducer outline into a second lamp.
      float peak=max(glint.r,max(glint.g,glint.b));
      float metal=max(f0.r,max(f0.g,f0.b));
      glint/=1.+peak/(.82+2.7*metal);
      float emerge=smoothstep(-.42,.17,dot(outward,ray.direction));
      returnLight+=mix(.049,1.,path)*emerge*(ray.energy*ground*incidence*.86+glint);
    }
    // The light pipe is illuminated internally, out of the shadow of
    // the head. Keep just the reflected room light on the stud settings.
    float lampCore=smoothstep(.09,.37,totalEmissiveRadiance.b-totalEmissiveRadiance.r);
    float gain=mix(.13+.87*ambient*ambient,.16+.73*smoothstep(.11,.38,ambient)+.115*ambient,lampCore);
    outgoingLight=returnLight+totalEmissiveRadiance*gain;
    #include <opaque_fragment>
  `);
}

// A hair is .08 mm thick, a point of a close picture .3 mm. A hair thinner than MIN_WIDTH points is drawn that wide with its true share of
// it as coverage (Tafuri 2019, strands in Frostbite); the multisampled target resolves that (alpha to coverage).
const MIN_WIDTH='1.';
// Radii travel as normalized 16-bit numbers of this many metres.
export const RADIUS_SCALE=.002;

// Hair that hangs below the ear hangs down, however the head is held: hang.xyz is
// the world's down in the head's axes minus the head's own, hang.w the height
// where cheek and ear stop holding it. Towards the neck it can hardly go.
// hangsAt() in film-groom-binding.mjs is the same in JavaScript, for the shadow.
export const hanging=`
  vec3 hangs(vec3 p,vec4 hang,vec3 centre){
    float below=max(0.,hang.w-p.y);
    vec3 move=hang.xyz*(below*below/(below+.02));
    vec2 out2=p.xz-centre.xz;
    out2*=inversesqrt(max(1.e-6,dot(out2,out2)));
    float inward=min(0.,dot(move.xz,out2));
    move.xz-=out2*inward*.8;
    return move;
  }`;

// What a hair does with light is film-groom-fibre.mjs (the model Unreal uses). Here is what reaches it: how much hair, head and
// gear stand between it and each lamp, and how the hair is drawn on the picture.
// filament: a lock of lone hairs (fringe, tendrils, loose hairs). Each is
// drawn as a line whose share of every pixel is worked out exactly and
// blended over what is behind it, as film-facial-fibres.mjs does for down.
// Hairs lying over each other then add up as they do in a photograph
// (ten hairs of a quarter pixel are nearly solid), which samples of a
// multisampled pixel cannot do, and a thin hair is a thin clean line at
// one sample as well as at many.
export function keratin(uniforms,key,rooted=false,filament=false){
  const viewport=new T.Vector4();
  const coat=new T.ShaderMaterial({
    side:T.DoubleSide,
    alphaToCoverage:!filament,
    ...filament&&{transparent:true,depthWrite:false,blending:T.CustomBlending,
      blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor},
    defines:{...filament&&{FILAMENT:1},...filament&&rooted&&{CENTRED:1},...rooted&&{SHORT_HAIR:1},...rooted&&uniforms.skinNow&&{CARRIED:1},...new URLSearchParams(globalThis.location?.search).has('hairair')&&{DEBUG_AIR:1}},
    uniforms:{
      ...uniforms,
      scatterTable:{value:scatterTexture()},
      hang:uniforms.hang??{value:new T.Vector4()},
      trail:uniforms.trail??{value:new T.Matrix4().set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)},
      bulk:uniforms.bulk??{value:0},
      skinRound:uniforms.skinRound??{value:null},neckAxis:uniforms.neckAxis??{value:new T.Vector4()},
      viewport:{value:viewport},
      coverageSamples:{value:4},
      // Set by the groom once its strands exist.
      bundleSpread:{value:0},
      hairField:{value:null},fieldLower:{value:new T.Vector3()},fieldPerMetre:{value:new T.Vector3(1,1,1)},
      depthSlab:{value:null},depthBody:{value:null},
      depthLower:{value:new T.Vector3()},depthPerMetre:{value:new T.Vector3(1,1,1)}
    },
    vertexShader:`
      attribute vec3 fibre, dye;
      attribute vec4 lustre;
      attribute float signedRadius;
      uniform vec4 viewport;
      uniform vec3 skullCentre,skullRadii;
      #ifdef FILAMENT
      uniform vec4 hang;
      attribute float loose;
      ${hanging}
      ${keepsOff}
      #endif
      #ifndef SHORT_HAIR
      uniform mat4 trail;
      uniform float bulk;
      ${follows}
      #endif
      #ifndef SHORT_HAIR
      uniform vec3 depthLower,depthPerMetre;
      varying vec3 cell;
      attribute float aperture;
      // Hairs between this point and every lamp.
      varying vec4 hairsA,hairsB;
      varying float hairsC,hairsBehind;
      uniform vec4 fixture[${sourceCount+1}],flux[${sourceCount+1}];
      uniform vec3 lamp;
      uniform float warmth,practical;
      ${hairsOnTheWay}
      varying vec4 opening;
      // The two lower five-bit coordinates are octahedral. Decode them
      // before interpolation, rotating the direction into world space.
      vec4 admittedLight(float word){
        vec2 uv=mod(floor(word/vec2(1.,32.)),32.)/15.5-1.;
        vec3 b=vec3(uv,1.-abs(uv.x)-abs(uv.y));
        if(b.z<0.)b.xy=(1.-abs(b.yx))*sign(b.xy);
        vec3 sky=mat3(modelMatrix)*normalize(vec3(b.x,b.z,-b.y));
        return vec4(sky,floor(word/1024.)/63.);
      }
      #endif
      varying vec3 P,N,F,ink,shell;
      varying vec4 coating;
      varying vec4 band;
      varying mat3 toShell;
      #ifdef CARRIED
      ${carriedRoots}
      #endif
      void main(){
        vec3 flow=fibre;
        #ifdef CENTRED
        // Rooted lone hairs (beard, stubble, brows): the skin carries their
        // centre line, the radius comes in metres.
        float r=abs(signedRadius);
        #else
        float r=abs(signedRadius)*${RADIUS_SCALE.toFixed(4)};
        #endif
        float way=sign(signedRadius);
        #ifdef SHORT_HAIR
        // Rooted hairs are carried by the skin as baked ribbons. Their
        // own width stays, only the missing part of a pixel is added.
        vec3 core=position;
        #ifdef CARRIED
        vec3 facing;
        carried(core,facing,flow);
        #else
        vec3 facing=normal;
        #endif
        #else
        vec3 facing=normal;
        // The normal attribute holds the side the ribbon was baked along.
        vec3 core=position-normal*(way*r);
        opening=admittedLight(aperture);
        cell=(core-depthLower)*depthPerMetre;
        vec3 rooted=core;
        #endif
        #ifndef SHORT_HAIR
        float sway=bulk*smoothstep(1.1,2.,length((core-skullCentre)/skullRadii));
        #ifdef FILAMENT
        sway+=(1.-sway)*loose;
        vec3 rest=core;
        core+=hangs(rest,hang,skullCentre);
        core=keepsOff(core+follows(rest,trail,sway,skullCentre),core);
        #else
        if(sway>0.)core+=follows(core,trail,sway,skullCentre);
        #endif
        #endif
        vec4 view=modelViewMatrix*vec4(core,1.);
        vec3 along=mat3(modelViewMatrix)*flow;
        vec3 side=cross(along,view.xyz);
        side*=inversesqrt(max(1.e-14,dot(side,side)));
        float pixel=max(1.e-7,-2.*view.z/(projectionMatrix[1][1]*viewport.w));
        #ifdef FILAMENT
        float drawn=r+.61*pixel;
        #else
        float drawn=max(r,.5*${MIN_WIDTH}*pixel);
        #endif
        #ifdef CENTRED
        view.xyz+=side*(way*drawn);
        #elif defined(SHORT_HAIR)
        view.xyz+=side*(way*(drawn-r));
        #else
        view.xyz+=side*(way*drawn);
        #endif
        P=(modelMatrix*vec4(core,1.)).xyz;
        N=mat3(modelMatrix)*facing;
        #ifndef SHORT_HAIR
        float hairs[${sourceCount+1}];
        for(int i=0;i<=${sourceCount};i++){
          vec3 way=(i==${sourceCount}?lamp:fixture[i].xyz)-P;
          bool dark=i==${sourceCount}?warmth*practical<=0.:flux[i].r+flux[i].g+flux[i].b<=0.;
          hairs[i]=dark?0.:hairsOnTheWay(rooted,normalize(way*mat3(modelMatrix)));
        }
        hairsA=vec4(hairs[0],hairs[1],hairs[2],hairs[3]);
        hairsB=vec4(hairs[4],hairs[5],hairs[6],hairs[7]);
        hairsC=hairs[8];
        #ifndef FILAMENT
        hairsBehind=hairsOnTheWay(rooted,normalize((P-cameraPosition)*mat3(modelMatrix)));
        #endif
        #endif
        F=mat3(modelMatrix)*flow;
        ink=dye;
        coating=lustre;
        // Across the ribbon, the part of it that is hair, and its true
        // width in pixels.
        // Across the ribbon, the part of it that is hair, its true width
        // in pixels, and how many hairs of 80 micrometres it stands for.
        band=vec4(way,r/drawn,2.*r/pixel,clamp(2.*r/.00008,1.,6.));
        mat3 turn=mat3(modelMatrix);
        vec3 inverseRadii=1./skullRadii;
        toShell=mat3(inverseRadii*vec3(turn[0].x,turn[1].x,turn[2].x),
                     inverseRadii*vec3(turn[0].y,turn[1].y,turn[2].y),
                     inverseRadii*vec3(turn[0].z,turn[1].z,turn[2].z));
        shell=(core-skullCentre)*inverseRadii;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec3 P,N,F,ink,shell;
      varying vec4 coating;
      varying vec4 band;
      varying mat3 toShell;
      uniform float coverageSamples,bundleSpread;
      #ifndef SHORT_HAIR
      varying vec4 opening;
      varying vec4 hairsA,hairsB;
      varying float hairsC,hairsBehind;
      varying vec3 cell;
      uniform vec3 skullRadii;
      uniform mediump sampler3D depthSlab;
      uniform vec3 depthPerMetre;
      #endif
      ${sources}
      ${fibreModel}
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }

      void main(){
        vec3 V=normalize(cameraPosition-P);
        vec3 f=normalize(F);
        vec4 detail=clamp(coating,0.,1.);
        float along=detail.w;
        // Coverage: the hair's part of the drawn width. The multisampled
        // target turns it into covered samples. Vary the rounding per
        // strand and per pixel-long piece of it, fixed to the strand, so
        // that a hair a tenth of a pixel wide is neither lost nor solid.
        float cover=clamp(band.y,0.,1.);
        #ifdef FILAMENT
        // The line's share of this pixel: the overlap of the hair's own
        // width with the pixel, both measured across the hair.
        float halfHair=.5*band.z;
        float acrossPixels=band.x*(halfHair+.61);
        cover=clamp(min(acrossPixels+.5,halfHair)-max(acrossPixels-.5,-halfHair),0.,1.);
        if(cover<.004)discard;
        #else
        #ifndef SHORT_HAIR
        // All hairs of one point of the picture get the same samples of it, so several thin ones do not add up. Each is therefore drawn
        // as full as it and the hairs behind it are together: 1 inside the mass, a hair's own share where air is behind it.
        cover=1.-(1.-cover)*exp(-max(0.,hairsBehind));
        #endif
        if(cover<.999){
          float piece=max(1.e-5,fwidth(along));
          float octave=exp2(floor(log2(piece)));
          float cell=floor(along/octave);
          float levels=max(1.,coverageSamples);
          float jitter=hash(vec2(cell+173.*detail.y,311.*detail.x+octave*4096.));
          cover=clamp(cover+(jitter-.5)/levels,0.,1.);
          if(coverageSamples<1.5){
            if(cover<.5)discard;
            cover=1.;
          }else if(cover<.5/levels)discard;
        }
        #endif
        vec3 outward=shell*inversesqrt(max(1.e-6,dot(shell,shell)))*toShell;
        outward*=inversesqrt(max(1.e-9,dot(outward,outward)));
        #ifdef SHORT_HAIR
        // Hair on the face: the same fibre, standing on skin. The skin under it
        // is its horizon, its neighbours shade its lower part, and what the
        // lit skin returns shines through it.
        vec3 n=normalize(N);
        vec3 bendX=dFdx(f),bendY=dFdy(f);
        float blur=min(.03,(dot(bendX,bendX)+dot(bendY,bendY))/12.);
        Hair hair=hairAt(ink,-f,V,mix(${EPIC_HAIR.roughness.map(x=>x.toFixed(2))},detail.x),mix(${EPIC_HAIR.specular.map(x=>x.toFixed(2))},hash(detail.xy*vec2(131.,71.)+17.)),blur);
        float clear=mix(.55,1.,smoothstep(0.,.6,along));
        // Hairs between its root and the open air: 1.1 in a brow (475 hairs a square centimetre, 4 mm long, 60 micrometres).
        const float crowd=1.1;
        float round_=mix(1.,.40+.90*sqrt(max(0.,1.-min(1.,abs(band.x)))),smoothstep(1.6,4.,band.z));     // several pixels wide, a hair is round
        vec3 light=ambient*hairRoom(hair,clear)*mix(vec3(.346,.319,.296),vec3(.487,.541,.616),.5+.5*n.y);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          float front=dot(n,ray.direction);
          float open=smoothstep(-.12-.4*ray.span,.55,front)*clear;
          if(open<.0005)continue;
          open*=mix(.05,1.,strandVisibility(i,P,outward,ray.direction,ray.span));
          if(i==${sourceCount})ray.energy*=vec3(.941,1.374,1.563);
          // Its lamp, and through it the light of the skin it stands on, which lies in the shadow of the same hairs.
          light+=ray.energy*open*(1.72*hairLight(hair,ray.direction,ray.span,crowd*(1.-along)/max(.3,front),0.,0.,0.)+hair.on*max(0.,front)*.548*exp(-crowd)*vec3(.42,.24,.16));
        }
        light*=round_;
        #else
        // Close enough to tell them apart (two pixels each), every hair
        // of the ribbon gets its own tone, and the seam between
        // two round shafts is darker than their crowns.
        float hairs=max(1.,min(floor(band.w+.5),floor(band.z*.5)));
        float across=(.5+.5*band.x)*hairs;
        float lane=floor(across);
        float apart=step(1.5,hairs);
        vec2 own=vec2(hash(vec2(lane+7.,97.*detail.y+13.*detail.x)),hash(vec2(lane+31.,53.*detail.y+29.*detail.x)));
        float crown=1.-abs(2.*fract(across)-1.);
        float relief=mix(1.,(.45+.75*sqrt(crown))*(.75+.5*own.y),apart);
        // One hair seen so close that it is several pixels wide is round too: its two edges turn away from the light and the lens.
        relief*=mix(1.,.40+.90*sqrt(crown),(1.-apart)*smoothstep(1.6,4.,band.z));
        // One ribbon stands for several hairs that do not lie exactly
        // parallel. Their spread of direction widens the ribbon's lobes.
        // A pixel that holds a bend of the fibre holds all the directions
        // of that bend: their variance belongs to the lobe as well, or
        // curls far away break into single bright points.
        vec3 bendX=dFdx(f),bendY=dFdy(f);
        float bent=min(.03,(dot(bendX,bendX)+dot(bendY,bendY))/12.);
        Hair hair=hairAt(ink,-f,V,mix(${EPIC_HAIR.roughness.map(x=>x.toFixed(2))},own.x),mix(${EPIC_HAIR.specular.map(x=>x.toFixed(2))},own.y),bundleSpread*bundleSpread+bent);
        float air=opening.w;
        vec3 freeAxis=opening.xyz;
        freeAxis*=inversesqrt(max(.01,dot(freeAxis,freeAxis)));
        // Room light arrives from everywhere, so the mean opening is
        // exactly the share of it that reaches the fibre.
        vec3 room=mix(vec3(.346,.319,.296),vec3(.487,.541,.616),.5+.5*freeAxis.y);
        vec4 slab=texture(depthSlab,cell);
        // The packet's opening already accounts for the hair within
        // 18 mm of the point. Read the depth above the place where that
        // reach ends, or the same hair would shade twice.
        vec3 outwardCells=(slab.xyz*2.-1.)*depthPerMetre*.018;
        slab.w=texture(depthSlab,cell+outwardCells).w;
        float above=-${DEPTH_SCALE.toFixed(1)}*log(max(slab.w,.004)),local=1.-smoothstep(.45,.95,air);
        vec3 light=ambient*room*hairRoom(hair,air*exp(-above));
        // Which hairs of the outer layers are in the light: changes slowly along each hair. Hairs far below a point of the picture show their mean.
        float stretch=along*7.+31.*detail.y,knot=floor(stretch),between=stretch-knot;
        float luck=mix(hash(vec2(knot,173.*detail.y+61.*detail.x)),hash(vec2(knot+1.,173.*detail.y+61.*detail.x)),between*between*(3.-2.*between));
        float apartness=smoothstep(.06,.25,band.z);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          float open=strandVisibility(i,P,outward,ray.direction,ray.span);
          if(open<.0005)continue;
          float count=max(0.,i<4?hairsA[i]:i<8?hairsB[i-4]:hairsC);
          // The skin reads the lamp on the table through this balance (see cabinIrradiance). Hair beside it has to see the same lamp.
          if(i==${sourceCount})ray.energy*=vec3(.941,1.374,1.563);
          light+=relief*ray.energy*(open*1.72)*hairLight(hair,ray.direction,ray.span,count,local,fract(luck+.37*float(i)),apartness);
        }
        #endif
        #ifdef DEBUG_AIR
        #ifndef SHORT_HAIR
        light=opening.w<.2?vec3(.5,0.,0.):opening.w<.5?vec3(.5,.5,0.):opening.w<.8?vec3(0.,.5,0.):vec3(0.,.3,.8);cover=1.;
        #endif
        #endif
        gl_FragColor=vec4(light,cover);
      }`
  });
  coat.userData.ribbon=!(filament&&rooted);
  coat.userData.filament=filament&&rooted;
  if(filament)coat.forceSinglePass=true;
  coat.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(viewport);
    coat.uniforms.coverageSamples.value=renderer.getRenderTarget()?.samples??0;
  };
  return marksMatte(coat);
}
