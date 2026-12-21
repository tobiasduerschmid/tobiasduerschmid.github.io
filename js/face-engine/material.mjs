// The image cache can span contexts. Texture objects belong to exactly one
// context and expire on loss. A missing map leaves the portrait usable.
const sources = new Map();
export function detailMap(url) {
  if (!sources.has(url)) {
    const image = new Image();
    image.src = url;
    const source={};
    source.loaded=image.decode().then(()=>{
      source.image=image;
      return image;
    },()=>null);
    sources.set(url,source);
  }
  return sources.get(url).loaded;
}

const contexts=new WeakMap();
function textureMap(gl,url) {
  if (!contexts.has(gl)) {
    contexts.set(gl,new Map());
    gl.canvas.addEventListener('webglcontextlost',()=>contexts.delete(gl),{once:true});
  }
  const textures=contexts.get(gl);
  if (textures.has(url)) return textures.get(url);
  const map={texture:gl.createTexture(),ready:false};
  textures.set(url,map);
  const before=gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D,map.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array([128]));
  gl.bindTexture(gl.TEXTURE_2D,before);
  function upload(image) {
    if (!image || gl.isContextLost() || contexts.get(gl)!==textures) return;
    const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (image.naturalWidth>limit || image.naturalHeight>limit) return;
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
    const flipped=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.bindTexture(gl.TEXTURE_2D,map.texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D,previous);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flipped);
    map.ready=true;
  }
  // A primed camera can draw its first frame synchronously, including
  // after context restoration. A slow optional map never stalls speech.
  if (sources.get(url)?.image) upload(sources.get(url).image);
  else if (url) map.loaded=detailMap(url).then(upload);
  return map;
}

export function characterMaterial(gl, compact, url, features) {
  const small=compact || (features && gl.getParameter(gl.MAX_TEXTURE_SIZE)<features.width);
  const skin=textureMap(gl,compact?undefined:url);
  const fibres=textureMap(gl,(small && features?.compactURL) || features?.url);
  const locations=new WeakMap();
  function bind(program,view) {
    if (!locations.has(program)) {
      const keys=['materials','hasDetail','featureMap','featureFrame','featureTile'];
      locations.set(program,Object.fromEntries(keys.map(key=>[key,gl.getUniformLocation(program,key)])));
    }
    const u=locations.get(program);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,skin.texture);
    gl.uniform1i(u.materials,3);
    gl.uniform1i(u.hasDetail,skin.ready);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,fibres.texture);
    gl.uniform1i(u.featureMap,4);
    const frame=fibres.ready && features?.views[view];
    if (frame) {
      gl.uniform3fv(u.featureFrame,frame.area);
      gl.uniform4fv(u.featureTile,frame.tile);
    } else gl.uniform3f(u.featureFrame,0,0,0);
    gl.activeTexture(gl.TEXTURE0);
  }
  bind.loaded=Promise.all([skin.loaded,fibres.loaded]);
  return bind;
}

export const materialShader = `
uniform sampler2D materials;
uniform bool hasDetail;
uniform sampler2D featureMap;
uniform vec3 featureFrame;
uniform vec4 featureTile;

// Texture coordinates follow the unposed skin, including the small areas
// where the brow lifts below a stationary fringe. Keep a guard around each
// tile so lower mip levels cannot bring in the next actor's hair.
vec3 fibres(vec3 base,vec2 source) {
  if (featureFrame.z<=0.) return base;
  vec2 local=(source-featureFrame.xy)/featureFrame.z;
  vec2 uv=featureTile.xy+local*featureTile.zw;
  vec2 border=min(local,1.-local);
  vec2 dx=dFdx(uv), dy=dFdy(uv);
  if (min(border.x,border.y)<=.006) return base;
  float visible=smoothstep(.006,.03,min(border.x,border.y));
  float grain=textureGrad(featureMap,uv,.84*dx,.84*dy).r-128./255.;
  vec3 response=.094+.27*min(base,vec3(.54));
  return base+visible*response*grain;
}

// Isolate pore, vermilion and iris relief from the source illumination.
float reliefMap(vec2 uv, float footprint) {
  float lod=clamp(log2(max(1.,footprint)),0.,4.);
  return textureLod(materials,uv,lod).r-textureLod(materials,uv,lod+1.65).r;
}
vec3 complexion(vec3 base,vec2 pos,vec2 mouth,float skinWeight,vec3 normal) {
  if (!hasDetail) return base;
  float pixel=length(fwidth(pos));
  float coverage=1.-smoothstep(1.45,3.1,pixel);
  if (coverage<=0. || skinWeight<=.001) return base;
  float lip=(1.-smoothstep(.74,1.,abs(mouth.x)))*(1.-smoothstep(6.,15.,abs(mouth.y)));
  // Mirror the relief at the boundaries instead of stretching one row
  // down the cheek or across the chin.
  vec2 cheek=.025+.45*abs(fract(pos*.00148+.25)*2.-1.);
  vec2 groove=vec2(.75,.25)+clamp(mouth*vec2(.188,.004),vec2(-.2),vec2(.2));
  float detail=reliefMap(cheek,1.65*pixel);
  // The wet margins compress to less than a pixel during speech.
  // Filter across the furrows before the moving specular is added.
  if (lip>0.) detail=mix(detail,.88*reliefMap(groove,max(4.,5.4*pixel)),lip);
  detail*=skinWeight*(.68+.32*max(0.,normal.z));
  return base+coverage*(.16+.54*base)*clamp(detail,-.085,.085);
}
`;
