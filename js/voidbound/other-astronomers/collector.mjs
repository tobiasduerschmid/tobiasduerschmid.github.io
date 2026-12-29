// The small shutter assemblies copy the pattern of the large fields in
// the earlier films. Flatten one real field in its own rail coordinates.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { mirrors, parts, rows } from '../cathedral-shape.mjs';
import { copies, vector } from './set.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

function pattern(edge, high) {
  const [x,y,z, ...axes] = parts.rail[0].place;
  const basis = new T.Matrix4().makeBasis(...[0,3,6].map(i => vector(...axes.slice(i,i+3))));
  const intoField = basis.setPosition(x,y,z).invert();
  const local = new T.Vector3();
  const corners = [], bary = [], pivots = [];
  for(let k=0;k<rows*rows*10;k+=10) {
    const first = corners.length;
    for(let i=0;i<3;i++) {
      local.fromArray(mirrors,k+3*i).applyMatrix4(intoField);
      corners.push(local.x*edge,local.y*high,0);
      bary.push(+(i===0),+(i===1),+(i===2));
    }
    const centre = axis => (corners[first+axis]+corners[first+axis+3]+corners[first+axis+6])/3;
    for(let i=0;i<3;i++) pivots.push(centre(0),centre(1),mirrors[k+9]);
  }
  const cell = new T.BufferGeometry();
  for (const [name,values] of [['position',corners],['bary',bary],['pivot',pivots]]) {
    cell.setAttribute(name,new T.Float32BufferAttribute(values,3));
  }
  return cell;
}

// Each shutter swings about its own centroid on a common shaft. The
// neighbouring ranks remain open, with sky visible between their edges.
function coating(travel, sun) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ travel, sun:{value:sun} },
    vertexShader:`
      attribute vec3 pivot, bary;
      uniform float travel;
      varying vec3 ray, side, weight;
      varying float lot;
      void main() {
        vec3 base = instanceMatrix[3].xyz;
        float next = .46 + .18*abs(pivot.x)/5.7 + .15*pivot.y/9.8;
        bool fresh = dot(base.xy,base.xy)<1.;
        float turn = fresh ? 1.54 - 1.46*smoothstep(next,next+.26,travel)
                           : 1.54 - .34*smoothstep(.12,1.,.5+.5*sin(.27*base.x+.14*base.y));
        float ct = cos(turn), st = sin(turn);
        vec2 d = (position.xy-pivot.xy)*.985;
        if(fresh) d.y *= smoothstep(next-.12,next+.035,travel);
        vec3 point = vec3(pivot.xy+d*vec2(1.,ct),st*d.y);
        vec4 p = modelMatrix * instanceMatrix * vec4(point,1.);
        ray = p.xyz-cameraPosition;
        side = mat3(modelMatrix * instanceMatrix) * vec3(0.,-st,ct);
        lot = pivot.z;
        weight = bary;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader:`
      uniform vec3 sun;
      varying vec3 ray, side, weight;
      varying float lot;
      ${finishFor()}
      void main() {
        vec3 v = normalize(ray), n = normalize(side);
        ${engrave(`
          // Each stretched foil dips between its three pivots. A row of
          // bonded strips tugs the reflected sun very slightly out of round.
          vec3 strips=weight*31.415926;
          vec3 ripple=sin(strips)*(1.-smoothstep(vec3(.36),vec3(2.8),fwidth(strips)));
          vec3 tangent=normalize(cross(n,abs(n.x)<.95?vec3(1.,0.,0.):vec3(0.,1.,0.)));
          n=normalize(n+.0025*(tangent*(ripple.y-ripple.z)+cross(n,tangent)*ripple.x));
        `)}
        vec3 r = reflect(v,n);
        float slope = abs(dot(n,v));
        float film = 2.4*slope+.35*lot+dot(r,vec3(.3,.52,.17));
        vec3 tint = .5+.5*cos(6.2831853*(film*vec3(1.,.86,.72)+vec3(.62,.40,.10)));
        vec3 sky = vec3(.0019,.004,.016)*(.45+1.5*tint*vec3(1.5,.7,1.5));
        float cloud = dot(r,vec3(.55,.81,-.18))+.36+.06*sin(14.*r.y);
        sky += vec3(.012,.011,.044)*exp(-32.*cloud*cloud);
        vec3 gold = vec3(1.,.34,.059);
        float separation = length(r-sun);
        float disc = 1.-smoothstep(.38,.45,separation);
        vec3 metal = sky*(.66+.43*lot)+gold*(disc*(1.3+lot)+.28*exp(-9.*abs(separation-.41)));
        // Small joined plates and the narrow, polished seams of the large
        // mirrors. Fade hairlines into their mean before they start to alias.
        vec3 w = max(fwidth(weight),vec3(.0001)), px = weight/w;
        float foot = max(w.x,max(w.y,w.z));
        float edge = min(px.x,min(px.y,px.z));
        vec3 inside = abs(fract(weight*5.+.5)-.5)/w/5.;
        float joint = min(inside.x,min(inside.y,inside.z));
        float detail = 1.-smoothstep(.012,.065,foot);
        metal *= 1.-.42*detail*exp(-joint*joint*3.);
        metal += gold*.075*detail*exp(-dot(inside,inside)*.44);
        float hem = exp(-edge*edge*2.6)*(1.-smoothstep(.08,.37,foot));
        float knot = (1.-max(weight.x,max(weight.y,weight.z)))/foot;
        float glint = .26+.74*max(0.,dot(r,-normalize(sun+vec3(.65,0.,0.))));
        metal += gold*(hem*(.052+.31*glint)+.84*exp(-knot*knot*.45));
        ${engrave(`
          float cladding=1.-smoothstep(.011,.042,foot);
          float foil=lineAt(dot(weight,vec3(41.,136.,-23.))+lot);
          float patina=mineral(weight*12.+lot*31.);
          metal*=1.+cladding*(.024*foil+.078*(patina-.5));
          metal+=cladding*.008*tint*(1.-disc);
        `)}
        gl_FragColor = vec4(metal,1.);
      }`
  });
}

export function shutters(root, fields, edge, sun, shaftDepth) {
  const altitude = Math.sqrt(3)*edge/2, travel = {value:0};
  // Inset the field from the girder, with room for a turning mirror.
  const inset = .82;
  copies(root,pattern(edge*inset,altitude*inset),coating(travel,sun),fields.length,(p,i) => {
    const { x, y, sign } = fields[i];
    p.position.set(x,y+sign*altitude*(1-inset)/3,shaftDepth);
    p.rotation.z = sign<0 ? Math.PI : 0;
  });
  const shafts = [];
  for (const {x,y,sign} of fields) {
    for(let row=0;row<rows;row++) for(const down of [0,1]) {
      if(row+down===rows) continue;
      const h = (1-inset)/3+inset*(row+(1+down)/3)/rows;
      shafts.push([x,y+sign*altitude*h,edge*(1-h)]);
    }
  }
  const rail = new T.MeshStandardMaterial({color:0x9a6031,metalness:.72,roughness:.27});
  copies(root,new T.CylinderGeometry(.009,.009,1,opticsSize(5,18)),rail,shafts.length,(p,i) => {
    const [x,y,width] = shafts[i];
    p.rotation.z = Math.PI/2;
    p.scale.y = width;
    p.position.set(x,y,shaftDepth);
  });
  if (film.ultra) {
    // Each axle slides into a tapered bearing at either end of its rail.
    copies(root,new T.CylinderGeometry(.012,.026,.056,16),rail,2*shafts.length,(p,i) => {
      const [x,y,width] = shafts[Math.floor(i/2)], side=i%2 ? 1 : -1;
      p.rotation.z=side*Math.PI/2;
      p.position.set(x+side*(width*.5-.028),y,shaftDepth);
    });
  }
  return progress => { travel.value=progress; };
}
