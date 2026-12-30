import { digitLook, sheet } from './inside-digits.mjs';
import { depthOf } from './inside-path.mjs';
import { developing, head } from './library-valley-light.mjs';
import { city, tallOf, wall } from './library-valley-places.mjs';
import { packing, strokes, swimmerShape } from './library-valley-carving.mjs';
import { carvedBehind, carvedCovers, swimmerBehind } from './library-valley-wall.mjs';
import { latticeNoise } from '../orbit-noise.mjs';

// The glass from within. Under its surface hangs one sheet of digits, then there is room for us, and below lie more sheets, one under the other like the storeys of a city. Over us is the surface with the swimmer
// that is carved in it, and behind that the night. The same light is asked for twice, by the shader of the monolith for whoever looks in from outside, and by a pass over the whole picture once we are inside. So
// nothing changes at the surface but what a surface changes.
// Places are [along, up, into] as in inside-path.mjs.

const f = x => x.toFixed(5);
/** So deep the first sheet hangs and the second one lies, and so far apart are all that follow. A digit goes so deep, and so far one sees through the glass. */
export const firstSheet = .025;
const floor = .182, apart = .050, cut = .0011, clear = .46;
/** So many sheets one can see behind each other. */
const seen = 5;
/** The monolith that we visit, and where its writing begins: at the upper left corner of the glass. */
const visited = city.find(({ i, j }) => i === wall.row && j === wall.first+2), origin = [-(visited.wide/2-.026-.012), tallOf(2, -1)-.070];
/** From where most of the light in the stone comes, along and up, and where the lens is sharp, at the surface and deep in the glass, and how wide it is open. */
const light = [.86, .51], sharpAt = [.055, .16], opened = .0011;
/** The swimmer over us. */
const over = swimmerBehind(2);
/**
 * How much of the light behind her there is: 0 is none, and at 2 her near wing begins to wash out. The stone still glows where the lamp was. That is around her, brightest behind her shoulders at GLOWS. In the glass it goes
 * on as if it came from a LAMP so far over the surface, away from us, so its rays and her shadow come towards us.
 */
const behindHer = 1, glows = [-.030, .600], lamp = [.120, .690, -.200];

const oneSheet = n => `
  number_=first+turns*${n}.;
  if (number_ > -.5) {
    float z=number_ < .5 ? ${f(firstSheet)} : ${f(floor-apart)}+${f(apart)}*number_, t=(z-from.z)/way.z, goes=t-enters;
    vec2 at=from.xy+way.xy*t, x=t*(wayX.xy-way.xy*wayX.z/way.z), y=t*(wayY.xy-way.xy*wayY.z/way.z);
    sum+=sheetOf(at,z,x,y,way,t*long_,goes*long_,number_,open);
  }`;
const slice = part => `
    a=insideDigit(g+${f(part)}*deeper,digit.x,up_)+.016*(rough-.5); w=softAt(up_,gx,gy,blur);
    grain=mix(.5,.62*soften(g*47.+seed+${f(part*40)})+.38*soften(g*131.+seed+${f(part*70)}),crisp);
    sum+=smoothstep(-w,w+.012,a)*(.34+.85*exp(-max(0.,a)/(.030+w)))*mix(1.,.12+3.3*grain*grain,crisp);`;

/** The light that comes through the surface around her. It needs unpacked() and the carved faces. */
const throughSurface = `
const vec2 glowsAt=vec2(${glows.map(f).join(',')}), carvedCovers_=vec2(${carvedCovers.map(f).join(',')});
const vec3 lampOver=vec3(${lamp.map(f).join(',')});
float risen() { return ${f(behindHer)}*smoothstep(.040,.125,storeys.y); }
// How far a place of the surface is from the middle of the glow. The light comes through the gaps between the digits, so its rim is broken.
float fromGlow(vec2 q) { return length(q-glowsAt)*(1.+.26*(soften(q*48.)-.5)+.44*(soften(q*117.+5.)-.5)+.44*(soften(q*263.+3.)-.5)); }
// How much light arrives at a place P in the glass. It has come through the surface where she does not stand.
float arrives(vec3 p) {
  vec2 q=mix(lampOver.xy,p.xy,lampOver.z/(lampOver.z-p.z)); float r=fromGlow(q)/.125, wide_=length(q-glowsAt)/.27, stands_=0.;
  if (abs(q.x) < .5*carvedCovers_.x && q.y > 0. && q.y < carvedCovers_.y) stands_=smoothstep(-.0065,.0050,unpacked(textureLod(faceStack,vec3(q/carvedCovers_+vec2(.5,0.),${f(carvedBehind(2))}),2.5).rg).x);
  return (exp(-r*r)+.20*exp(-wide_*wide_))*(1.-.94*stands_);
}`;
/** For the glass as one sees it from outside, where nothing of this is known. */
const fromOutside = `
float risen() { return 0.; }
float arrives(vec3 p) { return 0.; }`;

/** What one sees of the sheets, as a level for frosted. It needs the lattice and the stack of written sheets. LIGHT is what shines on them from above. */
export const storeyLook = (light_ = fromOutside) => `
${digitLook}
uniform vec4 storeys;   // how far the glass has cleared, how deep the eye is in it, how far a wave of light has come from there, and how strong that is
const vec2 lightFrom=vec2(${light.map(f).join(',')});
// The tones of the light in the clear glass: from violet black through a dusty blue to nearly white.
vec3 frosted(float level) { float l=max(0.,level); return l*vec3(.080,.205,.440)/(1.+.30*l)+min(l,.25)*vec3(.050,.004,.045)+smoothstep(.35,2.3,l)*vec3(.44,.45,.36); }
// The one blue of the library, from navy through a clear blue, which is there at 1, to a pale blue-white where it is hottest. Where the glass has cleared it has the tones of that.
vec3 blueOf(float level) {
  float l=min(max(level,0.),1.3);
  return mix(vec3(.083*l,l*(.246+.045*max(0.,1.-l)),.620*l)+vec3(.330,.330,.270)*smoothstep(.80,2.1,level),frosted(level),storeys.x);
}
float soften(vec2 p) { vec2 i=floor(p), u=p-i; u*=u*(3.-2.*u); vec4 h=lattice(i); return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y); }
// How soft an edge is that lies across the way UP_: as wide as a pixel is there, or as the lens makes it.
float softAt(vec2 up_,vec2 x,vec2 y,float blur) { return .75*length(vec2(dot(up_,x),dot(up_,y)))+.7*blur+1e-4; }
// How brightly the page shines to which the place P of a sheet belongs. Pages lie beside each other like the blocks of a city, with streets between them. Some shine brightly, and in the depth some have nearly gone out.
float pageAt(vec2 p,float number_,float fine,float more) {
  const vec2 size=vec2(23.,26.);
  vec2 i=floor(p/size), u=p-i*size; vec4 h=lattice(i+vec2(number_*17.+400.,300.)), h2=lattice(i+vec2(number_*17.+400.,700.));
  vec2 street=vec2(1.1+3.2*step(.72,h2.x),.8+2.6*step(.70,h2.y)), e=min(u-street,size-u);
  float soft_=.35+fine, inside_=smoothstep(-soft_,soft_,min(e.x,e.y)), shines=number_ > .5 && h.x < .18 ? .07+.12*h.y : .42+1.1*h.y*h.y; shines+=more;
  // A line ends where its sentence ends.
  float line=floor(p.y), ends=size.x*(.45+.75*lattice(vec2(line+number_*91.,i.x+900.)).x);
  return mix(inside_*shines*mix(1.,step(u.x,ends),smoothstep(.5,.2,fine)),.52,smoothstep(3.,9.,fine));
}
// Where the lens is sharp: on the first sheet as long as we come nearer to it, and then farther and farther ahead.
float sharpAt() { return storeys.y < 0. ? ${f(sharpAt[0])}-storeys.y/.66 : mix(${sharpAt.map(f).join(',')},smoothstep(0.,.13,storeys.y)); }
${light_}
// One sheet, where the way of the eye meets it. X and Y are the steps from one pixel to the next, FAR is how far away it is, and THROUGH how much of that is glass. OPEN is
// how much of what lies behind is still seen.
float sheetOf(vec2 at,float z,vec2 x,vec2 y,vec3 way,float far_,float through_,float number_,inout float open) {
  vec2 cell=vec2(.45,1.35)/dense, turn=vec2(1.,-1.)/cell;
  // Every sheet but the first begins somewhere else.
  vec2 p=(at-vec2(${origin.map(f).join(',')}))*turn+floor(lattice(vec2(number_,113.)).xy*${f(sheet.lines)})*step(.5,number_);
  x*=turn; y*=turn;
  // Only what is as far away as the place at which we look is sharp.
  float kind=mod(${f(visited.number)}+number_,${f(sheet.kinds)}), away=far_/sharpAt()-1., blur=min(away < 0. ? .45 : .11,${f(opened)}/cell.x*abs(away)), fine=max(length(x),length(y)), grows=max(1.,blur/fine);
  // Each sheet before it takes some of its light. The first one does not count any more as soon as we have left it behind.
  float light=3.1*pow(.70,max(0.,number_-smoothstep(0.,.10,storeys.y)))*exp(-through_/${f(clear)})*smoothstep(.005,.030,far_);
  // The first sheet hangs alone and near to us, so it needs less light. Seen from below it is dim, and one looks past it.
  if (way.z < 0.) light*=.46; else if (number_ < .5) light*=.72;
  // What comes from above lies on the floor as a pool with her shadow in it, and around that it is darker.
  else if (risen() > 0.) light*=mix(1.,.44+2.1*arrives(vec3(at,z)),risen());
  if (light*open < .003) return 0.;
  // Two pages of the second sheet shine more than all others: those over which we turn on the way in and on the way out.
  vec2 one=(at-vec2(-.045,.600))/.085, two=(at-vec2(.060,.930))/.095; float more=number_ > .5 && number_ < 1.5 ? 1.5*exp(-dot(one,one))+1.1*exp(-dot(two,two)) : 0.;
  float wave=(storeys.z-through_)/.085; light*=(1.+storeys.w*exp(-wave*wave))*pageAt(p,number_,fine,more);
  const vec2 whole=vec2(${f(sheet.columns)},${f(sheet.lines)});
  vec4 written=textureGrad(writingStack,vec3(p/whole,kind),x*grows/whole,y*grows/whole);
  float glows=.05*written.w, shape=(number_ < 1.5 ? 1.7 : 1.2)*written.z, takes=.45*min(1.,written.z), sharp=number_ < 1.5 ? smoothstep(.15,.08,fine) : 0.;
  if (sharp > 0.) {
    // On the first two sheets, to which we come near, one sees what a digit is: a body of thousands of small fractures in clear glass. It is brightest where many of them stand behind each other, at its rim, and towards the light.
    float line=floor(p.y); vec2 shifts=lineShift(line,kind); p.x+=shifts.x;
    vec2 cell_=vec2(floor(p.x),line), digit=digitOf(cell_,kind), g=vec2(p.x-cell_.x-.5,p.y-line-.5+shifts.y)*vec2(1.,digitHigh);
    if (digit.y > 0. && max(abs(g.x),abs(g.y)) < .72) {
      vec2 gx=x*vec2(1.,digitHigh), gy=y*vec2(1.,digitHigh), deeper=way.xy/abs(way.z)*turn*vec2(1.,digitHigh)*${f(cut)}, up_, seed=lattice(cell_+vec2(number_*31.,77.)).xy*90.;
      deeper*=min(1.,.16/max(length(deeper),1e-4));
      float covers=max(fine,blur), crisp=smoothstep(.040,.012,covers), rough=soften(g*29.+seed), a, w, grain, sum=0.;
      ${[0, .5, 1].map(slice).join('')}
      sum*=.34/(1.+7.*blur)*(1.+.62*clamp(dot(g*vec2(1.,-1.),lightFrom)/.30,-1.,1.));
      // A few fractures stand so that they throw the light at us. As we glide on others do.
      vec2 s=g*27.+seed, i=floor(s); vec4 h=lattice(i+vec2(40.,90.)); float r=length(s-i-.25-.5*h.xy), size=.10+1.1*27.*covers;
      vec3 to=normalize(way); float turns_=dot(to,vec3(h.xy-.5,h.z-.5))*46.+h.w*6.28, flash=smoothstep(.93,1.,sin(turns_))*step(.40,h.z);
      float sparks=flash*smoothstep(size,.3*size,r)*smoothstep(-.01,.02,a)*min(1.,.02/(size*size));
      shape=mix(shape,(.45+.75*digit.y)*sum+2.6*sparks,sharp); takes=mix(takes,.42*min(1.,sum),sharp);
    } else { shape*=1.-sharp; takes*=1.-sharp; }
  }
  float all=open*light*(shape+glows);
  open*=1.-takes;
  return all;
}
// What comes from the glass along a WAY that begins FROM a place, before the surface or behind it. WAYX and WAYY tell how the way changes from one pixel to the next. OPEN is how much of what stands behind all sheets is seen.
float storeysAt(vec3 from,vec3 way,vec3 wayX,vec3 wayY,out float open) {
  float turns=way.z < 0. ? -1. : 1.; way.z=turns*max(abs(way.z),1e-4);
  float enters=from.z < 0. ? max(0.,-from.z/way.z) : 0., long_=length(way), begins_=from.z+way.z*enters, number_, sum=0.;
  float first=turns > 0. ? (begins_ < ${f(firstSheet)} ? 0. : max(1.,ceil((begins_-${f(floor)})/${f(apart)})+1.)) : (begins_ < ${f(firstSheet)} ? -1. : max(0.,floor((begins_-${f(floor)})/${f(apart)})+1.));
  open=1.;
  ${Array.from({ length:seen }, (_, n) => oneSheet(n)).join('')}
  // Farther than one can see single digits all of them together are a very faint light. There is a little more of it where the light comes from.
  float level_=abs(way.z)/long_, aside=dot(way.xy,lightFrom)/long_;
  return sum+open*(1.-.35*risen())*(.105+.085*aside)*exp(-level_*7.)*(.85+.3*soften(vec2(atan(way.y,way.x)*3.,3.)));
}`;

const fragment = `${head}
out vec4 color;
uniform sampler2DArray writingStack;
uniform sampler2DArray faceStack;
uniform sampler2D stoneSkin;
uniform vec2 dense;
uniform mat3 look;      // right, up, back
uniform vec3 stands;    // where the eye is: along, up, into
uniform float even;     // how strong the even glow is into which we come up, as in inside() of library-valley-writing.mjs
uniform vec4 frame;     // half the picture in pixels, how much of the way one pixel is, and how far away the camera begins to see
${latticeNoise}
${strokes}
${packing}
${storeyLook(throughSurface)}
${swimmerShape}
${developing}
vec3 onGlass(vec3 v) { return v.zyx; }
// The swimmer that is carved in the surface, as the pictures on the wall have her, but drawn for every pixel, because nobody else comes so near to her. The distances are those of builderAt, in kilometres.
vec4 swimmerOver(vec2 q) { return builderAt(turnedTo(q-vec2(${over.slice(0, 2).map(f).join(',')}),${f(over[2])})/${f(over[3])},${f(over[4])},1.,1.)*${f(over[3])}; }
// How far she stands out at a place with the distances D. Her wings are flat with a hollow for every ray, and her body is round: it comes out of the wings without an edge, and the rays run out on its side.
float formOver(vec4 d,float soft_) {
  float s=clamp(d.y/.019+.10,0.,1.), wings=smoothstep(-.0012-soft_,.0040+soft_,d.x)*(.46+.44*(1.-exp(-max(0.,d.x)/.021)));
  return wings-.50*smoothstep(-.0018-soft_,.0024+soft_,d.z)*(1.-smoothstep(-.0010,.0085,d.y))+.80*s*s*(3.-2.*s);
}
// The surface over us as one sees it from below, where a WAY meets it. Around her the stone glows, and behind that is the night. She is carved thin: light comes through the skin of her wings between the ribs and
// creeps around every edge, and her ribs, her body and her arms stand dark before it. From below the digits light her a little.
float surfaceOver(vec3 way,vec3 x,vec3 y) {
  float t=-stands.z/way.z; vec2 at=stands.xy+way.xy*t, ax=t*(x.xy-way.xy*x.z/way.z), ay=t*(y.xy-way.xy*y.z/way.z);
  float far_=t*length(way), r=length(at-glowsAt), broken=min(fromGlow(at),2.), glow=risen()*(2.35*exp(-broken*broken/.0036)+.46*exp(-broken*r/.0150)+.085*exp(-r*r/.080)), seen=exp(-far_/.62), fades=mix(seen,1.,.5);
  if (abs(at.x) > .5*carvedCovers_.x || at.y < 0. || at.y > carvedCovers_.y) return glow*fades;
  float fine=max(length(ax),length(ay)), e=max(.0011,.5*fine), soft_=.42*fine, body=0., her=0.;
  vec2 lines=unpacked(textureGrad(faceStack,vec3(at/carvedCovers_+vec2(.5,0.),${f(carvedBehind(2))}),ax/carvedCovers_,ay/carvedCovers_).rg);
  if (abs(at.x) < .22 && at.y > .15 && at.y < .90) {
    vec4 d=swimmerOver(at);
    body=smoothstep(-.0008-soft_,.0014+soft_,d.x+clamp(.30*fine-.0017,0.,.015));
    if (body > 0.) {
      float here=formOver(d,soft_), beside=(d.y+.0005)/.0062;
      vec2 lean=vec2(formOver(swimmerOver(at+vec2(e,0.)),soft_)-here,formOver(swimmerOver(at+vec2(0.,e)),soft_)-here)*(.019/e);
      vec4 stone=textureGrad(stoneSkin,at*5.3,ax*5.3,ay*5.3), small_=textureGrad(stoneSkin,at.yx*2.3+.4,ax.yx*2.3,ay.yx*2.3);
      lean/=1.+.35*length(lean);
      vec3 n=normalize(vec3(-lean-.35*(stone.xy-.5)-.18*(small_.xy-.5),1.));
      // Most light comes up to her where the pages under her shine, so it is uneven. Where the wings meet her body less of it finds its way in.
      float falls=max(0.,dot(n,normalize(vec3(lightFrom*.95,.62)))), wave=(storeys.z-far_)/.12;
      her=(1.-.42*exp(-beside*beside))*(.11+2.3*falls*falls)*(.52+stone.z)*(.70+.60*soften(at*7.+3.))*(1.+.5*storeys.w*exp(-wave*wave))*seen*mix(1.,.62,min(1.,risen()));
      float behind=risen()*(1.30*exp(-r*r/.0160)+.42*exp(-r*r/.0700)), rib=smoothstep(-.0016-soft_,.0014+soft_,d.z), skin=smoothstep(.0002,.0040,d.w)*smoothstep(.0030,-.0065,d.y);
      her+=behind*(.60*skin*(1.-.86*rib)*(.80+.5*(stone.z-.5))+.95*exp(-max(0.,d.x)/.0021));
    }
  }
  // Of the lines around her only a breath is seen.
  float line=smoothstep(.235,.200,abs(at.x))*.13*smoothstep(-.002-soft_,.004+soft_,max(lines.y,step(.835,at.y)*lines.x))*seen;
  return mix(glow*fades+line,her,body);
}
// In glass one sees rays. They go out from the light over her past her edges, many and fine, and are bluer and weaker the farther they have come. All places along a WAY see them at the same angle around the lamp.
vec3 raysAlong(vec3 way) {
  vec3 to=normalize(lampOver-stands), aside=normalize(cross(to,vec3(0.,0.,1.))), under=cross(aside,to);
  float turn=atan(dot(way,aside),dot(way,under)*sign(under.z)), slides=dot(stands.xy,vec2(13.,8.)), one=soften(vec2(turn*7.+40.,slides)), two=soften(vec2(turn*19.+80.,slides*1.4+9.)), three=soften(vec2(turn*47.+160.,slides*1.8+17.));
  float long_=length(way), streaks=mix(.75,.22+1.15*one*one+1.25*two*two*two+.95*three*three*three*three,smoothstep(.05,.42,length(cross(way/long_,to)))), ends=min(.80,(way.z > 0. ? (${f(floor)}-stands.z)/max(way.z,1e-4) : -stands.z/min(way.z,-1e-4))*long_), sum=0.;
  vec3 step_=way/long_*ends/8., p=stands+.5*step_;
  ${Array.from({ length:8 }, (_, n) => `sum+=arrives(p)*exp(-${f((n+.5)/8)}*ends/.42-p.z/.125); p+=step_;`).join('\n  ')}
  sum*=ends/8.*streaks*risen();
  return sum*vec3(.120,.305,.770)+sum*sum*vec3(.50,.68,.80);
}
void main() {
  vec2 p=(gl_FragCoord.xy-frame.xy)*frame.z;
  vec3 x=onGlass(look[0])*frame.z, y=onGlass(look[1])*frame.z, way=onGlass(look[0]*p.x+look[1]*p.y-look[2]);
  // The surface cuts the picture where it cuts the lens. This is how many pixels a place is behind that line.
  float deep=(stands.z+way.z*frame.w)/(length(vec2(x.z,y.z))*frame.w+1e-7), within=smoothstep(-.5,.5,deep);
  // Along the line the glass has a thickness: it bends what one sees through it, and its edge catches the light.
  float thick=exp(-max(0.,deep)/34.), side=sin(gl_FragCoord.x*.013+gl_FragCoord.y*.009), open;
  vec3 bent=way; bent.xy*=1.-.34*thick;
  float level=storeysAt(stands,bent,x,y,open)*(1.-.35*thick);
  if (way.z < -.001 && stands.z > 0.) level+=open*surfaceOver(way,x,y);
  // Under the surface the glow of the stone begins again.
  if (storeys.x < 1.) level=mix(even*(1.02+.30*soften(stands.xy*9.+way.xy*3.)),level,storeys.x);
  level+=(1.45*exp(-abs(deep-1.5)/1.6)+.60*exp(-abs(deep-26.-5.*side)/2.2)*(.6+.4*side)+.16*exp(-max(0.,deep)/60.))*exp(-max(0.,-deep)/2.);
  vec3 rays=risen() > 0. ? raysAlong(way) : vec3(0.);
  float shown=max(within,exp(-max(0.,-deep)/2.)*step(deep,0.));
  color=vec4(developed(blueOf(level)+rays+vec3(.0012,.0012,.0050)),1.)*shown;
}`;

/** The pass for a camera in the glass. */
export function createStoreys(gl, programs, tell) {
  const pass = programs.ask(fragment), near = .05;
  /** How deep the camera is, at the least and at the most, where it begins to see. */
  function reaches({ eye, look, focal }) {
    const middle = depthOf(eye)-look[6]*near, aside = near*(800*Math.abs(look[0])+450*Math.abs(look[3]))/focal;
    return [middle-aside, middle+aside];
  }
  return {
    /** Whether a camera sees nothing but the inside. */
    within:camera => Boolean(camera.inGlass) && reaches(camera)[0] > .0004,
    /** Lays the inside over that part of the picture in which the lens is under the surface. PICTURES are the stacks of the writing and of the carved faces, and the skin of the stone. */
    draw(camera, { cleared, wave, kept, dense, golden }, pictures, [width, height]) {
      if (!camera.inGlass || reaches(camera)[1] < -.0004) return;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(pass.program);
      tell.turn(pass, 'look', camera.look);
      tell.numbers(pass, { stands:camera.inGlass, frame:[width/2, height/2, 1600/(camera.focal*width), near], storeys:storeysNow(camera, cleared, wave), even:kept[0], dense, golden });
      tell.pictures(pass, pictures);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
    },
  };
}
/** What the shaders have to know about the glass. */
export const storeysNow = ({ eye }, cleared, wave) => [cleared, depthOf(eye), ...wave];
