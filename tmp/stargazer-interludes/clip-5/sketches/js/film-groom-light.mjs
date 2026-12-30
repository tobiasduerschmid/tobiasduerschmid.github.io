// The hair, skin and metalwork sample the same soft fixtures. Fibre tangents,
// the turn of a lock, and the roughness of its surface control its reflection.
import * as T from '/three/three.module.js';
import {lampOcclusion,shadowUniforms} from './film-crew-shadow.mjs';
import {crewLights,emitters,sourceCount} from './film-crew-light.mjs';

// A stored byte of the groom's depth field is exp(-depth/DEPTH_SCALE).
export const DEPTH_SCALE=3;

// How smooth the cuticle of each person's hair is (1 = polished). Every
// other difference between them comes from the dye of their strands.
const profiles={sophia:{polish:.84},mara:{polish:.97},malik:{polish:.855},captain:{polish:.854}};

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

// A drawn ribbon stands for a few hairs lying side by side. Narrower than
// MIN_WIDTH pixels it is drawn that wide and carries the lost width as
// coverage, which the multisampled target resolves (alpha to coverage).
// Not a whole pixel: every fragment takes the same samples of a pixel
// first, so hairs drawn over each other do not add up. At 1.15 a fringe of
// fine hairs side by side all but vanished in master quality. At .6 the
// neighbours fall on different samples and the sheet keeps its density.
const MIN_WIDTH='.6';
// Radii travel as normalized 16-bit numbers of this many metres.
export const RADIUS_SCALE=.002;

// Everything a fibre does with light follows from two things it owns: its
// pigment (the dye attribute) and the roughness of its cuticle. The only
// per-person number left is how smooth the cuticle is.
// filament: a lock of lone hairs (fringe, tendrils, loose hairs). Each is
// drawn as a line whose share of every pixel is worked out exactly and
// blended over what is behind it, as film-facial-fibres.mjs does for down.
// Hairs lying over each other then add up as they do in a photograph
// (ten hairs of a quarter pixel are nearly solid), which samples of a
// multisampled pixel cannot do, and a thin hair is a thin clean line at
// one sample as well as at many.
export function keratin(uniforms,key,rooted=false,filament=false){
  const {polish}=profiles[key];
  const viewport=new T.Vector4();
  const coat=new T.ShaderMaterial({
    side:T.DoubleSide,
    alphaToCoverage:!filament,
    ...filament&&{transparent:true,depthWrite:false,blending:T.CustomBlending,
      blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor},
    defines:{...filament&&{FILAMENT:1},SKY_SHARE:Number(new URLSearchParams(globalThis.location?.search).get('sky')??.5).toFixed(3),...rooted&&{SHORT_HAIR:1},...new URLSearchParams(globalThis.location?.search).has('hairair')&&{DEBUG_AIR:1}},
    uniforms:{
      ...uniforms,
      polish:{value:polish},
      viewport:{value:viewport},
      coverageSamples:{value:4},
      // Set by the groom once its strands exist.
      bundleSpread:{value:0},
      massDye:uniforms.massDye??{value:new T.Vector3(.02,.02,.02)},
      depthSlab:{value:null},depthBody:{value:null},
      depthLower:{value:new T.Vector3()},depthPerMetre:{value:new T.Vector3(1,1,1)}
    },
    vertexShader:`
      attribute vec3 fibre, dye;
      attribute vec4 lustre;
      attribute float signedRadius;
      uniform vec4 viewport;
      uniform vec3 skullCentre,skullRadii;
      #ifndef SHORT_HAIR
      uniform vec3 depthLower,depthPerMetre;
      varying vec3 cell;
      attribute float aperture;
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
      void main(){
        float r=abs(signedRadius)*${RADIUS_SCALE.toFixed(4)};
        float way=sign(signedRadius);
        #ifdef SHORT_HAIR
        // Rooted hairs are carried by the skin as baked ribbons. Their
        // own width stays, only the missing part of a pixel is added.
        vec3 core=position;
        #else
        // The normal attribute holds the side the ribbon was baked along.
        vec3 core=position-normal*(way*r);
        opening=admittedLight(aperture);
        cell=(core-depthLower)*depthPerMetre;
        #endif
        vec4 view=modelViewMatrix*vec4(core,1.);
        vec3 along=mat3(modelViewMatrix)*fibre;
        vec3 side=cross(along,view.xyz);
        side*=inversesqrt(max(1.e-14,dot(side,side)));
        float pixel=max(1.e-7,-2.*view.z/(projectionMatrix[1][1]*viewport.w));
        #ifdef FILAMENT
        float drawn=r+.61*pixel;
        #else
        float drawn=max(r,.5*${MIN_WIDTH}*pixel);
        #endif
        #ifdef SHORT_HAIR
        view.xyz+=side*(way*(drawn-r));
        #else
        view.xyz+=side*(way*drawn);
        #endif
        P=(modelMatrix*vec4(core,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        F=mat3(modelMatrix)*fibre;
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
      uniform float polish,coverageSamples,bundleSpread;
      uniform vec3 massDye;
      #ifndef SHORT_HAIR
      varying vec4 opening;
      varying vec3 cell;
      uniform vec3 skullRadii;
      uniform mediump sampler3D depthSlab,depthBody;
      uniform vec3 depthPerMetre;
      #endif
      ${sources}
      // A normal distribution of unit area: narrowing a lobe raises its
      // peak and never adds light.
      float lobe(float x,float variance){
        return exp(-.5*x*x/variance)*inversesqrt(6.2831853*variance);
      }
      float gaussian(float x,float sharpness){
        return exp(-x*x*sharpness);
      }
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }

      // What a hair mass of this colour says about one fibre. A deep layer
      // of fibres with single-scattering albedo w returns about
      // (1-s)/(1+s), s=sqrt(1-w), of the light (two-flux solution). The
      // dye is that return, so w follows. The cuticle alone reflects about
      // six percent, whatever is left of w passed through the pigment.
      // Black hair (dye near .01) leaves nothing for the inside paths.
      vec3 pigmentPassage(vec3 dyeColour){
        vec3 s=(1.-dyeColour)/(1.+dyeColour);
        vec3 albedo=1.-s*s;
        return clamp((albedo-.06)/.94,0.,1.);
      }

      // The head with its hair is a closed body. A ray towards a lamp
      // on the far side crosses centimetres of hair and the skull, and
      // nothing arrives. Only fibres standing clear of the mass see past it.
      float pastHead(vec3 ray,float spread){
        vec3 d=toShell*ray;
        float d2=dot(d,d);
        float towards=-dot(shell,d)/d2;
        float miss=sqrt(max(0.,dot(shell,shell)-towards*towards*d2));
        float clear=smoothstep(.93-.3*spread,1.09+.3*spread,miss);
        return mix(1.,clear,smoothstep(0.,.12,towards*sqrt(d2)));
      }

      #ifndef SHORT_HAIR
      // The baked opening is the mean transmittance of the hair around
      // the point along the six axis directions, and the direction of the
      // most open side. Read it as a cone of open sky around that side
      // whose share of the sphere is that mean: light inside the cone
      // arrives, light outside has to cross the lock. A wide lamp softens
      // the cone's edge.
      // (Tried and dropped: reading a mean of 1/6 as a whole hemisphere,
      // which is what a fibre on top of a flat layer has. It lit every
      // flank that faces a lamp evenly, a painted patch instead of lines
      // on the outer strands. A flank of hair is not flat at this scale.)
      float throughLock(vec3 axis,float air,vec3 ray,float spread){
        float flat_=air<.1667?3.*air:mix(.5,1.,min(1.,(air-.1667)/.4333));
        float sky=mix(air,flat_,SKY_SHARE);
        float soft=.3+.5*spread;
        float limit=mix(1.+soft,-1.-soft,sky);
        return smoothstep(limit-soft,limit+soft,dot(axis,ray));
      }

      // Optical depth of the whole groom between the point and a lamp.
      // The field gives the open side of the hair around the point, the
      // depth of hair above it that way and through the body the other
      // way. A slanting ray crosses 1/cos as much. Below the horizon of
      // the slab it has the body to cross.
      float hairBetween(vec3 ray,vec4 slab,float below){
        vec3 d=(toShell*ray)*skullRadii;
        d*=inversesqrt(max(1.e-9,dot(d,d)));
        vec3 open=slab.xyz*2.-1.;
        float sure=min(1.,dot(open,open)*1.4);
        float above=-${DEPTH_SCALE.toFixed(1)}*log(max(slab.w,.004));
        float cosine=dot(d,open)*inversesqrt(max(.01,dot(open,open)));
        float outside=smoothstep(-.2,.2,cosine);
        float slanted=mix(below,above,outside)/max(.2,abs(cosine));
        return mix(.5*(above+below),slanted,sure);
      }

      // Marschner's three paths of one fibre, with unit-area lobes, times
      // the cosine of incidence: R off the cuticle in the lamp's colour,
      // TT once through the pigment and out forwards, TRT twice through it
      // and back. Then the light scattered on among neighbours, which
      // returns the dye's own colour.
      vec3 fibreLight(Ray ray,vec3 V,vec3 f,float beta,float shift,vec3 passage,vec3 arrive,vec3 tone){
        vec3 L=ray.direction;
        float si=clamp(dot(f,L),-1.,1.);
        float sv=clamp(dot(f,V),-1.,1.);
        float ci=sqrt(1.-si*si);
        float cv=sqrt(1.-sv*sv);
        float cosPhi=clamp((dot(L,V)-si*sv)/max(.001,ci*cv),-1.,1.);
        // cos of half the difference and sin of half the sum of the two
        // inclinations (exact for the two sines).
        float cosD2=max(.02,.5*(1.+ci*cv+si*sv));
        float h=.5*(si+sv)*inversesqrt(cosD2);
        float halfPhi=sqrt(.5+.5*cosPhi);
        // A lamp disk of angular radius span adds its variance to a lobe.
        float disk=.0625*ray.span*ray.span;
        float fresnel=.0465+.9535*pow(1.-clamp(sqrt(cosD2)*halfPhi,0.,1.),5.);
        float variance=beta*beta;
        // Cuticle scales tilt about three degrees to the root: R leans to
        // the root, TT half as far to the tip, TRT one and a half times.
        float r=fresnel*lobe(h+.055-shift,variance+disk)*.25*halfPhi;
        float enter=(1.-fresnel)*(1.-fresnel);
        float forward=lobe(halfPhi,.03+.25*disk)*.5;
        vec3 tt=enter*passage*lobe(h-.028-.5*shift,.25*variance+disk)*forward;
        vec3 trt=enter*.1*passage*passage*lobe(h-.083-1.5*shift,4.*variance+disk)*.25*halfPhi;
        vec3 single=(vec3(r)+tt+trt)/cosD2;
        // 1.72 = pi * .548 brings the fibre terms to the scale on which
        // the skin's diffuse return is .548 of the same fixtures.
        // Light that went on among the neighbours comes back through
        // their pigment as much as through this fibre's own.
        vec3 among=pow(tone,vec3(.7))*pow(massDye,vec3(.3));
        return ray.energy*arrive*ci*(1.72*single+.548*among);
      }
      #else
      // Clipped hairs follow the living jaw, including its changing angle
      // to the bulb. Keep the tip glints independent of that broad return.
      vec3 shortLight(Ray ray,vec3 n,vec3 R,vec3 V,vec3 f,float shine,float shift){
        vec3 L=ray.direction;
        vec3 H=V+L;
        H*=inversesqrt(max(.00001,dot(H,H)));
        float bend=dot(R,L);
        float front=dot(n,L);
        float disk=.31+.36*ray.span;
        float diffuse=clamp((front+disk)/(1.+disk),0.,1.);
        float wrapped=smoothstep(-.53,.52,bend);
        float curve=1.-.46*abs(dot(f,L));
        float fray=pow(1.-clamp(dot(n,V),0.,1.),1.7);
        float reflection=gaussian(dot(f,H)-shift,71./(1.+ray.span));
        float returnLight=.66*diffuse+.49*wrapped+.31*fray*wrapped;
        vec3 base=ink*curve*returnLight;
        float back=smoothstep(.19,.9,-dot(V,L));
        float glint=shine*wrapped*(.069*reflection+.034*fray);
        glint+=shine*back*fray*(.119+.091*reflection)*smoothstep(-.34,.35,bend);
        return ray.energy*(base+glint);
      }
      #endif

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
        // Inside a mass the pixel is full of hair whatever one fibre
        // covers, and the samples of a pixel cannot add up many thin
        // layers. Only fibres with open air around them are thinned: a
        // lone hair, not a thin lock (a fringe lock has a mean of about
        // .7 and went transparent when it was thinned).
        cover=mix(1.,cover,smoothstep(.75,.95,opening.w));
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
        vec3 n=normalize(N);
        float gloss=.16+1.81*pow(detail.x,4.5);
        float shift=(detail.y-.5)*.142+.014*sin(21.*along+11.*detail.x);
        float response=2.*detail.z*polish;
        float shine=gloss*response*(.35+.65*smoothstep(.0,.18,along));
        vec3 light=ambient*ink*vec3(.48,.44,.39);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          ray.energy*=mix(.084,1.,strandVisibility(i,P,outward,ray.direction,ray.span));
          light+=shortLight(ray,n,outward,V,f,shine,shift);
        }
        #else
        // A strand keeps one cuticle from root to tip: its own roughness,
        // its own scale tilt, and a slow turn of the elliptic shaft that
        // moves the highlight along it. Nothing here depends on the lens.
        float turns=mix(9.,38.,detail.x);
        float resolved=1.-smoothstep(.62,2.32,fwidth(along)*turns);
        float twist=sin(6.2831853*detail.y+turns*along)*resolved;
        float shift=(detail.y-.5)*.07+.025*twist;
        // The ribbon stands for several hairs. Across it their scale
        // tilts differ, which breaks a highlight into fine lines.
        // Close enough to tell them apart (two pixels each), every hair
        // of the ribbon gets its own tilt and tone, and the seam between
        // two round shafts is darker than their crowns.
        float hairs=max(1.,min(floor(band.w+.5),floor(band.z*.5)));
        float across=(.5+.5*band.x)*hairs;
        float lane=floor(across);
        float apart=step(1.5,hairs);
        vec2 own=vec2(hash(vec2(lane+7.,97.*detail.y+13.*detail.x)),hash(vec2(lane+31.,53.*detail.y+29.*detail.x)));
        shift+=(own.x-.5)*.05*apart;
        float crown=1.-abs(2.*fract(across)-1.);
        float relief=mix(1.,(.45+.75*sqrt(crown))*(.75+.5*own.y),apart);
        float beta=mix(.13,.06,detail.x)*(1.6-.7*polish);
        // Lustre z is the share of intact cuticle on this lock (0..2).
        beta*=mix(1.25,.85,clamp(detail.z,0.,1.));
        // One ribbon stands for several hairs that do not lie exactly
        // parallel. Their spread of direction widens the ribbon's lobes.
        // A pixel that holds a bend of the fibre holds all the directions
        // of that bend: their variance belongs to the lobe as well, or
        // curls far away break into single bright points.
        vec3 bendX=dFdx(f),bendY=dFdy(f);
        float bent=min(.03,(dot(bendX,bendX)+dot(bendY,bendY))/12.);
        beta=sqrt(beta*beta+bundleSpread*bundleSpread+bent);
        // The dye is what a deep mass of this hair returns, on the scale
        // on which the skin's diffuse return is .548 of a fixture.
        vec3 tone=min(vec3(.95),ink);
        vec3 passage=pigmentPassage(tone);
        float air=opening.w;
        vec3 freeAxis=opening.xyz;
        freeAxis*=inversesqrt(max(.01,dot(freeAxis,freeAxis)));
        // Room light arrives from everywhere, so the mean opening is
        // exactly the share of it that reaches the fibre.
        float layered=1.-smoothstep(.3,.75,air);
        vec3 room=mix(vec3(.346,.319,.296),vec3(.487,.541,.616),.5+.5*freeAxis.y);
        vec3 light=ambient*air*room*pow(tone,vec3(.7))*pow(massDye,vec3(.3));
        vec4 slab=texture(depthSlab,cell);
        // The packet's opening already accounts for the hair within
        // 18 mm of the point. Read the depth above the place where that
        // reach ends, or the same hair would shade twice.
        vec3 outwardCells=(slab.xyz*2.-1.)*depthPerMetre*.018;
        slab.w=texture(depthSlab,cell+outwardCells).w;
        float below=-${DEPTH_SCALE.toFixed(1)}*log(max(texture(depthBody,cell).r,.004));
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          float open=throughLock(freeAxis,air,ray.direction,ray.span)
            *exp(-hairBetween(ray.direction,slab,below))
            *pastHead(ray.direction,ray.span)
            *strandVisibility(i,P,outward,ray.direction,ray.span);
          // A closed layer of hair takes light like any surface made of
          // small scatterers: what one sees of it is lit by
          // 2*mu_i/(mu_i+mu_v), mu the cosines of lamp and lens to the
          // layer's open side (single scattering in a deep layer). This is
          // what models a wave: bright where it turns to the lamp, dark
          // in the trough, a little brighter along the outline. A fibre
          // standing free has no layer and takes the lamp from any side.
          float lit=max(0.,dot(freeAxis,ray.direction)+.25*ray.span);
          float seen=max(.08,dot(freeAxis,V));
          open*=mix(1.,min(1.7,2.*lit/(lit+seen)),layered);
          if(open<.0005)continue;
          // Light that crossed n fibres survived each with the fibre's
          // forward passage: pale hair lets it in deeper, tinted.
          // Only half of what passes a fibre keeps the lamp's direction.
          vec3 arrive=pow(vec3(open),1.-.5*passage);
          // The skin reads the portable lamp through this balance (see
          // cabinIrradiance). Hair beside it has to see the same lamp.
          if(i==${sourceCount})ray.energy*=vec3(.941,1.374,1.563);
          light+=relief*fibreLight(ray,V,f,beta,shift,passage,arrive,tone);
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
  coat.userData.ribbon=true;
  if(filament)coat.forceSinglePass=true;
  coat.onBeforeRender=renderer=>{
    renderer.getCurrentViewport(viewport);
    coat.uniforms.coverageSamples.value=renderer.getRenderTarget()?.samples??0;
  };
  return coat;
}
