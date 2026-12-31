import * as T from '/three/three.module.js';
import { patched } from '/js/reef-surface.mjs';
import { sailFilm } from './film-sail-film.mjs';

const vertexShader = /* glsl */`
  varying vec3 local, place, face;
  varying vec3 along, across;
  void main() {
    local=position.xyz;
    mat4 objectAt=modelMatrix;
    #ifdef USE_INSTANCING
    objectAt=objectAt*instanceMatrix;
    #endif
    vec4 p=objectAt*vec4(position,1.);
    place=p.xyz;
    face=normalize(mat3(objectAt)*normal);
    along=normalize(objectAt[0].xyz);
    across=normalize(objectAt[2].xyz);
    gl_Position=projectionMatrix*viewMatrix*p;
  }
`;

const optics = /* glsl */`
  varying vec3 local, place, face;
  uniform samplerCube surroundings;
  uniform vec3 sun;
  float hash21(vec2 p) {
    vec3 v=fract(p.xyx*vec3(.11369,.13787,.14737));
    v+=dot(v,v.yzx+19.19);
    return fract((v.x+v.y)*v.z);
  }
  float grain(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+vec2(1)),f.x),f.y);
  }
  float resolved(float w) {
    return 1.-smoothstep(.16,.66,w);
  }
`;

const glass = /* glsl */`
  void main() {
    vec3 n=normalize(face), l=normalize(sun-place), v=normalize(cameraPosition-place);
    vec3 ray=reflect(-v,n);
    vec3 world=textureCube(surroundings,ray,.35).rgb;
    float rim=pow(1.-abs(dot(n,v)),3.);
    float aperture=1.-smoothstep(13.,37.,local.y);
    float through=exp(-.022*local.y);
    vec2 q=vec2(atan(local.x,local.z)*2.,local.y*.127);
    float ripple=grain(q*2.)+grain(q*6.7)*.33+.13*grain(q*28.5);
    vec3 water=mix(vec3(.002,.022,.093),vec3(.009,.143,.317),through)*(.54+ripple);
    vec3 glint=world*(.16+.79*rim)+vec3(1.,.69,.3)*smoothstep(.987,.996,dot(l,ray))*2.;
    vec3 transmitted=vec3(1.,.42,.14)*through*.33*max(0.,dot(l,n));
    // The low sun grazes the aft collar. Its reflection thins as the water deepens.
    float grazing=rim*(.16+.84*exp(-.041*local.y));
    float lip=smoothstep(5.4,8.4,length(local.xz))*exp(-.83*abs(local.y-.53));
    vec3 band=vec3(1.,.46,.11)*(1.58*grazing+.74*lip);
    // The inhabited gills have their own light. Keep the grazing
    // reflection and let the swimmers read through the near pane.
    float deck=smoothstep(72.,74.,local.y)*(1.-smoothstep(100.,102.,local.y));
    float veil=mix(.55+.33*rim-.27*aperture,.135+.68*rim,deck);
    gl_FragColor=vec4(water+glint+transmitted+band,veil);
  }
`;

const bright = (r,g,b) => new T.MeshBasicMaterial({color:new T.Color(r,g,b),side:T.DoubleSide});
function alloy(color, metalness, roughness, hem={value:0}) {
  const material=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
  material.userData.hem=hem;
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surfaceAt;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 onHull=vec4(position,1.);
        #ifdef USE_INSTANCING
          onHull=instanceMatrix*onHull;
        #endif
        surfaceAt=vec3(modelMatrix*onHull);
      `);
    shader.uniforms.hem=hem;
    shader.fragmentShader='uniform float hem; varying vec3 surfaceAt;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        float high=surfaceAt.y;
        float lamp=exp(-.057*abs(high))+.61*exp(-.12*abs(high-127.));
        float silhouette=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
        float gleam=.05+.34*silhouette;
        outgoingLight+=vec3(1.,.476,.133)*lamp*gleam;
        // Low sunlight along the boom flanges as the camera crosses their plane.
        float reach=length(surfaceAt.xz);
        float ridge=1.-smoothstep(2.1,6.5,abs(high-164.));
        float clampLight=smoothstep(2156.,2176.,reach);
        outgoingLight+=hem*vec3(1.,.46,.106)*ridge*(.41+.81*silhouette+1.06*clampLight);
        #include <opaque_fragment>
      `);
  };
  return material;
}

// The room lamps travel with the ship. The two vertex layers come from
// the Blender set and reserve their alpha channels for the surface finish.
function rooms() {
  return patched(new T.MeshStandardMaterial({side:T.DoubleSide}), 'light in the forepeak', {
    declare:'varying vec4 vEnamel,vLamplight;\n',
    vertexDeclare:'attribute vec4 enamel,lamplight;\n',
    vertex:{begin_vertex:'vEnamel=enamel; vLamplight=lamplight;'},
    fragment:{
      roughnessmap_fragment:'roughnessFactor=vEnamel.a;',
      metalnessmap_fragment:'metalnessFactor=vLamplight.a;',
      emissivemap_fragment:`
        diffuseColor.rgb=vEnamel.rgb;
        totalEmissiveRadiance=8.*vLamplight.rgb*vLamplight.rgb;
      `
    }
  });
}

function wings(){
  return new T.ShaderMaterial({
    vertexShader,side:T.DoubleSide,fragmentShader:optics+`
      void main() {
        vec3 n=normalize(face);
        float flesh=1.-smoothstep(.11,.253,abs(local.x));
        float light=pow(max(.01,abs(n.y)),1.17);
        float vein=cos(49.*local.x+2.*sin(local.z*7.));
        vec3 wing=mix(vec3(.237,.057,.008),vec3(2.75,.712,.083),light)*(.84+.16*vein);
        vec3 dark=vec3(.005,.016,.048)+vec3(.074,.109,.234)*light;
        gl_FragColor=vec4(mix(wing,dark,flesh),1.);
      }
    `
  });
}

export function coatings({cosmos},sun) {
  const uniforms={surroundings:{value:cosmos},sun:{value:new T.Vector3(...sun.slice(0,3))}};
  const hem={value:0};
  const leaf = fresh => new T.ShaderMaterial({
    uniforms:{...uniforms,newFoil:{value:fresh},leaving:{value:0},catchLight:{value:0}}, side:T.DoubleSide,
    vertexShader, fragmentShader:optics+sailFilm
  });
  const pane = () => new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:optics+glass,
    transparent:true, depthWrite:false,side:T.FrontSide
  });
  return {
    'Deposited aluminium':leaf(0),'Splice foil':leaf(1),
    'Reinforcement tape':alloy(0xacbbc5,.83,.29),'Carbon composite':alloy(0x454c59,.52,.34,hem),
    'Old bronze':alloy(0xa96e3c,.73,.34,hem),'Polish':alloy(0xffc467,.77,.24,hem),
    'Braid':alloy(0xe3a65b,.76,.27),'Oxide':alloy(0x4c535a,.72,.36),
    'Pearly growth':alloy(0x95bcdd,.58,.23),
    'Gills':alloy(0x156181,.6,.24),'Life aboard':rooms(),
    'Sea glass':pane(),'Ocean panes':pane(),'Work lights':bright(12.,8.,2.9),
    'Windows':bright(5.,2.12,.49),'Plankton':bright(.023,.68,1.39),
    'Wings':wings(),'Far glints':bright(1.2,.58,.19)
  };
}
