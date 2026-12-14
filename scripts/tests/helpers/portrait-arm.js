// The arm the picture shows for a pose: its joints, and how far the elbow is really bent. A bone
// that points at the listener looks shorter than it is, so the part of each bone that leaves the
// picture counts toward the angle between them (opera-cast.js shortens an upper arm by .32 per lift).
function armOf(rig, pose, side) {
  const turn = ([x, y], degrees) => { const r = degrees * Math.PI / 180; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; };
  const [up, fore] = pose[side];
  const shownUpper = 1 - .32 * pose[side + 'Lift'], shownFore = 1 - pose[side + 'Depth'];
  const upper = turn([rig.ELBOW[0] - rig.SHOULDER[0], rig.ELBOW[1] - rig.SHOULDER[1]], -up);
  const forearm = turn([rig.WRIST[0] - rig.ELBOW[0], rig.WRIST[1] - rig.ELBOW[1]], -fore);
  const elbow = [rig.SHOULDER[0] + upper[0] * shownUpper, rig.SHOULDER[1] + upper[1] * shownUpper];
  const wrist = [elbow[0] + forearm[0] * shownFore, elbow[1] + forearm[1] * shownFore];
  const along = (upper[0] * forearm[0] + upper[1] * forearm[1]) / (Math.hypot(...upper) * Math.hypot(...forearm));
  const forward = Math.sqrt(1 - shownUpper ** 2) * Math.sqrt(1 - shownFore ** 2);
  const bend = Math.acos(Math.min(1, Math.max(-1, shownUpper * shownFore * along + forward))) * 180 / Math.PI;
  // A point of the hand (across it, then out along the fingers) in the arm's own frame. A hanging
  // hand points down the picture, and the wrist turns the whole hand from there.
  const onHand = point => { const [x, y] = turn(point, pose[side + 'Hand'] - fore); return [wrist[0] + x, wrist[1] + y]; };
  // The left arm mirrors the right about the body's midline.
  const inPicture = ([x, y]) => (side === 'left' ? [160 - x, y] : [x, y]);
  return { elbow, wrist, bend, shownFore, onHand, inPicture };
}

module.exports = { armOf };
