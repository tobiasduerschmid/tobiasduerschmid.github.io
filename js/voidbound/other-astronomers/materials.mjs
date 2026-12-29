// What the builders made things of, and what grows on them. Everything in the sea takes its surfaces from here, so that one thing looks the same in every shot.
//
//   bronze({ wear:1, silt:.35 })   dark, old, grown layer on layer in the sea; old gold where an edge is worn, nearly black blue in the shade
//   nacre({ glow:0, pane:false })  shell that lets the light of a lamp through from behind. GLOW: lit from inside. PANE: the shape has uv from 0 to 1, towards the edges it gets thicker
//   rock({ silt:.5 })              lava with the thin film of life that covers everything in the sea
//   sand({ silt:0 })               fine and pale
//   glass({ thick:1, refracts:false })  clear, green at the edges, mirrors its surroundings. REFRACTS bends what stands behind it, but the scene is drawn twice then
//
// All of them take the options of MeshStandardMaterial too: COLOR tints, ROUGHNESS and METALNESS multiply, SCALE enlarges the pattern.
// The pattern needs no texture coordinates; it lies on the shape as it was built, in metres, from two sides at a time, and moves with it.
// With a MAP or NORMALMAP of your own the pattern stays away and you get the plain material.
// To add to the shader, call the onBeforeCompile that is there before yours.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture, masterTexture } from './assets.mjs';
import { engrave, finish, finishFor, organic } from './surface-detail.mjs';
import { surfaceGradient } from './surface-gradient.mjs';

export { surroundings } from './light-mirrors.mjs';

const names = ['bronze', 'nacre', 'rock', 'sand'];
const pearl = await masterTexture('shell-tablets');
const pictures = Object.fromEntries(await Promise.all(names.map(async name => {
  const [color, normal, kind] = await Promise.all([picture('stuff-' + name + '-color', { color:true }), picture('stuff-' + name + '-normal'), picture('stuff-' + name + '-kind')]);
  return [name, { color, normal, kind }];
})));

const onShape = `
  varying vec3 vStuffAt, vStuffUp;
`;
const placeOnShape = `
  #include <project_vertex>
  mat4 stuffWorld=modelMatrix; vec3 stuffShift=vec3(0.);
  #ifdef USE_INSTANCING
    // Every copy gets another part of the pattern.
    stuffShift=instanceMatrix[3].yzx*.731; stuffWorld=stuffWorld*instanceMatrix;
  #endif
  vStuffAt=position*vec3(length(stuffWorld[0].xyz),length(stuffWorld[1].xyz),length(stuffWorld[2].xyz))+stuffShift;
  vStuffUp=normal;`;

const readStuff = `
  ${surfaceGradient}
  uniform sampler2D stuffColor,stuffNormal,stuffKind; uniform float stuffScale,stuffSilt,stuffWear;
  vec3 stuffTint, stuffWhat, stuffSlope; // colour; roughness, second measure and height; how the height climbs along the axes of the shape
  float stuffWide;
  void side(int axis,float weight,vec3 p,vec3 dx,vec3 dy) {
    vec2 q=axis==0?p.zy:axis==1?p.xz:p.xy, qx=axis==0?dx.zy:axis==1?dx.xz:dx.xy, qy=axis==0?dy.zy:axis==1?dy.xz:dy.xy;
    q+=float(axis)*.37;
    vec3 n=textureGrad(stuffNormal,q,qx,qy).xyz*2.-1.; vec2 s=-n.xy/max(n.z,.2)*weight;
    stuffTint+=textureGrad(stuffColor,q,qx,qy).rgb*weight; stuffWhat+=textureGrad(stuffKind,q,qx,qy).rgb*weight;
    stuffSlope+=axis==0?vec3(0.,s.y,s.x):axis==1?vec3(s.x,0.,s.y):vec3(s,0.);
  }
  void readStuff() {
    vec3 p=vStuffAt/stuffScale, dx=dFdx(p), dy=dFdy(p), n=abs(normalize(vStuffUp));
    int first=n.x>n.y&&n.x>n.z?0:n.y>n.z?1:2, last=n.x<n.y&&n.x<n.z?0:n.y<n.z?1:2, second=3-first-last;
    vec2 w=clamp((vec2(n[first],n[second])-.5773)/.4227,0.,1.); w=pow(w,vec2(.6))+vec2(.0001,0.); w/=w.x+w.y;
    stuffTint=stuffWhat=stuffSlope=vec3(0.);
    side(first,w.x,p,dx,dy);
    if (w.y>.01) side(second,w.y,p,dx,dy);
    // The same pattern once more, five times as large and turned, so that nobody recognises the tile.
    vec2 q=(first==0?p.zy:first==1?p.xz:p.xy); stuffWide=texture2D(stuffKind,mat2(.8,.6,-.6,.8)*q*.187).b;
  }
  vec3 onStuff(vec3 n,float deep) {
    vec3 eye=-vViewPosition, px=dFdx(eye), py=dFdy(eye), a=cross(py,n), b=cross(n,px); float det=dot(px,a);
    vec2 climb=vec2(dot(stuffSlope,dFdx(vStuffAt)),dot(stuffSlope,dFdy(vStuffAt)))*deep;
    return fromGradient(n,det,climb.x*a+climb.y*b);
  }
  // How strongly the surface is bent, one divided by the radius in metres: above 0 on edges, below 0 in corners.
  float stuffBend(vec3 n) {
    vec3 eye=-vViewPosition, px=dFdx(eye), py=dFdy(eye), nx=dFdx(n), ny=dFdy(n);
    return dot(nx,px)/max(dot(px,px),1e-9)+dot(ny,py)/max(dot(py,py),1e-9);
  }
  float stuffLies(vec3 n) { return dot(n,(viewMatrix*vec4(0.,1.,0.,0.)).xyz); }`;

const kinds = {
  bronze:{ scale:1.2, look:`
    diffuseColor.rgb*=stuffTint*(.72+.56*stuffWide);`, touch:`
    float cover=stuffWhat.g, bend=stuffBend(normalize(vNormal)*faceDirection);
    float worn=smoothstep(18.,110.,bend)*(.45+.9*stuffWhat.b)*stuffWear, corner=smoothstep(12.,90.,-bend);
    cover=clamp(cover*(1.-worn)+corner*.55,0.,1.);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.45*corner),diffuse*vec3(.80,.55,.18),clamp(worn,0.,.85));
    roughnessFactor=clamp(roughnessFactor*mix(stuffWhat.r+.25*corner,.27,clamp(worn,0.,.9)),.12,1.); metalnessFactor*=1.-.9*cover;` },
  nacre:{ scale:.8, look:`
    diffuseColor.rgb*=stuffTint*(.85+.3*stuffWide);`, touch:`
    shellThick=.48+.78*stuffWhat.g+.45*(stuffWide-.5);
    #ifdef PANE
      vec2 rim=min(vUv,1.-vUv); shellThick+=1.3*exp(-min(rim.x,rim.y)*14.);
    #endif
    shellThick=max(shellThick,.1); roughnessFactor*=stuffWhat.r;` },
  rock:{ scale:3, look:`
    diffuseColor.rgb*=stuffTint*(.6+.8*stuffWide);`, touch:`
    roughnessFactor*=stuffWhat.r;` },
  sand:{ scale:1, look:`
    diffuseColor.rgb*=stuffTint*(.84+.32*stuffWide);`, touch:`
    roughnessFactor*=mix(stuffWhat.r,.22,step(.6,stuffWhat.g));` },
};

const silt = `
  float lies=smoothstep(.55,.97,stuffLies(normal)+.35*(stuffWhat.b-.5)+.2*(stuffWide-.5))*stuffSilt;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.145,.10)*(.7+.6*stuffWhat.b),lies*.85); roughnessFactor=mix(roughnessFactor,.97,lies); metalnessFactor*=1.-lies;`;

// What goes through the shell keeps the warm colours. Lines of thick shell stay darker than those of thin shell.
const shellLight = `
  float shellThick=.6;
  vec3 through() { return exp(-shellThick*vec3(.95,1.55,2.7)); }`;

function stuff(name, { scale = 1, silt:lies = 0, wear = 1, pane = false, ...options }) {
  const material = new T.MeshStandardMaterial({ roughness:1, ...options });
  if (options.map || options.normalMap) {
    // Keep the maker's painted relief. In close-ups the recorder resolves
    // finer cuts beneath it, attached to the object as the instrument turns.
    const surface=finishFor(name);
    if (!surface) return material;
    material.customProgramCacheKey=()=> 'painted '+name;
    material.onBeforeCompile=shader=>{
      shader.vertexShader=onShape+shader.vertexShader.replace('#include <project_vertex>',placeOnShape);
      shader.fragmentShader=onShape+surface+shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n'+finish(name,'vStuffAt','metalnessFactor'));
      if (name==='nacre' && pearl) lineShell(shader);
    };
    return material;
  }
  const { color, normal, kind } = pictures[name], { look, touch, scale:metres } = kinds[name];
  if (pane) material.defines = { ...material.defines, PANE:1, USE_UV:'' };
  material.customProgramCacheKey = () => 'stuff ' + name;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { stuffColor:{ value:color }, stuffNormal:{ value:normal }, stuffKind:{ value:kind }, stuffScale:{ value:metres*scale }, stuffSilt:{ value:lies }, stuffWear:{ value:wear } });
    shader.vertexShader = onShape + shader.vertexShader.replace('#include <project_vertex>', placeOnShape);
    const shell = name === 'nacre', { lights_physical_pars_fragment:physical } = T.ShaderChunk;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + onShape)
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + readStuff + finishFor(name))
      .replace('#include <map_fragment>', '#include <map_fragment>\n  readStuff();' + look)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal=onStuff(normal,1.);'
        + touch + silt + finish(name,'vStuffAt','.38+.62*metalnessFactor'));
    if (!shell) return;
    if (pearl) lineShell(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', shellLight + physical.replace(/(reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert\( material\.diffuse\w* \)[^;]*;)/, `$1
        reflectedLight.directDiffuse+=directLight.color*clamp((.25-dot(geometryNormal,directLight.direction))/1.25,0.,1.)*through()*.55;`))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance*=through()*3.2;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #ifdef USE_ENVMAP
          iblIrradiance+=getIBLIrradiance(-geometryNormal)*through()*1.4;
        #endif
        // Layers as thin as light waves: blue turns into gold and back as the eye moves.
        float facing=max(dot(geometryNormal,geometryViewDir),0.);
        float turns=.5+.5*cos(6.28318*(1.35*facing+1.1*shellThick)); vec3 film=mix(vec3(.10,.34,1.25),vec3(1.45,.88,.18),smoothstep(.2,.8,turns));
        material.specularColor=mix(material.specularColor,vec3(.085),.6)*(.35+1.5*film);`);
  };
  return material;
}

function lineShell(shader) {
  shader.uniforms.tablets={ value:pearl };
  shader.fragmentShader=organic+'uniform sampler2D tablets;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec4 mica=grownOn(tablets,vStuffAt*.83);
    float luster=mica.b-.55;
    diffuseColor.rgb*=1.+luster*vec3(.12,.17,.21);
    roughnessFactor=clamp(roughnessFactor-luster*.13,.09,1.);
    normal=raisedBy(normal,-vViewPosition,.00028*mica.a,seenAt(vStuffAt*65.));
    totalEmissiveRadiance*=1.-.21*luster;
  `);
}

/** The dark metal of the builders. It looks like old bronze, as the great girders round the star do. */
export const bronze = (options = {}) => stuff('bronze', { silt:.35, metalness:1, ...options, ...options.normalMap || options.map ? { color:options.color ?? 0x6b4a2c, metalness:options.metalness ?? .85, roughness:options.roughness ?? .42 } : {} });
/** Thin shell that lets lamplight through: the panes of their houses. GLOW is how brightly it is lit from inside. */
export const nacre = ({ glow = 0, ...options } = {}) => stuff('nacre', { metalness:0, emissive:0xffa24a, emissiveIntensity:glow, ...options, ...options.normalMap || options.map ? { color:options.color ?? 0xd8cdb6, roughness:options.roughness ?? .35 } : {} });
/** Rock of the sea floor. */
export const rock = (options = {}) => stuff('rock', { silt:.5, metalness:0, ...options });
/** Fine pale sand. */
export const sand = (options = {}) => stuff('sand', { metalness:0, ...options });

/** Clear thick glass for lamps, instruments and plates. It hides nothing but what it mirrors, and what lies deep in its edge. */
export function glass({ thick = 1, refracts = false, ...options } = {}) {
  if (refracts) return new T.MeshPhysicalMaterial({ color:0xf2fff9, roughness:.03, metalness:0, ior:1.45, transmission:1, thickness:.05*thick, attenuationColor:0x8fd8b8, attenuationDistance:.35, ...options });
  const material = new T.MeshPhysicalMaterial({ color:0x9fd8c4, metalness:0, roughness:.04, ior:1.5, transparent:true, depthWrite:false, premultipliedAlpha:true, ...options });
  material.defines = { ...material.defines, CLEAR_LIGHT:1 };
  material.customProgramCacheKey = () => 'glass';
  material.onBeforeCompile = shader => {
    shader.uniforms.glassThick = { value:thick };
    // It grew too: at a flat angle the ends of its layers bend what it mirrors by a hair.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLayer;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLayer=dot(position,vec3(.31,1.,.23))+.02*sin(position.x*7.+position.z*5.);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glassThick; varying float vLayer;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float layers=vLayer*190., seen=1.-smoothstep(.6,2.5,fwidth(layers));
        vec3 growth=normalize((viewMatrix*vec4(.31,1.,.23,0.)).xyz);
        normal=normalize(normal+.006*seen*(sin(layers)+.6*sin(layers*.37+1.))*growth);
        ${engrave(`
          float fine=layers*7.18+sin(layers)*.76;
          float band=sin(fine)*(1.-smoothstep(.92,3.,fwidth(fine)));
          normal=normalize(normal+.0014*band*growth);
          roughnessFactor*=1.08+.08*band;
        `)}`)
      // The longer the way through the glass, the more green stays in it. What it mirrors is added in full.
      .replace('#include <opaque_fragment>', `
        float across=1.-abs(dot(normal,normalize(vViewPosition)));
        float hides=clamp((.03+.34*across*across*across)*glassThick,0.,.9), mirrors_=.04+.96*pow(across,5.);
        outgoingLight=totalSpecular+totalDiffuse*hides+totalEmissiveRadiance;
        diffuseColor.a=opacity*(1.-(1.-hides)*(1.-mirrors_)); outgoingLight*=opacity;
        gl_FragColor=vec4(outgoingLight,diffuseColor.a);`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  return material;
}
