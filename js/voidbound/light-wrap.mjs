// Light from a bright picture spills a little over the edge of whoever stands before it, in every eye and in every camera. Without that a portrait looks cut out and pasted on.

const pensOf = (...sizes) => sizes.map(([width, height]) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  return pen;
});
const fill = pen => [0, 0, pen.canvas.width, pen.canvas.height];

/**
 * Makes what lays that light over a portrait. It takes the PEN of the portrait's sheet, the portrait as FACE, of which the upper SHARE is seen, and the picture BEHIND it, all of that on a layout so many units
 * WIDE. The portrait stands at LEFT and TOP, as large as SIZE, and may be MIRRORED. STRONG is how much of the light there is.
 */
export function createLightWrap() {
  let pens;
  return (pen, face, share, behind, wide, { left, top, size, mirrored, strong }) => {
    // The picture behind gets soft in two steps: in one the many points of a large screen would flicker.
    const [first, soft, small, edge] = pens ??= pensOf([224, 224], [36, 36], [22, 22], [480, 480]), high = size*share, fine = behind.width/wide, room = .10*size;
    for (const one of [first, soft, small, edge]) one.clearRect(...fill(one));
    first.drawImage(behind, (left-room)*fine, (top-room)*fine, (size+2*room)*fine, (high+2*room)*fine, ...fill(first));
    soft.drawImage(first.canvas, ...fill(soft));
    edge.save();
    if (mirrored) { edge.translate(edge.canvas.width, 0); edge.scale(-1, 1); }
    // Twice, so that the light reaches the outermost, half transparent points as well. Else they stay as a dark line around it.
    edge.drawImage(face, 0, 0, face.width, face.height*share, ...fill(edge));
    edge.restore();
    edge.drawImage(edge.canvas, 0, 0);
    // Only the edge is left, and the loose hair, when a soft copy of the portrait is taken out of it.
    small.drawImage(edge.canvas, ...fill(small));
    edge.globalCompositeOperation = 'destination-out';
    edge.drawImage(small.canvas, ...fill(edge));
    edge.globalCompositeOperation = 'source-in';
    const inner = room/(size+2*room), low = room/(high+2*room), { width, height } = soft.canvas;
    edge.drawImage(soft.canvas, inner*width, low*height, (1-2*inner)*width, (1-2*low)*height, ...fill(edge));
    edge.globalCompositeOperation = 'source-over';
    pen.save();
    pen.globalCompositeOperation = 'screen';
    pen.globalAlpha *= strong;
    pen.drawImage(edge.canvas, left, top, size, high);
    pen.restore();
  };
}
