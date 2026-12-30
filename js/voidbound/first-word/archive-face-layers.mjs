import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { mirrored as aroundIt } from './archive-face-mirror.mjs';
import { mirroredSky } from './archive-vault-sky.mjs';
import { otherLook } from './archive-face-other.mjs';
import { filmCurve } from '../other-astronomers/lens.mjs';

// What one sees in a helmet: the portrait as a card in the middle of it, and before it the glass, on which stands what archive-face-mirror.mjs says. The helmet itself, outside and inside, is in archive-helmet.mjs. Places in here are metres from the neck of
// somebody 1.75 m tall: x to the right, y up, z to the back, because in three.js things look along -z. All of them share their uniforms, see `shared` in archive-face.mjs.

/** The egg of the helmet and its visor, as in tools/helmet/surface.py, with z turned round. */
export const helmet = { middle:[0, .128, -.004], radii:[.134, .148, .150], swells:1.040 };
const visor = { wide:1.16, tall:.66, tilt:-.02 };
/**
 * A portrait is so wide in metres. It shows somebody as one sees them from 27 degrees beside the way they look. A helmet is fixed to its suit, and the head turns in it. So it turns until we see it from there, but no farther than a neck can: we may
 * stand so many degrees to the left or to the right of where the helmet points.
 */
export const card = { wide:.392, from:[0, .150, -.016], turns:[-52, 48] };

/** A place on the visor: how far it is from its middle to its edge, 0 to 1, and an angle around it. The edge is a rounded square. OUT is how far it stands before the shell. */
function onVisor(edge, turn, out = helmet.swells) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)].map(v => Math.sign(v)*Math.sqrt(Math.abs(v))), aside = visor.wide*edge*c, up = visor.tall*edge*s+visor.tilt;
  return [Math.sin(aside)*Math.cos(up), Math.sin(up), -Math.cos(aside)*Math.cos(up)].map((v, k) => helmet.middle[k]+helmet.radii[k]*out*v);
}
export function visorShape(rings = 28, around = 96) {
  const shape = new T.BufferGeometry(), places = [], normals = [], edges = [], order = [];
  for (let i = 0; i <= rings; i++) for (let k = 0; k <= around; k++) {
    const edge = 1.02*i/rings, place = onVisor(edge, 2*Math.PI*k/around);
    places.push(...place);
    normals.push(...new T.Vector3(...place.map((v, n) => (v-helmet.middle[n])/helmet.radii[n]**2)).normalize().toArray());
    edges.push(edge);
    if (i && k) { const a = i*(around+1)+k, b = a-around-1; order.push(a, a-1, b, b, a-1, b-1); }
  }
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  shape.setAttribute('edge', new T.Float32BufferAttribute(edges, 1));
  shape.setIndex(order);
  return shape;
}

// At arm’s length the curved rim can fill a corner of a wide lens
// even when the neck is well outside the picture. Test the actual
// glass against the six clipping planes, in helmet coordinates.
export function visorInView(shape) {
  shape.computeBoundingSphere();
  const clip = new T.Matrix4(), frustum = new T.Frustum();
  return (camera, neck) => {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(neck);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    return frustum.intersectsSphere(shape.boundingSphere);
  };
}

// --- What one sees through each other ---------------------------------------------------------------------------------------------------------
/** Her portrait comes as a picture for the screen, so it is taken back into light before the lens of the film develops it. */
export const createPortrait = shared => new T.Mesh(new T.PlaneGeometry(card.wide, card.wide), new T.ShaderMaterial({ uniforms:shared, transparent:true,
  vertexShader:`varying vec2 at; varying vec2 deep; varying vec3 world, skinLight, across_, up_; uniform float mirrored; uniform sampler2D portrait; void main(){ skinLight=max(textureLod(portrait,vec2(.50,.50),6.).rgb,textureLod(portrait,vec2(.665,.50),6.).rgb); at=vec2(mix(uv.x,1.-uv.x,mirrored),uv.y); world=(modelMatrix*vec4(position,1.)).xyz; across_=mat3(modelMatrix)*vec3(${card.wide},0.,0.); up_=mat3(modelMatrix)*vec3(0.,${card.wide},0.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); deep=vec2(gl_Position.w,projectionMatrix[3].z); }`,
  fragmentShader:`varying vec2 at,deep; varying vec3 world, skinLight, across_, up_; uniform sampler2D portrait; uniform float shown, mirrored, strands, lightSide, backlit, moonlit, hairFrom, dim; ${filmCurve} ${aroundIt}
    // How much of a place in her portrait is hair: all of it over the line where it begins, before her ear and beside her far temple, and between that single strands that hang over her brow, which one knows by their being darker than her skin. BESIDE says how bright it is there beside her skin.
    float hairAt(vec2 p,float beside) {
      float line=.795-4.5*(p.x-.60)*(p.x-.60), over=smoothstep(-.016,.014,p.y-line), left=.395+.24*(p.y-.45), before_=smoothstep(.012,-.012,p.x-left)*smoothstep(.40,.46,p.y)*smoothstep(.85,1.2,length((p-vec2(.352,.535))/vec2(.036,.072))), far_=smoothstep(.690,.712,p.x+.25*(p.y-.70))*smoothstep(.600,.640,p.y);
      float hangs=smoothstep(.655,.690,p.y)*smoothstep(.440,.470,p.x)*smoothstep(.97,.62,beside); return max(max(over,.82*hangs),max(before_,far_));
    }
    void main(){
      // Small faces are taken from a finer grade, or they would be softer than the suits around them.
      vec4 c=texture2D(portrait,at,-.9*smoothstep(1.6,3.,deep.x)); if (c.a < .003) discard;
      // Ears, hair and nape lie farther back than eyes and lips.
      vec2 off=(at-vec2(.60,.56))/vec2(.24,.32); float behind=.085*smoothstep(.55,1.6,dot(off,off)); gl_FragDepth=gl_FragCoord.z+.5*deep.y*(1./(deep.x+behind)-1./deep.x);
      // Close to white the way back into light runs away, the red first. So nothing of it is taken for brighter than this.
      // Her skin was painted softer than his. Pores and fine lines get a little more contrast, so that both have been filmed through one lens.
      c.rgb+=strands*.75*clamp(c.rgb-textureLod(portrait,at,2.4).rgb,-.10,.06)*c.a;
      vec3 skin=undeveloped(max(c.rgb,0.)*min(1.,.925/max(c.r,max(c.g,c.b))));
      skin=mix(vec3(dot(skin,vec3(.3,.5,.2)))*vec3(1.,.8,.62),skin,c.a*c.a);
      // Her hair is black in every light: it takes about a tenth of what lights her skin, and only a third of its colour, for the red in that belongs to the skin. Only with the light behind it does it shine brighter. The painter lit it as brightly as the skin.
      vec3 onHer=undeveloped(min(skinLight,vec3(.925))); float beside=dot(skin,vec3(.3,.5,.2))/max(dot(onHer,vec3(.3,.5,.2)),1e-4); skin=mix(skin,mix(vec3(dot(onHer,vec3(.3,.5,.2))),onHer,.34)*vec3(.112,.102,.094)*pow(clamp(beside,.03,mix(.46,1.30,backlit))/.40,1.15),strands*hairAt(at,beside));
      // The painter let warm light fall on the hair over her far temple. Without gold there is none.
      float warm=strands*smoothstep(.69,.73,at.x)*smoothstep(.57,.62,at.y)*(1.-gold); skin=mix(skin,vec3(dot(skin,vec3(.3,.5,.2)))*vec3(1.04,1.,.98),.8*warm);
      // Moonlight has hardly any colour but blue, and so has whatever it lights, most of all what is bright: the painted hair would else be fair.
      float bare=dot(skin,vec3(.3,.5,.2)); skin=mix(skin,vec3(bare)*vec3(.72,.95,1.16),moonlit*mix(.55,.80,smoothstep(.10,.45,bare)));
      // The padding of the helmet closes around her, so its shade lies on her hair and on her neck.
      vec2 q=(at-vec2(.555,.600))/vec2(.325,.375); skin*=mix(1.,padding,smoothstep(.55,1.15,dot(q,q)))*mix(.05,1.,smoothstep(.27,.345,at.y));
      // As in clip 4, the hard white light on the crown rolls off.
      skin/=1.+smoothstep(.54,.72,at.y)*.43*max(0.,skin.g-.32);
      // Black hair with the light behind it has a thin, pale edge of single strands, golden or as white as the lamp, and right behind that it is dark. When the light comes from the front, the strands beside her brow belong to it, too. That is so over her far temple, from a line that runs from the outer corner of her far eye up to her parting, and wherever she turns, along the last bit of her outline.
      float parts=hairFrom-.874*pow(max(at.y-.62,0.),1.51), last=(1.-textureLod(portrait,at+vec2(.022,.007),2.).a)*smoothstep(.635,.670,at.y)*step(.6,at.x), temple=strands*max(smoothstep(parts-.004,parts+.016,at.x)*smoothstep(.575,.625,at.y),last)*backlit;
      if (temple > 0.) {
        float line=dot(c.rgb,vec3(.3,.5,.2)), outside=1.-textureLod(portrait,at+vec2(.0115,.0040),1.).a, beside=1.-textureLod(portrait,at+vec2(.0230,.0080),2.).a;
        skin=mix(skin,mix(vec3(line)*mix(vec3(.96,1.,1.05),vec3(1.17,1.,.70),gold > 0. ? 1. : 0.),c.rgb,.30)*line*(.022+.125*outside+.030*beside),temple);
      }
      // The light grazes over nose and cheek and does not get round to her near side. There it is as blue as the hall.
      float turnsAway=1.-smoothstep(.36,.60,at.x-.16*(at.y-.5)); skin*=mix(vec3(1.),vec3(.42,.49,.66),turnsAway*mix(.55,1.,gold)*max(0.,lightSide));
      // Where we look under the rim of the helmet, what is in it lies in its shade.
      skin=mix(skin,vec3(dot(skin,vec3(.3,.5,.2)))*vec3(.030,.034,.046),dim);
      gl_FragColor=vec4(skin*bright*onSkin(world,at,across_*(1.-2.*mirrored),up_,normalize(cross(across_,up_))),c.a*smoothstep(.10,.24,at.y)*shown);
    }` }));
/** So wide are the squares in which scratches lie, in metres, and so strong is each kind. */
const scratched = [[.0074, .9], [.0043, .5], [.0127, 1.]];
/**
 * Fine scratches, as every visor has them after a day of work. A groove throws light on only across its own way. So one sees them around the mirror image of a light alone, where they lie across the way to it, and there they stand around it like a web. TO is the way to the light, RAY where the glass mirrors, and P a place on
 * the glass.
 */
const webOf = `
float grooves(vec2 p,vec2 way,float square,float seed) {
  vec2 q=p/square, cell=floor(q), off=fract(q)-.3-.4*vec2(chance(cell+seed),chance(cell+seed+17.)); float turn=6.2831853*chance(cell+seed+41.); vec2 along=vec2(cos(turn),sin(turn)); float thin=.00005+.6*length(fwidth(p));
  return smoothstep(thin,0.,abs(dot(off,vec2(-along.y,along.x))*square)-.00002)*smoothstep(.42,.20,abs(dot(off,along)))*exp(-90.*pow(dot(along,way),2.))*step(.35,chance(cell+seed+73.))*min(1.,.00011/thin);
}
float web(vec3 ray,vec3 to,vec2 p,mat3 ways) {
  vec3 off=(ray-to)*ways; float far2=dot(off,off); if (far2 > .5) return 0.;
  vec2 way=normalize(off.xy+1e-5); return (${scratched.map(([square, strong], n) => `${strong.toFixed(2)}*grooves(p,way,${square.toFixed(4)},${(n*7.3+1).toFixed(1)})`).join('+')})*exp(-far2*9.);
}`;
/** The glass. It adds what it mirrors, and her breath takes away a little of what is behind it. */
export const createGlass = (shape, shared) => new T.Mesh(shape, new T.ShaderMaterial({ uniforms:shared, transparent:true, depthWrite:false, premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:'attribute float edge; varying float rim; varying vec3 world, out_, at, from; void main(){ rim=edge; from=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; at=position; out_=normalize(mat3(modelMatrix)*normal); world=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }',
  fragmentShader:`varying float rim; varying vec3 world, out_, at, from; uniform float fogged, mirrored, veiled, meets, dim, closed; uniform vec3 starLight, cardAt; uniform mat3 cardWays; uniform mat4 modelMatrix; uniform sampler2D portrait; ${aroundIt} ${otherLook} ${webOf}
    ${mirroredSky}
    uniform vec4 forelight;
    // Where in her portrait one looks through the glass here.
    vec2 behindIt() { vec3 way=at-from; float t=dot(cardAt-from,cardWays[2])/dot(way,cardWays[2]); vec3 p=from+way*t-cardAt; vec2 uv=vec2(dot(p,cardWays[0]),dot(p,cardWays[1]))/${card.wide}+.5; uv.x=mix(uv.x,1.-uv.x,mirrored); return uv; }
    void main(){
      vec3 n=normalize(out_), seen=normalize(cameraPosition-world); float facing=max(dot(n,seen),0.), once=.04+.96*pow(1.-facing,5.), both=2.*once/(1.+once);
      // How much of what one sees through it is her: 1 on her face, 0 where one looks into the dark helmet. As in a window at night, what is around stands clearly in the glass wherever it is dark behind it, and as a breath on a face. That is so in every picture.
      vec2 uv=behindIt(); float her=smoothstep(.02,.45,textureLod(portrait,clamp(uv,0.,1.),6.).a*smoothstep(.14,.22,uv.y))*(1.-veiled)*(1.-dim)*(1.-closed);
      // A coat as thin as breath makes it mirror a little more than bare glass. The second face of the glass, 3 mm behind the first, mirrors everything once more, a little beside, and the more so the more we look along it.
      vec3 aslant=(seen-n*facing)/max(facing,.25), ray=reflect(-seen,n), ray2=reflect(-seen,normalize(n-.021*aslant)); float mirrors=(both+.115*(1.-both))*2.4*(1.+.8*smoothstep(.45,.95,rim))*mix(1.,takenAt.w < 10. ? .05 : .17,her)*(1.+.9*closed);
      vec3 light=(withOther(around_(ray,0.),ray,meets)*.80+around_(ray2,.8)*.20)*mirrors;
      float width=max(length(dFdx(ray)),length(dFdy(ray)));
      if(place>1.5) light+=skyInGlass(world,ray,width)*mirrors*.51;
      // Nothing that is mirrored may stand on a face like paint.
      light/=1.+9.*her*max(light.r,max(light.g,light.b));
      // Lamps are so bright that one sees them in bare glass.
      light+=(lampsIn(world,ray)+.35*lampsIn(world,ray2))*both*(1.-.80*her);
      // The star itself does not stand in it: it is behind her. But where one looks along the glass, its light runs around the edge.
      vec3 star=starLight*gold*arrived(toStar); float along=pow(1.-facing,6.), burns=max(dot(n,toStar)+.55,0.); light+=star*along*burns*.62;
      // Dust and fine scratches throw on what comes from behind, and letters of light lie on them.
      vec2 p=at.xy/.001, cell=floor(p*.35), off=fract(p*.35)-.25-.5*vec2(chance(cell+3.),chance(cell+9.)); float specks=step(.955,chance(cell))*smoothstep(.10+.14*chance(cell+5.),.02,length(off))*soft_(p*.02+3.), smear=soft_(p*vec2(.012,.03))*soft_(p*.05+7.);
      float lit=max(dot(-n,toStar)*.5+.5,0.); light+=star*lit*(specks*.045+smear*smear*.009)*(1.-.9*her)+onGlass(world,n,star);
      light+=fromLamps(world,-n)*(specks*.05+smear*smear*.006);
      // The glass leans farther forward at its top than the egg it is cut from, so the image of the star stands high under the frame and never before an eye.
      mat3 ways=mat3(modelMatrix); vec3 high=reflect(-seen,normalize(n-.31*normalize(ways[1]))); light+=starLight*gold*arrived(toStar)*web(high,toStar,at.xy,ways)*.30*(1.-.5*her);
      // Just before the cut to the hall, the first dust catches the
      // light in the upper curve of the visor. Keep her eyes clear.
      if(forelight.w>0.) {
        vec3 axis=forelight.xyz;
        vec3 arc=normalize(cross(axis,vec3(0.,1.,0.)));
        vec3 rise=reflect(-seen,normalize(n-.23*normalize(ways[1])));
        float x=dot(arc,rise), y=dot(cross(arc,axis),rise)-.12*x+.51*x*x;
        float band=exp(-3.2*x*x-92.*y*y)*smoothstep(.36,.88,dot(axis,rise));
        float glints=starNoise(vec2(24.*x,11.*y));
        float jewels=starNoise(vec2(39.*x,22.*y));
        vec3 glint=vec3(1.,.62,.26)*band*(.127+.43*pow(glints,3.)+5.6*pow(jewels,9.));
        light+=glint*forelight.w*(1.-.79*her);
      }
      for (int i=0;i<2;i++) { vec3 d=lampAt[i]-world; float far2=dot(d,d); light+=lampLight[i]*web(ray,d*inversesqrt(far2),at.xy,ways)*.05/(far2+.06); }
      // Her breath: thickest before her mouth, gone first where it is thin.
      vec2 mouth=(at.xy-mouthAt)/vec2(.052,.040); float uneven=.55*soft_(at.xy*90.)+.30*soft_(at.xy*230.+4.)+.15*soft_(at.xy*700.), cloud=exp(-dot(mouth,mouth)*(1.35-.5*fogged)), fog=clamp(smoothstep(.30,.75,fogged*cloud*1.5+uneven*.45-.22)*fogged,0.,1.);
      light+=(place > 1.5 ? hallSeen(n,6.5)*.34+star*.018 : fromLamps(world,n)*.05)*fog*.60;
      // Whenever the visor stands right for it, the star itself flashes in it, and wanders over it as the helmet turns.
      float beside=length(high-toStar), glint=arrived(toStar)*gold; light+=starLight*both*glint*(26.*smoothstep(.030,.014,beside)+1.1*exp(-beside*beside/.006)+.018*exp(-beside*beside/.16));
      // And what blinds us while the helmet passes our lens.
      vec4 burns_=blinding(n); light=light*(1.-burns_.a)+burns_.rgb;
      // Its frame lies over its edge.
      light*=smoothstep(1.02,.985,rim);
      // From behind, from far beside and from far away nobody looks into a helmet: there it only mirrors.
      gl_FragColor=vec4(light,max(max(fog*.46,.97*smoothstep(.10,.85,burns_.a)),max(smoothstep(.96,1.015,rim)*.9,.985*closed)));
    }` }));
