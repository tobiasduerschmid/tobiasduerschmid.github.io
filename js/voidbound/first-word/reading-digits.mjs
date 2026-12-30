// The digits of the builders as the ship's screen writes them: a dot with a hand that points to one of twelve hours, as they are carved in the stone and as they stand in the glass.

/** Adds the digit HOUR with its dot AT a place to two ways: the DOTS, which are filled, and the HANDS, which are drawn with a line .24 of SIZE wide. So a page full of digits is drawn at once. */
export function addDigit(dots, hands, hour, [x, y], size) {
  const a = hour*Math.PI/6;
  dots.moveTo(x+.25*size, y);
  dots.arc(x, y, .25*size, 0, 2*Math.PI);
  hands.moveTo(x, y);
  hands.lineTo(x+.80*size*Math.sin(a), y-.80*size*Math.cos(a));
}
/** Draws the digit HOUR with its dot AT a place. SIZE is how far its hand reaches, and a little more. The colour is that of the pen. */
export function drawDigit(pen, hour, [x, y], size) {
  const a = hour*Math.PI/6;
  pen.save();
  pen.fillStyle = pen.strokeStyle;
  pen.lineWidth = .24*size;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.arc(x, y, .25*size, 0, 2*Math.PI);
  pen.fill();
  pen.beginPath();
  pen.moveTo(x, y);
  pen.lineTo(x+.80*size*Math.sin(a), y-.80*size*Math.cos(a));
  pen.stroke();
  pen.restore();
}
