// Relief is measured on the actual neck skin, in the space of neck_01.
// Its surface gradient is applied to the moving normal of the same mesh.
// These controls never displace the jaw, head silhouette or collar.
import * as T from '/three/three.module.js';

// Radius in mm, relief of the sternomastoid, thyroid prominence and folds.
// The narrow neck on Sophia and the stronger anterior planes on Malik have
// distinct measurements. Angles are around the windpipe, not screen left.
const anatomy={
  sophia: [58,.69,.47,.51],
  mara:   [62,.89,.62,.68],
  malik:  [70,1.18,1.19,.97],
  captain:[68,.98,.99,1.11]
};

// An inner strip of exposed neck in each front portrait. The cut follows
// the collar and avoids the jaw, microphone, hair and painted rim light.
// Measurements use the original 1254 px square, with y downwards.
const strip={
  //           centre, top, half-width, lower edge
  sophia:     [644,868,121,1098],
  mara:       [650,875,135,992],
  malik:      [644,815,171,1044],
  captain:    [654,853,133,986]
};

// Fall of the collar and fine detail measured in the same strip.
const finish={sophia:[32,1.06],mara:[37,1.22],malik:[219,1.53],captain:[129,1.34]};

export function neckControls(key,meta){
  const cervical=new T.Vector2();
  const [fall,detail]=finish[key];
  const fields={
    neckStrip:new T.Vector4(...strip[key]),
    neckFinish:new T.Vector2(fall,detail),
    neckBind:new T.Vector3(...meta.joints[1]),
    throatShape:new T.Vector4(...anatomy[key]),
    beautySpot:Number(key==='sophia'),cervical
  };
  // In the lower neck frame the skull's forward vector measures the
  // contraction opposite a turn and the shortening when the chin dips.
  function pose(frames){
    const root=frames[1].elements, head=frames[3].elements;
    const axis=i=>head[8]*root[i]+head[9]*root[i+1]+head[10]*root[i+2];
    cervical.set(axis(0),axis(4));
  }
  return {fields,pose};
}

export const throatSurface=`
  uniform vec3 neckBind;
  uniform vec4 throatShape,neckStrip;
  uniform vec2 cervical,neckFinish;
  uniform float beautySpot;
  struct Throat {
    float mask;
    float relief;
    float pigment;
    float mark;
    float original;
  };

  // The lower cheek wraps around the edge of the mandible. The
  // scattering footprint is much wider here than on a fold of the lip.
  // Describe the ridge in the fitted head's rest millimetres.
  float mandibularPad(vec3 point){
    vec3 q=1000.*(point-jaw);
    float x=abs(q.x);
    float crest=.0128*x*x-.126*q.z-4.87;
    vec2 r=vec2((q.y-crest)/20.3,(q.z+.0157*x*x+17.8)/29.2);
    float falloff=exp(-.5*dot(r,r));
    return falloff*smoothstep(9.,29.,x)*(1.-smoothstep(53.,69.,x))*
      (1.-smoothstep(.23,.72,earWeight));
  }

  // Diffuse return from the surface between the lower cheek and chin.
  // Keep a separate normal for this path. The free surface still has
  // the actor's shaped normals, expression displacement and pore relief.
  vec3 padNormal(vec3 point){
    vec3 q=1000.*(point-jaw);
    float x=abs(q.x);
    vec3 radii=vec3(.01833*q.x,-.244+.0024*(q.y-18.),.81-.0049*x);
    return normalize(mat3(modelMatrix)*headBasis*radii);
  }
  float tissueRoll(float x,float width){
    float t=x/width;
    return exp(-t*t);
  }

  // The two heads of each sternomastoid join just below the mastoid.
  // Signed arc distances avoid the crease a mirrored profile can leave
  // down the windpipe. The upper muscle courses behind the jaw and ear.
  vec2 sternomastoid(float x,float h,float turn){
    float t=clamp((h+40.)/142.,0.,1.);
    float centre=throatShape.x*(.107+.612*t+.702*t*t);
    float width=9.4+6.4*t;
    float sternal=tissueRoll(x-centre,width);
    float outer=centre+20.1-13.5*t;
    float clavicular=tissueRoll(x-outer,9.4+3.7*t);
    float pocket=tissueRoll(x-centre+width*1.22,width*.84);
    float hollow2=tissueRoll(x-outer-13.,13.);
    float length=smoothstep(-39.,-6.,h)*(1.-smoothstep(62.,104.,h));
    float contraction=clamp(1.-.74*turn+.31*cervical.y,.62,1.4);
    float depth=(5.13*sternal+2.8*clavicular-1.78*pocket-1.21*hollow2)*contraction;
    return length*vec2(depth,.134*sternal+.039*clavicular-.232*pocket-.146*hollow2);
  }

  // Sloping plates under the hyoid, cricoid ring, infrahyoid bands and
  // the soft depression between the two clavicles.
  vec2 windpipe(float x,float h){
    float a=sqrt(1.+x*x);
    float width=11.7+.052*(h-27.);
    float shield=tissueRoll(x,width)*tissueRoll(h-32.7-.34*a,10.6);
    float blade=tissueRoll(a-2.4-.29*(h-22.),3.96)*tissueRoll(h-36.,14.3);
    float wing=tissueRoll(a-9.2-.28*(h-22.),5.74)*tissueRoll(h-34.4,15.8);
    float cricoid=tissueRoll(x,8.5)*tissueRoll(h-19.6-.06*a,5.7);
    float band=tissueRoll(a-8.6-.102*h,4.1)*tissueRoll(h-15.,22.);
    float cleft=tissueRoll(x,7.5)*tissueRoll(h-24.2,2.2);
    float pocket=tissueRoll(x,13.5)*tissueRoll(h+23.,11.8);
    float clavicle=tissueRoll(h+26.-.28*a,6.2)*smoothstep(4.,24.,a);
    return vec2(4.36*shield+1.86*blade-1.14*wing+1.51*cricoid+1.13*band-.64*cleft-3.11*pocket+1.37*clavicle,
                .124*shield+.092*blade-.077*wing-.188*cleft-.22*pocket+.084*clavicle+.049*band);
  }

  // Recover skin grain from the actor's portrait without reintroducing
  // the fixed shadows in it. Sample level depends on physical pixel size,
  // so a turn keeps the same pores and a wide shot has no subpixel sparkle.
  float skinGrain(float pixel,out float trust){
    vec2 p=vec2(st.x,1.-st.y)*1254.;
    float u=abs(p.x-neckStrip.x)/neckStrip.z;
    float hem=neckStrip.w-neckFinish.x*smoothstep(.21,1.,u);
    float width=(1.-smoothstep(.62,1.,u))*smoothstep(0.,18.,p.y-neckStrip.y);
    width*=smoothstep(0.,31.,hem-p.y)*(1.-smoothstep(.65,1.36,pixel));
    // Sophia's single mark is positioned in physical space below. Mask
    // the old imprint in the photograph, including its blurred shoulder.
    width*=mix(1.,smoothstep(5.,12.,length(p-vec2(607.,899.))),beautySpot);
    trust=width;
    if(width<.0001)return 0.;
    float level=clamp(log2(max(1.,pixel*2.64)),0.,2.15);
    float detail=luminance(textureLod(pigment,st,level).rgb);
    float broad=luminance(textureLod(pigment,st,2.32).rgb);
    float contrast=(detail-broad)/(.008+broad);
    return width*clamp(contrast,-.27,.26)*(1.-smoothstep(.32,.64,abs(contrast)));
  }

  Throat neckSurface(float pixel){
    Throat outSkin=Throat(0.,0.,1.,0.,0.);
    vec3 q=(local-neckBind)*1000.;
    if(st.x>=1.||q.y< -96.||q.y>179.||abs(q.x)>124.||q.z< -83.)return outSkin;
    float h=q.y*.066/max(.045,jaw.y-neckBind.y);
    float arc=atan(q.x,q.z+.0001);
    float radius=length(q.xz)/throatShape.x;
    float side=smoothstep(.15,1.41,abs(arc));
    float mask=smoothstep(-49.,-29.,h)*(1.-smoothstep(48.+31.*side,71.+37.*side,h));
    mask*=1.-smoothstep(1.39,1.99,abs(arc));
    mask*=1.-smoothstep(1.26,1.54,radius);
    mask*=1.-smoothstep(.076,.54,earWeight);
    mask*=smoothstep(-96.,-68.,q.y)*(1.-smoothstep(136.,179.,q.y));
    mask*=1.-smoothstep(99.,124.,abs(q.x));
    mask*=smoothstep(-83.,-43.,q.z);
    if(mask<.00001)return outSkin;
    float x=arc*throatShape.x;
    vec2 muscle=sternomastoid(x,h,cervical.x)+sternomastoid(-x,h,-cervical.x);
    // The fascial layer thickens as the two heads meet the chest.
    muscle*=.54+.46*smoothstep(-13.,23.,h);
    vec2 contour=.46*throatShape.y*muscle+.39*throatShape.z*windpipe(x,h);
    // Lines of flexion flatten as the chin lifts. A slowly changing
    // envelope breaks them up over the two sides of the neck.
    float warp=grain(q*vec3(.091,.148,.119))-.5;
    float line=h-.0038*x*x+.68*sin(.156*x)+2.28*warp;
    float folds=.68*hollow(line-31.5,.45,pixel)
      +.51*hollow(line-13.+1.07*sin(.09*x),.39,pixel)
      +.36*hollow(line+9.-1.51*sin(.161*x),.51,pixel);
    folds*=throatShape.w*(1.-smoothstep(23.,67.,abs(x)))*(1.-.61*cervical.y);
    folds*=smoothstep(-.36,.21,warp);
    float woven=grain(vec3(.95*x,2.33*(line+.14*x),1.01*q.z))-.5;
    float pore=grain(q*vec3(1.01,1.65,.97))-.5;
    float fine=1.-smoothstep(.173,.602,pixel);
    float thread=throatShape.w*fine*(.31*woven+.69*pore);
    float trust;
    #ifdef FLESH
      // The skin map carries the neck's own lines and pores. The front painting read here again brought its tendrils and its
      // collar's shade back as colour on the neck, and the woven grain read as a regular pattern of scales.
      float detail=0.;
      thread*=.25;
      folds*=.55;
      contour.y*=.5;
    #else
    float detail=skinGrain(pixel,trust);
    thread*=mix(1.12,.89,trust);
    #endif
    outSkin.mask=mask;
    outSkin.relief=.001*mask*(.109*contour.x-.027*folds+.01*thread+.016*detail);
    outSkin.pigment=1.+mask*(.47*contour.y-.081*folds+.039*warp+
       .077*thread+.73*neckFinish.y*detail);
    // Both portrait exposures measure the same mark just under the jaw.
    // Depth counts little: the mark stays when the throat's shape is corrected by a millimetre or two.
    vec3 dotOffset=q-vec3(-14.3,46.8,67.3);
    float r=length(dotOffset*vec3(.92,.98,.2));
    float fuzz=clamp(.18+.49*pixel,.21,1.62);
    outSkin.original=max(.78*mask,beautySpot*(1.-smoothstep(2.7,5.3,r)));
    outSkin.mark=beautySpot*(1.-smoothstep(.63-fuzz,.63+fuzz,r))*min(1.,.94/fuzz);
    return outSkin;
  }
`;
