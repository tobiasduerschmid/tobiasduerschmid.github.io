// Contact shared by the moving face, throat and the garment below them.
// All points are in posed actor space, before the actor is placed in the cabin.
import * as T from '/three/three.module.js';

// Rest neck_01, chin tip and lip of each fitted collar at front, side and nape,
// followed by the half-opening.
// Dimensions in mm from the cast meshes and cast_collar.py.
const profiles={
  sophia:[[0,1400,-21],[0,1463,100],[-16,20,36],0],
  mara:[[0,1447,-18],[0,1507,112],[6,35,61],22],
  malik:[[0,1579,-22],[0,1643,122],[20,52,72],36],
  captain:[[0,1507,-8],[0,1560,133],[20,52,76],15]
};

export function contactUniforms(key,skin){
  const [root,tip,edge,opening]=profiles[key];
  const shared=skin?.uniforms;
  const metres=p=>({value:new T.Vector3(...p).multiplyScalar(.001)});
  return {
    neckPivot:shared?.neckPivot??metres(root),
    chinTip:shared?.chinTip??metres(tip),
    collarEdge:shared?.collarEdge??metres(edge),
    collarGap:shared?.collarGap??{value:opening*.001}
  };
}

export const castContact=`
  uniform vec3 neckPivot,chinTip,collarEdge;
  uniform float collarGap;
  // The chin masks a larger fraction of the overhead light as it approaches
  // the collar. Its projected penumbra widens down the front of the garment.
  float chinShade(vec3 point){
    vec3 d=point-neckPivot;
    vec2 extent=chinTip.xz-neckPivot.xz;
    float depth=max(.001,length(extent));
    vec2 axis=extent/depth;
    float along=dot(axis,d.xz);
    float across=abs(dot(vec2(-axis.y,axis.x),d.xz));
    float drop=chinTip.y-point.y;
    float span=.039+.29*max(0.,drop);
    float covered=1.-smoothstep(.42,1.66,across/span);
    covered*=smoothstep(-.04,.04,along)*(1.-smoothstep(depth-.02,depth+.054,along));
    float weight=smoothstep(-.019,.017,drop)*(1.-smoothstep(.011,.179,drop));
    return 1.-.42*weight*covered;
  }
  // Account for the shadow of the standing collar on the lower neck.
  float collarShade(vec3 point){
    vec3 q=point-neckPivot;
    float front=q.z/max(.001,length(q.xz));
    float height=mix(collarEdge.y,collarEdge.x,smoothstep(.12,.97,front));
    height=mix(height,collarEdge.z,smoothstep(.0,.92,-front));
    float slit=smoothstep(.68,.96,front)*smoothstep(.0,.015,collarGap);
    height-=.05*slit*(1.-smoothstep(.42*collarGap,collarGap+.012,abs(q.x)));
    float close=(1.-smoothstep(-.009,.026,q.y-height))*smoothstep(-.088,-.02,q.y-height);
    return 1.-.37*close*(1.-smoothstep(.076,.114,length(q.xz)));
  }
`;
