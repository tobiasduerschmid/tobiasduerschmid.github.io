// The hair, skin and metalwork sample the same soft fixtures. Fibre tangents,
// the turn of a lock, and the roughness of its surface control its reflection.
import * as T from '/three/three.module.js';
import {lampOcclusion,shadowUniforms} from './film-crew-shadow.mjs';
import {crewLights,emitters,sourceCount} from './film-crew-light.mjs';

// Transmission is a relative gain for the whole lock. The upper shell
// shifts in metres along the head's forward axis, away from the ear plane.
// The edge term estimates the light re-emerging through the outer layer.
// Tighter coils provide less of this short path than a loose sweep.
const profiles={
  sophia: {polish:.84,transmission:1.71,edgeScatter:3.61,rolled:true,crownDepth:.031,silverFraction:0},
  mara:   {polish:.97,transmission:1.48,edgeScatter:2.59,crownDepth:.016,silverFraction:0},
  malik:  {polish:.855,transmission:1.45,edgeScatter:.025,crownDepth:.017,silverFraction:0},
  captain:{polish:.854,transmission:1.92,edgeScatter:2.63,crownDepth:.031,silverFraction:.21}
};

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

export function keratin(uniforms,key,rooted=false){
  const {polish,transmission,edgeScatter,crownDepth,silverFraction}=profiles[key];
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    defines:rooted?{SHORT_HAIR:1}:profiles[key].rolled?{ROLLED_HAIR:1}:{},
    uniforms:{
      ...uniforms,
      polish:{value:polish},
      bundle:{value:transmission},
      edgeScatter:{value:edgeScatter},
      depthShift:{value:crownDepth},
      silverFraction:{value:silverFraction}
    },
    vertexShader:`
      attribute vec3 fibre, dye;
      attribute vec4 lustre;
      #ifndef SHORT_HAIR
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
      varying vec3 P,N,F,ink,radial;
      varying vec4 coating;
      uniform vec3 center;
      uniform float depthShift;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        P=p.xyz;
        N=mat3(modelMatrix)*normal;
        F=mat3(modelMatrix)*fibre;
        ink=dye;
        vec3 shell=position-center;
        #ifndef SHORT_HAIR
        opening=admittedLight(aperture);
        shell.z-=depthShift*smoothstep(.006,.077,shell.y);
        #endif
        radial=mat3(modelMatrix)*(shell*vec3(1.1,.91,.95));
        coating=lustre;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 P,N,F,ink,radial;
      varying vec4 coating;
      uniform float polish,bundle,silverFraction,edgeScatter;
      #ifndef SHORT_HAIR
      varying vec4 opening;
      #endif
      ${sources}
      float gaussian(float x,float sharpness){
        return exp(-x*x*sharpness);
      }

      // Single-fibre scattering in the tangent frame. R is the reflection
      // at the cuticle, TT the light that passes through the core, and TRT
      // the softer return that reflects once inside it (Marschner et al.).
      vec3 fibreLight(Ray ray,vec3 n,vec3 outward,vec3 V,vec3 f,float shine,float shift,float wisp){
        vec3 L=ray.direction;
        float vi=clamp(dot(f,V),-1.,1.);
        float li=clamp(dot(f,L),-1.,1.);
        float lv=clamp(dot(V,L),-1.,1.);
        // Resolve the azimuth in the plane perpendicular to the fibre.
        float projected=sqrt(max(.001,(1.-li*li)*(1.-vi*vi)));
        float phi=clamp((lv-li*vi)/projected,-1.,1.);
        // The longitudinal half angle is well defined even when L=-V.
        float cosD=sqrt(max(.025,.5*(1.+projected+li*vi)));
        float h=.5*(li+vi)/cosD;
        float azimuth=sqrt(.5+.5*phi);
        float span=ray.span;
        // Approximate the angular variance of a disk and add it to the
        // intrinsic width of each lobe, including the narrow TT peak.
        float spread=.0625*span*span;
        // Elliptic fibres move their fine reflections as they roll. Resolve
        // each secondary glint around the shaft, separately from its
        // longitudinal width (Marschner et al., SIGGRAPH 2003).
        float roll=dot(cross(L,V),f)/projected;
        float glint=gaussian(abs(roll-.72*shift)-.46,9.+28.*polish);
        float breadth=.114-.061*polish;
        float width2=breadth*breadth+spread;
        float surface=gaussian(h+.061-shift,.5/width2)*breadth*inversesqrt(width2);
        float through=gaussian(h-.024-.52*shift,.5/(.00186+.59*spread));
        float internal=gaussian(h-.118-.79*shift,.5/(.013+spread));
        // Keratin has an index of refraction near 1.55 at the cuticle.
        float fresnel=.0465+.9535*pow(1.-clamp(cosD*azimuth,0.,1.),5.);
        float bend=dot(outward,L);
        float turn=dot(outward,V);
        float exposed=smoothstep(-.38-.28*span,.43,bend);
        // Fade the normal term through the tangent view of a double-sided ribbon.
        float wrap=clamp(.41+.51*dot(n,L)*smoothstep(.0,.24,dot(n,V))+.18*span,0.,1.);
        float silver=smoothstep(.027,.15,ink.g);
        float reach=.35+.65*projected;
        float crossing=abs(dot(n,L+V))*inversesqrt(max(.001,2.+2.*lv));
        float ridge=.084+2.18*pow(clamp(crossing,0.,1.),6.);
        float cuticle=surface*azimuth*fresnel*ridge/(.25+.88*span);
        float grazing=smoothstep(.23,.8,-lv);
        float root=smoothstep(-.38,.135,outward.y);
        float side=bend-lv*turn;
        float clear=smoothstep(.208,.386,side);
        float pale=mix(smoothstep(.004,.041,ink.g),1.,silverFraction);
        // A silver lock passes more of the light that reaches its shadowed edge.
        float transmitted=pale*(1.-smoothstep(-.21,.083,bend));
        float optical=.115+.228*bundle;
        optical*=mix(1.,.51+1.13*clear+.82*transmitted,pale);
        float mask=mix(1.,optical*mix(.71+.28*silver,1.,root)*(1.-.27*silver),grazing);
        vec3 returned=ink*internal*azimuth*(.27+.19*silver+1.09*glint);
        returned+=glint*internal*azimuth*fresnel*vec3(.064,.054,.047);
        vec3 body=ink*(.62*wrap+.34*exposed)*(1.-.168*silver);
        vec3 back=exposed*reach*mask*(body+shine*(cuticle+returned));

        // Approximate the distance through the lock along the incoming
        // and outgoing rays. The shared shadow atlas handles the skull.
        float strip=smoothstep(-.06-.32*span,.25,side);
        float forward=smoothstep(.19,.91,-lv);
        float horizon=turn-.157-.239*pale-.055*silverFraction;
        float tilt=turn-dot(outward,f)*vi;
        float edge=gaussian(horizon,40.-23.*pale)*smoothstep(-.72-.1*pale,-.012,bend);
        edge*=.41+.59*gaussian(tilt-.148-.206*pale,14.);
        // Less of the bundle lies in the path of a grazing side light.
        float depth=strip*edge*(.795+.64*clear);
        depth*=mix(1.,.142+.4*clear+1.94*transmitted,pale);
        float az=exp(-2.8*(1.+phi));
        float pigment=dot(ink,vec3(.21,.68,.11));
        vec3 tint=sqrt(clamp((ink+.009)/(pigment+.009),.55,1.48));
        float softness=.014+.986*through;
        float facing=abs(dot(n,L));
        float arc=.127+2.73*pow(clamp(facing,0.,1.),5.);
        float strand=(.015+.193*shine+.019*pale)*arc;
        strand*=bundle*(.72+.28*root+.145*silver);
        float crown=smoothstep(.13,.77,outward.y);
        // Broad forward scattering within a lock fills part of the shadow
        // between the sharper TT peaks, especially in grey hair.
        float multi=(.008+.034*crown+.016*pale)*shine*bundle
          *(.114+.912*arc)*(.68+.72*clear+.68*transmitted);
        float tt=forward*depth*(az*softness*strand+multi);
        float loose=wisp*forward*strip*(.11+.89*through)*(.23+.77*edge)*(.64+.36*root);
        // A tuft below the ear can face away from us even as the ray
        // passes just over its ends. Continue the scattering around the
        // unoccluded tip, without tracing a bright line over the skull.
        float sideFall=smoothstep(.12,.69,side)*smoothstep(.14,.65,-lv);
        float wrapBack=1.-smoothstep(.43,.92,abs(turn));
        float slope=.24+.76*pow(clamp(facing,0.,1.),4.);
        float returnPath=.022+.047*through+.059*strand;
        float haze=sideFall*wrapBack*slope*returnPath*shine*(1.34-.68*crown);
        // Light on an exposed shaft can reach the viewer through only a
        // few neighbours. A finite disk softens the turn towards grazing.
        // Near the far ear only free ends can carry a lamp over the lock.
        float path=smoothstep(.066,.56,side)*smoothstep(.18,.775,-lv);
        float skim=1.-smoothstep(.258,.661+.064*span,abs(turn));
        // Faces turned back into the folded knot transmit only the
        // individual exposed tips through that second layer.
        float lean=smoothstep(-.288,.119,turn);
        float clearance=skim*(.56+.44*root)*path;
        float broad=gaussian(h-.043,24./(1.+24.*spread));
        float scatter=(.009+.045*broad+.122*through)*(.26+.74*slope);
        scatter*=shine*(.48+.52*clear)+.52*wisp;
        // Peaks follow the shaft tangent and the same cuticle variation
        // as its direct glint. Only the narrow, aligned shafts catch both.
        float catchLight=smoothstep(.42,1.12,shine);
        float exposedTip=smoothstep(.69,1.36,shine);
        float gain=(.023+.139*broad+3.51*exposedTip*(.046+.954*broad))*lean;
        float rim=edgeScatter*clearance*(gain*(scatter+1.22*tt+.25*haze)+(.09+.81*lean)*loose);
        float filterLoss=(1.-.88*catchLight)*(.79-.57*lean);
        float depthMask=smoothstep(.08,.86,edgeScatter)*(1.-.78*silver);
        float veil=1.-filterLoss*smoothstep(.23,.72,-lv)*depthMask;
        // Roll off the added flux as the fixture fills a larger angle.
        float peak=reach*max(ray.energy.r,max(ray.energy.g,ray.energy.b));
        rim/=1.+.19*peak*rim;
        #ifdef ROLLED_HAIR
        // Fibres low on the turn of a chignon transmit to neighbours
        // in the roll. Resolve this broad shoulder separately from
        // the isolated tip glints on exposed strands. The aperture and
        // self shadow still gate all of the incoming energy.
        float fold=smoothstep(-.24,.16,outward.y)*smoothstep(.16,.68,-lv);
        fold*=gaussian(turn-.158,9.8)*smoothstep(-.11,.32,side);
        float width=gaussian(h-.052,5.4/(1.+10.*spread));
        float diffuse=(.066+.32*width)*(.42+.58*projected)*(.68+.35*shine);
        // The angular footprint determines how much of the roll can
        // receive the light at once. A narrow source stays specular.
        float extent=smoothstep(.29,.517,span);
        float volume=mix(.0019,2.19,extent*extent);
        diffuse*=volume;
        diffuse/=1.+1.46*peak*diffuse;
        rim=mix(rim,diffuse,fold*(.38+.52*extent));
        #endif
        return ray.energy*(veil*back+reach*tint*(veil*(tt+haze)+loose+rim));
      }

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

      void main(){
        vec3 V=normalize(cameraPosition-P);
        vec3 n=normalize(N);
        vec3 f=normalize(F);
        vec3 R=normalize(radial);
        // A subpixel ribbon seen edge on can extrapolate outside its
        // normalized byte attributes. Allow one count for rounding. Take
        // derivatives before rejecting fragments with no valid coverage.
        #ifndef SHORT_HAIR
        float footprint=fwidth(coating.w);
        #endif
        if(!all(lessThanEqual(abs(coating-.5),vec4(.5+1./255.))))discard;
        vec4 detail=clamp(coating,0.,1.);
        float along=detail.w;
        #ifdef SHORT_HAIR
        float gloss=.16+1.81*pow(detail.x,4.5);
        float shift=(detail.y-.5)*.142+.014*sin(21.*along+11.*detail.x);
        float response=2.*detail.z*polish;
        float shine=gloss*response*(.35+.65*smoothstep(.0,.18,along));
        vec3 light=ambient*ink*vec3(.48,.44,.39);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          ray.energy*=mix(.084,1.,strandVisibility(i,P,R,ray.direction,ray.span));
          light+=shortLight(ray,n,R,V,f,shine,shift);
        }
        #else
        // Keep a lock coherent from root to tip. The material variation
        // already follows each strand, so moving the lens adds no noise.
        float response=2.*detail.z;
        float phase=6.2831853*detail.y;
        float turns=mix(9.,38.,detail.x);
        float sampleSpan=footprint*turns;
        float fine=1.-smoothstep(.62,2.32,sampleSpan);
        float twist=sin(phase+turns*along)*fine;
        float shift=(detail.y-.5)*.096+.033*twist;
        float strength=.136+1.39*detail.x*detail.x*detail.x;
        strength*=.95+.28*twist;
        float shine=strength*sqrt(response)*polish*(.42+.58*smoothstep(.0,.21,along));
        if(dot(n,V)<0.)n=-n;
        float wisp=smoothstep(.49,.88,detail.z)*smoothstep(.074,.126,length(radial));
        wisp*=.094*(.34+.66*strength)*(1.-.68*abs(dot(f,V)));
        float crown=smoothstep(-.20,.86,R.y);
        // A lock has a bright shoulder where light can enter from the
        // fixture and leave toward the eye. Individual tips scatter freely.
        float air=opening.w;
        float tip=smoothstep(.43,.79,air);
        float ridge=smoothstep(.008,.39,air);
        vec3 freeAxis=opening.xyz;
        freeAxis*=inversesqrt(max(.09,dot(freeAxis,freeAxis)));
        float visible=mix(.38,1.,smoothstep(-.41,.47,dot(freeAxis,V)));
        float ambientPath=.18+.69*ridge+.19*tip;
        vec3 light=ambient*ambientPath*(ink*(vec3(.38,.39,.42)+.33*crown)+vec3(.005,.006,.007)*shine*crown);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          float path=strandVisibility(i,P,R,ray.direction,ray.span);
          ray.energy*=mix(.069+1.3*wisp,1.,path);
          float cosine=dot(freeAxis,ray.direction);
          float entrance=smoothstep(-.51-.21*ray.span,.58,cosine);
          // The aperture stores the six-direction mean transmittance,
          // plus the most open direction. Convert mean to optical depth
          // and shorten the path towards that opening. For a near-grazing
          // lamp this preserves isolated tips above a darker interior.
          float tau=-log(max(.031,air));
          float travel=.27+.218*(1.-entrance)+.165*(1.-visible);
          float direct=exp(-tau*travel);
          float shoulder=mix(.55,1.93,entrance)*visible;
          float beam=mix(.121+direct*shoulder,1.42,tip);
          float rim=smoothstep(.067,.52,-dot(V,ray.direction));
          beam*=mix(.84+.13*polish,1.25+.12*tip,rim);
          // Cuticle reflection follows the fibre, while the neighbouring
          // shafts shadow the same glint on the underside of the wave.
          vec3 bundleAxis=normalize(R+.44*freeAxis*(1.-tip));
          light+=beam*fibreLight(ray,n,bundleAxis,V,f,shine,shift,wisp);
        }
        #endif
        gl_FragColor=vec4(light,1.);
      }`
  });
}
