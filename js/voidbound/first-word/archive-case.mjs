// The plates that the two take with them, near: clear glass with fire-polished rims, and the page of digits in it. One is in her hands, twelve are in the case. One looks through a plate; what one sees of it are its rims, where the light comes out again,
// a mirror image at a flat angle, and its digits, which catch whatever light falls on them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createPaddedCase } from './archive-padded-case.mjs';
import { stagedAt, there } from './archive-staging.mjs';
import { pointsOfSign } from '../other-astronomers/glass-signs.mjs';
import { herWriting, pointsOf, pointsOfHeading, writePage, writingFor, rimReflection } from './archive-writing.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { carrier, caseAt, record, slots } from './glass-measures.mjs';
import { waiting } from './glass-gather.mjs';
import { plateInHall, taken } from './glass-shelf.mjs';
import { when } from './glass-scenes.mjs';
import { readStuff, stuffPars } from './archive-stuff.mjs';

const wide = record.tall, thick = carrier.glass;
/** The page of a WRITING as a picture. The one that she holds shows us its back, MIRRORED. Its sign is drawn out of the same points as near by, see createWriting. */
function pictureOf(writing, mirrored = false) {
  const pixels = writing.heading.length ? 2048 : 1024;
  const canvas = Object.assign(document.createElement('canvas'), { width:pixels, height:pixels }), pen = canvas.getContext('2d');
  pen.fillStyle = '#000'; pen.fillRect(0, 0, pixels, pixels);
  pen.fillStyle = pen.strokeStyle = '#fff';
  writePage(pen, pixels, writing, mirrored);
  if (writing.heading.length) {
    const { head, at } = writing, each = pixels/wide, points = pointsOfHeading(writing, mirrored);
    pen.fillStyle = '#000'; pen.fillRect(pixels/2-.9*head*each, pixels/2-(at+.55*head)*each, 1.8*head*each, 1.1*head*each);
    pen.fillStyle = '#fff';
    for (let i = 0; i < points.length; i += 2) pen.fillRect(pixels/2+points[i]*each-.9, pixels/2-points[i+1]*each-.9, 1.8, 1.8);
  }
  return Object.assign(new T.CanvasTexture(canvas), { anisotropy:8, wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping });
}
const vertex = 'varying vec3 at, side, world, out_, toStarHere; uniform vec3 toStar; void main(){ toStarHere=toStar*mat3(modelMatrix); at=position; side=normal; vec4 p=modelMatrix*vec4(position,1.); world=p.xyz; out_=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*p; }';
/** The glass. NEAR: the one in her hands, so near that one sees its real surface, see archive-stuff.mjs. */
const halfOf = `vec3(${(wide/2).toFixed(3)},${(wide/2).toFixed(3)},${(thick/2).toFixed(4)})`, fragmentOf = near => `${near ? stuffPars : ''}
  ${rimReflection}
  varying vec3 at, side, world, out_, toStarHere; uniform sampler2D page; uniform sampler2D more; uniform float held, far, writes, shelved, clears, gleam; uniform sampler2D last; uniform vec3 toStar, star, lampAt, lamp, night, band;
  // The light of her lamp on the plates of the shelf, as archive-shelf.mjs shows it.
  uniform float loading, chosen;
  const vec3 inShelf=vec3(.38,.74,1.)*3.4;
  // Rim and caustic distances can have either sign. GLSL pow is
  // undefined for a negative base, even when its exponent is two.
  float squared(float x) { return x*x; }
  float chance(float x) { return fract(sin(x*127.1)*43758.5453); }
  float uneven(float x) { float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(chance(i),chance(i+1.),f); }
  // The light that has gone in through the face runs along inside the glass and comes out only at the sides that lie away from where it came, most of all at their corners. The others stay nearly dark. ALONG is where on the side we are.
  float comesOut(vec2 to,vec2 which,float along) {
    float away=dot(which,-normalize(to+1e-4)), corner=exp(-(.150-abs(along))/.010), marks=.55+.9*uneven(along*61.+which.x*7.+which.y*13.)*uneven(along*233.+which.x*3.);
    return marks*(.07+.95*smoothstep(.25,.95,away)+.40*corner*smoothstep(-.4,.6,away));
  }
  void main() {
    vec3 look=normalize(cameraPosition-world), n=normalize(out_), toLamp=lampAt-world; float flat_=pow(max(1.-abs(dot(n,look)),0.),5.), mirror=.05+.75*flat_;
    vec3 fromLamp=lamp/(.04+dot(toLamp,toLamp)), light=star+fromLamp+night;
    // At its narrow sides one sees a whole length of glass, green, with all the light in it that found no other way out.
    if (abs(side.z) < .5) {
      bool upright=abs(side.x) > .5; float along=upright ? at.y : at.x, round_=1.-pow(abs(at.z)/${(thick/2).toFixed(4)},2.); vec2 which=upright?vec2(sign(side.x),0.):vec2(0.,sign(side.y));
      // It is as clear as the faces. Only here and there it stands right and glints, and the glint runs along it as one passes.
      float glint=pow(.5+.5*cos(along*24.+dot(look,vec3(19.,7.,13.))+world.x*31.),9.), leads=comesOut(toStarHere.xy,which,along);
      vec3 out2=light*vec3(.17,.30,.43)*(.06+2.4*glint)*(.25+.75*round_)*leads+night*(.10+held*1.6*leads);
      if (loading > .5) {
        // Each polished edge picks up both the blue of the well and a narrow,
        // moving strip of gold from the open end of the aisle.
        vec3 sky=vec3(.13,.31,.56)*(.5+.5*round_);
        vec3 bronze=star*vec3(1.3,1.03,.68)*(.5+.8*leads);
        if (writes>1.) bronze+=vec3(.52,.22,.038);
        vec3 strip=side.y>.5 ? passesOver(at.x) : vec3(0.);
        gl_FragColor=vec4((sky+bronze)*(.33+.26*glint+.16*uneven(along*71.))+strip,.90);
        return;
      }
      ${near ? `// The ground edge is matt, so it is white where light falls on it, and it glints in its broken shells.
      Stuff ground=plate(at,side,${halfOf},0.,.55); out2=out2*(1.-.5*ground.cover)+(star*max(dot(n,toStar),.12)+fromLamp*max(dot(n,normalize(toLamp)),0.))*ground.colour*ground.cover*.55;` : ''}
      // In the shelf the matt edges are what shines most, see archive-shelf.mjs.
      if (shelved > 0.) { out2=mix(out2,inShelf*vec3(1.5,1.1,.9)*(.72+.28*uneven(along*310.+which.x*7.))*(.55+.45*round_)*mix(.21,1.05,held),shelved);
        // A line of amber refracts down the edge as her lamp passes it.
        out2=mix(out2,vec3(5.3,1.44,.21)*(.64+.36*round_),chosen*held);
        gl_FragColor=vec4(out2,mix(clamp(.10+max(out2.r,max(out2.g,out2.b))*2.,0.,.85),1.,shelved)); return; }
      // In the case each of them is a clear pane with ground edges. Such an edge is white where the lamp shines on it, and else it has only what the glass leads there. Nothing glows by itself.
      if (band.r > 0.) {
        // No two lean alike, so one flashes in the lamp while its neighbour stays dim, and down in the case they lose the light.
        float ground_=.35+.65*uneven(along*310.+world.x*97.)*uneven(along*61.), lit=max(dot(n,normalize(toLamp)),0.), flashes_=uneven(world.x*83.+world.z*41.+along*9.), deep_=upright ? smoothstep(-.10,.15,at.y) : 1.;
        out2=fromLamp*(vec3(.96,.97,.94)*ground_*(upright ? .13+1.1*flashes_*flashes_*flashes_ : 1.3)*lit+vec3(.16,.26,.25)*leads*.07*ground_)*(.25+.75*round_)*deep_+night*.05;
        // Each vertical edge conducts the light from the band to its
        // top. The marked plate has the same honey-coloured rim as in
        // the carrier. Its edge catches the band as it seats.
        float catches=1.-smoothstep(.27,.38,world.y-at.y);
        vec3 rimLight=writes>1. ? vec3(1.55,.77,.28) : vec3(.73,1.02,1.40);
        float strip=upright ? .12+.065*exp(-abs(at.y)*12.) : side.y > 0. ? .39 : .04;
        out2+=band*rimLight*strip*catches*(.65+.35*uneven(along*41.+world.z*90.))*(.4+.6*round_);
        gl_FragColor=vec4(out2,clamp(.12+max(out2.r,max(out2.g,out2.b)),0.,.95)); return;
      }
      gl_FragColor=vec4(out2,clamp(.10+max(out2.r,max(out2.g,out2.b))*2.,0.,.85)); return;
    }
    vec2 q=at.xy/${wide.toFixed(3)}+.5; float rim=${(wide/2).toFixed(3)}-max(abs(at.x),abs(at.y)), edge=exp(-rim/.0011);
    vec2 which=abs(at.x)>abs(at.y)?vec2(sign(at.x),0.):vec2(0.,sign(at.y)); edge*=comesOut(toStarHere.xy,which,abs(at.x)>abs(at.y)?at.y:at.x);
    // Up close one sees that it is a thick piece of glass: along its border runs the inner edge, bent by the rounded rim, and the whole face throws back a pale image of what stands behind us, which slides as she turns it.
    vec3 back_=reflect(-look,n); float inner=exp(-squared((rim-.0085)/.0016))+.5*exp(-squared((rim-.0032)/.0009)), slides=dot(back_,vec3(.7,.3,.65))*7.+at.x*5.+at.y*2.2, image=smoothstep(.25,.95,.5+.5*sin(slides))*(.55+.45*sin(slides*3.7+1.))*.5+.12*smoothstep(.2,.9,.5+.5*sin(at.y*52.+slides*2.));
    vec3 half_=normalize(look+toStar); float sheen=pow(abs(dot(n,half_)),900.);
    vec3 sum=light*(band.r > 0. ? vec3(.10,.13,.13) : vec3(.27,.44,.60))*edge+star*sheen*mirror*.5+night*(mirror*.8+held*4.*edge);
    // A pane in the case shows itself by the pale image of the lit lid and the lamp that lies on it, more the flatter one looks.
    if (band.r > 0.) sum+=fromLamp*(.00058+.019*flat_+.0024*image);
    ${near ? `// Many hands have been on it: their fat, dust and dried drops scatter the light of the star, and shells have broken out of its border.
    Stuff worn=plate(at,side,${halfOf},0.,.55); sum+=(star*.42+night*2.)*worn.colour*worn.cover; sheen*=1.-worn.cover;` : ''}
    // While she lowers it a glint runs along its upper edge, and says that she still has it.
    sum+=held*((star*vec3(.95,.80,.52)+night*vec3(9.,15.,19.)/(1.+4.*star.r))*(.16*inner*(.5+.5*uneven((at.x+at.y)*37.))+.030*image)); sum+=held*star*vec3(1.,.86,.62)*.55*exp(-(.150-at.y)/.0012)*pow(.5+.5*cos(at.x*21.+toStarHere.x*31.+toStarHere.y*47.),6.);
    // The writing of the plates that are farther away. In the light of the star it is gold, under a lamp and in the moonlight pale blue.
    float digit=texture2D(page,q).r*far*writes; sum+=digit*(star*mix(vec3(.42,.30,.14),vec3(1.05,.68,.24),held)+(fromLamp+night)*(band.r > 0. ? vec3(.15,.22,.29) : vec3(.17,.31,.47)));
    if (band.r > 0.) {
      float reaches=1.-smoothstep(.20,.54,world.y-at.y);
      sum+=band*(.086*inner+digit*vec3(.72,.47,.22))*reaches;
    }
    // From a little farther off one knows the pane by the breath of dust that the star lights on it, more towards its edges, and by its bright rim.
    sum+=held*far*star*vec3(1.,.86,.62)*(.010+.030*exp(-rim/.020)+.30*edge+.12*exp(-squared((rim-.0085)/.0030)));
    float covers_=clamp(.02+mirror*.25+.55*edge,0.,1.);
    if (shelved > 0. && held < .5) {
      float text_=texture2D(page,q).r;
      sum+=shelved*inShelf*(.010+.36*text_+.48*edge);
      covers_=mix(covers_,.78,shelved);
    }
    if (loading > .5) {
      vec3 silver=vec3(.22,.50,1.), warm=star*vec3(1.2,.91,.55);
      float ink=texture2D(page,q).r;
      sum+=(silver+warm)*(.029+.075*image+.38*inner+.44*exp(-rim/.003));
      sum+=ink*(silver+warm*1.8)*(.36+.56*writes);
      float peak=max(sum.r,max(sum.g,sum.b));
      sum/=1.+peak*.68;
      covers_=clamp(covers_+.14+.32*ink+.19*inner,0.,.93);
    }
    ${near ? `// In the shelf: seven layers of writing, one behind the other, full of the light of her lamp, so that one hardly looks through, between polished borders. As it comes out the image of the lamp runs over it.
    if (shelved > 0.) {
      float deep_=max(max(texture2D(more,q).r,.75*texture2D(more,q.yx+vec2(.31,.17)).r),.6*texture2D(more,1.-q+vec2(.13,.41)).r), sign_=texture2D(page,q).r, runs=at.x*.55+at.y*.83-gleam;
      vec3 full=inShelf*(.014+.26*deep_*(1.-.86*clears)+.75*sign_+vec3(1.3,1.,.85)*(.78*exp(-rim/.0022)+.05*exp(-rim/.012))+.09*exp(-squared(runs/.030)))+inShelf*worn.cover*.35;
      // Up before her face one looks through it again, and the light of the lamp lies in its writing and its borders.
      full*=1.-.55*clears;
      full=mix(full,vec3(4.4,1.42,.18),chosen*exp(-rim/.004)*.88);
      sum=mix(sum,full,shelved); covers_=mix(covers_,mix(.985,.16,clears),shelved);
    }` : ''}
    // Its rounded rim bends what stands behind it: there one sees the picture from farther inside, taken from the picture before this one, see archive-lens.mjs.
    float bends=held*(1.-smoothstep(.0070,.0115,rim)); ivec2 size_=textureSize(last,0);
    if (bends > 0. && size_.x > 1) { // So many metres of the plate has a point of the picture. It looks past the rim, or the rim would show itself again and again.
      vec2 inwards=vec2(dFdx(rim),dFdy(rim)); float perPoint=max(length(inwards),1e-7), slope=1.-rim/.0115; inwards/=perPoint; vec4 behind=textureLod(last,clamp((gl_FragCoord.xy+inwards*(.0145-rim+.006*slope)/perPoint)/vec2(size_),.002,.998),0.); if (behind.a >= 0.) { sum+=behind.rgb*bends*(.90-.25*slope)*vec3(.90,.98,1.); covers_=max(covers_,bends); } }
    gl_FragColor=vec4(sum,covers_);
  }`;

/**
 * The writing in the plate that she holds up, as in clip 4: a laser has written it into the glass, point by point, on seven layers, one behind the other. Each point throws back the light that meets it, gold in the light of the star and pale blue else. SOFT is how
 * wide a point becomes when the lens is sharp for something else, in thousandths of the height of the picture.
 */
const layers = 7, apart = .0011, pointVertex = `
  attribute float gilt; uniform float soft_, high, apart; uniform vec3 star, lampAt, lamp, night, toStar; varying vec3 light;
  void main() {
    vec4 p=modelMatrix*vec4(position,1.), seen=viewMatrix*p; vec3 toLamp=lampAt-p.xyz, t=toStar*mat3(modelMatrix);
    // Our lens is sharp for the first layer; the others lie deeper, each a little softer. Now and then a point looks straight into the light. When she turns the plate this glint runs along the lines.
    float glint=.75+2.2*pow(.5+.5*cos(38.*t.x+61.*t.y+position.x*47.+position.y*23.+fract(sin(dot(position.xy,vec2(1291.,7823.)))*43758.5)*2.2),10.), deep=(${(3*apart).toFixed(4)}-position.z)/${apart.toFixed(4)};
    float own=.00030*projectionMatrix[1][1]*.5*high/-seen.z, size=sqrt(own*own+pow((soft_+.9*deep)*.001*high,2.)), drawn=max(size,1.35);
    light=(star*vec3(1.,.70,.24)*glint*.78+(lamp/(.04+dot(toLamp,toLamp))+night*7./(1.+4.*star.r))*vec3(.36,.66,1.))*(own*own/(drawn*drawn))*apart*mix((deep<.5?.74:.10/(1.+.3*deep))*(1.-.075*soft_),2.3,gilt);
    gl_Position=projectionMatrix*seen; gl_PointSize=drawn;
  }`, pointFragment = 'varying vec3 light; void main() { float r=length(gl_PointCoord-.5); gl_FragColor=vec4(light*(1.-smoothstep(.36,.5,r)),1.); }';
async function createWriting(uniforms, rest) {
  const all = [], gilt = [], each = [pointsOfHeading(herWriting, true)];
  for (let n = 0; n < layers; n++) { await rest(); each.push(pointsOf(herWriting, n, true)); }
  each.forEach((flat, n) => { for (let i = 0; i < flat.length; i += 2) {
    // The first half of the points of a digit makes the whole of it, and for the layers behind the first one that is enough.
    if (n > 1 && i/2%pointsOfSign >= pointsOfSign/2) continue;
    all.push(flat[i], flat[i+1], (n ? 4-n : 3)*apart); gilt.push(+!n); } });
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(all), 3));
  shape.setAttribute('gilt', new T.BufferAttribute(new Float32Array(gilt), 1));
  const material = new T.ShaderMaterial({ uniforms, vertexShader:pointVertex, fragmentShader:pointFragment, transparent:true, depthWrite:false, blending:T.AdditiveBlending });
  return Object.assign(new T.Points(shape, material), { frustumCulled:false, renderOrder:8 });
}

/**
 * Tells the lens how far away the plate is while one hardly looks through it, see archive-soft.mjs: it adds no light, but writes its distance. Without it the writing would be as soft as whatever stands behind the plate, sharp before her arm and blurred beside it. It lies a little deeper than the writing.
 * When the plate is clear again, what stands behind it counts once more.
 */
const createStandIn = pane => Object.assign(new T.Mesh(pane, new T.ShaderMaterial({
  vertexShader:'void main() { vec4 p=modelMatrix*vec4(position,1.); p.xyz+=normalize(p.xyz-cameraPosition)*.012; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader:'void main() { gl_FragColor=vec4(0.,0.,0.,1.); }', transparent:true, blending:T.AdditiveBlending,
})), { renderOrder:7.5 });

export async function createCase({ renderer, rest, star, lamps, last = { value:null } }) {
  const root = new T.Group(), pane = new T.BoxGeometry(wide, wide, thick), pages = [];
  // In the case hers is the last one, and the others say something else.
  for (let id = 0; id < slots.many; id++) {
    pages.push(pictureOf(writingFor(id, taken.n)));
    await rest();
  }
  const light = { high:{ value:1080 }, apart:{ value:1 }, band:{ value:new T.Color(0) }, last, soft_:{ value:0 }, shelved:{ value:0 }, clears:{ value:0 }, gleam:{ value:1 }, more:{ value:pages.find((_, id) => id !== taken.n) }, toStar:{ value:star.way }, star:{ value:new T.Color(0) }, lampAt:{ value:lamps[0].light.position }, lamp:{ value:new T.Color(0) }, night:{ value:new T.Color(.012, .030, .085) } };
  light.acrossRims = { value:-1 };
  light.loading = { value:0 };
  light.chosen = { value:0 };
  const inShelf = plateInHall(when.atShelf);
  const surface = await readStuff(renderer), glassOf = (page, held, writes) => new T.ShaderMaterial({ vertexShader:vertex, fragmentShader:fragmentOf(held), uniforms:{ ...light, ...(held ? surface.uniforms : {}), page:{ value:page }, held:{ value:held }, far:{ value:1 }, writes:{ value:writes } }, transparent:true, premultipliedAlpha:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor });
  // Draw the row back to front and leave the nearest pane in the depth buffer.
  // Otherwise one inscription takes on the focus of each sleeve and knee behind it.
  const glasses = pages.map((page, id) => {
    const material = glassOf(page, 0, id === taken.n ? 2.1 : .09);
    material.depthWrite = true;
    material.userData.focusFromDepth = true;
    return material;
  });
  const reverse = pictureOf(herWriting, true), clear = glassOf(reverse, 1, 1);
  const all = glasses.map(surface => new T.Mesh(pane, surface));
  const close = new T.Mesh(pane, clear), writing = await createWriting(light, rest);
  const standIn = createStandIn(pane);
  close.add(writing, standIn);
  // Face and visor are drawn late, see archive-face.mjs, and one sees them through the plate in her hands.
  close.renderOrder = 7;
  const padded = createPaddedCase({ renderer });
  await padded.ready;
  root.add(padded.root, close, ...all);
  const middle = there([caseAt[0], .15, caseAt[1]]), besideTheCase = new T.Vector3();
  function stands(mesh, [right, above, , middle]) {
    const x = there(right), y = there(above);
    mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    mesh.position.copy(there(middle));
    mesh.visible = true;
  }
  return {
    root,
    live(after, frame, camera) {
      const { held, packs, panes } = stagedAt(after);
      light.acrossRims.value = after-when.crosses;
      light.loading.value = panes ? 1 : 0;
      light.chosen.value = soft(after, when.atShelf-.55, when.glove-.25)*(1-soft(after, when.drawn, when.drawn+.86));
      light.star.value.copy(star.light.color).multiplyScalar(star.light.intensity*.16);
      light.lamp.value.copy(lamps[0].light.color).multiplyScalar(lamps[0].light.intensity*(packs ? .11 : .02));
      // In the shelf it looks like the plates beside it, and so it comes out and up in the light of the lamp at her chest, until the star outshines it.
      light.shelved.value = 1-soft(after, when.half-.03, when.half+.38);
      light.clears.value = soft(after, when.half-.42, when.half-.06);
      standIn.visible = light.clears.value < .5;
      light.gleam.value = .34-.68*soft(after, when.drawn+.1, when.drawn+1.2);
      // Outside no star shines. There it is the light of the lamp that runs along inside the glass.
      light.toStar.value = packs ? besideTheCase.copy(lamps[0].light.position).sub(middle).normalize() : star.way;
      for (const one of all) one.visible = false;
      close.visible = false;
      const shelf = after >= when.leaves && after < when.gathers ? waiting : panes;
      shelf?.forEach((frame, n) => stands(all[n], frame));
      padded.root.visible = Boolean(packs);
      light.band.value.setRGB(.95, .80, .58).multiplyScalar(packs ? .5 : 0);
      if (held || (after >= when.leaves && after < when.atShelf)) {
        stands(close, held?.frame ?? inShelf);
        // From a metre on nobody can tell the points apart, and the picture of the page stands for them.
        const far = soft(camera.position.distanceTo(close.position), .80, 1.05);
        clear.uniforms.far.value = far;
        writing.visible = far < 1;
        light.apart.value = 1-far;
        // First we look at the glass, then through it, at her. Before her face the plate leaves no depth, so the lens does not know that it is not sharp any more. Its writing is drawn as soft as it is.
        light.soft_.value = 7*soft(after, when.half+1.9, when.half+3.1);
      }
      light.high.value = renderer.domElement.height;
      packs?.records.forEach((frame, n) => { if (n <= packs.moves) stands(all[n], frame); });
    },
    dispose() { for (const thing of [padded, pane, ...glasses, clear, reverse, ...pages, writing.geometry, writing.material, standIn.material]) thing.dispose(); },
  };
}
