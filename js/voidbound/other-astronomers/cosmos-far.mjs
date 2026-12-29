// Thousands of small galaxies along the flight. Each lives in a fixed 3D
// frame. Integrate its stellar and dust densities along the viewing ray so
// an inclined galaxy can turn edge-on without any texture or sampling noise.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';

const vertexShader = /* glsl */`
  in vec3 place;
  in vec4 own;
  uniform float brightness, pixels;
  uniform vec4 viewport;
  flat out vec2 origin;
  flat out vec3 rayX, rayY;
  flat out vec3 centre, light;
  flat out vec4 pattern;
  flat out float blur;

  void main() {
    vec3 eye = (modelViewMatrix*vec4(place,1.)).xyz;
    float depth = -eye.z;
    if (brightness <= 0. || depth <= 1.5) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    // Keep the catalogue's size, age and luminosity. A uniform cosine
    // distributes disc normals over a hemisphere rather than around its rim.
    float radius = (.05+.30*pow(own.x,7.))*(.7+.6*own.y);
    vec4 projected = projectionMatrix*vec4(eye,1.);
    vec2 lens = vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    blur = .65*depth/(pixels*radius);
    // Most of the catalogue lies outside the shot. Include the filtered
    // halo when rejecting each whole volume, even for an off-axis tile.
    float pad = 17.9*blur*blur;
    vec2 margin = radius*sqrt(1.+pad)*(abs(lens)+abs(projectionMatrix[2].xy)+1.);
    if (any(greaterThan(abs(projected.xy),projected.ww+margin))) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float azimuth = own.z*6.2831853, c = cos(azimuth), s = sin(azimuth);
    float tilt = own.y, lean = sqrt(max(0.,1.-tilt*tilt));
    mat3 frame = mat3(modelViewMatrix)*mat3(
      vec3(c,s,0.), vec3(-s*tilt,c*tilt,lean), vec3(s*lean,-c*lean,tilt));
    centre = transpose(frame)*eye/radius;
    origin = viewport.xy+.5*viewport.zw*(projected.xy/projected.w+1.);
    vec2 stride = 2.*depth/(radius*viewport.zw*lens);
    rayX = transpose(frame)[0]*stride.x;
    rayY = transpose(frame)[1]*stride.y;

    float spiral = step(.45,own.w);
    float thickness = mix(.14+.055*own.x,.046,spiral);
    float pitch = mix(2.2,4.,fract(own.w*13.));
    pattern = vec4(thickness,spiral,own.x*40.,own.z < .5 ? pitch : -pitch);
    // The pixel filter broadens even a perfectly edge-on source. Enclose
    // at least 3.3 standard deviations of each filtered density in the box.
    vec3 limit = vec3(1.,1.,max(.34,3.3*thickness));
    vec3 local = position*sqrt(limit*limit+pad);
    gl_Position = projectionMatrix*vec4(eye+frame*local*radius,1.);

    vec3 old = vec3(1.25,.72,.36), young = vec3(.55,.78,1.25);
    // The projected density already accounts for the viewing angle. Keep
    // the old integrated flux, including the lift given to pinpoints.
    float area = mix(.16,1.,own.y)*depth/length(eye);
    float faint = smoothstep(.23,.67,blur);
    float gain = mix(area,pow(max(1.,blur*(1.6/.65)),.7),faint);
    light = mix(old,young,smoothstep(.25,.85,own.w))*brightness*
      (.10+1.1*pow(own.x,5.))*gain*smoothstep(1.5,7.,depth);
  }`;

const fragmentShader = /* glsl */`
  flat in vec2 origin;
  flat in vec3 rayX, rayY;
  flat in vec3 centre, light;
  flat in vec4 pattern;
  flat in float blur;
  out vec4 color;

  // A galaxy carries the same irregular clumps of young stars through
  // the whole flight. Each octave fades before its spacing falls below
  // the pixel footprint.
  float seedAt(vec2 cell) {
    vec3 v = fract(cell.xyx*vec3(.1031,.1030,.0973));
    v += dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float cloud(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(seedAt(cell),seedAt(cell+vec2(1.,0.)),f.x),
               mix(seedAt(cell+vec2(0.,1.)),seedAt(cell+1.),f.x),f.y)-.5;
  }

  // Logarithmic arms in the disc plane. Convolve each harmonic over both
  // the pixel footprint and the path through the finite thickness of the
  // disc. Only light that can be resolved goes into knots and dust lanes.
  vec2 arms(vec2 p, vec2 sight, float variance, float path) {
    float r = length(p);
    if (r <= .04) return vec2(1.);
    float turns = 2.+step(.78,fract(pattern.z));
    float rate = pattern.w/(r+.09);
    float phase = turns*(atan(p.y,p.x)-pattern.w*log(r+.09))+pattern.z;
    vec2 gradient = turns*(vec2(-p.y,p.x)/r-rate*p)/r;
    float along = dot(gradient,sight);
    float wave = exp(-.5*(variance*dot(gradient,gradient)+path*along*along));
    float strength = smoothstep(.04,.20,r)*wave;
    float knots = 0.;
    float footprint = variance+.08*path*dot(sight,sight);
    if (footprint < .004) {
      vec2 u = p*10.+vec2(pattern.z,.37*pattern.z);
      float clump = cloud(u)*(1.-smoothstep(.0003,.004,footprint));
      float grain = cloud(mat2(2.7,2.1,-2.1,2.7)*u+clump)*(1.-smoothstep(.00003,.00055,footprint));
      phase += .85*clump;
      knots = .88*clump+1.28*grain;
    }
    float ridge = cos(phase);
    float filaments = wave*wave*wave;
    float stars = 1.02*ridge+.36*filaments*cos(2.*phase)+.76*knots*(1.+ridge);
    return max(vec2(.07),1.+strength*vec2(stars,.77*cos(phase-.62)+.27*knots));
  }

  void main() {
    // Rebuild the ray from the exact pixel centre. Interpolating the
    // coordinates of a tiny box makes its light vary with raster rounding.
    vec2 delta = gl_FragCoord.xy-origin;
    vec3 local = rayX*delta.x+rayY*delta.y;
    // d points towards the observer. The point q on this ray is closest
    // to the centre. Each component has its own maximum along the ray.
    vec3 d = -normalize(centre+local);
    vec3 q = local-d*dot(local,d);
    float r2 = dot(q,q), variance = blur*blur;
    // Three Gaussian volumes, from the extended disc or spheroid to the
    // bulge and nucleus. The projected area in the denominator conserves
    // flux when the galaxy tilts or becomes smaller than a pixel.
    const vec3 radius = vec3(.30,.16,.060);
    vec3 height = vec3(pattern.x,.095,.052);
    vec3 wide = radius*radius+variance, tall = height*height+variance;
    vec3 minor = mix(tall,wide,d.z*d.z);
    vec3 slope = (wide-tall)/minor;
    vec3 distance2 = (r2+q.z*q.z*slope)/wide;
    vec3 density = radius*radius*inversesqrt(wide*minor)*exp(-.5*distance2);
    vec3 limit2 = 10.54+7.2*variance/wide;
    vec3 energy = density*vec3(.40,.75,2.05)*(1.-smoothstep(limit2-3.8,limit2,distance2));
    vec3 warm = vec3(1.1,.75,.45)*dot(light,vec3(.33));
    vec3 radiance = light*(energy.x+energy.y)+warm*energy.z;
    float resolved = pattern.y*(1.-smoothstep(.09,.23,blur));
    if (resolved > 0.) {
      vec3 centreAt = -q.z*d.z*slope;
      vec3 spread = wide*tall/minor;
      float part = radius.x*radius.x/wide.x;
      vec2 p = (q.xy+d.xy*centreAt.x)*part;
      vec2 bands = arms(p,d.xy,variance*part,spread.x*part*part);

      // A thinner dust layer crosses the bulge. Integrate its column,
      // then use the relative depths to split starlight in front and
      // behind it. Blue is extinguished first and partly scattered back.
      float dustWide = .35*.35+variance, dustTall = .021*.021+variance;
      float dustMinor = mix(dustTall,dustWide,d.z*d.z);
      float dustSlope = (dustWide-dustTall)/dustMinor;
      float column = .35*.35*inversesqrt(dustWide*dustMinor)*exp(-.5*(r2+q.z*q.z*dustSlope)/dustWide);
      vec3 separation = -q.z*d.z*dustSlope-centreAt;
      vec3 front = .5+.5*separation*inversesqrt(separation*separation+1.55*(spread+dustWide*dustTall/dustMinor));
      vec3 through = exp(-.59*column*bands.y*vec3(.65,1.,1.45));
      vec3 disc = light*(energy.x*bands.x);
      vec3 filtered = disc*mix(vec3(1.),through,front.x)
        +light*energy.y*mix(vec3(1.),through,front.y)
        +warm*energy.z*mix(vec3(1.),through,front.z);
      vec3 scattered = .08*(1.-through)*radiance;
      radiance = mix(radiance,1.26*(filtered+scattered),resolved);
    }
    color = vec4(radiance,0.);
  }`;

/** Strewn in a box whose middle and size are given in the units of the scene. */
export function createFarGalaxies({ count = 5200, middle = [0, 0, 0], size = [100, 60, 120] } = {}) {
  const random = sequence(4711), shape = new T.InstancedBufferGeometry();
  // Share the eight corners across all six faces. Only the entry surface
  // invokes the analytic integral, once per pixel and galaxy.
  shape.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1,
    -1,-1, 1, 1,-1, 1, 1,1, 1, -1,1, 1,
  ],3));
  shape.setIndex([
    0,2,1, 0,3,2, 4,5,6, 4,6,7,
    0,1,5, 0,5,4, 3,7,6, 3,6,2,
    0,4,7, 0,7,3, 1,2,6, 1,6,5,
  ]);
  shape.setAttribute('place', new T.InstancedBufferAttribute(Float32Array.from({ length:count*3 }, (_, i) => middle[i%3]+(random()-.5)*size[i%3]), 3));
  shape.setAttribute('own', new T.InstancedBufferAttribute(Float32Array.from({ length:count*4 }, random), 4));
  shape.instanceCount = count;
  const uniforms = { brightness:{value:0}, pixels:{value:1000}, viewport:{value:new T.Vector4()} };
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms, transparent:true, depthTest:false, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader, fragmentShader,
  }));
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, _, camera) => {
    uniforms.pixels.value = renderer.getCurrentViewport(uniforms.viewport.value).w*camera.projectionMatrix.elements[5]*.5;
    mesh.material.uniformsNeedUpdate = true;
  };
  return Object.assign(mesh, { uniforms });
}
