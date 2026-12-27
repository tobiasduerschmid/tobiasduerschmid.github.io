// The city: towers of round storeys, each closed above and below by twelve petals. tools/models/reef_city.py makes them and says where they stand.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { shapes } from './reef-store.mjs';
import { castsForAll, measured, patched, threeWays } from './reef-surface.mjs';

// Up to so many metres from the way of the camera a storey is drawn in its near form, and up to so many in its middle form. Beyond that it is a closed drum with
// painted ribs. The list has one entry for each fineness: 0 a small computer, 2 a good one. GONE: farther away the water hides everything.
const forms = [[4,16],[6,16],[7,17]], gone = [75,82,88];
const up = new T.Vector3(0,1,0);

/** Bronze, dark shell, nacre, lamps and stone in one material, so that a storey is one call. The attribute "skin" tells them apart. */
export async function houseSkin(evening) {
  const [rock, growth] = await Promise.all([picture('reef-rock'), picture('reef-growth')]);
  const material = new T.MeshStandardMaterial({ roughness:.5, metalness:.5 });
  measured(material, { glow:'houseLight*1.7' });
  return patched(material, 'house', {
    uniforms:{ rockMap:{ value:rock }, growthMap:{ value:growth }, evening },
    declare:'varying vec3 houseAt,houseUp;varying vec4 skinOf;varying vec3 hours;\n',
    vertexDeclare:'attribute vec4 skin;attribute vec3 habits;\n',
    vertex:{ project_vertex:`
      vec4 placed=vec4(transformed,1.);vec3 turnedUp=objectNormal;
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;turnedUp=mat3(instanceMatrix)*turnedUp;
      #endif
      houseAt=(modelMatrix*placed).xyz;houseUp=mat3(modelMatrix)*turnedUp;
      skinOf=skin;hours=habits;` },
    fragmentDeclare:`
      uniform sampler2D rockMap,growthMap;uniform float evening;
      ${threeWays}
      vec3 slope,shine;float rough,metal,houseLight;
      float chance(float n){return fract(sin(n*91.7+3.1)*4753.13);}`,
    fragment:{
      color_fragment:`
        vec3 n=normalize(houseUp+vec3(1e-4)),w=facing(n),p=houseAt;
        afar=distance(p,cameraPosition)>13.*relief_;
        vec4 fine=relief(rockMap,p*.93,n,w),crust=relief(growthMap,p*.71,n,w);
        float kind=floor(skinOf.r*8.+.5),open=openness.r,worn=openness.a;
        // Hours: how bright this house is, when it goes to bed (1 is the end of the evening), and a number of its own.
        houseLight=hours.x*(1.-smoothstep(hours.y,hours.y+.05,evening));
        float own=chance(floor(skinOf.g*12.)+hours.z*37.);
        float pane=hours.x*(own<.22?.05:.45+.7*own)*(1.-smoothstep(0.,.016,evening-hours.y-.05*(own-.5)));
        float wide=texture2D(rockMap,p.xz*.047+p.y*.031,2.).b;
        slope=fine.xyz*.35;shine=vec3(0.);
        // Old bronze: brown where hands and water keep it clean, dull green-grey in corners and where water stands.
        float patina=smoothstep(.36,.62,.75-.45*open+.45*(worn-.5)+.5*(fine.a-.5)+.16*n.y);
        vec3 color=mix(vec3(.30,.175,.085),vec3(.060,.085,.070),patina);
        color*=.75+.5*fine.a;metal=mix(.88,.12,patina);rough=mix(.36,.86,patina)+.12*(fine.a-.5);
        if(kind>.5&&kind<1.5){
          // Dark nacre, grown from the neck to the rim. Fine lines tell its years, and the angle decides whether it answers blue or gold.
          float years=skinOf.a*46.+1.1*wide,line=.5+.5*sin(years*6.2831853)*smoothstep(2.2,.4,fwidth(years)*2.);
          float turned=1.-abs(dot(n,normalize(cameraPosition-p)));
          vec3 answer=mix(vec3(.030,.095,.170),vec3(.62,.42,.13),smoothstep(.10,.85,.5+.5*cos(6.2831853*(turned*1.15+.30*crust.a+.22*skinOf.a+.08*line))));
          color=mix(vec3(.050,.062,.075),answer,.62+.25*open)*(.62+.38*line)*(.8+.4*fine.a);
          metal=.55;rough=.24+.20*fine.a+.12*line;slope=fine.xyz*.22;
        }
        // Whatever faces the light is grown over and dusted with sand, old parts most.
        float living=(kind>1.5&&kind<3.5)||kind>5.5?0.:smoothstep(.70,.92,.36*max(n.y,0.)+.42*worn+.55*wide+.45*(crust.a-.5)+.10*(open-.5)-.10*metal);
        if(kind>3.5&&kind<4.5) living=max(living,.55);
        if(kind>4.5&&kind<5.5){
          // Thick nacre of the first houses: pale, worn, dark with age in every hollow.
          color=mix(vec3(.17,.145,.10),vec3(.46,.40,.29),smoothstep(.2,.8,open*.7+.35*fine.a))*(.7+.5*crust.a);
          metal=0.;rough=.55+.3*fine.a;slope=fine.xyz*.5+crust.xyz*.25;living*=.75;
        }
        vec3 skin=mix(vec3(.105,.098,.060),vec3(.215,.18,.125),smoothstep(.3,.9,.6*crust.a+.5*wide));
        color=mix(color,skin*(.6+.75*crust.a),living);slope=mix(slope,crust.xyz,living);rough=mix(rough,.95,living);metal*=1.-living;
        if(kind>1.5&&kind<2.5){
          // Nacre: thin layers that are thicker here and there, dirt along the frame, the lamp behind it brightest at its own height.
          float layers=.5+.5*sin(11.*crust.a+5.*fine.a);
          color=mix(vec3(.30,.25,.16),vec3(.42,.36,.25),layers*.6+.4*fine.a)*(.55+.45*open);
          metal=0.;rough=.30+.25*fine.a;slope=crust.xyz*.10+fine.xyz*.05;
          float thick=.72+.36*smoothstep(.15,.85,crust.a)-.12*layers;
          float near=.35+.9*exp(-7.*(skinOf.a-.55)*(skinOf.a-.55));
          vec3 warm=mix(vec3(1.,.38,.05),vec3(1.,.55,.12),near*thick);
          shine=warm*pane*thick*near*2.1;
        }
        if(kind>2.5&&kind<3.5){color=vec3(.6,.5,.35);metal=0.;rough=.3;shine=vec3(1.,.62,.28)*22.*houseLight;}
        if(kind>5.5){color=vec3(.05,.04,.025);metal=0.;rough=.9;shine=vec3(1.,.50,.14)*houseLight*(.25+.55*fine.a);}
        diffuseColor.rgb=color;`,
      roughnessmap_fragment:'roughnessFactor=rough;',
      metalnessmap_fragment:'metalnessFactor=metal;',
      normal_fragment_maps:'normal=normalize(normal+mat3(viewMatrix)*(slope-n*dot(slope,n))*(gl_FrontFacing?1.:-1.));',
      emissivemap_fragment:'totalEmissiveRadiance+=water.here>.5?shine*exp((water.clear-lampTakes())*distance(houseAt,cameraPosition)):shine;',
    },
  });
}

/** One kind of part in three forms: near, middle, far. COPIES may move: whoever moves them changes their matrix and place before he calls what this returns.
 *  WAY holds points of the way that the camera takes in this shot. The form of a copy depends on the nearest of them, so it stays the same through the shot.
 *  STILL: false when the copies have moved. FORM gives all of them the same form. VIEW is what the camera sees now, a little wider. Copies outside of it are not drawn, but they throw their shadows, all in the far form. */
export function crowd(scene, shapes, material, copies) {
  const reach = shapes[0].boundingSphere.radius+shapes[0].boundingSphere.center.length(), ball = new T.Sphere(), hidden = [];
  const drawn = shapes.map((shape, i) => {
    const own = shape.clone(), habits = new T.InstancedBufferAttribute(new Float32Array(copies.length*3), 3);
    own.setAttribute('habits', habits);
    const mesh = new T.InstancedMesh(own, material, copies.length);
    mesh.frustumCulled = false;
    mesh.userData.throwsShadow = i === 2;
    if (i === 2) castsForAll(mesh);
    scene.add(mesh);
    return { mesh, habits };
  });
  return ({ eye, way, view, fineness, still = true, form:given }) => {
    const filled = [0,0,0], [near, middle] = forms[fineness];
    hidden.length = 0;
    for (const copy of copies) {
      const { matrix, at, habits } = copy;
      if (given !== undefined) Object.assign(copy, { way, fineness, form:given, size:copy.size ?? matrix.getMaxScaleOnAxis() });
      if (!still || copy.way !== way || copy.fineness !== fineness) {
        const far = Math.sqrt(way.reduce((least, point) => Math.min(least, point.distanceToSquared(at)), Infinity));
        Object.assign(copy, { way, fineness, form:far < near ? 0 : far < middle ? 1 : 2, size:copy.size ?? matrix.getMaxScaleOnAxis() });
      }
      if (eye.distanceToSquared(at) > gone[fineness]**2) continue;
      ball.center.copy(at);
      ball.radius = reach*copy.size;
      const seen = view.intersectsSphere(ball), { form } = copy;
      if (!seen || form < 2) hidden.push(matrix);
      if (!seen) continue;
      const place = filled[form]++;
      drawn[form].mesh.setMatrixAt(place, matrix);
      drawn[form].habits.setXYZ(place, ...habits);
    }
    // Behind the far copies the last mesh keeps the places of all others, for their shadows.
    const last = drawn[2].mesh, all = filled[2]+hidden.length;
    hidden.forEach((matrix, i) => last.setMatrixAt(filled[2]+i, matrix));
    Object.assign(last.userData, { shown:filled[2], all });
    drawn.forEach(({ mesh, habits }, i) => {
      const kept = i === 2 ? all : filled[i];
      mesh.count = filled[i];
      mesh.visible = kept > 0;
      // Only what has been written goes to the card.
      for (const [list, wide] of [[mesh.instanceMatrix,16], [habits,3]]) {
        list.clearUpdateRanges();
        list.addUpdateRange(0, kept*wide);
        list.needsUpdate = kept > 0;
      }
    });
  };
}

/** What every part of a tower is, where it stands, and when its lamps go out. */
function parts(towers, deep, old) {
  const found = {}, pose = new T.Object3D(), chance = n => { const v = Math.sin(n*127.1+11.7)*43758.5453; return v-Math.floor(v); };
  const add = (name, at, scale, turn, lean, habits) => {
    pose.position.set(...at);
    pose.quaternion.setFromUnitVectors(up, new T.Vector3(lean[0],1,lean[1]).normalize()).multiply(new T.Quaternion().setFromAxisAngle(up, turn));
    pose.scale.set(...(Array.isArray(scale) ? scale : [scale,scale,scale]));
    pose.updateMatrix();
    (found[name] ??= []).push({ matrix:pose.matrix.clone(), at:new T.Vector3(...at), habits });
  };
  towers.forEach(({ foot, top, turn, lean, storeys }, i) => {
    const habit = k => [.55+.6*chance(i*7+k), .12+.80*chance(i*13+k*5+2), chance(i+k*31)];
    const [, firstSize, first] = storeys[0], low = first[1]-deep[storeys[0][0]]*firstSize*.9, girth = Math.min(1.25, firstSize), tall = low-foot[1];
    const along = y => [foot[0]+lean[0]*(y-foot[1]), y, foot[2]+lean[1]*(y-foot[1])];
    add('foot', foot, girth, turn, lean, habit(0));
    add('stem', foot, [girth,tall,girth], turn, lean, habit(0));
    for (let y = foot[1]+2.9; y < low-.5; y += 1.9) add('collar', along(y), girth, turn, lean, habit(0));
    // Each storey is turned so far that the ribs of its shells go on in those of the one below.
    storeys.forEach(([kind, size, at], k) => add(kind, at, size, turn+k*Math.PI*5/12, lean, habit(k)));
    add('spire', top, storeys.at(-1)[1], turn, lean, habit(storeys.length-1));
  });
  old.forEach(([x,y,z,size,turn,chance_], i) => add('old', [x,y,z], size, turn, [.05*Math.sin(i*3),.05*Math.cos(i*5)], [.5+.4*chance_,.1+.6*chance(i*9),chance_]));
  return found;
}

export async function buildCity(scene, rest) {
  const evening = { value:0 };
  const [made, material] = await Promise.all([shapes('reef-city', rest), houseSkin(evening)]);
  const { towers, deep, old } = made.about, sorted = parts(towers, deep, old);
  const crowds = Object.entries(sorted).map(([name, copies]) => crowd(scene, [0,1,2].map(i => made[name+'-'+i]), material, copies));
  // On a small computer the ropes and sinews between the houses have fewer sides.
  const [fine, plain] = [made.links, made['links-plain'], made.walls].map(shape => {
    shape.setAttribute('habits', new T.BufferAttribute(new Float32Array(shape.attributes.position.count*3).map((_, i) => [.8,.97,.5][i % 3]), 3));
    const mesh = new T.Mesh(shape, material);
    mesh.userData.throwsShadow = shape === made['links-plain'];
    scene.add(mesh);
    return mesh;
  });
  return { material, update({ evening:hour = 0, ...seen }) {
    evening.value = hour;
    fine.visible = seen.fineness === 2;
    // The plain ones throw the shadows for both.
    plain.geometry.setDrawRange(0, seen.fineness === 2 ? 0 : Infinity);
    for (const choose of crowds) choose(seen);
  } };
}
