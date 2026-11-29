/* Saved SE Gym character or default Bruin, posed at a laptop on the song's clock,
 * and a human or Prof hero's head (the saved one, else the Gym's default
 * human), neck up, for a song character to wear. With random avatars, each
 * appearance shows a new random human hero instead.
 * The saved descriptor and shared renderer remain owned by HeroAvatar.
 */
(function (root) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let rendererPromise;

  function loadRenderer(scriptUrl, templateUrl) {
    if (root.HeroAvatar) {
      if (!root.SEGymHeroTemplateUrl) root.SEGymHeroTemplateUrl = templateUrl;
      return Promise.resolve(root.HeroAvatar);
    }
    if (!rendererPromise) {
      rendererPromise = new Promise((resolve, reject) => {
        root.SEGymHeroTemplateUrl = templateUrl;
        const script = document.createElement('script');
        script.src = scriptUrl;
        script.async = true;
        function failed() {
          rendererPromise = null;
          script.remove();
          reject(new Error('The optional student avatar could not load.'));
        }
        script.onload = () => root.HeroAvatar ? resolve(root.HeroAvatar) : failed();
        script.onerror = failed;
        document.head.appendChild(script);
      });
    }
    return rendererPromise;
  }

  function props(laptopLogo) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 260 300');
    svg.setAttribute('class', 'song-student-props');
    svg.innerHTML = `
      <ellipse class="student-ground" cx="130" cy="291" rx="117" ry="9"/>
      <g class="student-arms">
        <g data-student-motion="arm-left">
          <path class="student-sleeve" d="M79 156 C65 157 56 174 51 190 C45 207 40 227 44 238 C48 251 66 255 85 251 L94 236 C79 239 66 237 65 230 C64 218 71 201 77 188 C84 174 91 162 79 156Z"/>
          <path class="student-sleeve-light" d="M70 169 C58 187 52 213 51 229 C52 238 60 243 71 245 C54 246 47 237 49 225 C51 206 58 181 70 169Z"/>
          <path class="student-sleeve-fold" d="M48 235 Q56 229 64 231"/>
        </g>
        <g data-student-motion="arm-right">
          <path class="student-sleeve" d="M181 156 C195 157 204 174 209 190 C215 207 220 227 216 238 C212 251 194 255 175 251 L166 236 C181 239 194 237 195 230 C196 218 189 201 183 188 C176 174 169 162 181 156Z"/>
          <path class="student-sleeve-light" d="M190 169 C202 187 208 213 209 229 C208 238 200 243 189 245 C206 246 213 237 211 225 C209 206 202 181 190 169Z"/>
          <path class="student-sleeve-fold" d="M212 235 Q204 229 196 231"/>
        </g>
      </g>
      <rect class="student-desk-edge" x="9" y="279" width="242" height="8" rx="4"/>
      <rect class="student-desk" x="6" y="272" width="248" height="9" rx="4.5"/>
      <ellipse class="student-contact-shadow" cx="130" cy="274" rx="85" ry="2.5"/>
      <!-- The keyboard extends away from us, behind this single metal lid.
           Its tapered silhouette, hinge and embossed mark identify the back. -->
      <path class="student-laptop-base" d="M52 263 H208 L213 271 Q213 273 209 273 H51 Q47 273 47 271Z"/>
      <path class="student-laptop-rear" d="M54 190 H206 Q213 190 212 197 L207 267 Q207 270 203 270 H57 Q53 270 53 267 L48 197 Q47 190 54 190Z"/>
      <path class="student-laptop-sheen" d="M54 193 H206 Q209 193 209 197 L207 219 C163 208 102 207 51 214 L51 197 Q51 193 54 193Z"/>
      <path class="student-laptop-top-edge" d="M54 191 H206"/>
      <path class="student-laptop-hinge" d="M91 270 H169"/>
      <g class="student-laptop-mark">
        <path d="M124 220 V239 M124 226 C124 230 138 228 138 234"/>
        <circle cx="124" cy="218" r="3"/><circle cx="124" cy="242" r="3"/><circle cx="138" cy="237" r="3"/>
      </g>`;
    if (laptopLogo) {
      const emblem = document.createElementNS(SVG_NS, 'image');
      emblem.setAttribute('class', 'student-laptop-logo');
      emblem.setAttribute('href', laptopLogo);
      emblem.setAttribute('x', '111');
      emblem.setAttribute('y', '211');
      emblem.setAttribute('width', '38');
      emblem.setAttribute('height', '38');
      svg.querySelector('.student-laptop-mark').replaceWith(emblem);
    }
    return svg;
  }

  function motionWrapper(element, name) {
    if (!element) return null;
    const group = document.createElementNS(SVG_NS, 'g');
    group.dataset.studentMotion = name;
    element.before(group);
    group.appendChild(element);
    return group;
  }

  /**
   * Two brief, unequally spaced blinks per 9.6 s cycle, from 0 (open) to 1
   * (shut). Song time is the entire state, so seeking backward restores
   * open or closed eyes too.
   */
  function blinkAt(time) {
    const phase = time % 9.6;
    const elapsed = phase - (phase >= 6.8 ? 6.8 : 2.4);
    return Math.max(0, Math.min(1, elapsed / 0.06, (0.2 - elapsed) / 0.1));
  }

  /**
   * A hero's eye layers: open eyes, lashes, closed lids, and the parts that
   * glance. Contact shading and the eye opening stay fixed; only each iris,
   * pupil, its fibers and catchlights move inside their clips.
   */
  function eyeParts(svg) {
    const kind = svg.getAttribute('data-hero-kind');
    const attribute = kind === 'bruin' ? 'data-hero-bruin-expression' : kind === 'tobias' ? 'data-hero-tobias' : 'data-hero-motion';
    const open = svg.querySelector(`[${attribute}="${kind === 'human' ? 'eye-blink' : 'eyes-open'}"]`);
    const closed = svg.querySelector(`[${attribute}="${kind === 'human' ? 'closed-eyelids' : 'eyes-closed'}"]`);
    const lashes = kind === 'human' ? svg.querySelector('[data-hero-motion="eyelash-blink"]') : null;
    const gaze = [];
    open?.querySelectorAll('g[clip-path]').forEach((clip) => {
      // Keep the renderer's direct-child CSS selectors and paint order.
      // Motion composes onto each part's saved transform instead of adding
      // a wrapper between the clip and its iris/pupil artwork.
      for (const part of clip.children) {
        if (['circle', 'ellipse', 'g'].includes(part.localName) ||
          (part.localName === 'path' && (part.getAttribute('stroke') || '').includes('--hero-eye-light'))) {
          gaze.push({ node: part, transform: part.getAttribute('transform') || '' });
        }
      }
    });
    return { open, closed, lashes, gaze };
  }

  /** Moves every gazing part by (dx, dy) hero units over its own transform. */
  function glance(gaze, dx, dy) {
    for (const { node, transform } of gaze) node.setAttribute('transform', `translate(${dx} ${dy}) ${transform}`.trim());
  }

  /** Compose outside the shared fit transforms; move pupils inside fixed clips. */
  function portraitMotion(svg) {
    root.HeroAvatar.setHeadTurn(svg, 0);
    const isBruin = svg.getAttribute('data-hero-kind') === 'bruin';
    const head = motionWrapper(svg.querySelector(isBruin ? '[data-hero-bruin-anatomy="head"]' : '[data-hero-head-assembly]'), 'head');
    const { open, closed, lashes, gaze } = eyeParts(svg);
    if (open) open.dataset.studentMotion = 'blink-open';
    if (closed) closed.dataset.studentMotion = 'blink-closed';
    for (const { node } of gaze) node.dataset.studentMotion = 'gaze';
    return (time, reduced) => {
      const nod = reduced ? 0 : Math.sin(time * 1.23) * 2.2;
      const tilt = reduced ? 0 : Math.sin(time * 0.79) * 1.2;
      if (head) {
        const pivot = isBruin ? 257 : 236;
        head.setAttribute('transform', `translate(0 ${2.4 + nod}) rotate(${tilt} 400 ${pivot}) translate(400 ${pivot}) scale(1 .975) translate(-400 -${pivot})`);
      }
      // The eyes track the student's screen.
      const across = reduced ? 0 : Math.sin(time * 0.91) * 0.7;
      root.HeroAvatar.setHeadTurn(svg, reduced ? 0 : across * 0.45);
      const down = (isBruin ? 2.3 : 1.3) + (reduced ? 0 : Math.sin(time * 0.63) * 0.3);
      glance(gaze, across, down);
      const blink = reduced ? 0 : blinkAt(time);
      if (open) open.setAttribute('opacity', String(1 - blink));
      if (closed) closed.setAttribute('opacity', String(blink));
      if (lashes) lashes.setAttribute('opacity', String(1 - blink));
    };
  }

  /** Song time drives every pose: stop the copy's own clock for good. */
  function stopOwnMotion(svg) {
    if (typeof svg.pauseAnimations === 'function') svg.pauseAnimations();
    if (svg._seGymStandaloneMotionTimer) root.clearTimeout(svg._seGymStandaloneMotionTimer);
    svg._seGymStandaloneMotionTimer = null;
    svg._seGymStandaloneMotionStopped = true;
    svg.querySelectorAll('animate, animateTransform, animateMotion, set').forEach((node) => node.remove());
  }

  /** Removes a layer, or only hides it: a kept clip or use may name an ID inside. */
  function discard(node) {
    if (node.id || node.querySelector('[id]')) node.setAttribute('display', 'none');
    else node.remove();
  }

  /**
   * Discard unselected options only after the shared renderer has resolved
   * body/head fitting, accessories, and fine tuning. Definitions stay.
   */
  function dropUnselected(svg) {
    svg.querySelectorAll('[data-hero-slot][display="none"], [data-hero-kind-layer][display="none"]').forEach((node) => {
      if (!node.closest('defs')) discard(node);
    });
  }

  /** The renderer's colour tokens, for artwork drawn outside the hero's SVG. */
  function heroTokens(svg) {
    return Array.from(svg.style).filter((name) => name.startsWith('--hero-'))
      .map((name) => [name, svg.style.getPropertyValue(name)]);
  }

  /** Gives an element these colour tokens in place of any other hero's. */
  function paintTokens(element, tokens) {
    for (const name of Array.from(element.style)) {
      if (name.startsWith('--hero-')) element.style.removeProperty(name);
    }
    for (const [name, value] of tokens) element.style.setProperty(name, value);
  }

  /** Modify only the newly mounted copy; the Gym template stays unchanged. Returns its pose. */
  function preparePortrait(svg) {
    stopOwnMotion(svg);
    svg.querySelectorAll('[data-hero-human-arms], [data-hero-slot="mascot-arms"], [data-hero-motion="barbell-lift"], [data-hero-motion="cape-rock"]').forEach((node) => node.remove());
    // Gym stage glows/rings are siblings of the figure. Cropping them to a
    // portrait produces a rectangular aura, so keep only the character here.
    Array.from(svg.children).forEach((child) => {
      if (child.getAttribute('pointer-events') === 'none' || child.getAttribute('data-hero-slot') === 'milestone-power') child.remove();
    });
    dropUnselected(svg);
    svg.setAttribute('viewBox', '210 40 380 365');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    return portraitMotion(svg);
  }

  // ------------------------------------------------------------------
  // The hero for each appearance
  // ------------------------------------------------------------------

  /** Resolves when the page is idle (or within a second), leaving frames to the song. */
  function idle() {
    return new Promise((resolve) => {
      if (root.requestIdleCallback) root.requestIdleCallback(() => resolve(), { timeout: 1000 });
      else root.setTimeout(resolve, 0);
    });
  }

  /**
   * The looks characters take on stage, a rendered portrait or head each.
   * Without renew, every appearance takes `first`. With renew (resolving to
   * another look, or null), each appearance takes a new one. Rendering a
   * look holds the page for about a tenth of a second, so the looks that
   * playback will use, and one spare, are rendered ahead, one per idle
   * period, as characters are dressed. Only an appearance that takes the
   * last ready look, after seeking back, has another rendered; while none
   * is ready, an appearance repeats the last.
   *
   * dresser(wear, appearance, appearances = 1) dresses one character at
   * once with wear(look), plans looks for its `appearances` in playback,
   * and then follows it: call the result every frame with the character's
   * current appearance, a truthy value that stays the same while it remains
   * on stage, or a falsy one while it is off (as `appearance` is, for the
   * character when dressed). As each later appearance begins, it calls
   * wear(look) with any look the character is not already wearing.
   */
  function wardrobe(first, renew) {
    const ready = [first];
    let last = null;
    let wanted = renew ? 1 : 0;
    let rendering = false;
    function render() {
      if (!renew || rendering || !wanted) return;
      rendering = true;
      wanted -= 1;
      idle().then(renew).catch(() => null).then((look) => {
        rendering = false;
        if (look) ready.push(look);
        render();
      });
    }
    function next() {
      if (ready.length) last = ready.shift();
      if (renew && !ready.length && !wanted && !rendering) wanted = 1;
      render();
      return last;
    }
    return {
      dresser(wear, appearance, appearances = 1) {
        if (renew) wanted += appearances;
        let worn = next();
        let current = appearance || null;
        wear(worn);
        return (now) => {
          if (now && now !== current) {
            const look = next();
            if (look !== worn) wear(worn = look);
          }
          current = now || null;
        };
      },
    };
  }

  // ------------------------------------------------------------------
  // A hero's head, neck up, for another song character to wear
  // ------------------------------------------------------------------

  // The default face in the Gym's own coordinates: centred on x = 400, chin
  // at y = 240.6, and 100 units wide (with the head assembly's 1.16 scale).
  // Saved head shapes and fine tuning keep their offsets from it.
  const FACE = { x: 400, chin: 240.6, width: 100 };

  /**
   * Keeps everything neck up: the head assembly (face, hair, ears, and head
   * accessories) and the neck beneath it. Body-bound accessories inside the
   * assembly (pendants, lanyards, bags, companions) leave with the body.
   * Returns false when the template has no head assembly.
   */
  function pruneToHead(svg, bodyBound) {
    const kept = [svg.querySelector('[data-hero-head-assembly]'), svg.querySelector('[data-hero-neck-base]')];
    if (!kept[0]) return false;
    const ancestors = new Set();
    for (const node of kept) for (let up = node?.parentElement; up && up !== svg; up = up.parentElement) ancestors.add(up);
    (function keepHead(parent) {
      for (const child of Array.from(parent.children)) {
        if (kept.includes(child) || child.localName === 'defs' || child.localName === 'style') continue;
        if (ancestors.has(child)) keepHead(child);
        else discard(child);
      }
    })(svg);
    svg.querySelectorAll('[data-hero-slot="accessory"]').forEach((group) => {
      if (bodyBound.includes(group.getAttribute('data-hero-option'))) discard(group);
    });
    dropUnselected(svg);
    return true;
  }

  // A paint, clip, mask, or use reference to an ID: url(#id), or "#id".
  const REFERENCE = /url\((["']?)#([^"')\s]+)\1\)|^#(\S+)$/g;

  /**
   * Removes definitions and hidden layers that nothing shown refers to, so a
   * copy carries only its own artwork. References are followed through
   * referenced definitions; style sheets and <defs> elements stay.
   */
  function dropUnreferenced(svg) {
    const byId = new Map(Array.from(svg.querySelectorAll('[id]'), (node) => [node.id, node]));
    const referenced = new Set();
    const pending = [svg, ...Array.from(svg.querySelectorAll('*')).filter((node) =>
      node.localName === 'style' || !node.closest('defs, [display="none"]'))];
    while (pending.length) {
      const node = pending.pop();
      const texts = Array.from(node.attributes, (attribute) => attribute.value);
      if (node.localName === 'style') texts.push(node.textContent);
      for (const text of texts) {
        for (const match of text.matchAll(REFERENCE)) {
          const id = match[2] || match[3];
          const target = byId.get(id);
          if (!target || referenced.has(id)) continue;
          referenced.add(id);
          pending.push(target, ...target.querySelectorAll('*'));
        }
      }
    }
    const holdsReference = (node) => Array.from(node.querySelectorAll('[id]')).some((child) => referenced.has(child.id));
    (function prune(parent, unseen) {
      for (const child of Array.from(parent.children)) {
        if (child.localName === 'style') continue;
        if (child.localName === 'defs') prune(child, true);
        else if (!unseen && child.getAttribute('display') !== 'none') prune(child, false);
        else if (referenced.has(child.id)) continue;
        else if (holdsReference(child)) prune(child, true);
        else child.remove();
      }
    })(svg, false);
  }

  /**
   * One copy's eyes. Masks split the open and closed eye layers at the
   * face's centre line, x = 400 in the head assembly's own units, so a wink
   * shuts one eye while a blink shuts both. Returns shut(left, right), each
   * 0 (open) to 1 (shut), for the eye on that side of the picture.
   */
  function eyelids(svg, { open, closed, lashes }) {
    const defs = svg.querySelector('defs');
    const scope = svg.getAttribute('data-hero-style-scope');
    const element = (name, attributes, parent) => {
      const node = document.createElementNS(SVG_NS, name);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      parent.appendChild(node);
      return node;
    };
    // Both eyes start open, until the wearer's first frame.
    const split = (name, layers, shown) => {
      const mask = element('mask', { id: `${scope}-${name}`, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 800, height: 480 }, defs);
      const halves = [0, 400].map((x) => element('rect', { x, y: 0, width: 400, height: 480, fill: '#fff', 'fill-opacity': shown }, mask));
      for (const layer of layers) {
        // A wrapper applies the mask in the assembly's units; the layer
        // keeps its own transform (the blink pivot).
        const wrapper = document.createElementNS(SVG_NS, 'g');
        wrapper.setAttribute('mask', `url(#${mask.id})`);
        layer.before(wrapper);
        wrapper.appendChild(layer);
        layer.setAttribute('opacity', '1');
      }
      return halves;
    };
    const opened = split('eyes-open', [open, lashes].filter(Boolean), 1);
    const shut = split('eyes-shut', [closed].filter(Boolean), 0);
    return (left, right) => {
      [left, right].forEach((amount, side) => {
        opened[side].setAttribute('fill-opacity', String(1 - amount));
        shut[side].setAttribute('fill-opacity', String(amount));
      });
    };
  }

  /**
   * A copy's brows or mouth: a customizable hero's chosen option in its
   * slot, or the feature the Prof's fixed portrait tags with data-hero-tobias.
   */
  function faceFeature(svg, slot, tobias) {
    return svg.getAttribute('data-hero-kind') === 'tobias'
      ? svg.querySelector(`[data-hero-tobias="${tobias}"]`)
      : svg.querySelector(`[data-hero-slot="${slot}"]:not([display="none"])`);
  }

  /**
   * Splits a copy's brows into a group per side of the face's centre line,
   * so each can move on its own: every brow part starts on its own side.
   * Returns [left, right] in the picture, or null without brows.
   */
  function browSides(svg) {
    const slot = faceFeature(svg, 'eyebrow', 'brows');
    if (!slot) return null;
    const sides = [0, 1].map(() => document.createElementNS(SVG_NS, 'g'));
    for (const part of Array.from(slot.children)) {
      const start = parseFloat((part.getAttribute('d') || '').replace(/^\s*M\s*/i, ''));
      if (!Number.isNaN(start)) sides[start < FACE.x ? 0 : 1].appendChild(part);
    }
    slot.append(...sides);
    return sides;
  }

  /**
   * A copy's mouth in a wrapper that can draw it in to a small pucker about
   * its own centre (measured once it is on screen). Returns pucker(amount),
   * 0 (as drawn) to 1, or null without a mouth.
   */
  function mouthPucker(svg) {
    const mouth = faceFeature(svg, 'mouth-style', 'mouth');
    if (!mouth) return null;
    const wrapper = document.createElementNS(SVG_NS, 'g');
    mouth.before(wrapper);
    wrapper.appendChild(mouth);
    let centre = null;
    return (amount) => {
      if (!centre) {
        if (!amount) return;
        const box = wrapper.getBBox();
        if (!box.width) return;
        centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }
      const { x, y } = centre;
      wrapper.setAttribute('transform', `translate(${x} ${y}) scale(${(1 - 0.6 * amount).toFixed(3)} ${(1 - 0.35 * amount).toFixed(3)}) translate(${-x} ${-y})`);
    };
  }

  /** Tapered lip surfaces share one seam, so the lips stay joined as they move. */
  /**
   * Closed lips from their landmarks. rounding 0 keeps each half an S-curve
   * that leaves the corners level; rounding 1 turns the seam and both lip
   * outlines into one smooth crescent whose corners rise into the cheeks,
   * as a smiling mouth does (the control point a third of the way toward
   * the centre makes each half a parabola).
   */
  function closedLipPaths([width, left, centre, right, upper, lower], rounding = 0) {
    const p = (x, y) => `${(x * width).toFixed(3)} ${y.toFixed(3)}`;
    const toward = (corner, middle, share = 2 / 3) => corner + (middle - corner) * share * rounding;
    const [leftSeam, rightSeam] = [toward(left, centre), toward(right, centre)];
    const across = `M${p(-1, left)} C${p(-0.65, leftSeam)} ${p(-0.35, centre)} ${p(0, centre)} C${p(0.35, centre)} ${p(0.65, rightSeam)} ${p(1, right)}`;
    const back = `C${p(0.65, rightSeam)} ${p(0.35, centre)} ${p(0, centre)} C${p(-0.35, centre)} ${p(-0.65, leftSeam)} ${p(-1, left)} Z`;
    return {
      shadow: `M${p(-0.58, centre + lower + 0.04)} C${p(-0.3, centre + lower + 0.1)} ${p(0.3, centre + lower + 0.1)} ${p(0.58, centre + lower + 0.04)} C${p(0.3, centre + lower + 0.15)} ${p(-0.3, centre + lower + 0.15)} ${p(-0.58, centre + lower + 0.04)} Z`,
      upper: `M${p(-1, left)} C${p(-0.68, toward(left - 0.01, centre - upper, 0.6))} ${p(-0.42, centre - upper)} ${p(-0.18, centre - upper * 0.9)} C${p(-0.08, centre - upper * 0.8)} ${p(-0.07, centre - upper * 0.25)} ${p(0, centre - upper * 0.2)} C${p(0.07, centre - upper * 0.25)} ${p(0.08, centre - upper * 0.8)} ${p(0.18, centre - upper * 0.9)} C${p(0.42, centre - upper)} ${p(0.68, toward(right - 0.01, centre - upper, 0.6))} ${p(1, right)} ${back}`,
      lower: `${across} C${p(0.68, toward(right + 0.045, centre + lower, 0.6))} ${p(0.42, centre + lower)} ${p(0, centre + lower)} C${p(-0.42, centre + lower)} ${p(-0.68, toward(left + 0.045, centre + lower, 0.6))} ${p(-1, left)} Z`,
      reflection: `M${p(-0.42, centre + lower * 0.58)} C${p(-0.18, centre + lower * 0.69)} ${p(0.18, centre + lower * 0.69)} ${p(0.42, centre + lower * 0.58)} C${p(0.18, centre + lower * 0.91)} ${p(-0.18, centre + lower * 0.91)} ${p(-0.42, centre + lower * 0.58)} Z`,
      edge: `M${p(-0.38, centre + lower * 0.86)} Q${p(0, centre + lower * 1.12)} ${p(0.38, centre + lower * 0.86)}`,
      seam: `${across} C${p(0.65, rightSeam + 0.015)} ${p(0.35, centre + 0.045)} ${p(0, centre + 0.04)} C${p(-0.35, centre + 0.045)} ${p(-0.65, leftSeam + 0.015)} ${p(-1, left)} Z`,
    };
  }

  /** Fit one fixed beard opening around the hero's original mouth. */
  function beardMouthOpening(svg, mouth) {
    const beard = faceFeature(svg, 'facial-hair');
    if (!beard?.getAttribute('data-hero-option')?.includes('beard')) return null;
    const silhouette = beard.querySelector(':scope > path');
    if (!silhouette) return null;
    const mask = document.createElementNS(SVG_NS, 'mask');
    mask.id = `${svg.getAttribute('data-hero-style-scope')}-expression-beard`;
    for (const [key, value] of Object.entries({ maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 800, height: 480 })) mask.setAttribute(key, value);
    // Contain every shading layer in the same outer outline; individual
    // hair locks must not leave small spikes along the cheek boundary.
    const background = document.createElementNS(SVG_NS, 'path');
    for (const [key, value] of Object.entries({ d: silhouette.getAttribute('d'), transform: silhouette.getAttribute('transform') || '', fill: '#fff', stroke: 'none' })) background.setAttribute(key, value);
    const opening = document.createElementNS(SVG_NS, 'path');
    opening.setAttribute('fill', '#000');
    mask.append(background, opening);
    svg.querySelector('defs').appendChild(mask);
    const mustache = beard.querySelector('[data-hero-mustache]');
    const wrapper = document.createElementNS(SVG_NS, 'g');
    wrapper.setAttribute('mask', `url(#${mask.id})`);
    // Preserve the mustache's original shape and placement. Only the beard
    // underneath needs clearance for the mouth's range of expressions.
    wrapper.append(...Array.from(beard.children).filter((part) => part !== mustache));
    beard.prepend(wrapper);
    let fitted = false;
    return ({x, y, scale}) => {
      if (fitted) return;
      const mouthMatrix = mouth.getCTM();
      const beardMatrix = wrapper.getCTM();
      if (!mouthMatrix || !beardMatrix) return;
      const p = (dx, dy) => `${(x + dx * scale).toFixed(3)} ${(y + dy * scale).toFixed(3)}`;
      // This rounded opening accommodates the original smile and the
      // closed-mouth reactions. Fit it once, before any expression is
      // painted, so changing mood never reshapes or fades the facial hair.
      // Close above the beard, with continuous cheek curves, so the top
      // edge of the mask cannot leave triangular slivers beside the mouth.
      opening.setAttribute('d', `M${p(-2.8, -3)} C${p(-2.6, -2.4)} ${p(-2.2, -1.55)} ${p(-1.9, -.9)} C${p(-1.6, -.25)} ${p(-1.5, .3)} ${p(-.88, .6)} C${p(-.5, .72)} ${p(.5, .72)} ${p(.88, .6)} C${p(1.5, .3)} ${p(1.6, -.25)} ${p(1.9, -.9)} C${p(2.2, -1.55)} ${p(2.6, -2.4)} ${p(2.8, -3)} Z`);
      opening.transform.baseVal.initialize(svg.createSVGTransformFromMatrix(beardMatrix.inverse().multiply(mouthMatrix)));
      fitted = true;
    };
  }

  /** Closed-mouth reactions, fitted to the hero's own mouth when on screen. */
  function expressionMouth(svg, conversational) {
    const mouth = faceFeature(svg, 'mouth-style', 'mouth');
    if (!mouth) return null;
    const singingLayer = svg.querySelector('.song-hero-singing-mouth');
    // Width, left/centre/right seam heights, upper/lower lip fullness.
    // Reactions move the corners subtly instead of bending the whole mouth
    // into a wavy stroke. Every layer morphs from these same landmarks.
    const shapes = {
      neutral: [1, 0, .14, 0, .11, .17],
      thoughtful: [.86, 0, .015, 0, .09, .15],
      puzzled: [1.12, .065, -.015, -.075, .15, .23],
      worried: [.88, .1, -.065, .1, .1, .14],
    };
    const reaction = document.createElementNS(SVG_NS, 'g');
    reaction.setAttribute('class', 'song-hero-expression-mouth');
    reaction.setAttribute('display', 'none');
    const paths = Object.fromEntries(['shadow', 'upper', 'lower', 'reflection', 'seam', 'edge'].map((part) => {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('class', `song-hero-expression-${part}`);
      reaction.appendChild(path);
      return [part, path];
    }));
    // Speech opens the same pair of lips from their seam. Keep the corners
    // attached as the lower lip follows the jaw, including between syllables.
    const cavity = conversational ? document.createElementNS(SVG_NS, 'g') : null;
    let inside, teeth, aperture;
    if (cavity) {
      cavity.setAttribute('class', 'song-hero-singing-mouth');
      inside = document.createElementNS(SVG_NS, 'path');
      teeth = document.createElementNS(SVG_NS, 'path');
      inside.setAttribute('fill', 'var(--hero-mouth-fill, #48262a)');
      teeth.setAttribute('fill', '#d9c7bd');
      const clip = document.createElementNS(SVG_NS, 'clipPath');
      clip.id = `${svg.getAttribute('data-hero-style-scope')}-speech-aperture`;
      aperture = document.createElementNS(SVG_NS, 'path');
      clip.appendChild(aperture);
      svg.querySelector('defs').appendChild(clip);
      teeth.setAttribute('clip-path', `url(#${clip.id})`);
      cavity.append(inside, teeth);
      reaction.insertBefore(cavity, paths.lower);
    }
    // Reuse the selected hero mouth's own shaded materials and private
    // gradient IDs. Fixed portraits without those paints use skin-relative
    // lip colours instead.
    paths.upper.setAttribute('fill', mouth.querySelector('path[fill*="human-upper-lip"]')?.getAttribute('fill') || 'var(--hero-lip-shadow, #8f3232)');
    paths.lower.setAttribute('fill', mouth.querySelector('path[fill*="lip-volume"]')?.getAttribute('fill') || 'var(--hero-lip-fill, #b44a4a)');
    mouth.after(reaction);
    const fitBeard = beardMouthOpening(svg, mouth);
    let fit;
    let active = false;
    let painted;
    return (expression, from, blend, singing, emotion) => {
      const state = [expression, from, blend, singing, emotion?.smile, emotion?.frown, emotion?.misery, emotion?.happy].join('|');
      if (state === painted) return;
      const end = shapes[expression] ? expression : 'neutral';
      const start = shapes[from] ? from : 'neutral';
      const weight = emotion ? 1 : Number(start !== 'neutral') * (1 - blend) + Number(end !== 'neutral') * blend;
      reaction.setAttribute('display', weight && (conversational || !singing) ? 'inline' : 'none');
      // Mood must not mute a sung word. The singing mouth receives the
      // same emotion; the closed reaction is only used between syllables.
      singingLayer?.setAttribute('opacity', '1');
      if (!fit && (weight || fitBeard)) {
        // Shadows and cheek tucks extend beyond the conversational lip seam.
        const seam = conversational && mouth.querySelector(':scope > [data-hero-mouth-seam]')?.getBBox();
        const box = seam?.width ? seam : mouth.getBBox();
        if (!box.width) return;
        fit = {
          x: box.x + box.width / 2,
          y: box.y + box.height * (seam?.width ? .18 : .4),
          scale: box.width * (seam?.width ? .40 : .36),
        };
        // Mouth fitting can lift or scale the selected style to clear a
        // beard or the chin. Its replacement must inherit that fit too.
        reaction.setAttribute('transform', `${mouth.getAttribute('transform') || ''} translate(${fit.x} ${fit.y}) scale(${fit.scale})`.trim());
      }
      fitBeard?.(fit);
      painted = state;
      if (!weight) {
        if (active && !singing) mouth.setAttribute('opacity', '1');
        active = false;
        return;
      }
      active = true;
      mouth.setAttribute('opacity', singing ? '0' : String(1 - weight));
      reaction.setAttribute('opacity', String(weight));
      let landmarks = shapes[start].map((value, i) => value + (shapes[end][i] - value) * blend);
      // A stage portrait's smile curves the whole lip line; song mouths keep their level corners.
      let rounding = 0;
      if (emotion) {
        const { smile, frown, misery, happy } = emotion;
        const joy = Math.max(0, smile), sad = Math.max(0, -smile);
        const lift = conversational ? .06 + .13 * happy : .07;
        const corner = 0.18 * sad + 0.07 * frown + 0.12 * misery - lift * joy;
        landmarks = [0.96 + 0.14 * joy - 0.08 * misery, corner,
          (conversational ? .10 : .13) * joy - 0.07 * sad - 0.06 * misery, corner - 0.035 * happy * joy,
          0.11 - 0.045 * frown, 0.17 - 0.06 * frown];
        if (conversational) rounding = Math.min(1, joy);
      }
      const geometry = closedLipPaths(landmarks, rounding);
      if (cavity) {
        const [width, left, centre, right, upper, lower] = landmarks;
        const jaw = singing * .43;
        const lowered = closedLipPaths([width, left, centre + jaw, right, upper, lower], rounding);
        for (const part of ['lower', 'reflection', 'edge', 'shadow']) geometry[part] = lowered[part];
        cavity.setAttribute('display', jaw > .005 ? 'inline' : 'none');
        const bottom = centre + jaw;
        const bend = (corner, middle) => corner + (middle - corner) * (2 / 3) * rounding;
        const upperCurve = `M ${-width} ${left} C ${-.65 * width} ${bend(left, centre)} ${-.35 * width} ${centre} 0 ${centre} C ${.35 * width} ${centre} ${.65 * width} ${bend(right, centre)} ${width} ${right}`;
        const gap = `${upperCurve} C ${.65 * width} ${bend(right, bottom)} ${.35 * width} ${bottom} 0 ${bottom} C ${-.35 * width} ${bottom} ${-.65 * width} ${bend(left, bottom)} ${-width} ${left} Z`;
        inside.setAttribute('d', gap);
        aperture.setAttribute('d', gap);
        const visibleTeeth = Math.max(0, jaw - .17);
        teeth.setAttribute('opacity', Math.min(1, visibleTeeth / .09).toFixed(3));
        const toothEdge = centre + visibleTeeth * .27;
        teeth.setAttribute('d', `M ${-.59 * width} ${centre - .28} Q 0 ${centre - .34} ${.59 * width} ${centre - .28} L ${.51 * width} ${toothEdge - .055} Q 0 ${toothEdge + .055} ${-.51 * width} ${toothEdge - .055} Z`);
      }
      for (const [part, d] of Object.entries(geometry)) paths[part].setAttribute('d', d);
    };
  }

  /**
   * A copy's mouth that can open to sing: an open mouth drawn over the
   * hero's own, as wide as it and centred on it (measured once it is on
   * screen), with a dark inside, the upper teeth, and the tongue, its lips
   * in the hero's lip colour. Returns sing(amount), 0 (the hero's own mouth)
   * to 1 (wide open), or null without a mouth.
   */
  let singingMouths = 0;

  function singingMouth(svg) {
    const mouth = faceFeature(svg, 'mouth-style', 'mouth');
    if (!mouth) return null;
    const open = document.createElementNS(SVG_NS, 'g');
    open.setAttribute('class', 'song-hero-singing-mouth');
    mouth.after(open);
    const part = (fill, parent = open) => {
      const node = document.createElementNS(SVG_NS, 'path');
      node.setAttribute('fill', fill);
      parent.appendChild(node);
      return node;
    };
    const lips = part('var(--hero-lip-fill, #b65c4e)');
    const inside = part('#3a1014');
    // The teeth and tongue stay inside the open mouth, never on the lips.
    const clip = document.createElementNS(SVG_NS, 'clipPath');
    clip.id = `song-singing-mouth-${++singingMouths}`;
    const opening = part('#000', clip);
    open.appendChild(clip);
    const within = document.createElementNS(SVG_NS, 'g');
    within.setAttribute('clip-path', `url(#${clip.id})`);
    open.appendChild(within);
    const teeth = part('#fbf6ee', within);
    const tongue = part('#cc5a64', within);
    // A mouth may declare where it opens and how wide ("x y halfWidth"):
    // the Prof's portrait does, since its broad smile is wider than a
    // singing mouth. Otherwise the open mouth is measured from the drawn one.
    const declared = mouth.getAttribute('data-hero-singing-mouth')?.split(/\s+/).map(Number);
    let box = declared?.length === 3 && declared.every(Number.isFinite) ? { x: declared[0], y: declared[1], w: declared[2] } : null;
    return (amount, emotion) => {
      if (!box) {
        if (!amount) return;
        const measured = mouth.getBBox();
        if (!measured.width) return;
        box = { x: measured.x + measured.width / 2, y: measured.y + measured.height * 0.42, w: measured.width / 2 };
      }
      const shown = amount > 0.08;
      mouth.setAttribute('opacity', shown ? '0' : '1');
      open.setAttribute('display', shown ? 'inline' : 'none');
      if (!shown) return;
      const { x, y, w } = box;
      open.setAttribute('transform', mouth.getAttribute('transform') || '');
      const smile = emotion?.smile || 0;
      const round = emotion?.round || 0;
      const corner = w * (-(0.12 + 0.06 * (emotion?.happy || 0)) * smile + 0.08 * (emotion?.misery || 0));
      const hw = w * (0.82 + 0.06 * Math.max(0, smile)) * (1 - 0.3 * round);
      const depth = w * 0.95 * amount;
      const f = (n) => n.toFixed(2);
      const lens = (inset, top, bottom) => `M${f(x - hw + inset)} ${f(y + corner)} C${f(x - hw * 0.5)} ${f(y - top)} ${f(x + hw * 0.5)} ${f(y - top)} ${f(x + hw - inset)} ${f(y + corner)} C${f(x + hw * 0.62)} ${f(y + bottom)} ${f(x - hw * 0.62)} ${f(y + bottom)} ${f(x - hw + inset)} ${f(y + corner)} Z`;
      lips.setAttribute('d', lens(-1.4, depth * 0.24 + 3, depth + 3.4));
      inside.setAttribute('d', lens(0.6, depth * 0.18, depth));
      opening.setAttribute('d', inside.getAttribute('d'));
      teeth.setAttribute('d', `M${f(x - hw * 0.66)} ${f(y - depth * 0.08)} C${f(x - hw * 0.3)} ${f(y - depth * 0.2)} ${f(x + hw * 0.3)} ${f(y - depth * 0.2)} ${f(x + hw * 0.66)} ${f(y - depth * 0.08)} L${f(x + hw * 0.6)} ${f(y + Math.min(4.6, depth * 0.3))} L${f(x - hw * 0.6)} ${f(y + Math.min(4.6, depth * 0.3))} Z`);
      tongue.setAttribute('d', `M${f(x - hw * 0.56)} ${f(y + depth * 0.8)} C${f(x - hw * 0.4)} ${f(y + depth * 0.42)} ${f(x + hw * 0.4)} ${f(y + depth * 0.42)} ${f(x + hw * 0.56)} ${f(y + depth * 0.8)} Z`);
    };
  }

  /**
   * The worn head's motion at song time: it blinks by itself (not under
   * reduced motion), look −1 … 1 glances to the picture's left … right,
   * down 0–1 looks down, wink 0–1 shuts the character's left eye (the
   * picture's right), its brow dipping, brow 0–1 raises the other brow,
   * frown 0–1 knits both brows down and in, hush 0–1 purses the lips, and
   * sing 0–1 opens the mouth. expression can replace the smile with a
   * 'thoughtful', 'puzzled', or 'worried' closed mouth; 'neutral' restores it.
   * expressionFrom and expressionMix (0–1) morph between reactions on the
   * song clock, including when seeking backward.
   * Supplying numeric smile (−1…1) instead uses continuous cast expressions:
   * misery lifts the inner brows and droops the lids, wide/happy shape the
   * eyes, and round narrows a sung vowel. Omit smile to keep named reactions.
   */
  function wornMotion(svg, conversational = false) {
    root.HeroAvatar.setHeadTurn(svg, 0);
    const eyes = eyeParts(svg);
    const shut = eyelids(svg, eyes);
    const brows = browSides(svg);
    const pucker = mouthPucker(svg);
    const singing = conversational ? null : singingMouth(svg);
    const expression = expressionMouth(svg, conversational);
    // Each selected brow is fitted differently. Measure its own centre,
    // preserving the hero renderer's outer fit transform.
    const browPivots = [];
    const eyeLayers = [eyes.open, eyes.lashes].filter(Boolean).map((layer) => {
      const wrapper = document.createElementNS(SVG_NS, 'g');
      layer.before(wrapper);
      wrapper.appendChild(layer);
      return { wrapper, pivot: null };
    });
    let drawn = '';
    return (time, { turn = 0, look = 0, down = 0, wink = 0, brow = 0, browBias = 0, frown = 0, hush = 0, sing = 0, smile = null, misery = 0, wide = 0, happy = 0, round = 0, expression: mood = 'neutral', expressionFrom = mood, expressionMix = 1 } = {}, reduced = false) => {
      root.HeroAvatar.setHeadTurn(svg, reduced ? 0 : turn + look * 0.45);
      const blink = reduced ? 0 : blinkAt(time);
      const blend = reduced ? 1 : Math.max(0, Math.min(1, expressionMix));
      const state = `${look}|${down}|${blink}|${wink}|${brow}|${browBias}|${frown}|${hush}|${sing}|${mood}|${expressionFrom}|${blend}|${smile}|${misery}|${wide}|${happy}|${round}`;
      if (state === drawn) return;
      drawn = state;
      glance(eyes.gaze, look * 2.8, down * 2.4);
      shut(blink, Math.max(blink, wink));
      const emotion = smile === null ? null : { smile, misery, frown, happy: conversational ? happy : 0, round };
      brows?.forEach((node, i) => {
        if (!browPivots[i]) {
          const box = node.getBBox();
          if (!box.width) return;
          browPivots[i] = [box.x + box.width / 2, box.y + box.height / 2];
        }
        const [x, y] = browPivots[i];
        // Anger lowers the inner ends; misery raises them. SVG's positive
        // rotation is clockwise, so the picture's left brow turns positive.
        const angle = (i ? -1 : 1) * ((emotion ? 20 : 13) * frown - 15 * misery);
        const raised = emotion ? brow + (i ? -browBias : browBias) : (i === 0 ? brow : 0);
        const lift = -6 * raised + (emotion ? 4 : 2.4) * frown - 2 * misery + (i ? 2 * wink : 0);
        const inward = emotion ? (i ? -1 : 1) * 1.2 * frown : 0;
        node.setAttribute('transform', `translate(${inward.toFixed(2)} ${lift.toFixed(2)}) rotate(${angle.toFixed(2)} ${x} ${y})`);
      });
      for (const eye of eyeLayers) {
        if (!eye.pivot) {
          const box = eye.wrapper.getBBox();
          if (!box.width) continue;
          eye.pivot = [box.x + box.width / 2, box.y + box.height / 2];
        }
        const [x, y] = eye.pivot;
        const height = 1 + 0.12 * wide - 0.08 * happy - 0.1 * frown - 0.2 * misery;
        eye.wrapper.setAttribute('transform', `translate(${x} ${y + 0.8 * misery}) scale(1 ${height.toFixed(3)}) translate(${-x} ${-y})`);
      }
      pucker?.(hush);
      singing?.(sing, emotion);
      expression?.(mood, expressionFrom, blend, conversational ? sing : sing > 0.08, emotion);
    };
  }

  /**
   * A hero's head as a source for wearers. wear(layers, face) adds private
   * copies (their own IDs) whose default face is centred on face.x with its
   * chin at face.chin, face.width wide, in the wearer's units: the neck in
   * layers.underCollar, beneath the wearer's collar, and the face with its
   * hair, beard, and head accessories in layers.overCollar, so a beard or
   * long hair falls over the collar. The Prof's fixed portrait paints its
   * own neck as part of the face (and has no beard or long hair), so all of
   * it goes under the collar. wear returns the eyes' motion; tokens are the
   * hero's colour tokens, for the wearer's own skin (hands) to match, and
   * paint(element) gives an element those tokens in place of another hero's.
   */
  function wearableHead(avatar, master) {
    const ownNeck = master.getAttribute('data-hero-kind') === 'tobias';
    const neck = ownNeck ? null : master.cloneNode(true);
    if (neck) {
      neck.querySelector('[data-hero-head-assembly]').remove();
      neck.dataset.testid = 'song-hero-neck';
      master.querySelector('[data-hero-neck-base]')?.remove();
      dropUnreferenced(neck);
    }
    master.dataset.testid = 'song-hero-head';
    dropUnreferenced(master);
    const box = master.viewBox.baseVal;
    return {
      kind: master.getAttribute('data-hero-kind'),
      tokens: heroTokens(master),
      paint(element) { paintTokens(element, this.tokens); },
      wear({ underCollar, overCollar }, { x, chin, width }) {
        const scale = width / FACE.width;
        const placed = (layer) => {
          const copy = avatar.cloneSvg(layer, 'song-head');
          copy.setAttribute('x', String(x + (box.x - FACE.x) * scale));
          copy.setAttribute('y', String(chin + (box.y - FACE.chin) * scale));
          copy.setAttribute('width', String(box.width * scale));
          copy.setAttribute('height', String(box.height * scale));
          return copy;
        };
        const face = placed(master);
        const motion = wornMotion(face, Boolean(overCollar.closest('[data-stage-portrait]')));
        if (neck) underCollar.appendChild(placed(neck));
        (ownNeck ? underCollar : overCollar).appendChild(face);
        return motion;
      },
    };
  }

  /** Mount where the renderer can measure its SVG. Dispose immediately on scene changes. */
  async function renderOffScreen(mount, dress, signal) {
    if (signal?.aborted) return null;
    const host = document.createElement('div');
    host.className = 'song-student-source';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
    const remove = () => host.remove();
    signal?.addEventListener('abort', remove, { once: true });
    try {
      const svg = await mount(host);
      return svg && !signal?.aborted ? dress(svg) : null;
    } finally {
      signal?.removeEventListener('abort', remove);
      remove();
    }
  }

  /** Mounts a fresh copy of the renderer's artwork in host, dressed as state. */
  async function mountHero(avatar, host, variant, state) {
    const svg = await avatar.createSvg(variant);
    if (!svg) return null;
    host.appendChild(svg);
    avatar.applyToSvg(svg, state);
    return svg;
  }

  /** Renders a hero, dressed as state, pruned to a head a character can wear; or null. */
  function renderHead(avatar, state, signal) {
    return renderOffScreen((host) => mountHero(avatar, host, 'song-head', state), (master) => {
      stopOwnMotion(master);
      if (!pruneToHead(master, avatar.ACCESSORY_COMPATIBILITY.bodyBoundAccessories)) return null;
      // Scope-wide renderer updates must never re-dress the pruned head.
      master.removeAttribute('data-gym-hero-svg');
      master.classList.add('song-hero-head');
      return wearableHead(avatar, master);
    }, signal);
  }

  /** Prepare one authored Gym head for OperaCast, without mounting a laptop or using a saved avatar. */
  async function createCastHead({ avatarScript, avatarTemplate }, style, signal) {
    const avatar = await loadRenderer(avatarScript, avatarTemplate);
    if (signal?.aborted) return null;
    return renderHead(avatar, style(avatar), signal);
  }

  /**
   * The student at a laptop for every scheduled cameo: one portrait of the
   * saved hero (or the default Bruin), or with randomAvatar a new random
   * human hero for each cameo. Never saves.
   */
  function create(parent, stage, { laptopLogo, randomAvatar = false } = {}) {
    const node = document.createElement('div');
    node.className = 'song-student-avatar is-laptop-only';
    node.dataset.testid = 'song-student-avatar';
    node.dataset.avatarState = 'fallback';
    node.setAttribute('aria-hidden', 'true');
    node.hidden = true;
    const portrait = document.createElement('div');
    portrait.className = 'song-student-portrait';
    node.append(portrait, props(laptopLogo));
    parent.appendChild(node);
    const cameos = [];
    let disposed = false;
    let lastTime = 0;
    const artwork = new AbortController();
    let dressPortrait;
    let posePortrait;
    const reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');
    const leftArm = node.querySelector('[data-student-motion="arm-left"]');
    const rightArm = node.querySelector('[data-student-motion="arm-right"]');

    const cueAt = (time) => cameos.find(({ from, to }) => time >= from && time < to);

    function draw(time) {
      lastTime = time;
      const cue = cueAt(time);
      node.hidden = !cue;
      // Each cue fades in from nothing, so each is an appearance of its own.
      if (dressPortrait) dressPortrait(cue);
      if (!cue) return;
      // A cue may glide to a second placement: move = { at, duration, x, y, scale }.
      let { x, y, scale } = cue;
      if (cue.move) {
        const u = Math.min(1, Math.max(0, (time - cue.move.at) / cue.move.duration));
        const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        x += (cue.move.x - x) * e;
        y += (cue.move.y - y) * e;
        scale += (cue.move.scale - scale) * e;
      }
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      node.style.transform = `scale(${scale})`;
      node.style.opacity = String(Math.min(1, (time - cue.from) / 0.35, (cue.to - time) / 0.35));
      const localTime = time - cue.from;
      const reduced = reducedMotion.matches;
      if (posePortrait) posePortrait(localTime, reduced);
      // Small alternating shoulder/forearm motions imply typing behind the
      // lid. The arm attachment points stay fixed and no hand crosses it.
      const typing = reduced ? 0 : Math.sin(localTime * 8.2) * 1.2 + Math.sin(localTime * 3.3) * 0.6;
      leftArm.setAttribute('transform', `rotate(${typing} 80 160)`);
      rightArm.setAttribute('transform', `rotate(${-typing * 0.8} 180 160)`);
    }

    // Share one validated, read-only snapshot with other characters in this scene.
    // Export stages omit these URLs and never read personal browser data.
    const { avatarScript, avatarTemplate } = stage.dataset;
    const savedAvatar = avatarScript && avatarTemplate
      ? loadRenderer(avatarScript, avatarTemplate)
        .then((avatar) => avatar ? { avatar, saved: avatar.loadAvatar() } : null)
        .catch(() => null)
      : Promise.resolve(null);
    // The hero's colours for characters who borrow them: the saved hero's,
    // or with randomAvatar one random hero's for this scene.
    const heroAppearance = savedAvatar.then((result) => {
      const hero = result && (randomAvatar ? result.avatar.randomAvatar() : result.saved);
      if (!hero) return null;
      const { avatar } = result;
      const { skin, hairColor: hair } = hero.appearance;
      const tones = avatar.avatarContrastTokens(skin, hair);
      const darkInk = '#1b1640';
      const lightInk = '#ffffff';
      const ink = avatar.contrastRatio(skin, darkInk) >= avatar.contrastRatio(skin, lightInk) ? darkInk : lightInk;
      const suit = hero.outfit?.suit;
      return {
        kind: hero.kind, skin, ink, glint: ink === darkInk ? lightInk : darkInk,
        // The outfit's main colour, for a character dressed as the hero.
        suit: /^#[0-9a-f]{6}$/i.test(suit || '') ? suit : null,
        skinShadow: tones.skinShadow, skinHighlight: tones.skinHighlightSoft,
        skinIsDark: avatar.contrastRatio(skin, lightInk) >= 4.5,
        hair, hairIsDark: avatar.contrastRatio(hair, lightInk) >= 3,
      };
    });

    function renderPortrait(avatar) {
      return renderOffScreen(async (host) => {
        if (randomAvatar) return mountHero(avatar, host, 'song-student', avatar.randomAvatar());
        const mounted = await avatar.mountSavedAvatar(host, { variant: 'song-student', fallbackKind: 'bruin' });
        return mounted ? host.querySelector('svg') : null;
      }, (svg) => ({ svg, pose: preparePortrait(svg) }), artwork.signal);
    }

    function wearPortrait({ svg, pose }) {
      portrait.replaceChildren(svg);
      paintTokens(node, heroTokens(svg));
      node.dataset.heroKind = svg.getAttribute('data-hero-kind');
      node.classList.remove('is-laptop-only');
      posePortrait = pose;
    }

    async function hydrate() {
      try {
        const result = await savedAvatar;
        if (disposed || !result) return;
        const { avatar, saved } = result;
        const first = await renderPortrait(avatar);
        if (!first) return;
        const renew = randomAvatar ? () => renderPortrait(avatar) : null;
        dressPortrait = wardrobe(first, renew).dresser(wearPortrait, cueAt(lastTime), cameos.length);
        node.dataset.avatarState = randomAvatar ? 'random' : saved ? 'saved' : 'default';
        draw(lastTime);
      } catch (_) {
        // Personalization is optional; the laptop and the song remain usable.
      }
    }

    // The heads song characters wear, rendered from the first request: the
    // saved human or Prof hero's, else (no saved hero, or the Bruin) the SE
    // Gym's default human hero's, which is never saved; with randomAvatar, a
    // new random human hero's for each appearance. It resolves to a wardrobe
    // (see wardrobe()), or to null on export stages, which never load the
    // renderer, or if the renderer fails.
    let heads;
    function heroHead() {
      if (!heads) {
        heads = savedAvatar.then(async (result) => {
          if (disposed || !result) return null;
          const { avatar, saved } = result;
          const state = () => {
            if (randomAvatar) return avatar.randomAvatar();
            return saved && ['human', 'tobias'].includes(saved.kind) ? saved : JSON.parse(JSON.stringify(avatar.DEFAULTS));
          };
          const render = () => renderHead(avatar, state(), artwork.signal);
          const first = await render();
          return first && wardrobe(first, randomAvatar ? render : null);
        }).catch(() => null);
      }
      return heads;
    }

    /**
     * A head for one cast member that keeps a single look all song, in every
     * appearance: style(HeroAvatar) returns the hero state to draw (say, a
     * random hero restyled for the role). Each call casts a new character.
     * Resolves to a wardrobe, or to null on export stages or if the renderer
     * fails. Never reads or saves the viewer's hero.
     */
    function castHead(style) {
      return savedAvatar.then(async (result) => {
        if (disposed || !result) return null;
        const first = await renderHead(result.avatar, style(result.avatar), artwork.signal);
        return first && wardrobe(first, null);
      }).catch(() => null);
    }

    root.Timeline.onFrame(draw);
    root.Timeline.onDispose(() => {
      disposed = true;
      artwork.abort();
      node.remove();
    });
    // Promise work is deliberately detached from SongScene.build/playback.
    void hydrate();
    return { appear: (cue) => cameos.push(cue), heroAppearance, heroHead, castHead };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { wardrobe };
  else root.SongStudentAvatar = { create, createCastHead };
})(typeof window === 'undefined' ? globalThis : window);
