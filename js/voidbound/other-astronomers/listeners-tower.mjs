// The relay offshore from the listening field. Its gold iris faces the same sky as
// the receivers. Both views use the same model and light curve.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { medium, radius } from './listeners-sea.mjs';
import { relaySite } from './listeners-waterlight.mjs';
import { metalwork } from './listeners-metalwork.mjs';

const turn=2*Math.PI;
const hull=0, ribs=1, gold=2, panes=3, pearl=4, glass=5, wire=6, orbit=7;
const radial=(r,h,a)=>[r*Math.cos(a),h,r*Math.sin(a)];
// Buttresses, copper tracery and the glass inlays share this curve.
const shoulder=h=>13.2+21*Math.max(0,1-h/48)**2;

/** Open walks give the flare of the shaft a visible scale. Their rails
 *  pass behind the buttresses and bridge the spaces between them. */
function galleries({strand,lens}){
  const sides=opticsSize(5,8);
  for(const [deck,r,bays] of [[1.6,42.6,72],[38.4,16.2,36]]){
    for(const [rise,bar] of [[0,.21],[1.18,.129]]){
      strand(rise?gold:ribs,bar,bays*2,sides,t=>radial(r,deck+rise,turn*t),true);
    }
    for(let i=0;i<bays;i++){
      const a=turn*i/bays;
      strand(ribs,.137,1,sides,t=>radial(r,deck+1.21*t,a));
      if(i%3===1) lens(pearl,radial(r,deck+1.34,a),[.21,.36,.21],sides,4);
    }
  }
  const section=turn/12, steps=opticsSize(12,24);
  for(let i=0;i<12;i++){
    const a=i*section;
    for(const hand of [-1,1]){
      // A pair of bowed stays carries the weight of the upper terrace.
      strand(ribs,t=>.14+.29*(2*t-1)**2,steps,sides,t=>{
        const h=8.7+28.8*t, bend=.5*(1-Math.cos(Math.PI*t));
        return radial(shoulder(h)+1.44,h,a+hand*.5*section*bend);
      });
      strand(gold,t=>.10+.089*t,steps,sides,t=>{
        const h=8.7+28.8*t, bend=.5*(1-Math.cos(Math.PI*t));
        return radial(shoulder(h)+1.68,h,a+hand*.5*section*bend);
      });
      // A shorter arch grows from the same foot into the hanging lamp.
      strand(wire,.116,steps,sides,t=>{
        const h=10.5+15.5*t;
        return radial(shoulder(h)+1.25,h,a+hand*.5*section*t*t);
      });
      strand(gold,.163,steps,sides,t=>{
        const h=44.9+12.2*t;
        return radial(13.3-2.6*t,h,a+hand*.5*section*t*t);
      });
    }
    const bay=a+section*.5;
    strand(ribs,.15,4,sides,t=>radial(shoulder(26+11*t)+1.33,26+11*t,bay));
    lens(glass,radial(shoulder(25.7)+1.26,25.7,bay),[.64,1.72,.64],sides,6);
    lens(pearl,radial(shoulder(25.7)+1.73,25.7,bay),[.26,.51,.26],sides,5);
  }
}

/** The suspended instrument has a fixed scale, a pair of inclined
 *  meridians behind it and a lens facing the sea through twelve petals. */
function celestialEye({strand,hoop,lens}){
  const sides=opticsSize(6,10), steps=opticsSize(48,96);
  const centre=[0,67,0];
  for(const [r,gauge,metal,z] of [[13,1.25,ribs,0],[14.2,.23,gold,0],[11.6,.38,gold,0],
      [9.5,.29,gold,0],[4.8,.37,gold,.46],[3.8,.85,ribs,.68],[2.25,.95,pearl,.76]]){
    hoop(metal,[0,67,z],r,gauge,steps,sides);
  }
  hoop(wire,[0,67,1.22],12.46,.14,steps,sides);
  hoop(wire,[0,67,1.20],13.56,.14,steps,sides);
  lens(glass,[0,67,1.26],[1.77,1.77,1.21],24,12);
  for(const hand of [-1,1]){
    strand(orbit,.164,steps,sides,t=>{
      const a=turn*t;
      return [11.65*Math.cos(a),centre[1]+hand*5.87*Math.cos(a)+3.43*Math.sin(a),-1.8+hand*.82*Math.sin(a)];
    },true);
  }
  for(let i=0;i<12;i++){
    const a=turn*i/12;
    const petal=(r,z,delta=0)=>[r*Math.cos(a+delta),67+r*Math.sin(a+delta),z];
    strand(ribs,.32,2,sides,t=>petal(3.55+8.55*t,.12));
    strand(wire,.12,5,sides,t=>petal(4.55+6.85*t,.37+.16*Math.sin(Math.PI*t)));
    hoop(ribs,petal(7.15,.38,turn/24),2.29,.23,32,sides);
    hoop(gold,petal(7.15,.63,turn/24),2.11,.098,24,6);
    lens(pearl,petal(13,1.25),[.45,.46,.5],sides,5);
    lens(gold,petal(13,1.25,turn/24),[.32,.32,.32],sides,5);
    lens(glass,petal(10.53,.1,turn/24),[.8,.61,.62],sides,6,a+turn/24);
    for(const hand of [-1,1]){
      strand(wire,.127,12,6,t=>petal(9.65+1.93*t,.34,turn/24+hand*.088*Math.sin(Math.PI*t)));
    }
  }
}

function relay() {
  const work=metalwork(), {positions,finish,index,strand,lens}=work;
  // A level describes [height, radius, distance from shaft, finish, offset towards the iris].
  // The axis of the narrow flutes follows the curve of the outside of the building.
  function flutes(levels, number=1, sides=48, phase=0) {
    for(let i=0;i<number;i++) {
      const a=turn*i/number+phase, first=positions.length/3;
      for (const [h,r,away=0,skin=hull,front=0] of levels) {
        const start=positions.length/3;
        for(let j=0;j<sides;j++) {
          const b=turn*j/sides;
          positions.push(away*Math.cos(a)+r*Math.cos(b),h,front+away*Math.sin(a)+r*Math.sin(b));
          finish.push(skin);
          if(start===first) continue;
          const k=start+j, next=start+(j+1)%sides;
          index.push(k-sides,k,next-sides,next-sides,k,next);
        }
      }
    }
  }
  flutes([[-6,46],[.7,46],[1.1,46,0,ribs],[1.5,46,0,gold],[1.9,37.5,0,ribs],[2.4,35.8],[3.8,34.5],[4.3,34.2,0,ribs],
          [6.2,31.1],[6.7,31,0,gold],[7,30.8,0,panes],[9.1,28.6,0,panes],[9.5,28.3,0,ribs],[10.4,27.4],
          [12.2,24.5],[15,20],[18,16.6],[23,13.3],[27,11.6],[33,10.8],[36,12,0,ribs],
          [37.4,16.5],[38,16.8,0,ribs],[38.5,16.7,0,gold],[39.2,14.2],[40,14,0,panes],
          [44,13,0,panes],[44.6,15.5,0,gold],[45.1,16,0,ribs],[46,15],[49,9],[55,6],[59,1]]);
  // The glass inlays follow the outer edge of each buttress. Use one
  // curve for both so the inlays never burrow into the shoulder.
  const tapered=opticsSize(8,20), steps=opticsSize(10,26);
  const ribsAt=Array.from({length:steps+1},(_,i)=>{
    const h=2.1+35.4*i/steps;
    return [h,1.55+2.06*(1-h/48)**2,shoulder(h)];
  });
  flutes(ribsAt,12,tapered);
  flutes(ribsAt.map(([h,r,d])=>[h,.22,d+r-.04,gold]),12,6);
  flutes([[10.8,.03,25.3],[12.2,.96,24,ribs],[14,1.25,21.1,panes],[16,1.38,19.5,panes],
          [21,1.1,15.3,panes],[27,.90,12,panes],
          [35,.72,11,panes],[37.6,.36,12]],12,8,turn/24);
  flutes([[1.55,.26,39,ribs],[2,.32,39,pearl],[2.42,.03,39,pearl]],48,6);
  flutes([[38,.88,14,ribs],[39,.61,14],[44,.46,13],[45.8,1.55,12],
          [50,1.3,11.4],[55,.88,11,ribs],[60,.22,11,gold],[61,.03,11]],12,8);
  // Freestanding pairs of aerials reach around the eye, like the fingers of a wing.
  for(const hand of [-1,1]) {
    const a=hand<0?Math.PI:0;
    for(let n=0;n<3;n++){
      const s=n*4, top=103-n*14, tip=14+s;
      const sweep=Array.from({length:steps+1},(_,i)=>{
        const h=1+58*i/steps;
        return [h,3.86-.038*h,shoulder(h)+s+.8];
      });
      flutes([...sweep,[top-12,1.24,tip],[top-11,1.36,tip,ribs],[top-10,1.17,tip,gold],
              [top-9,.92,tip],[top-3,.33,tip],[top-.5,.59,tip,ribs]],1,tapered,a);
      const spine=sweep.map(([h,r,d])=>[h,.18,d,ribs,r]);
      flutes([...spine,[61,.15,tip,gold,1.52],[62,.01,tip,gold,1.29]],1,6,a);
      flutes([[top-.62,.26,tip,pearl],[top,.72,tip,pearl],[top+.72,.49,tip,pearl],[top+1.9,.02,tip,gold]],1,8,a);
      // Thin braces join the vanes to the taller one beside them.
      const start=n?tip-4:0;
      for(const [height,sag] of [[1,4.5],[10,8.7]]){
        const span=t=>[hand*(start+(tip-start)*t),top-height+14*(1-t)-4*sag*t*(1-t),-.13];
        strand(wire,.112,steps,6,span);
        if(!n) lens(gold,span(.44),[.33,.62,.33],8,5);
      }
      // Concentric petals surround each beacon.
      for(const side of [-1,1]){
        strand(gold,.15,12,6,t=>[hand*tip+side*(.28+1.22*Math.sin(t*Math.PI)),top-10+10*t,.36]);
        strand(ribs,.173,steps,6,t=>[hand*tip+side*(1.3+1.52*Math.sin(Math.PI*t)),60+(top-71)*t,.17]);
      }
    }
  }
  galleries(work);
  celestialEye(work);
  flutes([[78,2.7],[82,4,0,ribs],[83,3.5,0,gold],[85,2],[94,1.45],[98,1.9,0,ribs],[99,1.7,0,gold],[102,1],[118,.12]]);
  flutes([[116,.4,0,pearl],[118,1.1,0,pearl],[120,.03,0,pearl]],1,8);
  return work.geometry();
}

function towerMaterial() {
  return new T.ShaderMaterial({
    uniforms:{live:{value:0},flip:{value:0},bearing:{value:0}}, side:T.DoubleSide,
    vertexShader:`
      uniform float bearing;
      attribute float skin;
      varying vec3 at,n;
      varying float surface;
      void main(){
        at=position; n=normal; surface=skin;
        if(skin>6.5){
          float c=cos(bearing), s=sin(bearing);
          mat2 turn=mat2(c,s,-s,c);
          at.xy=turn*(at.xy-vec2(0.,67.))+vec2(0.,67.);
          n.xy=turn*n.xy;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float flip,live;
      varying vec3 at,n; varying float surface;
      void main(){
        vec3 N=n/max(length(n),.001), V=normalize(cameraPosition-at);
        vec3 R=reflect(-V,N);
        float key=max(0.,dot(N,vec3(.88,.43,.17)));
        float edge=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
        float west=pow(max(0.,dot(R,vec3(-.947,.16,.275))),6.);
        float crest=pow(max(0.,dot(R,vec3(.86,.235,.451))),10.);
        float lip=exp(-153.*R.y*R.y)*smoothstep(.29,.78,abs(R.x));
        vec3 patina=vec3(.007,.018,.051)+vec3(.018,.070,.108)*key;
        vec3 blue=patina+vec3(.037,.093,.171)*edge+vec3(.33,.116,.084)*west+vec3(.129,.32,.58)*crest;
        vec3 bronze=vec3(.051,.022,.014)+vec3(.21,.099,.036)*key+vec3(.37,.44,.55)*crest+vec3(.74,.29,.089)*west;
        vec3 colour=mix(blue,bronze,smoothstep(.3,1.,surface));
        colour+=lip*vec3(.15,.096,.093);
        // The walls between the pilasters sit in a pool of reflected
        // lamplight. Galleries cast a short shadow over the upper bays.
        float h=at.y, radius=length(at.xz);
        float away=13.2+21.*pow(max(0.,1.-h/48.),2.);
        float recess=smoothstep(0.,3.,away-radius)*smoothstep(3.,13.,h)*(1.-smoothstep(30.,39.,h));
        float shine=exp(-.27*abs(h-41.7))+exp(-.29*abs(h-7.1));
        float shade=exp(-.79*abs(h-36.85))+exp(-1.3*abs(h-44.02));
        colour*=1.-.48*recess-.33*shade;
        colour+=vec3(.119,.048,.018)*live*(.47*recess+.66*shine);
        // Stagger the bands of old copper along the length of a shaft.
        float grain=h*9.+.57*sin(dot(at,vec3(4.1,.85,1.7)))+radius*.54;
        colour*=1.+.12*cos(grain)*(1.-smoothstep(.9,3.1,fwidth(grain)));
        // Filter the 96 window bays around the shaft before sampling their repeating pattern.
        // The angular gradient stays continuous across the atan seam.
        const float baysPerRadian=96./6.28318530718;
        vec2 around=vec2(-at.z,at.x)*baysPerRadian/max(dot(at.xz,at.xz),.001);
        float footprint=abs(dot(around,dFdx(at.xz)))+abs(dot(around,dFdy(at.xz)));
        float positionInRow=atan(at.z,at.x)*baysPerRadian;
        float bay=abs(fract(positionInRow)-.5);
        float width=max(.075,footprint*.5);
        // Beyond the pixel limit, retain the lit fraction of each bay.
        float pane=mix(smoothstep(.305-width,.305+width,bay),.39,smoothstep(.35,.95,footprint));
        float number=floor(positionInRow+.5)/baysPerRadian;
        float occupied=.78+.28*sin(number*23.)+.22*cos(number*33.);
        float shutter=1.-.78*exp(-22.*(at.y-42.4)*(at.y-42.4));
        pane*=mix(occupied,.75,smoothstep(.3,.94,footprint))*shutter;
        if(at.y<0.) discard;
        float rim=1.-smoothstep(.13,.55,abs(surface-2.));
        float window=1.-smoothstep(.22,.6,abs(surface-3.));
        float lamp=rim*.54+window*pane*2.8+smoothstep(3.3,3.9,surface)*4.8;
        if(surface>4.5) {
          float jewel=1.-step(5.5,surface);
          float caustic=pow(max(0.,dot(N,vec3(.42,-.721,.55))),6.);
          vec3 deep=vec3(.007,.045,.133)+vec3(.091,.39,.86)*edge;
          vec3 lens=deep+vec3(.09,.79,1.)*(caustic+crest+.105)*(live+.15);
          colour=mix(colour,lens,jewel);
          lamp=(1.-jewel)*(.18+.23*step(6.5,surface));
        }
        colour+=vec3(1.,.426,.097)*lamp*(.05+.76*live);
        // A reflection of the sky lies on the wet blue foot of the shaft.
        colour+=vec3(.012,.029,.108)*exp(-max(0.,at.y)*.09)*edge;
        // The horizon has a narrow veil of violet mist. Waves eat the reflection from the tip down.
        colour=mix(colour,vec3(.105,.037,.083),.44*exp(-max(0.,at.y)*.073));
        if(flip>.5) colour*=.94*exp(-at.y*.007);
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
  const {x,z}=relaySite, sea=-(x*x+z*z)/(2*radius);
  const tower=new T.Mesh(relay(),towerMaterial()), eye=new T.PerspectiveCamera();
  const frame=new T.PlaneGeometry(width,top-bottom).translate(0,(bottom+top)/2,0);
  const pixelsPerMetre=opticsSize(8,12);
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
      tower.material.uniforms.bearing.value=(seconds-16.5)*.046;
      tower.material.uniforms.live.value=T.MathUtils.smoothstep(seconds,11,14)*(1-T.MathUtils.smoothstep(seconds,23.1,24.4));
    },
    dispose() {
      for(const item of [tower.geometry,tower.material,frame,image,upright.material,mirrored.material]) item.dispose();
    },
  };
}
