// A body take is sampled on the same time base as the face. A contact is
// supplied by the shot, never selected by a character name or shot number.
import {motion,part} from '../film-hand-skin.mjs';
import {palm} from '../film-hand-light.mjs';
import {wardrobeView} from './wardrobe-view.mjs';
import {performance} from '../film-spine.mjs';

export async function bodyTrack(actor,{take,palms,grip=()=>0,previewCamera=null}){
  const {clothes}=actor;
  const {assets}=clothes.userData;
  const [[meta,bytes],surface]=await Promise.all([
    motion(take,assets),palms?motion(palms,assets):null
  ]);
  const detail=surface?palm(clothes,...surface):null;
  const pieces=meta.parts.map(row=>part(clothes,row,bytes,meta.covered));
  const view=previewCamera&&wardrobeView(actor,previewCamera,meta.parts,bytes,pieces);
  const {read,stamp,torso}=performance(meta,bytes);
  const layers=clothes.userData;
  if(torso)layers.torso=torso;
  let applied=-1,pressed=-1;
  return {torso,update(time,grasp=grip(time),override=false){
    detail?.hold(grasp);
    if(override){
      view?.restore();
      applied=-1;
      return;
    }
    const palette=read(time);
    const amount=clothes.userData.press??0;
    const changed=applied!==stamp()||amount!==pressed;
    if(!changed&&!view)return;
    pressed=amount;
    applied=stamp();
    if(view)view.update(palette,changed);
    else for(const piece of pieces)piece.deform(palette);
  },dispose(){
    view?.restore();
    if(torso&&layers.torso===torso)delete layers.torso;
    for(const piece of pieces){piece.reset();piece.dispose();}
    detail?.dispose();
  }};
}
