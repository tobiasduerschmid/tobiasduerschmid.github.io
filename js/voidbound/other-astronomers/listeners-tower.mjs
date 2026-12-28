// The relay offshore from the listening field. Its gold iris faces the same sky as
// the receivers. Both views use the same model and light curve.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { medium, radius } from './listeners-sea.mjs';

function relay() {
  const positions=[], finish=[], index=[];
  const turn=2*Math.PI;
  const hull=0, ribs=1, gold=2, panes=3, pearl=4;
  // A level describes [height, radius, distance from the shaft, finish].
  // The axis of the narrow flutes follows the curve of the outside of the building.
  function flutes(levels, number=1, sides=48, phase=0) {
    for(let i=0;i<number;i++) {
      const a=turn*i/number+phase, first=positions.length/3;
      for (const [h,r,away=0,skin=hull] of levels) {
        const start=positions.length/3;
        for(let j=0;j<sides;j++) {
          const b=turn*j/sides;
          positions.push(away*Math.cos(a)+r*Math.cos(b),h,away*Math.sin(a)+r*Math.sin(b));
          finish.push(skin);
          if(start===first) continue;
          const k=start+j, next=start+(j+1)%sides;
          index.push(k-sides,k,next-sides,next-sides,k,next);
        }
      }
    }
  }
  flutes([[-6,38],[1,37],[2,36,0,ribs],[3,35,0,gold],[4,33],[6.4,30],[7,29,0,panes],[9,28,0,panes],
          [10,29],[14,19],[17,15],[23,12],[33,10],[37,12,0,ribs],[38,16],[39,16,0,gold],
          [40,14,0,panes],[44,13,0,panes],[45,16,0,ribs],[46,15],[49,9],[55,6],[59,1]]);
  // Swept shoulders and tapered buttresses. Narrow slits of warm light between them.
  flutes([[-2,4,33],[5,3.2,31],[17,2.4,19],[30,1.9,14],[47,1.6,12],[52,1.1,11,ribs],[62,.05,11]],12,8);
  flutes([[3,1.1,33,ribs],[9,.8,29,gold],[16,.62,22,gold],[22,.6,18,ribs],[36,.45,14,ribs],[42,.1,14]],12,6);
  flutes([[12,1.4,20],[22,1,12,panes],[37,.7,10,panes],[41,.4,10]],12,6,turn/24);
  // Freestanding pairs of aerials reach around the eye, like the fingers of a wing.
  for(const hand of [-1,1]) {
    const a=hand<0?Math.PI:0;
    for(let n=0;n<3;n++){
      const s=n*4, top=103-n*14;
      flutes([[-2,4,32+s],[9,3.75,25+s],[31,2.9,16+s],[48,2.7,13+s],[64,1.5,15+s,ribs],
              [top-13,1.1,14+s],[top-11,1.15,14+s,gold],[top,.05,14+s]],1,10,a);
      flutes([[12,.55,28+s],[29,.53,20+s,gold],[43,.38,16+s,gold],[59,.13,17+s,ribs]],1,6,a);
      flutes([[top-1,.1,14+s,pearl],[top,.71,14+s,pearl],[top+1,.01,14+s,pearl]],1,6,a);
    }
  }
  // The eye and its ribs lie across the shaft. A thin dark gap around the
  // suspended centre lets the colour of the real sky show through.
  function rim(r,thick,y,skin) {
    const hoop=new T.TorusGeometry(r,thick,6,48);
    const base=positions.length/3, p=hoop.attributes.position;
    for(let i=0;i<p.count;i++){
      positions.push(p.getX(i),y+p.getY(i),p.getZ(i));
      finish.push(skin);
    }
    for (const j of hoop.index.array) index.push(base+j);
    hoop.dispose();
  }
  rim(13,1.25,67,ribs);
  rim(11.6,.45,67,gold);
  rim(8.6,.28,67,gold);
  rim(3.8,.85,67,ribs);
  rim(2.25,1.22,67,pearl);
  for(let i=0;i<12;i++){
    const a=turn*i/12, start=positions.length/3;
    for(const r of [3,12]) for(const side of [-.34,.34]){
      positions.push(r*Math.cos(a)-side*Math.sin(a),67+r*Math.sin(a)+side*Math.cos(a),0);
      finish.push(ribs);
    }
    index.push(start,start+2,start+1,start+1,start+2,start+3);
  }
  flutes([[78,2.7],[82,4,0,ribs],[83,3.5,0,gold],[85,2],[94,1.45],[98,1.9,0,ribs],[99,1.7,0,gold],[102,1],[118,.12]]);
  flutes([[116,.4,0,pearl],[118,1.1,0,pearl],[120,.03,0,pearl]],1,8);
  const body=new T.BufferGeometry();
  body.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  body.setAttribute('skin',new T.Float32BufferAttribute(finish,1));
  body.setIndex(index);
  body.computeVertexNormals();
  return body;
}

function towerMaterial() {
  return new T.ShaderMaterial({
    uniforms:{live:{value:0},flip:{value:0}}, side:T.DoubleSide,
    vertexShader:`
      attribute float skin;
      varying vec3 at,n;
      varying float surface;
      void main(){
        at=position; n=normal; surface=skin;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float flip,live;
      varying vec3 at,n; varying float surface;
      void main(){
        vec3 N=n/max(length(n),.001);
        float key=max(0.,dot(N,vec3(.88,.43,.17)));
        vec3 metal=vec3(.004,.008,.022)+vec3(.028,.070,.177)*key;
        float edge=pow(abs(N.x),5.);
        vec3 blue=metal+vec3(.046,.11,.17)*edge;
        vec3 bronze=vec3(.045,.015,.013)+vec3(.4,.21,.075)*key;
        vec3 colour=mix(blue,bronze,smoothstep(.3,1.,surface));
        // Filter the 96 window bays around the shaft before sampling their repeating pattern.
        // The angular gradient stays continuous across the atan seam.
        const float baysPerRadian=96./6.28318530718;
        vec2 around=vec2(-at.z,at.x)*baysPerRadian/max(dot(at.xz,at.xz),.001);
        float footprint=abs(dot(around,dFdx(at.xz)))+abs(dot(around,dFdy(at.xz)));
        float bay=abs(fract(atan(at.z,at.x)*baysPerRadian)-.5);
        float width=max(.075,footprint*.5);
        // Beyond the pixel limit, retain the lit fraction of each bay.
        float pane=mix(smoothstep(.305-width,.305+width,bay),.39,smoothstep(.35,.95,footprint));
        if(at.y<0.) discard;
        float rim=1.-smoothstep(.13,.55,abs(surface-2.));
        float window=1.-smoothstep(.22,.6,abs(surface-3.));
        float lamp=rim*.82+window*pane*1.7+smoothstep(3.3,3.9,surface)*4.8;
        colour+=vec3(1.,.49,.125)*lamp*(.06+.74*live);
        // The horizon has a narrow veil of violet mist. Waves eat the reflection from the tip down.
        colour=mix(colour,vec3(.085,.036,.082),.56*exp(-max(0.,at.y)*.05));
        if(flip>.5) colour*=.83*exp(-at.y*.019);
        gl_FragColor=vec4(colour,1.);
      }`,
  });
}

// Project the real mesh through a window fixed to its shaft. The film camera moves
// behind that window, so the ribs retain their parallax but the sampling grid
// cannot slide with the pan. Mipmaps average linear light and silhouette together.
const width=96, bottom=-4, top=124;
function frameTower(eye, plane, camera) {
  camera.getWorldPosition(eye.position);
  plane.worldToLocal(eye.position);
  // A short depth range keeps the thin ribs distinct half a kilometre offshore.
  const {x,y,z}=eye.position, near=z-60, scale=near/z;
  eye.projectionMatrix.makePerspective((-width/2-x)*scale,(width/2-x)*scale,
    (top-y)*scale,(bottom-y)*scale,near,z+60);
}

export function createRelay(state) {
  const x=-238, z=-502, sea=-(x*x+z*z)/(2*radius);
  const tower=new T.Mesh(relay(),towerMaterial()), eye=new T.PerspectiveCamera();
  const frame=new T.PlaneGeometry(width,top-bottom).translate(0,(bottom+top)/2,0);
  const pixelsPerMetre=8;
  const image=new T.WebGLRenderTarget(width*pixelsPerMetre,(top-bottom)*pixelsPerMetre,{type:T.HalfFloatType,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const clear=new T.Color();

  // The mirror and the main view draw sequentially, so one local target serves both.
  function projector(plane,flip) {
    return (renderer,scene,camera)=>{
      const previous=renderer.getRenderTarget(), alpha=renderer.getClearAlpha();
      renderer.getClearColor(clear);
      frameTower(eye,plane,camera);
      tower.material.uniforms.flip.value=flip;
      try {
        renderer.setRenderTarget(image);
        renderer.setClearColor(0,0);
        if(!renderer.autoClear) renderer.clear();
        renderer.render(tower,eye);
      } finally {
        renderer.setClearColor(clear,alpha);
        renderer.setRenderTarget(previous);
      }
    };
  }

  function stand(flip) {
    const material=new T.ShaderMaterial({
      uniforms:{...state,portrait:{value:image.texture}},
      transparent:true,premultipliedAlpha:true,depthWrite:true,
      vertexShader:`
        varying vec2 on;
        void main(){
          on=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:medium+`
        varying vec2 on;
        uniform sampler2D portrait;
        void main(){
          // Resolve the hot filaments over a pixel even between mip levels.
          vec2 across=.34*dFdx(on), up=.34*dFdy(on);
          vec4 light=.25*(texture2D(portrait,on+across+up)+texture2D(portrait,on-across+up)
                        +texture2D(portrait,on+across-up)+texture2D(portrait,on-across-up));
          // Write depth only on the silhouette, so the far receivers stay behind it.
          if(underWater() || light.a<.02) discard;
          gl_FragColor=light;
        }`,
    });
    const mesh=new T.Mesh(frame,material);
    mesh.position.set(x,sea,z);
    mesh.scale.set(.94,.93*(1-2*flip),.94);
    mesh.rotation.y=.42;
    mesh.userData.throwsShadow=false;
    mesh.onBeforeRender=projector(mesh,flip);
    return mesh;
  }

  const upright=stand(0), mirrored=stand(1);
  return {
    upright,mirrored,
    update(seconds) {
      tower.material.uniforms.live.value=T.MathUtils.smoothstep(seconds,11,14)*(1-T.MathUtils.smoothstep(seconds,23.1,24.4));
    },
    dispose() {
      for(const item of [tower.geometry,tower.material,frame,image,upright.material,mirrored.material]) item.dispose();
    },
  };
}
