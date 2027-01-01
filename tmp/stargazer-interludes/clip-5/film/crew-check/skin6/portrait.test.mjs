// From film/crew-check, node --test skin6/portrait.test.mjs
import '../../../sketches/tools/sets/lounge/modules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const T=await import('/three/three.module.js');
const {skinMap}=await import('/js/crew/skin-map.mjs');

const portrait={
  fine:'regions.png',relief:'slope.png',surface:'coat.png',
  detail:'detail.png',pores:'pores.png'
};
const original={
  chart:'chart.bin',colour:'skin.jpg',fine:'height.png',relief:'relief.png',
  surface:'skin-surface.png',shade:'layers',vermilion:'lips.png'
};

function load(t,search,extra=portrait){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:{search}});
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'location',previous);
    else delete globalThis.location;
  });
  // Substitute only the image decoder. Let the actual reader choose maps,
  // colour spaces, wrap modes and the lifetime of each texture.
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async path=>{
    const texture=new T.Texture();
    texture.name=path;
    return texture;
  });
  const files={...original,layers:extra?{portrait:extra}:{}};
  return skinMap('subject',{face(path){
    if(path.endsWith('.json'))return 'data:application/json,'+encodeURIComponent(JSON.stringify(files));
    if(path.endsWith('.bin'))return 'data:application/octet-stream;base64,AAAAAA==';
    return path;
  }});
}

test('The portrait uses one atlas of linear data and repeating pore slopes',async t=>{
  const map=await load(t,'?skin=try');
  for(const [part,file] of Object.entries(portrait)){
    assert.equal(map[part]?.name,'skin-try/'+file,part);
    assert.equal(map[part].colorSpace,T.NoColorSpace,part);
  }
  assert.equal(map.pores.wrapS,T.RepeatWrapping);
  assert.equal(map.pores.wrapT,T.RepeatWrapping);
  assert.equal(map.detail.wrapS,T.ClampToEdgeWrapping);
  assert.equal(map.vermilion.name,'skin-try/lips.png');
  assert.equal(map.vermilion.colorSpace,T.SRGBColorSpace);
  let disposed=0;
  map.detail.addEventListener('dispose',()=>disposed++);
  map.dispose();
  assert.equal(disposed,1,'release the atlas with its actor');
});

test('The older shader must still get heights where the portrait packs region weights',async t=>{
  const map=await load(t,'?shade=old');
  assert.equal(map.layers,false);
  for(const part of ['fine','relief','surface'])assert.equal(map[part].name,original[part]);
  assert.ok(map.detail==null);
  assert.ok(map.pores==null);
  map.dispose();
});

test('A face with no detailed portrait keeps its own surface and the common pore tile',async t=>{
  const map=await load(t,'',null);
  assert.equal(map.layers,true);
  for(const part of ['fine','relief','surface'])assert.equal(map[part].name,original[part]);
  assert.ok(map.detail==null);
  assert.equal(map.pores.name,'skin-pores.png');
  map.dispose();
});
