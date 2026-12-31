// One bay of a mirror factory, in metres. A pair of rolling heads draw
// lattice in opposite directions from a feed drum. We cut from dozens
// of these bays to the advancing construction fronts around the star.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { shutters } from './collector.mjs';
import { model } from './assets.mjs';
import { bronze } from './materials.mjs';
import { copies, inGroup, vector, view } from './set.mjs';
import { createWeavers, rail, weaverScale as size } from './weaver.mjs';
import { ease } from './sea.mjs';
import { film, opticsSize } from './light-fineness.mjs';

const pitch = .95, half = 6*pitch, spacing = Math.sqrt(3)*half;
const nozzle = 1.88;

// The metal stops exactly at the two torches. The short hot trail follows
// the moving head even as it decelerates at the receiving ring.
function drawnMetal(front, cooling, arcs) {
  const material = bronze({ silt:0, wear:1.1, scale:.5 });
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material,shader,renderer);
    shader.uniforms.arcs = arcs;
    shader.uniforms.front = front;
    shader.uniforms.cooling = cooling;
    shader.vertexShader = 'varying float lengthwise, railHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n lengthwise = (instanceMatrix * vec4(position,1.)).y; railHeight = position.z;');
    shader.fragmentShader = 'uniform float front, cooling; uniform vec2 arcs; varying float lengthwise, railHeight;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float behind = front-abs(lengthwise); if(behind < 0.) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // The two arcs on each moving head reflect off the upper chords.
        float arc = lengthwise < 0. ? arcs.x : arcs.y;
        float bounce = arc*smoothstep(.31,.42,railHeight)*exp(-behind*4.8);
        totalEmissiveRadiance += vec3(.06,.59,1.48)*bounce;
        float heat = cooling*exp(-behind*4.8);
        totalEmissiveRadiance += vec3(3.,.45,.038)*heat+vec3(5.,3.5,1.8)*heat*heat*heat;`);
  };
  material.customProgramCacheKey = () => 'new truss leaving the welding head';
  return material;
}

function spools(root, hubs) {
  const brass = bronze({ color:0xd77c49, emissive:0x1e0701, silt:0, scale:.3, wear:.7 });
  const ring = (r,t,z,paint) => copies(root,new T.TorusGeometry(r,t,opticsSize(8,16),opticsSize(48,120)),paint,hubs.length,(p,i) => {
    p.position.copy(hubs[i]).z+=z;
  });
  ring(.84,.062,.40,brass);
  ring(.74,.035,.46,brass);
  ring(.92,.012,.39,brass);
  ring(.88,.059,.22,brass);
  ring(.88,.019,.12,brass);
  ring(.84,.062,.025,brass);
  ring(.84,.014,-.06,brass);
  ring(.84,.062,-.19,brass);
  ring(.84,.014,-.28,brass);
  const core = new T.MeshStandardMaterial({ color:0x512216,metalness:.76,roughness:.31 });
  copies(root,new T.CylinderGeometry(.86,.86,.56,opticsSize(64,160),1,true),core,hubs.length,(p,i)=>{
    p.rotation.x=Math.PI/2;
    p.position.copy(hubs[i]).z+=.10;
  });
  ring(.78,.055,-.37,brass);
  ring(.72,.014,.51,new T.MeshBasicMaterial({color:new T.Color(2.05,.54,.083)}));
  ring(.43,.067,.49,brass);
  ring(.50,.014,.53,brass);
  ring(.90,.014,.42,brass);
  ring(.19,.018,.62,new T.MeshBasicMaterial({color:new T.Color(1.56,.61,.14)}));
  ring(.22,.027,.55,brass);
  if (film.ultra) {
    // One continuous winding passes beneath the three guide rings of the
    // drum. Two rows of ferrules hold the ends of the twelve paired forks.
    const path = Array.from({length:361}, (_,i) => {
      const theta=i*Math.PI/12;
      return vector(.872*Math.cos(theta),.872*Math.sin(theta),-.155+.52*i/360);
    });
    const coil = new T.TubeGeometry(new T.CatmullRomCurve3(path),960,.010,10);
    copies(root, coil, brass, hubs.length, (p,i) => p.position.copy(hubs[i]));
    const ferrule = new T.CylinderGeometry(.023,.033,.059,16);
    copies(root, ferrule, core, hubs.length*24, (p,i) => {
      const angle=(i+.5)*Math.PI/12;
      p.rotation.x=Math.PI/2;
      p.position.copy(hubs[Math.floor(i/24)]).add(vector(.773*Math.cos(angle),.773*Math.sin(angle),.512));
    });
  }
  // Paired, pointed ribs repeat the twelve forks of the rose window.
  for(const sign of [-1,1]) {
    const curve = new T.CatmullRomCurve3(Array.from({length:7},(_,n) => {
      const r=.40+.41*n/6, theta=sign*Math.PI/12*Math.sin(n*Math.PI/12)**1.5;
      return vector(r*Math.cos(theta),r*Math.sin(theta),.47);
    }));
    copies(root,new T.TubeGeometry(curve,opticsSize(9,24),.018,opticsSize(5,14)),brass,12*hubs.length,(p,i)=>{
      p.rotation.z = i*Math.PI/6;
      p.position.copy(hubs[Math.floor(i/12)]);
    });
  }
  copies(root,new T.CylinderGeometry(.007,.12,.4,opticsSize(16,48)),brass,hubs.length,(p,i)=>{
    p.rotation.x=Math.PI/2;
    p.position.copy(hubs[i]).z+=.80;
  });
  // Standoff pins and the two independent layers of the winding drum.
  copies(root,new T.CylinderGeometry(.029,.039,.83,opticsSize(8,24)),brass,hubs.length*12,(p,i)=>{
    const a = i*Math.PI/6;
    p.rotation.x=Math.PI/2;
    p.position.copy(hubs[Math.floor(i/12)]).add(vector(.81*Math.cos(a),.81*Math.sin(a),0));
  });
  copies(root,new T.CylinderGeometry(.20,.37,1.22,opticsSize(24,84)),brass,hubs.length,(p,i)=>{
    p.rotation.x=Math.PI/2;
    p.position.copy(hubs[i]);
  });
  copies(root,new T.CylinderGeometry(.027,.047,.69,opticsSize(8,24)),brass,12*hubs.length,(p,i)=>{
    const angle = i*Math.PI/6;
    p.rotation.z = angle;
    p.position.copy(hubs[Math.floor(i/12)]).add(vector(-.51*Math.sin(angle),.51*Math.cos(angle),.42));
  });
}

// Two crews follow the existing diagonals from the opposite apexes.
// Their rollers and torches share the same local rail coordinates.
function inspectionRun(side, row, start) {
  const apex = vector(0,row*spacing,0);
  const axis = vector(side*half,-row*spacing,0).normalize();
  const facing = new T.Quaternion().setFromUnitVectors(vector(1,0,0),axis);
  return (weavers,index,seconds,part) => {
    const distance = (start+4.5*part)*pitch;
    const phase = seconds*3+index*1.7, height = 1.24+.045*Math.sin(phase);
    const position = apex.clone().addScaledVector(axis,distance);
    position.z = rail.top+height*size;
    // The tips lead the carriage. Increase current as they cross each post.
    const draw = .54, joint = (distance+draw*size)/pitch;
    const welding = .44+.37*Math.cos(Math.PI*joint)**2;
    weavers.pose(index,position,facing,{
      draw, wheel:distance/(size*.102), height, phase,
      tilt:.16*Math.sin(phase), welding, pulse:.78+.48*welding,
    });
  };
}

export async function createSpan({ scene, light, shell }) {
  const inspections = [
    inspectionRun(-1,1,4.21), inspectionRun(1,1,4.63),
    inspectionRun(-1,-1,4.82), inspectionRun(1,-1,4.42),
  ];
  const [parts, weavers] = await Promise.all([model('building-girder'),createWeavers(2+inspections.length, { starWay:light.star.way })]);
  const arcs = { value:new T.Vector2() };
  const root = inGroup(scene), stock = inGroup(root), front = {value:0}, cooling = {value:1};
  root.add(weavers.root);
  const reflected = new T.DirectionalLight(0xff9251,3.5);
  reflected.position.set(1,4,2);
  const rim = new T.DirectionalLight(0x819bff,1.35);
  rim.position.set(-2,-2,3);
  root.add(reflected,rim);
  stock.rotation.z = -Math.PI/2;
  stock.scale.set(rail.section,1,rail.section);
  copies(stock,parts.wire,drawnMetal(front, cooling, arcs),12,(p,i) => p.position.y=(i-5.5)*pitch);

  // Each side of the triangular lattice has one truss. The robots close
  // the last open side between two fields already mounted on their rails.
  const hubs = [vector(0,0,0)], edges = [], fields = [];
  for(let row=-2;row<=2;row++) {
    for(let bay=-2;bay<=2;bay++) {
      const x = (2*bay + Math.abs(row%2))*half, y = row*spacing;
      hubs.push(vector(x-half,y,0));
      if (bay || row) edges.push([x,y,Math.PI/2]);
      for(const sign of [-1,1]) {
        fields.push({ x, y, sign });
        edges.push([x+sign*half/2,y+spacing/2,sign*Math.PI/6]);
      }
    }
  }
  spools(root,hubs);
  const frame = bronze({ color:0xdb7d46, emissive:0x280900, silt:0, scale:.5, wear:1.25 });
  copies(root,parts.far,frame,edges.length*12,(p,i)=>{
    const [x,y,angle] = edges[Math.floor(i/12)], offset = (i%12-5.5)*pitch;
    p.rotation.z = angle;
    p.scale.set(rail.section,1,rail.section);
    p.position.set(x-Math.sin(angle)*offset,y+Math.cos(angle)*offset,0);
  });
  const deploy = shutters(root,fields,half*2,light.star.way,-rail.halfGauge);
  // The feed rollers on the travelling crosshead cover the free ends
  // of the two chords. They leave a welded, braced span in their wake.
  const indicators = new T.MeshBasicMaterial();
  const heads = [-1,1].map(() => {
    const head = inGroup(root);
    head.scale.setScalar(rail.section);
    copies(head,new T.CylinderGeometry(.067,.067,.96,opticsSize(16,48)),frame,4,(p,i) => {
      p.position.set(0,0,(i%2-.5)*.84);
      if(i>1) {
        p.position.set(0,(i%2-.5)*.84,0);
        p.rotation.x=Math.PI/2;
      }
    });
    copies(head,new T.CylinderGeometry(.08,.08,.04,opticsSize(20,64)),indicators,8,(p,i) => {
      p.position.set(0,(Math.floor(i/2)%2-.5)*(i<4?.56:.75),(i%2-.5)*.84);
    });
    return head;
  });
  const facing = new T.Quaternion(), sun = vector(-.09,.03,-.94).normalize();
  const eye = vector(-.25,.62,.74).normalize().multiplyScalar(1.23);
  const turns = new T.Quaternion().setFromUnitVectors(sun,eye.clone().normalize().negate());
  function draw(camera,seconds,part,fineness,swell) {
    // The score crests halfway through the stroke. Both heads decelerate
    // into their receivers before the lens pulls away from the new span.
    const dock = T.MathUtils.clamp(2*swell,.58,.73);
    const travel = ease(0,dock,part), pull = ease(.55,1.17,part);
    const along = 1.39+travel*(half-.83-nozzle*size-1.39);
    cooling.value = 1-ease(dock,dock+.17,part);
    indicators.color.setRGB(2.8,1.1,.24).multiplyScalar(.13+.87*cooling.value);
    front.value = along + nozzle*size + .025*rail.section;
    for (let i=0;i<2;i++) {
      const side = 2*i-1, phase = seconds*3+i;
      heads[i].position.x=side*(along+nozzle*size);
      const height = 1.24+.058*Math.sin(phase);
      const welding = 1-ease(dock-.03,dock+.06,part);
      const pulse = .55+welding*(.97+.18*Math.cos(phase*1.5));
      arcs.value.setComponent(i,welding*pulse);
      weavers.pose(i,vector(side*along,0,rail.top+height*size),facing,{
        draw:side*nozzle, wheel:side*along/(size*.102), height,
        tilt:.27+.09*Math.sin(phase), phase, welding, pulse,
      });
    }
    inspections.forEach((run,i) => run(weavers,i+2,seconds,part));
    weavers.finish();
    deploy(part);
    camera.fov=38;
    camera.updateProjectionMatrix();
    const far = 6.4+5.66*travel**1.53+30*pull*pull;
    view(camera,[.12*far*(1-2*part),-(.59-.10*part)*far,(.81+.07*part)*far],[1.15*pull,-1.9*pull,.31],-.16+.28*part);
    light.follow(shell,camera,seconds,{eye:eye.toArray(),turns,built:[0,0,1,-.7],
      vague:true,detail:[.32,.48,.75][fineness],halo:.08,starGain:.53,grain:1.1,nights:1.32,vignette:.08});
  }
  return {root,draw};
}
