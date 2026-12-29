// The sails, second version: one great three-cornered sheet of leaf metal, more than ten times as wide as its ship is long and a few atoms thick.
// Light presses it into a single soft curve away from the star. Many fine lines hold it, three at the tips and the others along its sides, and the
// wrinkles run to them. The metal mirrors the star in gold and lets blue light and the night behind it through.
//
//   createSails({ poses, star, starLight, sky, round, deep, hull });   poses: [{ at, out, turn, wide, seed }]
//   holds                                                             where the lines hold it, [x, y, z] for a sail with the radius 1
import * as T from '/three/three.module.js';
import { turned } from './departure-sail.mjs';

const SIDES = 3, EACH = 9, BULGE = .17, HOLLOW = .085;
const edgeAt = part => .5/Math.cos(part*Math.PI*2/SIDES)*(1 - HOLLOW*(1 - 4*part*part));
/** Tips first, then the places along the sides. */
export const holds = [...Array(SIDES).keys()].flatMap(side => [...Array(EACH).keys()].map(i => {
  const a0 = side/SIDES*Math.PI*2, a1 = a0 + Math.PI*2/SIDES, t = i/EACH, x = Math.cos(a0)*(1 - t) + Math.cos(a1)*t, z = Math.sin(a0)*(1 - t) + Math.sin(a1)*t;
  const a = Math.atan2(z, x), part = ((a/(Math.PI*2)*SIDES + SIDES) % 1 + 1) % 1 - .5, e = i ? edgeAt(part) : 1;
  return { at:[e*Math.cos(a), i ? BULGE*(1 - e*e) : 0, e*Math.sin(a)], tip:!i };
})).sort((a, b) => b.tip - a.tip);

const shape = /* glsl */`
  const float TAU=6.2831853, SIDES=${SIDES}.0, EACH=${EACH}.0;
  float edgeAt(float part){ return .5/cos(part*TAU/SIDES)*(1.-${HOLLOW}*(1.-4.*part*part)); }
  float height(vec2 p){ return ${BULGE}*(1.-dot(p,p)); }`;

const vertexShader = /* glsl */`
  in float own; out vec2 at; out vec3 world, wide, deep, up; out float seed;
  ${shape}
  void main(){
    float a=position.y*TAU, e=edgeAt(fract(min(position.y,.999999)*SIDES)-.5), r=e*position.x; vec2 p=r*vec2(cos(a),sin(a));
    mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(p.x,height(p),p.y,1.);
    at=p; world=w.xyz; seed=own; wide=normalize(m[0].xyz); up=normalize(m[1].xyz); deep=normalize(m[2].xyz);
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  in vec2 at; in vec3 world, wide, deep, up; in float seed; out vec4 color;
  uniform vec3 star, starLight, hullA, hullB; uniform float starFar, hullWide, PANES, glows, hidesMost; uniform samplerCube sky;
  ${shape}
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
  float thread(float d,float w,float px){ float h=max(w,px*.5); return (1.-smoothstep(h-px*.5,h+px*.5,abs(d)))*min(1.,w/(px*.5)); }
  float seen(float waves,float px){ return 1.-smoothstep(.35,1.5,waves*px); }
  // Folds that run to the place HOLD, and how steep they are across: they are deepest where the line pulls.
  vec2 folds(vec2 hold,vec2 inwards,float count,float reach,float px){
    vec2 q=at-hold; float l=max(length(q),1e-4); vec2 along=q/l, across=vec2(-along.y,along.x);
    float fan=atan(across.x*0.+dot(q,vec2(-inwards.y,inwards.x)),dot(q,inwards)), wander=2.6*n2(vec2(fan*3.+hold.x*7.,l/reach*2.)+seed*7.);
    float wave=cos(fan*count+wander)*seen(count/l,px)+.6*cos(fan*count*2.3+2.*wander)*seen(count*2.3/l,px);
    return across*wave*exp(-l/reach)*smoothstep(0.,.05*reach,l);
  }
  void main(){
    float r=length(at), px=max(length(dFdx(at)),length(dFdy(at))), a=atan(at.y,at.x); a=a<0.?a+TAU:a;
    float g=a/TAU*SIDES, gore=floor(g), part=g-gore-.5, e=edgeAt(part), rim=(e-r)*.9;
    vec2 A=vec2(cos(gore/SIDES*TAU),sin(gore/SIDES*TAU)), B=vec2(cos((gore+1.)/SIDES*TAU),sin((gore+1.)/SIDES*TAU));
    // The slope of the great curve, then the folds towards the tips and towards the nearest line at the side.
    vec2 fold=vec2(0.), curve=-${(2*BULGE).toFixed(3)}*at, side=normalize(B-A), outward=vec2(side.y,-side.x);
    float t=clamp(dot(at-A,side)/length(B-A),0.,1.), near_=clamp(floor(t*EACH+.5),1.,EACH-1.)/EACH;
    vec2 chord=mix(A,B,near_); float ha=atan(chord.y,chord.x), hp=near_-.5;
    vec2 hold=normalize(chord)*edgeAt(atan(tan(TAU/6.)*2.*hp)/TAU*SIDES);
    fold+=folds(part<0.?A:B,part<0.?-A:-B,46.,.62,px)*.12;
    fold+=folds(hold,-outward,11.,.17,px)*.12*(1.-smoothstep(.22,.5,abs(t-near_)*EACH));
    // Long soft swells over the whole sheet, and wrinkles as fine as hair.
    vec2 sw=at*mat2(.8,.6,-.6,.8); fold+=.040*vec2(cos(sw.x*9.+3.*n2(at*2.+seed*3.)),cos(sw.y*7.+3.*n2(at*2.3+seed*5.+4.)));
    float hair=n2(vec2(dot(at,A-B)*52.,dot(at,A+B)*7.)+seed*30.)-.5; fold+=(A-B)*.022*hair*seen(52.,px); vec2 slope=curve+fold;
    vec3 n=normalize(up-wide*slope.x-deep*slope.y), smooth_=normalize(up+${(2*BULGE).toFixed(3)}*(wide*at.x+deep*at.y));
    vec3 toStar=star-world; float d2=dot(toStar,toStar); vec3 L=toStar*inversesqrt(d2), V=normalize(cameraPosition-world);
    float facing=dot(V,n); bool lit=dot(V,smooth_)<0.; float open=abs(facing), graze=pow(1.-min(open,1.),4.);
    vec3 light=starLight*min(starFar*starFar/d2,1.7)*max(dot(-L,n),0.);
    // The ship stands in the light of its own sail.
    if(hullWide>0.){ vec3 u=hullB-hullA, w0=world-hullA; float b=dot(L,u), c=dot(u,u), d=dot(L,w0), f=dot(u,w0), tc=clamp((f-b*d)/max(c-b*b,1e-4),0.,1.);
      float to=dot(hullA+u*tc-world,L), dist=length(world+L*to-hullA-u*tc), soft=hullWide+.05*max(to,0.); light*=1.-.62*step(0.,to)*(hullWide/soft)*(1.-smoothstep(hullWide*.4,soft,dist)); }
    const vec3 gold=vec3(1.,.56,.17), blue=vec3(.012,.20,.72), pale=vec3(.16,.62,1.);
    vec3 mirror=reflect(-V,lit?-n:n), sum; float hides, tone=.94+.12*hash(floor((1.+2.*vec2(at.x,dot(at,vec2(-.5,.866))))/3.*PANES)+seed*40.);
    if(lit){
      float m=max(dot(mirror,L),0.);
      sum=gold*light*(.02+.07*m*m+.5*pow(m,7.)+1.1*pow(m,40.))*tone+textureLod(sky,mirror,1.).rgb*mix(vec3(1.,.74,.42),vec3(1.),graze)*1.3;
      hides=mix(.8,.96,graze);
    } else {
      // Against the light. The more straight the light goes through towards us, the more of it arrives, so the curve of the sheet shows as a slow change
      // from deep blue to bright, and every fold gathers a line of light beside its line of shade.
      float m=max(dot(V,-L),0.); vec2 slant=vec2(dot(wide,L),dot(deep,L)); slant=slant/(length(slant)+.15)+vec2(.35,.2);
      float relief=exp(clamp(dot(fold,slant)*8.,-1.6,1.5)), through=max(dot(normalize(-L+smooth_*1.1),V),0.), body=pow(through,9.);
      sum=light*tone*glows*relief*(blue*(.012+.13*body)+pale*(.085*pow(through,42.)+.05*pow(m,90.)))+textureLod(sky,mirror,1.).rgb*(.07+.85*graze)*vec3(.8,.92,1.15);
      hides=mix(hidesMost,.95,graze);
    }
    // Hair-thin seams, and the cable in the edge that catches the light.
    vec3 net=fract((1.+2.*vec3(at.x,dot(at,vec2(-.5,.8660254)),dot(at,vec2(-.5,-.8660254))))/3.*PANES); vec3 to=min(net,1.-net)*1.5/PANES;
    float seams=max(max(thread(to.x,.00018,px),thread(to.y,.00018,px)),thread(to.z,.00018,px)), cable=thread(rim,.0016,px);
    vec3 bronze=vec3(1.,.60,.27)*starLight*(lit?.40:.12+.30*pow(max(dot(V,-L),0.),8.));
    sum=mix(sum,bronze*.45,seams*.12); hides=max(hides,seams*.1);
    sum=mix(sum,bronze*1.7,cable); hides=max(hides,cable);
    color=vec4(sum,hides);
  }`;

function sheet(round, deep) {
  const places = [], order = [], each = round/SIDES;
  for (let g = 0; g < SIDES; g++) for (let i = 0; i <= each; i++) for (let k = 0; k <= deep; k++) places.push(Math.max(k/deep, .0005), (g + Math.min(.99999, Math.max(.00001, i/each)))/SIDES, 0);
  for (let g = 0; g < SIDES; g++) for (let i = 0; i < each; i++) for (let k = 0; k < deep; k++) {
    const p = g*(each + 1)*(deep + 1) + i*(deep + 1) + k, q = p + deep + 1;
    order.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  geometry.setIndex(order);
  return geometry;
}

export function createSails({ poses, star, starLight, sky, round = 96, deep = 12, hull, panes = 24, glows = 1, hides = .42 }) {
  const geometry = sheet(round, deep);
  geometry.setAttribute('own', new T.InstancedBufferAttribute(new Float32Array(poses.map(({ seed }) => seed)), 1));
  const material = new T.ShaderMaterial({
    glslVersion:T.GLSL3, vertexShader, fragmentShader, side:T.DoubleSide, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ star:{ value:star }, starFar:{ value:star.length() }, starLight:{ value:starLight }, sky:{ value:sky }, PANES:{ value:panes }, glows:{ value:glows }, hidesMost:{ value:hides },
      hullA:{ value:hull?.[0] ?? new T.Vector3() }, hullB:{ value:hull?.[1] ?? new T.Vector3() }, hullWide:{ value:hull ? 7.5 : 0 } },
  });
  const mesh = new T.InstancedMesh(geometry, material, poses.length), m = new T.Matrix4();
  poses.forEach(({ at, out, turn, wide }, i) => mesh.setMatrixAt(i, m.compose(at, turned(out, turn), new T.Vector3(wide, wide, wide))));
  mesh.frustumCulled = false;
  return mesh;
}

/** Sails so far away that they are points: gold where one sees the side that faces the star, blue where one sees the back, and short bright lines where one sees them from their edge. */
export function createGlints({ places, star, wide, size, strength = 1 }) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.setAttribute('home', new T.InstancedBufferAttribute(new Float32Array(places.flatMap(p => p.toArray())), 3));
  geometry.instanceCount = places.length;
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    glslVersion:T.GLSL3, side:T.DoubleSide, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ star:{ value:star }, wide:{ value:wide }, size:{ value:size }, strength:{ value:strength }, shellFar:{ value:1 } },
    vertexShader:`in vec3 home; uniform vec3 star; uniform vec2 size; uniform float wide, strength, shellFar; out vec2 at; out vec4 tint;
      void main(){
        vec3 n=normalize(home-star), V=normalize(cameraPosition-home); float back=dot(n,V), near=length(home-star)/shellFar;
        vec4 c=projectionMatrix*viewMatrix*vec4(home,1.), d=projectionMatrix*viewMatrix*vec4(home+n*wide*20.,1.);
        vec2 way=(d.xy/d.w-c.xy/c.w)*size; way=length(way)>1e-5?normalize(way):vec2(0.,1.);
        float px=.36*wide*projectionMatrix[1][1]*size.y/c.w, a=max(px,2.1), b=max(px*abs(back),.85), full=min(1.,px*px/(a*b)+.45);
        float golden=1.-smoothstep(-.10,.34,back);
        // The nearer to the star, the stronger its light.
        float power=strength*clamp(5./(near*near),.8,2.6);
        tint=vec4(mix(vec3(.10,.38,.85)*.8,vec3(1.,.48,.11)*(1.5+2.2*exp(-back*back*18.)),golden)*power*full,full*mix(.55,.8,golden));
        at=position.xy; vec2 on=vec2(-way.y,way.x)*position.x*(a+.7)+way*position.y*(b+.7);
        c.xy+=2.*on/size*c.w; gl_Position=c;
      }`,
    fragmentShader:`in vec2 at; in vec4 tint; out vec4 color; void main(){ float k=max(0.,1.-dot(at,at)); color=tint*min(1.,k*1.6); }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
