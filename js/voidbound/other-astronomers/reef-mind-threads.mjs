// The threads themselves: thin bands that turn to the camera, half hidden in what they have grown through.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { root, thinking, thought } from './reef-mind-light.mjs';
import { water } from './water-optics.mjs';
import { engrave } from './surface-detail.mjs';

/** POINTS and NUMBERS of all branches one after the other. STARTS says where each begins. The thick ones come first, so that a weak computer can leave out the last. */
async function bands(points, numbers, starts, rest) {
  const branches = Array.from({ length:starts.length-1 }, (_, i) => [starts[i], starts[i+1]]).sort(([a], [b]) => (numbers[b*4+7]+numbers[b*4+6])-(numbers[a*4+7]+numbers[a*4+6]));
  const many = points.length/3, place = new Float32Array(many*6), ahead = new Float32Array(many*6), self = new Uint16Array(many*8), side = new Int8Array(many*4), index = new Uint32Array((many-branches.length)*6);
  let row = 0, corners = 0;
  for (const [from, to] of branches) {
    for (let i = from; i < to; i++, row++) {
      const before = Math.max(from, i-1)*3, after = Math.min(to-1, i+1)*3;
      for (let corner = row*2; corner < row*2+2; corner++) {
        for (let c = 0; c < 3; c++) {
          place[corner*3+c] = points[i*3+c];
          ahead[corner*3+c] = points[after+c]-points[before+c];
        }
        for (let c = 0; c < 4; c++) self[corner*4+c] = numbers[i*4+c];
        side[corner*2] = corner % 2 ? 127 : -127;
        side[corner*2+1] = (from*37) % 127;
      }
      if (i < to-1) for (const step of [0, 1, 2, 2, 1, 3]) index[corners++] = row*2+step;
    }
    await rest();
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(place, 3));
  shape.setAttribute('ahead', new T.BufferAttribute(ahead, 3));
  shape.setAttribute('self', new T.BufferAttribute(self, 4, true));
  shape.setAttribute('side', new T.BufferAttribute(side, 2, true));
  shape.setIndex(new T.BufferAttribute(index, 1));
  return shape;
}

export async function threads(scene, points, numbers, starts, rest) {
  const shape = await bands(points, numbers, starts, rest), all = shape.index.count, seen = { value:new T.Vector2() };
  const material = new T.ShaderMaterial({
    uniforms:{ ...thinking, clear:{ value:water.clear }, seen }, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:`
      attribute vec3 ahead; attribute vec4 self; attribute vec2 side; uniform vec2 seen; uniform vec3 clear;
      varying vec4 own; varying vec3 at,lost; varying float across,bare,chance;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.); float far=length(v.xyz);
        // A band is four times as wide as its thread, for the soft light around it. Far away no thread is thinner than a point of the picture, but fainter.
        float root=self.x*${root.toFixed(1)}, left=self.y*${root.toFixed(1)}-root, answer=step(.9,self.z)*smoothstep(4.,7.,root), ends=smoothstep(0.,.5,left);
        float wide=(.006+.080*pow(self.w,1.25))*(1.+2.2*answer)*mix(.40,1.,smoothstep(1.5,6.,root))*mix(.3,1.,ends), least=far*seen.x*.8, drawn=max(wide,least);
        bare=pow(wide/drawn,.42)*mix(.32,4.2,smoothstep(4.,40.,far))*mix(.1,1.,ends)*mix(1.,.42,smoothstep(.02,.09,wide));
        vec3 along=normalize((modelViewMatrix*vec4(ahead,0.)).xyz+1e-6), out_=normalize(cross(along,v.xyz/far));
        v.xyz+=out_*side.x*drawn*4.;
        // Towards the eye, because a thread may run a hand's breadth or two below the surface and still shine through.
        v.xyz*=1.-min(.05,mix(.02,1.1+1.2*answer,smoothstep(6.,30.,far))/far);
        own=self; at=position; across=side.x*4.; chance=side.y; lost=exp(-mix(clear,clear.ggg,.9)*far*.8)*smoothstep(seen.y,seen.y-9.,far);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec4 own; varying vec3 at,lost; varying float across,bare,chance;
      ${thought}
      float lump(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec4 a=vec4(0.,57.,21.,78.)+dot(i,vec3(1.,57.,21.)), n=fract(sin(a)*4375.5), m=fract(sin(a+1.)*4375.5); n=mix(n,m,f.x); return mix(mix(n.x,n.y,f.y),mix(n.z,n.w,f.y),f.z);}
      void main(){
        // Where stone or sand lies over it only a soft shine comes through; here and there the glass is bare.
        float open=smoothstep(.38,.64,lump(at*1.7)*.6+lump(at*.43)*.4+.20*own.z);
        // Grown glass is thicker here and thinner there.
        float girth=.55+.9*mix(lump(at*9.),lump(at*2.6),smoothstep(4.,7.,own.x*${root.toFixed(1)}));
        float core=exp(-across*across*3.4/(girth*girth))*mix(.30,1.,open), soft=exp(-across*across*.32)*mix(.40,.30,open)*(1.-smoothstep(3.,4.,abs(across)));
        ${engrave(`
        // Grown filaments lie either side of the bright heart beneath
        // one glass jacket. They merge on the distant side of the city.
        float visible=1.-smoothstep(.14,.72,fwidth(across)/girth);
        float edge=abs(across)/girth-.43-.056*sin(own.x*152.+chance*7.);
        float braid=exp(-edge*edge*65.)*mix(.30,1.,open);
        core=mix(core,.88*core+.275*braid,visible);`)}
        // The head of a pulse is round.
        vec3 light=thoughtAt(vec3(own.x+.0009*across*across,own.yz),chance);
        vec3 c=light*vec3(1.,.88,.62)*lost*(core*1.7*girth+soft*vec3(1.25,1.,.62))*bare;
        // However much light runs in it, it stays gold and never becomes a white flash.
        gl_FragColor=vec4(c*.95/(.95+max(c.r,max(c.g,c.b))),1.);
      }`,
  });
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.name = 'mind threads';
  scene.add(mesh);
  return {
    mesh,
    /** A small computer draws the thick branches only, and none where js/city.mjs leaves out the houses in which they have grown. */
    draw(camera, fineness) {
      shape.setDrawRange(0, Math.floor(all*[.45, .75, 1][fineness]/3)*3);
      seen.value.y = [73, 83, 93][fineness];
      seen.value.x = 2*Math.tan(camera.fov*Math.PI/360)/1080;
    },
  };
}
