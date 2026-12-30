// The lenses, blankets, adhesive lettering and folded leaves are the
// actual survey model. Moisture changes their roughness and their glints.
import * as T from '/three/three.module.js';
import {relief} from './film-ship-finish.mjs';
import {organic} from '/js/surface-detail.mjs';
import {base} from './film-homecoming-model.mjs';
import {form} from './film-forms.mjs';
import {objectives} from './film-probe-glass.mjs';

const wet=`
  ${organic}
  ${relief}
  uniform sampler2D wearStock;
  float salt(vec2 p){
    vec3 cell=fract(p.xyx*vec3(.1031,.11369,.13787));
    cell+=dot(cell,cell.yzx+19.19);
    return fract((cell.x+cell.y)*cell.z);
  }
  vec3 bead(vec2 at){
    vec2 grid=floor(at);
    float rand=salt(grid),delay=salt(grid.yx+817.);
    vec2 q=fract(at)-.5-.45*vec2(rand-.5,delay-.5);
    q.y*=.704+.185*delay;
    q.x+=.027*sin(7.*q.y+rand*8.)*q.y;
    float r=.052+.139*delay;
    float d=length(q)/r;
    float cap=smoothstep(.19,.72,rand)*(1.-smoothstep(.63,1.,d));
    return vec3(q/r,.39+.61*sqrt(max(0.,1.-d*d)))*cap;
  }
`;

const detail=`
  int kind=int(floor(facingWork.y+.001));
  vec3 panel=localPoint*100.;
  vec3 stock=abs(localNormal);
  vec2 line=stock.x>max(stock.y,stock.z)?panel.zy:stock.z>stock.y?panel.xy:panel.xz;
  float foot=max(.0001,length(fwidth(line)));
  float edge=1.-smoothstep(.1,1.3,foot);
  vec3 marks=grownOn(wearStock,localPoint*1.62).rgb;
  vec3 wash=grownOn(wearStock,localPoint*vec3(2.91,.39,2.91)+.21).rgb;
  float vertical=1.-stock.y;
  float rivulet=vertical*smoothstep(.53,.812,wash.r+.31*wash.b);
  float tooth=marks.g-.5;
  float scrape=marks.b;
  vec3 rain=bead(line*.41)+.79*bead(line*1.072);
  rain*=1.-smoothstep(.48,1.27,foot);
  // The collector's hydrophobic top coat sheds water in patches.
  rain*=mix(.13,1.,smoothstep(.26,.61,wash.r+.34*marks.r-.125));
  float brush=striation(line.x*4.9+sin(line.y*.91)*1.69);
  vec3 paint=facingPigment;
  float stain=.61*marks.r+.39*wash.r-.5;
  paint*=.964+.55*stain+.138*tooth-.109*rivulet;
  paint=mix(paint,vec3(.371,.36,.35),scrape*.36);
  float foil=0.;
  if(kind==16||kind==17){
    // Dark field lens behind the actual aperture stop.
    paint=.022*facingPigment;
    rain=vec3(0.);
    stain=0.;tooth=0.;scrape=0.;rivulet=0.;brush=0.;
  } else if(kind==23){
    // Folded gold vacuum blanket with narrow cool seams.
    float fold=.5+.5*sin(2.2*line.x+.7*sin(line.y*2.51)+.8*brush);
    foil=.08*fold+.79*marks.r+.31*wash.r;
    paint*=.661+.43*foil+.055*fold;
  } else if(kind==30||kind==41){
    vec2 grid=fract(line*(kind==41?.31:.077));
    float joint=min(min(grid.x,grid.y),min(1.-grid.x,1.-grid.y));
    paint=mix(paint,kind==41?vec3(.11,.12,.147):vec3(.41,.32,.18),
      edge*.79*(1.-smoothstep(.012,.038,joint)));
    if(kind==30){
      vec3 direction=normalize(lensEye);
      vec3 rainbow=.5+.5*cos(vec3(.6,2.,4.)+21.*dot(direction,localNormal)+.93*grid.y);
      paint+=.028*rainbow*(1.-smoothstep(.28,.71,foot));
      float bus=1.-smoothstep(.013,.043,abs(grid.x-.5));
      paint=mix(paint,vec3(.13,.14,.194),.64*bus*edge);
      paint*=1.+.092*striation(39.*line.y);
    }
  } else if(kind==21){
    vec2 uv=(panelUV-vec2(-3.,-7.))/vec2(56.,-11.2)+.5;
    paint*=1.-.92*texture2D(letters,vec2(.80078125*uv.x,.439453+.32*uv.y)).r;
  } else if(kind==18||kind==36){
    bool heat=panel.x>0.;
    vec2 offset=panel.xy-vec2(heat?17.:-17.,-61.);
    vec2 uv;
    if(kind==18){
      vec2 at=(offset+vec2(15.,22.5))/vec2(30.,7.2);
      uv=vec2(.5*(1.-at.x)+(heat?.5:0.),.759765+.240235*at.y);
    } else {
      float turn=fract(.25+atan(offset.y,offset.x)*.15915494);
      float level=clamp((length(offset)-12.1)/1.6,0.,1.);
      uv=vec2(turn,(heat?.333984:.386719)+.05078*level);
    }
    paint+=texture2D(letters,uv).r*vec3(.82,.75,.68);
  } else if(kind==35){
    float ink=texture2D(letters,vec2(panelUV.x*.08203125,.328125-panelUV.y*.08203125)).r;
    bool hazard=panelUV.y>2.&&panelUV.y<3.&&panelUV.x<3.;
    paint=mix(hazard?vec3(.87,.46,.016):paint,vec3(.019,.023,.034),ink);
  }
  diffuseColor.rgb=paint*(.29+.71*clamp(facingWork.x,0.,1.));
`;

function surface(letters,grain){
  const shell=new T.MeshPhysicalMaterial({metalness:1.,roughness:1.,side:T.DoubleSide,
    clearcoat:.42,clearcoatRoughness:.19});
  shell.machineStock=grain;
  shell.customProgramCacheKey=()=>'soaked survey';
  shell.onBeforeCompile=shader=>{
    shader.uniforms.wearStock={value:grain};
    shader.uniforms.letters={value:letters};
    const declarations=`
      varying vec3 localPoint,localNormal,facingPigment,touch,lensEye;
      varying vec2 facingWork,panelUV;
    `;
    shader.vertexShader='attribute vec2 work;attribute vec3 pigment,finish;'+declarations+
      shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      localPoint=position;localNormal=normal;panelUV=uv;
      lensEye=transpose(mat3(modelMatrix))*(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);
      facingWork=work;facingPigment=pigment;touch=finish;`);
    shader.fragmentShader='uniform sampler2D letters;'+declarations+wet+shader.fragmentShader
      .replace('#include <color_fragment>',detail)
      .replace('#include <roughnessmap_fragment>',`
        float filmWet=clamp(.89*rain.z+.51*rivulet,0.,1.);
        float roughnessFactor=clamp(touch.x-.139*filmWet+.028*brush*edge+.179*stain+
          .097*tooth+.092*scrape,.046,.88);
        if(kind==16||kind==17)roughnessFactor=.282;
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=kind==16||kind==17?.94:touch.y;')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float metalDepth=.00026*(tooth-scrape)+.00028*stain+.0036*foil;
        float height=metalDepth+.00029*rivulet+.00127*rain.z;
        normal=tooling(normal,-vViewPosition,height);
      `)
      .replace('#include <clearcoat_normal_fragment_maps>',`
        #include <clearcoat_normal_fragment_maps>
        clearcoatNormal=tooling(normal,-vViewPosition,.00063*rain.z);
      `)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        if(kind==16||kind==17)material.clearcoat=.028;
      `)
      .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance=touch.z*paint;
        if(kind==18){
          totalEmissiveRadiance+=.176*paint;
        }
      `);
  };
  return shell;
}

function coatings(geometry,table){
  const work=geometry.attributes.work;
  const rgb=new Float32Array(3*work.count),parameters=new Float32Array(3*work.count);
  for(let i=0;i<work.count;i++){
    const id=Math.floor(work.getY(i)+.001);
    const [colour,rough,metal,light=0]=table[id];
    rgb.set(colour,i*3);
    parameters[i*3]=rough;
    parameters[i*3+1]=metal;
    parameters[i*3+2]=light;
  }
  geometry.setAttribute('pigment',new T.BufferAttribute(rgb,3));
  geometry.setAttribute('finish',new T.BufferAttribute(parameters,3));
}

export async function surveys({about,meshes},full,grain){
  const [labels,mount]=await Promise.all([new T.TextureLoader().loadAsync(base+'labels.png'),objectives()]);
  labels.anisotropy=4;
  const material=surface(labels,grain);
  const rows=Object.fromEntries(Object.entries(about.coats).map(([id,[rgb,...values]])=>
    [id,[new T.Color(rgb).toArray(),...values]]));
  for(const part of meshes)coatings(part.geometry,rows);
  return parent=>{
    const group=new T.Group();
    group.rotation.y=Math.PI;
    group.name='Survey assembly';
    parent.add(group);
    mount(group);
    for(const {name,geometry,fine} of meshes){
      let chosen=geometry;
      if(!full){
        // Share each large vertex buffer even on a small card.
        chosen=new T.BufferGeometry();
        for(const [key,attribute] of Object.entries(geometry.attributes))chosen.setAttribute(key,attribute);
        chosen.setIndex(geometry.index);
        chosen.setDrawRange(0,geometry.index.count-fine);
      }
      form(group,chosen,material).name=name;
    }
  };
}
