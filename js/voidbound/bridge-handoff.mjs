// The opening and the playable bridge share a camera, but their windows
// have different sizes and anchors. Measure the entire projected picture,
// including the portion outside the crop, before the dialog closes.
function picture(canvas, box) {
  const anchor = getComputedStyle(canvas).objectPosition.split(' ').map(value => parseFloat(value)/100);
  const scale = Math.max(box.width/canvas.width, box.height/canvas.height);
  const width = canvas.width*scale;
  const height = canvas.height*scale;
  return {
    width, height,
    x: box.x + (box.width-width)*anchor[0],
    y: box.y + (box.height-height)*anchor[1],
  };
}

/** How high the lower edge of ELEMENT lies in the picture of 1600 by 900 on CANVAS, with y up. */
export function lowerEdge(element, canvas) {
  const { y, height } = picture(canvas,canvas.getBoundingClientRect());
  return height ? 900*(1-(element.getBoundingClientRect().bottom-y)/height) : Infinity;
}

export function bridgeHandoff(canvas, paint) {
  if (!canvas) return;
  const from = picture(canvas,canvas.getBoundingClientRect());
  return () => {
    // Move and redraw before the browser can paint an empty bridge.
    if (!paint()) return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height || !from.width || !canvas.animate) return;
    const to = picture(canvas,box);
    const frames = [from,to].map(({ x, y, width, height }) => ({
      transform: `translate(${x-box.x}px,${y-box.y}px) scale(${width/box.width},${height/box.height})`,
    }));
    // Interpolate the full picture. Resizing the drawing buffer on each
    // frame would discard the image and change the framing mid-move.
    canvas.classList.add('arriving');
    const slide = canvas.animate(frames, {duration:760, easing:'cubic-bezier(.25,.65,.26,1)', fill:'both'});
    function release() {
      canvas.classList.remove('arriving');
      window.removeEventListener('resize',release);
      slide.cancel();
    }
    window.addEventListener('resize',release);
    slide.finished.then(release,release);
    return release;
  };
}
