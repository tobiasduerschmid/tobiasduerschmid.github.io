// The slick edge of each lid moves with the skin. Measure distance to
// the lash roots in rest millimetres, never screen pixels. Stereo, turns
// and blinks therefore share the same submillimetre reflective strip.
import * as T from '/three/three.module.js';

export function markLids(geo,meta){
  const rest=geo.attributes.rest,field=new Float32Array(rest.count*4);
  const anchor=new T.Vector3(),point=new T.Vector3(),delta=new T.Vector3();
  const headEnd=meta.teeth[0];
  for(let i=0;i<rest.count;i++)field[4*i]=-1;
  for(let side=0;side<2;side++){
    const loop=meta.rings[side],centre=anchor.fromArray(meta.eyes[side]);
    const points=loop.map(index=>new T.Vector3().fromBufferAttribute(rest,index));
    const half=points.length/2;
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
      const part=best/half;
      const x=part>1?2-part:part;
      field[4*i]=Math.max(-1,1.-250*Math.sqrt(d));
      field[4*i+1]=part<1?1:0;
      field[4*i+2]=side?1-x:x; // increasing towards the punctum
      field[4*i+3]=Math.max(-3,Math.min(3,inset));
    }
  }
  geo.setAttribute('lidRegion',new T.BufferAttribute(field,4));
}

// &marginview=1…: lab only, shows where the terms of this file act.
const marginView=Number(new URLSearchParams(globalThis.location?.search??'').get('marginview'))||0;

export const tearMargin=`
  #define MARGIN_VIEW ${marginView}
  // The two sides of the folded eyelid can face in opposite directions.
  // Light diffusing through that thin sheet follows the curve of the
  // globe, while the lash line and the fine furrow still occlude light.
  // The head frame is independent of gaze and the rendering camera.
  uniform mat3 headBasis;
  varying float lidInset;
  #ifdef LID_CONTACT
    varying float wetDistance;
  #else
    const float wetDistance=9.;
  #endif
  uniform mat4 modelMatrix;
  float palpebralLobe(vec4 edge,float closure){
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
  float upperShelf(vec4 edge){
    float upper=1.-smoothstep(.063,.74,edge.y);
    float shelf=1.-smoothstep(1.26,2.54,4.*(1.-edge.x));
    return upper*shelf;
  }

  // A lash visible in either reference photograph can sit several
  // millimetres above its root. Reconstruct the tarsal skin under it.
  // Distance is measured at rest. The tendons stay attached to the head
  // and the moving strands continue to cast their own shadows.
  vec3 upperLid(vec3 pigment,vec3 complexion,vec3 foundation,vec3 localPoint,
                vec4 edge,float closed){
    float d=4.*(1.-edge.x);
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
  }

  // At the border the mucosa is finer than the surrounding eyelid.
  // Use one warm band of tissue with a much thinner wet lip. The
  // meniscus sees a slice of the studio in an upward-facing mirror.
  void lidEdge(inout vec3 value,vec3 n,vec3 v,vec3 incident,vec3 under,vec3 reflected){
    float d=4.*(1.-rim.x);
    float width=clamp(fwidth(d),.018,.94);
    // Light entering the recess between upper lid and cornea is
    // attenuated with depth. Keep the uncovered lower tear film bright.
    float zone=(1.-smoothstep(2.74,4.3,d))*(1.-smoothstep(.094,.71,rim.y));
    float depth=max(0.,lidInset-.034);
    float openCorner=smoothstep(.674,.888,rim.z);
    float shade=zone*(1.-.966*openCorner)*(1.-exp(-.5*depth));
    // The back of the lower shelf faces the cornea. It does not
    // receive the full rim source visible to the outer skin. Keep its
    // exposed edge reflective where liquid pools between the lashes.
    float ledge=smoothstep(.301,.924,rim.y)*(1.-smoothstep(1.84,3.0,d));
    float recessed=ledge*smoothstep(.033,.976,depth);
    float shield=.37*recessed*(1.-.794*openCorner);
    value*=(1.-.965*shade)*(1.-shield);
    #if MARGIN_VIEW==2
      value=vec3(shade,d/4.,depth/3.);return;
    #elif MARGIN_VIEW==3
      value=vec3(rim.y,rim.z,d/4.);return;
    #endif
    if(d>2.67)return;
    float strength=1.-smoothstep(.42,1.18+width*.41,d);
    float reach=clamp(rim.z,0.,1.);
    float lower=clamp(rim.y,0.,1.);
    float canthus=smoothstep(.72,1.,reach);
    float tear=1.-smoothstep(.04,.187+width*.349,d);
    float cover=mix(.023,.46,lower)*smoothstep(.07,.28,reach);
    float scatter=.24*strength+.104*(1.-smoothstep(.48,1.87,d));
    vec3 rose=under*vec3(1.09,.87,.819)+vec3(.039,.024,.026);
    vec3 inner=mix(rose,vec3(.307,.076,.062),.36*canthus);
    vec3 transmitted=inner*(.531*incident+.29*ambient);
    // The source portrait includes a baked eyelash shadow. The moving
    // lashes also shade the margin, so restore some unoccluded colour here.
    float lash=(1.-lower)*(1.-smoothstep(.61,1.88,d));
    float cornerFilm=canthus*(1.-smoothstep(1.46,2.82,d));
    float caruncle=cornerFilm*(.12+.594*smoothstep(.16,.72,depth));
    value=mix(value,transmitted,caruncle+(scatter*cover+.004*lash)*(1.-shade)*(1.-shield));
    // The tarsal shelf is shaded by the lash roots and by the globe.
    // Only the film of liquid at its lip can mirror a bright source.
    float shelf=lower*(1.-smoothstep(.36,1.54,d));
    float overlap=smoothstep(.025,.336,reach)*(1.-smoothstep(.79,1.,reach));
    float scatterY=luminance(value);
    value=mix(value,transmitted*.73,.49*shelf*overlap*smoothstep(.061,.49,scatterY));
    value*=1.-.146*shelf*overlap;
    float folded=(1.-lower)*smoothstep(.025,.35,-rim.w);
    value*=1.-.43*folded*(1.-smoothstep(.37,1.36,d));
    float tilt=.471+.529*abs(rim.w);
    float fleck=grain(local*vec3(1542.,843.,1060.));
    vec3 bright=.54*reflected+vec3(.044,.051,.063)*ambient;
    bright+=vec3(1.,.926,.873)*(.003+pow(fleck,8.6)*1.731)*incident;
    float visible=.4+.6*smoothstep(.16,.79,dot(n,v));
    // Break up the bead on the lower margin at the small folds in the lid.
    float pocket=smoothstep(.12,.71,grain(local*vec3(791.,204.,494.)));
    value+=bright*cover*tilt*tear*visible*(1.-shade)*(1.-shield)*(.09+.62*lower)*(.079+.931*pocket);
    // The inner edge is a live contact between the moving tissues. An
    // oblique view only sees the exposed part of its thin liquid bead.
    float span=clamp(fwidth(wetDistance),.043,.345);
    // In a low view the contact within the fold is hidden by the ridge.
    // Surface tension carries a thin wet layer up to that exposed ridge.
    float lining=1.-smoothstep(.83,1.8+span,wetDistance);
    float rimDepth=clamp(depth*.84,.0,1.);
    lining=max(lining,.91*rimDepth*(1.-smoothstep(1.5,2.3,d)));
    float junction=lower*smoothstep(.16,.65,depth)*lining;
    junction*=smoothstep(.021,.214,reach)*(1.-smoothstep(.76,.983,reach));
    float liquid=abs(lidInset-.886-.134*(1.-pocket));
    float crest=1.-smoothstep(.042,.147+.46*span,liquid);
    float lip=max(.76*crest,1.-smoothstep(.028,.13+.51*span,abs(wetDistance-.121)));
    vec3 tissue=transmitted*vec3(.871,.713,.797);
    float reflection=grain(local*vec3(1181.,345.,803.));
    float pool=smoothstep(.513,.769,reflection)*(.14+.86*pocket);
    pool*=smoothstep(.08,.593,dot(n,v));
    vec3 film=mix(value,tissue,.444);
    film+=lip*pool*(.67*reflected+(.123+1.77*pool)*incident);
    film*=.904+.192*grain(local*1556.);
    value=mix(value,film,junction);
  }
`;
