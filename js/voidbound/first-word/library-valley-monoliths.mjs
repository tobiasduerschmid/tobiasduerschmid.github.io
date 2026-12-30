import { builderLook } from './library-valley-builders.mjs';
import { glowLook } from './library-valley-glow.mjs';
import { clipping, developing, head, lights, setting } from './library-valley-light.mjs';
import { formOfCarving, packing } from './library-valley-carving.mjs';
import { pagePictures, pictureLook } from './library-valley-pictures.mjs';
import { sceneLook } from './library-valley-scenes.mjs';
import { dressingLook } from './library-valley-dressing.mjs';
import { skinLook } from './library-valley-skin.mjs';
import { wallFound, wallLook } from './library-valley-wall.mjs';
import { writing } from './library-valley-writing.mjs';
import { stone } from '../crater-shape.mjs';

// How a monolith looks: gray stone with pictures on both faces, old and hurt in its own way, and marks inside that glow after a flash. What is carved has been drawn into stacks as two distances, see
// library-valley-carving.mjs. From them the stone gets its form, its light and its dark flanks, and near by each groove its own small shadow.

const f = x => x.toFixed(6);

const carved = `
// Where a carving is looked up at this place: in which stack (1 a scene, 2 a picture, 3 a sign, 4 a face of the reading wall, 0 nowhere), the place on the face where that begins and its layer, how large it
// is there, and how much larger than it was drawn. FRAMED is the frame of a small picture: its middle, and half its size.
int source=0;
vec3 begins_=vec3(0.);
vec2 large_=vec2(1.);
float scaled=1.;
vec4 frame_=vec4(0.);
float frameWide=.0021;
float byHand=0.; // what makes this frame different from the next one
void from(int stack,vec2 middle,vec2 half_,float layer,float scale) { source=stack; begins_=vec3(middle-half_,layer); large_=2.*half_; scaled=scale; }
// The distances at a place Q of the face, X from the middle of the monolith and Y from its foot. AX and AY are its steps from one pixel to the next, and FINE is what a pixel covers.
vec2 carvedAt(vec2 q,vec2 ax,vec2 ay,float fine) {
  vec3 at=vec3((q-begins_.xy)/large_,begins_.z);
  vec2 x=ax/large_, y=ay/large_, c=vec2(-1.);
  if (source == 1) c=unpacked(textureGrad(sceneStack,at,x,y).rg);
  else if (source == 2) c=unpacked(textureGrad(pictureStack,at,x,y).rg)*scaled;
  else if (source == 3) c.y=unpacked(textureGrad(signStack,at,x,y).rr).x*scaled;
  else if (source == 4) c=unpacked(textureGrad(faceStack,at,x,y).rg);
  if (frame_.z > 0.) {
    // No frame is quite straight, quite level, or everywhere equally wide.
    float own=fract(sin(dot(frame_.xy,vec2(127.1,311.7))+byHand*7.3)*4375.85)-.5, large=frame_.z;
    vec2 d=q-frame_.xy; d=vec2(d.x-own*.018*d.y,d.y+own*.018*d.x);
    vec2 e=abs(d)-frame_.zw-large*(.0050*sin(d.yx*(5.5/large)+own*40.)+.0028*sin(d.yx*(17./large)-own*70.));
    float edge=max(e.x,e.y), wide_=frameWide*(1.+.28*sin((d.x-d.y)*(8./large)+own*50.));
    c=vec2(min(c.x,-edge-.005),max(min(c.y,-edge-.006),wide_-abs(edge)));
  }
  return widened(c,fine);
}
// One of up to three signs that stand beside each other around X at the height Y, each as large as UNIT.
void signNear(vec2 q,vec2 middle,ivec4 signs,float step_,float unit) {
  float many=signs.z >= 0 ? 3. : signs.y >= 0 ? 2. : 1., n=floor((q.x-middle.x)/step_+.5*many);
  if (n < 0. || n >= many) source=0;
  else from(3,vec2(middle.x+(n+.5-.5*many)*step_,middle.y),signHalf*unit,float(n < .5 ? signs.x : n < 1.5 ? signs.y : signs.z),unit/signUnit);
}
// What stands at a place of a monolith that nobody reads. MIDDLE is where that stands along the row, SIZE is 1 if it is as wide as usual, and SHOW says what it carries, see library-valley-contents.mjs.
void find(vec2 q,float middle,float tall,float size,vec2 show,vec2 base,vec2 ax,vec2 ay,float fine) {
  if (show.x < -90.) return;
  float scale=min(size,1.15), page=max(.80,tall-.56), lines=floor((tall-page-.045)/(.165*scale));
  vec2 u=vec2(q.x,q.y-page)/scale;
  bool small_=lines > .5 && u.y > 0. && u.y < .165*lines && abs(u.x) < .235;
  if (show.x > -.5) {
    source=1; begins_=vec3(-middle-.78*show.y,0.,show.x); large_=sceneCovers;
    if (q.y > sceneCovers.y-.01) source=0;
    // A scene goes over the page of small pictures.
    if (!small_ || source == 1 && carvedAt(q,ax,ay,fine).x > -.012) return;
  } else if (show.x < -1.5 && !small_) {
    // One picture alone, as large as the monolith is wide, with its signs under it.
    int layer=int(-show.x-1.5);
    ivec4 signs=signsOf[layer];
    float unit=(signs.w > 0 ? roundUnit : pictureUnit)*size, under=.55-(signs.w > 0 ? .315 : .245)*size;
    if (q.y < under+.082*size) signNear(q,vec2(0.,under),signs,.150*size,signUnit*size);
    else from(2,vec2(0.,.55),pictureHalf*unit,float(layer),size);
    return;
  }
  if (!small_) return;
  // The page: two pictures beside each other, and one to three signs under each. Neighbours never carry the same: 7, 3 and 9 are odd, and what is added is even.
  float line=floor(u.y/.165), column=u.x < 0. ? 0. : 1.;
  int kind=int(mod(base.x*5.+base.y*7.+line*3.+column*9.+floor(16.*lattice(vec2(mod(base.y*3.+line*7.+column*5.+base.x+500.,251.),809.)).x)*2.,${pagePictures}.));
  vec2 at=vec2((column-.5)*.232*scale,page+(line*.165+.104)*scale);
  if (q.y > at.y-.060*scale) { from(2,at,pictureHalf*.052*scale,float(kind),.052*scale/pictureUnit); frame_=vec4(at,vec2(.102,.054)*scale); }
  else signNear(q,at-vec2(0.,.083*scale),signsOf[kind],.054*scale,.0216*scale);
}`;

/** On the face of a builder the relief has been sculpted beforehand, see library-valley-builders.mjs. */
const sculpted = `#define SCULPTED\n${builderLook}`;
const fragmentOf = (builder = '') => `${head}
${builder}in vec3 place;
in vec3 local;
in vec3 bent;
flat in vec4 mine;
flat in vec4 stands;
flat in vec4 shows;
flat in vec2 foot;
flat in float read_;
flat in float worn;
flat in float thick;
in vec3 block;
out vec4 color;
uniform vec3 eye;
uniform vec3 rake;            // the way to the light that falls on the faces: flatter than the rest, so that one can read them
uniform float deep;           // how deep everything is carved
uniform float hidden;         // how far the light of the stars is too weak to show what is carved, 0 to 1
uniform vec3 kept;            // what the stone gives back where the lamp was: how evenly it shines, how strong its lines, and how many of these have come, from the top
uniform float keptWide;       // how much farther than the lamp's circle that goes
uniform float through;        // how far one looks past the carvings into the glass, 0 to 1
uniform float faint;    // an even blue from inside, too weak to show that something is written there
uniform float rimmed;         // how much light the wall of the crater throws back onto edges that are turned to its lit side
uniform float backPage;       // the monolith whose back carries a page of small pictures, or -1
${setting}
${lights}
${developing}
float bar(vec2 p,vec2 a,vec2 b) { vec2 d=b-a, e=p-a; return length(e-d*clamp(dot(e,d)/dot(d,d),0.,1.)); }
${packing}
${formOfCarving}
${builder ? '' : pictureLook+sceneLook}
${dressingLook}
${skinLook}
${glowLook}
${wallLook}
${builder ? '' : carved+wallFound+writing}
// How far an edge is worn ALONG it: a little everywhere, more in long stretches, and here and there a piece is gone. TOCORNER makes corners rounder.
float evenly(float at,float seed) { float i=floor(at), u=fract(at); return mix(lattice(vec2(i,seed)).x,lattice(vec2(i+1.,seed)).x,u*u*(3.-2.*u)); }
float wornBack(float along,float seed,float toCorner) {
  float long_=evenly(along*5.3+9.,seed+11.), some=evenly(along*17.+5.,seed+23.), often=evenly(along*61.+3.,seed+37.);
  return .0035+.013*long_*long_+.030*pow(some,7.)*(.5+often)+.0045*often+.011*smoothstep(.10,.0,toCorner);
}
// From where the shade gets its blue in the pictures with gold light: from the open sky over the side that one sees. The Milky Way stands on the other side, and with its light alone these faces would be black.
const vec3 skyWay=normalize(vec3(.55,.62,.56));
vec3 turned(vec3 v) { return vec3(v.x*stands.x-v.z*stands.y,v.y,v.x*stands.y+v.z*stands.x); }
vec3 turnedBack(vec3 v) { return vec3(v.x*stands.x+v.z*stands.y,v.y,-v.x*stands.y+v.z*stands.x); }
void main() {
  // On a face the way it looks is the same everywhere. Where it changes, one is on the worn edge between two of them.
  vec3 dx=dFdx(local), dy=dFdy(local), b=normalize(bent), a=abs(turnedBack(b)), to=normalize(eye-place);
  bool wide=a.x > .97, top=a.y > .97, read=read_ > .5, edgy=!wide && !top && a.z < .97;
  float number=mine.x, tall=mine.y, front=local.x > 0. ? 1. : -1.;
  // An edge is never one even line: here the one face goes on a little farther, there the other. From afar it is drawn wider than it is, and then it is mostly the face beside it that one sees there.
  vec3 normal=b, faces=a;
  if (edgy) {
    float along=abs(b.y) < .1 ? local.y : local.x+local.z, goes=(evenly(along*23.+7.,number+3.)+.7*evenly(along*71.+1.,number+9.)-.85)*3.6*worn+(1.-worn)*2.2;
    faces=normalize(turnedBack(b)*exp(goes*vec3(1.1,-.4,-.8))); normal=turned(faces); faces=abs(faces);
  }
  float across=faces.x >= max(faces.y,faces.z) ? 0. : faces.y >= faces.z ? 1. : 2.;
  // A place on the face as one sees it from before it: X to the right, Y up.
  vec2 q=across < .5 ? vec2(-front*local.z,local.y) : across < 1.5 ? local.xz : local.xy, ax=across < .5 ? vec2(-front*dx.z,dx.y) : across < 1.5 ? dx.xz : dx.xy, ay=across < .5 ? vec2(-front*dy.z,dy.y) : across < 1.5 ? dy.xz : dy.xy;
  vec3 right=across < .5 ? vec3(0.,0.,-front) : vec3(1.,0.,0.), up=across > .5 && across < 1.5 ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
  float fine=max(length(ax),length(ay)), soft_=.42*fine, high=clamp(local.y/tall,0.,1.);
  vec4 h=lattice(vec2(number,53.)), h1=lattice(vec2(number,59.+across)), h2=lattice(vec2(number,83.+across)), h3=lattice(vec2(number,97.+across));

  // The stone itself, in three sizes.
  vec4 broad=dressedAt(dressedBroad,q,.61,h1,ax,ay), close=dressedAt(dressedFine,q,6.3,h2,ax,ay), grain=dressedAt(dressedFine,q,19.,h3,ax,ay);
  // The faces are flat, and the carvings are the strongest that stands on them. The narrow faces have only been hewn, so they are a little rougher.
  float hewn=wide ? 1. : 1.5, calms=mix(1.,.5,smoothstep(.004,.016,fine));
  vec2 lean=(broad.xy*.62+close.xy*.42*hewn+grain.xy*.13)*calms*(edgy ? .5 : 1.);
  vec3 albedo=mix(vec3(.1230,.1210,.1185),vec3(.1170,.1200,.1235),smoothstep(-.10,.10,broad.z))*mix(.74,1.20,h.x)*(h.y > .95 ? .66 : 1.)*max(.25,1.+1.8*broad.z+1.4*close.z+.8*grain.z);
  // Every edge is worn, and here and there a piece is gone. There the stone rounds off towards the next face, and it is paler, because it has not lain open for as long. The wall that everybody came to read has been
  // looked after, and its edges are the least worn.
  vec2 toEdges=across < .5 ? vec2((1.-abs(block.z))*.5*stands.z,(1.-block.y)*.5*tall) : across < 1.5 ? vec2((1.-abs(block.x))*.5*thick,(1.-abs(block.z))*.5*stands.z) : vec2((1.-abs(block.x))*.5*thick,(1.-block.y)*.5*tall);
  vec2 beyond=vec2(sign(q.x),across > .5 && across < 1.5 ? sign(q.y) : 1.), wear=vec2(wornBack(q.y,number*8.+across*2.+step(0.,q.x),toEdges.y),wornBack(q.x,number*8.+4.+across,toEdges.x))*(read || shows.x < -90. ? .36 : 1.);
  // It breaks where the stone itself is weak, so the border of the worn part is as ragged as the stone.
  // From afar the edge between two faces is drawn wider than it is. Then it belongs to the worn part of the face beside it, or a dark line would run between the two.
  vec2 weak=toEdges/wear+3.2*close.z+1.5*broad.z, rounds=vec2(1.-smoothstep(.45,.95,weak.x),1.-smoothstep(.45,.95,weak.y))*smoothstep(3.,.8,fine/wear)*(edgy ? 1.-worn : 1.);
  lean=lean*(1.+1.1*max(rounds.x,rounds.y))-beyond*rounds*(.78+3.*close.z+1.2*broad.z);
  float opened=max(rounds.x,rounds.y), hollow=clamp(.50*broad.w+.35*close.w+.15*grain.w,-1.,1.);
  albedo*=1.+.30*opened;
  vec2 surface_=lean;

  // What is carved in it.
  vec3 light_=turnedBack(wide ? side < 0. && lampFrom.w > 0. ? normalize(lampFrom.xyz-lamp.xyz) : rake : lampWay), towards=vec3(dot(light_,right),dot(light_,up),light_.x*front);
  float light=1., inShade=0., warmed=0., monolith=front > 0. ? inField.y-1.-mine.w : mine.w;
  vec2 c=vec2(-1.), shines=vec2(0.), relief=vec2(0.);
  bool seaside=read && across > 1.5 && b.z < 0. && mine.w < .5;
#ifdef SCULPTED
  Sculpted figure=sculptedAt(q,ax,ay);
  relief=figure.leans; inShade=figure.shaded/.92; albedo*=1.+3.*figure.pale;
  // The figure has been smoothed, and around it the ground has been worked most finely.
  lean*=mix(1.,mix(.46,.50,figure.stands),figure.within); hollow=mix(hollow,1.-1.25*figure.sky,.80*figure.within);
  if (read) light=lightOn(int(monolith+.5),q.y);
  shines.x=.45*countedAt(q)*figure.stands;
#else
  byHand=number;
  if (wide) {
    if (!read) find(q,(front > 0. ? inField.y*apart.y-apart.y*(mine.w+.5)-stands.w : apart.y*(mine.w+.5)+stands.w),tall,stands.z/${f(stone.wide)},front > 0. ? shows.xy : shows.zw,mine.zw+(front > 0. ? 0. : 40.),ax,ay,fine);
    else {
      int m=int(monolith+.5);
      if (front > 0.) light=lightOn(m,q.y);
      else if (backPage < 0. || monolith == backPage) warmed=inSpot(place,lamp.w*keptWide);
      shines=findOnWall(q,m,front > 0.,tall,ax,ay,fine);
    }
  }
  if (source > 0 || seaside) {
    // Here, two steps beside for the slope, and near by three steps towards the light, each as far as nothing can stand in the way.
    float e=max(.0013,.55*fine), here;
    float along=endOfWall+.5*${f(stone.thick)}-local.x;
    c=seaside ? widened(endAt(along,q.y),fine) : carvedAt(q,ax,ay,fine);
    here=heightOf(c,soft_);
    // Far inside of something the distances have coarser steps, and its form is calm there. The slope is taken over a longer way.
    e=mix(e,max(e,.0070),smoothstep(.006,.020,c.x)*smoothstep(-.005,-.016,c.y));
    if (fine < .016) {
      vec2 one=seaside ? widened(endAt(along-e,q.y),fine) : carvedAt(q+vec2(e,0.),ax,ay,fine), two=seaside ? widened(endAt(along,q.y+e),fine) : carvedAt(q+vec2(0.,e),ax,ay,fine);
      relief=vec2(heightOf(one,soft_)-here,heightOf(two,soft_)-here)*(carvedDeep*deep/e);
      relief/=1.+.42*length(relief);
    }
    float near_=smoothstep(.0046,.0030,fine);
    if (near_ > 0. && towards.z > .05 && !seaside) {
      // A shadow reaches REACH far for something that stands out as far as anything does.
      vec2 way=towards.xy/towards.z;
      float slope=length(way), reach=slope*carvedDeep*deep*.9, go=clamp(-c.x,.0030,.022), least;
      way/=slope;
      vec2 one=carvedAt(q+way*go,ax,ay,fine);
      // A line that is cut in lies in the shadow of its own edge.
      float inLine=smoothstep(-.0010,.0030,c.y)*smoothstep(.0010,-.0025,carvedAt(q+way*.0060,ax,ay,fine).y);
      least=-one.x/go+max(0.,go/reach-.65)*2.5;
      go+=clamp(-one.x,.0045,.024); one=carvedAt(q+way*go,ax,ay,fine); least=min(least,-one.x/go+max(0.,go/reach-.65)*2.5);
      go+=clamp(-one.x,.0060,.030); one=carvedAt(q+way*go,ax,ay,fine); least=min(least,-one.x/go+max(0.,go/reach-.65)*2.5);
      inShade=near_*max(.85*inLine,smoothstep(.09,-.11,least)*smoothstep(.003,-.003,c.x));
    }
    // Around a figure the ground has been worked most finely.
    float worked=smoothstep(-.030,-.003,max(c.x,c.y))*smoothstep(.012,.004,fine);
    lean*=1.-worked*.45;
    hollow*=1.-.5*worked;
  }
#endif
  // In the shade light comes from nearly everywhere, and only what leans more shows itself.
  vec2 all=relief+lean, most=.8*relief+1.9*lean;
  vec3 n=normalize(normal-turned(right)*all.x-turned(up)*all.y), inDark=normalize(normal-turned(right)*most.x-turned(up)*most.y), plain=albedo;
  // In a line lies shade. What stands out has been rubbed pale.
  float line=smoothstep(-.0018-soft_,.0046+soft_,c.y), raised=smoothstep(-.002-soft_,.010+soft_,c.x), thin=mix(1.,.55,smoothstep(.008,.040,fine)), before=smoothstep(-.0004-soft_,.0014+soft_,c.x)*(1.-.9*clearing);
  albedo*=(1.-.46*line*thin)*(1.+.34*raised);
  // Dust lies wherever it can: on the top, on every ledge, and against the foot.
  float drift=local.y-.030-.20*broad.z-.12*close.z, dust=top ? .55+2.*close.z+.5*max(0.,hollow) : clamp(.95*smoothstep(.022,-.012,drift)+.75*smoothstep(.16,.62,n.y)*smoothstep(.05,.35,length(relief)+.5*length(lean)),0.,1.);
  albedo=mix(albedo,vec3(.142,.138,.134)*(1.+1.2*grain.z),clamp(dust,0.,.85)*(edgy ? .5 : 1.));
  // Little light finds its way into hollows, and what lies in them is dark.
  float finds=1.-.62*max(0.,hollow)*(1.-.5*raised);
  albedo*=1.-.30*max(0.,hollow);

  // The light of the plates.
  float reaches=overRim(place.xz,place.y), in_=max(0.,dot(n,wide ? rake : lampWay)), open=0.;
  // What leans towards the light gets it first, and what leans away from it last. So on a face the border of the light follows the relief.
  float earlier=wide ? .075*clamp(1.5*(in_-max(0.,dot(normal,rake))),-1.,1.) : 0., gold=platesAt(place+vec3(0.,earlier,0.),wide && read && front > 0. && side > 0. ? 1. : 0.);
  if (in_ > 0. && reaches > 0. && gold > 0.) 
#ifdef SCULPTED
    open=reaches*pastPods(place,castBy)*unshaded(place,b)*(1.-.92*inShade);
#else
    open=reaches*pastPods(place)*unshaded(place,b)*(1.-.92*inShade);
#endif
 
  vec3 key=goldKey*gold, sum=key*open*(wide ? 1. : top ? .75 : edgy ? .42 : mix(1.12,.72,smoothstep(0.,.9,high)))*(in_*albedo*mix(1.,finds,.5)+.16*glancing(n,lampWay,to));
  // The floor before a face throws light back at it, most near its foot. Where that floor lies in shade nothing comes. All of a face sees the same floor, so it is asked at two places before its middle: the border of
  // a neighbour's shadow would not show on the stone.
  if (!top && (gold > 0. || flood.w > 0.)) {
    vec3 out_=vec3(normal.x,0.,normal.z), near_=vec3(foot.x,place.y-local.y+.012,foot.y)+out_*(.5*(across < .5 ? thick : stands.z)+.09), beyond_=near_+out_*.26, way; float comes=(.30+.70*max(0.,dot(n,normalize(b*.6-vec3(0.,1.,0.)))))*exp(-2.1*local.y)*finds;
    const vec3 level=vec3(0.,1.,0.);
    vec3 lies=gold > 0. ? goldKey*vec3(1.,.70,.42)*platesAt(near_,0.)*overRim(near_.xz,near_.y)*.5*(unshaded(near_,level,14.)+unshaded(beyond_,level,14.))*lampWay.y : (floodAt(near_,level,16.,way)+floodAt(beyond_,level,16.,way))*.375;
    sum+=albedo*lies*comes*.42;
    // Then it goes on between the faces and gets warmer each time.
    sum+=goldKey*vec3(1.,.58,.33)*gold*reaches*albedo*(b.x < -.5 ? .055 : .045)*exp(-1.7*abs(high-.42))*finds;
  }
  // The wall of the crater to the left stands in full light and throws some of it back. It lies on every edge that has been worn round towards that side.
#ifndef SCULPTED
  if (rimmed > 0. && wide) sum+=goldKey*vec3(1.,.80,.52)*rimmed*albedo*smoothstep(.22,.70,dot(n,vec3(-.10,.12,.988)));
#endif
  sum*=light;
  // By day the shade gets its light from the part of the sky that it sees. On the dark side the stars show the rough stone, but not what is carved in it. There most light comes from the Milky Way, high on the
  // left, and it lies on every edge that has been broken.
  vec3 bare=normalize(normal-turned(right)*surface_.x*2.6-turned(up)*surface_.y*2.6), shade=albedo*starlight(inDark)*vec3(1.35,1.08,.84)*(.20+1.75*max(0.,dot(inDark,skyWay)))*(1.-.35*line)*(edgy ? .55 : 1.)*finds*2.2;
  float fromMilkyWay=pow(max(0.,dot(edgy ? n : bare,vec3(-.42,.72,-.55))),1.6);
  vec3 atNight=wide ? plain*(starlight(bare)*.40+vec3(.105,.235,.420)*night*3.0*fromMilkyWay)*1.7 : albedo*starlight(n)*1.7;
  // Whether one sees the light from inside is measured by how much of the light of the stars a stone usually has, so that all of them shine alike.
  vec3 sky_=mix(shade,atNight,hidden)*mix(.45,1.,high), usual=mix(albedo*starlight(n)*1.7,atNight,hidden)*mix(.45,1.,high);
  sum+=sky_;
  if (!wide) sum+=hidden*night*albedo*vec3(.115,.225,.375)*fromMilkyWay*(edgy ? 6.5*worn*pow(clamp(.62+1.5*close.z-.9*max(0.,hollow),0.,1.5),3.) : 1.6);
  sum+=albedo*(lampOn(place,n)*(1.-.9*inShade)*1.45+smallLampsOn(place,n));
  vec3 white, lamps_=floodAt(place,n,.8,white);
  sum+=lamps_*(albedo*max(0.,dot(n,white))*mix(1.,finds,.5)+.17*glancing(n,white,to));
  // On a sign whose word somebody has said falls more light. It stays a carving.
  sum+=goldKey*shines.x*(albedo*1.5+vec3(.085))*(.10+.52*max(0.,dot(n,rake)));

  // The light from inside. Where the light of the plates falls, it is too weak to be seen. What stands out is dark before it.
#ifndef SCULPTED
  sum+=blueOf(2.1*shines.y);
#endif
  if (faint > 0. && wide) sum+=faint*vec3(.0042,.0175,.050)*(1.-.88*before)*(1.-.35*line)*(1.04+1.6*broad.z)/(1.+90.*dot(sum,seenAs));
#ifndef SCULPTED
  float awake=awakeAt(foot), fades=1./(1.+90.*dot(sum-sky_+usual,seenAs)), blue=glowAt(place.xz)*fades;
  if (wide && (blue > 0. && awake > 0. || warmed > 0. && kept.x+kept.y > 0.)) {
    vec3 way=turnedBack(to);
    vec2 slant_=vec2(dot(way,right),dot(way,up))/max(.12,abs(way.x));
    // The skin of the stone around the window and the clouds in the glass come from the older picture of a surface, which has softer forms.
    vec4 large=skinAt(q,.83,h1,ax,ay), middling=skinAt(q,3.9,h2,ax,ay), small_=skinAt(q,17.,h3,ax,ay);
    // What the lamp has left is given back by one alone, what the flash has left by all of them.
    float cover, keeps=warmed*kept.y, all=awake > 0. ? blue*shineOf(number,foot) : 0., milky=warmed*kept.x;
    float level=inside(q,slant_,ax,ay,fine,tall,stands.z,number,vec4(large.z,middling.z,small_.z,max(large.w,middling.w)),surface_,keeps > all ? kept.z : awake,keeps+all,milky,cover);
    sum=sum*mix(1.,cover,min(1.,.8*(keeps+all+2.*milky)))+blueOf(level*(1.-.95*before*(1.-through))*(1.-.40*line*(1.-through)));
  } else if (blue > 0. && awake > 0.) sum+=glowKey*blue*shineOf(number,foot)*((top ? .006 : .020*(1.+2.5*close.z))+(top ? 0. : 1.7*exp(-2.2*high))*albedo.g*fromStones(place.xz+.10*b.xz))*smoothstep(0.,dense.y,awake);
#endif
  color=vec4(developed(sum),1.);
}`;
export const monolithFragment = fragmentOf(), builderFragment = fragmentOf(sculpted);
export { clipping };
