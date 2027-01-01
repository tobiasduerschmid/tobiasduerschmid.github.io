// The slick edge of each lid moves with the skin. Measure distance to
// the lash roots in rest millimetres, never screen pixels. Stereo, turns
// and blinks therefore share the same submillimetre reflective strip.
import * as T from '/three/three.module.js';
import {sourceCount} from './film-crew-light.mjs';
import {canthus} from './crew/canthus.mjs';

// How far each point near an eye lies from the lid's rim, measured along the skin (metres; Infinity beyond REACH). An eyelid that folds over
// itself comes to lie within a millimetre of the lashes although its skin is many millimetres away from them: by the straight distance the
// fold was taken for the strip the lashes grow from, and when the lid unfolded it carried a brown patch of drawn roots.
function alongSkin(geo,loops,points,reach=.012){
  const at=geo.attributes.rest.array,index=geo.index.array,ways=new Map(),opposite=new Map(),length=(a,b)=>Math.hypot(at[3*a]-at[3*b],at[3*a+1]-at[3*b+1],at[3*a+2]-at[3*b+2]);
  const near=new Uint8Array(points),centres=loops.map(loop=>loop.reduce((c,i)=>c.map((v,e)=>v+at[3*i+e]/loop.length),[0,0,0]));
  for(let i=0;i<points;i++)if(centres.some(c=>Math.hypot(at[3*i]-c[0],at[3*i+1]-c[1],at[3*i+2]-c[2])<.032))near[i]=1;
  const join=(a,b)=>{for(const [p,q] of [[a,b],[b,a]]){if(!ways.has(p))ways.set(p,new Set());ways.get(p).add(q);}};
  for(let k=0;k<index.length;k+=3){
    const face=[index[k],index[k+1],index[k+2]];
    if(face.some(i=>i>=points||!near[i]))continue;
    for(let e=0;e<3;e++){
      const a=face[e],b=face[(e+1)%3],c=face[(e+2)%3],key=Math.min(a,b)*65536+Math.max(a,b);
      join(a,b);
      if(opposite.has(key))join(c,opposite.get(key)); // the other diagonal of each quad: ways on the net then run at most 8 % long
      else opposite.set(key,c);
    }
  }
  const far=new Float32Array(points).fill(Infinity);
  let front=new Set(loops.flat());
  for(const i of front)far[i]=0;
  while(front.size){
    const next=new Set();
    for(const a of front)for(const b of ways.get(a)??[]){
      const d=far[a]+length(a,b);
      if(d<far[b]-1e-9&&d<reach){far[b]=d;next.add(b);}
    }
    front=next;
  }
  return far;
}

export function markLids(geo,meta){
  // Which part of the lid a point belongs to is fixed on the shape the lids were first solved on: a later correction of the
  // rest shape (crew/form.mjs) moves the points, not their parts. Only the distance to the rim is that of the shape as it is.
  const now=geo.attributes.rest,field=new Float32Array(now.count*4);
  const rest=meta.sinceHair?new T.BufferAttribute(now.array.map((v,i)=>v-(meta.sinceHair[i]??0)),3):now;
  const anchor=new T.Vector3(),point=new T.Vector3(),delta=new T.Vector3();
  const headEnd=meta.teeth[0];
  const along=alongSkin(geo,meta.rings.slice(0,2),headEnd);
  for(let i=0;i<rest.count;i++)field[4*i]=-1;
  for(let side=0;side<2;side++){
    const loop=meta.rings[side],centre=anchor.fromArray(meta.eyes[side]);
    const line=rest===now?null:loop.map((index,j)=>new T.Line3(new T.Vector3().fromBufferAttribute(now,index),
      new T.Vector3().fromBufferAttribute(now,loop[(j+1)%loop.length])));
    const points=loop.map(index=>new T.Vector3().fromBufferAttribute(rest,index));
    const half=points.length/2;
    // The corner of the opening beside the nose.
    const corner=points[side?0:half];
    // Height of the upper rim over a place beside the nose.
    const rimAbove=points.filter((_,j)=>j>=half||j===0).sort((a,b)=>a.x-b.x);
    const over=x=>{
      for(let j=1;j<rimAbove.length;j++)if(x<=rimAbove[j].x){
        const a=rimAbove[j-1],b=rimAbove[j];
        return a.y+(b.y-a.y)*T.MathUtils.clamp((x-a.x)/Math.max(1e-6,b.x-a.x),0,1);
      }
      return rimAbove.at(-1).y;
    };
    const edges=points.map((a,j)=>{
      const chord=points[(j+1)%points.length].clone().sub(a);
      return {a,chord,scale:1/Math.max(1.e-15,chord.lengthSq())};
    });
    for(let i=0;i<headEnd;i++){
      point.fromBufferAttribute(rest,i);
      if(point.distanceToSquared(centre)>.025**2)continue;
      let d=1.,best=0,inset=0;
      for(let k=0;k<edges.length;k++){
        const {a,chord,scale}=edges[k];
        delta.subVectors(point,a);
        const t=T.MathUtils.clamp(delta.dot(chord)*scale,0,1);
        const distance=delta.addScaledVector(chord,-t).lengthSq();
        if(distance<d){
          d=distance;
          best=k+t;
          // Distance inward along the near radial direction, in mm.
          // The skin folds behind the rim for about 2 mm before it
          // meets the globe. Unsigned distance confuses that wet face
          // with uncovered skin in front of the roots.
          const distanceHere=point.distanceTo(centre);
          const foot=delta.negate().add(point);
          inset=1000*(foot.distanceTo(centre)-distanceHere);
        }
      }
      if(line){
        point.fromBufferAttribute(now,i);d=1.;
        for(const chord of line)d=Math.min(d,chord.closestPointToPoint(point,true,delta).distanceToSquared(point));
        point.fromBufferAttribute(rest,i);
      }
      const part=best/half;
      const x=part>1?2-part:part;
      field[4*i]=Math.max(-1,1.-250*Math.max(Math.sqrt(d),.93*along[i]));
      field[4*i+1]=part<1?1:0;
      field[4*i+2]=side?1-x:x; // increasing towards the punctum
      field[4*i+3]=Math.max(-3,Math.min(3,inset));
      // Behind the rims beside the nose lies the pocket between the end of the globe and the corner. There the third number
      // goes on from 1: 1 at the corner itself, 2 six millimetres away from it.
      if(field[4*i+2]>.6&&inset>.45){
        field[4*i+2]=1+Math.min(1,point.distanceTo(corner)/.006);
        // The second number there: how far under the upper lid the point lies, 0 at the lid, 1 four millimetres below it. The two millimetres
        // of wall that the lid's own thickness makes behind its rim belong to the lid.
        let wall=1;
        for(let k=half;k<edges.length;k++){
          const {a,chord,scale}=edges[k];
          delta.subVectors(point,a);
          wall=Math.min(wall,delta.addScaledVector(chord,-T.MathUtils.clamp(delta.dot(chord)*scale,0,1)).length());
        }
        field[4*i+1]=T.MathUtils.clamp((over(point.x)-point.y)/.004,0,1)*T.MathUtils.smoothstep(wall,.0010,.0032);
      }
    }
  }
  geo.setAttribute('lidRegion',new T.BufferAttribute(field,4));
}

// &marginview=1…: lab only, shows where the terms of this file act.
const marginView=Number(new URLSearchParams(globalThis.location?.search??'').get('marginview'))||0;

// The upper lid of each person as painted. fold: height of the crease in mm above the lashes at the middle of the eye, its share at the
// temple and at the nose, strength. tone: the lid's skin below the crease against the skin around it. roots, line: how
// dark and how broad (mm) the roots of the lashes stand.
const lids={
  sophia: {fold:[2.,.8,.3,.6],tone:[.97,.94,.96],roots:.96,line:.74},
  mara:   {fold:[4.7,.50,.45,1.],tone:[.68,.83,1.12],roots:.95,line:1.05},
  malik:  {fold:[2.7,.55,.45,.95],tone:[.66,.72,.78],roots:.92,line:1.05},
  captain:{fold:[1.5,.9,.5,.6],tone:[.88,.85,.85],roots:.66,line:.65}
};
export function lidShape(key){
  const {fold,tone,roots,line}=lids[key]??lids.malik;
  return {lidFold:{value:fold},lidTone:{value:[...tone,roots]},lidLine:{value:line},crepe:{value:({sophia:1.5,mara:.7,malik:.4,captain:0.})[key]??0.}};
}

export const tearMargin=`
  #define MARGIN_VIEW ${marginView}
  // The two sides of the folded eyelid can face in opposite directions.
  // Light diffusing through that thin sheet follows the curve of the
  // globe, while the lash line and the fine furrow still occlude light.
  // The head frame is independent of gaze and the rendering camera.
  uniform mat3 headBasis;
  uniform float lidClosure;
  varying float lidInset;
  ${canthus}
  #ifdef SOPHIA_EYES
    uniform vec3 sockets[2];
    // The tarsal plate turns out from under the stationary fold as
    // the lid descends. The roots continue to shade the wet margin.
    float emerges(float d){
      return smoothstep(.08,.88,lidClosure)*smoothstep(.04,.89,d);
    }
    float uncovered(vec4 edge){
      float d=4.*(1.-edge.x);
      float ends=smoothstep(.012,.18,edge.z)*(1.-smoothstep(.79,.99,edge.z));
      float raised=1.-smoothstep(.08,.55,edge.y);
      float plate=1.-smoothstep(5.6,7.86,d);
      return emerges(d)*ends*raised*plate*(1.-smoothstep(.06,.52,lidInset));
    }
  #endif
  #ifdef LID_CONTACT
    varying float wetDistance;
  #else
    const float wetDistance=9.;
  #endif
  uniform mat4 modelMatrix;
  uniform float crepe;
  float palpebralLobe(vec4 edge,float closure){
    #ifdef SKIN_MAP
      // The lids have their own true shape since the heads were corrected (crew/form.mjs): their own normals are right. The
      // flat plane that stood in for them ended in a straight line from the outer corner to the brow, a facet.
      return 0.;
    #endif
    float d=4.*(1.-edge.x);
    float top=1.-smoothstep(.05,.57,edge.y);
    float tendon=smoothstep(-.05,.227,edge.z)*(1.-smoothstep(.81,1.024,edge.z));
    float plate=smoothstep(.46,1.64,d)*(1.-smoothstep(4.56,7.71,d));
    return top*(.41+.59*tendon)*plate*(1.-.68*smoothstep(.43,.93,closure));
  }
  vec3 orbitSurface(vec3 site,float side){
    vec3 axis=vec3(.031*site.x+.165*side,.019*site.y-.065,1.);
    return normalize(mat3(modelMatrix)*headBasis*axis);
  }
  // Skin of the lids and of the roll below the eye: the thinnest of the body, laid in fine creases that follow the rim and
  // are crossed by slanting ones. Height in metres; fades before the lines fall below two pixels.
  float lidCrepe(float footprint){
    float d=4.*(1.-rim.x);
    if(d>7.95||lidInset>.6)return 0.;
    float u=30.*rim.z,lower=smoothstep(.4,.6,rim.y);
    float bow=grain(vec3(.21*u,.33*d,3.+4.*lower));
    float along=grain(vec3(.17*u+.2*d,1.35*d+2.2*bow,11.+7.*lower));
    float across=grain(vec3(.85*u+.55*d,.5*d-.38*u+1.4*bow,29.));
    float crease=smoothstep(.62,1.,1.-abs(2.*along-1.))+mix(.10,.55,lower)*smoothstep(.70,1.,1.-abs(2.*across-1.));
    float where=smoothstep(.5,1.6,d)*(1.-smoothstep(6.,7.9,d))*smoothstep(.04,.16,rim.z)*(1.-smoothstep(.70,.88,rim.z));
    return -.000030*crepe*crease*where*(1.-smoothstep(.30,.75,footprint));
  }
  float upperShelf(vec4 edge){
    float upper=1.-smoothstep(.063,.74,edge.y);
    float shelf=1.-smoothstep(1.26,2.54,4.*(1.-edge.x));
    return upper*shelf;
  }

  uniform vec4 lidFold; // crease over the lid: height in mm above the lashes, its share at temple and nose, strength
  uniform vec4 lidTone; // colour of the lid between lashes and crease, how dark the lash roots stand
  uniform float lidLine;
  // A lash visible in either reference photograph can sit several
  // millimetres above its root. Reconstruct the tarsal skin under it.
  // Distance is measured at rest. The tendons stay attached to the head
  // and the moving strands continue to cast their own shadows.
  vec3 upperLid(vec3 pigment,vec3 complexion,vec3 foundation,vec3 localPoint,
                vec4 edge,float closed){
    float d=4.*(1.-edge.x);
    #ifdef SKIN_MAP
      // The map holds the lid's own skin. Three things on it are shape, not paint, too fine for the mesh: the crease, where the
      // plate of the lid rolls in under the fold as the eye opens (it shades itself, and light catches on the roll above it); the
      // thinner, darker skin of the plate; and the roots of the lashes, so dense that they close to a line.
      float over=1.-smoothstep(.02,.45,edge.y);
      if(over<.001||d>7.9||lidInset>1.2)return pigment;
      float shut=smoothstep(.05,.8,closed);
      float along=clamp(edge.z,0.,1.);
      float arch=sin(3.14159*along);
      float bow=mix(mix(lidFold.y,lidFold.z,along),1.,pow(arch,.7));
      vec3 at=1000.*localPoint;
      float wander=.16*(grain(at*vec3(.9,.4,.4))-.5);
      float crease=lidFold.x*bow+wander;
      // Fold and plate run out softly before both corners: there the lids only meet.
      float ends=smoothstep(.0,.26,edge.z)*(1.-smoothstep(.86,1.02,edge.z));
      float gapTo=d-crease;
      float pixel=.7*fwidth(d);
      float fine=.11+.05*lidFold.x;
      float width=sqrt(fine*fine+pixel*pixel);
      float line=fine/width*exp(-gapTo*gapTo/(2.*width*width));
      float tuck=exp(-max(0.,-gapTo)/.75)*step(gapTo,0.)+exp(-gapTo/.28)*step(0.,gapTo);
      float roll=exp(-pow((gapTo-1.05)/.6,2.));
      float open=ends*(1.-.85*shut)*lidFold.w;
      float plate=(1.-smoothstep(-.5,.35,gapTo))*ends;
      vec3 result=pigment*mix(vec3(1.),mix(lidTone.rgb,vec3(dot(lidTone.rgb,vec3(.34)))*vec3(1.,.96,.98),.8*shut),plate*over*(1.-.35*shut));
      result*=1.-over*open*vec3(.62,.70,.72)*line;
      result*=1.-over*open*vec3(.26,.32,.34)*tuck;
      result*=1.+over*open*.07*roll;
      // The lashes themselves are drawn as hairs. Left for the skin: the pores they stand in, two or three uneven rows of small dark
      // dots over a slightly darker strip, and the soft shade the row throws up the lid. All of it runs out before the nose.
      float reach=lidLine*(.55+.45*smoothstep(1.02,.55,edge.z));
      float row=(1.-smoothstep(.9*reach,1.6*reach,d+.5*(grain(at*vec3(1.3,.7,.7))-.5)))*(1.-smoothstep(.62,.86,edge.z))*smoothstep(.0,.12,edge.z);
      #ifdef SOPHIA_EYES
        float exposed=emerges(d);
        row*=1.-0.940*exposed;
      #endif
      float dots=smoothstep(.52,.74,grain(at*vec3(5.3,3.1,3.1))+.12*(grain(at*vec3(1.1,.6,.6))-.5));
      dots=mix(dots,.3,smoothstep(.10,.32,pixel));
      result*=1.-row*over*lidTone.w*(vec3(.24,.28,.28)+vec3(.28,.30,.30)*dots);
      #ifdef SOPHIA_EYES
        over*=1.-0.940*exposed;
      #endif
      result*=1.-over*lidTone.w*(.20*(1.-smoothstep(reach,reach+1.7,d))+.30*(1.-smoothstep(0.,1.3,d)))*(1.-smoothstep(.6,.95,edge.z));
      return result;
    #else
    float upper=1.-smoothstep(.06,.68,edge.y);
    float close=smoothstep(.034,.94,closed);
    float tail=smoothstep(-.028,.241,edge.z)*(1.-smoothstep(.777,1.015,edge.z));
    float arc=(1.-smoothstep(mix(1.38,5.32,close),mix(4.56,7.95,close),d))*upper;
    arc*=mix(1.,.078+.922*tail,close);
    if(arc<.001)return pigment;
    float end=smoothstep(.62,1.,edge.z);
    vec3 p=1000.*localPoint;
    float colour=grain(p*vec3(.612,.963,.731))-.5;
    float stria=grain(p*vec3(1.18,.28,.62))-.5;
    float cells=grain(p*vec3(2.1,2.7,2.36))-.5;
    float plate=close;
    // The crease folds into shadow as the eye opens. The convex part
    // of the lid reflects a little of the key between root and fold.
    float fold=exp(-pow(abs(d-(3.68+.64*stria))*.64,2.))*tail;
    // The lashes are drawn as fibres. What is left for the skin is the
    // strip they grow from: about a millimetre, a shade more pigmented.
    float follicles=1.-smoothstep(.34+.08*colour,1.08+.14*stria,d);
    float line=follicles*(1.-.692*end);
    // The temporal lashes are longer and form a darker, narrow taper
    // towards the temple. This narrows as the upper lid closes.
    float outer=1.-smoothstep(.035,.271,edge.z);
    line=max(line,.826*outer*(1.-smoothstep(.4,1.3,d))*(1.-plate));
    float lashShade=1.-smoothstep(1.12,3.21,d);
    float lift=mix(.676,.8,plate)*(1.-(.091-.058*plate)*fold);
    lift*=1.-(.347-.215*plate)*lashShade;
    float granularity=.178*colour+.118*stria+.073*cells;
    vec3 tissue=mix(complexion,foundation,.65)*vec3(.928,.942,1.066);
    tissue*=lift*(1.+granularity);
    vec3 roots=tissue*vec3(.46,.38,.37);
    vec3 bare=mix(tissue,roots,line);
    // Keep the artist's actual socket shading outside the lash strip.
    float shade=1.-smoothstep(.015,.27,luminance(pigment)/max(.01,luminance(foundation)));
    float contact=mix(.635+.309*line,.943,plate);
    // In an open eye the occluded shadow belongs to the overhang.
    // During closure keep skin colour and the shadow of the actual fibres.
    contact*=mix(1.-.136*shade,1.,plate);
    #if MARGIN_VIEW==1
      return mix(pigment,vec3(0.,line,1.-line),arc);
    #endif
    return mix(pigment,bare,contact*arc);
    #endif
  }

  // The rims themselves. Skin turns to a moist, rosy band two millimetres broad that ends where it meets the globe; the lower one
  // looks up into the light and is seen, the upper one hangs in its own shade behind the lashes. Beside the nose the rims
  // run out into a pocket: pale wet tissue next to the globe, then the small red caruncle in the corner.
  // The light that falls on the front of the eye as a whole, for tissue that lies in a coarse bag of the mesh: neither that bag's creases
  // nor what the skin's own light map holds there (it is hidden, so black) may shade it. The lamps, seen from a plane that faces forward.
  vec3 lightBeforeEye(){
    vec3 ahead=normalize(mat3(modelMatrix)*headBasis*vec3(0.,.1,1.));
    vec3 sum=ambient*vec3(.416,.436,.473);
    for(int i=0;i<=${sourceCount};i++){
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec3 gain=i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.);
      sum+=.548*ray.energy*gain*throughSkin(dot(ahead,ray.direction),.35+ray.span)*mix(.2,1.,emitterPath(i,P+.004*ahead,ahead,ray.direction,ray.span,false).x);
    }
    return sum;
  }
  void lidEdge(inout vec3 value,vec3 n,vec3 v,vec3 incident,vec3 under,vec3 reflected,vec3 dome){
    float d=4.*(1.-rim.x);
    #if MARGIN_VIEW==2
      value=vec3(smoothstep(.1,.5,lidInset),d/4.,lidInset/3.);return;
    #elif MARGIN_VIEW==3
      value=vec3(rim.y,rim.z-1.,d/4.);return;
    #endif
    // Farther than 7 mm from the rims nothing is marked; at the end of the marked field single points counted as inside.
    float inside=smoothstep(.04,.42,lidInset)*smoothstep(-.95,-.78,rim.x);
    float lower=smoothstep(.35,.65,rim.y);
    float pocket=smoothstep(1.0,1.12,rim.z)*smoothstep(.45,.9,lidInset);
    #ifdef SOPHIA_EYES
      if(d>7.96)return;
      bool right=local.x>0.;
      vec3 sector=1000.*(transpose(headBasis)*(posed-(right?sockets[1]:sockets[0])));
      // A triangle can cross the end of the lid. Never project the
      // lower roll onto the skin on the far side of the tendon.
      float onLid=smoothstep(-.82,.48,fromNose(sector,right));
    #else
      if(inside+(1.-smoothstep(.3,1.3,d))<.001)return;
    #endif
    float blush=grain(local*vec3(900.,500.,700.));
    // The light as the skin beside took it, all rules for skin included: the tissues here only have another colour.
    vec3 lit=mix(value/max(under,vec3(.012)),luminance(value)/max(.012,luminance(under))*vec3(1.13,.95,.83),.75);
    // Behind the rim beside the nose the skin's own light map is black: there, too, the light before the eye counts.
    float deep=smoothstep(.35,1.1,lidInset)*smoothstep(.45,.62,rim.z);
    vec3 before=deep+pocket>.002?luminance(lightBeforeEye())*vec3(1.13,.95,.83):vec3(0.);
    lit=mix(lit,max(lit,.62*before),deep*lower);
    // Lower band: thin mucosa over blood, on a base of the person's own skin.
    vec3 rose=luminance(under)*vec3(1.12,.64,.57)+vec3(.030,.015,.014);
    rose*=.72+.24*blush;
    float band=lower*max(inside,.55*(1.-smoothstep(.1,.9,d)))*(1.-pocket);
    #ifdef SOPHIA_EYES
      band*=1.-smoothstep(1.52,2.31,d);
    #endif
    // The first millimetres of skin under it are the thinnest of the face: blood and vein show through, violet rose, darker than the cheek.
    float thin=lower*(1.-inside)*(1.-smoothstep(.8,4.6,d))*smoothstep(.02,.2,rim.z)*(1.-smoothstep(.85,1.,rim.z));
    value*=mix(vec3(1.),vec3(.90,.76,.80),thin);
    #ifdef SOPHIA_EYES
      // Diffuse shadow in the fold under the lid. The moving volume
      // sees less of the sky at the deepest part. This vanishes at
      // the two tendons, and the wet face behind the lip stays clear.
      float outsideLid=1.-smoothstep(.1,.66,lidInset);
      float tendon=smoothstep(.005,.24,rim.z)*(1.-smoothstep(.72,1.01,rim.z));
      float place=2.*rim.z-.92;
      float roll=5.1-1.7*place*place+.18*(blush-.5)+0.51*tendon;
      float around=exp(-pow(abs((d-roll)/1.46),2.));
      float nook=exp(-pow(abs((d-roll)/.53),2.));
      float arc=outsideLid*tendon*lower*onLid;
      value*=1.-arc*(.217*around+.073*nook)*vec3(.94,1.,1.03);
      float upper=(1.-lower)*outsideLid*(1.-smoothstep(1.1,3.6,d));
      float outer=(1.-smoothstep(.015,.23,rim.z))*(1.-smoothstep(1.0,3.9,d));
      value*=mix(vec3(1.),vec3(.87,.73,.66),outsideLid*tendon*lower*(1.-smoothstep(.22,2.6,d)));
      upper*=1.-.8*smoothstep(.78,.99,rim.z);
      float free=emerges(d);
      upper*=1.-1.000*free;
      outer*=1.-0.920*free*(1.-lower);
      value*=1.-.49*upper*vec3(.89,1.,1.03);
      value*=1.-.196*lower*outsideLid*tendon*(1.-smoothstep(.28,1.46,d))*vec3(.88,1.,1.);
      value*=1.-.252*upper*tendon*(1.-smoothstep(.77,2.1,d));
      value*=1.-.42*outer*vec3(.94,1.,1.03);
      rose*=.799*vec3(1.,.87,.87);
      // A broad trough beneath the lower roll, warmer where the
      // vascular skin is stretched thin over the cheek.
      vec3 beforeFold=value;
      float crease=exp(-pow(abs((d-roll)/1.75),2.))*arc*(1.-smoothstep(6.05,7.81,d));
      float lowerRoot=lower*outsideLid*tendon*(1.-smoothstep(.85,2.3,d));
      value*=exp(crease*vec3(-0.083+.061,-0.083-.112,-0.083-.181));
      value*=exp(-lowerRoot*0.16*vec3(.83,1.,1.12));
      // The tarsal plate: a low fold running out towards the nose.
      float outerHalf=1.-smoothstep(.56,.98,rim.z);
      float arch=sin(clamp(rim.z,0.,1.)*3.14159);
      float shelf=2.9*(.75+.25*arch)-.59*(1.-outerHalf);
      float tarsal=d-shelf-.2*(blush-.5);
      float turned=(1.-lower)*outsideLid*onLid*(1.-smoothstep(.04,.72,lidClosure));
      float slope=turned*smoothstep(.01,.23,rim.z)*(.16+.84*outerHalf)*(1.-smoothstep(5.66,7.58,d));
      float arcLight=exp(-pow(abs(tarsal/1.04),2.));
      float rootLight=1.-smoothstep(.25,3.66,d);
      float gathering=mix(rootLight,arcLight*(.78+.22*blush),0.4);
      value*=exp(-0.7*slope*gathering*vec3(.90,1.,1.12));
      float aboveBand=turned*(.33+.67*tendon)*smoothstep(1.,2.65,d)*(1.-smoothstep(5.4,7.76,d));
      value*=exp(aboveBand*vec3(.094,.012,-.128));
      float lipArc=(.76+.24*arch)*tendon*outsideLid*onLid*lower;
      float blushRoll=smoothstep(1.5,3.8,d)*(1.-smoothstep(6.,7.8,d));
      value*=exp(lipArc*blushRoll*vec3(.057,-.045,-.168));
      float tipShade=(1.-smoothstep(.0,0.268,rim.z))*outsideLid*(1.-smoothstep(.22,4.1,d));
      float cornerMask=(1.-smoothstep(.32,.97,lidClosure))*(1.-smoothstep(3.,5.1,d));
      value*=exp(-0.65*tipShade*vec3(.80,1.,1.06)*cornerMask);
      float ridge=exp(-pow(abs((d-3.6+.2*(blush-.5))/.48),2.));
      value*=exp(-0.28*slope*ridge*vec3(.85,1.,1.11));
      float skylight=smoothstep(.16,.64,ambient);
      float lidArc=outsideLid*onLid*(1.-smoothstep(3.,6.98,d));
      float incidentSkin=luminance(incident);
      float grazingFill=(1.-skylight)*lidArc*(1.-smoothstep(.18,.62,incidentSkin));
      value=mix(beforeFold,value,mix(0.12,1.,skylight));
      value+=grazingFill*vec3(1.,.66,.52)*0.014;
    #endif
    value=mix(value,rose*lit,.80*band);
    // Tears stand on the band where it is close to the globe and along its front edge: broken, small lights.
    float near=1.-smoothstep(.25,1.1,wetDistance);
    float drops=smoothstep(.55,.85,grain(local*vec3(1250.,300.,300.)));
    #ifdef SOPHIA_EYES
      // The meniscus lives on the moving lower lid, at the sampled
      // distance from the cornea. Suppress it in the corners.
      float wet=band*(1.-smoothstep(.16,.7,wetDistance))*smoothstep(.03,.19,rim.z);
      float broken=smoothstep(.41,.79,grain(local*vec3(870.,530.,410.)));
      float small=smoothstep(.39,.90,grain(local*vec3(2250.,2000.,1250.)));
      vec3 glimmer=vec3(.96,.96,1.)*dot(dome,vec3(.27,.59,.14));
      float clear=1.-smoothstep(.38,.87,lidClosure);
      float opening=smoothstep(.12,.38,rim.z)*(1.-smoothstep(.72,1.,rim.z));
      wet*=mix(.12,1.,opening);
      float pin=broken*small;
      float gatherWater=smoothstep(.046,.59,pin);
      float pressure=right?nasalPressure.y:nasalPressure.x;
      float openness=1.-smoothstep(.25,.89,lidClosure);
      float moving=openness*pressure;
      float exposed=mix(1.,mix(0.13,0.78,gatherWater),0.62+moving*(1.-0.62));
      value+=clear*wet*glimmer*exposed*(meniscusGlow+meniscusSpots*pin);
      // Tangent to the globe at the lower wet rim. At grazing angles
      // a very small section of the meniscus reflects the open sky.
      mat3 orbitBasis=mat3(modelMatrix)*headBasis;
      vec3 toward=transpose(orbitBasis)*v;
      float grazing=1.-smoothstep(.09,.56,abs(toward.z));
      if(grazing*clear*band>.002){
        vec3 atRim=transpose(headBasis)*(posed-(local.x>0.?sockets[1]:sockets[0]));
        vec3 alongRim=normalize(vec3(atRim.z,.34*atRim.x,-atRim.x));
        vec3 gather=vec3(0.);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          vec3 source=transpose(orbitBasis)*ray.direction;
          vec3 h=normalize(source+toward);
          float sine=dot(h,alongRim);
          float width=.029+.27*ray.span;
          float beam=exp(-sine*sine/(width*width))/width;
          gather+=ray.energy*beam*smoothstep(-.08,.3,source.z)*smoothstep(-.26,.13,source.y);
        }
        float lineMask=smoothstep(.04,.25,rim.z)*(1.-smoothstep(.62,.79,rim.z));
        vec3 dew=1.62*grazing*clear*band*gather*(.16+broken)*(.25+.75*near)*lineMask;
        // Restrict the view of the sky to the available solid angle
        // inside the angle of the two wet surfaces.
        float returned=dot(dew,vec3(.27,.59,.14));
        float matte=dot(value,vec3(.27,.59,.14));
        float left=max(.001,rimLimit-1.75*matte);
        value+=dew*(left/(left+returned));
      }
      value+=band*(.02+.45*drops)*(.3+.7*near)*(.24*incident+.6*reflected)*mix(1.,exposed,0.91);
    #else
      // The tears' own line, a quarter of a millimetre high, in the angle between lid and globe: being round it mirrors some lamp nearly
      // everywhere (height .25 mm, normal eyes, by optical coherence tomography).
      float line=lower*inside*(1.-pocket)*(1.-smoothstep(.10,.34,wetDistance));
      value=mix(value,value*.72+luminance(dome)*vec3(.30,.27,.24)*(.35+.9*drops),.85*line);
      value+=band*(.04+.48*drops)*(.35+.65*near)*(.26*incident+1.5*reflected)*(1.-smoothstep(.0,.9,rim.z-.75)*.5);
    #endif
    // Upper band: the same moist rose skin, two millimetres of it, hanging in the shade of lid and lashes; behind it the inside of
    // the lid, where hardly any light comes.
    // Towards the temple the two rims close to a narrow angle: the wall behind them lies deep in it.
    float angle_=(1.-smoothstep(.03,.17,rim.z))*smoothstep(.25,1.3,lidInset);
    value*=1.-.72*angle_;
    float ceiling=(1.-lower)*inside*(1.-pocket);
    // Beside the nose a fold of skin hangs over the corner: there the skin itself turns round into the shade.
    float beside=smoothstep(.5,.92,rim.z);
    float hidden=mix(mix(.17,.40,beside),mix(.03,.10,beside),smoothstep(.2,2.2,lidInset+.3*(blush-.5)));
    value=mix(value,value*vec3(1.12,.80,.78)*hidden,ceiling);
    #ifdef SOPHIA_EYES
      float lining=smoothstep(.11,.83,lidInset)*smoothstep(-1.,-.77,rim.x);
      value=innerCorner(value,sector,right,mat3(modelMatrix)*headBasis,lining);
    #else
    // The pocket beside the nose (red: the caruncle of Epic's T_EyeSclera_D): from the globe inwards the pale conjunctiva, a soft crescent fold of it, then the caruncle, a small rose
    // body with fine bumps, always wet. The mesh there is a coarse bag: it takes the smooth light in front of the whole eye, not its own creases.
    float away=6.*(rim.z-1.);
    float bumps=grain(local*vec3(2100.,2400.,1900.));
    float red=1.-smoothstep(1.4,3.6,away+.9*(blush-.5));
    // At the border of the marked pocket the measure runs from the rim's own to this one within a face: no corner of the eye there.
    float steep=fwidth(rim.z)/max(1.e-6,1000.*max(length(dFdx(local)),length(dFdy(local))));
    red*=1.-smoothstep(.24,.40,steep);
    float crescent=(1.-smoothstep(.24,.40,steep))*exp(-pow((away-3.9-.5*(blush-.5))/.55,2.));
    float threads=smoothstep(.55,.95,grain(local*vec3(1100.,4700.,1700.)+1.6*blush))*smoothstep(2.6,4.,away);
    // One course of colour from the corner to the white, the same as on the globe (cornerInk in film-crew-ocular.mjs): no seam where they meet.
    vec3 tissue=mix(vec3(.364,.098,.088),mix(vec3(.43,.27,.245),vec3(.47,.375,.35),smoothstep(3.2,6.,away)),1.-red);
    tissue*=1.-vec3(.02,.10,.11)*crescent-vec3(.02,.10,.11)*threads;
    tissue*=.92+.22*bumps*red+.06*blush;
    if(pocket<.002)return;
    vec3 broad=before*mix(.78,.90,smoothstep(2.5,6.,away));
    // The upper lid overhangs this place as it does the globe: the same soft shade under its rim (betweenLids there), deepest in the corner.
    float cave=(.16+.84*(1.-exp(-(4.*rim.y+.1)/1.6)))*mix(.84,1.,smoothstep(.0,3.4,away));
    cave=mix(cave,max(cave,.52),red); // the caruncle stands forward, past the lid's shade
    float gleam=smoothstep(.70,.90,bumps)*red;
    vec3 wetTissue=broad*(tissue*cave+.95*gleam*cave)+1.2*gleam*reflected;
    value=mix(value,wetTissue,pocket);
    #endif
  }
`;
