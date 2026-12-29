import {
  hull, iron, silver, brass, turbine, windows, lamp, beacon, conductor, copper,
  armor, cavity, steel, carbon, weathered, amber, plasma, flux, ceramic, marking, hazard, foil, tempered,
  portLight, starboardLight, strobe, energy, energyWall, warmth, warmthWall,
} from './flight/wanderer-mesh.mjs';
import { archPoint, jumpArches } from '../jump-arches.mjs';
import { keelPoint } from './flight/wanderer-frame.mjs';

// The superconducting loop carries its angle in the U channel, leaving
// no coordinate across the lens. Measure its centre line on the drawing.
const coils = jumpArches.map(arch => {
  const at = (angle,radius = -12.7) => keelPoint(archPoint(arch,angle,-5,radius));
  const [x,down] = at(0,-arch.rise);
  const rise = down-at(0)[1];
  const reach = at(Math.PI/2)[2], port = -at(-Math.PI/2)[2];
  const fixed = value => value.toFixed(5);
  return `if (abs(place.x-${fixed(x)})<.1) {
    vec2 radius=vec2(${fixed(rise)},place.z<0. ? ${fixed(port)} : ${fixed(reach)});
    return (length((place.yz-vec2(${fixed(-down)},0.))/radius)-1.)*radius.x;
  }`;
}).join('\n');

// All dimensions in the plating are metres. Integrate a narrow strip over
// the pixel, including when both edges fall inside the same sample.
const fittings = /* glsl */`
  float strip(float d,float r,float pixel){
    return clamp((r-d)/pixel+.5,0.,1.)-clamp((-r-d)/pixel+.5,0.,1.);
  }
  vec3 batch(vec2 id){
    vec3 n=fract(id.xyx*vec3(.1031,.1030,.0973));
    n+=dot(n,n.yxz+33.33);
    return fract((n.xxy+n.yxx)*n.zyx);
  }

  // Each gallery bay contains two casements. A sill and a rail run in
  // front of the glass. The equipment behind it moves with the view.
  vec3 cabin(vec3 eye,vec3 n,vec2 span,out vec3 tint){
    vec2 uv=flatPlace*vec2(2.,1.);
    span.x*=2.;
    vec2 q=vec2(fract(uv.x),uv.y)-.5;
    // The modelling pass has already offset the room numbers per row.
    vec3 room=batch(vec2(floor(uv.x),41.));
    vec2 glass=vec2(strip(q.x,.322,span.x),strip(q.y,.257,span.y));
    float wide=max(span.x,span.y);
    float pane=glass.x*glass.y;
    vec3 bulb=mix(vec3(1.,.39,.095),vec3(1.,.71,.43),room.x);
    if (room.z>.92) bulb=vec3(.53,.75,1.);
    float light=(.038+step(.28,room.y))*(.27+.71*room.z);
    tint=mix(vec3(.071,.083,.109),vec3(.013,.022,.038),pane);
    if (detail>0 && wide<.9) {
      float sill=strip(q.y+.301,.033,span.y);
      float bar=strip(q.x,.023,span.x);
      float post=strip(abs(q.x)-.365,.04,span.x);
      tint+=vec3(.16,.14,.117)*(sill+.54*post+.48*bar*glass.y);
      vec3 along=normalize(vec3(n.z,0.,-n.x)+vec3(.0001,0.,0.));
      vec2 wall=q-.18*vec2(dot(eye,along),eye.y)/max(.3,dot(eye,n));
      float back=strip(wall.x,.30,span.x)*strip(wall.y,.25,span.y);
      float cabinet=strip(wall.x-.32*(room.z-.5),.064,span.x);
      float shelf=strip(wall.y+.108,.023,span.y);
      float ceiling=strip(wall.y-.15,.037,span.y);
      float transom=strip(q.y-.127,.012,span.y);
      light*=(.17+.74*back*(1.-.51*cabinet-.39*shelf)+1.19*ceiling);
      light*=1.-.91*max(bar,transom);
    }
    return mix(bulb*1.55*pane*light,vec3(.145,.084,.041),smoothstep(.29,1.05,wide));
  }

  // A narrow luminous tube behind a dark reflector. The little approach
  // lamps keep their full aperture. Long fittings have separate lenses.
  float diffuser(vec2 size,vec2 span,inout vec3 housing){
    bool across=size.x>size.y;
    float w=across ? size.y : size.x;
    float d=abs((across ? flatPlace.y : flatPlace.x)-.5);
    float pixel=across ? span.y : span.x;
    float radius=clamp(.162/max(.01,w),.065,.41);
    float lamp=strip(d,radius,pixel);
    float lip=strip(d-radius-.084,.038,pixel);
    if (detail>0) {
      float count=max(1.,floor(max(size.x,size.y)/2.8));
      float u=across ? flatPlace.x : flatPlace.y;
      float joint=strip(fract(u*count)-.5,.439,max(.01,(across ? span.x : span.y)*count));
      lamp*=.18+.82*joint;
    }
    housing=vec3(.055,.067,.090)+vec3(.27,.24,.205)*lip;
    float visible=mix(lamp,.6*radius,smoothstep(.53,2.2,pixel));
    return mix(1.,.025+visible+.064*lip,smoothstep(.18,.76,w));
  }

  float acrossCoil(){
    ${coils}
    return 0.;
  }
  float ribbon(float d,float radius,float pixel,inout vec3 housing){
    float lit=strip(d,radius,pixel);
    float rim=strip(abs(d)-radius-.115,.048,pixel);
    housing=vec3(.037,.047,.066)+vec3(.23,.24,.25)*rim;
    return .026+.96*lit+.105*rim;
  }
`;

// The pressure hull, machinery recesses and spars use different stock.
// The broad faces take removable covers, with a finer scale below the
// eaves. The small bevels feed the same lighting as the actual castings.
const courses = /* glsl */`
  void serviceCover(vec2 q,vec2 h,float foot,vec3 lot,inout float shade,inout float bare,inout vec2 tilt){
    vec2 d=abs(q)-h;
    float edge=max(max(d.x,d.y),.7071*(d.x+d.y+.275));
    vec2 outwards=d.x>d.y ? vec2(sign(q.x),0.) : vec2(0.,sign(q.y));
    float inside=clamp(.5-edge/foot,0.,1.);
    float seal=strip(edge,.064,foot);
    float rim=strip(edge-.122,.055,foot);
    shade*=1.-.56*seal;
    bare+=.60*rim;
    tilt+=outwards*.27*(rim-seal);
    if (lot.z>.87) {
      float vane=(fract(q.y/.36)-.5)*.36;
      float visible=1.-smoothstep(.082,.34,foot);
      float crown=strip(vane-.052,.046,foot);
      float slot=strip(vane+.051,.047,foot);
      shade*=mix(1.,.55+visible*(.34*crown-.29*slot),inside);
      bare+=.36*inside*visible*crown;
      tilt.y+=inside*visible*.29*(crown-slot);
    } else {
      float latch=strip(abs(q.x)-h.x+.34,.11,foot)*strip(q.y-.32,.37,foot);
      float grip=strip(abs(q.x)-h.x+.34,.043,foot)*strip(q.y-.32,.27,foot);
      shade*=1.-inside*(.086+.49*latch);
      bare+=.8*grip;
      float label=strip(q.x+.37*h.x,.21*h.x,foot)*strip(q.y+.66*h.y,.051,foot);
      bare+=.34*label;
    }
  }

  void plating(inout Surface s,vec2 p,vec3 u,vec3 v,float foot,bool dark,float amount){
    vec2 course=dark ? vec2(12.6,5.1) : vec2(22.4,9.6);
    p.x+=floor(p.y/course.y)*course.x*.37;
    vec2 index=floor(p/course);
    vec3 cut=batch(index);
    vec2 pitch=course/(1.+step(vec2(.42,.69),cut.xy));
    vec2 sheet=floor(mod(p,course)/pitch);
    vec3 lot=batch(index*2.+sheet+71.);
    vec2 h=.5*pitch,q=mod(p,pitch)-h,dist=h-abs(q);
    float corner=.7071*(dist.x+dist.y-.43);
    float side=min(dist.x,dist.y);
    float edge=min(side,corner);
    vec2 direction=dist.x<dist.y ? vec2(sign(q.x),0.) : vec2(0.,sign(q.y));
    if(corner<side) direction=.7071*sign(q);
    float joint=clamp((.046-edge)/foot+.5,0.,1.)*min(1.,.26/foot);
    float lip=strip(edge-.114,.061,foot);
    float shade=(1.-.54*joint)*(1.-.17*exp2(-2.45*side));
    float bare=.46*lip;
    vec2 tilt=.23*lip*direction+.016*(lot.xy-.5);
    if (detail==2 && foot<.42) {
      // A turned fastener inside a shallow countersink. The collar and
      // the head merge to a single glint as the camera leaves the hull.
      float interval=pitch.x/max(2.,round(pitch.x/2.14));
      vec2 hole=vec2(mod(q.x,interval)-.5*interval,dist.y-.35);
      float r=length(hole);
      float shown=1.-smoothstep(.144,.42,foot);
      float sink=shown*strip(r,.098,foot),cap=shown*strip(r,.065,foot);
      shade*=1.-.61*sink;
      bare+=.93*cap;
      tilt+=.23*hole/max(r,.01)*(cap-sink);
    }
    if (lot.z>(dark ? .50 : .72) && foot<.79) {
      serviceCover(q,h*vec2(.61,.53),foot,lot,shade,bare,tilt);
    }
    vec3 batchColour=mix(vec3(.91,.97,1.07),vec3(1.08,1.01,.91),lot.y);
    batchColour*=.84+.32*lot.x;
    bare=min(1.,bare);
    vec3 steel=mix(vec3(.22,.25,.28),vec3(.53,.49,.42),cut.z);
    vec3 paint=mix(s.colour*batchColour,steel,bare*(dark ? .46 : .76));
    s.colour=mix(s.colour,paint*shade,amount);
    s.open*=mix(1.,shade,amount*.62);
    s.rough=clamp(s.rough+amount*(.11*(lot.x-.5)-.185*bare+.07*joint),.165,.87);
    s.metal=mix(s.metal,.86,amount*bare);
    vec3 bend=u*tilt.x+v*tilt.y;
    s.normal=normalize(s.normal+amount*(bend-s.normal*dot(s.normal,bend)));
  }

  // Round off the actual edges of castings. Gradients give the distance
  // in metres to the four edges even on a skewed, tapered shoulder.
  void rolledEdge(inout Surface s,vec2 size,vec2 span,vec3 a,vec3 b,float visible){
    vec2 reach=min(flatPlace,1.-flatPlace)*size;
    bool first=reach.x<reach.y;
    float d=first ? reach.x : reach.y;
    float foot=max(.005,first ? span.x*size.x : span.y*size.y);
    float width=min(.164,.20*min(size.x,size.y));
    float lip=strip(d-.62*width,.56*width,foot)*visible;
    float edge=strip(d-width*1.49,width*.19,foot)*visible;
    vec3 normal=first ? a : b;
    float way=sign((first ? flatPlace.x : flatPlace.y)-.5);
    vec3 outward=normal*way*inversesqrt(max(1e-20,dot(normal,normal)));
    s.normal=normalize(s.normal+.38*lip*outward);
    s.rough=mix(s.rough,.246,.73*lip);
    s.colour=mix(s.colour,vec3(.45,.41,.35),.28*lip)*(1.-.31*edge);
    s.open*=1.-.19*edge;
  }
`;

// The flight hull carries the dock's finish numbers and UVs. Give them
// the fourth film's lacquer, local illumination and solar shadow.
export const hullShader = painted => /* glsl */`
  uniform sampler2D colour, form, finish;
  uniform sampler2D machinery, workForm, workFinish;
  uniform sampler2D brasswork, brassForm, brassFinish;
  uniform vec4 portal;
  ${fittings}
  ${courses}
  void main(){
    vec3 eye=normalize(cameraPosition-place);
    vec3 dx=dFdx(place), dy=dFdy(place);
    vec3 n=normalize(cross(dx,dy));
    if (dot(n,eye)<0.) n=-n;
    float foot=max(.012,max(length(dx),length(dy)));
    vec2 du=dFdx(flatPlace), dv=dFdy(flatPlace);
    vec2 span=max(vec2(.001),abs(du)+abs(dv));
    vec3 left=cross(dy,n), up=cross(n,dx);
    float det=dot(dx,left);
    vec3 a=sign(det)*(left*du.x+up*dv.x), b=sign(det)*(left*du.y+up*dv.y);
    vec2 size=abs(det)/max(vec2(1e-10),vec2(length(a),length(b)));
    // The materials have two hundredths of clearance to the next number.
    float kind=floor(mark.r+.008), shade=clamp(mark.r-kind,0.,1.);
    vec3 axis=abs(n);
    vec3 u=axis.x>max(axis.y,axis.z) ? vec3(0,0,1) : vec3(1,0,0);
    vec3 v=axis.y>max(axis.x,axis.z) ? vec3(0,0,1) : vec3(0,1,0);
    vec2 p=vec2(dot(u,place),dot(v,place));
    bool plated=kind==${hull}. || kind==${armor}. || kind==${weathered}. || kind==${ceramic}.;
    bool brass=kind==${brass}. || kind==${conductor}. || kind==${copper}. || kind==${foil}.;
    bool dark=kind==${cavity}. || kind==${iron}. || kind==${carbon}. || kind==${turbine}.;
    bool metalwork=plated || brass || dark || kind==${steel}. || kind==${silver}. || kind==${tempered}.;
    vec2 uv=p/(plated ? 76. : 26.);
    vec3 wear,relief,grain;
    if (brass) {
      uv*=1.43;
      grain=texture2D(brasswork,uv).rgb;
      relief=texture2D(brassForm,uv).rgb;
      wear=texture2D(brassFinish,uv).rgb;
    } else if (dark) {
      uv*=1.07;
      grain=texture2D(machinery,uv).rgb;
      relief=texture2D(workForm,uv).rgb;
      wear=texture2D(workFinish,uv).rgb;
    } else {
      grain=texture2D(colour,uv).rgb;
      relief=texture2D(form,uv).rgb;
      wear=texture2D(finish,uv).rgb;
    }
    vec3 pigment=vec3(.33,.37,.42), glow=vec3(0.);
    float rough=.36, metal=.74, open=relief.b, reflectance=1.;
    if (plated) {
      float tone=kind==${ceramic}. ? shade : kind==${armor}. ? .42 : kind==${weathered}. ? .22 : .10;
      pigment=mix(vec3(.19,.24,.31),vec3(.54,.56,.60),tone);
      metal=.54; rough=.46;
    } else if (brass) {
      pigment=vec3(.69,.51,.28); rough=.34; metal=.84;
    } else if (dark) {
      pigment=kind==${carbon}. ? vec3(.058,.069,.087) : vec3(.182,.206,.255);
      open*=kind==${cavity}. ? .44 : .87;
      rough=.48; metal=.53;
    } else if (kind==${tempered}.) {
      pigment=mix(vec3(.57,.29,.15),vec3(.18,.24,.40),smoothstep(.16,.59,shade));
      rough=.31; metal=.95;
    } else if (kind==${silver}.) {
      pigment=vec3(.65,.68,.73); rough=.28;
    } else if (kind==${hazard}.) {
      pigment=mix(vec3(.04),vec3(.81,.39,.045),smoothstep(.42,.58,fract(flatPlace.x+.8*flatPlace.y)));
    } else if (kind==${windows}.) {
      glow=cabin(eye,n,span,pigment);
      metal=.1; rough=.16;
    } else if (kind==${lamp}. || kind==${amber}.) {
      vec3 light=kind==${lamp}. ? vec3(4.1,1.94,.67) : vec3(2.15,.91,.22);
      if (kind==${lamp}. && place.x<330. && place.z>80.) glow=light*ribbon(flatPlace.x-.5,.235,span.x,pigment);
      else glow=light*diffuser(size,span,pigment);
    } else if (kind==${beacon}. || kind==${plasma}. || kind==${flux}.) {
      glow=vec3(.075,.33,.64);
      if (kind==${flux}.) glow*=ribbon(acrossCoil()/5.3,.22,foot/5.3,pigment);
    } else if (kind>=${portLight}. && kind<=${strobe}.) {
      glow=kind==${portLight}. ? vec3(2.,.15,.08) : kind==${starboardLight}. ? vec3(.11,1.84,.52) : vec3(1.38);
    } else if (kind>=${energy}. && kind<=${warmthWall}.) {
      bool warm=kind>=${warmth}.;
      float side=flatPlace.y, width=(warm ? .006 : .019)+.34*span.y*span.y;
      float stripe=(warm ? .113 : .167)*inversesqrt(width)*exp2(-side*side/width);
      vec3 tint=warm ? vec3(1.,.52,.18) : vec3(.095,.37,.69);
      float clampAt=strip(mod(flatPlace.x,3.86)-1.93,.092,span.x);
      float ledge=strip(abs(side)-.34,.036,span.y);
      glow=tint*(kind==${energyWall}. || kind==${warmthWall}. ? .014 : .021+stripe*(1.-.86*clampAt));
      pigment=vec3(.038,.044,.058)+vec3(.27,.24,.19)*(ledge+.42*clampAt);
    }
    // Light falls across the plated rim from the warm deck inside.
    vec2 gap=max(abs(place.xy-portal.xy)-portal.zw,vec2(0.));
    float hall=exp2(-.38*length(gap))*smoothstep(30.,69.,place.z);
    float spill=1.-.65*smoothstep(91.,98.,place.z);
    vec3 lamps=vec3(.82,.356,.078)*hall*spill*lampPower;
    // The short route to the deck runs obliquely under the plating.
    // Shield the external panels from the receiving lights. Inside,
    // overlapping cones pick out the cargo rails and the landing lane.
    if (place.z<95. && place.z>9. && place.x>562. && place.x<676. && abs(place.y)<24.) {
      float ceiling=1.-smoothstep(12.,20.,place.y);
      float inward=smoothstep(0.,7.,95.-place.z);
      float lane=place.x-portal.x-1.24*(98.-place.z);
      float passage=(1.-smoothstep(24.,32.,abs(lane)))*smoothstep(53.,68.,place.z);
      float cargo=(1.-smoothstep(50.,61.,place.z))*smoothstep(651.,660.,place.x);
      float z=mod(place.z-17.2+5.095,10.19)-5.095;
      float cones=.10+1.8/(1.+.20*z*z+.036*pow(abs(place.y+1.1),2.));
      float pool=.16+.8/(1.+.07*pow(abs(abs(lane)-13.),2.));
      lamps+=vec3(1.,.46,.115)*(cargo*cones+passage*pool)*inward*ceiling*lampPower;
    }
    float flank=smoothstep(40.,85.,place.z)*smoothstep(295.,412.,place.x)*(1.-smoothstep(749.,895.,place.x));
    float under=exp2(-.014*pow(abs(place.y-19.),2.))*(.72-.44*n.y);
    lamps+=vec3(.71,.305,.085)*flank*under*lampPower;
    lamps+=vec3(.11,.071,.038)*(.45+.55*max(0.,n.x));
    float sky=.48+.47*n.y;
    Surface s=Surface(pigment*(.34+2.25*grain),clamp(rough+.44*(wear.r-.5),.15,.93),
      metal,n,sky,1.-sky,lamps,open);
    if (kind==${marking}.) {
      float ivory=step(.5,shade), across=flatPlace.y-.5;
      float spill=exp2(-14.*across*across)*smoothstep(0.,.07,flatPlace.x)*(1.-smoothstep(.93,1.,flatPlace.x));
      s.colour=mix(vec3(.010,.013,.020),vec3(.86,.80,.68),ivory);
      s.metal=0.; s.rough=.9;
      reflectance=mix(.08,1.,ivory);
      glow=mix(vec3(.060,.034,.012)*spill,vec3(2.,1.55,.90),ivory);
    } else if (metalwork && detail>0) {
      vec3 fine=texture2D(form,uv.yx*4.3+.37).rgb;
      vec2 tilt=(relief.xy-.5)*2.17+(fine.yx-.5)*.46;
      vec3 bend=tilt.x*u+tilt.y*v;
      s.normal=normalize(n+bend-n*dot(bend,n));
      s.colour*=mix(.69,1.28,texture2D(finish,uv*.28).r)*(.56+.45*fine.b);
      s.rough=clamp(s.rough+.11*(fine.b-.75),.16,.91);
      float visible=1.-smoothstep(.51,1.57,foot);
      if (visible>0.) {
        if (plated || dark || brass || kind==${steel}.)
          plating(s,p,u,v,foot,dark || brass,visible*(plated ? 1. : brass ? .52 : .64));
        if (detail==2 && min(size.x,size.y)>.23) rolledEdge(s,size,span,a,b,visible);
      }
      ${painted('coat(s,uv*4.8,place,.89);')}
    }
    float sun=dot(n,sunWay)>-.05 ? shipShade(place,n) : 0.;
    gl_FragColor=vec4(lit(s,place,eye,sun)*reflectance+glow*lampPower,1.);
  }`;
