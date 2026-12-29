// The end of the rough film: the modelled picture of the enemy at the window (sketches/pictures/enemy-3-window.jpg), first so close that its limbs look like bars of the window. One of them
// bends at its joint and lifts from the glass; then the picture opens to all of it. The moving limb is cut out of the picture, and behind it lies the glow from beside it.
import * as T from '/three/three.module.js';
import { ease, mix } from './draft-kit.mjs';

const joint = [1058, 262], limb = [[1036, 250], [1078, 262], [1120, 178], [1172, 56], [1112, 56], [1078, 146], [1050, 160], [1050, 190], [1068, 188]], near = { at:[1105, 205], zoom:3.5 };
/** sheet.show({ bends, reveal, taps }): 0 to 1 each. */
export async function enemySheet() {
  const sheet = Object.assign(document.createElement('canvas'), { width:1280, height:720 }), pen = sheet.getContext('2d'), map = new T.CanvasTexture(sheet), image = new Image(), clean = Object.assign(document.createElement('canvas'), { width:1920, height:1080 }), brush = clean.getContext('2d');
  map.colorSpace = T.SRGBColorSpace; image.src = '/pictures/enemy-3-window.jpg'; await image.decode(); brush.drawImage(image, 0, 0);
  brush.save(); brush.filter = 'blur(7px)'; for (let y = 57; y < 246; y += 3) brush.drawImage(image, 1186, y, 60, 4, 1036, y, 146, 4); brush.restore();
  brush.drawImage(image, 1030, 246, 160, 60, 1030, 246, 160, 60); brush.drawImage(image, 1030, 36, 160, 21, 1030, 36, 160, 21);
  const path = () => { pen.beginPath(); limb.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y)); pen.closePath(); };
  return { map, canvas:sheet, show({ bends = 0, reveal = 0, taps = 0 } = {}) {
    const zoom = near.zoom**(1 - reveal), goes = 1 - (zoom - 1)/(near.zoom - 1), x = mix(near.at[0], 960, goes), y = mix(near.at[1], 540, goes), k = zoom*2/3;
    pen.setTransform(k, 0, 0, k, 640 - x*k, 360 - y*k); pen.drawImage(clean, 0, 0);
    if (taps > .9) { pen.save(); pen.beginPath(); pen.arc(1073, 167, 27, 0, 7); pen.clip(); pen.globalCompositeOperation = 'lighten'; pen.drawImage(image, 0, 0); pen.restore(); }
    pen.save(); pen.translate(...joint); pen.rotate(-.42*bends*(1 - taps)); pen.translate(-joint[0], -joint[1]); path(); pen.clip(); pen.globalCompositeOperation = 'darken'; pen.drawImage(image, 0, 0); pen.restore();
    map.needsUpdate = true;
  } };
}
export async function createEnemy() {
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, .1, 10), sheet = await enemySheet(), picture = new T.Mesh(new T.PlaneGeometry(16, 9), new T.MeshBasicMaterial({ map:sheet.map, color:new T.Color(1.35, 1.35, 1.35) }));
  scene.add(picture); camera.position.z = 5;
  scene.userData.look = { shade:0, bloom:.25, vignette:.2, grain:.3, warmth:0 };
  return { scene, camera, update({ time, cues }) {
    picture.visible = time < cues.strike;
    sheet.show({ bends:ease(cues.bends + .05, cues.bends + 1.5, time), reveal:ease(cues.reveal, cues.hold - .4, time), taps:ease(cues.tick - .09, cues.tick, time) });
  } };
}
