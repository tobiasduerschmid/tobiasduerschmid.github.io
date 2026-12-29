import { backing, pitch, secondaryMirror, strutSize } from './space-telescope-mirror.mjs';

// The print and the fly-by use the same negative. Spend the extra work
// here, once, while the photograph is being exposed behind the newspapers.
export const telescopeCoatings = `
// Round a point on the hexagonal grid in cube coordinates, so all three
// axes select the same tile. The reflection and the casting share a grid.
vec3 segmentAt(vec2 p) {
  vec2 q=vec2(p.x/1.5,p.y/1.7320508-p.x/3.)/pitch;
  vec3 cube=vec3(q.x,q.y,-q.x-q.y), near=floor(cube+.5), off=abs(near-cube);
  if(off.x>off.y && off.x>off.z) near.x=-near.y-near.z;
  else if(off.y>off.z) near.y=-near.x-near.z;
  else near.z=-near.x-near.y;
  return near;
}
vec2 segmentCentre(vec3 tile) {
  return pitch*vec2(1.5*tile.x,1.7320508*(tile.y+.5*tile.x));
}

#ifdef FILM_DETAIL
const float dishRadius=${secondaryMirror.radius};
const float sag=${backing.sag};
// The convex secondary has a parabolic profile. An analytic slope prevents
// a straight joint in the primary breaking at each ring of its reflection.
vec3 dishNormal() {
  return normalize(vec3(at.xy*(2.*${secondaryMirror.bulge}/sq(dishRadius)),-1.));
}

// A milling tool leaves arcs in the bottoms of the triangular pockets.
// Each blank has its own tilted axes on the dish.
float milledBack(inout Surface s) {
  vec3 tile=segmentAt(at.xy*(1.-2.*sag*${backing.back}));
  vec2 centre=segmentCentre(tile);
  vec3 through=normalize(vec3(2.*sag*centre,-1.));
  vec3 up=normalize(cross(through,vec3(1.,0.,0.)));
  vec3 p=(at-vec3(centre,sag*dot(centre,centre)))*mat3(cross(up,through),up,through);
  float inset=clamp((${backing.back}-p.z)/${backing.back-backing.pocketFloor},0.,1.);
  const float spacing=${.9*pitch/backing.steps};
  vec2 cell=fract(vec2(p.x-.57735027*p.y,1.15470054*p.y)/spacing);
  if(cell.x+cell.y>1.) cell=1.-cell;
  cell-=1./3.;
  vec2 q=vec2(cell.x+.5*cell.y,.8660254*cell.y)*spacing;
  float triangle=max(-q.y,.8660254*abs(q.x)+.5*q.y);
  float turns=mix(triangle,length(q),.28)/.007;
  float cut=sin(2.*pi*turns)*(1.-smoothstep(.32,.82,fwidth(turns)));
  float grade=chance(tile.xy+.72);
  vec2 rolled=p.xy+p.z*vec2(.6,-.8);
  float grain=texture(relief,rolled*vec2(.15,.52)).a-.5;
  s.base*=mix(vec3(.80,.94,1.10),vec3(1.08,.99,.91),grade)*(.98+.26*grain+.11*cut*inset);
  s.rough=clamp(.29+.12*grade+.13*inset+.13*grain+.036*cut*inset,.22,.62);
  return 1.-.32*inset;
}

// Grain and the film left by rolling run along each piece of stock.
// The relief's spare channel carries filtered mill marks, sampled in metres.
float finishOptics(inout Surface s) {
  if(kind==beryllium) return milledBack(s);
  vec2 p=st+at.xz*.039;
  float grain=texture(relief,p*vec2(.11,.53)).a-.5;
  float grit=texture(relief,p*.26+.17).a-.5;
  if(kind==aluminium || kind==titanium || kind==anodized || kind==steel || kind==heatTint) {
    float rolled=.26*grain+.14*grit;
    s.base*=1.+rolled;
    s.rough=clamp(s.rough*.79+rolled,.14,.58);
    s.n=tilted(s.n,vec2(.026*grit,.062*grain));
    if(kind==heatTint) {
      float bands=.5+.5*cos(219.*st.y+4.*grit);
      s.base*=mix(vec3(.73,.81,1.12),vec3(1.25,.92,.72),bands);
    }
  } else if(kind==carbon) {
    // Narrow ribbons pass over two tows and under the next two.
    vec2 tow=st/.0085;
    float seen=1.-smoothstep(.39,1.,max(fwidth(tow.x),fwidth(tow.y)));
    float weft=step(2.,mod(floor(tow.x)+floor(tow.y),4.));
    vec2 wave=cos(tow*2.*pi);
    s.base*=vec3(.84,.97,1.21)*(1.25+.51*seen*mix(wave.x,wave.y,weft));
    s.n=tilted(s.n,.095*seen*wave*vec2(1.-weft,weft));
    s.rough=.30+.10*grain;
    s.sheen=.27;
  } else if(kind==silverFoil || kind==amberFoil || kind==goldFoil || kind==blackFoil) {
    vec3 fold=creased(2.87);
    s.n=tilted(s.n,fold.xy*.54);
    s.rough=clamp(s.rough+.12*fold.z+.11*grain,.096,.36);
    s.base*=1.+.28*grit-.29*fold.z;
  } else if(kind==cells) {
    // A glass cover on each cell, with copper fingers under it.
    float lines=st.x/.00822;
    float finger=(1.-smoothstep(.018,.095,abs(fract(lines)-.5)))*(1.-smoothstep(.36,.8,fwidth(lines)));
    float wafer=chance(floor(st/vec2(.0822,.0600))+.31);
    s.base*=mix(vec3(.45,.74,1.13),vec3(1.18,1.09,.83),wafer);
    s.base+=vec3(.13,.09,.05)*finger;
    s.n=tilted(s.n,vec2(.0,.019*grit));
  } else if(kind==whitePaint) {
    s.base*=1.+.16*grit;
    s.rough=.39+.28*grain;
  }
  return 1.;
}

// Trace the three arms in the secondary. A ray can pass near a strut
// without reaching it, so measure the closest approach in its normal plane.
float reflectedStruts(vec3 d,float pixel) {
  float arms=0.;
  for(int i=0;i<3;i++) {
    float a=2.*pi*(float(i)/3.+1./12.);
    vec2 u=vec2(cos(a),sin(a));
    vec3 head=vec3(${strutSize.head}*u,${secondaryMirror.z}+.10);
    vec3 end=vec3(${strutSize.foot}*u,.10);
    vec3 axis=end-head, delta=at-head;
    vec3 crosswise=axis-d*dot(axis,d);
    float t=clamp(dot(delta,crosswise)/max(.0001,dot(crosswise,crosswise)),0.,1.);
    vec3 toArm=t*axis-delta;
    float distance_=dot(toArm,d);
    float width=max(.004,pixel*distance_/${secondaryMirror.z});
    float miss=length(toArm-distance_*d);
    arms=max(arms,step(.0,distance_)*(1.-smoothstep(-width,width,miss-${strutSize.radius})));
  }
  return arms;
}

// Polished gold reflects the changing elevation of the primary's facets.
// Seams, a curved limb and the truss all appear in the secondary.
vec3 coatedMirror(vec3 d,vec2 centre,float edge,float pixel,vec3 gold,vec3 surround,float hex) {
  vec3 returned=reflect(d,normalize(vec3(-2.*sag*centre,1.)));
  float sweep=dot(returned,normalize(earth+vec3(.30,.11,.14)));
  float variation=chance(centre+13.);
  float gleam=exp(-sq((sweep-.894)*74.));
  float lip=exp(-sq((edge+.027)/(.012+.36*pixel)));
  gold*=mix(vec3(.43,.29,.17),vec3(1.20,.94,.65),variation);
  gold+=vec3(1.35,1.56,1.40)*gleam+vec3(.32,.15,.055)*lip;
  float rim=length(at.xy)/dishRadius;
  float limb=dot(d,fill);
  surround+=vec3(.44,.47,.58)*exp(-sq((limb-.89)*24.));
  float glint=smoothstep(-.55,.82,dot(at.xy/dishRadius,sun.xy));
  surround+=vec3(.95,.65,.21)*(.06+.61*glint)*exp(-sq((rim-.979)*105.));
  surround*=.37+.53*rim;
  vec3 image=mix(surround,gold,hex);
  return mix(image,vec3(.009,.008,.007),.92*reflectedStruts(d,pixel));
}

// The edge of the Earth has a narrow, bright blue atmosphere. Rough
// metals smear it out. Sunlit insulation returns warm light to the frame.
vec3 glancingLight(Surface s,vec3 ray,float nv,float open) {
  float shine=s.metal+.35*s.sheen;
  if(kind==carbon || kind==glass || kind==cells) shine=.34;
  float width=.014+.38*sq(s.rough);
  float limb=exp(-sq((dot(ray,earth)-.90)/width));
  float horizon=exp(-sq((dot(ray,fill)-.86)/(.035+width)));
  float edge=pow(1.-nv,3.);
  vec3 reflected=vec3(.36,.68,1.15)*limb+vec3(.35,.46,.68)*horizon;
  float above=smoothstep(-1.1,.04,at.z);
  float foil=exp(-sq((ray.z+.34)/(.08+width)));
  reflected+=above*vec3(.69,.38,.082)*foil;
  vec3 tint=mix(vec3(.59),s.base,s.metal*(1.-edge));
  return tint*shine*(.18+.82*open)*(.62+.92*edge)*reflected;
}
#endif
`;
