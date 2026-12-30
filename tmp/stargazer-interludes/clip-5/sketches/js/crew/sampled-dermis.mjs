// Stochastic extension of measured skin detail into regions hidden in
// the two portraits. Coordinates are in the actor’s undeformed tissue.
// Sample windows are on the unlit side of a cheek or the forehead, clear
// of beard, lashes, jewellery and the silhouette. Square reference, y down.
import * as T from '/three/three.module.js';

const windows={
  sophia:[373,317,31,2.16],
  mara:[380,281,17,2.09],
  malik:[406,117,17,1.95],
  captain:[345,280,19,2.]
};

export function grainWindow(key){
  const [x,y,r,density]=windows[key];
  return new T.Vector4(x/724,1-y/724,r/724,density*4);
}

export const sampledDermis=`
  uniform vec4 skinWindow;
  // Recover the local melanin contrast between the pore band and
  // a surrounding 2.5 mm neighbourhood. Absolute colour and illumination
  // are deliberately excluded. Reject deep folds, clipped pixels and
  // all marks that were seen too obliquely to locate on the surface.
  float smallMark(vec4 sampleValue,vec4 block){
    float average=luminance(block.rgb);
    float mark=luminance(sampleValue.rgb-block.rgb)/(.031+average);
    float good=smoothstep(.016,.069,average)*(1.-smoothstep(.47,.82,average));
    good*=1.-smoothstep(.28,.442,abs(mark));
    return good*clamp(mark,-.34,.21);
  }
  vec2 skinMarks(float pixel){
    if(intrinsicStrength==0.)return vec2(0.);
    vec4 front=texture2D(pigment,st,-.23);
    vec4 side=texture2D(second,quarter.xy,-.23);
    vec2 contrast=vec2(smallMark(front,textureLod(pigment,st,3.24)),
                       smallMark(side,textureLod(second,quarter.xy,4.44)));
    vec2 seen=captureAngle(local,restNormal);
    vec2 weight=smoothstep(vec2(.24),vec2(.76),seen)*smoothstep(vec2(.21),vec2(.77),vec2(masks.r,quarter.z));
    weight*=vec2(front.a,side.a);
    float trust=max(weight.x,weight.y)*(1.-smoothstep(.21,1.08,pixel));
    // Hair in a portrait may cross the neck and temple even where
    // the camera faced the tissue directly. These areas get their
    // markings from the same continuous dermal field as the jaw.
    vec3 mm=1000.*(local-jaw);
    float temple=smoothstep(37.,54.,abs(mm.x))*smoothstep(59.,76.,mm.y);
    float border=smoothstep(15.,34.,-mm.z);
    float interior=1.-max(temple,border);
    trust*=interior*smoothstep(5.,19.,mm.y);
    weight.y*=3.2;
    return vec2(trust*dot(weight,contrast)/max(.0001,weight.x+weight.y),trust);
  }

  // Each site owns a small source neighbourhood. Rotation and offset
  // only depend on the site. Equal offsets share a texel at cell edges.
  vec3 patchSample(vec2 offset,vec2 site,float axis,float level){
    vec3 key=vec3(site,axis);
    vec2 moved=vec2(rand3(key+.317),rand3(key+.782))-.5;
    float phi=6.283185*rand3(key+2.417);
    float c=cos(phi),s=sin(phi);
    mat2 rotate=mat2(c,-s,s,c);
    vec2 point=skinWindow.xy+skinWindow.z*(.52*moved+.55*rotate*offset);
    vec3 detail=textureLod(second,point,level).rgb;
    vec3 low=textureLod(second,point,3.56).rgb;
    // Keep correlated chromatic variation, removing the original key.
    vec3 band=(detail-low)/(low+vec3(.049,.025,.021));
    float grey=dot(band,vec3(.25,.57,.18));
    return mix(vec3(grey),band,.46)/sqrt(1.+14.*dot(band,band));
  }
  vec3 localGrain(vec2 p,float layer,float level){
    // Project to a triangular lattice. A squared weight produces zero
    // slope as a sample disappears. Normalise the variance after blending.
    vec2 uv=vec2(p.x-.57735027*p.y,1.15470054*p.y);
    vec2 origin=floor(uv),b=fract(uv);
    float s=b.x+b.y>1.?1.:0.;
    vec2 anchor=origin+s;
    vec2 local=abs(b-vec2(s));
    vec3 k=vec3(1.-local.x-local.y,local);
    vec3 blend=normalize(k*k);
    vec2 i=origin+vec2(1.-s,s);
    vec2 j=origin+vec2(s,1.-s);
    const mat2 axes=mat2(1.,0.,.5,.8660254);
    return blend.x*patchSample(p-axes*anchor,anchor,layer,level)
          +blend.y*patchSample(p-axes*i,i,layer,level)
          +blend.z*patchSample(p-axes*j,j,layer,level);
  }
  vec3 tissueGrain(vec3 point,vec3 pole,float width){
    // One period in the sensor is one period on the new surface. Filter
    // against the footprint of the posed camera, never screen position.
    float footprint=width*skinWindow.w;
    float limit=1.-smoothstep(3.1,11.59,footprint);
    if(limit<.0001)return vec3(0.);
    float level=clamp(log2(max(1.,footprint))-.394,0.,3.5);
    vec3 p=1000.*point*(skinWindow.w/(.55*2896.*skinWindow.z));
    vec3 g=pole*pole;
    vec3 weight=normalize(g*g+vec3(.00001));
    vec3 tissue=vec3(0.);
    if(weight.x>.0005)tissue+=weight.x*localGrain(p.yz,1.3,level);
    if(weight.y>.0005)tissue+=weight.y*localGrain(p.xz,2.7,level);
    if(weight.z>.0005)tissue+=weight.z*localGrain(p.xy,5.6,level);
    return limit*tissue;
  }
`;
