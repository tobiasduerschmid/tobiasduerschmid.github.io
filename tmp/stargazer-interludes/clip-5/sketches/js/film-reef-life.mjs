// What lives in the reef: kelp, fans, corals, plates, sponges and turf on the rock, small swarms, and single bells that drift.
// tools/models/reef_life.py makes the shapes and has found the places. The growing edges fluoresce in the blue light that reaches the terraces.
import * as T from '/three/three.module.js';
import { picture, masterModel, masterTexture } from '/js/assets.mjs';
import { shapes } from '/js/reef-store.mjs';
import { sequence } from '/js/sea.mjs';
import { castsForAll, measured, patched, shared, threeWays } from '/js/reef-surface.mjs';
import { film, opticsSize } from '/js/light-fineness.mjs';
import { engrave, finishFor, organic } from '/js/surface-detail.mjs';

// All living colours of the reef, linear: the body, its growing ends, and a second kind of the same species.
const kinds = {
  cup:    { body:[.006,.033,.075], tip:[.032,.17,.19], other:[.010,.070,.074], thin:.26, sway:0, relief:.46, far:[7,135] },
  kelp:   { body:[.047,.138,.040], tip:[.26,.30,.055], other:[.023,.116,.088], thin:1.5, sway:.85, relief:.15, far:[8,55] },
  fan:    { body:[.32,.043,.055], tip:[.60,.19,.115], other:[.192,.036,.138], thin:.5, sway:.10, relief:0, far:[6,30] },
  branch: { body:[.16,.098,.175], tip:[.52,.47,.61], other:[.036,.165,.148], thin:.3, sway:0, relief:.5, far:[3.5,26] },
  plate:  { body:[.065,.066,.105], tip:[.39,.42,.38], other:[.21,.059,.088], thin:.4, sway:0, relief:.8, far:[4,26] },
  sponge: { body:[.32,.124,.018], tip:[.48,.33,.11], other:[.24,.065,.068], thin:.5, sway:0, relief:1, far:[4,24] },
  tuft:   { body:[.085,.075,.026], tip:[.26,.20,.085], other:[.130,.066,.045], thin:1.2, sway:.10, relief:0, far:[5,18] },
  mound:  { body:[.140,.120,.075], tip:[.30,.26,.17], other:[.150,.085,.065], thin:.1, sway:0, relief:.5, far:[5,28] },
  boulder:{ body:[.045,.047,.044], tip:[.10,.09,.07], other:[.060,.050,.040], thin:0, sway:0, relief:1.2, far:[6,36] },
};
const vec = v => 'vec3(' + v.map(x => x.toFixed(4)).join() + ')';

/** The slow swell bends everything from its foot. Each blade follows in its own time. */
const swell = amount => `
  #ifdef USE_INSTANCING
  {
    vec3 stands=instanceMatrix[3].xyz; mat3 own=mat3(instanceMatrix); float h=life.r, late=stands.x*.13+stands.z*.09;
    float push=sin(seconds*.52-late-h*1.1)+.35*sin(seconds*.93-late*1.7+life.g*2.), side=.45*sin(seconds*.41-late*1.3-h*1.6+1.);
    vec3 bend=(vec3(.94,0.,.34)*(push+.55)+vec3(-.34,0.,.94)*side)*h*h*${amount.toFixed(3)};
    bend.y-=dot(bend.xz,bend.xz)*.16;
    transformed+=bend*own/dot(own[0],own[0]);
    transformed+=objectNormal*sin(seconds*1.15+life.g*40.+h*9.)*.05*h*${Math.min(1, amount).toFixed(3)};
  }
  #endif`;

// Anchor the fine markings in the plant itself, before it bends in the swell.
function markings(kind) {
  if (!film.ultra) return '';
  if (kind === 'kelp' || kind === 'tuft') return `
    float sideOfBlade=abs(lives.b-.5);
    float spine=exp(-36.*sideOfBlade);
    float ribs=lineAt(lives.r*228.-sideOfBlade*8.+lives.g*4.);
    float veins=lineAt(lives.b*64.+sin(22.*lives.r));
    reliefMark=.29*spine+.11*ribs+.08*veins;
    flesh*=vec3(1.+.7*reliefMark,1.+reliefMark,1.-.15*reliefMark);`;
  if (kind === 'plate' || kind === 'fan') return `
    float lines=lineAt(lives.r*160.+mineral(rooted*18.)*3.);
    float growing=smoothstep(.2,.95,openness.a);
    reliefMark=.08*lines+.52*pores*growing;
    flesh*=1.+reliefMark*vec3(1.15,1.,.85);`;
  return `
    // Pale ridges rim each pore. Sponges have deeper, darker openings.
    float halo=smoothstep(.51,.67,specks)*reading;
    reliefMark=.19*halo-${kind==='sponge' ? '.65' : '.37'}*pores;
    flesh*=1.+reliefMark;`;
}

function skin(kind, maps, mineral) {
  const { body, tip, other, thin, sway, relief } = kinds[kind], moves = sway ? swell(sway) : '';
  const vertexDeclare = 'attribute vec4 life;uniform float seconds;\n';
  const material = measured(new T.MeshStandardMaterial({ roughness:.72, metalness:0, side:T.DoubleSide }));
  const colonies = maps.calices && !['kelp','tuft','boulder'].includes(kind);
  // The local recorder has no separate archive of basalt measurements.
  const stone = kind==='boulder' && mineral?.declaration ? mineral : null;
  if (colonies) material.defines.COLONIES=1;
  if (sway) material.userData.contactMotion={
    seconds:shared.seconds, code:moves, inputs:['position','normal','life'],
    localMargin:.051*sway, worldMargin:swellReach(sway)
  };
  patched(material, 'living ' + kind, {
    uniforms:stone ? { ...maps, ...stone.uniforms } : maps, declare:'varying vec3 livesAt,livesUp;centroid varying vec4 lives;flat varying float own;\n'+engrave('varying vec3 rooted;\n'), vertexDeclare,
    vertex:{ begin_vertex:moves, project_vertex:`
      vec4 placed=vec4(transformed,1.);vec3 turnedUp=objectNormal;own=.5;
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;turnedUp=mat3(instanceMatrix)*turnedUp;own=fract(instanceMatrix[3].x*7.31+instanceMatrix[3].z*3.17);
      #endif
      ${engrave('rooted=position+vec3(own);')}
      livesAt=(modelMatrix*placed).xyz;livesUp=turnedUp;lives=life;` },
    fragmentDeclare:`uniform float day;uniform sampler2D rockMap,growthMap;${threeWays}\nvec3 slope,flesh;${finishFor()}
      ${colonies ? organic+'uniform sampler2D calices;\n' : ''}
      ${stone ? stone.declaration : ''}`,
    fragment:{
      color_fragment:`
        vec3 n=normalize(livesUp+vec3(1e-4)),w=facing(n);
        afar=distance(livesAt,cameraPosition)>4.5*relief_;
        vec4 fine=relief(growthMap,livesAt*2.3,n,w);
        flesh=mix(${vec(body)},${vec(other)},smoothstep(.35,.65,own));
        flesh=mix(flesh,${vec(tip)},openness.a*(.55+.45*fine.a));
        flesh*=(.62+.75*fine.a)*(.75+.5*fract(own*13.));
        ${kind === 'kelp' ? 'flesh*=.75+.5*lives.g; flesh=mix(flesh,flesh*.45,smoothstep(.10,.0,abs(lives.b-.5))); flesh=mix(flesh,vec3(.24,.21,.14),.55*smoothstep(.62,.78,fine.a+.12*lives.r));' : ''}
        ${kind === 'boulder' ? 'flesh=mix(flesh,vec3(.20,.17,.11),smoothstep(.45,.75,fine.a*.6+.5*n.y));' : ''}
        ${engrave(`
        float specks=mineral(rooted*73.), reading=seenAt(rooted*73.);
        float pores=smoothstep(.64,.81,specks)*reading, reliefMark=0.;
        ${markings(kind)}
        #ifdef COLONIES
          vec4 coral=grownOn(calices,rooted*1.34);
          float centres=coral.b-.264;
          flesh*=1.+centres*vec3(.48,.35,.29);
          reliefMark+=centres;
          specks+=coral.a-.33;
        #endif
        `)}
        diffuseColor.rgb=flesh;slope=fine.xyz*${relief.toFixed(2)};
        ${stone ? 'float polish=.82;mineralFace(livesAt,n,w,openness.a,own,diffuseColor.rgb,slope,polish);' : ''}`,
      roughnessmap_fragment:stone ? 'roughnessFactor=polish;' : '',
      emissivemap_fragment: kind === 'cup' ? `
        // Dark peacock cups. A few of the oldest lips lose their blue pigment.
        // Subpixel silhouettes can extrapolate past the edge under multisampling.
        float age=clamp(own,0.,1.), hue=clamp(lives.g,0.,1.), edgeGlow=clamp(openness.a,0.,1.);
        float blush=smoothstep(.82,.96,age)*smoothstep(.53,.76,hue);
        vec3 lip=mix(vec3(.009,.36,.56),vec3(.015,.86,.68),hue);
        lip=mix(lip,vec3(1.75,.63,.09),blush);
        totalEmissiveRadiance+=lip*(.12+.88*day)*(.48+.5*age)*(.01+.94*edgeGlow*edgeGlow*edgeGlow);` : ['fan','branch','plate'].includes(kind) ? `
        float polyp = smoothstep(.54,.95,openness.a);
        totalEmissiveRadiance += flesh*polyp*polyp*(.22+.55*day);` : '',
      normal_fragment_maps:`
        normal=normalize(normal+mat3(viewMatrix)*(slope-n*dot(slope,n))*(gl_FrontFacing?1.:-1.));
        ${engrave(`normal=raisedBy(normal,-vViewPosition,.0017*specks,reading);
        roughnessFactor=clamp(roughnessFactor-.19*reliefMark,.24,.98);`)}`,
      // Thin flesh lets the sun through: from the dark side a blade is brighter and warmer than from the lit one.
      lights_fragment_begin:thin ? `
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse+=directLight.color*max(dot(-geometryNormal,directLight.direction)*.8+.2,0.)*openness.b*flesh*vec3(1.25,1.1,.5)*${(thin/Math.PI).toFixed(3)};
        #endif` : '',
    },
  });
  const depth = sway > .5 ? patched(new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking, side:T.DoubleSide }), 'living depth ' + kind, { vertexDeclare:vertexDeclare, vertex:{ begin_vertex:'vec3 objectNormal=normal;' + moves } }) : undefined;
  return { material, depth };
}

// The road took a different course after the reef was planted. Limit the
// fronds' height once, in the same fully diverted current as the passengers.
// The bend in swell() is in world metres even for the smaller plants.
function swellReach(sway) {
  const drift = sway*Math.hypot(1.9,.45)*Math.hypot(.94,.34);
  return Math.hypot(drift,.16*drift*drift);
}
function besideChannel(clearance) {
  const margin = swellReach(kinds.kelp.sway)+.08;
  return at => clearance(at)-margin;
}

function plantings(places, room, reach) {
  const up = new T.Vector3(0,1,0), grows = new T.Vector3(), turn = new T.Quaternion(), spin = new T.Quaternion(), size = new T.Vector3();
  return places.map(([x,y,z,a,b,c,angle,scale]) => {
    turn.setFromUnitVectors(up, grows.set(a,b,c).normalize()).multiply(spin.setFromAxisAngle(up, angle));
    const at = new T.Vector3(x,y,z);
    if (room) {
      const allowed = room(at)/reach;
      if (allowed < .45*scale) return null;
      scale = Math.min(scale, allowed);
    }
    return { at, scale, fine:false, matrix:new T.Matrix4().compose(at, turn, size.setScalar(scale)) };
  }).filter(Boolean);
}

/** Choose the plants and their size once along the entire camera path. Only visibility depends on the current frame. */
function bed(scene, shapes, { material, depth }, plants, [near, last], shadows) {
  const size = new T.Vector3(), ball = new T.Sphere();
  const reach = shapes[0].boundingSphere.radius+shapes[0].boundingSphere.center.length(), drawn = shapes.map((shape, i) => {
    const mesh = new T.InstancedMesh(shape, material, plants.length);
    mesh.frustumCulled = false;
    mesh.userData.throwsShadow = shadows && i === 1;
    // Camera culling packs visible plants into new slots. Preserve the
    // identity of each stem when following its motion between exposures.
    mesh.userData.instanceKeys = [];
    if (i === 1) castsForAll(mesh);
    if (depth) mesh.customDepthMaterial = depth;
    scene.add(mesh);
    return mesh;
  });
  const garden = [], shadowOnly = [];
  let decided, detail;
  return (eye, view, fineness, way) => {
    shadowOnly.length = 0;
    const filled = [0,0], sees = last*[.45,.7,1][fineness], whole = near*[0,.55,film.ultra ? 2.2 : 1][fineness];
    if (decided !== way || detail !== fineness) {
      garden.length = 0;
      for (const [id, plant] of plants.entries()) {
        let nearest = Infinity;
        for (const point of way) nearest = Math.min(nearest, point.distanceToSquared(plant.at));
        if (nearest >= sees*sees) continue;
        const distance = Math.sqrt(nearest);
        const fade = T.MathUtils.smoothstep(sees-distance, 0, sees*.2);
        plant.fine = distance < whole*Math.max(1, plant.scale*.8);
        // Scale from the original transform, including when seeking back from another shot.
        plant.pose = fade === 1 ? plant.matrix : plant.matrix.clone().scale(size.setScalar(Math.max(.01, fade)));
        garden.push({id, plant});
      }
      decided = way;
      detail = fineness;
    }
    for (const { id, plant:{ at, scale, pose:matrix, fine } } of garden) {
      const far = eye.distanceTo(at);
      ball.center.copy(at);
      ball.radius = reach*scale+2.5+.06*far;
      // An offscreen frond can still shade a visible rock. Keep one coarse
      // caster per plant throughout the shot, independent of the eye frustum.
      const visible = view.intersectsSphere(ball);
      if (shadows && (!visible || fine)) shadowOnly.push(matrix);
      if (!visible) continue;
      const level = fine ? 0 : 1;
      const slot = filled[level]++;
      drawn[level].userData.instanceKeys[slot] = id;
      drawn[level].setMatrixAt(slot, matrix);
    }
    const all = filled[1]+shadowOnly.length;
    shadowOnly.forEach((matrix, i) => drawn[1].setMatrixAt(filled[1]+i, matrix));
    Object.assign(drawn[1].userData, { shown:filled[1], all });
    drawn.forEach((mesh, i) => {
      const kept = i ? all : filled[0];
      mesh.count = filled[i];
      mesh.visible = kept > 0;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, kept*16);
      mesh.instanceMatrix.needsUpdate = true;
    });
  };
}

/** The player's compact cups. The recorder builds its own shells in reef-cups.mjs. */
function cups(fine) {
  const sides = fine ? 16 : 6, points = [], light = [], life = [], faces = [];
  // Height, radius and fluorescence from root to lip and back into the hollow.
  const profile = fine ? [[-.15,.07,0],[.46,.115,.03],[.82,.20,.22],[.97,.275,.7],[1,.28,1],[.975,.25,.82],[.78,.16,.03],[.60,.01,0]]
                       : [[-.15,.07,0],[.76,.169,.07],[1,.28,1],[.60,.01,0]];
  for (let i = 0; i < 6; i++) {
    const angle = 2.4*i, spread = .31*Math.sqrt(i), height = i ? .34+.49*Math.sin(i*4)**2 : .98;
    for (const [j,[h,r,edge]] of profile.entries()) for (let k = 0; k < sides; k++) {
      const a = k*2*Math.PI/sides, flute = Math.cos(5*a+i), radius = r*(1+.09*flute);
      const lean = spread*(.3+.7*h);
      points.push(lean*Math.cos(angle)+radius*Math.cos(a), h*height+(.056*flute+.12*Math.cos(a-angle))*edge, lean*Math.sin(angle)+radius*Math.sin(a));
      light.push(.4+.5*h,.22+.7*h,edge,edge);
      life.push(h,(i*.63+.43)%1,0,0);
      if (j) {
        const u = points.length/3-1, v = k+1 < sides ? u+1 : u+1-sides;
        faces.push(u-sides,u,v-sides, v-sides,u,v);
      }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setAttribute('light', new T.Float32BufferAttribute(light, 4));
  shape.setAttribute('life', new T.Float32BufferAttribute(life, 4));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  shape.computeBoundingSphere();
  return shape;
}

/** A small swimmer of the reef: a lens with a long fin above and below, no head to speak of. */
function littleOne() {
  const points = [], index = [], rings = 7, around = 5;
  for (let i = 0; i <= rings; i++) {
    const q = i/rings, body = Math.sin(Math.PI*Math.min(1,q*1.12))**.8*(q < .9 ? 1 : 0)+.03, fin = q > .82 ? (q-.82)*3.2 : 0;
    for (let k = 0; k < around; k++) {
      const a = k/around*Math.PI*2;
      points.push(.062*body*Math.cos(a), (.13*body+fin*.62)*Math.sin(a), q-.45);
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < around; k++) {
    const a = i*around+k, b = i*around+(k+1)%around;
    index.push(a,b,a+around, b,b+around,a+around);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return {
    shape,
    flick:'transformed.x+=.12*sin(seconds*7.+ownIn.w-position.z*4.5)*smoothstep(-.3,.6,position.z);',
    fragment:{ emissivemap_fragment:'totalEmissiveRadiance+=schoolGleam;' },
  };
}

// Each swarm goes round its own place: middle, how wide, how many seconds for one round, how many swim in it.
const swarms = [
  { at:[-5,-8,42], wide:[7,1.8,8], round:71, many:420, phase:.2 },
  { at:[9,-17,46], wide:[5,1.2,7], round:58, many:260, phase:2.4 },
  { at:[-21,-9,26], wide:[7,2.5,6], round:83, many:320, phase:4.1 },
];
function shoals(scene, { shape, declare = '', bend = '', flick, fragment }) {
  const many = swarms.reduce((n, s) => n+s.many, 0), random = sequence(19), mesh = new T.InstancedMesh(shape, undefined, many), place = [], own = [];
  for (const { at, wide, round, many:n, phase } of swarms) for (let i = 0; i < n; i++) {
    const a = random()*Math.PI*2, b = Math.acos(2*random()-1), r = Math.cbrt(random());
    place.push(...at, Math.PI*2/round, ...wide, phase-.30*r*Math.sin(b)*Math.cos(a));
    own.push(r*Math.cos(b)*1.1, r*Math.sin(b)*Math.sin(a)*1.0, .075+.05*random(), random()*6.28);
  }
  const data = new T.InstancedInterleavedBuffer(new Float32Array(place), 8);
  shape.setAttribute('roundIn', new T.InterleavedBufferAttribute(data, 4, 0));
  shape.setAttribute('wideIn', new T.InterleavedBufferAttribute(data, 4, 4));
  shape.setAttribute('ownIn', new T.InstancedBufferAttribute(new Float32Array(own), 4));
  mesh.material = patched(new T.MeshStandardMaterial({ color:0x8bcabe, roughness:.26, metalness:.53 }), 'little ones', {
    declare:'varying vec3 schoolGleam;\n'+declare,
    vertexDeclare:`attribute vec4 roundIn,wideIn,ownIn;uniform float seconds;
      vec3 roundOf(float t){float a=t*roundIn.w+wideIn.w;return roundIn.xyz+wideIn.xyz*vec3(sin(a)+.25*sin(2.*a+1.),sin(1.7*a),cos(a)+.2*sin(3.*a));}
      mat3 swims(){float t=seconds;vec3 f=normalize(roundOf(t+.8)-roundOf(t-.8)+.10*vec3(sin(t*.7+ownIn.w),sin(t*.9+ownIn.w*2.),0.)),s=normalize(cross(vec3(0.,1.,0.),-f));return mat3(s,cross(-f,s),-f);}\n`,
    // Scales catch a moving band of blue-green along each flank as the school turns.
    fragmentDeclare:finishFor(),
    fragment,
    vertex:{
      beginnormal_vertex:`
        ${bend}
        mat3 facingSchool=swims();
        objectNormal=facingSchool*objectNormal;
        vec3 centerOfSchool=roundOf(seconds);
        float glint=abs(dot(facingSchool[0],normalize(cameraPosition-centerOfSchool)));
        schoolGleam=mix(vec3(.011,.18,.20),vec3(.92,.61,.17),smoothstep(.67,.94,glint))*(.15+.57*glint*glint);`,
      begin_vertex:`
        ${flick}
        transformed=facingSchool*(transformed*ownIn.z*2.2+vec3(ownIn.x,ownIn.y,0.)*1.5+.12*vec3(sin(seconds*.8+ownIn.w),cos(seconds*.6+ownIn.w*3.),0.))+centerOfSchool;`,
    },
  });
  mesh.frustumCulled = false;
  mesh.userData.throwsShadow = false;
  scene.add(mesh);
  return mesh;
}

/** Bells that let themselves be carried. One sees mostly their edge and the threads below it. */
function bells(scene, format) {
  const profile = [[.02,.30],[.16,.285],[.28,.23],[.36,.14],[.39,.03],[.375,-.03],[.33,.02],[.26,.12],[.14,.19],[.02,.21]].map(p => new T.Vector2(...p));
  const curve = new T.SplineCurve(profile), threads = [], random = sequence(77);
  const forms = (format.capture ? [[opticsSize(56,80),opticsSize(80,128)]] : [[10,16],[16,28],[30,48]].slice(0,format.best+1))
    .map(([rows,sides]) => new T.LatheGeometry(curve.getPoints(rows),sides));
  for (let k = 0; k < 24; k++) for (let j = 0; j < 22; j++) for (const q of [j,j+1]) {
    const a = k/24*Math.PI*2, r = .37-.004*q;
    threads.push(r*Math.cos(a), -.02-q*(.035+.012*(k%3)), r*Math.sin(a));
  }
  const strings = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(threads, 3));
  const move = `
    float beat=sin(seconds*1.1+offset*6.28), low=max(0.,-p.y);
    p.xz*=1.-.10*beat*smoothstep(.3,-.05,p.y); p.y*=1.+.08*beat;
    p.xz+=vec2(sin(seconds*.7-low*4.+offset*9.),cos(seconds*.6-low*3.+offset*5.))*.10*low;`;
  const make = (line, strength) => new T.ShaderMaterial({
    uniforms:{ ...shared, offset:{ value:0 } }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:`uniform float seconds; attribute float offset_; varying float rim,far; varying vec3 at; void main(){
      float offset=offset_; vec3 p=position; ${move}
      vec4 v=modelViewMatrix*instanceMatrix*vec4(p,1.); far=length(v.xyz); at=position;
      rim=${line ? '1.' : 'pow(max(0.,1.-abs(dot(normalize(normalMatrix*mat3(instanceMatrix)*normal),normalize(v.xyz)))),2.2)'}; gl_Position=projectionMatrix*v; }`,
    fragmentShader:`${finishFor()}uniform float day; varying float rim,far; varying vec3 at; void main(){
      float folds=.6+.4*cos(atan(at.z,at.x)*12.);
      ${!line ? engrave(`
      // Twelve meridional canals subdivide into finer luminous ribs.
      float rib=lineAt(atan(at.z,at.x)*48.+1.3*sin(at.y*28.));
      folds*=1.+.25*rib+.19*lineAt(at.y*168.);`) : ''}
      gl_FragColor=vec4(vec3(.30,.62,.46)*(.05+day)*rim*${line ? '1.' : 'folds'}*${strength}*exp(-far*.075)*smoothstep(1.,2.5,far)${line ? '*smoothstep(-1.05,0.,at.y)' : ''},1.); }`,
  });
  const places = Array.from({ length:16 }, () => ({ at:[-26+random()*46, -16+random()*15, 6+random()*60], size:.55+random()*.9, own:random() })), pose = new T.Object3D();
  const own = new T.InstancedBufferAttribute(new Float32Array(places.map(p => p.own)), 1);
  for (const form of forms) form.setAttribute('offset_', own);
  const hoods = new T.InstancedMesh(forms.at(-1), make(false, '.55'), places.length), tails = new T.InstancedBufferGeometry();
  hoods.userData.forms = forms;
  tails.setAttribute('position', strings.attributes.position);
  tails.setAttribute('offset_', own);
  tails.instanceCount = places.length;
  const matrix = new T.InstancedBufferAttribute(new Float32Array(places.length*16), 16), lines = new T.LineSegments(tails, make(true, '.16'));
  lines.material.vertexShader = lines.material.vertexShader.replace('attribute float offset_;', 'attribute float offset_; attribute vec4 m0,m1,m2,m3;').replace('instanceMatrix', 'mat4(m0,m1,m2,m3)');
  const shared4 = new T.InstancedInterleavedBuffer(matrix.array, 16);
  [0,1,2,3].forEach(i => tails.setAttribute('m'+i, new T.InterleavedBufferAttribute(shared4, 4, i*4)));
  hoods.frustumCulled = lines.frustumCulled = false;
  scene.add(hoods, lines);
  const bounds = new T.Sphere(pose.position,2);
  return (time,view,fineness) => {
    hoods.geometry = forms[fineness] ?? forms.at(-1);
    let used = 0;
    places.forEach(({ at, size, own:o }) => {
      pose.position.set(at[0]+.045*time+Math.sin(time*.08+o*6)*1.2, at[1]+.7*Math.sin(time*.06+o*9), at[2]+Math.cos(time*.05+o*4));
      if (!view.intersectsSphere(bounds)) return;
      const i = used++;
      own.setX(i,o);
      pose.rotation.set(.28*Math.sin(time*.11+o*7), o*6.28, .28*Math.cos(time*.09+o*5));
      pose.scale.setScalar(size);
      pose.updateMatrix();
      hoods.setMatrixAt(i, pose.matrix);
      pose.matrix.toArray(matrix.array, i*16);
    });
    hoods.count = tails.instanceCount = used;
    hoods.instanceMatrix.needsUpdate = shared4.needsUpdate = own.needsUpdate = true;
  };
}

export async function reefLife(scene, rest, format, clearance) {
  const [made, rock, growth] = await Promise.all([shapes('reef-life', rest), picture('reef-rock'), picture('reef-growth')]), maps = { rockMap:{ value:rock }, growthMap:{ value:growth } };
  const calices=await masterTexture('reef-polyps');
  if (calices) maps.calices={ value:calices };
  const mineral = film.ultra && await import('/js/reef-minerals.mjs').then(m=>m.seabed(false));
  const skins = {};
  const room = besideChannel(clearance);
  const beds = Object.entries(made.about.places).map(([name, places]) => {
    const kind = name.split('-')[0];
    skins[kind] ??= skin(kind, maps, mineral);
    const levels = [made[name+'-0'], made[name+'-1']];
    const reach = Math.max(...levels.map(({boundingSphere:b}) => b.center.length()+b.radius));
    const plants = plantings(places, kind === 'kelp' && room, reach);
    return bed(scene, levels, skins[kind], plants, kinds[kind].far, kind !== 'tuft');
  });
  // Low pockets along the outer terraces. Keep the wall behind the swimmers and the house foundations bare.
  // Each patch gives its centre in x, z and the two radii. Outer cups grow progressively smaller.
  const gardens = [
    [-21,16,6,4], [-9,12,4,3], [-15,31,5,5], [-8,36,5,3],
    [-2,26,4.5,4], [5,34,6,4], [17,19,4,5],
    [-21,46,5,4], [-7,49,6,5], [1,58,4,7], [23,55,6,5],
  ];
  const colonies = [];
  for (const [name, places] of Object.entries(made.about.places)) {
    if (name.startsWith('tuft')) continue;
    for (const [x,y,z,a,b,c,angle,scale,seed] of places) {
      if (y > -16 || y < -31 || seed < .14) continue;
      for (const [cx,cz,rx,rz] of gardens) {
        const distance = ((x-cx)/rx)**2+((z-cz)/rz)**2;
        if (distance >= 1) continue;
        const size = (.50+.38*scale+.75*seed*seed)*(1-.42*distance);
        colonies.push([x,y,z,a,b,c,angle,size]);
        break;
      }
    }
  }
  const plants = plantings(colonies);
  const coral = film.ultra ? (await import('/js/reef-cups.mjs')).recordingCups(plants, maps, await masterModel('reef-ground'))
    : [{ ...skin('cup', maps), forms:[cups(true), cups(false)], plants }];
  for (const group of coral) beds.push(bed(scene, group.forms, group, group.plants, kinds.cup.far, film.ultra));
  const swimmer = film.ultra ? (await import('/js/reef-shoal.mjs')).recordingSwimmer() : littleOne();
  const fish = shoals(scene, swimmer);
  const drift = bells(scene, format), view = new T.Frustum(), seen = new T.Matrix4(), eye = new T.Vector3(), ahead = new T.Vector3();
  // What is in the picture is chosen anew only when the camera has moved half a metre or turned by about two degrees. Until then the margins of the beds are enough.
  let chosen, path;
  return ({ time, camera, way, fineness = 2 }) => {
    eye.copy(camera.position).multiplyScalar(2).round().multiplyScalar(.5);
    camera.getWorldDirection(ahead).multiplyScalar(25).round();
    const now = [...eye, ...ahead, fineness, Math.round(camera.fov), camera.aspect].join();
    fish.count = Math.round(fish.instanceMatrix.count*[.35,.7,1][fineness]);
    if (now !== chosen || path !== way) {
      chosen = now;
      path = way;
      view.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const show of beds) show(eye, view, fineness, way);
    }
    drift(time,view,fineness);
  };
}
