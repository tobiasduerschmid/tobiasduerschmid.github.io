const { test } = require('node:test');
const assert = require('node:assert/strict');
const portraits = import('../../js/voidbound/crew-geometry.mjs');
const necks = import('../../js/face-engine/neck.mjs');

// A portrait is a painting laid over the relief of a head. These tests turn the
// relief as far as anybody ever turns their head and look for what would show:
// skin that smears, a second nose, a gap beside an ear.

// The farthest that the film and the conversations turn a head.
const turns = [-.65,.45], nods = [-.3,.75];
const skinSurfaces = new Set([0,2,4]), hair = 8, boom = 7;

// Skin beside a nose that the painting hides takes the colour of the cheek and has its
// own pores. The painting cannot smear there and shows nothing a second time.
const repaired = 22, borrowed = 23, tones = 25;
const ownPaint = (points, size, corners) => corners.every(i => points[i*size+repaired]<.5);

// Places of the painted noses, and the vertices of the head that belong there.
const vertices = { nearWing:16614, farWing:22526, nearNostril:19576, farNostril:22530, partition:19583 };
const painted = {
  captain:{ nearWing:[401.5,282], farWing:[486.3,286.8], nearNostril:[428.8,274], farNostril:[471.5,276.8], partition:[454.8,289.5] },
  engineer:{ nearWing:[419.9,289.7], farWing:[496.1,287.7], nearNostril:[443.2,286], farNostril:[484.6,282.8], partition:[468.6,294.4] },
  pilot:{ nearWing:[435.8,272], farWing:[530.9,272.9], nearNostril:[464.6,265.8], farNostril:[517.3,265.5], partition:[495.4,278.6] },
  hana:{ nearWing:[427.5,326.5], farWing:[491.4,323.5], nearNostril:[451.6,324.2], farNostril:[483.8,322.9], partition:[470.6,332.8] },
};

test('every head carries its nose where the painting shows it', async () => {
  const { bindHead } = await import('../../js/face-engine/head.mjs');
  const { margins } = await import('../../js/voidbound/head-loops.mjs');
  const { default:data } = await import('../../js/voidbound/head-data.mjs');
  for (const [name, places] of Object.entries(painted)) {
    const { camera } = bindHead(data,name,null,margins).geometry();
    for (const [part, [x,y]] of Object.entries(places)) {
      const at = camera.subarray(3*vertices[part],3*vertices[part]+2);
      const beside = Math.hypot(at[0]-x,at[1]-y);
      assert.ok(beside<5,`${name}: the ${part} of the head lies ${beside.toFixed(1)} units beside the painted one`);
    }
  }
});

// Every pose of a head as a map from a place and its depth to the picture. From
// far away the joint about which a head turns makes no difference to its shape.
async function poses(axes) {
  const { headTurn } = await necks;
  return turns.flatMap(turn => nods.map(nod => {
    const { skull:m } = headTurn(axes,{ turn, nod });
    return { name:`turn ${turn}, nod ${nod}`, see:([x,y,z]) => [m[0]*x+m[3]*y+m[6]*z,m[1]*x+m[4]*y+m[7]*z] };
  }));
}

const area = ([a,b,c]) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

// How much a triangle widens and narrows at most between two pictures.
function stretch(before, after) {
  const [a,b,c] = before, [p,q,r] = after, whole = area(before);
  const u = [b[0]-a[0],b[1]-a[1]], v = [c[0]-a[0],c[1]-a[1]];
  const [xx,xy] = [0,1].map(j => ((q[j]-p[j])*v[1]-(r[j]-p[j])*u[1])/whole);
  const [yx,yy] = [0,1].map(j => ((r[j]-p[j])*u[0]-(q[j]-p[j])*v[0])/whole);
  const sum = (xx*xx+xy*xy+yx*yx+yy*yy)/2, turned = xx*yy-xy*yx, spread = Math.sqrt(Math.max(0,sum*sum-turned*turned));
  return { most:Math.sqrt(sum+spread), least:Math.sqrt(Math.max(0,sum-spread)) };
}

test('a turn of the head neither smears nor crushes the painted face', async () => {
  const { faces, portraitModel, vertexSize } = await portraits;
  for (const [name, face] of Object.entries(faces)) {
    const { points, triangles, neck } = portraitModel(face,true), at = i => points.subarray(i*vertexSize,i*vertexSize+3);
    for (const { name:pose, see } of await poses(neck)) {
      let looked = 0, seen = 0, spoiled = 0;
      for (let k=0; k<triangles.length; k+=3) {
        const corners = triangles.subarray(k,k+3);
        if (![...corners].every(i => skinSurfaces.has(points[i*vertexSize+3]))) continue;
        const own = ownPaint(points,vertexSize,[...corners]);
        const before = [...corners].map(at), size = Math.abs(area(before));
        // A sliver has no shape that anybody could see.
        if (size<.2) continue;
        const { most, least } = stretch(before,before.map(see));
        looked++; seen += size;
        // Skin that comes round from the far side widens on every head. Beyond this
        // its pores would turn into streaks.
        if (own && (most>2 || least<.3)) spoiled += size;
      }
      assert.ok(looked>5000,name+' has no face');
      assert.ok(spoiled/seen<.01,`${name}, ${pose}: ${(100*spoiled/seen).toFixed(1)} % of the face loses its shape`);
    }
  }
});

test('no hidden skin comes into sight when a head turns', async () => {
  const { faces, portraitModel, vertexSize } = await portraits;
  for (const [name, face] of Object.entries(faces)) {
    const { points, triangles, neck } = portraitModel(face,true), at = i => points.subarray(i*vertexSize,i*vertexSize+3);
    const drawn = [];
    for (let k=0; k<triangles.length; k+=3) {
      const corners = [...triangles.subarray(k,k+3)];
      if (corners.every(i => skinSurfaces.has(points[i*vertexSize+3]))) drawn.push(Object.assign(corners.map(at),{ own:ownPaint(points,vertexSize,corners) }));
    }
    // Most of the drawn skin shows its outside. That tells the two sides apart.
    const outside = Math.sign(drawn.reduce((sum, corners) => sum+area(corners),0));
    const front = drawn.reduce((sum, corners) => sum+Math.max(0,outside*area(corners)),0);
    for (const { name:pose, see } of await poses(neck)) {
      const revealed = drawn.reduce((sum, corners) => {
        const hidden = corners.own && outside*area(corners)<=0;
        return sum+(hidden ? Math.max(0,outside*area(corners.map(see))) : 0);
      },0);
      assert.ok(revealed/front<.001,`${name}, ${pose}: hidden skin fills ${(100*revealed/front).toFixed(2)} % of the face`);
    }
  }
});

// The outer corners of the eyes and the corners of the mouth, on the near and the far side.
const landmarks = { eyes:[[821,3728]], mouth:[[40,2947]] };

test('a turning head moves like a head and not like a card', async () => {
  const { bindHead } = await import('../../js/face-engine/head.mjs');
  const { headTurn, neckAxes, onNeck } = await necks;
  const { skullJoints } = await import('../../js/face-engine/pose-units.mjs');
  const { margins } = await import('../../js/voidbound/head-loops.mjs');
  const { headFor } = await import('../../js/voidbound/portrait-heads.mjs');
  const { default:data } = await import('../../js/voidbound/head-data.mjs');
  const lens = 1440, middle = 362;
  const lift = ([x,y,z]) => [middle+(x-middle)*(1-z/lens),middle+(y-middle)*(1-z/lens),z];
  const see = ([x,y,z]) => [middle+(x-middle)/(1-z/lens),middle+(y-middle)/(1-z/lens)];
  for (const name of Object.keys(painted)) {
    // The skull as it is, and the relief that is drawn, vertex by vertex.
    const skull = bindHead(data,name,null,margins), real = skull.geometry(), drawn = headFor(name).geometry();
    const joints = Object.fromEntries(Object.entries(skullJoints).map(([joint, at]) => [joint,skull.sight(at)]));
    const move = onNeck(headTurn(neckAxes(real.axes),{ turn:-.45 }),{ base:lift(joints.base), atlas:lift(joints.atlas) });
    const travel = ({ camera }, i) => {
      const at = [...camera.subarray(3*i,3*i+3)];
      return see(move(lift(at)))[0]-at[0];
    };
    for (const [part, pairs] of Object.entries(landmarks)) for (const [near, far] of pairs) {
      const opens = head => travel(head,near)-travel(head,far);
      // The far side of a face that comes round to us opens up.
      assert.ok(opens(real)<-3,`${name}: the far ${part} would not open`);
      assert.ok(Math.abs(opens(drawn)-opens(real))<2.5,
        `${name}: the ${part} spread by ${(-opens(drawn)).toFixed(1)} instead of ${(-opens(real)).toFixed(1)} units`);
    }
  }
});

test('a turned nose keeps the form of its skull, on the side that the painting hides too', async () => {
  const { bindHead } = await import('../../js/face-engine/head.mjs');
  const { headTurn, neckAxes, onNeck } = await necks;
  const { skullJoints } = await import('../../js/face-engine/pose-units.mjs');
  const { margins } = await import('../../js/voidbound/head-loops.mjs');
  const { outerSkin } = await import('../../js/face-engine/skeleton.mjs');
  const { default:data } = await import('../../js/voidbound/head-data.mjs');
  const { faces, portraitModel, vertexSize } = await portraits;
  const lens = 1440, middle = 362, lift = ([x,y,z]) => [middle+(x-middle)*(1-z/lens),middle+(y-middle)*(1-z/lens),z];
  const see = ([x,y,z]) => [middle+(x-middle)/(1-z/lens),middle+(y-middle)/(1-z/lens)];
  const degrees = angle => ({ turn:-angle/16 });
  const looks = { '5 degrees':degrees(5), '10 degrees':degrees(10), '15 degrees':degrees(15), 'the look at the viewer':{ turn:-.45, nod:.62 } };
  for (const name of Object.keys(painted)) {
    const skull = bindHead(data,name,null,margins), real = skull.geometry(), { positions, camera } = real;
    const { points } = portraitModel(faces[name],false), skin = new Set(outerSkin(real).triangles);
    const joints = Object.fromEntries(Object.entries(skullJoints).map(([joint, at]) => [joint,lift(skull.sight(at))]));
    // Wings, nostrils and tip on both sides, in millimetres of the skull.
    const nose = [...skin].filter(i => Math.abs(positions[3*i])<20 && positions[3*i+1]>-8 && positions[3*i+1]<24 && positions[3*i+2]>52);
    assert.ok(nose.length>200,name+' has no nose');
    for (const [look, pose] of Object.entries(looks)) {
      const move = onNeck(headTurn(neckAxes(real.axes),pose),joints);
      // The lips are fitted to the painting and take the foot of the nose along by a
      // little. That much it is beside the skull at rest, too.
      const apart = nose.map(i => {
        const [a,b] = [points.subarray(i*vertexSize,i*vertexSize+3),camera.subarray(3*i,3*i+3)].map(at => [at,see(move(lift([...at])))]);
        const travel = ([from, to]) => [to[0]-from[0],to[1]-from[1]];
        assert.ok(Math.hypot(a[0][0]-b[0][0],a[0][1]-b[0][1])<4,name+': the nose is not where its skull is');
        return Math.hypot(travel(a)[0]-travel(b)[0],travel(a)[1]-travel(b)[1]);
      });
      const worst = Math.max(...apart);
      assert.ok(worst<1.5,`${name}, ${look}: the nose is drawn ${worst.toFixed(1)} units beside its place on the skull`);
    }
  }
});

test('the hidden side of a nose never takes the light of the painted edge', async () => {
  const { faces, portraitModel, vertexSize } = await portraits;
  for (const [name, face] of Object.entries(faces)) {
    const { points, triangles } = portraitModel(face,true);
    const of = (i, from, count) => points.subarray(i*vertexSize+from,i*vertexSize+from+count);
    // The side of the nose between the corner of the eye and the wing, in the
    // millimetres of the head.
    const beside = i => skinSurfaces.has(points[i*vertexSize+3]) && of(i,repaired,1)[0]>.9
      && Math.abs(of(i,14,1)[0])<20 && of(i,15,1)[0]>0 && of(i,15,1)[0]<14 && of(i,16,1)[0]>52;
    const hidden = i => of(i,borrowed,2).some(Boolean);
    const edge = new Set(), behind = new Set();
    for (let k=0; k<triangles.length; k+=3) {
      const corners = [...triangles.subarray(k,k+3)];
      if (!corners.every(beside) || !corners.some(hidden)) continue;
      for (const i of corners) (hidden(i) ? behind : edge).add(i);
    }
    assert.ok(edge.size>5 && behind.size>20,name+' has no hidden side of the nose');
    const nearest = Math.min(...[...behind].map(i => {
      const [noseX,noseY,cheekX,cheekY,cheek] = of(i,tones,5);
      const places = [cheek<.9 && [noseX,noseY],cheek>.1 && [cheekX,cheekY]].filter(Boolean);
      return Math.min(...places.flatMap(([x,y]) => [...edge].map(j => Math.hypot(x-of(j,0,1)[0],y-of(j,1,1)[0]))));
    }));
    assert.ok(nearest>5,`${name}: hidden skin takes its colour ${nearest.toFixed(1)} units from the edge of the nose`);
  }
});

test('hair and ears lie as deep as the skin beside them', async () => {
  const { faces, portraitModel, vertexSize } = await portraits;
  const { layers } = await import('../../js/voidbound/portrait-heads.mjs');
  for (const [name, face] of Object.entries(faces)) {
    const { points, triangles } = portraitModel(face,true);
    const used = [...new Set(triangles)].map(i => points.subarray(i*vertexSize,i*vertexSize+4));
    const skin = used.filter(([,,,surface]) => skinSurfaces.has(surface)), cells = new Map();
    for (const [x,y,z] of skin) {
      const cell = Math.round(x/4)+','+Math.round(y/4);
      cells.set(cell,Math.max(z,cells.get(cell) ?? -Infinity));
    }
    // The cup of a headset stands out from the ear, and the net of the hair also
    // spans the nose and the lips, where it shows nothing.
    const { worn } = layers[name], mouth = face.lips[1], { nearWing, farWing } = painted[name];
    const apart = [];
    for (const [x,y,z,surface] of used) {
      if (surface!==hair) continue;
      const below = cells.get(Math.round(x/4)+','+Math.round(y/4));
      const onCup = worn && Math.abs(x-worn.at[0])<1.1*worn.radii[0] && Math.abs(y-worn.at[1])<1.1*worn.radii[1];
      const onNose = x>nearWing[0]-6 && x<farWing[0]+6 && Math.abs(y-farWing[1]+30)<50;
      if (typeof below==='number' && !onCup && !onNose && Math.abs(y-mouth)>30) apart.push(Math.abs(z-below));
    }
    assert.ok(apart.length>100,name+' has no hair on the skin');
    // Within a cell the skin itself falls off.
    assert.ok(Math.max(...apart)<20,`${name}: hair lies ${Math.max(...apart).toFixed(1)} units before or behind the skin`);
  }
});

test('the cable of the microphone leaves the headset where the headset is', async () => {
  const { faces, portraitModel, vertexSize } = await portraits;
  const { points, triangles } = portraitModel(faces.engineer,true);
  const used = [...new Set(triangles)].map(i => points.subarray(i*vertexSize,i*vertexSize+4));
  const cable = used.filter(([,,,surface]) => surface===boom), start = cable.reduce((a,b) => b[0]<a[0] ? b : a);
  const cup = used.filter(([x,y,,surface]) => surface===hair && Math.hypot(x-start[0],y-start[1])<16);
  assert.ok(cup.length,'no headset behind the cable');
  const depth = cup.reduce((sum,[,,z]) => sum+z,0)/cup.length;
  assert.ok(Math.abs(depth-start[2])<20,`the cable starts ${(start[2]-depth).toFixed(0)} units in front of the cup`);
});
