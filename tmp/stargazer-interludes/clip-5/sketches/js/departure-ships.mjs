// The ships under those sails as they look from farther away, and all the lines between ships and sails.
import * as T from '/three/three.module.js';
import { turned } from './departure-sail.mjs';

/** Thin threads from A to B, in metres: [{ a, b, wide, light:[r,g,b] }]. They keep the width of a pixel and get fainter instead. */
export function createThreads(threads, { size }) {
  const geometry = new T.InstancedBufferGeometry(), list = (pick, n) => new T.InstancedBufferAttribute(new Float32Array(threads.flatMap(pick)), n);
  geometry.setAttribute('position', new T.Float32BufferAttribute([0,-1,0, 1,-1,0, 1,1,0, 0,1,0], 3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.setAttribute('a', list(({ a }) => a.toArray(), 3));
  geometry.setAttribute('b', list(({ b }) => b.toArray(), 3));
  geometry.setAttribute('kind', list(({ wide, light }) => [...light, wide], 4));
  geometry.instanceCount = threads.length;
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    glslVersion:T.GLSL3, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ size:{ value:size } },
    vertexShader:`in vec3 a,b; in vec4 kind; uniform vec2 size; out vec3 light; out float across, cover, along;
      void main(){
        vec4 p=viewMatrix*vec4(a,1.), q=viewMatrix*vec4(b,1.);
        // What lies behind the lens is cut off.
        float near=-1.5; if(p.z>near) p=mix(q,p,(q.z-near)/(q.z-p.z)); if(q.z>near) q=mix(p,q,(p.z-near)/(p.z-q.z));
        vec4 P=projectionMatrix*p, Q=projectionMatrix*q; vec2 s=(Q.xy/Q.w-P.xy/P.w)*size; float l=length(s); vec2 way=l>1e-3?s/l:vec2(1.,0.);
        vec4 c=mix(P,Q,position.x); float px=kind.w*projectionMatrix[1][1]*size.y/c.w, w=max(px,1.3);
        cover=min(1.,px/w); across=position.y; along=position.x; light=kind.rgb;
        c.xy+=(vec2(-way.y,way.x)*position.y*w+way*(position.x*2.-1.)*w*.5)/size*c.w; gl_Position=c;
      }`,
    fragmentShader:`in vec3 light; in float across, cover, along; out vec4 color;
      void main(){ float r=1.-across*across; color=vec4(light*r,min(1.,r*1.2))*cover; }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** Ships of glass and water, for a distance at which one sees their ribs and their lamp but nobody in them. WALL is the outline of the real one: [height, radius]. */
export function createHulls({ poses, wall, star, starLight }) {
  const outline = wall.filter((_, i) => i % 6 === 0 || i === wall.length - 1).map(([y, r]) => new T.Vector2(Math.max(r, .05), y));
  const mesh = new T.InstancedMesh(new T.LatheGeometry(outline, 40), new T.ShaderMaterial({
    glslVersion:T.GLSL3, side:T.FrontSide,
    uniforms:{ star:{ value:star }, starLight:{ value:starLight } },
    vertexShader:`out vec3 own, world, n, up;
      void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); own=position; world=w.xyz; n=normalize(mat3(m)*normal); up=normalize(m[1].xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`in vec3 own, world, n, up; out vec4 color; uniform vec3 star, starLight;
      float thread(float d,float w,float px){ float h=max(w,px*.5); return (1.-smoothstep(h-px*.5,h+px*.5,abs(d)))*min(1.,w/(px*.5)); }
      void main(){
        vec3 V=normalize(cameraPosition-world), L=normalize(star-world), N=normalize(n), flat_=normalize(V-up*dot(V,up)), out_=normalize(N-up*dot(N,up));
        float px=length(fwidth(world)), R=length(own.xz), mid=max(dot(flat_,out_),0.), side=sqrt(1.-mid*mid), a=atan(own.z,own.x)/6.2831853;
        float tall=smoothstep(-4.,2.,own.y)*(1.-smoothstep(28.,36.,own.y));
        // Water, lit by the long lamp in the middle and by the star; two tanks of shell glow like lanterns in the lower half.
        vec3 water=vec3(.006,.075,.115)*(.25+mid)+vec3(1.,.55,.22)*tall*(2.2*exp(-side*R/.45)+.16*exp(-side*2.2)*mid);
        float one=length(vec2((own.y+13.2)/8.6,side*R/5.9)), two=length(vec2((own.y+29.2)/6.3,side*R/4.55)), tank=max(1.-smoothstep(.9,1.02,one),1.-smoothstep(.88,1.02,two));
        water=mix(water,vec3(1.,.66,.34)*(.55+.65*mid),tank);
        water+=starLight*vec3(.35,.62,.55)*pow(max(dot(-L,N),0.),14.)*.12;
        // Twelve ribs and their rings, in the gold that their own sail throws back.
        float rib=thread((abs(fract(a*12.)-.5)-.5)*6.2831853*R/12.,.34,px), ring=max(max(thread(own.y+4.,.9,px),thread(own.y-19.2,.5,px)),max(thread(own.y+21.,.7,px),thread(own.y-33.,.6,px)));
        float metal=max(rib,ring), sun=max(dot(N,L),0.), rim=pow(1.-max(dot(N,V),0.),3.);
        vec3 bronze=vec3(.95,.52,.22)*(starLight*.40*sun+.10+.28*max(dot(N,up),0.));
        vec3 light=mix(water,bronze,metal)+starLight*vec3(1.,.8,.55)*(rim*smoothstep(-.3,.4,dot(N,L))*.12+pow(max(dot(reflect(-V,N),L),0.),200.)*4.);
        color=vec4(light,1.);
      }`,
  }), poses.length), m = new T.Matrix4();
  poses.forEach(({ ship, out, turn, scale = 1 }, i) => mesh.setMatrixAt(i, m.compose(ship, turned(out, turn), new T.Vector3(scale, scale, scale))));
  mesh.frustumCulled = false;
  return mesh;
}
