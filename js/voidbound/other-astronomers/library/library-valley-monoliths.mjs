import { glowLook } from './library-valley-glow.mjs';
import { clipping, developing, head, lights, setting } from './library-valley-light.mjs';
import { formOfCarving, packing } from './library-valley-carving.mjs';
import { pagePictures, pictureLook } from './library-valley-pictures.mjs';
import { sceneLook } from './library-valley-scenes.mjs';
import { skinLook } from './library-valley-skin.mjs';
import { wallFound, wallLook } from './library-valley-wall.mjs';
import { writing } from './library-valley-writing.mjs';
import { stone } from '../../crater-shape.mjs';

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

export const monolithFragment = `${head}
in vec3 place;
in vec3 local;
in vec3 bent;
flat in vec4 mine;
flat in vec4 stands;
flat in vec4 shows;
flat in vec2 foot;
flat in float read_;
flat in float worn;
out vec4 color;
uniform vec3 eye;
uniform vec3 rake;            // the way to the light that falls on the faces: flatter than the rest, so that one can read them
uniform float deep;           // how deep everything is carved
uniform float hidden;         // how far the light of the stars is too weak to show what is carved, 0 to 1
uniform vec3 kept;            // what the stone gives back where the lamp was: how evenly it shines, how strong its lines, and how many of these have come, from the top
uniform float keptWide;       // how much farther than the lamp's circle that goes
uniform float through;        // how far one looks past the carvings into the glass, 0 to 1
uniform float faint;    // an even blue from inside, too weak to show that something is written there
uniform float backPage;       // the monolith whose back carries a page of small pictures, or -1
${setting}
${lights}
${developing}
float bar(vec2 p,vec2 a,vec2 b) { vec2 d=b-a, e=p-a; return length(e-d*clamp(dot(e,d)/dot(d,d),0.,1.)); }
${packing}
${formOfCarving}
${pictureLook}
${sceneLook}
${skinLook}
${glowLook}
${wallLook}
${carved}
${wallFound}
${writing}
vec3 turned(vec3 v) { return vec3(v.x*stands.x-v.z*stands.y,v.y,v.x*stands.y+v.z*stands.x); }
vec3 turnedBack(vec3 v) { return vec3(v.x*stands.x+v.z*stands.y,v.y,-v.x*stands.y+v.z*stands.x); }
void main() {
  vec3 dx=dFdx(local), dy=dFdy(local), side_=normalize(cross(dx,dy)), a=abs(side_), b=normalize(bent), to=normalize(eye-place);
  bool wide=a.x > .9, top=a.y > .9, read=read_ > .5, edgy=!wide && !top && a.z < .9;
  float number=mine.x, tall=mine.y, front=local.x > 0. ? 1. : -1., across=a.x >= max(a.y,a.z) ? 0. : a.y >= a.z ? 1. : 2.;
  // A place on the face as one sees it from before it: X to the right, Y up.
  vec2 q=across < .5 ? vec2(-front*local.z,local.y) : across < 1.5 ? local.xz : local.xy, ax=across < .5 ? vec2(-front*dx.z,dx.y) : across < 1.5 ? dx.xz : dx.xy, ay=across < .5 ? vec2(-front*dy.z,dy.y) : across < 1.5 ? dy.xz : dy.xy;
  vec3 right=across < .5 ? vec3(0.,0.,-front) : vec3(1.,0.,0.), up=across > .5 && across < 1.5 ? vec3(0.,0.,1.) : vec3(0.,1.,0.);
  float fine=max(length(ax),length(ay)), soft_=.42*fine, high=clamp(local.y/tall,0.,1.);
  vec4 h=lattice(vec2(number,53.)), h1=lattice(vec2(number,59.+across)), h2=lattice(vec2(number,83.+across)), h3=lattice(vec2(number,97.+across));

  // The stone itself, in three sizes.
  vec4 large=skinAt(q,.83,h1,ax,ay), middling=skinAt(q,3.9,h2,ax,ay), small_=skinAt(q,17.,h3,ax,ay);
  float hurts=read ? .42 : mix(.45,1.25,h.z);
  vec2 lean=large.xy*.85*hurts+middling.xy*.75+small_.xy*.55;
  float harm=max(large.w*hurts,max(middling.w*.62*hurts,small_.w*.35)), tone=large.z*.55+middling.z*.30+small_.z*.15;
  vec3 albedo=vec3(.121,.123,.128)*mix(.70,1.24,h.x)*(h.y > .95 ? .66 : 1.)*(1.+1.5*(tone-.47))*mix(.86,1.08,smoothstep(0.,.8,high))*(1.-.50*harm);

  // What is carved in it.
  vec3 light_=turnedBack(wide ? rake : lampWay), towards=vec3(dot(light_,right),dot(light_,up),light_.x*front);
  float light=1., inShade=0., warmed=0., monolith=front > 0. ? inField.y-1.-mine.w : mine.w;
  vec2 c=vec2(-1.), shines=vec2(0.), relief=vec2(0.);
  bool seaside=read && across > 1.5 && b.z < 0. && mine.w < .5;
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
    lean=relief+lean*(1.-.35*smoothstep(0.,.006,c.x));
  }
  vec3 bends=cross(dFdx(place),dFdy(place)), normal=edgy ? normalize(b+.85*normalize(bends)*sign(dot(bends,b))) : b, n=normalize(normal-turned(right)*lean.x-turned(up)*lean.y), plain=albedo;
  // In a line lies shade. What stands out has been rubbed pale.
  float line=smoothstep(-.0018-soft_,.0046+soft_,c.y), raised=smoothstep(-.002-soft_,.010+soft_,c.x), thin=mix(1.,.55,smoothstep(.008,.040,fine)), before=smoothstep(-.0004-soft_,.0014+soft_,c.x)*(1.-.9*clearing);
  albedo*=(1.-.46*line*thin)*(1.+.34*raised);
  // Dust lies wherever it can: on the top, on every ledge, and against the foot.
  float drift=local.y-.030-.050*(large.z-.45)-.030*(middling.z-.45), dust=top ? .42+.75*middling.z : clamp(.95*smoothstep(.022,-.012,drift)+.75*smoothstep(.16,.62,n.y)*smoothstep(.05,.35,length(relief)+.5*length(lean)),0.,1.);
  albedo=mix(albedo,vec3(.172,.173,.178)*(1.+.55*(small_.z-.47)),clamp(dust,0.,.92)*(edgy ? .5 : 1.));

  // The light of the plates.
  float reaches=overRim(place.xz,place.y), in_=max(0.,dot(n,wide ? rake : lampWay)), gold=platesAt(place,wide && read && front > 0. && side > 0. ? 1. : 0.), open=0.;
  if (in_ > 0. && reaches > 0. && gold > 0.) open=reaches*pastPods(place)*unshaded(place,b)*(1.-.92*inShade);
  float shine=pow(max(0.,dot(n,normalize(lampWay+to))),9.)*.060*(1.-.7*dust)*(.6+.8*h.w);
  vec3 key=goldKey*gold, sum=key*open*in_*(albedo+shine);
  if (edgy) sum+=key*open*in_*smoothstep(.10,.55,b.y+.35*b.x)*1.1*worn*(.35+1.1*middling.z);
  // The street: light goes back and forth between the faces and gets warmer each time.
  sum+=goldKey*(b.x < -.5 ? vec3(.92,.60,.40) : vec3(1.,.56,.27))*gold*reaches*albedo*(b.x < -.5 ? .145 : b.x > .5 ? .05 : .12)*exp(-1.7*abs(high-.42))*(top ? 0. : 1.);
  sum*=light;
  sum+=mix(albedo*starlight(n)*(1.-.35*line),plain*starlight(b),wide ? hidden : 0.)*mix(.45,1.,high)*1.7;
  sum+=albedo*(lampOn(place,n)*(1.-.9*inShade)*1.25+smallLampsOn(place,n)+floodOn(place,n));
  // On a sign whose word somebody has said falls more light. It stays a carving.
  sum+=goldKey*shines.x*(albedo*1.5+vec3(.085))*(.10+.52*max(0.,dot(n,rake)));

  // The light from inside. Where the light of the plates falls, it is too weak to be seen. What stands out is dark before it.
  sum+=glowKey*shines.y*2.6;
  if (faint > 0. && wide) sum+=faint*vec3(.0042,.0175,.050)*(1.-.88*before)*(1.-.35*line)*(.80+.9*(tone-.2))/(1.+90.*dot(sum,seenAs));
  float awake=awakeAt(foot), fades=1./(1.+90.*dot(sum,seenAs)), blue=glowAt(place.xz)*fades;
  if (wide && (blue > 0. && awake > 0. || warmed > 0. && kept.x+kept.y > 0.)) {
    vec3 way=turnedBack(to);
    vec2 spot=vec2(q.x,q.y/tall), slant_=vec2(dot(way,right),dot(way,up)/tall)/max(.12,abs(way.x)), covers=vec2(abs(ax.x)+abs(ay.x),(abs(ax.y)+abs(ay.y))/tall)*.75;
    if (warmed > 0. && kept.x+kept.y > 0.) sum+=warmed*(1.-.95*before*(1.-through))*(1.-.6*(1.-through)*line)*(vec3(.20,.47,1.)*kept.x*(.75+.9*(tone-.2))+(kept.y > 0. ? glowKey*kept.y*behindGlass(spot,slant_,covers,number,kept.z,stands.z) : vec3(0.)));
    if (blue > 0. && awake > 0.) sum+=glowKey*blue*(1.-.95*before*(1.-through))*(1.-.35*line)*1.55*behindGlass(spot,slant_,covers,number,awake,stands.z);
  } else if (blue > 0. && awake > 0.) sum+=glowKey*blue*((top ? .010 : .035*(.45+1.1*middling.z))+(top ? 0. : 1.7*exp(-2.2*high))*albedo.g*fromStones(place.xz+.10*b.xz))*smoothstep(0.,dense.y,awake);
  color=vec4(developed(sum),1.);
}`;
export { clipping };
