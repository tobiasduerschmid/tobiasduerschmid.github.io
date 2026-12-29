// The control room is one continuous 56 m window in the rear of the hangar.
// Trace the back wall, ceiling, consoles and operators at their own depths.
// The model supplies its outside gallery, rail, lamps and seven structural bays.
export const gallery = /* glsl */`
  uniform vec3 controlRoom;
  float strip(float d,float halfWidth,float px) {
    return clamp((halfWidth-abs(d))/px+.5,0.,1.);
  }
  float repeatAt(float x,float width) { return mod(x+.5*width,width)-.5*width; }
  float station(float x) { return floor((x+4.)/8.); }
  bool passage(float number) { return number==-2. || number==1.; }

  // A pair of lift doors separates the navigation, traffic and service desks.
  vec3 bulkhead(vec2 p,vec3 gold,float px) {
    vec2 corner=max(vec2(0.),abs(p+vec2(0.,1.34))-vec2(1.28,1.58));
    float edge=length(corner);
    float lid=strip(p.x,1.23,px)*strip(p.y-.92,.09,px);
    float port=strip(abs(p.x)-.67,.46,px)*strip(p.y+1.39,.37,px);
    float joint=max(strip(p.x,.05,px),strip(edge-.29,.08,px));
    vec3 metal=mix(gold*.125,vec3(.032,.021,.015),joint);
    float band=strip(abs(p.x)-2.87,.23,px);
    float rib=strip(repeatAt(p.y,.60),.054,px);
    float wall=(.15+.024*p.y)*(1.-.41*band-.13*rib);
    return mix(metal,gold*wall,smoothstep(.36,.46,edge))+
      gold*(.88*lid+.35*port+.13*strip(edge-.48,.025,px));
  }

  vec3 displayLight(vec2 p,float number,float px,vec3 ink) {
    float row=strip(repeatAt(p.y,.25),.043,px);
    float level=chance(vec2(number,floor(p.y*4.+.5)));
    float trace=row*strip(p.x+1.,.35+1.13*level,px);
    float radius=length(p-vec2(1.18,0.));
    float orbit=strip(radius-.64,.048,px)+.5*strip(radius-.36,.045,px);
    if(number==0. || number==2.) {
      trace=strip(p.y-.54*sin((2.6+.6*number)*p.x+.42*number),.051,px);
      orbit=.36*row*strip(p.x,2.1,px);
    }
    return ink*(.027+.14*trace+.09*orbit);
  }

  vec3 controlLight(vec3 p,vec3 way,float size) {
    vec2 slope=way.xy/way.z;
    float px=max(.03,size);
    vec3 gold=vec3(1.,.56,.23), frost=vec3(.21,.57,.82);
    // How far one can look through the room before meeting a bulkhead.
    vec2 wall=(vec2(28.,3.2)-p.xy*sign(slope))/max(abs(slope),vec2(.00001));
    float depth=min(4.9,min(wall.x,wall.y));
    vec2 back=p.xy+slope*depth;
    float bay=repeatAt(back.x,8.), number=station(back.x);
    bool door=passage(number);
    float power=door ? .37 : .52+.57*chance(vec2(number,7.));
    float lamp=exp(-.18*bay*bay);
    float high=smoothstep(-2.9,3.2,back.y);
    vec3 lit=gold*(.064+(.11+.79*lamp)*high)*power;
    if (depth==wall.y) {
      // A pair of long diffusers set into the ribbed ceiling.
      float groove=strip(repeatAt(depth,.64),.042,px);
      lit*=.67-.27*groove;
      if (slope.y>0.) lit+=gold*4.*strip(abs(bay)-1.8,1.36,px)*strip(depth-2.3,.43,px);
    } else if (door) {
      lit=bulkhead(vec2(bay,back.y),gold,px);
    } else {
      float rib=strip(abs(bay)-3.82,.155,px);
      float light=strip(abs(bay)-3.51,.06,px)*strip(back.y-.28,2.29,px);
      float seam=strip(repeatAt(back.x,1.),.025,px);
      lit*=(1.-.88*rib)*(1.-.18*seam);
      lit+=gold*1.25*power*light;
      // A display recessed in each of the wall panels.
      float bezel=strip(bay,2.41,px)*strip(back.y+.4,1.13,px);
      float screen=strip(bay,2.29,px)*strip(back.y+.4,1.02,px);
      lit=mix(lit,vec3(.018,.011,.008),bezel);
      vec3 ink=number==3. || number==-1. ? gold : frost;
      lit+=screen*displayLight(vec2(bay,back.y+.4),number,px,ink);
      lit+=gold*strip(back.y-2.47,.10,px)*strip(bay,3.24,px)*2.6*power;
    }
    // Nearer planes can only occlude a more distant surface.
    if (depth>2.4 && detail>0) {
      vec2 q=p.xy+slope*2.4;
      float staff=chance(vec2(station(q.x),16.));
      q-=vec2(2.75-5.5*staff,-3.2);
      q.x=repeatAt(q.x,8.);
      q.y*=.93+.14*staff;
      float side=(staff-.5)*.24;
      float head=strip(length((q-vec2(side,1.61))*vec2(1.1,.91)),.145,px);
      float shoulders=strip(q.x-side*.5,.20+.05*smoothstep(.76,1.28,q.y),px)*
        smoothstep(.5,.79,q.y)*(1.-smoothstep(1.36,1.56,q.y+.63*abs(q.x-side)));
      float legs=strip(abs(q.x)-.119,.087,px)*(1.-smoothstep(.73,.86,q.y));
      float crew=max(max(shoulders,head),legs)*step(.17,staff);
      lit=mix(lit,gold*(.009+.034*strip(q.y-1.29,.075,px)),crew);
    }
    if (depth>1.5) {
      vec2 desk=p.xy+slope*1.5;
      float x=repeatAt(desk.x,8.);
      float console=strip(x,2.88,px)*(1.-smoothstep(-2.13,-2.03,desk.y));
      if (!passage(station(desk.x))) {
        lit=mix(lit,vec3(.044,.026,.014),console);
        float signalLevel=chance(vec2(station(desk.x),floor(x/1.84+.5)));
        float display=strip(repeatAt(x,1.84),.58,px)*strip(desk.y+1.99,.23,px)*strip(x,2.6,px);
        vec3 led=signalLevel>.7 ? gold : frost;
        lit=mix(lit,led*(.025+.14*signalLevel+.29*strip(desk.y+2.01,.036,px)),display);
      }
    }
    // Aluminium mullions and the warm reflection of the hangar's work lamps.
    float post=strip(repeatAt(p.x,2.),.048,px);
    float rim=strip(repeatAt(p.x-.062,2.),.012,px);
    float reflected=strip(repeatAt(p.x+1.73,8.),.14,px)*exp(-p.y*p.y);
    vec3 room=mix(lit+gold*.16*reflected,vec3(.018,.012,.009),post)+gold*.26*rim;
    return mix(room,gold*.29,smoothstep(.24,1.3,size));
  }
`;
