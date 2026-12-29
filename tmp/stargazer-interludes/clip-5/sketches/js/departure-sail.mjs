// The sails of the Listeners' ships: three-cornered sheets of leaf metal, a few atoms thick, like the mirrors in the shell of their star,
// in a net of threads that divides them into panes. Metal so thin mirrors the star in gold and lets only sea-blue light through, as gold leaf does.
// So the side that looks at the star is gold, and the side that looks away is blue: one sees at once which way each ship flies.
//
//   const sails = createSails({ poses, star, starLight, sky, hull });   poses: [{ at, out, turn, wide, seed }], out: away from the star
import * as T from '/three/three.module.js';

export const GORES = 3, HUB = .0;
const shape = /* glsl */`
  const float TAU=6.2831853, GORES=${GORES}.0, HUB=${HUB.toFixed(3)};
  // Three straight sides, drawn in a little between the tips by the pull of the cable. PART runs from -.5 to .5 between two tips.
  float edgeAt(float part){ return .5/cos(part*TAU/GORES)*(1.-.075*(1.-4.*part*part)); }
  // Light presses the sheet out between its three spars, very little. Threads hold the tips back.
  float height(float s,float part,float seed){
    float free=1.-4.*part*part;
    return .011*free*sin(3.14159*pow(s,.8))*(1.+.25*sin(seed*9.+part*5.)) - .018*s*s + .003*sin(s*7.)*s;
  }`;

const vertexShader = /* glsl */`
  in vec4 own; out vec2 at; out vec3 world, axis, wide, deep; out float seed;
  ${shape}
  vec3 place(vec2 polar){
    float g=polar.y*GORES, part=fract(g)-.5, e=edgeAt(part), r=mix(HUB,e,polar.x), a=polar.y*TAU;
    return vec3(r*cos(a),height(polar.x,part,own.x+floor(g)*.37),r*sin(a));
  }
  void main(){
    vec2 q=vec2(max(position.x,.001),position.y); seed=own.x;
    vec3 p=place(q); float a=q.y*TAU;
    mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(p,1.);
    at=p.xz; world=w.xyz;
    // The slope of the gore, taken from three places of the same sheet.
    float d=.004; vec2 slant=vec2(max(q.x,.03),q.y); p=place(slant);
    vec3 inwards=place(vec2(slant.x-d,q.y)), outwards=place(vec2(min(slant.x+d,1.),q.y));
    vec2 ring=vec2(slant.x,q.y-d*.08); if(floor(ring.y*GORES)!=floor(q.y*GORES)) ring.y=q.y+d*.08;
    vec3 beside=place(ring);
    vec3 n=normalize(cross(outwards-inwards,(ring.y<q.y?p-beside:beside-p))); if(n.y<0.) n=-n;
    mat3 turn=mat3(m); axis=normalize(turn*n); wide=normalize(turn[0]); deep=normalize(turn[2]);
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  in vec2 at; in vec3 world, axis, wide, deep; in float seed; out vec4 color;
  uniform vec3 star, starLight, hullA, hullB; uniform float starFar, through, hullWide, strength; uniform samplerCube sky;
  ${shape}
  uniform float PANES;
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
  // A thread of the width W at the distance D, never narrower than a pixel but then fainter.
  float thread(float d,float w,float px){ float h=max(w,px*.5); return (1.-smoothstep(h-px*.5,h+px*.5,abs(d)))*min(1.,w/(px*.5)); }
  void main(){
    float r=length(at), px=max(length(dFdx(at)),length(dFdy(at))), a=atan(at.y,at.x); a=a<0.?a+TAU:a;
    float g=a/TAU*GORES, gore=floor(g), part=g-gore-.5, e=edgeAt(part);
    vec2 way=at/max(r,1e-4), side=vec2(-way.y,way.x);
    // How much of each of the three tips a place has. They count the rows of panes along the three sides.
    vec2 A=vec2(cos(gore/GORES*TAU),sin(gore/GORES*TAU)), B=vec2(cos((gore+1.)/GORES*TAU),sin((gore+1.)/GORES*TAU));
    float full=.5/cos(part*TAU/GORES)/e; vec2 q=at*full;
    const vec2 T0=vec2(1.,0.), T1=vec2(-.5,.8660254), T2=vec2(-.5,-.8660254);
    vec3 net=(1.+2.*vec3(dot(q,T0),dot(q,T1),dot(q,T2)))/3.*PANES, cell=floor(net), inside=net-cell; bool top=inside.x+inside.y+inside.z>1.5;
    vec3 id=vec3(cell.xy,float(top)+seed*53.);
    float own=hash(id.xy+id.z*3.1), own2=hash(id.yx*1.7+id.z*5.3+9.), own3=hash(id.xy*2.3+id.z+31.);
    // How near the three sides of this pane are, as parts of its height.
    vec3 to=top?1.-inside:inside;
    float far=smoothstep(.006,.05,px);
    // Each pane lies a little differently and bellies between its threads.
    vec2 gA=T0, gB=T1, gC=T2; if(top){ gA=-gA; gB=-gB; gC=-gC; }
    vec2 belly=(gA*to.y*to.z+gB*to.x*to.z+gC*to.x*to.y);
    vec2 slope=(1.-.55*far)*(vec2(own-.5,own2-.5)*.050)+belly*.10*(1.-far);
    // Creases run in from the tips, where the pull is.
    float left=part<0.?0.:1.; vec2 tip=left<.5?A:B, qt=at-tip; float l=length(qt);
    vec2 along=qt/max(l,1e-4), across=vec2(-along.y,along.x); float fan=atan(dot(vec2(-tip.y,tip.x),qt),-dot(tip,qt));
    float pull=exp(-l*3.4), f1=fan*38.+3.*n2(vec2(fan*9.,l*3.)+seed*9.), f2=fan*97.+4.*n2(vec2(fan*21.,l*5.)+seed*5.);
    float clear1=1.-smoothstep(.25,1.4,38.*px/max(l,.02)), clear2=1.-smoothstep(.25,1.4,97.*px/max(l,.02));
    slope+=across*pull*(.060*cos(f1)*clear1+.040*cos(f2)*clear2);
    // Finer ones hang between the threads, each pane pulled in a way of its own.
    vec2 pulls=own3<.33?T0:own3<.66?T1:T2; float x=dot(at,vec2(-pulls.y,pulls.x)), y=dot(at,pulls), c3=1.-smoothstep(.2,1.2,210.*px);
    float soft=min(to.x,min(to.y,to.z)), wrinkle=x*210.+6.*n2(vec2(x*26.,y*6.)+own*40.);
    slope+=vec2(-pulls.y,pulls.x)*.030*cos(wrinkle)*c3*(.25+.75*n2(vec2(x*18.,y*5.)+own*90.))*smoothstep(0.,.12,soft);
    vec3 n=normalize(axis-wide*slope.x-deep*slope.y);
    vec3 toStar=star-world; float d2=dot(toStar,toStar); vec3 L=toStar*inversesqrt(d2), V=normalize(cameraPosition-world);
    float facing=dot(V,n); bool lit=facing<0.; float flash=pow(hash(vec2(seed*91.,3.)),14.)*3.; float open=abs(facing), graze=pow(1.-open,4.);
    vec3 light=starLight*min(starFar*starFar/d2,1.7)*max(dot(-L,axis),0.);
    // What stands between this place and the star: the ship itself.
    float shade=1.;
    if(hullWide>0.){ vec3 u=hullB-hullA, w0=world-hullA; float b=dot(L,u), c=dot(u,u), d=dot(L,w0), f=dot(u,w0), k=c-b*b, tc=clamp((f-b*d)/max(k,1e-4)*1.,0.,1.);
      float along_=dot(hullA+u*tc-world,L); float dist=length(world+L*along_-hullA-u*tc); shade=1.-.75*step(0.,along_)*(1.-smoothstep(hullWide*.55,hullWide+.055*along_,dist)); }
    light*=shade;
    const vec3 gold=vec3(1.,.56,.17), blue=vec3(.02,.36,.86), pale=vec3(.17,.66,1.);
    vec3 mirror=reflect(-V,lit?-n:n);
    vec3 sum; float hides;
    if(lit){
      // The star is a disc, and the sheet is never quite even: its picture is drawn out over many panes.
      float m=max(dot(mirror,L),0.);
      float even=max(dot(-n,L),0.), pane=.55+1.0*own3*own3;
      sum=gold*light*(.010*even*pane+(.065*pow(m,2.)+.42*pow(m,7.))*pane+1.1*pow(m,40.)+9.*pow(m,300.)) + textureLod(sky,mirror,1.).rgb*mix(vec3(1.,.74,.42),vec3(1.),graze)*1.5;
      // A few of the far ones are just turned so that they throw the light to us.
      sum+=gold*light*flash*far*.45;
      hides=mix(.74,.94,graze);
    } else {
      // Seen against the light. A pane shines through more the more it turns towards us, and the bright place wanders over the sheet with its bend.
      float m=max(dot(V,-L),0.), thin=.35+1.3*own*own+.5*own2;
      vec3 bent=normalize(-L+n*.9); float glow=pow(max(dot(V,bent),0.),9.);
      float relief=clamp(1.+7.*dot(slope,vec2(dot(wide,L),dot(deep,L)))+5.*(slope.x*.6+slope.y*.8),.15,2.8);
      sum=light*thin*relief*(blue*(.007+.075*glow)+pale*(.030*pow(m,24.)+.036*pow(glow,4.))) + textureLod(sky,mirror,1.).rgb*(.12+.8*graze)*vec3(.8,.92,1.15);
      hides=mix(.46,.92,graze);
    }
    // Threads: six spars to the tips, thin threads round every pane, and the cable in the edge.
    float spoke=(.5-abs(part))*TAU/GORES*r, spokes=thread(spoke,.0008,px)*.7, high=1.5/PANES;
    float seams=max(max(thread(to.x*high,.00050,px),thread(to.y*high,.00050,px)),thread(to.z*high,.00050,px));
    float cable=thread((e-r)*.95,.0026,px), metal=cable, fine_=max(seams,spokes);
    vec3 bronze=vec3(1.,.60,.27)*light*(lit?.40:.11+.40*pow(max(dot(V,-L),0.),8.));
    fine_*=lit?.8:.5; sum=mix(sum,bronze*.8,fine_); hides=max(hides,fine_);
    sum=mix(sum,bronze*1.5,metal); hides=max(hides,metal);
    color=vec4(sum*strength,mix(hides,1.,through>0.?through:0.));
  }`.replace('across_(tip)', 'vec2(-tip.y,tip.x)');

/** ROUND corners round the sail and DEEP from its middle to its edge. */
function sheet(round, deep) {
  const places = [], order = [];
  // The corners at both sides of a spoke belong to two gores, so each gore is a piece of its own.
  const each = round/GORES;
  for (let g = 0; g < GORES; g++) for (let i = 0; i <= each; i++) for (let k = 0; k <= deep; k++) places.push(k/deep, (g + Math.min(.9999, Math.max(.0001, i/each)))/GORES, 0);
  for (let g = 0; g < GORES; g++) for (let i = 0; i < each; i++) for (let k = 0; k < deep; k++) {
    const p = g*(each + 1)*(deep + 1) + i*(deep + 1) + k, q = p + deep + 1;
    order.push(p, q, p + 1, p + 1, q, q + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  geometry.setIndex(order);
  return geometry;
}

const up = new T.Vector3(0, 1, 0);
/** Turns the axis +y of a ship to OUT, and then the ship round it. */
export const turned = (out, turn = 0) => new T.Quaternion().setFromUnitVectors(up, out).multiply(new T.Quaternion().setFromAxisAngle(up, turn));

export function createSails({ poses, star, starLight, sky, round = 72, deep = 6, hull, strength = 1, panes = 14 }) {
  const geometry = sheet(round, deep), own = new Float32Array(poses.length*4);
  poses.forEach(({ seed }, i) => own.set([seed, 0, 0, 0], i*4));
  geometry.setAttribute('own', new T.InstancedBufferAttribute(own, 4));
  const material = new T.ShaderMaterial({
    glslVersion:T.GLSL3, vertexShader, fragmentShader, side:T.DoubleSide, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ star:{ value:star }, starFar:{ value:star.length() }, starLight:{ value:starLight }, sky:{ value:sky }, through:{ value:0 }, strength:{ value:strength }, PANES:{ value:panes },
      hullA:{ value:hull?.[0] ?? new T.Vector3() }, hullB:{ value:hull?.[1] ?? new T.Vector3() }, hullWide:{ value:hull ? 6.5 : 0 } },
  });
  const mesh = new T.InstancedMesh(geometry, material, poses.length), m = new T.Matrix4();
  poses.forEach(({ at, out, turn, wide }, i) => mesh.setMatrixAt(i, m.compose(at, turned(out, turn), new T.Vector3(wide, wide, wide))));
  mesh.frustumCulled = false;
  return mesh;
}
