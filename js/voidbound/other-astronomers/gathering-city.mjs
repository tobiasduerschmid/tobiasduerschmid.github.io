// The settlement beyond the council. Run the same survey at every quality:
// changing the detail of a balcony must never move the next house along.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { film } from './light-fineness.mjs';
import { houses, shells, landings, terrace, arcade, beacon, span, carriage } from './gathering-towers.mjs';
import { anchor, arch, buttresses, crossing, routes, vaults, transit } from './gathering-arches.mjs';
import { cityMetal } from './gathering-metal.mjs';

const sites=()=>({foot:[],shape:[]});
const district=()=>({towers:shells.map(sites),decks:sites()});

function install(group,geometry,items,material){
  for(const [name,values] of Object.entries(items)){
    geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),4));
    geometry.instanceCount=values.length/4;
  }
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  group.add(mesh);
}

function terraces(decks,ledges,site){
  for(const ledge of ledges){
    const {x,z,top,bottom,width,turn}=terrace(site,ledge);
    decks.foot.push(x,z,top,bottom);
    decks.shape.push(width,0,turn,site.tint);
  }
}

export function nightCity(banks,{harbour=false}={}){
  const random=sequence(7381);
  const group=new T.Group(), front=district(), back=district();
  const spans=routes(), stays=routes(), pods=sites(), seats=[];
  const lines=transit(spans,stays);
  for(const [range,count] of [[54,14],[72,22],[94,29],[117,33],[147,39],[185,48]]){
    // Fixed for the entire shot, even as the camera crosses the crowd.
    const near=range<100, {towers,decks}=near?front:back;
    const detailed=film.ultra?range<=147:range<73;
    const row=[];
    let last;
    const hill=random()*7;
    for(let i=0;i<count;i++){
      const s=((i+.17+.66*random())/count-.5)*1.49;
      const d=range*(.955+.09*random()), x=(s-.115)*d+5, z=36-d;
      const peak=.043*Math.sin(s*21+hill)+.1*Math.sin(s*8)**2;
      const rise=.092+.155*random()+peak+(range>80?.109:0)+random()**7*.141;
      const towersAbove=range===94&&(i===6||i===21)||range===117&&(i===4||i===26)||range===72&&i===3;
      const skyline=Math.min(.477,(towersAbove?.465:rise)*T.MathUtils.smoothstep(Math.abs(s),.02,.29));
      const r=(.013+.027*random())*d*Math.sqrt(60/d);
      const type=Math.floor(4*random()), lean=(random()-.5)*r*1.6;
      const tint=random()<.6?random()*.21:.76+.24*random(), bottom=harbour?-34:-.33*d;
      const tower=towers[type], turn=random()*6;
      const centre=x+lean;
      // The roofs fork into open seed pods, harps and swept antennae.
      const crown=type===2?2:3+Math.floor(4*random());
      const high=r*(1.1+random()*3.6), phase=random()*Math.PI;
      const pod=type===0||type===1;
      const y=d*skyline-high*(pod?1.12:.85)-1.8;
      tower.foot.push(x,z,y,bottom);tower.shape.push(r,lean,turn,tint);
      const site={x,z,y,bottom,lean,r,turn,tint,profile:shells[type]}, ledges=landings(site.profile);
      row.push(site);
      if(near||film.ultra) terraces(decks,ledges,site);
      // A smaller landing collars the narrow roofs where the aerials
      // meet the spire. The open work above stays clear of the glass.
      if(near&&(type===1||type===3)&&y-bottom>8*r){
        const deck=terrace(site,[.887,type===1?.373:.547]);
        const level=y-.113*(y-bottom);
        decks.foot.push(deck.x,z,level+.142*r,level-.104*r);
        decks.shape.push(deck.width,0,deck.turn,tint);
      }
      if(film.ultra&&(range<73||towersAbove)) buttresses(stays,ledges,site);
      const ribs=[];
      for(let j=0;j<crown;j++){
        const theta=phase+j*2*Math.PI/crown;
        const ring=(radius,up,width)=>[centre+r*radius*Math.cos(theta),y+up,z+r*radius*Math.sin(theta),r*width];
        const spread=type===2?2.1:type===0?1.52:.58;
        const rib=[ring(type===1?.18:.33,-.113*(y-bottom),.142),ring(spread+.72*random(),high*.53,.076),
          ring(type===0?.01:type===3?1.1:.37,high*(type===2?.91:.56+.44*random()),.012)];
        arch(spans,rib,tint,0,.62+.38*Math.cos(phase+j*3.74));
        seats.push([site,rib[0]]);
        ribs.push(rib);
      }
      if(detailed||towersAbove) vaults(stays,ribs,{x:centre,z,high,r,tint},film.ultra&&near);
      if(pod){
        arch(spans,[[centre,y-.05,z,.12*r],[centre,y+.55*high,z,.04*r],[centre,y+high*1.18,z,.01*r]],tint,0,1);
        const size=type===0?.47:.19;
        pods.foot.push(centre,z,y+.5*high,y+.12*high);
        pods.shape.push(size*r*.5,0,phase,tint);
      }
      // Curved outer galleries wrap the most prominent towers in turn.
      // Each begins on a lower deck and roots again near the crown.
      if(towersAbove||range<73&&i%3===1){
        for(let j=0;j<3;j++){
          const phi=phase+j*2*Math.PI/3;
          const step=(h,offset,radial,width)=>[
            x+lean*h*h+r*radial*Math.cos(phi+offset),bottom+(y-bottom)*h,
            z+r*radial*Math.sin(phi+offset),width*r,
          ];
          const way=[step(.29,0,.48,.12),step(.71,.55,1.71,.042),step(.92,1.1,.23,.059)];
          arch(spans,way,tint,.57);
          seats.push([site,way[2]]);
        }
      }
      if(last&&random()<.59){
        const deck=Math.min(last.y,y)-d*(.034+.13*random());
        const way=[[last.x,deck,last.z,.089*r],[(last.x+x)/2,deck-2.8*r,(last.z+z)/2,.041*r],[x,deck,z,.089*r]];
        crossing(spans,stays,way,tint,r,detailed);
        lines.local(range,i,way);
        seats.push([last,way[0]],[site,way[2]]);
      }
      last=site;
    }
    lines.express(range,row);
  }
  for(const [site,point] of seats) anchor(stays,site,point);
  const {tower,gallery,lantern,route,train,ready}=cityMetal(banks,{harbour});
  for(const section of [front,back]){
    const near=section===front;
    section.towers.forEach((items,i)=>install(group,houses(shells[i],near),items,tower[i]));
    if(section.decks.foot.length) install(group,arcade(near),section.decks,gallery);
  }
  install(group,beacon(),pods,lantern);
  install(group,span(false),spans,route);
  install(group,span(true),stays,route);
  install(group,carriage(),lines.cars,train);
  group.visible=false;
  return {group,ready,move(seconds){train.uniforms.seconds.value=seconds;}};
}
