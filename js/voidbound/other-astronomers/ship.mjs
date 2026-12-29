// The Stargazer, 1655 metres long, with her lamps, windows and the lit hangar in her side. tools/models/ship.py builds her,
// tools/models/ship_paint.py paints her surfaces.
//
//   const ship = await stargazer({ renderer, sunWay, sunLight, skyLight, groundLight });
//   scene.add(ship.root);
//
// Metres. x runs along the keel from the stern (0) to the bow, y up, z to starboard, where the hangar is: ship.about.mouth says where.
// Her frame is the frame of the scene, because her light is made in it: do not turn or move the root.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture, masterTexture } from './assets.mjs';
import { formatOf } from './light-fineness.mjs';
import { fresnel } from './glass-optics.mjs';
import { gallery } from './ship-gallery.mjs';
import { fittedShip } from './ship-fittings.mjs';
import { shuttleDoor, hallInset } from '../wanderer-fit.mjs';
import { hullShader } from './ship-skin.mjs';
import { lighterForms } from './model-detail.mjs';

export const golden = new T.Color(1, .47, .13);

// The hull and survey pods share sprayed armour. The deck has a finer,
// directional finish that breaks the reflections of the overhead lamps.
const [enamel, satin] = await Promise.all([masterTexture('hull-enamel'), masterTexture('satin-metal')]);
export const painted = code => enamel ? code : '';
export const skylight = painted('attribute float skyAccess; centroid varying float visibleSky;');
export const bakeSky = painted('visibleSky=skyAccess;');

// Convert a filtered tangent-space slope into the frame of the surface.
// The deck, plating and pod all have different UV scales.
const spray = painted(`
  uniform sampler2D coating;
  centroid varying float visibleSky;
  void coat(inout Surface s, vec2 uv, vec3 p, float weight) {
    vec4 layer=texture2D(coating,uv);
    vec3 x=dFdx(p), y=dFdy(p);
    vec2 u=dFdx(uv), v=dFdy(uv);
    vec3 a=cross(y,s.normal), b=cross(s.normal,x);
    vec3 t=a*u.x+b*v.x, w=a*u.y+b*v.y;
    vec2 slopes=layer.rg-vec2(128./255.);
    vec3 tilt=t*slopes.x+w*slopes.y;
    s.normal=normalize(s.normal+weight*.24*tilt*inversesqrt(max(1e-20,max(dot(t,t),dot(w,w)))));
    s.colour*=1.+weight*(layer.a-.53)*.34;
    s.rough=clamp(s.rough+weight*(layer.b-.50)*.32,.07,1.);
  }
`);

/** What everything that flies beside her needs to be lit like her: the star with its hard shadows, the sky above, the golden ground below, and the light that falls out of the hangar. */
export const shipLight = /* glsl */`
  ${fresnel}
  uniform vec3 sunWay, sunLight, skyLight, groundLight;
  uniform highp sampler2DShadow shipShadow;
  uniform mat4 shipFromLight;
  const float PI=3.14159265;
  // No shader compilation while the pods are passing the camera.
  uniform int detail;
  float shipShade(vec3 place, vec3 normal){
    float slope=1.-max(0.,dot(normal,sunWay));
    float bias=max(1.,6144./float(textureSize(shipShadow,0).x));
    vec3 p=(shipFromLight*vec4(place+normal*(.12+.40*slope)*bias,1.)).xyz;
    if(any(greaterThan(abs(p-.5),vec3(.5)))) return 1.;
    if(detail < 2) return texture(shipShadow,p);
    vec2 t=.75/vec2(textureSize(shipShadow,0));
    return .25*(texture(shipShadow,p+vec3(-t.x,-t.y*.4,0.))+texture(shipShadow,p+vec3(t.x*.4,-t.y,0.))+texture(shipShadow,p+vec3(t.x,t.y*.4,0.))+texture(shipShadow,p+vec3(-t.x*.4,t.y,0.)));
  }
  struct Surface { vec3 colour; float rough, metal; vec3 normal; float above, below; vec3 lamps; float open; };
  ${spray}
  vec3 lit(Surface s, vec3 place, vec3 toEye, float sun){
    ${painted('s.open*=mix(1.,visibleSky,.52);')}
    vec3 n=s.normal, h=normalize(sunWay+toEye), f0=mix(vec3(.045),s.colour,s.metal), dull=s.colour*(1.-s.metal);
    float nl=max(0.,dot(n,sunWay)), nv=max(.02,abs(dot(n,toEye))), nh=max(0.,dot(n,h)), a=max(.05,s.rough*s.rough), a2=a*a, d=nh*nh*(a2-1.)+1.;
    float seen=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-4), miss=1.-max(0.,dot(toEye,h)), m2=miss*miss;
    vec3 f=f0+(1.-f0)*m2*m2*miss;
    vec3 light=sunLight*nl*sun*(dull/PI+f*seen*a2/(PI*d*d));
    light+=dull*s.open*(s.above*skyLight+s.below*groundLight+s.lamps);
    // The mirrored surroundings: ground below, sky above, softer the rougher the surface is.
    vec3 r=reflect(-toEye,n);
    float up=smoothstep(-.08-s.rough,.08+s.rough,r.y);
    vec4 k=s.rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
    float e=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;
    vec2 ab=vec2(-1.04,1.04)*e+k.zw;
    vec3 around=mix(groundLight*min(1.,2.*s.below),skyLight*min(1.,2.*s.above),up)+s.lamps*.8;
    return light+around*s.open*(f0*ab.x+ab.y);
  }
`;

const vertexShader = /* glsl */`
  ${skylight}
  attribute vec4 marks, lamps;
  uniform float reach;
  varying vec3 place, side;
  varying vec2 flatPlace;
  // The lamps and baked visibility belong to the part of the hull that
  // covers the pixel. Sampling beyond an edge can turn a seam into a lamp.
  centroid varying vec4 mark, light;
  void main(){
    vec4 at=modelMatrix*vec4(position,1.);
    place=at.xyz; side=normal; flatPlace=uv*reach; mark=marks;
    ${bakeSky}
    light=vec4(12.*lamps.rgb*lamps.rgb*vec3(1.4,1.02,.62),lamps.a);
    gl_Position=projectionMatrix*viewMatrix*at;
  }`;

const reading = /* glsl */`
  varying vec3 place, side;
  varying vec2 flatPlace;
  centroid varying vec4 mark, light;
  ${shipLight}
  uniform float lampPower;
  // Turns a normal of a flat picture to where the picture lies in space.
  vec3 onSurface(vec3 n, vec2 tilt){
    vec3 px=dFdx(place), py=dFdy(place); vec2 u=dFdx(flatPlace), v=dFdy(flatPlace);
    vec3 a=cross(py,n), b=cross(n,px), t=a*u.x+b*v.x, w=a*u.y+b*v.y;
    float k=inversesqrt(max(1e-12,max(dot(t,t),dot(w,w))));
    return normalize(n+k*(t*tilt.x+w*tilt.y));
  }
`;

/** Painted armour, machinery and bronze: a repeating picture, and what each corner knows about wear and light. */
const hardware = /* glsl */`
  uniform sampler2D colour, form, finish;
  uniform float bright, dirty, gunmetal, tarnish;
  uniform vec3 bare;
  void main(){
    vec3 n=normalize(side), toEye=normalize(cameraPosition-place), paint=texture2D(colour,flatPlace).rgb, shape=texture2D(form,flatPlace).rgb, kind=texture2D(finish,flatPlace).rgb;
    // The same pictures again, much smaller, break up what is even from near by.
    vec3 close=vec3(.5); float uneven=.5;
    if (detail>0) {
      close=texture2D(finish,flatPlace.yx*5.3+.37).rgb;
      uneven=texture2D(finish,flatPlace*.23+mark.r).r;
    }
    Surface s;
    s.colour=paint*bright*(.30+1.30*mark.r)*(.80+.9*(uneven-.42))*(.90+.2*close.b);
    // Dark plates are bare gunmetal, light ones painted.
    float gun=gunmetal*smoothstep(.36,.24,mark.r);
    s.colour=mix(s.colour,vec3(.13,.145,.17)*(.6+1.1*dot(paint,vec3(.6))),gun);
    float worn=smoothstep(.55,1.,mark.g)*smoothstep(.36,.62,close.r+.35*(uneven-.5));
    float dirt=mark.b*dirty*smoothstep(.2,.8,uneven+.3*mark.b);
    s.colour=mix(s.colour*(1.-.62*dirt),bare,worn*.75);
    s.rough=clamp(mix(kind.r-.16*gun+.12*dirt+.10*(close.r-.5),.36,worn),.16,1.);
    s.metal=max(max(kind.g*(1.-tarnish),worn*.8),gun*.5);
    s.normal=detail > 0 ? onSurface(n,(shape.xy*2.-1.)*1.15) : n;
    s.above=light.a; s.below=mark.a; s.lamps=light.rgb*lampPower; s.open=shape.b;
    ${painted('coat(s,flatPlace*4.8+.35*mark.r,place,.82+.40*worn);')}
    float sun=dot(n,sunWay) > -.05 ? shipShade(place,n) : 0.;
    gl_FragColor=vec4(lit(s,place,toEye,sun),1.);
  }`;

const deckShader = /* glsl */`
  uniform sampler2D colour, finish, floorLight;
  uniform vec4 hall; // where the first lamp of the ceiling hangs, its height, and the far wall
  float bar(float x, float period, float half_, float soft){ float d=abs(mod(x+.5*period,period)-.5*period)-half_; return 1.-smoothstep(-soft,soft,d); }
  void main(){
    vec3 n=vec3(0.,1.,0.), toEye=normalize(cameraPosition-place);
    vec3 kind=texture2D(finish,flatPlace).rgb, fall=texture2D(floorLight,flatPlace).rgb;
    kind.r*=.72;
    Surface s=Surface(texture2D(colour,flatPlace).rgb,kind.r,kind.g,n,light.a,mark.a,fall*fall*vec3(18.,13.,8.)*lampPower,1.);
    ${painted('coat(s,place.xz*.19,place,.34); n=s.normal; kind.r=s.rough;')}
    vec3 c=lit(s,place,toEye,dot(n,sunWay) > 0. ? shipShade(place,n) : 0.);
    // The lamps under the ceiling lie in the polished floor.
    vec3 r=reflect(-toEye,n); vec2 at=place.xz+r.xz*(hall.y-place.y)/max(.02,r.y);
    float soft=.25+9.*kind.r*kind.r*min(4.,1./max(.1,r.y));
    float glare=bar(at.x-hall.x,12.,3.2,soft)*bar(at.y-hall.z,14.,.45,soft)*min(1.,.9/soft)*step(hall.z-7.,at.y)*step(at.y,hall.w);
    float miss=1.-clamp(toEye.y,0.,1.);
    c+=glare*vec3(1.,.72,.42)*lampPower*9.*(.04+.96*miss*miss*miss*miss*miss);
    // Cool light admitted between the ribs at the bay mouth. Its footprint
    // is fixed to the threshold and the pools merge as the light spreads.
    float inward=max(0.,hall.w+6.-place.z);
    float bays=bar(place.x-hall.x,12.,3.7,1.+.32*inward);
    c+=skyLight*(.28+.72*bays)*exp(-.085*inward)*(.16+.62*pow(miss,5.));
    gl_FragColor=vec4(c,1.);
  }`;

/** Rooms behind the windows. Each pane is a hole in a box with a ceiling lamp, a coloured back wall and now and then somebody. From far away it becomes their mean. */
const glassShader = /* glsl */`
  uniform float glow, paneHigh;
  float chance(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  ${gallery}
  void main(){
    vec3 n=normalize(side), eye=normalize(place-cameraPosition), along=normalize(cross(vec3(0.,1.,0.),n)), up=cross(n,along);
    float u=flatPlace.x, high=paneHigh, v=flatPlace.y*high, wide=4.8;
    if(dot(dFdx(place),along)*dFdx(u) < 0.) along=-along;
    vec3 way=vec3(dot(eye,along),dot(eye,up),max(.05,-dot(eye,n)));
    // Each strip's randomized UV offset selects rooms for the entire pane.
    // A world-height seed used to turn lights off halfway up the glass.
    float room=floor(u/wide), seed=step(0.,n.z)*19., lot=chance(vec2(room,seed)), kind=chance(vec2(room+31.,seed)), size=fwidth(u);
    vec3 local=place-controlRoom;
    if(all(lessThan(abs(local),vec3(28.1,3.3,.06)))) {
      gl_FragColor=vec4(glow*controlLight(local,way,size),1.);
      return;
    }
    // Walks to the walls of the room.
    vec3 from=vec3(mod(u,wide),v,0.), deep=vec3(wide,high+.35,4.2);
    vec3 far=abs(mix(vec3(0.),deep,step(0.,way))-from)/max(abs(way),vec3(.000001));
    float t=min(far.z,min(far.x > 0. ? far.x : 99.,far.y > 0. ? far.y : 99.));
    vec3 hit=from+way*t;
    vec3 warm=mix(vec3(1.,.40,.09),vec3(1.,.60,.26),kind);
    float away=length(hit-vec3(wide*.5,high+.2,2.));
    vec3 room_=warm*(.16+1.1/(1.+away*away*.55));
    if(far.y == t && way.y > 0.) room_+=warm*5.*smoothstep(1.3,1.1,abs(hit.x-wide*.5))*smoothstep(.45,.3,abs(hit.z-2.));
    if(far.z == t){
      float shelf=chance(floor(vec2(hit.x*2.1,hit.y*2.6))+room);
      room_*=.35+.9*shelf*step(.12,fract(hit.y*2.6));
      room_+=vec3(.25,.6,.75)*step(.93,shelf)*.7;
    }
    if(far.y == t && way.y < 0.) room_*=.4;
    // Somebody stands a metre behind the glass.
    if (detail>0) {
      vec2 q=from.xy+way.xy*1.1/way.z-vec2(.8+3.2*lot,0.);
      float body=max(smoothstep(.27,.20,abs(q.x))*smoothstep(1.52,1.45,q.y),smoothstep(.17,.11,length(q-vec2(0.,1.66))));
      room_*=1.-.93*body*step(.80,kind);
    }
    room_=mix(room_,warm*.52,smoothstep(.25,1.4,size));
    float on=mix(step(.24,lot)*(lot < .38 ? .22 : 1.),.72,smoothstep(2.,7.,size))*(.6+.8*chance(vec2(seed,room+7.)));
    // Frames between the panes, as much of them as one pixel sees.
    float edge=abs(fract(u/1.6)-.5)*1.6, pane=clamp((.71-edge)/max(size,.03)+.5,0.,1.); pane=mix(pane,.86,smoothstep(.6,1.6,size));
    // Far away the rows are thinner than a pixel and shine through it all the same.
    vec3 c=glow*room_*on*pane*(1.+2.2*smoothstep(.45,3.,size));
    // These windows look out on space. A grazing return of the local sky
    // veils the room, with a soft solar glint only on the sunlit hull.
    vec3 r=reflect(eye,n), outside=mix(groundLight,skyLight,smoothstep(-.1,.1,r.y));
    float f=mirrored(abs(dot(eye,n)),1.50);
    float sun=pow(clamp(dot(r,sunWay),0.,1.),360.)/(1.+size*size);
    if (sun>.0001 && dot(n,sunWay)>0.) outside+=sunLight*sun*shipShade(place,n);
    c=c*(1.-f)+f*outside*pane+vec3(.004)*(1.-pane);
    gl_FragColor=vec4(c,1.);
  }`;

const lampShader = /* glsl */`
  uniform float glow;
  void main(){
    float facing=abs(dot(normalize(side),normalize(cameraPosition-place)));
    gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.,.68,.36),mark.r)*glow*(.25+1.5*mark.r)*(.55+.45*facing),1.);
  }`;

/** The picture that the star has of her. She does not move, so it is made only once. */
function shadowOf(renderer, meshes, way) {
  const box = new T.Box3(new T.Vector3(150,-90,-125), new T.Vector3(1300,215,125));
  const eye = new T.OrthographicCamera(), middle = box.getCenter(new T.Vector3());
  eye.position.copy(middle).addScaledVector(way,1000); eye.lookAt(middle); eye.updateMatrixWorld();
  const seen = new T.Box3();
  for (let i = 0; i < 8; i++) seen.expandByPoint(new T.Vector3(i&1 ? box.max.x : box.min.x, i&2 ? box.max.y : box.min.y, i&4 ? box.max.z : box.min.z).applyMatrix4(eye.matrixWorldInverse));
  Object.assign(eye,{ left:seen.min.x, right:seen.max.x, bottom:seen.min.y, top:seen.max.y, near:-seen.max.z-5, far:-seen.min.z+5 }); eye.updateProjectionMatrix();
  // Only depth is sampled. A single red channel suffices for the unused colour attachment.
  const { best, capture } = formatOf(renderer);
  const width = Math.min(renderer.capabilities.maxTextureSize, capture ? 8192 : [2048,4096,6144][best]);
  const height = Math.round(width*3/8);
  const target = new T.WebGLRenderTarget(width,height,{ format:T.RedFormat });
  const depth = target.depthTexture = new T.DepthTexture(width,height,T.FloatType);
  depth.compareFunction = T.LessEqualCompare; depth.minFilter = depth.magFilter = T.LinearFilter;
  const stage = new T.Scene(), plain = new T.MeshBasicMaterial({ colorWrite:false, side:T.DoubleSide });
  for (const mesh of meshes) { const copy = new T.Mesh(mesh.geometry,plain); copy.position.copy(mesh.position); copy.scale.copy(mesh.scale); stage.add(copy); }
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target); renderer.clear(); renderer.render(stage,eye); renderer.setRenderTarget(before);
  plain.dispose();
  const matrix = new T.Matrix4().makeTranslation(.5,.5,.5).scale(new T.Vector3(.5,.5,.5)).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
  return { target, depth, matrix };
}

export async function stargazer({ renderer, sunWay = new T.Vector3(.92,.31,-.25), sunLight = golden.clone().multiplyScalar(12.5), skyLight = new T.Color(.022,.068,.185), groundLight = new T.Color(.066,.036,.014), lampPower = 1, clay = false, boarding = false }) {
  const root = new T.Group();
  const tiles = async name => ({ colour:{ value:await picture('ship-'+name+'-colour',{ color:true }) }, form:{ value:await picture('ship-'+name+'-form') }, finish:{ value:await picture('ship-'+name+'-finish') } });
  const [plates,works,bronze,deckColour,deckFinish,deckLight,{ about,sections,skin }] = await Promise.all([
    tiles('plates'), tiles('works'), tiles('bronze'), picture('ship-deck-colour',{ color:true }),
    picture('ship-deck-finish'), picture('ship-deck-light'), fittedShip(formatOf(renderer).best),
  ]);
  const shared = {
    sunWay:{ value:sunWay.clone().normalize() }, sunLight:{ value:sunLight }, skyLight:{ value:skyLight }, groundLight:{ value:groundLight }, lampPower:{ value:lampPower },
    shipShadow:{ value:null }, shipFromLight:{ value:new T.Matrix4() }, detail:{ value:2 },
    coating:{ value:enamel },
  };
  const make = (code, own, more) => new T.ShaderMaterial({ vertexShader, fragmentShader:reading+code, uniforms:{ reach:{ value:1 }, ...shared, ...own }, side:T.DoubleSide, ...more });
  const mouth = { ...about.mouth,face:about.mouth.face-hallInset }, ceiling = mouth.high[1]-1.75;
  const [aft,fore] = shuttleDoor.along, [floor,roof] = shuttleDoor.high;
  const portal = new T.Vector4((aft+fore)/2,(floor+roof)/2,(fore-aft)/2,(roof-floor)/2);
  const surfaces = {
    plates:make(hardware,{ ...plates, tarnish:{ value:0 }, gunmetal:{ value:1 }, bright:{ value:.78 }, dirty:{ value:1 }, bare:{ value:new T.Color(.36,.35,.34) } }),
    works:make(hardware,{ ...works, tarnish:{ value:.3 }, gunmetal:{ value:0 }, bright:{ value:1.1 }, dirty:{ value:.8 }, bare:{ value:new T.Color(.30,.30,.31) } }),
    bronze:make(hardware,{ ...bronze, coating:{ value:satin }, tarnish:{ value:.5 }, gunmetal:{ value:0 }, bright:{ value:1.02 }, dirty:{ value:.9 }, bare:{ value:new T.Color(.86,.56,.25) } }),
    glass:make(glassShader,{ glow:{ value:3.4 }, paneHigh:{ value:2.3 },
      controlRoom:{ value:new T.Vector3(mouth.along[0]+70,12.7,mouth.face-mouth.deep+5.4) } }),
    lamp:make(lampShader,{ glow:{ value:5 } }),
    deck:make(deckShader,{ coating:{ value:satin }, colour:{ value:deckColour }, finish:{ value:deckFinish }, floorLight:{ value:deckLight }, hall:{ value:new T.Vector4(mouth.along[0]+22,ceiling,mouth.face-mouth.deep+14,mouth.face-6) } }),
    skin:make(hullShader(painted),{ ...plates, portal:{ value:portal },
      machinery:works.colour, workForm:works.form, workFinish:works.finish,
      brasswork:bronze.colour, brassForm:bronze.form, brassFinish:bronze.finish }),
  };
  if (clay) for (const name of ['plates','works','bronze','deck']) surfaces[name] = make(`void main(){ vec3 n=normalize(side); gl_FragColor=vec4(lit(Surface(vec3(.4),.6,0.,n,light.a,mark.a,light.rgb*lampPower,1.),place,normalize(cameraPosition-place),shipShade(place,n)),1.); }`,{});
  for (const { part,geometry } of sections) {
    const mesh = new T.Mesh(geometry,surfaces[part.surface]);
    surfaces[part.surface].uniforms.reach.value = part.reach;
    mesh.position.set(...part.middle); mesh.scale.setScalar(part.half); mesh.name = part.surface; root.add(mesh);
    Object.assign(mesh.userData,{ small:part.small, port:part.port });
  }
  // The pressure hull is drawn directly from the flight model, with
  // per-face normals in the shader and no baked visibility channel.
  surfaces.skin.defaultAttributeValues.skyAccess = [1];
  const body = new T.Mesh(skin,surfaces.skin);
  body.name = 'hull';
  root.add(body);
  const format = formatOf(renderer);
  const hull = root.children.filter(mesh => !mesh.userData.small && !mesh.userData.port && /^(plates|works|bronze)$/.test(mesh.name));
  const change = boarding && lighterForms(hull,format,.44,.0012);
  const cast = root.children.filter(mesh => mesh.name !== 'glass' && (format.best || !mesh.userData.small));
  const shadow = shadowOf(renderer,cast,shared.sunWay.value);
  const choose = await change;
  shared.shipShadow.value = shadow.depth; shared.shipFromLight.value.copy(shadow.matrix);
  /** How finely this computer can draw her: 2 with everything, 1 and 0 with simpler paint, 0 also without what is smaller than a hatch. */
  function fine(level) {
    if (level === shared.detail.value) return;
    shared.detail.value = level;
    if (choose) choose(level);
    for (const mesh of root.children) mesh.visible = level > 0 || !mesh.userData.small;
  }
  fine(format.level);
  return { root, about, light:shared, surfaces, fine, format, dispose() { skin.dispose(); shadow.target.dispose(); for (const surface of Object.values(surfaces)) surface.dispose(); } };
}
