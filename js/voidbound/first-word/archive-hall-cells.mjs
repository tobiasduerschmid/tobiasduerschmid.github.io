import { gleamLook } from './archive-hall-plates.mjs';
import { above, columnWide, inStorey, kinds, unit, walls } from './archive-hall-order.mjs';
import { writersLook } from './archive-hall-writers.mjs';
import { writingLook } from './archive-pages.mjs';
import { real, well } from './hall-measures.mjs';

// How the shelves look wherever they are no real things (those are in archive-shelf.mjs). The front of a wall is a flat surface, and what stands behind it is found for each pixel by following the look into it: past the lip of a board, over the plates or between two of them, down to the
// board, up to the one above, or to the dark at the back. So everything has its depth, and near things pass before far ones as we move. Which cell is where says archive-hall-order.mjs.
// Every line is as wide as it is, however many pixels that are. What gets smaller than a pixel melts into the mean of its group, then of its cell, and at last of the wall, and keeps its light.

/** A plate stands every so many metres and is so thick, in cells for small, usual, tall and large plates. */
const sorts = [{ slot:.030, thick:.0062 }, { slot:.042, thick:.0085 }, { slot:.042, thick:.0098 }, { slot:.070, thick:.0140 }], rows = above*inStorey;

/** The light that falls on the shelves at a place, and what they give back of it. */
export const cellsLook = `${writingLook}
${gleamLook}
${writersLook}
struct Falls {
  vec3 edges;  // on the front edges
  vec3 faces;  // on the faces of the plates
  float fades; // how fast it gets weaker on its way into the shelf
  vec3 boards; // on the boards, from above
  vec3 star;   // straight from the star, on whatever looks at it
  vec3 led;    // what the glass has led here from elsewhere
  vec3 mirror; // what one sees of the hall in the bronze
  vec3 side;   // what one sees of the hall in the faces of the plates
  float golden; // how much of all this is gold
  vec3 burns;  // how strongly the star shines into the glass here, close by, see inGlass
  vec3 from;   // the way to the star: along the shelf, up, and out of it
  float throws; // how near we are to the way on which the plates that write throw the star to the vault
};
// Something bright in the hall, as the ground front edges mirror it: an edge shows it when it is turned by NEEDS (to the side, and up), give or take SIZE.
struct Bright { vec2 needs, size; vec3 light; };
uniform sampler2D order;
const float unit=${real(unit)}, columnWide=${real(columnWide)}, lip=.021, storeyHigh=${real(well.storey)};
// A cell: how high we are over its board and how high it is, from where to where it goes, where its column begins and how long the runs of plates in it are, how old it is, and what stands in it. TABLE says which place of the row its column begins with, and which row of those that write it is, or -1.
struct Cell { float up, high, from, to, begins, run, old; int kind; uint own; bool arched; ivec2 table; };
Cell cellAt(vec2 at,int wall) {
  int side=wall&3; float begins=side == 2 ? ${real(walls[2].from)} : 0., column=floor((at.x-begins)/columnWide), y=at.y/unit, line=floor(y); int first=side == 0 ? ${walls[0].before} : side == 1 ? ${walls[1].before} : side == 2 ? ${walls[2].before} : ${walls[3].before};
  vec4 t=floor(texelFetch(order,ivec2((wall >> 2)*30+first+clamp(int(column),0,side < 2 ? 11 : 2),max(int(line)+${rows},0)),0)*255.+.5);
  int board=int(line+t.r)+1; float from=begins+column*columnWide;
  uint own=mixed(uvec3(uint(int(column)+512),uint(board+900),uint(wall))); bool arched=side < 2 || t.g < 3.5 && (int(t.a)&7) > 4; float runs=arched ? 3. : 1.+float((own >> 11)%3u);
  return Cell((t.r+1.-(y-line))*unit,t.g*unit,side == 2 ? max(from,0.) : from,side == 3 ? min(from+columnWide,3.36) : from+columnWide,from,columnWide/runs,t.a/255.,int(t.b),own,arched,ivec2(int(floor(begins/.042+column*columnWide/.042+.5)),writerRow(wall,board,int(t.g))));
}
// How much of a pixel, WIDE around X, lies between LOW and HIGH.
float covers(float x,float low,float high,float wide) { return clamp((min(x+.5*wide,high)-max(x-.5*wide,low))/wide,0.,1.); }
// The same for an edge that is so far OFF its middle and HALF_ as thick as it looks. While it is thinner than a pixel its borders are soft: a leaning line with hard ones looks like a string of beads, which run along it as we move.
float edgeAt(float off,float half_,float foot) {
  float wide=.80*foot, thin=1.-smoothstep(.55,1.3,half_/foot), hard=clamp((min(off+.625*foot,half_)-max(off-.625*foot,-half_))/(1.25*foot),0.,1.); return thin <= 0. ? hard : mix(hard,min(1.128*half_/wide,1.)*exp(-off*off/(wide*wide)),thin);
}
// The plates that stand together: from which place to which, how tall, how far behind the front, how they lean, and how bright they shine. Where the shelves are ARCHED they stand right at the front, as in archive-shelf.mjs.
struct Group { float from, to, tall, behind, leans, bright; bool bound; uint own; ivec2 table; };
Group groupAt(int g,Cell cell,float slot) {
  uint own=mixed(uvec3(uint(g+512),cell.own,7u)); vec4 r=fourOf(own), q=fourOf(mixed(uvec3(own,3u,11u))); float all_=floor(cell.run/slot+.5), many=cell.kind == ${kinds.few} ? floor(max(5.*r.x-1.2,0.)) : r.x > .95 ? 2. : floor(all_*(.60+.44*r.y)), from=floor((all_-many+.99)*q.y); many=min(many,all_);
  // Among the plates that write everything is in good order, because each has its task.
  if (cell.table.y >= 0) return Group(0.,all_,.30,.012,0.,.40+1.2*r.w*r.w,false,own,cell.table);
  return Group(from,from+many,(cell.high-lip-.030)*(.74+.23*q.z)*(cell.high > .30 ? .94 : 1.),cell.arched ? .004+.012*r.z : .025+.13*r.z*r.z,q.x > .84 ? (q.w > .5 ? 1. : -1.)*(.05+.11*r.z) : 0.,.40+1.2*r.w*r.w,q.x < .035,own,cell.table);
}
struct Plate { float middle, half_, tall, bright; bool there; vec2 turned; uint own; float flares; };
Plate plateAt(int n,Group g,float all_,float slot,float thick,float up) {
  float nth=float(n)-all_*floor(float(n)/all_); uint own=mixed(uvec3(uint(n+5120),g.own,64u)); vec4 r=fourOf(own), q=fourOf(mixed(uvec3(own,2u,5u)));
  if (g.table.y >= 0) { vec2 t=flaresAt(n+g.table.x,g.table.y); bool writes=t.y > .5; return Plate((float(n)+.5)*slot,thick*.5,writes ? g.tall : g.tall*(1.-.11*r.x*r.x),.30+1.5*r.w*r.w*r.w+.35*r.y,writes || r.x > .45,(q.xy+q.zw-1.)*vec2(.060,.20),own,t.x); }
  return Plate((float(n)+.5+.12*(r.x-.5))*slot+(g.leans+.014*(r.y-.5))*(up-.05),thick*.5*(.75+.6*r.z*r.z),g.tall*(1.-.11*r.x*r.x),.30+1.5*r.w*r.w*r.w+.35*r.y,nth >= g.from && nth < g.to && r.x < .985,(q.xy+q.zw-1.)*vec2(.060,.20),own,0.);
}
// How much of a BRIGHT thing an edge shows us that is TURNED so far from straight, and as uneven as ROUGH says. The rougher, the weaker and larger.
float shows(Bright one,vec2 turned,vec2 rough) { vec2 wide2=one.size*one.size+rough*rough, off=one.needs-turned; return one.size.x*one.size.y/sqrt(wide2.x*wide2.y)*exp(-.5*dot(off*off,1./wide2)); }
// What bronze gives back that looks N: along the shelf, up, and out of it. It is dark, and has a short glint where hands have rubbed it.
vec3 bronzeLit(vec3 n,vec3 seen,Falls light,float rubbed) {
  vec3 toEye=vec3(-seen.x,-seen.y,seen.z), h=normalize(toEye+vec3(.15,.62,.77)); float edge=pow(1.-clamp(dot(n,toEye),0.,1.),4.);
  return vec3(.72,.57,.38)*(light.edges*(.010+.022*max(n.y*.6+n.z*.5,0.)+(.02+.10*rubbed)*pow(max(dot(n,h),0.),26.))+light.boards*.012*max(n.y,0.)+light.star*(.045*max(dot(n,light.from),0.)+(.10+.30*rubbed)*pow(max(dot(n,normalize(light.from+toEye)),0.),30.))+light.mirror*(.025+.13*rubbed+.30*edge));
}
// What one sees of the star IN a plate. Clear glass shows it nearly nowhere: there is the breath of dust that has settled on it in all that time, and at its front edge the light that has got in dies away within a hand's breadth, first amber and then green.
// ON is the place in the plate, from its front and from below, as shares of its size.
vec3 inGlass(uint own,vec2 on,vec3 burns) {
  vec4 r=fourOf(own); float dust=.5+.5*sin(on.x*6.+r.x*20.+2.*sin(on.y*5.+r.y*9.)); return burns*(vec3(1.,.82,.56)*(.008+.030*dust*r.z)+mix(vec3(1.,.74,.34),vec3(.40,.60,.34),smoothstep(.02,.24,on.x))*exp(-on.x*10.)*(.04+.26*r.x*r.x));
}
// AT is the place on the front: along the shelf, and down from the first storey. SEEN is how one looks: along the shelf, up, and into it. FOOT is how much of the front a pixel covers. ONE, TWO and THREE are the bright things in the hall.
vec3 cells(vec2 at,vec3 seen,vec2 foot,int wall,Falls light,Bright one,Bright two,Bright three) {
  vec2 wide=1.2*foot; Cell c=cellAt(at,wall); float a=clamp(abs(seen.x),.004,1.), u=seen.y, i=clamp(seen.z,.02,1.), s=seen.x < 0. ? -1. : 1., up=c.up, ceiling=c.high-lip, off=seen.x < 0. ? -a : a;
  int sort=c.high < .30 ? 0 : c.high < .42 ? 1 : c.high < .60 ? 2 : 3; float slot=sort == 0 ? ${real(sorts[0].slot)} : sort == 3 ? ${real(sorts[3].slot)} : ${real(sorts[1].slot)}, thick=sort == 0 ? ${real(sorts[0].thick)} : sort == 1 ? ${real(sorts[1].thick)} : sort == 2 ? ${real(sorts[2].thick)} : ${real(sorts[3].thick)}, all_=floor(c.run/slot+.5), depth=c.arched ? .335 : .50;
  // How far plates, groups and cells can still be told apart.
  float single=1.-smoothstep(.30,.80,foot.x/slot), groups=1.-smoothstep(.10,.28,foot.x/c.run);
  vec4 r=fourOf(c.own);
  // A cell of less than three pixels is only what its plates are on the average. Nothing in it is looked for.
  if (foot.y*3. > c.high) {
    vec2 turns=(r.xy-.5)*vec2(.09,.28), rough=vec2(.030,.100); float full=c.kind == ${kinds.plates} ? .62*(.55+.8*r.z) : .10;
    return ((light.edges*.55+one.light*shows(one,turns,rough)+two.light*shows(two,turns,rough)+three.light*shows(three,turns,rough))*mix(vec3(.84,.95,.96),vec3(1.,.88,.62),light.golden*.8)*.25+light.side*.03+light.led*.008+light.burns*vec3(1.,.74,.34)*.045)*full*mix(.62,1.,smoothstep(.0,.55,fract(at.y/storeyHigh)*storeyHigh));
  }
  // --- The empty cell: where the look ends in it, and how much light gets there.
  float tBoard=u < 0. ? up/-u : 1e3, tCeiling=u > 0. ? max(ceiling-up,0.)/u : 1e3, tSide=(seen.x > 0. ? c.to-.014-at.x : at.x-c.from-.014)/a, tBack=depth/i, t=min(min(tBoard,tCeiling),min(max(tSide,0.),tBack)), z=i*t;
  vec3 diffuse=light.edges*.42+light.led*.18+light.side*.20; float opened=1./(1.+pow(z/(.30*c.high+.02),2.)), dust=.5+.5*sin((at.x+off*t)*17.+3.*sin(z*21.+c.old*9.)); vec3 all=t == tBoard ? diffuse*vec3(.030,.034,.038)*(.40+.90*dust*c.old)*opened*(1.-.45*(1.-smoothstep(.10,.20,abs(fract((at.x+off*t-c.begins)/slot)-.5)))*(1.-smoothstep(.25,.6,foot.x/slot)))+light.boards*.03*exp(-z*9.)*smoothstep(0.,.05,z) : t == tCeiling ? diffuse*vec3(.007,.007,.007)*opened : t == tBack ? diffuse*vec3(.014,.018,.024)*opened : diffuse*vec3(.014,.013,.012)*opened;
  all+=light.led*.010;
  // The star shines through the glass into the case: a glow on the board and at the back, a little green from the thickness of the plates, and in it the thin bright lines that their edges draw.
  if (light.star.r > 0.) {
    vec3 out_=light.from/max(light.from.z,.05); vec2 comes=vec2(at.x+off*t,up+u*t)+out_.xy*z; float inside_=smoothstep(.0,.03,ceiling-comes.y), drawn=.5+.5*cos(6.2832*(comes.x-c.begins)/slot+3.*sin(comes.x*7.+c.old*20.));
    all+=light.star*vec3(.80,.74,.34)*inside_*(t == tBack ? .050 : t == tBoard ? .075 : .008)*(.35+3.6*pow(drawn,18.)*(1.-smoothstep(.2,.6,foot.x/slot))+.45*smoothstep(.2,.6,foot.x/slot));
  }
  // --- Plates that stand on edge.
  if (c.kind == ${kinds.plates} || c.kind == ${kinds.few}) {
    float along_=at.x-c.begins; Group g=groupAt(int(floor(along_/c.run)),c,slot); float tFront=g.behind/i, x=along_+off*tFront; g=groupAt(int(floor(x/c.run)),c,slot); tFront=g.behind/i; float over=up+u*tFront; bool fromTop=over > g.tall && u < 0.; float tIn=fromTop ? (over-g.tall)/-u+tFront : tFront; x=along_+off*tIn; over=up+u*tIn; z=i*tIn;
    float square=min(g.tall,.31), behind=z-g.behind, inside_=over > -.002 && (fromTop || over < g.tall) && behind < square ? 1. : 0., inGroup=x/c.run; inGroup=(inGroup-floor(inGroup))*all_; float standing=covers(inGroup,g.from,g.to,wide.x/slot)*inside_, under=clamp((ceiling-over)/(.6*z+.03),.12,1.), foot_=fromTop ? wide.x+wide.y*a/max(-u,.05) : wide.x;
    // The mean of a group, for wherever its plates cannot be told apart: its edges, and the faces that one sees between them.
    // A few pixels wide, the plates of a group still are no even field: some are bright and some dark, and they change with the way.
    float level=max(log2(max(3.*foot.x/slot,1.)),0.), whole=floor(level), apart=slot*exp2(whole); vec4 h=fourOf(mixed(uvec3(uint(int(floor(x/apart))+7000),c.own,uint(whole)))), k=fourOf(mixed(uvec3(uint(int(floor(x/apart*.5))+7000),c.own,uint(whole)+1u))); float uneven=mix(.40+1.8*h.x*h.x,.40+1.8*k.x*k.x,level-whole);
    // What the plates that write throw to us, as the mean of three of them.
    int place=int(floor(x/slot))+c.table.x; float flare=c.table.y < 0 ? 0. : .5*flaresAt(place,c.table.y).x+.25*(flaresAt(place-1,c.table.y).x+flaresAt(place+1,c.table.y).x);
    vec2 turns=(fourOf(g.own+5u).xy-.5)*vec2(.05,.16)+(mix(h.yz,k.yz,level-whole)-.5)*vec2(.10,.30); float share=thick/slot, along=clamp(over/g.tall,0.,1.), facing=min(a/i*(1.-share)*2.,1.);
    vec3 shineAll=one.light*shows(one,turns,vec2(.024,.075))+two.light*shows(two,turns,vec2(.024,.075))+three.light*shows(three,turns,vec2(.024,.075)), tone=mix(mix(vec3(.72,.92,1.),vec3(1.,.96,.86),fourOf(g.own+9u).x)*mix(vec3(1.),vec3(.86,1.02,.90),step(.80,c.old)),vec3(1.,.86,.56),light.golden*.9), lit=(fromTop ? light.boards*1.1+light.edges*.25 : light.edges)*under;
    vec3 edgeAll=tone*(lit*.62*g.bright+shineAll*under*(fromTop ? .25 : 1.))+light.star*vec3(1.,.74,.36)*(.30+.55*h.x*h.x+1.1*pow(k.y,6.))*under+light.star*vec3(1.,.92,.74)*flare*9.*light.throws*under, faceAll=light.side*(.025+.25*pow(1.-a,4.))+light.led*.008+light.faces*.045+light.burns*vec3(1.,.74,.34)*.045; vec3 seen_=mix(faceAll*under,edgeAll,share*1.25);
    seen_*=mix(1.,uneven,min(1.,level*3.)*groups)*(fromTop ? 1. : 1.-.85*smoothstep(-.5*wide.y,.5*wide.y,over-g.tall*(1.-.13*h.w*h.w)));
    if (single > 0.) {
      int n=int(floor(x/slot)); Plate p=plateAt(n,g,all_,slot,thick,over); int beside=x > p.middle ? n+1 : n-1; Plate q=plateAt(beside,g,all_,slot,thick,over); bool other=abs(x-q.middle) < abs(x-p.middle); if (other) { p=q; n=beside; }
      float line=p.there ? edgeAt(x-p.middle,p.half_,foot_*.8)*(fromTop ? 1. : covers(over,.001,p.tall,wide.y))*inside_ : 0., turned=(x-p.middle)/p.half_, chamfer=smoothstep(.60,.86,abs(turned))*(1.-smoothstep(.0012,.0040,foot.x)), on_=fromTop ? behind/square : over/p.tall;
      // The edge is ground by hand: along it its surface nods a little up and down, and the chamfers at its borders are polished and look to the sides.
      vec2 looks=p.turned+vec2(.75*sign(turned)*chamfer,.13*sin(6.2832*(on_*(.45+.55*r.x)+p.middle*31.))+.06*sin(6.2832*(on_*2.1+p.middle*77.))), rough=mix(vec2(.030,.075),vec2(.10,.05),chamfer); float grain=.80+.20*fourOf(p.own+uint(max(on_,0.)*520.)).x;
      vec3 shine=one.light*shows(one,looks,rough)+two.light*shows(two,looks,rough)+three.light*shows(three,looks,rough), own_=mix(vec3(.70,.93,1.),vec3(1.,.97,.88),fourOf(p.own).z); own_=mix(own_,vec3(.62,.95,.80),.6*step(.86,c.old)); own_=mix(own_,vec3(1.,.86,.56),light.golden*.9);
      vec3 edge=own_*(lit*p.bright*g.bright*(.35+.65*smoothstep(0.,.16,on_))*grain+shine*under*(fromTop ? .4 : 1.))+light.star*burnsAs(p.own,seen,glares)*.62*grain*(.45+.55*smoothstep(0.,.16,on_))+light.star*vec3(1.,.92,.74)*p.flares*9.*light.throws*(fromTop ? .1 : 1.);
      // Between two edges one sees the face of the next plate, a hand deep or less, and the writing in it. Where one is missing one looks past it to the one behind.
      vec3 between=all; int m=(x-p.middle)*s > 0. ? n+int(s) : n; Plate f=plateAt(m,g,all_,slot,thick,over); if (!f.there) f=plateAt(m+int(s),g,all_,slot,thick,over); if (!f.there) f=plateAt(m+2*int(s),g,all_,slot,thick,over); if (!f.there) f=plateAt(m+3*int(s),g,all_,slot,thick,over);
      float way=max((f.middle-x)*s-f.half_,0.)/a, deep=behind+i*way, high=over+u*way; vec2 on=vec2(deep/square,high/f.tall);
      if (f.there && inside_ > 0. && on.x < 1. && on.y > 0. && on.y < 1.) {
        vec2 f2=vec2(wide.x*i/a+wide.y*.2,wide.y+wide.x*abs(u)/a)/square; float mirrors=.05+.95*pow(1.-a,3.2), fades=exp(-(z+i*way)*max(light.fades,2.4))*clamp((ceiling-high)/(.6*deep+.03),.15,1.), ink=writingIn(f.own,on,vec2(i,u)/a*thick*.66/square,.62*f2), rim=exp(-(1.-on.y)*f.tall/.0024)+.4*exp(-(1.-on.x)*square/.0034);
        // The next one stands so close behind it that its writing shows through, weaker and moved aside.
        vec2 next=on+vec2(i,u)/a*slot/square; ink+=next.x < 1. && next.y > 0. && next.y < 1. ? .32*writingIn(f.own*7u+13u,next,vec2(0.),.8*f2) : 0.;
        vec3 falls=light.faces*2.6+light.edges*.45+light.led*.16+light.side*.60; between=inked(falls)*fades*ink*.85+falls*fades*(vec3(.012,.020,.024)+min(rim,1.)*vec3(.14,.20,.22))+light.side*fades*mirrors*(.35+.9*fourOf(f.own+3u).x)+inGlass(f.own,on,light.burns)+all*.55;
        // In the light of the star the glass stays clear. Only the writing catches it, as fine points, and the borders, and near the front edge the light that has got in dies away in green.
        if (light.star.r > 0.) between+=light.star*(vec3(1.,.66,.26)*(1.0*ink*ink+.30*min(rim,1.))+vec3(.16,.36,.24)*.09*exp(-on.x*14.))*exp(-(z+i*way)*2.);
      } else if (deep > 0.) between*=mix(1.,.55,standing);
      vec3 near_=mix(between,edge,line);
      // A row that broke once is bound with wire.
      if (g.bound && !fromTop) near_=mix(near_,bronzeLit(vec3(0.,.5,.86),seen,light,.8),(covers(over,.30*g.tall,.30*g.tall+.004,wide.y)+covers(over,.72*g.tall,.72*g.tall+.004,wide.y))*standing);
      seen_=mix(seen_,near_,single); standing=mix(standing,1.,single);
    }
    // From very far off a cell is what its groups are on the average.
    all=mix(mix(edgeAll*share*.62+faceAll*.6,mix(all,seen_,standing),groups),mix(all,seen_,standing),groups);
  }
  // --- A cabinet: two leaves of bronze with a raised border and a boss, a hand's breadth behind the front.
  else if (c.kind == ${kinds.door}) {
    float tDoor=.05/i, x=at.x+off*tDoor-c.from, y=up+u*tDoor, w=c.to-c.from, half_=.5*w; if (y > 0. && y < ceiling && x > .014 && x < w-.014) {
      vec2 q=vec2(x > half_ ? w-x : x,y), m=vec2(.5*half_,.5*ceiling), d=m-vec2(.055,.055)-abs(q-m); float edge=min(d.x,d.y), pixel=max(wide.x,wide.y), slope=(smoothstep(-.012-pixel,.0,edge)-smoothstep(.0,.012+pixel,edge)); vec3 n=vec3(0.,0.,1.); vec2 out_=d.x < d.y ? vec2(-sign(q.x-m.x),0.) : vec2(0.,-sign(q.y-m.y)); n.xy+=out_*slope*.9*(x > half_ ? vec2(-1.,1.) : vec2(1.));
      vec2 b=q-vec2(half_-.085,m.y); float boss=length(b)/.026; if (boss < 1.) n.xy+=b/.026*vec2(x > half_ ? -1. : 1.,1.); float ring=abs(length(q-m)-.10); n.xy+=normalize(q-m+1e-4)*(1.-smoothstep(0.,.012+pixel,ring))*sign(length(q-m)-.10)*.7*step(.0,edge);
      float old=.5+.25*sin(x*31.+3.*sin(y*23.+r.x*9.))+.25*sin(y*41.+2.*sin(x*19.)), shade=min(1.,.25+6.*min(min(x,w-x),min(y*2.,ceiling-y)))*(1.-.75*(1.-smoothstep(.0,.004+pixel*.5,abs(x-half_)))); all=bronzeLit(normalize(n),seen,light,.10+.5*exp(-boss*boss*.12)+.12*old)*shade*(.7+.5*old)*vec3(.46,.50,.54);
      all+=light.edges*vec3(.05,.085,.08)*smoothstep(.55,.9,old)*.25;
    }
  }
  // --- One plate that is shown: it leans in a stand and turns its face to the hall, so one sees what is written in it, and through it into the dark.
  else if (c.kind == ${kinds.shown}) {
    float tall=min(.66,ceiling-.10), lean=.16, tP=(.12+lean*up)/max(i-lean*u,.05); vec2 q=vec2(at.x+off*tP-.5*(c.from+c.to),up+u*tP-.05); vec2 on=q/tall+vec2(.5,0.);
    if (on.x > 0. && on.x < 1. && on.y > 0. && on.y < 1.) {
      vec2 rim=min(on,1.-on)*tall;
      float border=1.-smoothstep(.006,.008+wide.x,min(rim.x,rim.y)), ink=writingIn(c.own,on,vec2(.02),wide/tall*.62);
      // The light of the window is scaled for the very narrow ground
      // edges. A broad, transparent face only returns a faint reflection.
      // Each plate leans on its own stand, with a slight bow across it.
      vec2 tilt=vec2(0.,-lean)+(r.xy-.5)*.09+(on-.5)*.045, rough=vec2(.055,.080);
      float facing=clamp((i-u*lean)*inversesqrt(1.+lean*lean),0.,1.);
      float reflection=.05+.95*pow(1.-facing,5.);
      vec3 reflected=one.light*shows(one,tilt,rough)+two.light*shows(two,tilt,rough);
      vec3 falls=light.edges*.8+light.led*.3, pane=all*.8+inked(falls)*ink*.55+falls*.012;
      all=mix(pane+reflected*.25*reflection,light.edges*vec3(.8,.95,1.)*.7,border);
    }
    if (q.y < .035 && q.y > -.05 && abs(q.x) < tall*.5+.03) all=bronzeLit(vec3(0.,clamp(q.y*20.,-1.,1.),.8),seen,light,.5);
  }
  // --- Plates that lie on each other, in stacks of different height.
  else if (c.kind == ${kinds.lying}) {
    float place=floor(at.x/.42); vec4 h=fourOf(mixed(uvec3(uint(int(place)+40),c.own,3u))); float front=.03+.09*h.x, tF=front/i, x=at.x+off*tF, y=up+u*tF, tall=min(ceiling-.05,.06+.20*h.y), half_=.150, m=(place+.5)*.42+.05*(h.z-.5), each=.0125; bool top=y > tall && u < 0.; if (top) { float more=(y-tall)/-u; x+=off*more; tF+=more; y=tall; }
    float nth=floor(y/each); vec4 o=fourOf(mixed(uvec3(uint(int(nth)+3),uint(int(place)+40),c.own))); float in_=covers(x,m-half_+.012*(o.x-.5),m+half_+.012*(o.y-.5),wide.x);
    if (top && i*tF-front < .30 && h.w > .12) all=mix(all,inked(light.boards*.5+light.edges*.2)*(.03+.5*writingIn(c.own+uint(int(place)),vec2((x-m)/.3+.5,(i*tF-front)/.3),vec2(0.),wide/.3)),in_); else if (!top && y > 0. && y < tall && h.w > .12) { float line=mix(.68,covers(y-nth*each,.0015,.0100,wide.y),1.-smoothstep(.3,.8,wide.y/each)); all=mix(all,light.edges*vec3(.72,.94,1.)*line*(.25+.9*o.z*o.z),in_); }
  }
  // --- A cloth that somebody has laid over a rack, and that nobody has taken away.
  else if (c.kind == ${kinds.cloth}) {
    float x=at.x-c.from, w=c.to-c.from, folds=x*26.+2.2*sin(x*9.+r.x*6.)+1.2*up*sin(x*5.), top=ceiling*(.80+.03*sin(x*7.+r.y*6.)), hem=.05+.035*sin(x*6.+r.z*6.)+.012*sin(folds); if (up > hem && up < top && x > .10 && x < w-.12) { vec3 n=normalize(vec3(.75*cos(folds)*(1.-.6*up/top),.35*up/top+.1,.7)); all=(light.edges*.075+light.led*.02)*vec3(.55,.58,.62)*(.18+max(dot(n,normalize(vec3(.25,.55,.8))),0.))*(.55+.45*smoothstep(-1.,.4,sin(folds)))*smoothstep(0.,.05,top-up+.02); }
  }
  // --- What stands before the cells: the board with its round lip, thin stems with their arches, and the strong ones between two columns.
  float worn=smoothstep(.55,.95,.5+.5*sin(at.x*9.3+1.7*sin(at.y*5.1))*sin(at.y*7.+1.3*sin(at.x*6.1))), above_=(up-ceiling)/lip, lip_=covers(up,ceiling,c.high,wide.y); vec3 round_=normalize(vec3(0.,clamp(above_*2.-1.,-1.,1.)*.95,.45));
  all=mix(all,bronzeLit(round_,seen,light,worn),lip_);
  float cell=at.x/.42, near_=floor(cell+.5), aside=(cell-near_)*.42+(c.arched ? .008*sin(up*2.+near_*4.1) : 0.), border=min(at.x-c.from,c.to-at.x), strong=.0125, stem=covers(border,-strong,strong,wide.x), about=border/strong*(at.x-c.from < c.to-at.x ? 1. : -1.);
  if (c.arched && c.high < .40) { float thin=covers(aside,-.0056,.0056,wide.x), in_=(fract(cell)-.5)*2., curve=sqrt(max(1.-in_*in_,0.)), crown=.205+.128*curve, arch=covers((up-crown)*max(curve,.25),-.0050,.0050,max(wide.x,wide.y))*step(up,ceiling); if (thin > stem) { stem=thin; about=aside/.0056; } if (arch > stem) { stem=arch; about=0.; round_=normalize(vec3(in_*.5,(up-crown)/.005,.6)); all=mix(all,bronzeLit(round_,seen,light,worn*.8),arch); stem=0.; } }
  about=clamp(about,-1.,1.); all=mix(all,bronzeLit(vec3(about,0.,sqrt(max(1.-about*about,.0))),seen,light,worn),stem);
  // A small plaque of nacre on the lip says what stands in the cell.
  float plaque=covers(at.x-.5*(c.from+c.to),-.030,.030,wide.x)*lip_*step(.35,r.w); all=mix(all,(light.edges*.16+light.mirror*.3)*vec3(.95,1.,1.05),plaque*.8);
  // The main stems at the ends of each bay and the ledge over each storey stand out into the hall and throw their shade.
  float down=fract(at.y/storeyHigh)*storeyHigh; all*=mix(.30,1.,smoothstep(.0,.55,down))*(1.-.35*exp(-(storeyHigh-down)/.25)); if ((wall&3) > 1) { float end_=(wall&3) == 2 ? 3.36-at.x : at.x; all*=mix(.45,1.,smoothstep(0.,.45,end_)); }
  return all;
}`;
