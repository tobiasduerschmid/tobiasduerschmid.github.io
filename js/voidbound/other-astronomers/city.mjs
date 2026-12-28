// The city: towers of round storeys, each closed above and below by twelve petals. tools/models/reef_city.py makes them and says where they stand.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { halos } from './detector-water.mjs';
import { wetGlass } from './glass-optics.mjs';
import { shapes } from './reef-store.mjs';
import { castsForAll, measured, patched, threeWays } from './reef-surface.mjs';
import { film } from './light-fineness.mjs';
import { engrave, finish, finishFor } from './surface-detail.mjs';

// Up to so many metres from the way of the camera a storey is drawn in its near form, and up to so many in its middle form. Beyond that it is a closed drum with
// painted ribs. The list has one entry for each fineness: 0 a small computer, 2 a good one.
const forms = [[4,16],[6,16],[7,17]];
const up = new T.Vector3(0,1,0);

/** Bronze, dark shell, nacre, lamps and stone in one material, so that a storey is one call. The attribute "skin" tells them apart. */
export async function houseSkin(evening, { sun } = {}) {
  const [rock, growth, petal] = await Promise.all([picture('reef-rock'), picture('reef-growth'), picture('reef-petal')]);
  petal.wrapS = petal.wrapT = T.ClampToEdgeWrapping;
  const material = new T.MeshStandardMaterial({ roughness:.5, metalness:.5 });
  measured(material, { glow:'houseLight*1.65' });
  return patched(material, sun ? 'house in afternoon' : 'house', {
    uniforms:{ rockMap:{ value:rock }, growthMap:{ value:growth }, petalMap:{ value:petal }, evening, ...(sun && { houseSun:sun }) },
    declare:'varying vec3 houseAt,houseUp;centroid varying vec4 skinOf;flat varying vec3 hours;flat varying float windowLight;\n',
    vertexDeclare:'attribute vec4 skin;attribute vec3 habits;\n',
    vertex:{ project_vertex:`
      vec4 placed=vec4(transformed,1.);vec3 turnedUp=objectNormal;
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;turnedUp=mat3(instanceMatrix)*turnedUp;
      #endif
      houseAt=(modelMatrix*placed).xyz;houseUp=mat3(modelMatrix)*turnedUp;
      skinOf=skin;hours=habits;
      // A window keeps the same key across cameras, graphics drivers and
      // the photograph in the archive. All vertices of a pane share its bay.
      uint key=uint(habits.z*65535.+.5)*12u+uint(skin.g*12.);
      key=(key^(key>>16u))*0x7feb352du;
      key=(key^(key>>15u))*0x846ca68bu;
      windowLight=float(key>>8u)/16777216.;` },
    fragmentDeclare:`
      ${sun ? 'uniform vec3 houseSun;' : '#define houseSun water.toSun'}
      uniform sampler2D rockMap,growthMap,petalMap;uniform float evening,day;
      ${wetGlass}
      ${threeWays}
      ${finishFor('bronze','nacre')}
      vec3 slope,shine;float rough,metal,houseLight;`,
    fragment:{
      color_fragment:`
        vec3 n=normalize(houseUp+vec3(1e-4)),w=facing(n),p=houseAt;
        afar=distance(p,cameraPosition)>13.*relief_;
        vec4 fine=relief(rockMap,p*.93,n,w),crust=relief(growthMap,p*.71,n,w);
        float kind=floor(skinOf.r*8.+.5),open=openness.r,worn=openness.a;
        // Hours: how bright this house is, when it goes to bed (1 is the end of the evening), and a number of its own.
        houseLight=hours.x*(1.-smoothstep(hours.y,hours.y+.05,evening));
        float own=windowLight;
        float pane=hours.x*(.025+.82*smoothstep(.25,.95,own))*(1.-smoothstep(0.,.075,evening-hours.y-.05*(own-.5)));
        float wide=texture2D(rockMap,p.xz*.047+p.y*.031,2.).b;
        slope=fine.xyz*.35;shine=vec3(0.);
        // Exposed edges polish to amber, sheltered bronze goes blue-green.
        float patina=smoothstep(.36,.62,.75-.45*open+.45*(worn-.5)+.5*(fine.a-.5)+.16*n.y);
        vec3 color=mix(vec3(.32,.134,.036),vec3(.008,.057,.070),patina);
        color*=.75+.5*fine.a;metal=mix(.84,.18,patina);rough=mix(.32,.76,patina)+.12*(fine.a-.5);
        // Whatever faces the light is grown over and dusted with sand, old parts most.
        float living=(kind>1.5&&kind<3.5)||kind>5.5?0.:smoothstep(.70,.92,.36*max(n.y,0.)+.42*worn+.55*wide+.45*(crust.a-.5)+.10*(open-.5)-.10*metal);
        if(kind>3.5&&kind<4.5) living=max(living,.55);
        if(kind>4.5&&kind<5.5){
          // Thick nacre of the first houses: pale, worn, dark with age in every hollow.
          color=mix(vec3(.17,.145,.10),vec3(.46,.40,.29),smoothstep(.2,.8,open*.7+.35*fine.a))*(.7+.5*crust.a);
          metal=0.;rough=.55+.3*fine.a;slope=fine.xyz*.5+crust.xyz*.25;living*=.75;
          ${engrave(`
          // The turn into each doorway is rubbed smooth. Growth bands continue
          // into that lip beneath a thin layer of polished pearl.
          float rim=1.-smoothstep(.005,.024,skinOf.g);
          vec2 lip=(skinOf.ba*255.-128.)/84.;
          float radius=length(lip);
          // A fine ridge around the outside, and a little of the warmth of
          // the alcove where the pearl turns back into the opening.
          float thread=1.-smoothstep(.012,.068,abs(radius-1.13));
          float inside=1.-smoothstep(.76,1.02,radius);
          float layers=p.y*44.+4.*mineral(p*1.16)+1.8*crust.a;
          float seam=lineAt(layers)*.5+.5;
          float view=clamp(abs(dot(n,normalize(cameraPosition-p))),0.,1.);
          vec3 sheen=.5+.5*cos(vec3(9.,12.,15.)*view+vec3(.3,.7,1.4)+2.*wide);
          vec3 ivory=mix(vec3(.49,.37,.22),vec3(.79,.68,.46),.60*seam+.4*fine.a);
          color=mix(color*(.89+.22*seam),ivory*(.84+.43*sheen)*(1.-.38*thread),rim);
          rough=mix(rough,.27+.11*seam,rim);
          slope*=1.-.7*rim;
          living*=1.-.92*rim;
          // Cool light from the water and the warmer edge catching the sun.
          shine+=rim*day*open*(.022+.12*pow(1.-view,3.))
            *mix(vec3(.37,.63,.85),vec3(1.,.64,.27),.44+.43*n.y);
          shine+=rim*(vec3(.16,.067,.016)*houseLight*inside+vec3(.085,.066,.023)*day*thread);
          `)}
        }
        vec3 skin=mix(vec3(.008,.049,.074),vec3(.043,.14,.109),smoothstep(.3,.9,.6*crust.a+.5*wide));
        color=mix(color,skin*(.6+.75*crust.a),living);slope=mix(slope,crust.xyz,living);rough=mix(rough,.95,living);metal*=1.-living;
        if(kind>.5&&kind<1.5){
          // Fine layers of shell reflect different colours as the eye passes.
          // The dark blue of the shell gives way to jade at a glancing angle.
          float years=skinOf.a*46.+1.1*wide;
          float line=.5+.5*sin(years*6.2831853)*(1.-smoothstep(.2,1.1,fwidth(years)));
          float edge=1.-abs(dot(n,normalize(cameraPosition-p)));
          float band=.25*(1.-hours.z)+.68*edge+.2*(crust.a-.5)+.13*(skinOf.a-.5);
          vec3 jewel=mix(vec3(.004,.024,.123),vec3(.004,.108,.153),smoothstep(.22,.70,band));
          float gleam=edge*edge;
          jewel=mix(jewel,vec3(.024,.26,.20),gleam*gleam);
          color=mix(jewel,skin,living*.15)*(.68+.32*line)*(.56+.44*open);
          metal=.87;rough=.37+.12*fine.a+.04*line;slope=fine.xyz*.16;
          // Relief cast in Blender. Bronze stays clear on the crests, verdigris gathers
          // in the grooves and thin pearls let a little of the room's light through.
          vec3 inlay=texture2D(petalMap,skinOf.ga).rgb;
          float rim=smoothstep(.74,.94,skinOf.g);
          float clean=(1.-.34*living)*(.20+.80*rim);
          vec3 pearl=vec3(.062,.36,.38);
          color=mix(color,vec3(.002,.008,.026),inlay.g*.77);
          color=mix(color,vec3(.81,.392,.062)*(.47+.53*open),inlay.r*clean);
          color=mix(color,pearl*.48,inlay.b);
          metal=mix(metal,.86,inlay.r*clean);
          rough=mix(rough,.23,inlay.r*clean);
          // The shoulder catches the surface of the sea. Under the eaves,
          // only the pearls and the polished lip catch the light of the room.
          float sky=.14+.86*smoothstep(-.38,.64,n.y);
          // The blue sky reflected in a petal breaks at a narrow strip of
          // sunlight. Use its smooth cast normal so these bands span many pixels.
          vec3 reflected=reflect(normalize(p-cameraPosition),n);
          float sunward=max(0.,dot(reflected,houseSun));
          float gleaming=sunward*sunward;
          gleaming*=gleaming;
          gleaming*=gleaming;
          vec3 shellSky=mix(vec3(.007,.024,.15),vec3(.012,.24,.4),smoothstep(-.12,.96,reflected.y));
          shine=day*sky*(.35+.65*open)*(jewel*(.12+.33*gleam)
            +shellSky*(.12+.57*gleam)+vec3(.98,.47,.086)*gleaming*gleaming*(.10+.43*gleam+.47*rim));
          shine+=houseLight*(vec3(1.,.44,.075)*inlay.r*clean*(.16+.32*gleam+.25*rim)+pearl*inlay.b*(.22+.50*hours.z));
          ${engrave(`
          // Incised along, then across the cast stem. The cuts fill with
          // blue-green tarnish everywhere except the high gilt edges.
          float hairline=lineAt(skinOf.g*572.+sin(27.*skinOf.a)*7.);
          float scallop=lineAt(skinOf.a*311.+4.*sin(skinOf.g*17.));
          float hatch=hairline*scallop*inlay.r;
          color+=vec3(.105,.053,.016)*hatch*clean;
          rough+=hatch*.048;
          shine*=1.+.09*scallop*inlay.b;`)}
        }
        if(kind>1.5&&kind<2.5){
          // Nacre: thin layers that are thicker here and there, dirt along the frame, the lamp behind it brightest at its own height.
          float layers=.5+.5*sin(11.*crust.a+5.*fine.a);
          color=mix(vec3(.063,.049,.024),vec3(.16,.102,.045),layers*.6+.4*fine.a)*(.43+.57*open);
          metal=0.;rough=.39+.25*fine.a;slope=crust.xyz*.10+fine.xyz*.05;
          float thick=.72+.36*smoothstep(.15,.85,crust.a)-.12*layers;
          float core=exp(-16.*(skinOf.a-.55)*(skinOf.a-.55));
          vec3 amber=mix(vec3(1.,.135,.009),vec3(1.,.24,.021),hours.z);
          shine=mix(amber,vec3(1.,.49,.085),core*thick)*pane*thick*(.88+3.92*core);
          // The layers scatter a reflection over a wide angle. Only the
          // surface light and a broad sun streak survive at street scale.
          vec3 way=normalize(p-cameraPosition), reflected=reflect(way,n);
          float f=wetReflection(dot(way,n),1.57,.012)*(1.-rough)*open;
          float band=pow(max(0.,dot(reflected,houseSun)),12.);
          vec3 sea=mix(vec3(.006,.018,.08),vec3(.062,.43,.91),smoothstep(-.48,.95,reflected.y));
          shine=shine*(1.-.32*f)+day*f*(sea+vec3(1.65,.93,.28)*band);
        }
        if(kind>2.5&&kind<3.5){color=vec3(.4,.22,.09);metal=0.;rough=.3;shine=vec3(1.,.36,.055)*14.*houseLight;}
        if(kind>5.5){color=vec3(.05,.04,.025);metal=0.;rough=.9;shine=vec3(1.,.50,.14)*houseLight*(.25+.55*fine.a);}
        ${engrave(`
        if(kind>5.5){
          // Each lamp sits back inside the hollow instead of lighting a
          // flat disc. The bows on its two sides repeat the tower ribs.
          vec2 alcove=(skinOf.ba*255.-128.)/84.;
          float radius=length(alcove);
          float width=max(.016,.7*fwidth(radius));
          float pearl=1.-smoothstep(.09-width,.105+width,radius);
          float rib=abs(abs(alcove.x)-(.24+.07*hours.z-.65*alcove.y*alcove.y));
          float screen=1.-smoothstep(.012,.032+width,rib);
          float recess=abs(dot(normalize(cameraPosition-p),n));
          float hearth=smoothstep(.05,.92,recess)*(1.-smoothstep(.25,.91,radius));
          shine*=vec3(1.35,1.17,1.04)*(.08+hearth*(1.-.83*screen));
          shine+=vec3(1.,.62,.21)*houseLight*(.66*exp(-16.*radius*radius)+2.4*pearl);
          shine+=vec3(.003,.007,.014)*day*(1.-hearth);
        }
        `)}
        diffuseColor.rgb=color;`,
      roughnessmap_fragment:'roughnessFactor=rough;',
      metalnessmap_fragment:'metalnessFactor=metal;',
      normal_fragment_maps:`
        normal=normalize(normal+mat3(viewMatrix)*(slope-n*dot(slope,n))*(gl_FrontFacing?1.:-1.));
        ${engrave(`
        if(kind<.5 || (kind>3.5 && kind<4.5)) {
          ${finish('bronze','houseAt','metal')}
        } else if(kind<2.5 || (kind>4.5 && kind<5.5)) {
          ${finish('nacre','houseAt')}
        }`)}`,
      emissivemap_fragment:sun ? 'totalEmissiveRadiance+=shine;' : 'totalEmissiveRadiance+=water.here>.5?shine*exp((water.clear-lampTakes())*distance(houseAt,cameraPosition)):shine;',
    },
  });
}

/** One kind of part in three forms: near, middle, far. COPIES may move: whoever moves them changes their matrix and place before he calls what this returns.
 *  WAY holds points of the way that the camera takes in this shot. The form of a copy depends on the nearest of them, so it stays the same through the shot.
 *  STILL: false when the copies have moved. FORM gives all of them the same form. VIEW is what the camera sees now, a little wider. Copies outside of it are not drawn, but they throw their shadows, all in the far form. */
export function crowd(scene, shapes, material, copies, { fixed = false } = {}) {
  const reach = shapes[0].boundingSphere.radius+shapes[0].boundingSphere.center.length(), ball = new T.Sphere(), hidden = [];
  const drawn = shapes.map((shape, i) => {
    const own = shape.clone(), habits = new T.InstancedBufferAttribute(new Float32Array(copies.length*3), 3);
    own.setAttribute('habits', habits);
    const mesh = new T.InstancedMesh(own, material, copies.length);
    mesh.frustumCulled = false;
    mesh.userData.throwsShadow = i === 2;
    if (i === 2) castsForAll(mesh);
    scene.add(mesh);
    // Houses stay on the same spot. Reuse a slot until culling puts a different
    // house there. Hoops and moving loads rewrite their light and pose every frame.
    const slots = [];
    function put(index, copy, shadow = false) {
      const key = shadow ? copy.matrix : copy;
      if (fixed && slots[index] === key) return;
      slots[index] = key;
      mesh.setMatrixAt(index, copy.matrix);
      if (!shadow) habits.setXYZ(index, ...copy.habits);
      dirty = true;
    }
    let dirty = false;
    function upload(kept) {
      slots.length = kept;
      if (!dirty) return;
      for (const list of [mesh.instanceMatrix, habits]) {
        list.clearUpdateRanges();
        list.addUpdateRange(0, kept*list.itemSize);
        list.needsUpdate = true;
      }
      dirty = false;
    }
    return { mesh, put, upload };
  });
  return ({ way, view, fineness, still = true, form:given }) => {
    const filled = [0,0,0], [near, middle] = film.ultra ? [14,34] : forms[fineness];
    hidden.length = 0;
    for (const copy of copies) {
      const { matrix, at } = copy;
      if (given !== undefined) Object.assign(copy, { way, fineness, form:given, size:copy.size ?? matrix.getMaxScaleOnAxis() });
      if (!still || copy.way !== way || copy.fineness !== fineness) {
        const far = Math.sqrt(way.reduce((least, point) => Math.min(least, point.distanceToSquared(at)), Infinity));
        Object.assign(copy, { way, fineness, form:far < near ? 0 : far < middle ? 1 : 2, size:copy.size ?? matrix.getMaxScaleOnAxis() });
      }
      // Even in the far row the water is clear enough to see a tower's foot.
      // Cull by the view alone and keep its shadow when it leaves the frame.
      ball.center.copy(at);
      ball.radius = reach*copy.size;
      const seen = view.intersectsSphere(ball), { form } = copy;
      if (!seen || form < 2) hidden.push(copy);
      if (seen) drawn[form].put(filled[form]++, copy);
    }
    // Behind the far copies the last mesh keeps the places of all others, for their shadows.
    const last = drawn[2].mesh, all = filled[2]+hidden.length;
    hidden.forEach((copy, i) => drawn[2].put(filled[2]+i, copy, true));
    Object.assign(last.userData, { shown:filled[2], all });
    drawn.forEach(({ mesh, upload }, i) => {
      const kept = i === 2 ? all : filled[i];
      mesh.count = filled[i];
      mesh.visible = kept > 0;
      upload(kept);
    });
  };
}

/** What every part of a tower is, where it stands, and when its lamps go out. */
export function cityParts({ towers, deep, old }) {
  const found = {}, pose = new T.Object3D(), chance = n => { const v = Math.sin(n*127.1+11.7)*43758.5453; return v-Math.floor(v); };
  const add = (name, at, scale, turn, lean, habits) => {
    pose.position.set(...at);
    pose.quaternion.setFromUnitVectors(up, new T.Vector3(lean[0],1,lean[1]).normalize()).multiply(new T.Quaternion().setFromAxisAngle(up, turn));
    pose.scale.set(...(Array.isArray(scale) ? scale : [scale,scale,scale]));
    pose.updateMatrix();
    (found[name] ??= []).push({ matrix:pose.matrix.clone(), at:new T.Vector3(...at), habits });
  };
  towers.forEach(({ foot, top, turn, lean, storeys }, i) => {
    const habit = k => [.18+.73*chance(i*7+k)**2, .12+.80*chance(i*13+k*5+2), chance(i+k*31)];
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

// Three amber pilot lights on the lowest ring of each spire. They go out with the top floor.
function crownLights(spires, evening) {
  const lamps = spires.flatMap(({ matrix, habits:[power, until] }) => {
    const scale = matrix.getMaxScaleOnAxis();
    return [0, 2*Math.PI/3, 4*Math.PI/3].map(a => ({
      at:new T.Vector3(.68*Math.sin(a), .61, .68*Math.cos(a)).applyMatrix4(matrix),
      size:1.1*scale, strength:5*power, until,
    }));
  });
  return halos(lamps, { colour:[1, .38, .048], evening });
}

// Each of the twelve petals has two mirrored halves. Recover the span at each
// row from the taper in reef_city.shell and reuse the unused window number
// on shell vertices. All three meshes keep their original size and topology.
export function mapPetals({ attributes:{ position, skin } }) {
  for (let i = 0; i < position.count; i++) {
    if (Math.round(skin.getX(i)*8) !== 1) continue;
    const height = skin.getW(i);
    const half = height === 0 ? .012 : Math.PI/12*Math.min(1, (height/.62)**1.75);
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const axis = Math.round(angle*6/Math.PI)*Math.PI/6;
    skin.setY(i, Math.min(1, Math.abs(angle-axis)/half));
  }
}

export async function buildCity(scene, rest) {
  const evening = { value:0 };
  const [made, material] = await Promise.all([shapes('reef-city', rest), houseSkin(evening)]);
  const { deep } = made.about, sorted = cityParts(made.about);
  for (const name of Object.keys(deep)) for (let i = 0; i < 3; i++) mapPetals(made[name+'-'+i]);
  const crowns = crownLights(sorted.spire, evening);
  scene.add(crowns);
  const crowds = Object.entries(sorted).map(([name, copies]) => crowd(scene, [0,1,2].map(i => made[name+'-'+i]), material, copies, { fixed:true }));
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
    crowns.visible = hour < 1;
    fine.visible = seen.fineness === 2;
    // The plain ones throw the shadows for both.
    plain.geometry.setDrawRange(0, seen.fineness === 2 ? 0 : Infinity);
    for (const choose of crowds) choose(seen);
  } };
}
