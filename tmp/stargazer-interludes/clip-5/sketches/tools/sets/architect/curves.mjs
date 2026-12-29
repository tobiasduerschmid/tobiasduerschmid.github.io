// Record the changes in fitted transforms and physical light sources only.
// A flat segment needs its last sample before the next interpolation starts.
function channel() {
  const points=[];
  let last;
  return {
    add(frame,values) {
      const active=points.at(-1);
      if(!active || values.some((n,i)=>Math.abs(n-active[i+1])>1e-7)){
        if(active&&last>active[0])points.push([last,...active.slice(1)]);
        points.push([frame,...values]);
      }
      last=frame;
    },
    get points(){return points;}
  };
}

function observe(body,path){
  const series=new Map(),material=body.material,fields=material?.uniforms;
  const wave=body.userData.wave!==undefined;
  const track=(name,frame,sample)=>{
    if(!series.has(name))series.set(name,channel());
    series.get(name).add(frame,sample);
  };
  return {
    record(frame){
      track('basis',frame,body.matrix.elements);
      track('visible',frame,[+body.visible]);
      if(body.isLight){
        track('power',frame,[body.intensity]);
        track('colour',frame,body.color.toArray());
      }
      if(material?.color)track('pigment',frame,material.color.toArray());
      if(fields?.illumination)track('beam',frame,fields.illumination.value.toArray());
      if(wave){
        const values=['moment','stands','melt','top','power','number','quiet']
          .map(name=>fields[name].value);
        track('wave',frame,values);
      }
      if(fields?.brineTime){
        for(const tag of ['brineTime','flux','opening','sheen','collapse','night','ocean','remnant']){
          if(fields[tag])track(tag,frame,[fields[tag].value]);
        }
      }
    },
    dump(){
      const keys=Object.fromEntries([...series].filter(([,s])=>s.points.length>1)
        .map(([name,s])=>[name,s.points]));
      if(Object.keys(keys).length)return {path,name:body.name,type:body.type,...keys};
    }
  };
}

export function watch(scene){
  const instruments=[];
  function visit(o,path){
    instruments.push(observe(o,path));
    o.children.forEach((child,i)=>visit(child,path+'.'+i));
  }
  visit(scene,'s');
  return {
    mark(frame){
      scene.updateMatrixWorld(true);
      for(const device of instruments)device.record(frame);
    },
    finish(){return instruments.map(item=>item.dump()).filter(Boolean);}
  };
}
