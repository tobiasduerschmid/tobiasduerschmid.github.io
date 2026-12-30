// All seeds are spatial. Reversing film time, a reflection, or a different
// projection cannot choose a new patch of sea. Arithmetic is highp in WebGL 2.
const corners=`
  vec4 grainCorners(uvec4 key){
    key ^= key >> 16u;
    key *= 0x7feb352du;
    key ^= key >> 15u;
    key *= 0x846ca68bu;
    key ^= key >> 16u;
    return vec4(key >> 8u)*(1./16777216.);
  }
  uvec4 bayCell(vec2 p){
    uvec2 i=uvec2(ivec2(floor(p)));
    return (i.x+0x9e3779b9u*i.y)+uvec4(0u,1u,0x9e3779b9u,0x9e3779bau);
  }
  float bayBlend(vec4 lattice,vec2 t){
    vec2 v=mix(lattice.xz,lattice.yw,t.x);
    return mix(v.x,v.y,t.y);
  }
`;

// A continuous scalar field over the sphere. The derivative vanishes at a
// cell boundary. Avoid longitude and latitude seams, even above a pole.
export const sphereGrain=corners+`
  float seaNoise(vec3 p){
    vec3 f=fract(p);
    f=f*f*f*(f*(6.*f-15.)+10.);
    uvec4 key=bayCell(p.xy)+uint(int(floor(p.z)))*0x85ebca6bu;
    return bayBlend(mix(grainCorners(key),grainCorners(key+0x85ebca6bu),f.z),f.xy)-.5;
  }
`;

// Keep the authored sky around the sun and extend its lattice in every
// direction. The edge of the original noise field is never wrapped back
// into view. This runs on both the stars and the sky that occludes them.
export const openSkyGrain=corners+`
  uniform sampler2D grains;
  float roll(vec2 p){
    vec2 f=fract(p);
    f=f*f*(3.-2.*f);
    float d=max(abs(p.x),abs(p.y));
    if(d>=126.)return bayBlend(grainCorners(bayCell(p)),f);
    float sky=textureLod(grains,(floor(p)+f+.5)/256.,0.).r;
    if(d<104.)return sky;
    return mix(sky,bayBlend(grainCorners(bayCell(p)),f),smoothstep(104.,126.,d));
  }
`;

// Cover a plane with interlocking patches, each less than a source image
// across. Keep the original wind direction and the covariance of the slope
// channels. Filter before blending, so patch boundaries never select a
// coarser mip level and new details do not crawl as the camera advances.
export const waterGrain=`
  vec2 patchOffset(vec2 cell){
    uvec2 k=uvec2(ivec2(cell))*uvec2(0x9e3779b9u,0x85ebca6bu);
    k=uvec2(k.x+k.y,k.y-k.x);
    k=(k^(k>>16u))*0x7feb352du;
    k=(k^(k>>15u))*0x846ca68bu;
    return vec2(k>>8u)*(1./16777216.);
  }
  vec3 surfaceGrain(sampler2D field,vec2 p){
    vec2 lattice=2.14*vec2(p.x-.57735027*p.y,1.15470054*p.y);
    vec2 a=floor(lattice), f=fract(lattice);
    float turn=step(1.,f.x+f.y);
    vec3 w=vec3(abs(1.-f.x-f.y),mix(f,1.-f.yx,turn));
    w=w*w*(3.-2.*w);
    vec2 dx=dFdx(p),dy=dFdy(p);
    vec3 i=textureGrad(field,p+patchOffset(a+turn),dx,dy).rgb-.5;
    vec3 j=textureGrad(field,p+patchOffset(a+vec2(1.,0.)),dx,dy).rgb-.5;
    vec3 k=textureGrad(field,p+patchOffset(a+vec2(0.,1.)),dx,dy).rgb-.5;
    return (w.x*i+w.y*j+w.z*k)*inversesqrt(dot(w,w));
  }
`;
