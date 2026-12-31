// The clear hull of the vessel and the water in it. In the sea it is hardly there: water stands inside and outside. In air and in space the full
// vessel is a lens: what stands behind it is seen through it turned round and drawn together, and the sun gathers to a bright line on the far side.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { masterTexture, picture } from './assets.mjs';
import { engrave } from './surface-detail.mjs';
import { wetGlass } from './glass-optics.mjs';
import { inGlass } from './recording-mirror.mjs';

const shared = /* glsl */`
  uniform mat4 axis; uniform vec3 toSun, sunLight, waterTint; uniform float sea, seconds, running, clearness, through, shine; uniform sampler2D rills;
  varying vec3 vAt, vAxisN, vWorld;
  // 1 where air or nothing is outside, 0 where the sea is.
  float dry() { return smoothstep(-.35,.35,vWorld.y-sea); }`;

const vertexOf = shader => {
  shader.vertexShader = 'varying vec3 vAt, vAxisN, vWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vAt=transformed; vAxisN=objectNormal; vWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
};

function wall(uniforms, options, change) {
  const material = new T.MeshPhysicalMaterial({ color:0xffffff, metalness:0, roughness:.045, ior:1.5, premultipliedAlpha:true, depthWrite:false, ...options });
  material.defines = { ...material.defines, CLEAR_LIGHT:1 };
  material.customProgramCacheKey = () => 'vessel ' + options.name;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    vertexOf(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + shared);
    change(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '');
  };
  return material;
}

/** What is behind the vessel, and the water in it. It stands behind everything inside, so it is drawn with the solid things, before them. */
const far = uniforms => wall(uniforms, { name:'far', side:T.BackSide, transparent:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor }, shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    { mat3 toAxis=mat3(axis); vec3 eye=(axis*vec4(cameraPosition,1.)).xyz, way=normalize(vAt-eye);
      vec2 flat_=normalize(way.xz); float R=max(length(vAt.xz),.05), side=clamp((eye.x*flat_.y-eye.z*flat_.x)/R,-.985,.985);
      // Through a round body of water a ray is turned twice towards the middle.
      float turned=2.*(asin(side)-asin(side/1.333)), c=cos(turned), s=sin(turned);
      vec3 out_=vec3(way.x*c-way.z*s,way.y,way.x*s+way.z*c);
      float inside=2.*R*sqrt(1.-side*side/1.777)/max(length(way.xz),.25);
      vec3 behind=vec3(0.);
      #ifdef USE_ENVMAP
        behind=textureCubeUV(envMap,envMapRotation*(transpose(toAxis)*out_),.02).rgb*envMapIntensity;
        ${engrave(`
          // Dispersion across a long path in liquid water. The green sample
          // already taken is the centre ray. Refract red and blue separately.
          vec2 angles=2.*(asin(side)-asin(side/vec2(1.331,1.339)));
          vec2 x=way.x*cos(angles)-way.z*sin(angles);
          vec2 z=way.x*sin(angles)+way.z*cos(angles);
          vec3 red=transpose(toAxis)*vec3(x.x,way.y,z.x);
          vec3 blue=transpose(toAxis)*vec3(x.y,way.y,z.y);
          behind.r=textureCubeUV(envMap,envMapRotation*red,.02).r*envMapIntensity;
          behind.b=textureCubeUV(envMap,envMapRotation*blue,.02).b*envMapIntensity;
        `)}
      #endif
      vec3 keep=exp(-vec3(.150,.066,.046)*inside*clearness), sunIn=normalize(toAxis*toSun);
      // Sunlight that the round wall gathers on the side away from the sun.
      float around=acos(clamp(dot(normalize(vAt.xz),-normalize(sunIn.xz+1e-5)),-1.,1.)), wave=.05*sin(vAt.y*2.1+seconds*1.3)+.03*sin(vAt.y*5.3-seconds*2.1);
      float line=exp(-pow((around+wave)/.085,2.))*2.6+exp(-pow(around/.42,2.))*.5;
      vec3 water=waterTint*(1.-keep)*(sunLight*(.035+.16*line*max(.25,1.-sunIn.y*sunIn.y)));
      // The lamp in the middle lights the water round it, most where one looks close by it.
      vec3 round_=lampLight*(exp(-abs(side)*6.)*.8+.03)*smoothstep(-8.,2.,vAt.y)*(1.-smoothstep(28.,38.,vAt.y));
      water+=round_*vec3(.24,.25,.17)*(1.-keep)*.5;
      float a=dry(), open_=1.-through;
      behind*=open_; water*=mix(1.,.45,through);
      gl_FragColor=vec4((behind*keep*.80+water)*a+round_*vec3(.50,.36,.15)*(1.-a),a*open_); }`)
    .replace('#include <common>', '#include <common>\n uniform vec3 lampLight;');
});

/** The near wall: what it mirrors, its green edge, fine lines of growth, and the water that runs down it after it has left the sea. */
const near = (uniforms, operator) => wall(uniforms, { name:operator ? 'near submerged' : 'near', side:T.FrontSide, transparent:true }, shader => {
  if (operator) Object.assign(shader.uniforms, operator.uniforms);
  shader.fragmentShader = (operator ? inGlass : wetGlass) + '\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float film=0., runnel=0.;
      { float round_=atan(vAt.z,vAt.x)/6.2831853, tall=vAt.y;
        vec2 q=vec2(round_*9.,tall*.045), g=vec2(round_*31.,tall*.004);
        vec3 r=texture2D(rills,q+vec2(0.,seconds*.62)).xyz, r2=texture2D(rills,q*vec2(2.7,2.1)+vec2(.37,seconds*1.05)).xyz, still_=texture2D(rills,g).xyz;
        float wet=running*dry(); film=wet*smoothstep(.40,.72,r.z*.6+r2.z*.4);
        // One runnel on the sunset side reaches the 19.25 m band and
        // breaks into drops. The surface ripples supply its irregular edge.
        float acrossPane=vAt.x+.86*vAt.z;
        float footprint=fwidth(acrossPane);
        if (wet>0. && vAt.z>0. && seconds>7.68 && seconds<8.26) {
          float lip=tall-19.25, head=22.*(seconds-7.96);
          float across=acrossPane+.08*sin(tall*3.1)+.12*(r.x-.5);
          float line=(1.-smoothstep(.028,.13+footprint,abs(across)))*.22/(.22+footprint);
          float broken=smoothstep(.18,.65,r2.z+smoothstep(-.35,.42,lip));
          runnel=wet*line*broken*smoothstep(-.36,.20,lip+head)*(1.-smoothstep(1.1,4.8,lip+head))
            *smoothstep(-1.45,.08,lip)*(1.-smoothstep(3.,5.6,lip))*(.48+.52*r2.z);
        }
        vec3 up=normalize(mat3(viewMatrix)*(transpose(mat3(axis))*vec3(0.,1.,0.))), across_=normalize(cross(up,normal));
        vec2 slope=(still_.xy-.5)*.030*(1.-smoothstep(.0,.06,fwidth(round_*31.)))+wet*((r.xy-.5)*.55+(r2.xy-.5)*.35);
        ${engrave(`
          vec2 track=vec2(round_*44.,tall);
          float phase=track.x*18.+track.y*.6+5.*still_.y;
          float roll=cos(phase)*(1.-smoothstep(.85,2.94,fwidth(phase)));
          slope+=vec2(.0017,-.00038)*roll;
          vec3 drops=texture2D(rills,track*vec2(1.,.30)+vec2(.3,seconds*.94)).xyz;
          slope+=wet*(drops.xy-.5)*.083*smoothstep(.38,.75,drops.z);
          ${uniforms.polish.value ? `
            vec4 finish=texture2D(polish,track*.25);
            slope+=(finish.rg-vec2(128./255.))*.006;
            roughnessFactor=clamp(roughnessFactor+.075*finish.b-.011*roll,.03,.17);
          ` : ''}
        `)}
        normal=normalize(normal+across_*slope.x+up*slope.y*.5); }`)
    .replace('#include <common>', '#include <common>\n' + engrave('uniform sampler2D polish;'))
    .replace('#include <opaque_fragment>', `
      { float facing=min(abs(dot(normal,normalize(vViewPosition))),1.), across=1.-facing, a=dry();
        float mirrors_=mix(wetReflection(facing,1.50,0.),mirrored(facing,1.50),a);
        float hides=mix(.012+.10*across*across*across,.02+.20*across*across*across,a)+film*.10;
        vec3 edge=vec3(.10,.30,.23)*totalDiffuse*hides*2.5;
        outgoingLight=totalSpecular*mix(.35,1.,a)*(1.+film)+edge+film*totalDiffuse*.16;
        outgoingLight+=sunLight*runnel*.67;
        ${operator ? `if (a<1.) {
          // The lining wraps the observation deck in twelve broad flutes.
          // Each is almost flat by its rib and curves away between ribs.
          float lining=smoothstep(1.,7.,vAt.y)*(1.-smoothstep(21.,28.,vAt.y));
          float phase=12.*atan(vAt.x,vAt.z);
          float turn=lining*atan(.93*sin(phase),1.+.93*cos(phase))/6.;
          vec3 m=normalize(vAxisN);
          m.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*m.xz;
          vec3 outward=normalize(transpose(mat3(axis))*m);
          vec4 image=reflectionOfOperator(vWorld,outward,.00075);
          float extra=(1.-a)*(wetReflection(facing,1.50,.22*lining)-wetReflection(facing,1.50,0.));
          vec3 sea=vec3(0.);
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
            sea=getIBLRadiance(normalize(vViewPosition),mat3(viewMatrix)*outward,.10);
          #endif
          outgoingLight+=extra*sea*(1.-image.a)-.35*(1.-a)*image.a*totalSpecular;
          outgoingLight+=(extra+(1.-a)*mirrors_)*image.rgb*vec3(1.13,1.36,1.48);
          mirrors_+=extra;
        }` : ''}
        gl_FragColor=vec4(outgoingLight,1.-(1.-hides)*(1.-mirrors_))*shine; }`);
});

export async function createHull(shape, lamp, operator) {
  const [ripples, polish] = await Promise.all([picture('listeners-ripples'), masterTexture('optical-polish')]);
  const uniforms = {
    ...lamp, toSun:{ value:new T.Vector3(0, 1, 0) }, sunLight:{ value:new T.Color(0) }, waterTint:{ value:new T.Color(.07, .36, .44) },
    sea:{ value:-1e9 }, seconds:{ value:0 }, running:{ value:0 }, clearness:{ value:1 }, through:{ value:0 }, shine:{ value:1 }, rills:{ value:ripples }, polish:{ value:polish },
  };
  const back = new T.Mesh(shape, far(uniforms)), front = new T.Mesh(shape, near(uniforms, operator));
  back.renderOrder = -1;
  front.renderOrder = 6;
  return { meshes:[back, front], uniforms, show(share) { uniforms.shine.value = share; front.visible = share > .002; } };
}
