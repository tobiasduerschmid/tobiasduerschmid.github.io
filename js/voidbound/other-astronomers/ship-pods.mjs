// The two survey pods, seven metres long: the pod of clip 3, which tools/models/ship_pod.py has packed, lit like the Stargazer beside it.
// Its own frame has x to the right, y ahead to the nose and z up; the root turns that to x right, y up and the nose along -z.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { squeezedModel } from './ship-file.mjs';
import { shipLight, painted, skylight, bakeSky } from './ship.mjs';
import { lighterForms } from './model-detail.mjs';
import { formatOf } from './light-fineness.mjs';
import { surfaceGradient } from './surface-gradient.mjs';
import { shuttleDoor } from '../wanderer-fit.mjs';

const vertexShader = /* glsl */`
  ${skylight}
  varying vec3 place, side, own, ownSide;
  varying vec2 flatPlace;
  void main(){
    vec4 at=modelMatrix*vec4(position,1.);
    place=at.xyz; side=normalize(mat3(modelMatrix)*normal); own=position; ownSide=normal; flatPlace=uv;
    ${bakeSky}
    gl_Position=projectionMatrix*viewMatrix*at;
  }`;
const fragmentShader = /* glsl */`
  varying vec3 place, side, own, ownSide;
  varying vec2 flatPlace;
  ${shipLight}
  ${surfaceGradient}
  uniform sampler2D colour, finish, shine;
  uniform vec4 mouth;       // the middle of the hangar's mouth, and its area
  uniform vec2 aperture;    // half extents of the reflection in the pod
  uniform float power, lampGlow, number;
  uniform highp sampler2DShadow ownShadow;
  uniform mat4 ownFromLight;
  float selfShade(vec3 n){
    if(detail < 1) return 1.;
    vec3 p=(ownFromLight*vec4(place+n*.02,1.)).xyz; float t=.8/float(textureSize(ownShadow,0).x);
    return .25*(texture(ownShadow,p+vec3(-t,-t*.4,0.))+texture(ownShadow,p+vec3(t*.4,-t,0.))+texture(ownShadow,p+vec3(t,t*.4,0.))+texture(ownShadow,p+vec3(-t*.4,t,0.)));
  }
  vec3 relief(vec3 n){
    vec3 px=dFdx(place), py=dFdy(place); float h=texture2D(finish,flatPlace).b; vec2 d=clamp(vec2(dFdx(h),dFdy(h)),-.12,.12)*.032;
    vec3 a=cross(py,n), b=cross(n,px); float det=dot(px,a);
    return fromGradient(n,det,d.x*a+d.y*b);
  }
  float bar(vec2 p, vec2 a, vec2 b){ vec2 d=b-a, q=p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(q); }
  /** Pod 1 has its number in its paint. On the second pod a new number stands on a fresh patch. */
  vec3 stencil(vec3 paint){
    vec2 p=vec2(sign(ownSide.x)*(own.y+2.69),own.z-1.05);
    float patch_=number*step(.7,abs(ownSide.x))*smoothstep(.17,.15,abs(p.x))*smoothstep(.32,.30,abs(p.y));
    float bow_=p.y > .02 ? abs(length((p-vec2(0.,.13))*vec2(1.25,1.))-.115) : 1.;
    if(p.x < -.02 && p.y < .13) bow_=1.;
    float ink=min(bow_,min(bar(p,vec2(.075,.06),vec2(-.085,-.22)),bar(p,vec2(-.085,-.23),vec2(.10,-.23))));
    vec3 fresh=mix(vec3(.05,.05,.055),vec3(.46,.44,.39),smoothstep(.020,.026,ink));
    return mix(paint,fresh,patch_);
  }
  /** Somebody who sits, seen from the front: the seat behind, shoulders, neck and head. P counts from the hips. */
  vec2 figure(vec2 p){
    float head=length((p-vec2(0.,.665))*vec2(1.28,1.))-.125, neck=max(abs(p.x)-.055,abs(p.y-.52)-.08);
    float body=length(vec2(max(0.,abs(p.x)-.13),max(0.,p.y-.36)))-.10-.05*smoothstep(.36,.1,p.y);
    float seat=length(max(abs(p-vec2(0.,.27))-vec2(.17,.50),0.))-.07;
    return vec2(smoothstep(.012,-.012,min(head,min(neck,body))),smoothstep(.012,-.012,seat));
  }
  /** What one sees through a window: a small warm cabin, dim lamps under its roof, the light of the instruments, and those who sit in it. EYE goes into the pod. */
  vec3 cabin(vec3 eye){
    vec3 low=vec3(-1.25,-1.6,.75), high=vec3(1.25,3.1,2.75), t3=(mix(low,high,step(0.,eye))-own)/(abs(eye)+1e-4)/sign(eye+1e-5);
    float t=max(.05,min(t3.x,min(t3.y,t3.z))); vec3 hit=own+eye*t;
    float above=smoothstep(.9,2.7,hit.z), roof=step(2.70,hit.z);
    vec3 light=vec3(1.,.56,.24)*(.06+.30*above)+roof*vec3(1.,.70,.40)*2.4*smoothstep(.16,.10,abs(abs(hit.x)-.62))*step(.35,fract(hit.y*.9));
    vec2 spot=vec2(hit.y+hit.x,hit.z)*vec2(11.,14.), key=floor(spot), bead=abs(fract(spot)-.5);
    float lot=fract(sin(dot(key,vec2(12.99,78.23)))*43758.5), rack=step(.5,fract(sin(floor(spot.x/6.)*37.7)*913.));
    light+=mix(vec3(.95,.45,.14),vec3(.40,.62,.75),step(.98,lot))*step(.86,lot)*rack*step(bead.x,.24)*step(bead.y,.13)*step(1.5,hit.z)*step(hit.z,2.3)*.6;
    // Seats and people stand in planes across the pod, the two in front first.
    for(int i=0;i<2;i++){
      float away=((i==0 ? 2.05 : .6)-own.y)/(abs(eye.y) < .02 ? .02 : eye.y);
      if(away > 0. && away < t+.2){
        vec2 p=(own+eye*away).xz, who=max(figure(vec2(p.x-.52,p.y-1.42)),figure(vec2(p.x+.52,p.y-1.39)));
        // The lamps stand above and behind them, the instruments shine on them from below.
        light=mix(light,vec3(.035,.022,.013),who.y); light=mix(light,vec3(.050,.032,.021)+vec3(.16,.085,.035)*smoothstep(1.7,2.15,p.y),who.x); if(who.x+who.y > .5) break;
      }
    }
    // The console before the front seats hides their knees.
    float desk=(2.55-own.y)/(abs(eye.y) < .02 ? .02 : eye.y); if(desk > 0. && eye.y < 0.){ vec3 p=own+eye*desk; light=mix(light,vec3(.014,.011,.010)+vec3(.9,.42,.13)*.9*step(.72,fract(p.x*3.7+.3*sin(p.x*9.)))*step(abs(p.z-1.52),.02),step(p.z,1.6)); }
    // From the side they are seen in the plane of their seats.
    float across=(sign(eye.x)*-.52-own.x)/(abs(eye.x) < .02 ? .02 : eye.x);
    if(across > 0. && abs(eye.x) > .5){ vec2 p=(own+eye*across).yz; light=mix(light,vec3(.02,.014,.01),max(figure(p-vec2(2.05,1.42)).x,figure(p-vec2(.6,1.39)).x)); }
    return light*lampGlow*.62;
  }
  void main(){
    vec3 n=normalize(side), toEye=normalize(cameraPosition-place); n=relief(n);
    vec3 lamps=texture2D(shine,flatPlace).rgb; lamps=smoothstep(.12,.8,lamps);
    float up=.5+.5*n.y, glass=lamps.r*(1.-lamps.g);
    // Light falls out of the hangar like out of a large window that looks to starboard.
    vec3 way=mouth.xyz-place; float far=dot(way,way), d=sqrt(far); way/=d;
    vec3 hall=vec3(1.,.66,.36)*1.1*mouth.w*max(0.,-way.z+.12)*max(0.,.25+.75*dot(n,way))/(PI*far+mouth.w);
    // The fire of the engines lights the bells and the frame round them.
    vec3 q=vec3(abs(own.x)-.85,own.y+3.55,own.z-1.176); float r=length(q.xz);
    vec3 fire=vec3(.30,.72,1.)*power*2.6*smoothstep(.9,.1,length(q*vec3(1.,.7,1.)))*step(q.y,.55)*(smoothstep(0.,.5,dot(-q.xz/max(r,.01),ownSide.xz))+.25*step(.6,-ownSide.y));
    float burner=smoothstep(.36,.24,r)*step(own.y,-1.6)*step(.5,-ownSide.y);
    Surface s;
    s.colour=stencil(texture2D(colour,flatPlace).rgb);
    vec3 kind=texture2D(finish,flatPlace).rgb;
    s.rough=clamp(kind.r,.14,1.); s.metal=kind.g;
    s.colour=mix(s.colour,vec3(.006,.008,.012),glass); s.rough=mix(s.rough,.07,glass); s.metal*=1.-glass;
    s.normal=n; s.above=up; s.below=1.-up; s.lamps=hall+fire; s.open=mix(.55,1.,smoothstep(.25,.62,kind.b));
    ${painted('coat(s,flatPlace*7.22,place,1.-.95*glass); n=s.normal;')}
    float sun=dot(n,sunWay) > 0. ? shipShade(place,n)*selfShade(n) : 0.;
    vec3 c=lit(s,place,toEye,sun);
    // The bright hall lies mirrored in paint and metal: its opening, and in it the rows of lamps.
    vec3 r_=reflect(-toEye,n);
    if(r_.z < -.02){
      vec2 at=place.xy+r_.xy*(mouth.z-place.z)/r_.z-mouth.xy; float soft=1.5+60.*s.rough*s.rough;
      vec2 clear=1.-smoothstep(vec2(-soft),vec2(soft),abs(at)-aperture);
      float open=clear.x*clear.y, rows=1.+2.2*smoothstep(-.22,.8,at.y/aperture.y)*(.5+.5*cos(at.x*.52))/(1.+.1*soft);
      float miss=1.-max(0.,dot(n,toEye)), m2=miss*miss;
      c+=vec3(1.,.55,.20)*open*rows*1.15*mix(mix(vec3(.05),vec3(1.),m2*m2*miss),s.colour,s.metal)*(1.-.6*s.rough);
    }
    vec3 eye=normalize((vec4(place-cameraPosition,0.)*modelTurn).xyz);
    if(glass > .01) c+=glass*cabin(eye)*(1.-mirrored(abs(dot(n,toEye)),1.50));
    c+=burner*smoothstep(0.,.25,eye.y)*mix(vec3(.10,.45,1.),vec3(.75,.93,1.),smoothstep(.3,.05,r))*(.4+7.*power)*(.35+1.6*texture2D(colour,flatPlace).g);
    c+=lamps.g*vec3(1.,.46,.09)*lampGlow*3.2+lamps.b*vec3(.85,.93,1.)*lampGlow*5.;
    gl_FragColor=vec4(c,1.);
  }`;

// A plume can be narrower than one pixel. With multisampling the pixel
// centre can lie outside a covered triangle, well beyond the nozzle.
// Use a covered sample for interpolation and bound the physical cone.
const fireInputs = /* glsl */`
  centroid varying vec3 own, side, toEye;
  uniform float power;
  float thickness() {
    return clamp(abs(dot(normalize(side),toEye)),0.,1.);
  }
`;
const fireVertex = /* glsl */`
  centroid varying vec3 own, side, toEye;
  void main(){ own=position; vec4 at=modelViewMatrix*vec4(position,1.); side=normalize(normalMatrix*normal); toEye=normalize(-at.xyz); gl_Position=projectionMatrix*at; }`;
/** The plume: thin gas in a vacuum, seen only where one looks through much of it, and gone after a few metres. */
const plumeFragment = /* glsl */`
  ${fireInputs}
  void main(){
    float along=clamp(-own.y,0.,1.), through=thickness();
    float fade=pow(1.-along,2.6), body=through*through*(.35+.65*through);
    float knots=1.+.35*cos(along*22.)*exp(-3.*along);
    gl_FragColor=vec4(mix(vec3(.55,.82,1.),vec3(.10,.38,1.),smoothstep(0.,.35,along))*body*fade*knots*power*.85,1.);
  }`;

function fires({ engines, engine_radius }) {
  const uniforms = { power:{ value:1 } }, group = new T.Group();
  const gas = new T.ShaderMaterial({ vertexShader:fireVertex, fragmentShader:plumeFragment, uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending });
  const cones = [[.40,.10,1],[.24,.03,.72]].map(([wide,tip,long]) => new T.CylinderGeometry(wide*engine_radius/.46,tip,long,40,24,true).translate(0,-.5*long,0));
  for (const [x,,z] of engines) for (const cone of cones) { const plume = new T.Mesh(cone,gas); plume.position.set(x,-3.05,z); plume.renderOrder = 20; group.add(plume); }
  return { group, set(power) { uniforms.power.value = power; for (const plume of group.children) plume.scale.set(1,1.2+2.8*power,1); } };
}

/** Four small thrusters in the blocks on the shoulders. They push for a moment when the pod turns or brakes. */
function jets() {
  const strength = [0,1,2,3].map(() => ({ value:0 })), group = new T.Group(), cone = new T.CylinderGeometry(.045,.30,1,20,8,true).translate(0,-.5,0);
  [[-1.70,1.34,2.34],[1.70,1.34,2.34],[-1.70,-1.84,2.34],[1.70,-1.84,2.34]].forEach(([x,y,z],i) => {
    const puff = new T.Mesh(cone,new T.ShaderMaterial({ vertexShader:fireVertex, transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ power:strength[i] }, fragmentShader:`
      ${fireInputs}
      void main(){ float t=thickness(), a=clamp(-own.y,0.,1.); gl_FragColor=vec4(vec3(.62,.80,1.)*power*t*t*exp(-3.2*a)*(1.-a)*1.3,1.); }` }));
    puff.position.set(x,y,z); puff.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),new T.Vector3(x*.6,1,.85).normalize()); puff.scale.set(1,2.4,1); puff.renderOrder = 20; group.add(puff);
  });
  return { group, set(values) { values.forEach((v,i) => { strength[i].value = v; group.children[i].visible = v > .002; }); } };
}

/** Makes the pods for a scene that is lit by a SHIP, see stargazer(). */
export async function surveyPods(ship, count = 2) {
  const [{ about:{ places, meshes:[size] }, parts:[source] }, colour, finish, shine] = await Promise.all([squeezedModel('ship-pod'),picture('ship-pod-colour',{ color:true }),picture('ship-pod-finish'),picture('ship-pod-shine')]);
  // A second take can reopen the same cached master. Keep its units intact.
  const pod = source.userData.master ? source.clone() : source;
  // The file counts from the middle of the pod in halves of its length. Its shaders want metres.
  const small = pod.getAttribute('position'), metres = new Float32Array(small.count*3);
  for (let i = 0; i < metres.length; i++) metres[i] = small.getComponent(Math.floor(i/3),i%3)*size.half+size.middle[i%3];
  pod.setAttribute('position',new T.BufferAttribute(metres,3)).computeBoundingSphere();
  const { along, high, face } = shuttleDoor;
  const aperture = new T.Vector2(along[1]-along[0],high[1]-high[0]).multiplyScalar(.5);
  const middle = new T.Vector4(.5*(along[0]+along[1]),.5*(high[0]+high[1]),face,4*aperture.x*aperture.y);
  const plain = new T.MeshBasicMaterial({ colorWrite:false, side:T.DoubleSide }), stage = new T.Scene(), copy = new T.Mesh(pod,plain), light = new T.OrthographicCamera(-4.6,4.6,4.6,-4.6,1,21), half = new T.Matrix4().makeTranslation(.5,.5,.5).scale(new T.Vector3(.5,.5,.5));
  copy.matrixAutoUpdate = false; stage.add(copy);
  const hulls = [];
  const pods = Array.from({ length:count },(_, number) => {
    const target = new T.WebGLRenderTarget(1,1,{ format:T.RedFormat });
    const depth = target.depthTexture = new T.DepthTexture(1,1,T.FloatType);
    depth.compareFunction = T.LessEqualCompare; depth.minFilter = depth.magFilter = T.LinearFilter;
    const uniforms = { ...ship.light, colour:{ value:colour }, finish:{ value:finish }, shine:{ value:shine }, mouth:{ value:middle }, aperture:{ value:aperture }, power:{ value:1 }, lampGlow:{ value:1.6 }, number:{ value:number },
      // A shadow sampler must have a complete depth attachment even on a
      // frame where the branch that reads it is skipped.
      ownShadow:{ value:ship.light.shipShadow.value }, ownFromLight:{ value:new T.Matrix4() }, modelTurn:{ value:new T.Matrix4() } };
    const hull = new T.Mesh(pod,new T.ShaderMaterial({ vertexShader, fragmentShader:'uniform mat4 modelTurn;\n'+fragmentShader, uniforms, side:T.DoubleSide })), fire = fires(places), jet = jets(), root = new T.Group(), frame = new T.Group();
    hulls.push(hull);
    frame.rotation.x = -Math.PI/2; frame.position.y = -1.6; frame.add(hull,fire.group,jet.group); root.add(frame);
    return {
      root,
      /** POWER of the main engines and PUFFS of the four thrusters, from 0 to 1. */
      burn(power, puffs) { uniforms.power.value = power; fire.set(power); jet.set(puffs); },
      /** Looks at the pod as the star does. To be called when it stands where it will be drawn. */
      shadow(renderer, view) {
        choose(ship.light.detail.value);
        root.updateMatrixWorld(true); uniforms.modelTurn.value.copy(hull.matrixWorld).setPosition(0,0,0);
        if (!ship.light.detail.value || !view.intersectsObject(hull)) return;
        const width = formatOf(renderer).capture ? 2048 : ship.light.detail.value === 2 ? 1024 : 512;
        target.setSize(width,width);
        copy.matrix.copy(hull.matrixWorld); copy.matrixWorldNeedsUpdate = true;
        light.position.copy(root.position).addScaledVector(ship.light.sunWay.value,11); light.lookAt(root.position); light.updateMatrixWorld();
        const before = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.clear(); renderer.render(stage,light); renderer.setRenderTarget(before);
        uniforms.ownShadow.value = depth;
        uniforms.ownFromLight.value.copy(half).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
      },
      dispose() { target.dispose(); hull.material.dispose(); plain.dispose(); },
    };
  });
  const choose = await lighterForms(hulls,ship.format,.50,.0019);
  return pods;
}
