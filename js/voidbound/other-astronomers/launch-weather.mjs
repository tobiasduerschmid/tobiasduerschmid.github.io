// A low bank over the ocean. March across a finite depth of wet air on
// each side of the sunrise. Coordinates are kilometres in the world, so
// the bright rims, the cloud bases and the horizon separate in the climb.
export const cloudField = /* glsl */`
  float vapourAt(vec3 p,float width,float grain) {
    float blanket=1.-smoothstep(.37,1.48,abs(p.z));
    vec3 q=p*vec3(.053,.087,.047)+vec3(.254,.163,.45);
    float swell=textureLod(gas,q,0.).r;
    float cell=textureLod(gas,q.zxy*1.94+vec3(.17,.63,.38),0.).r;
    float curl=textureLod(gas,q.yzx*4.61+.68,0.).r;
    float shred=textureLod(gas,q*9.72+.48,0.).r;
    float fine=textureLod(gas,q.zxy*20.2+.295,0.).r;
    float shape=.48*swell+.26*cell+.14*curl+.084*shred+.036*fine;
    // The maritime layer has a level underside. Toward the cloud tops
    // neighbouring updrafts cut deep, irregular pockets of clear sky.
    float threshold=.39+.63*(p.y-.66)/width+.20*abs(p.z);
    float deck=smoothstep(.31,.61,p.y+.41*(curl-.45)+.15*(shred-.6));
    return deck*blanket*smoothstep(-.008-grain,.175+grain,1.17*shape-threshold);
  }

  float bankHeight(float bearing,float width) {
    float rightBank=exp(-11.*(.91-bearing)*(.91-bearing));
    float leftBank=exp(-26.*(.48+bearing)*(.48+bearing));
    return width*(.22+.25*smoothstep(.035,.37,abs(bearing))+.69*rightBank+.66*leftBank);
  }

  // The short waves average out most fine structure. Probe the same
  // nearby bank in the reflected direction before adding the hull.
  vec3 reflectedWeather(vec3 site,vec3 way,vec3 sky) {
    vec2 axis=normalize(toSun.xz);
    float forward=dot(way.xz,axis);
    if(forward<.36 || way.y>.30) return sky;
    vec2 right=vec2(-axis.y,axis.x);
    float bearing=dot(way.xz,right)/forward;
    float path=(13.-dot(site.xz*.001,axis))/forward;
    if(path<=0.)return sky;
    float h=way.y*path+path*path/(2.*R);
    float height=bankHeight(bearing,2.65);
    vec3 p=vec3(dot(site.xz*.001+path*way.xz,right)+63.,h,0.);
    float cover=vapourAt(p,height,.11);
    float front=vapourAt(p-.56*vec3(bearing,way.y/forward,1.),height,.11);
    float shade=vapourAt(p+vec3(0.,toSun.y,.66),height,.11);
    float strength=smoothstep(.04,.20,abs(bearing))*smoothstep(.36,.58,forward);
    strength*=1.-smoothstep(.18,.30,way.y);
    vec3 colour=mix(vec3(.53,.23,.105),vec3(.077,.055,.123),smoothstep(.08,.84,shade+.44*cover));
    return mix(sky,colour,.51*strength*smoothstep(.03,1.06,cover+front));
  }`;

export const marineClouds = /* glsl */`
  vec3 sunriseBanks(vec3 way,vec3 sky) {
    if(high>4.2 || way.y>.34) return sky;
    vec2 axis=normalize(toSun.xz);
    vec2 right=vec2(-axis.y,axis.x);
    float forward=dot(way.xz,axis);
    if(forward<.24) return sky;
    float bearing=dot(way.xz,right)/forward;
    float opening=smoothstep(.03,.15,abs(bearing))*smoothstep(.24,.50,forward);
    float flight=(1.-smoothstep(1.7,4.2,high))*opening*(1.-smoothstep(.24,.34,way.y));
    if(flight<.001) return sky;
    vec2 origin=eye.xz*.001;
    float x=dot(origin,right), depth=dot(origin,axis);
    float glimmer=exp(-3.*abs(bearing));
    // The left bank catches the sun. Taller cells beyond the right-hand
    // shoulder of the ship put the silhouette against a break in the clouds.
    for(int layer=0;layer<2;layer++){
      float bank=layer==0?37.:13.;
      float width=layer==0?3.3:2.65;
      float length_=(bank-depth)/forward;
      float outwards=x+bearing*(bank-depth);
      float sweep=abs(bearing);
      float height=bankHeight(bearing,width);
      float limit=high+way.y*length_+length_*length_/(2.*R);
      if(limit>height+1.72 || limit<.12) continue;
      float grain=min(.09,pixel*length_*1.07);
      float trans=1.;
      vec3 source=vec3(0.);
      const int samples=32;
      for(int j=0;j<samples;j++){
        float z=3.*((float(j)+.5)/float(samples)-.5);
        float t=length_+z/forward;
        float h=high+way.y*t+t*t/(2.*R);
        vec3 p=vec3(outwards+z*bearing+float(layer)*63.,h,z);
        float density=vapourAt(p,height,grain);
        if(density<.003)continue;
        // Probe toward the low sun. Thick folds shade those in front,
        // thin edges admit direct sunlight as well as warm forward scatter.
        vec3 toward=vec3(0.,toSun.y+.01,1.);
        float shade=.64*vapourAt(p+.41*toward,height,grain)+.82*vapourAt(p+1.03*toward,height,grain);
        float sun=exp(-3.55*shade-.94*density);
        float edge=exp(-2.75*shade-2.2*density);
        float gold=1.55*sun+edge*(.86+1.74*glimmer);
        vec3 damp=mix(vec3(.196,.078,.073),vec3(.082,.061,.147),smoothstep(0.,1.,sweep));
        vec3 tint=damp*(.68+.66*h/height)+vec3(1.,.464,.157)*gold*(.54+.91*glimmer);
        float covered=1.-exp(-density*(13./float(samples))/forward);
        source+=trans*covered*tint;
        trans*=1.-covered;
        if(trans<.018)break;
      }
      float depthAir=(layer==0?.55:.88)*flight*smoothstep(.16,.55,limit);
      sky+=depthAir*(source-sky*(1.-trans));
    }
    return sky;
  }
`;
