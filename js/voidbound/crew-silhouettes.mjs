// Paths follow the original 724-unit cameras. Trace the hair separately
// from the skin and hardware so only the locks can pick up stray light.
const hana = {
  hair: `M272 425 C265 411 253 407 238 394
    Q222 383 211 355 Q189 343 179 307 C168 280 133 267 142 228
    Q137 202 154 173 C145 145 168 105 203 77
    C227 36 269 8 325 4 Q375 0 410 13
    C474 31 512 85 536 125 C553 165 560 213 552 255
    Q550 276 556 295 Q547 287 539 295`,
  body: `C541 319 530 373 502 422
    C489 445 483 460 458 461 L455 497
    Q478 508 502 545 L528 565 Q549 576 569 583
    C620 600 679 620 701 655 Q717 680 724 719
    V724 H0 V657 Q9 636 24 624
    C63 591 130 563 196 543 L208 532 L242 492
    Q248 482 270 484 Q278 457 272 425 Z`,
};

const engineer = {
  hair: `M236 470 Q205 470 200 454 L191 463 Q198 446 180 428 Q164 421 178 401
    Q147 400 155 366 Q118 343 125 312 Q107 282 141 242
    Q109 221 137 179 C94 168 83 134 108 99 Q100 49 152 21
    Q199 2 236 16 Q287 20 318 9 Q391 0 412 17 Q494 19 534 105
    Q567 144 550 181 Q579 210 568 226 Q608 241 595 278
    Q609 281 581 311 Q607 335 575 335 Q557 347 589 380 Q584 406 585 422
    Q574 439 578 464 C568 449 554 428 550 407 L531 427`,
  body: `Q525 436 487 448 L488 478 Q541 487 572 510
    L582 521 L586 533 L594 539 L596 554 L621 545 L674 556
    L685 566 L724 585 V724 H0 V619 L44 594 L56 592
    Q58 570 85 567 L97 554 L165 538 L190 540 L202 493 Z`,
};

const captain = {
  hair: `M176 470 Q141 454 147 418 Q121 397 129 369
    Q112 352 122 321 Q100 282 111 249 Q96 219 110 193
    Q105 162 121 141 Q126 103 158 79 Q170 46 208 44
    Q243 5 298 2 Q357 0 397 9 Q437 15 450 49
    Q485 20 524 62 Q556 100 546 156
    Q568 188 562 221 L566 240 Q563 267 544 257`,
  body: `Q548 288 537 351 L535 395
    Q532 439 506 461 Q495 471 482 470 L482 514
    Q524 529 524 546 L528 609 L557 615 L724 676
    V724 H0 V582 L67 569 L148 557 L159 534 Z`,
};

const pilot = {
  hair: `M198 269 Q187 245 185 214 Q175 178 195 130 L205 119 Q199 109 221 86
    Q233 55 277 34 Q297 16 348 12 Q376 2 406 8
    Q473 10 512 76 Q546 113 555 171`,
  body: `Q565 191 561 219 C562 239 580 257 575 300 L569 335
    Q569 392 550 433 Q546 452 522 460 L520 514
    Q569 536 559 580 L560 597 L621 621 L650 644
    Q671 642 724 679 V724 H0 V618 Q24 576 73 593
    Q86 574 110 577 L160 567 L191 568 Q201 551 208 525
    Q216 491 234 490 Q237 477 257 477 Q252 396 248 363
    Q201 350 198 303 Q197 288 198 269 Z`,
};

// Rasterize once at texture upload. Mip filtering then gives the same
// antialiased edge when the actor moves, turns or scales down on a phone.
// Red is solid coverage. Green limits strand recovery to the hairline.
export function silhouetteAtlas(plate, limit) {
  const portraits = plate.width === plate.height ? [hana] : [engineer, captain, pilot];
  const canvas = document.createElement('canvas');
  canvas.height = Math.min(1448, Math.floor(limit / portraits.length));
  canvas.width = canvas.height * portraits.length;
  const ctx = canvas.getContext('2d', { alpha:false });
  if (!ctx) return;
  ctx.scale(canvas.height/724,canvas.height/724);
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#f00';
  for (const { hair, body } of portraits) {
    ctx.fill(new Path2D(hair + ' ' + body));
    const locks = new Path2D(hair);
    // Fifteen nested strokes add up to 255 at the contour. The other
    // channel keeps the hard coverage of the face and clothing untouched.
    ctx.strokeStyle = 'rgb(0,17,0)';
    for (let radius=1; radius<=15; radius++) {
      ctx.lineWidth = 2*radius;
      ctx.stroke(locks);
    }
    ctx.translate(724,0);
  }
  return canvas;
}
