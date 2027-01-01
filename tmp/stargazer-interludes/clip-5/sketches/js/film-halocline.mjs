import {surface} from './film-shore.mjs';
import {pressureField} from './film-brine-current.mjs';

// A density boundary. The camera and the spectators are underwater.
// This is an artistic two-layer approximation. The small index difference, reduced
// restoring force and scattered light at a mixing edge distinguish it from the open sea.
export const currents=`
  uniform float brineTime;
  uniform vec3 spring;
  uniform float flux;
  uniform vec4 crossings[6];
  float bell(float x){return exp(-x*x);}
  // Height and its derivatives in metres. Travelling modes use a much smaller
  // acceleration than gravity at a free surface. No wind chop or foam.
  vec3 mode(vec2 p,vec2 k,float height,float phase){
    float theta=dot(p,k)+phase-brineTime*sqrt(.71*length(k));
    return height*vec3(sin(theta),cos(theta)*k);
  }
  vec3 internalWave(vec2 p) {
    vec3 h=mode(p,vec2(.38,.71),.030,1.8)+mode(p,vec2(-1.1,.17),.015,.1)
      +mode(p,vec2(.18,-1.63),.0081,.35)+mode(p,vec2(.81,.56),.019,2.15);
    vec2 delta=p-spring.xz;
    float r=length(delta);
    float source=flux*min(1.,1./(.12+.34*r))*bell((r-1.85)/3.46)*(1.-smoothstep(.36,1.76,-delta.x));
    float a=r*5.4-1.96*brineTime;
    h+=.0128*source*vec3(sin(a),5.4*cos(a)*delta/(.001+r));
    for(int j=0;j<6;j++) {
      vec4 eventAt=crossings[j];
      float age=brineTime-eventAt.z;
      vec2 d=p-eventAt.xy;
      float distanceFrom=length(d);
      float front=distanceFrom-.67*age;
      float impulse=eventAt.w*smoothstep(-.25,.45,age)*exp(-max(0.,age)*.51);
      float width=.51+.08*max(0.,age);
      float ring=impulse*bell(front/width);
      float gradient=4.7*sin(front*4.7);
      #ifdef BRINE_PASSAGE
        // The envelope also changes the slope that bends the transmitted ray.
        gradient+=2.*front*cos(front*4.7)/(width*width);
      #endif
      h+=ring*vec3(-cos(front*4.7),gradient*d/(.01+distanceFrom));
    }
    return h;
  }
  // Short crossing swells keep the hall pool moving between entries.
  // Skin, reflections and the visible surface all use the same heights.
  vec3 crossingWave(vec2 p){
    return internalWave(p)+mode(p,vec2(2.73,.82),.017,1.21)
      +mode(p,vec2(-.65,3.52),.011,.7)+mode(p,vec2(-3.87,2.1),.009,2.8);
  }`;

export const interfaceMesh=`
  ${currents}
  #ifdef BRINE_PASSAGE
    ${pressureField}
  #endif
  attribute float boundary;
  varying vec3 place;
  varying vec2 current;
  varying float edgeDistance;
  void main(){
    place=(modelMatrix*vec4(position,1.)).xyz;
    #ifdef BRINE_PASSAGE
      vec3 modeAt=crossingWave(place.xz);
      modeAt.x+=liftAt(fieldAt(place.xz));
    #else
      vec3 modeAt=internalWave(place.xz);
    #endif
    place.y+=modeAt.x;
    current=modeAt.yz;
    edgeDistance=boundary;
    gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
  }`;

export const throughBrine=`
  uniform mat4 project;
  uniform sampler2D reflected,waves;
  uniform vec3 spring;
  uniform float flux,sheen,brineTime,opening,remnant;
  #ifdef VIEW_BELOW
    uniform sampler2D openWater;
    uniform mat4 tilt;
  #endif
  #ifdef BRINE_PASSAGE
    ${pressureField}
    uniform sampler2D wetBody,destination;
    uniform float immersion;
    uniform mat4 wetProject;
    uniform bool wetActive;
    uniform vec4 approach; // strike in the pool plane, breast height, approach weight
  #endif
  varying vec3 place;
  varying vec2 current;
  varying float edgeDistance;
  float bell(float d){return exp(-d*d);}
  // Unpolarised reflection between the two liquid media. The indices are
  // chosen for this fictional instrument and need not specify its chemistry.
  const float eta=1.337/1.394;
  float fresnel(float a){
    float b=sqrt(1.-eta*eta*(1.-a*a));
    vec2 r=vec2(eta*a-b,a-eta*b)/vec2(eta*a+b,a+eta*b);
    return .5*dot(r,r);
  }
  void main(){
    vec3 eye=normalize(cameraPosition-place);
    vec2 p=place.xz;
    float t=brineTime;
    vec2 curl=texture2D(waves,p*.026+vec2(.0013,-.002)*t).xy-.5;
    vec3 whirl=texture2D(waves,p.yx*.057+.18*curl+.24+vec2(.00079,.0011)*t).rgb-.5;
    vec3 grain=texture2D(waves,p*.247+.21*whirl.xy-.0031*t).rgb-.5;
    float margin=edgeDistance+.79*curl.x+.24*whirl.x+.12*grain.y;
    float diffusion=1.-smoothstep(-.04,1.55,margin);
    float fine=1.-smoothstep(-.19,.47,margin);
    vec2 slope=-current+(.024+.042*diffusion)*curl+.019*whirl.xy+.004*grain.xy;
    #ifdef BRINE_PASSAGE
      vec2 poolUV=fieldAt(p);
      vec4 pressure=texture2D(brineField,poolUV);
      vec2 pushed=pressureSlope(poolUV);
      slope-=pushed;
      slope+=pressure.g*(.047*whirl.xy+.026*grain.xy);
    #endif
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    float mu=clamp(dot(eye,n),.012,1.);
    float reflection=fresnel(mu);
    vec3 normalRay=refract(-eye,vec3(0,1,0),eta);
    vec3 ray=refract(-eye,n,eta);
    #ifdef BRINE_PASSAGE
      // At a wing tip the reflected and direct rays coincide. Only distant
      // reflections can move far when the local normal changes.
      vec3 mirrorPoint=vec3(place.x,2.*${surface}-place.y,place.z);
      vec4 flatPoint=project*vec4(mirrorPoint,1.);
      vec2 aligned=.5+.5*flatPoint.xy/flatPoint.w;
      float clearance=textureLod(reflected,aligned,0.).a;
      float reach=.06+2.4*clearance;
      vec4 q=project*vec4(mirrorPoint+vec3(slope.x,0.,slope.y)*reach,1.);
    #else
      vec4 q=project*vec4(place+vec3(slope.x,0.,slope.y)*2.97,1.);
    #endif
    vec2 uv=q.xy/q.w*.5+.5;
    float mask=smoothstep(0.,.042,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
    #ifdef BRINE_PASSAGE
      float blur=.32+clearance*(1.28+.72*pressure.g);
      vec3 image=textureLod(reflected,uv,blur).rgb*mask;
    #else
      vec3 image=texture2D(reflected,uv).rgb*mask;
    #endif
    // A weak return is visible at the far bank. The light of the optical
    // instrument below passes upward with a much smaller angular deflection.
    vec3 echo=image*(.058+.19*pow(1.-mu,1.73)+2.76*reflection)*sheen;
    #ifdef BRINE_PASSAGE
      echo=image*min(.48,.035+.118*pow(1.-mu,2.)+1.74*reflection)*sheen;
    #endif
    float floc=clamp(.41+.71*curl.y+.76*whirl.z+.48*grain.x,0.,1.);
    float sheet=bell((margin-.24-.26*whirl.y-.14*grain.x)*3.4);
    float fringes=bell((margin-.4+.12*grain.y)*14.)*(.17+floc);
    float suspension=.074+.23*diffusion+sheet*.35+fringes*.11;
    float dilution=clamp(suspension*(.41+floc)/(.44+mu),0.,.93);
    float filament=bell((curl.x-.54*whirl.x-.068*grain.z)*21.);
    float density=clamp(.45+.53*floc+.22*filament,0.,1.);
    float warm=exp(-.31*distance(p,spring.xz));
    vec3 silt=mix(vec3(.087,.145,.183),vec3(.58,.302,.12),warm)*density;
    float spark=pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.23,.59,-.8)))),61.);
    vec3 glassLight=vec3(.081,.15,.27)*(.061+.79*diffusion)*(.41+floc+.23*filament);
    vec3 scatter=(glassLight+silt*dilution+spark*vec3(.012,.018,.026))*(.18+.82*flux);
    float r=length(p*vec2(.89,1.11));
    vec3 dark=vec3(.0013,.004,.0134)+vec3(.005,.011,.022)*clamp(floc,0.,1.);
    // Tracer grains are caught in the density gradient. Their motion makes
    // a boundary visible even when the view through it is almost black.
    vec2 stream=vec2(p.x+.29*p.y,p.y-.21*p.x);
    vec2 slide=stream*vec2(.019,.12)+t*vec2(-.0011,.003);
    float cloud=texture2D(waves,slide+curl*.23+.083*whirl.xy).r;
    float crease=bell(23.*(cloud-.49+.16*whirl.y));
    float wisp=smoothstep(.23,.74,cloud+.14*curl.x);
    float lengthAt=distance(p,spring.xz);
    float front=lengthAt+.048*whirl.r+.031*grain.g;
    float circles=.5+.5*cos(10.91*front-2.91*t);
    float fringe=(.12+.88*circles*circles)*bell((front-1.83)/1.29);
    vec3 kick=mix(vec3(1.,.46,.09),vec3(.14,.26,.54),smoothstep(.39,3.46,front));
    vec3 returnLight=vec3(.041,.079,.166)*(.18+.39*wisp+.22*crease+.34*diffusion)*(.53+floc);
    vec3 haloLight=kick*(.17+.96*fringe)*warm;
    float high=bell((p.x-3.)*.19)*bell((p.y-3.87)*.23);
    vec3 reflectionOfRoof=vec3(.033,.031,.108)*high*(.56+.53*wisp);
    vec3 color=dark+scatter+echo+flux*(returnLight+haloLight)+(1.-flux)*reflectionOfRoof*1.09;
    float memory=bell((length(p-vec2(-.72,8.5))-.43)/2.65);
    float rings=.5+.5*cos(8.9*length(p-vec2(-.72,8.5)+.081*whirl.xy)-2.44*t);
    color+=remnant*(vec3(.025,.27,.192)*memory*(.072+.169*rings*rings)*(1.+.67*grain.r)+returnLight*.118);
    float cover=clamp(.315+dilution*.60+.16*reflection,.19,.92);
    #ifdef VIEW_BELOW
      vec4 sight=tilt*vec4(place,1.);
      vec2 there=sight.xy/sight.w*.5+.5;
      vec2 shift=(ray-normalRay).xz*vec2(2.51,-4.94);
      vec2 wrapped=there+vec2(.0,.076)+shift+.013*whirl.xy+.0031*grain.xy;
      vec3 light=texture2D(openWater,wrapped).rgb;
      light*=.82+.76*smoothstep(.26,1.14,max(light.b,light.r));
      vec3 absorption=exp(-vec3(.31,.134,.072)*(.53+.48/(mu+.23)+diffusion));
      float shore=smoothstep(.02,1.39,margin);
      float clear=1.024*opening*(.18+.82*shore)*(1.-reflection);
      vec3 window=light*absorption*vec3(.905,.985,1.18)*clear;
      #ifdef BRINE_PASSAGE
        // The reflection below the diver closes on the actual silhouette.
        // Keep the surface marked in metres as the camera moves sideways.
        vec2 delta=p-approach.xy;
        float gap=max(0.,approach.z);
        float nearGate=approach.w*bell(length(delta)/3.15);
        float proximity=1.-smoothstep(.0,1.83,gap);
        float silver=nearGate*(.13+.21*proximity)*(1.-.74*clearance);
        window*=1.-(.43+.32*nearGate)*pressure.b;
        window*=1.-.46*silver;
        echo+=image*silver;
        vec4 hit=wetProject*vec4(place,1.);
        vec2 direct=.5+.5*hit.xy/hit.w;
        // Dip below the swell before anyone enters. The same star field
        // is refracted by the ceiling of the destination sea.
        if(immersion>0.){
          // The distant view bends with each crest. Keep the fine silt
          // on a shorter scale so the swells read through the reflection.
          vec2 tap=clamp(direct+.106*shift+.005*grain.xy,.001,.999);
          vec3 deep=texture2D(destination,tap).rgb;
          float level=mix(-.26,1.28,immersion)+.11*whirl.g+.09*curl.r;
          float under=smoothstep(-.16,.18,level-direct.y);
          float glint=bell((level-direct.y)*18.)*(.32+.68*floc);
          vec3 water=deep*vec3(1.14,1.47,1.67)+vec3(.006,.019,.033)*(.4+.6*floc);
          window=immersion>=1.?water:mix(window,water,under);
          window+=glint*vec3(.053,.142,.187);
        }
        if(wetActive){
          vec4 atSkin=textureLod(wetBody,direct,.15);
          float depth=1.-atSkin.a;
          // Only the rays traversing a thickness of brine are deflected.
          vec4 below=textureLod(wetBody,direct+shift*depth*.074,.18+depth*1.75);
          window=window*(1.-below.a)+below.rgb*(1.-.18*depth);
        }
        // Bending the density layer concentrates light on the leading fold.
        // It breaks up on the suspended grains, then follows the real waves
        // outwards. Where two wakes meet, their slopes add or cancel.
        vec2 fold=current+pushed;
        float lip=smoothstep(.076,.275,length(fold));
        float caustic=bell((grain.x+.54*whirl.y-.27*curl.y)*13.);
        float swell=dot(current,vec2(-.74,.67));
        float sheenAtCrest=smoothstep(.03,.117,swell+.018*whirl.x);
        window*=1.+1.36*clamp(swell,-.13,.13);
        window+=vec3(.017,.054,.085)*sheenAtCrest*(.39+.61*floc);
        float lace=pressure.a*(.18+.52*wisp+.3*filament);
        // Uneven mineral density leaves gaps in the return light.
        float lode=smoothstep(-.17,.18,.52*curl.y+.69*whirl.x+.32*grain.r);
        float minerals=.21+.24*wisp+.37*filament+.94*caustic;
        float bankFacing=smoothstep(-.06,.18,dot(fold,vec2(-.74,.67)));
        vec3 refracted=mix(vec3(.057,.33,.48),vec3(.39,.25,.098),bankFacing*.86);
        window+=vec3(.054,.168,.228)*(lace+.33*pressure.g);
        window+=refracted*minerals*(lip*(.11+.60*lode)+pressure.a*.79)*(1.-.42*pressure.b);
      #endif
      color=mix(color,window+echo*1.27+dark*.26+returnLight*(.19+.34*diffusion),opening);
      color+=opening*(.54*silt*dilution+glassLight*.47);
      cover=mix(cover,.51+.473*shore,opening);
      #ifdef BRINE_PASSAGE
        cover=mix(cover,1.,shore*opening);
      #endif
    #endif
    gl_FragColor=vec4(color,cover);
  }`;
