// Growth regions traced in the same neutral coordinates used by the rig.
// Keep gear, ears, collars, irises and the lip opening clear of fibres.
import { browContours } from './brow-contours.mjs';
import { faces } from '../../js/voidbound/crew-geometry.mjs';
import { receiverMeasurements } from '../../js/voidbound/receiver-geometry.mjs';

const regions = {
  hana:{
    wisps:[[366,383],[484,491],[512,517]],
    scalp:'M163 193 Q184 72 272 23 Q390 -24 477 72 Q549 137 551 257 L525 204 Q482 66 392 126 L330 204 L278 295 L239 238 L179 284 Z',
    length:32, bend:.01,
  },
  engineer:{
    scalp:'M130 133 Q105 44 190 28 L248 58 Q399 -45 501 89 L549 180 Q471 36 373 85 L318 167 L267 268 L212 219 L160 288 L164 166 Z',
    length:21, bend:.06,
  },
  pilot:{
    scalp:'M202 255 Q152 99 307 35 Q459 -46 532 111 Q475 19 343 79 Q274 121 268 260 Z',
    length:7, bend:.28,
    stubble:'M276 278 L311 294 L399 390 L472 391 L525 380 L554 358 Q555 463 511 453 L405 447 L308 410 Z M398 340 Q446 273 529 311 L512 310 Q465 293 398 340 Z',
  },
  captain:{
    scalp:'M142 409 L116 278 Q84 125 242 54 Q354 -37 449 44 Q514 23 538 159 Q500 64 429 63 L356 52 Q266 62 235 250 L233 322 L208 244 Q106 228 178 367 L203 421 Z',
    length:32, bend:.025,
    beard:'M226 292 L248 314 L267 396 L341 382 L404 404 Q472 384 491 411 L533 405 Q536 497 347 449 L250 417 Z M360 357 Q380 306 440 302 Q504 307 517 367 Q453 279 360 357 M422 364 L482 365 L457 395 Z',
  },
  signal:{
    scalp:'M216 192 Q156 94 219 42 L286 -4 L558 -4 Q628 37 645 172 L635 230 Q565 104 539 228 L509 204 Q470 45 375 44 Q237 52 234 177 Z',
    length:34, bend:.025,
    beard:'M313 379 Q332 427 382 417 Q493 425 517 324 L503 388 L426 451 Q326 495 313 379 M311 374 Q319 320 362 329 Q435 323 449 379 Q372 312 311 374 M349 397 L392 391 L373 414 Z',
  },
  blackout:{
    scalp:'M245 225 Q202 163 229 88 Q292 -10 400 56 Q478 81 476 174 Q407 61 337 152 L304 227 L270 221 Z',
    length:15, bend:.078,
  },
};

export function growthRegions(view) {
  const wide = view==='signal'||view==='blackout';
  const scale = view==='hana' ? 724/1254 : 1;
  const brows=browContours[view].map(path=>path.map(([x,top,bottom])=>
    [(x-(wide?752:0))*scale,top*scale,bottom*scale]));
  const column=faces[view]?.column ?? 0;
  const shot=wide && receiverMeasurements(view);
  const eyes=wide ? shot.sockets : faces[view].eyes;
  const lips=wide ? shot.mouth : faces[view].lips.flatMap((x,i,a)=>
    i%2 ? [] : [[x,a[i+1],a[i+1]]]);
  return {...regions[view],brows,eyes,lips,source:wide||view==='hana'?view:'crew',
    origin:wide?752:724*column,scale};
}
