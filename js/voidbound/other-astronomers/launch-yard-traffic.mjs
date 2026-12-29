// Small service vessels stand clear of the exhaust column. The heated
// tanks travel along the long axis, between outboard nacelles.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { amber, bronze, fibre, foil, foundry, lantern, nacre, shell, turn } from './launch-yard-metal.mjs';

function tender() {
  const kit=foundry(10);
  kit.lens(shell,[0,0,0],[2.87,.62,.89],12,7);
  kit.lens(lantern,[1.61,.42,0],[1.05,.49,.6],10,6);
  for(const side of [-1,1]){
    const bow=t=>[-1.54+3.12*t,.07,side*(.52+.98*Math.sin(t*Math.PI))];
    kit.strand(bronze,.18,8,5,bow);
    kit.lens(nacre,[-.61,0,side*1.34],[1.55,.26,.32],8,4);
    kit.lens(amber,[.86,0,side*1.34],[.25,.2,.24],6,4);
    kit.strand(foil,t=>.23-.19*t,7,5,t=>[-1.48-1.53*t,.1+.78*t*t,side*(1.36+.36*t)]);
  }
  for(const x of [-1.42,-.17,.96]){
    kit.strand(foil,.093,12,4,t=>[x,.62*Math.cos(turn*t),.89*Math.sin(turn*t)],true);
  }
  kit.lens(fibre,[-2.66,0,0],[.26,.35,.45],8,4);
  return kit.geometry();
}

// Coordinates are relative to the yard floor. The first and last positions
// lie beyond the visible duration, so no vessel ever wraps or stops on screen.
const routes=[
  [[-37,82,206],[-25,83,200],[-8,90,192],.81],
  [[17,49,192],[-4,57,179],[-22,58,183],.73],
  [[-29,36,175],[-23,38,155],[-26,36,138],.82],
  [[23,41,159],[27,44,146],[23,53,131],.91],
  [[-45,77,87],[-17,76,97],[9,74,93],1.18],
  [[63,46,87],[34,56,84],[15,68,92],1.14],
  [[-84,58,78],[-76,51,101],[-67,46,120],.96],
  [[11,28,93],[-11,31,71],[-25,38,55],1.03],
];

const up=new T.Vector3(0,1,0);
export function serviceCraft(material) {
  const hull=tender();
  // Zero tracking range marks a boat. Its second value locates a fixed
  // piece of bronze for this hull, independent of movement through the yard.
  const offsets=routes.flatMap((_,i)=>[0,13.16*i]);
  hull.setAttribute('target',new T.InstancedBufferAttribute(new Float32Array(offsets),2));
  const mesh=new T.InstancedMesh(hull,material,routes.length);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  const courses=routes.map(([a,b,c,size])=>{
    const curve=new T.QuadraticBezierCurve3(...[a,b,c].map(p=>new T.Vector3(...p)));
    return {curve,scale:new T.Vector3(size,size,size)};
  });
  const at=new T.Vector3(), heading=new T.Vector3(), matrix=new T.Matrix4();
  const side=new T.Vector3(), deck=new T.Vector3();
  function move(seconds) {
    const t=.03+seconds*.127;
    courses.forEach(({curve,scale},i)=>{
      curve.getPoint(t,at);
      // Follow the climb without rolling an inbound tug onto its back.
      curve.getTangent(t,heading);
      side.crossVectors(heading,up).normalize();
      deck.crossVectors(side,heading);
      mesh.setMatrixAt(i,matrix.makeBasis(heading,deck,side).scale(scale).setPosition(at));
    });
    mesh.instanceMatrix.needsUpdate=true;
  }
  move(0);
  return {mesh,move};
}
