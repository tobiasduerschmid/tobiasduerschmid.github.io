(function () {
  'use strict';

  if (window.__SEGymHeroAvatarLoaded) return;
  window.__SEGymHeroAvatarLoaded = true;

  var STORAGE_KEY = 'se-gym-hero-avatar';
  var SCHEMA_VERSION = 1;
  var CHOICE_PREVIEW_OBSERVER_MARGIN = 160;
  var CHOICE_PREVIEW_QUEUE_RETAIN_MARGIN = 520;
  // Keep generic human choice previews in the original brand-yellow palette.
  var REPRESENTATIVE_PREVIEW_SKIN = '#FFD100';
  var REPRESENTATIVE_PREVIEW_HAIR = '#1f140c';
  // These persisted emoji values are compatibility keys only. The hero renders
  // each one through an authored SVG symbol, never through a platform font.
  var VECTOR_EMBLEM_VALUES = ['🚀', '⚡', '💡', '🛡️', '🐛', '🎯', '🌟', '🦾'];

  function choice(value, label) {
    return { value: value, label: label };
  }

  function choiceGroup(label, options, key) {
    var group = { label: label, options: options };
    if (key) group.key = key;
    return group;
  }

  // One catalog owns reward names, unlock tiers, and their existing rig families.
  const MILESTONE_ACCESSORY_REWARDS = [
    { value: 'chrome-star-earrings', label: 'Chrome star earrings', tier: 'bronze', family: 'ear', fit: 'side' },
    { value: 'pocket-library', label: 'Pocket library', tier: 'bronze', family: 'detail', fit: 'body' },
    { value: 'debugger-duck', label: 'Debugger duck', tier: 'bronze', family: 'companion', fit: 'body' },
    { value: 'annotation-headphones', label: 'Annotation headphones', tier: 'bronze', family: 'audio', fit: 'head' },
    { value: 'varsity-cap', label: 'Coding cap', tier: 'bronze', family: 'head', fit: 'head' },
    { value: 'cat-ear-headphones', label: 'Cat-ear headphones', tier: 'silver', family: 'audio', fit: 'head' },
    { value: 'book-stack-backpack', label: 'Book-stack backpack', tier: 'silver', family: 'bag', fit: 'ground' },
    { value: 'technical-crossbody', label: 'Technical crossbody', tier: 'silver', family: 'bag', fit: 'body' },
    { value: 'metal-watch', label: 'Metal watch', tier: 'silver', family: 'detail', fit: 'limb' },
    { value: 'holographic-shades', label: 'Holographic wraparound shades', tier: 'gold', family: 'face', fit: 'face' },
    { value: 'scholar-satchel', label: "Scholar's satchel", tier: 'gold', family: 'bag', fit: 'body' },
    { value: 'holographic-notebook', label: 'Holographic notebook', tier: 'gold', family: 'detail', fit: 'body' },
    { value: 'knowledge-crown', label: 'Knowledge crown', tier: 'gold', family: 'head', fit: 'head' },
    { value: 'signet-ring', label: 'Signet ring', tier: 'gold', family: 'detail', fit: 'limb' },
    { value: 'crystal-horns', label: 'Faceted crystal horns', tier: 'diamond', family: 'head', fit: 'head' },
    { value: 'origami-owl', label: 'Origami owl', tier: 'diamond', family: 'companion', fit: 'body' },
    { value: 'orbiting-library', label: 'Orbiting library', tier: 'diamond', family: 'aura', fit: 'body' },
    { value: 'cosmic-orbit-halo', label: 'Cosmic orbit halo', tier: 'infinity', family: 'aura', fit: 'head' },
    { value: 'library-portal-backpack', label: 'Library portal backpack', tier: 'infinity', family: 'bag', fit: 'ground' }
  ];

  function rewardValues(property, value) {
    return MILESTONE_ACCESSORY_REWARDS.filter(reward => reward[property] === value).map(reward => reward.value);
  }

  var HERO_CHOICE_SETS = {
    heroKind: {
      id: 'hero-cust-kind',
      label: 'Hero type',
      path: ['kind'],
      preview: 'full',
      groups: [
        choiceGroup('Hero type', [
          choice('human', 'Human hero'),
          choice('bruin', 'Bruin mascot'),
          choice('tobias', 'Prof')
        ])
      ]
    },
    hairStyle: {
      id: 'hero-cust-hair-style',
      label: 'Hair style',
      path: ['appearance', 'hairStyle'],
      preview: 'hair',
      groups: [
        choiceGroup('Short styles', [
          choice('short', 'Short crop'),
          choice('soft-crop', 'Soft crop'),
          choice('textured-crop', 'Textured crop'),
          choice('wispy-crop', 'Wispy short crop'),
          choice('clean-taper', 'Clean taper'),
          choice('tousled-wispy-fringe', 'Tousled wispy fringe'),
          choice('casual-messy-crop', 'Casual messy crop'),
          choice('textured-fringe', 'Textured fringe'),
          choice('straight-fringe', 'Straight fringe'),
          choice('side-parted-short', 'Side-parted short cut'),
          choice('neat-side-swept-fringe', 'Neat side-swept fringe'),
          choice('thick-side-swept', 'Thick side-swept cut'),
          choice('ivy-league', 'Ivy League cut'),
          choice('soft-two-block', 'Soft two-block cut'),
          choice('middle-part-flow', 'Middle-part flow'),
          choice('slick-back', 'Slicked-back short cut'),
          choice('neat-straight-fringe', 'Neat straight fringe'),
          choice('soft-rounded-fringe', 'Soft rounded fringe'),
          choice('pixie', 'Pixie cut'),
          choice('fade', 'Fade'),
          choice('crew-cut', 'Crew cut'),
          choice('buzz', 'Buzz cut'),
          choice('undercut', 'Undercut'),
          choice('mohawk', 'Mohawk'),
          choice('pompadour', 'Pompadour'),
          choice('bowl-cut', 'Bowl cut'),
          choice('receding-short', 'Receding short cut')
        ], 'short'),
        choiceGroup('Medium and long styles', [
          choice('bob', 'Bob'),
          choice('layered-bob', 'Layered bob'),
          choice('wavy-lob', 'Wavy lob'),
          choice('side-part-lob', 'Side-part lob'),
          choice('shoulder-length', 'Shoulder length'),
          choice('flipped-lob', 'Flipped lob'),
          choice('wolf-cut', 'Wolf cut layers'),
          choice('long-layers', 'Long layers'),
          choice('straight-long-layers', 'Straight long layers'),
          choice('long-center-part', 'Long center part'),
          choice('butterfly-layers', 'Butterfly layers'),
          choice('long-straight', 'Long straight hair'),
          choice('loose-waves', 'Loose waves'),
          choice('center-part', 'Center part'),
          choice('sleek-bob-bangs', 'Sleek bob with bangs'),
          choice('curtain-bangs', 'Curtain bangs'),
          choice('soft-bangs', 'Soft bangs'),
          choice('low-pony-bangs', 'Low ponytail with bangs'),
          choice('side-swept', 'Side-swept'),
          choice('shag', 'Layered shag'),
          choice('long', 'Long and flowing'),
          choice('wavy', 'Wavy and long'),
          choice('cheek-length-sidelocks', 'Cheek-length side locks')
        ], 'long'),
        choiceGroup('Curls, coils, and textured styles', [
          choice('curly', 'Curly'),
          choice('curly-bob', 'Curly bob'),
          choice('rounded-curls', 'Rounded curls'),
          choice('voluminous-curls', 'Voluminous curls'),
          choice('curly-layers', 'Curly layers'),
          choice('coils', 'Coils'),
          choice('two-strand-twists', 'Two-strand twists'),
          choice('twist-out', 'Twist-out'),
          choice('coily-puff', 'Coily puff'),
          choice('double-puffs', 'Double puffs'),
          choice('bantu-knots', 'Bantu knots'),
          choice('afro', 'Afro'),
          choice('rounded-afro', 'Rounded Afro'),
          choice('tapered-coils', 'Tapered coils'),
          choice('cropped-twists', 'Cropped twists')
        ], 'textured'),
        choiceGroup('Braids, locs, and tied styles', [
          choice('locs', 'Long locs'),
          choice('loose-locs', 'Loose locs'),
          choice('locs-bun', 'Locs bun'),
          choice('braids', 'Thick braids'),
          choice('long-braid', 'Long braid'),
          choice('french-braid', 'French braid'),
          choice('braided-pony', 'Braided ponytail'),
          choice('side-braid', 'Side braid'),
          choice('braided-bun', 'Braided bun'),
          choice('low-twist-bun', 'Low twist bun'),
          choice('box-braids', 'Box braids'),
          choice('knotless-braids', 'Knotless braids'),
          choice('cornrows', 'Cornrows'),
          choice('bun', 'High bun'),
          choice('space-buns', 'Space buns'),
          choice('low-bun', 'Low bun'),
          choice('messy-bun', 'Messy bun'),
          choice('ponytail', 'Ponytail'),
          choice('high-pony', 'High ponytail'),
          choice('sleek-low-pony', 'Sleek low ponytail'),
          choice('claw-clip-updo', 'Claw-clip updo'),
          choice('half-up', 'Half-up'),
          choice('pigtails', 'Pigtails'),
          choice('top-knot', 'Top knot'),
          choice('short-locs', 'Short locs'),
          choice('braided-bob', 'Braided bob')
        ], 'braids-locs-tied'),
        choiceGroup('No visible hair', [
          choice('bald', 'Bald')
        ], 'bald')
      ]
    },
    eyebrowStyle: {
      id: 'hero-cust-eyebrow',
      label: 'Eyebrows',
      path: ['appearance', 'eyebrowStyle'],
      preview: 'eyebrows',
      groups: [
        choiceGroup('Eyebrows', [
          choice('none', 'No eyebrows'),
          choice('arched', 'Arched'),
          choice('straight', 'Straight'),
          choice('soft-arched', 'Soft arched'),
          choice('light-straight', 'Light straight brow'),
          choice('full-straight', 'Full straight brow'),
          choice('tapered-straight', 'Tapered straight brow'),
          choice('thick', 'Thick'),
          choice('thin', 'Thin'),
          choice('rounded', 'Rounded'),
          choice('angular', 'Angular'),
          choice('expressive-raised', 'Expressive raised brow')
        ])
      ]
    },
    eyeShape: {
      id: 'hero-cust-eye-shape',
      label: 'Eye shape',
      path: ['appearance', 'eyeShape'],
      preview: 'eyes',
      groups: [
        choiceGroup('Eye shape', [
          choice('round', 'Round'),
          choice('gentle-round', 'Gentle round'),
          choice('almond', 'Almond'),
          choice('soft-almond', 'Soft almond'),
          choice('relaxed-almond', 'Relaxed almond'),
          choice('tapered-almond', 'Tapered almond'),
          choice('upturned-almond', 'Upturned almond'),
          choice('downturned-soft', 'Downturned soft'),
          choice('single-eyelid', 'Single eyelid'),
          choice('soft-single-eyelid', 'Soft single eyelid'),
          choice('wide-single-eyelid', 'Wide single eyelid'),
          choice('tapered-inner-fold', 'Tapered inner fold'),
          choice('rounded-inner-fold', 'Rounded inner fold'),
          choice('low-crease-hooded', 'Low crease, soft hood'),
          choice('parallel-lid-crease', 'Parallel eyelid crease'),
          choice('hooded', 'Hooded'),
          choice('deep-set', 'Deep-set'),
          choice('smiling', 'Smiling eyes'),
          choice('wide', 'Wide-set bright'),
          choice('clear-round', 'Bright round eyes'),
          choice('bright-wide', 'Bright wide eyes')
        ])
      ]
    },
    earShape: {
      id: 'hero-cust-ear-shape',
      label: 'Ears',
      path: ['appearance', 'earShape'],
      preview: 'ears',
      groups: [
        choiceGroup('Everyday ear shapes', [
          choice('oval', 'Balanced oval'),
          choice('small-round', 'Small rounded'),
          choice('petite-lobe', 'Petite lobe'),
          choice('broad-round', 'Broad rounded'),
          choice('photo-rounded-lobe', 'Photo rounded lobe'),
          choice('rounded-attached', 'Rounded attached lobe'),
          choice('narrow', 'Narrow'),
          choice('attached-lobe', 'Attached lobes'),
          choice('free-lobe', 'Free lobes'),
          choice('prominent', 'Prominent'),
          choice('soft-angled', 'Soft angled'),
          choice('long-soft', 'Long soft ear'),
          choice('upper-projecting', 'Upper-projecting ears'),
          choice('tapered-attached', 'Tapered attached lobes'),
          choice('gently-asymmetric', 'Gently asymmetric ears')
        ])
      ]
    },
    eyelashStyle: {
      id: 'hero-cust-eyelash-style',
      label: 'Eyelashes',
      path: ['appearance', 'eyelashStyle'],
      preview: 'eyes',
      groups: [
        choiceGroup('Eyelashes', [
          choice('none', 'No added lashes'),
          choice('short-soft', 'Short soft'),
          choice('short-dense', 'Short dense'),
          choice('barely-there', 'Barely-there'),
          choice('subtle', 'Subtle lashes'),
          choice('short-natural', 'Short natural'),
          choice('short-corner', 'Short corner'),
          choice('short-upper', 'Short upper'),
          choice('outer-corner', 'Outer-corner'),
          choice('soft-fan', 'Soft fan'),
          choice('balanced-fan', 'Balanced fan'),
          choice('delicate-long', 'Delicate long'),
          choice('soft-lift', 'Soft lift'),
          choice('full-upper', 'Full upper'),
          choice('long-classic', 'Long classic'),
          choice('long-doll', 'Long doll'),
          choice('long-glam', 'Long glam'),
          choice('winged', 'Winged'),
          choice('dense', 'Dense lashes')
        ])
      ]
    },
    noseShape: {
      id: 'hero-cust-nose-shape',
      label: 'Nose shape',
      path: ['appearance', 'noseShape'],
      preview: 'nose',
      groups: [
        choiceGroup('Nose shape', [
          choice('soft', 'Soft bridge'),
          choice('rounded', 'Rounded'),
          choice('broad', 'Broad'),
          choice('medium-broad-soft-tip', 'Medium broad soft-tip'),
          choice('narrow', 'Narrow'),
          choice('straight-narrow', 'Straight narrow bridge'),
          choice('slender-straight-soft-tip', 'Slender straight nose'),
          choice('prominent-straight', 'Prominent straight bridge'),
          choice('button', 'Button'),
          choice('defined-bridge', 'Defined bridge'),
          choice('long-soft-bridge', 'Long soft bridge'),
          choice('soft-rounded-bridge', 'Soft rounded bridge'),
          choice('rounded-tip', 'Soft rounded tip'),
          choice('short-soft-tip', 'Short soft tip'),
          choice('slim-rounded-tip', 'Slim rounded tip'),
          choice('wide-rounded-tip', 'Wide rounded tip'),
          choice('balanced-bridge', 'Balanced bridge'),
          choice('soft-upturned', 'Gentle upturned'),
          choice('soft-wide-tip', 'Soft wide tip'),
          choice('gentle-bridge', 'Gentle bridge'),
          choice('soft-low-bridge', 'Soft low bridge'),
          choice('low-wide-bridge', 'Low wide bridge'),
          choice('soft-flat-bridge', 'Soft flat bridge'),
          choice('aquiline-bridge', 'Aquiline bridge'),
          choice('wide-bridge-defined-tip', 'Wide bridge, defined tip'),
          choice('low-bridge-projected-tip', 'Low bridge, projected tip'),
          choice('narrow-bridge-wide-base', 'Narrow bridge, wide base'),
          choice('soft-downturned-tip', 'Soft downturned tip'),
          choice('gentle-offset-bridge', 'Gently offset bridge')
        ])
      ]
    },
    mouthStyle: {
      id: 'hero-cust-mouth-style',
      label: 'Mouth',
      path: ['appearance', 'mouthStyle'],
      preview: 'mouth',
      groups: [
        choiceGroup('Mouth', [
          choice('smile', 'Smile'),
          choice('soft-smile', 'Soft smile'),
          choice('small-smile', 'Small smile'),
          choice('grin', 'Grin'),
          choice('closed-smile', 'Closed smile'),
          choice('neutral', 'Neutral'),
          choice('full-lips', 'Full lips'),
          choice('soft-full-lips', 'Soft full lips'),
          choice('rounded-cupid-bow', 'Rounded Cupid’s bow'),
          choice('full-lower-lip', 'Fuller lower lip'),
          choice('wide-soft-lips', 'Wide soft lips'),
          choice('asymmetric-soft-smile', 'Gentle asymmetric smile'),
          choice('bright-smile', 'Bright smile'),
          choice('wide-smile', 'Wide smile'),
          choice('toothy-smile', 'Toothy smile'),
          choice('toothy-bright-smile', 'Toothy bright smile'),
          choice('photo-smile', 'Photo smile'),
          choice('cheerful-grin', 'Cheerful grin'),
          choice('warm-smile', 'Warm smile'),
          choice('soft-open-grin', 'Soft open grin'),
          choice('open-smile', 'Open smile'),
          choice('excited-smile', 'Excited smile')
        ])
      ]
    },
    blushStyle: {
      id: 'hero-cust-blush-style',
      label: 'Cheek tint',
      path: ['appearance', 'blushStyle'],
      preview: 'cheeks',
      groups: [
        choiceGroup('Cheek tint', [
          choice('natural', 'Natural'),
          choice('subtle', 'Subtle'),
          choice('soft-glow', 'Soft glow'),
          choice('warm', 'Warm tint'),
          choice('bright', 'Bright tint'),
          choice('none', 'None')
        ])
      ]
    },
    headStyle: {
      id: 'hero-cust-head-style',
      label: 'Head shape',
      path: ['appearance', 'headStyle'],
      preview: 'head-shape',
      groups: [
        choiceGroup('Oval, round, and long shapes', [
          choice('default', 'Balanced oval'),
          choice('soft-oval', 'Soft oval'),
          choice('round', 'Round face'),
          choice('compact-round', 'Compact round face'),
          choice('full-cheeks', 'Full cheeks'),
          choice('full-oval', 'Full oval'),
          choice('polished-photo-oval', 'Polished photo oval'),
          choice('soft-full-cheek-jaw', 'Soft full-cheek jaw'),
          choice('long-soft-oval', 'Long soft oval'),
          choice('long-full-cheek', 'Long face, full cheeks'),
          choice('narrow', 'Narrow face'),
          choice('tapered-oval', 'Tapered oval'),
          choice('gentle-taper', 'Gentle tapered face'),
          choice('oblong', 'Oblong face')
        ]),
        choiceGroup('Jaw and cheekbone shapes', [
          choice('heart', 'Tapered chin'),
          choice('diamond', 'Defined cheekbones'),
          choice('high-cheek-oval', 'High-cheek oval'),
          choice('broad-lower-jaw', 'Broad lower jaw'),
          choice('compact-soft-square', 'Compact soft square'),
          choice('square', 'Square jaw'),
          choice('soft-square', 'Soft square jaw'),
          choice('slim-square-jaw', 'Slim square jaw'),
          choice('slender-soft-square', 'Slender soft-square jaw'),
          choice('long-tapered-jaw', 'Long tapered jaw'),
          choice('narrow-angular-jaw', 'Narrow angular jaw'),
          choice('soft-v-jaw', 'Soft V-shaped jaw'),
          choice('full-straight-jaw', 'Full straight jaw'),
          choice('soft-round-jaw', 'Soft round jaw'),
          choice('soft-angular', 'Soft angular face'),
          choice('broad', 'Broad face'),
          choice('wide-soft-jaw', 'Wide soft jaw')
        ]),
        choiceGroup('Additional shapes', [
          choice('soft-features', 'Soft features'),
          choice('oval', 'Long oval')
        ])
      ]
    },
    facialHair: {
      id: 'hero-cust-facial-hair',
      label: 'Facial hair',
      path: ['appearance', 'facialHair'],
      preview: 'facial-hair',
      groups: [
        choiceGroup('Facial hair', [
          choice('none', 'None'),
          choice('clean-shaven', 'Clean-shaven'),
          choice('stubble', 'Light stubble'),
          choice('soft-mustache', 'Soft mustache'),
          choice('neat-mustache', 'Neat mustache'),
          choice('fine-mustache-stubble', 'Fine mustache and stubble'),
          choice('mustache', 'Mustache'),
          choice('soul-patch', 'Soul patch'),
          choice('light-goatee', 'Light goatee'),
          choice('goatee', 'Goatee'),
          choice('sideburns', 'Sideburns'),
          choice('chin-strap', 'Chin strap'),
          choice('short-beard', 'Short beard'),
          choice('trimmed-beard', 'Trimmed beard'),
          choice('soft-beard-shadow', 'Soft beard shadow'),
          choice('rounded-goatee', 'Rounded goatee'),
          choice('full-beard', 'Full beard'),
          choice('boxed-beard', 'Boxed beard'),
          choice('long-rounded-beard', 'Long rounded beard'),
          choice('curly-beard', 'Curly beard'),
          choice('ducktail-beard', 'Tapered ducktail beard')
        ])
      ]
    },
    faceFeature: {
      id: 'hero-cust-face-feature',
      label: 'Facial details',
      path: ['appearance', 'faceFeature'],
      preview: 'face-detail',
      groups: [
        choiceGroup('Facial details', [
          choice('none', 'None'),
          choice('freckles', 'Freckles'),
          choice('cheek-freckles', 'Cheek freckles'),
          choice('nose-freckles', 'Nose freckles'),
          choice('forehead-freckles', 'Forehead freckles'),
          choice('beauty-mark', 'Beauty mark'),
          choice('small-moles', 'Small moles'),
          choice('birthmark', 'Cheek birthmark'),
          choice('vitiligo', 'Vitiligo patches'),
          choice('dimples', 'Dimples'),
          choice('soft-dimples', 'Soft dimples'),
          choice('chin-dimple', 'Chin dimple'),
          choice('smile-lines', 'Smile lines'),
          choice('under-eye-lines', 'Under-eye lines')
        ])
      ]
    },
    bodyType: {
      id: 'hero-cust-body-type',
      label: 'Body frame',
      path: ['body', 'type'],
      preview: 'body',
      groups: [
        choiceGroup('Narrow and medium frames', [
          choice('petite', 'Narrow frame'),
          choice('lean', 'Narrow tapered frame'),
          choice('slim-shouldered', 'Narrow-shouldered frame'),
          choice('average', 'Medium frame'),
          choice('medium-lean', 'Medium tapered frame'),
          choice('tall', 'Long-torso tapered frame')
        ], 'narrow-medium'),
        choiceGroup('Shoulder-tapered and broad frames', [
          choice('athletic', 'V-shaped frame'),
          choice('soft-athletic', 'Soft tapered frame'),
          choice('muscular', 'Broad muscular frame'),
          choice('compact-strong', 'Medium muscular frame'),
          choice('broad', 'Broad-shouldered frame'),
          choice('broad-lean', 'Broad tapered frame'),
          choice('solid', 'Broad straight frame')
        ], 'shoulder-broad'),
        choiceGroup('Curved and full frames', [
          choice('curvy', 'Gently curved frame'),
          choice('short-curved', 'Hip-accented curved frame'),
          choice('fuller-hip', 'Fuller-hip frame'),
          choice('balanced-curved', 'Wide curved frame'),
          choice('full-frame', 'Full frame'),
          choice('balanced-full', 'Full straight frame'),
          choice('plus-size', 'Plus-size frame'),
          choice('tall-soft', 'Soft medium-full frame')
        ], 'curved-full')
      ]
    },
    outfitStyle: {
      id: 'hero-cust-outfit-style',
      label: 'Outfit style',
      path: ['outfit', 'style'],
      preview: 'outfit',
      groups: [
        choiceGroup('Outfit style', [
          choice('super-suit', 'Super suit'),
          choice('hoodie', 'Hoodie'),
          choice('crewneck-sweatshirt', 'Crewneck sweatshirt'),
          choice('soft-tee', 'Soft tee'),
          choice('varsity-jacket', 'Varsity jacket'),
          choice('denim-jacket', 'Denim jacket'),
          choice('flannel-overshirt', 'Flannel overshirt'),
          choice('striped-knit', 'Striped knit top'),
          choice('windbreaker', 'Windbreaker'),
          choice('track-jacket', 'Track jacket'),
          choice('lab-coat', 'Lab coat'),
          choice('polo-shirt', 'Polo shirt'),
          choice('collared-shirt', 'Button-up shirt'),
          choice('oxford-shirt', 'Oxford button-up'),
          choice('open-collar-shirt', 'Open-collar button-up'),
          choice('kurta-top', 'Kurta top'),
          choice('campus-blouse', 'Campus blouse'),
          choice('cardigan', 'Cardigan'),
          choice('scholar-vest', 'Scholar vest'),
          choice('blazer', 'Blazer'),
          choice('captain-jacket', 'Captain jacket'),
          choice('utility-vest', 'Utility vest')
        ])
      ]
    },
    accessory: {
      id: 'hero-cust-accessories',
      label: 'Accessories and headwear',
      multiple: true,
      preview: 'upper',
      groups: [
        choiceGroup('None', [
          choice('none', 'None')
        ]),
        choiceGroup('Eyewear and face', [
          choice('glasses', 'Glasses'),
          choice('rectangular-glasses', 'Rectangular glasses'),
          choice('thin-rectangular-glasses', 'Thin rectangular glasses'),
          choice('semi-rimless-glasses', 'Semi-rimless glasses'),
          choice('wireframe-glasses', 'Wireframe glasses'),
          choice('round-rim-glasses', 'Round-rim glasses'),
          choice('safety-goggles', 'Safety goggles'),
          choice('spectacles', 'Metal-frame spectacles'),
          choice('visor', 'Visor'),
          choice('tech-visor', 'Tech visor'),
          choice('mask', 'Hero mask'),
          choice('monocle', 'Monocle'),
          choice('eyepatch', 'Eyepatch')
        ]),
        choiceGroup('Hearing aids', [
          choice('hearing-aid-left', 'Left hearing aid'),
          choice('hearing-aid-right', 'Right hearing aid'),
          choice('hearing-aids', 'Hearing aids')
        ]),
        choiceGroup('Jewelry and details', [
          choice('earrings', 'Earrings'),
          choice('stud-earrings', 'Stud earrings'),
          choice('hoop-earrings', 'Small hoop earrings'),
          choice('hair-clips', 'Hair clips'),
          choice('over-ear-headphones', 'Over-ear headphones'),
          choice('headset-mic', 'Headset with mic'),
          choice('wireless-earbuds', 'Wireless earbuds'),
          choice('wired-earbuds', 'Wired earbuds'),
          choice('chain-necklace', 'Chain necklace'),
          choice('delicate-pendant-necklace', 'Delicate pendant necklace'),
          choice('cross-pendant', 'Cross pendant'),
          choice('six-point-star-pendant', 'Star of David pendant'),
          choice('wheel-pendant', 'Dharma wheel pendant'),
          choice('sacred-syllable-pendant', 'Om pendant'),
          choice('open-hand-pendant', 'Hamsa pendant'),
          choice('campus-lanyard', 'Campus lanyard'),
          choice('student-id-badge', 'Student ID badge'),
          choice('backpack-straps', 'Backpack straps'),
          choice('messenger-bag', 'Messenger bag strap'),
          choice('circuit-pin', 'Circuit pin'),
          choice('collar-pin', 'Collar pin'),
          choice('code-patch', 'Code patch'),
          choice('study-badge', 'Study badge'),
          choice('forehead-jewel', 'Forehead jewel')
        ]),
        choiceGroup('Headwear', [
          choice('headband', 'Headband'),
          choice('beanie', 'Beanie'),
          choice('baseball-cap', 'Baseball cap'),
          choice('bucket-hat', 'Bucket hat'),
          choice('bandana', 'Bandana'),
          choice('headwrap', 'Headwrap'),
          choice('draped-scarf', 'Draped head scarf'),
          choice('hijab', 'Hijab'),
          choice('turban', 'Turban'),
          choice('embroidered-prayer-cap', 'Embroidered prayer cap'),
          choice('wrapped-dastar', 'Wrapped dastar'),
          choice('crown', 'Crown'),
          choice('halo', 'Halo')
        ]),
        choiceGroup('Hero gear', [
          choice('utility-belt', 'Utility belt'),
          choice('hero-cape-clasp', 'Hero cape clasp')
        ]),
        choiceGroup('Milestone rewards', MILESTONE_ACCESSORY_REWARDS.map(reward => choice(reward.value, reward.label)))
      ]
    }
  };

  function flattenChoiceOptions(definition) {
    var values = [];
    var groups = definition && definition.groups ? definition.groups : [];
    for (var g = 0; g < groups.length; g++) {
      var options = groups[g].options || [];
      for (var i = 0; i < options.length; i++) values.push(options[i]);
    }
    return values;
  }

  function choiceValues(key) {
    return flattenChoiceOptions(HERO_CHOICE_SETS[key]).map(function (item) { return item.value; });
  }

  var ENUMS = {
    heroKind: choiceValues('heroKind'),
    hairStyle: choiceValues('hairStyle'),
    eyebrowStyle: choiceValues('eyebrowStyle'),
    eyeShape: choiceValues('eyeShape'),
    earShape: choiceValues('earShape'),
    eyelashStyle: choiceValues('eyelashStyle'),
    noseShape: choiceValues('noseShape'),
    mouthStyle: choiceValues('mouthStyle'),
    blushStyle: choiceValues('blushStyle'),
    headStyle: choiceValues('headStyle'),
    facialHair: choiceValues('facialHair'),
    faceFeature: choiceValues('faceFeature'),
    bodyType: choiceValues('bodyType'),
    outfitStyle: choiceValues('outfitStyle'),
    accessory: choiceValues('accessory')
  };
  var LEGACY_PRESENTATION_VALUES = ['male', 'female'];

  var HERO_CHOICE_VALUE_ALIASES = {
    hairStyle: {
      'dreads-bun': 'locs-bun'
    },
    eyeShape: {
      monolid: 'single-eyelid',
      'soft-monolid': 'soft-single-eyelid'
    },
    headStyle: {
      feminine: 'soft-features'
    },
    bodyType: {
      stocky: 'solid',
      pear: 'fuller-hip',
      voluptuous: 'full-frame'
    },
    faceFeature: {
      'cheek-lines': 'none'
    },
    accessory: {
      'forehead-accent': 'forehead-jewel'
    }
  };

  function canonicalChoiceValue(key, value) {
    var aliases = HERO_CHOICE_VALUE_ALIASES[key];
    if (!aliases || typeof value !== 'string') return value;
    return aliases[value] || value;
  }

  function lookupValues(values) {
    var lookup = {};
    for (var i = 0; i < values.length; i++) lookup[values[i]] = true;
    return lookup;
  }

  // Silhouette overlays add readable secondary cues; torso geometry handles the primary body profile.
  var BODY_SILHOUETTES = {
    'petite':          [],
    'lean':            [],
    'slim-shouldered': [],
    'average':         [],
    'medium-lean':     [],
    'athletic':        ['shoulder'],
    'soft-athletic':   ['shoulder'],
    'muscular':        ['shoulder'],
    'compact-strong':  ['shoulder'],
    'broad':           ['shoulder'],
    'broad-lean':      ['shoulder'],
    'solid':           ['shoulder'],
    'tall':            [],
    'tall-soft':       [],
    'curvy':           [],
    'short-curved':    ['hip'],
    'balanced-curved': ['hip'],
    'fuller-hip':      ['hip'],
    'full-frame':      ['waist', 'hip'],
    'balanced-full':   ['waist', 'hip'],
    'plus-size':       ['waist', 'hip']
  };
  var ALL_SILHOUETTE_FEATURES = ['bust', 'waist', 'hip', 'shoulder'];
  var HAIR_COVERING_ACCESSORIES = { headwrap: true, 'draped-scarf': true, hijab: true, turban: true, 'wrapped-dastar': true };
  var OPAQUE_HAT_ACCESSORIES = { beanie: true, 'baseball-cap': true, 'varsity-cap': true, 'bucket-hat': true, 'embroidered-prayer-cap': true };
  var EAR_COVERING_ACCESSORIES = { 'draped-scarf': true, hijab: true };
  var NECK_COVERING_ACCESSORIES = { 'draped-scarf': true, hijab: true };
  var HAIR_CLIP_CONCEALING_ACCESSORIES = { headwrap: true, 'draped-scarf': true, hijab: true, turban: true, 'wrapped-dastar': true, 'embroidered-prayer-cap': true, beanie: true, 'baseball-cap': true, 'varsity-cap': true, 'bucket-hat': true, bandana: true };
  var HAIR_CLIP_INCOMPATIBLE_STYLES = { bald: true, mohawk: true };
  var FOREHEAD_DETAIL_CONCEALING_ACCESSORIES = { beanie: true, 'baseball-cap': true, 'varsity-cap': true, 'bucket-hat': true };
  var CONCEALED_AUDIO_ACCESSORIES = { 'wireless-earbuds': true, 'wired-earbuds': true, 'hearing-aid-left': true, 'hearing-aid-right': true, 'hearing-aids': true };
  var EAR_CONCEALING_AUDIO_ACCESSORIES = { 'over-ear-headphones': true, 'headset-mic': true, 'cat-ear-headphones': true, 'annotation-headphones': true };
  // Looser wraps may reveal a small hairline. Full coverings never synthesize
  // one, regardless of the hairstyle saved underneath.
  var HAIRLINE_VISIBLE_COVERINGS = { headwrap: true, 'draped-scarf': true };
  var ACCESSORY_COMPATIBILITY = {
    hairCoverings: Object.keys(HAIR_COVERING_ACCESSORIES),
    opaqueHats: Object.keys(OPAQUE_HAT_ACCESSORIES),
    hairlineVisibleCoverings: Object.keys(HAIRLINE_VISIBLE_COVERINGS),
    hairClipIncompatibleStyles: Object.keys(HAIR_CLIP_INCOMPATIBLE_STYLES),
    earConcealingAudio: Object.keys(EAR_CONCEALING_AUDIO_ACCESSORIES)
  };
  var RANDOM_EXCLUDED_ACCESSORIES = {
    crown: true,
    halo: true,
    monocle: true,
    eyepatch: true,
    'hearing-aid-left': true, 'hearing-aid-right': true,
    'hearing-aids': true,
    mask: true,
    'forehead-jewel': true,
    'cross-pendant': true,
    'six-point-star-pendant': true,
    'wheel-pendant': true,
    'sacred-syllable-pendant': true,
    'open-hand-pendant': true,
    'embroidered-prayer-cap': true,
    'wrapped-dastar': true,
    hijab: true,
    turban: true
  };
  var ROUND_EYE_SHAPES = { round: true, 'clear-round': true, 'gentle-round': true, 'rounded-inner-fold': true };
  var WIDE_ROUND_EYE_SHAPES = { wide: true, 'bright-wide': true };
  var COMPACT_EYE_SHAPES = { 'single-eyelid': true, 'soft-single-eyelid': true, 'wide-single-eyelid': true, hooded: true, 'tapered-inner-fold': true, 'low-crease-hooded': true };
  var DEEP_SET_EYE_SHAPES = { 'deep-set': true };
  var ANGLED_ALMOND_EYE_SHAPES = { 'relaxed-almond': true, 'tapered-almond': true, 'upturned-almond': true, 'downturned-soft': true };
  var EYELASH_STYLE_GEOMETRY = {
    'short-soft': { count: 4, length: 2.3, reach: 0.86, strokeWidth: 0.48, opacity: 0.51 },
    'short-dense': { count: 6, length: 2.2, reach: 0.96, strokeWidth: 0.48, opacity: 0.54 },
    'barely-there': { count: 3, length: 2.75, reach: 0.64, strokeWidth: 0.54, opacity: 0.51 },
    subtle: { count: 4, length: 2.95, reach: 0.88, strokeWidth: 0.56, opacity: 0.57 },
    'short-natural': { count: 4, length: 2.72, reach: 0.86, strokeWidth: 0.54, opacity: 0.54 },
    'short-corner': { count: 3, length: 2.8, reach: 0.62, strokeWidth: 0.54, opacity: 0.54 },
    'short-upper': { count: 5, length: 2.85, reach: 0.92, strokeWidth: 0.54, opacity: 0.57 },
    'outer-corner': { count: 3, length: 3.55, reach: 0.66, strokeWidth: 0.58, opacity: 0.57 },
    'soft-fan': { count: 5, length: 3.75, reach: 0.94, strokeWidth: 0.58, opacity: 0.6 },
    'balanced-fan': { count: 5, length: 3.45, reach: 0.92, strokeWidth: 0.56, opacity: 0.58 },
    'delicate-long': { count: 5, length: 4.15, reach: 0.84, strokeWidth: 0.52, opacity: 0.57, outerBoost: 0.12 },
    'soft-lift': { count: 4, length: 3.7, reach: 0.78, strokeWidth: 0.56, opacity: 0.6, outerBoost: 0.32 },
    'full-upper': { count: 6, length: 3.95, reach: 0.96, strokeWidth: 0.6, opacity: 0.63 },
    'long-classic': { count: 7, length: 4.35, reach: 0.96, strokeWidth: 0.62, opacity: 0.63 },
    'long-doll': { count: 7, length: 4.6, reach: 0.96, strokeWidth: 0.64, opacity: 0.63, outerBoost: 0.18 },
    'long-glam': { count: 8, length: 4.9, reach: 0.96, strokeWidth: 0.66, opacity: 0.63, outerBoost: 0.35 },
    winged: { count: 4, length: 4.4, reach: 0.74, strokeWidth: 0.62, opacity: 0.63, outerBoost: 0.55 },
    dense: { count: 7, length: 4.05, reach: 0.96, strokeWidth: 0.6, opacity: 0.6 }
  };
  // Curated, deliberately uneven root positions create small lash tufts rather
  // than the mechanical picket-fence effect of uniformly sampled geometry.
  var EYELASH_CLUSTER_PROFILES = {
    1: [0.5],
    2: [0.18, 0.78],
    3: [0.08, 0.46, 0.86],
    4: [0.04, 0.29, 0.61, 0.91],
    5: [0.03, 0.2, 0.45, 0.7, 0.93],
    6: [0.02, 0.16, 0.34, 0.56, 0.77, 0.95],
    7: [0.02, 0.13, 0.28, 0.47, 0.66, 0.82, 0.96],
    8: [0.01, 0.11, 0.23, 0.39, 0.57, 0.73, 0.87, 0.97]
  };
  var EYELASH_FAMILY_GEOMETRY = {
    round: { kind: 'ellipse', cx: 381, cy: 185, rx: 7, ry: 8.5, startAngle: 205, endAngle: 335, lengthScale: 1, fanBias: 0.18, riseBias: 0.1 },
    'wide-round': { kind: 'ellipse', cx: 380, cy: 185, rx: 8.5, ry: 9.5, startAngle: 205, endAngle: 335, lengthScale: 1, fanBias: 0.2, riseBias: 0.08 },
    almond: { kind: 'curve', p0: [370, 185], p1: [381, 176], p2: [394, 185], startT: 0.03, endT: 0.96, lengthScale: 1, fanBias: 0.22, riseBias: 0.16 },
    'angled-almond': { kind: 'curve', p0: [369.5, 184.6], p1: [381, 177.2], p2: [395, 185.6], startT: 0.03, endT: 0.94, lengthScale: 0.98, fanBias: 0.3, riseBias: 0.1 },
    compact: { kind: 'curve', p0: [370, 186], p1: [382, 180], p2: [394, 186], startT: 0.04, endT: 0.88, lengthScale: 0.86, fanBias: 0.28, riseBias: 0.08 },
    'deep-set': { kind: 'curve', p0: [369.4, 184.2], p1: [382, 173.9], p2: [394.8, 184.2], startT: 0.02, endT: 0.98, lengthScale: 0.92, fanBias: 0.3, riseBias: 0.22 }
  };
  var FACE_ACCESSORIES = ['glasses', 'rectangular-glasses', 'thin-rectangular-glasses', 'semi-rimless-glasses', 'wireframe-glasses', 'round-rim-glasses', 'safety-goggles', 'tech-visor', 'visor', 'spectacles', 'monocle', 'mask', 'eyepatch'].concat(rewardValues('family', 'face'));
  var DETAIL_ACCESSORIES = ['earrings', 'stud-earrings', 'hoop-earrings', 'hair-clips', 'over-ear-headphones', 'headset-mic', 'wireless-earbuds', 'wired-earbuds', 'hearing-aid-left', 'hearing-aid-right', 'hearing-aids', 'chain-necklace', 'delicate-pendant-necklace', 'cross-pendant', 'six-point-star-pendant', 'wheel-pendant', 'sacred-syllable-pendant', 'open-hand-pendant', 'campus-lanyard', 'student-id-badge', 'backpack-straps', 'messenger-bag', 'circuit-pin', 'collar-pin', 'code-patch', 'study-badge', 'utility-belt', 'hero-cape-clasp', 'forehead-jewel', 'crown', 'halo'].concat(MILESTONE_ACCESSORY_REWARDS.filter(reward => reward.family !== 'face').map(reward => reward.value));
  var HEADWEAR_ACCESSORIES = ['headband', 'beanie', 'baseball-cap', 'varsity-cap', 'bucket-hat', 'bandana', 'headwrap', 'draped-scarf', 'hijab', 'turban', 'embroidered-prayer-cap', 'wrapped-dastar'];
  var FACE_ACCESSORY_PRIORITY = ['mask', 'eyepatch', 'tech-visor', 'visor', 'safety-goggles', 'round-rim-glasses', 'semi-rimless-glasses', 'thin-rectangular-glasses', 'wireframe-glasses', 'rectangular-glasses', 'glasses', 'spectacles', 'monocle'].concat(rewardValues('family', 'face'));
  var HEAD_ACCESSORY_PRIORITY = ['hijab', 'wrapped-dastar', 'headwrap', 'draped-scarf', 'turban', 'embroidered-prayer-cap', 'beanie', 'baseball-cap', 'bucket-hat', 'bandana', 'crown', 'headband'].concat(rewardValues('family', 'head'));
  var EAR_ACCESSORY_PRIORITY = ['hoop-earrings', 'stud-earrings', 'earrings'].concat(rewardValues('family', 'ear'));
  var HEARING_AID_ACCESSORY_PRIORITY = ['hearing-aid-left', 'hearing-aid-right', 'hearing-aids'];
  var AUDIO_ACCESSORY_PRIORITY = ['headset-mic', 'over-ear-headphones', 'wireless-earbuds', 'wired-earbuds'].concat(HEARING_AID_ACCESSORY_PRIORITY).concat(rewardValues('family', 'audio'));
  const COMPANION_ACCESSORY_PRIORITY = rewardValues('family', 'companion');
  const AURA_ACCESSORY_PRIORITY = ['halo'].concat(rewardValues('family', 'aura'));
  var NECK_ACCESSORY_PRIORITY = ['chain-necklace', 'delicate-pendant-necklace', 'cross-pendant', 'six-point-star-pendant', 'wheel-pendant', 'sacred-syllable-pendant', 'open-hand-pendant', 'campus-lanyard'];
  var BAG_ACCESSORY_PRIORITY = ['backpack-straps', 'messenger-bag'].concat(rewardValues('family', 'bag'));
  var BODY_BOUND_ACCESSORIES = ['chain-necklace', 'delicate-pendant-necklace', 'cross-pendant', 'six-point-star-pendant', 'wheel-pendant', 'sacred-syllable-pendant', 'open-hand-pendant', 'campus-lanyard', 'student-id-badge', 'backpack-straps', 'messenger-bag', 'circuit-pin', 'collar-pin', 'code-patch', 'study-badge', 'utility-belt', 'hero-cape-clasp'].concat(rewardValues('fit', 'body'));
  ACCESSORY_COMPATIBILITY.bodyBoundAccessories = BODY_BOUND_ACCESSORIES.slice();
  var DETAIL_ACCESSORY_PRIORITY = ['headset-mic', 'over-ear-headphones', 'wireless-earbuds', 'wired-earbuds', 'hearing-aid-left', 'hearing-aid-right', 'hearing-aids', 'hair-clips', 'chain-necklace', 'delicate-pendant-necklace', 'cross-pendant', 'six-point-star-pendant', 'wheel-pendant', 'sacred-syllable-pendant', 'open-hand-pendant', 'campus-lanyard', 'student-id-badge', 'backpack-straps', 'messenger-bag', 'circuit-pin', 'collar-pin', 'code-patch', 'study-badge', 'utility-belt', 'hero-cape-clasp', 'forehead-jewel', 'halo'].concat(rewardValues('family', 'detail'));
  var HEADWEAR_FIT_ACCESSORIES = lookupValues(HEADWEAR_ACCESSORIES.concat(['visor', 'crown', 'halo', 'headset-mic', 'over-ear-headphones', 'hair-clips'], rewardValues('fit', 'head')));
  var FACE_FIT_ACCESSORIES = lookupValues(FACE_ACCESSORIES.concat(['forehead-jewel']));
  var SIDE_FIT_ACCESSORIES = lookupValues(['earrings', 'stud-earrings', 'hoop-earrings', 'wireless-earbuds', 'wired-earbuds', 'hearing-aid-left', 'hearing-aid-right', 'hearing-aids'].concat(rewardValues('fit', 'side')));
  var HAIR_CAP_REQUIRED_STYLES = lookupValues([]);
  var PARTIAL_HEAD_COVERAGE_HAIR_STYLES = lookupValues(['bald', 'mohawk', 'none', 'tousled-wispy-fringe', 'receding-short']);
  // Per-style vertical nudges keep bangs out of the brow band without pushing updos into the bar.
  // Long-panel styles can override hair, hairline, and hair-root independently.
  var HAIR_STYLE_VERTICAL_OFFSETS = {
    'soft-crop': -2,
    'clean-taper': -2,
    'tousled-wispy-fringe': -4,
    'textured-crop': -3,
    'casual-messy-crop': -3,
    'textured-fringe': -5,
    'straight-fringe': -6,
    'neat-straight-fringe': -6,
    'soft-bangs': -7,
    'curtain-bangs': -6,
    'low-pony-bangs': -6,
    'sleek-bob-bangs': -6,
    'layered-bob': -5,
    long: -3,
    'shoulder-length': -5,
    'flipped-lob': -5,
    'long-layers': { hair: -12, hairline: -8, 'hair-root': -7 },
    'straight-long-layers': { hair: -13, hairline: -9, 'hair-root': -8 },
    'long-straight': { hair: -12, hairline: -8, 'hair-root': -7 },
    'loose-waves': -3,
    'wavy-lob': -3,
    'side-part-lob': -5,
    'wolf-cut': -4,
    'butterfly-layers': -4,
    'curly-bob': -3,
    'rounded-curls': -3,
    'voluminous-curls': -4,
    'curly-layers': -4,
    wavy: -3,
    locs: { hair: -12, hairline: -8, 'hair-root': -7 },
    'loose-locs': { hair: -12, hairline: -8, 'hair-root': -7 },
    braids: { hair: -12, hairline: -8, 'hair-root': -7 },
    'long-braid': { hair: -12, hairline: -8, 'hair-root': -7 },
    'french-braid': -6,
    'braided-pony': -6,
    'side-braid': -5,
    'braided-bun': 0,
    'box-braids': { hair: -16, hairline: -10, 'hair-root': -9 },
    'knotless-braids': { hair: -16, hairline: -10, 'hair-root': -9 },
    cornrows: -4,
    'locs-bun': 0,
    'low-twist-bun': 0,
    'side-swept': -5,
    'center-part': { hair: -12, hairline: -8, 'hair-root': -7 },
    'long-center-part': { hair: -14, hairline: -9, 'hair-root': -8 },
    'middle-part-flow': { hair: -10, hairline: -7, 'hair-root': -6 },
    afro: 2,
    'rounded-afro': 1,
    'coily-puff': 0,
    'double-puffs': 0,
    'bantu-knots': 0,
    bun: 0,
    'space-buns': -1,
    'messy-bun': 0,
    'claw-clip-updo': 0,
    ponytail: 0,
    'high-pony': 1,
    'sleek-low-pony': 0,
    'half-up': 0,
    'top-knot': 0,
    pompadour: 3
  };
  var HEAD_STYLE_FITS = {
    default: { scaleX: 1, scaleY: 1, translateY: 0 },
    'soft-features': { scaleX: 1.05, scaleY: 0.99, translateY: -1, cheekDepth: 0.5 },
    'soft-oval': { scaleX: 1.02, scaleY: 1.03, translateY: -2 },
    round: { scaleX: 1.1, scaleY: 0.98, translateY: 0, cheekDepth: 0.45 },
    'compact-round': { scaleX: 1.06, scaleY: 0.97, translateY: 1, cheekDepth: 0.5 },
    'full-cheeks': { scaleX: 1.13, scaleY: 0.99, translateY: 0, cheekDepth: 0.3 },
    heart: { scaleX: 1.07, scaleY: 1, translateY: -2 },
    diamond: { scaleX: 1.04, scaleY: 1.02, translateY: -2 },
    oval: { scaleX: 0.98, scaleY: 1.08, translateY: -5 },
    oblong: { scaleX: 0.96, scaleY: 1.13, translateY: -7 },
    narrow: { scaleX: 0.91, scaleY: 1.08, translateY: -4 },
    square: { scaleX: 1, scaleY: 0.98, translateY: 0 },
    'soft-square': { scaleX: 1.05, scaleY: 1, translateY: -1 },
    broad: { scaleX: 1.12, scaleY: 0.98, translateY: 0 },
    'full-oval': { scaleX: 1.09, scaleY: 1.03, translateY: -2, cheekDepth: 0.5 },
    'polished-photo-oval': { scaleX: 1.01, scaleY: 1.06, translateY: -4 },
    'soft-full-cheek-jaw': { scaleX: 1.12, scaleY: 1.02, translateY: -1, cheekDepth: 0.35 },
    'long-soft-oval': { scaleX: 1, scaleY: 1.11, translateY: -7 },
    'tapered-oval': { scaleX: 0.98, scaleY: 1.06, translateY: -5 },
    'gentle-taper': { scaleX: 1.02, scaleY: 1.04, translateY: -4 },
    'soft-round-jaw': { scaleX: 1.08, scaleY: 1, translateY: 0, cheekDepth: 0.5 },
    'soft-angular': { scaleX: 1.04, scaleY: 1.03, translateY: -3 },
    'slim-square-jaw': { scaleX: 0.96, scaleY: 1.05, translateY: -4 },
    'slender-soft-square': { scaleX: 0.96, scaleY: 1.06, translateY: -4 },
    'long-tapered-jaw': { scaleX: 0.98, scaleY: 1.13, translateY: -8 },
    'narrow-angular-jaw': { scaleX: 0.92, scaleY: 1.08, translateY: -5 },
    'soft-v-jaw': { scaleX: 0.98, scaleY: 1.05, translateY: -4 },
    'full-straight-jaw': { scaleX: 1.11, scaleY: 1.02, translateY: -1, cheekDepth: 0.55 },
    'wide-soft-jaw': { scaleX: 1.14, scaleY: 1.01, translateY: -1, cheekDepth: 0.4 },
    'high-cheek-oval': { scaleX: 1.04, scaleY: 1.05, translateY: -3, cheekDepth: 0.82 },
    'broad-lower-jaw': { scaleX: 1.06, scaleY: 1.02, translateY: -1, cheekDepth: 0.55 },
    'compact-soft-square': { scaleX: 1.07, scaleY: 0.98, translateY: 0, cheekDepth: 0.48 },
    'long-full-cheek': { scaleX: 1.1, scaleY: 1.08, translateY: -5, cheekDepth: 0.36 }
  };
  var MOUTH_STYLE_FITS = {
    smile: { scaleX: 1, scaleY: 1, translateY: 0 },
    'soft-smile': { scaleX: 0.94, scaleY: 0.98, translateY: -0.4 },
    'small-smile': { scaleX: 0.84, scaleY: 0.98, translateY: -0.8 },
    grin: { scaleX: 1.08, scaleY: 1.03, translateY: 0.9 },
    'closed-smile': { scaleX: 0.96, scaleY: 1, translateY: -0.3 },
    neutral: { scaleX: 0.88, scaleY: 0.96, translateY: -1 },
    'full-lips': { scaleX: 0.98, scaleY: 1.05, translateY: 0.4 },
    'soft-full-lips': { scaleX: 0.96, scaleY: 1.04, translateY: 0.2 },
    'rounded-cupid-bow': { scaleX: 0.96, scaleY: 1.04, translateY: 0.2 },
    'full-lower-lip': { scaleX: 0.98, scaleY: 1.05, translateY: 0.4 },
    'wide-soft-lips': { scaleX: 1.08, scaleY: 1.02, translateY: 0 },
    'asymmetric-soft-smile': { scaleX: 0.94, scaleY: 1, translateY: 0 },
    'bright-smile': { scaleX: 1.04, scaleY: 1.03, translateY: 0.8 },
    'wide-smile': { scaleX: 1.14, scaleY: 1.04, translateY: 1.1 },
    'toothy-smile': { scaleX: 1.1, scaleY: 1.07, translateY: 1.5 },
    'photo-smile': { scaleX: 1.13, scaleY: 1.1, translateY: 1.8 },
    'cheerful-grin': { scaleX: 1.12, scaleY: 1.06, translateY: 1.4 },
    'warm-smile': { scaleX: 1.02, scaleY: 1.03, translateY: 0.6 },
    'soft-open-grin': { scaleX: 1.08, scaleY: 1.08, translateY: 2.0 },
    'open-smile': { scaleX: 1.03, scaleY: 1.1, translateY: 2.4 },
    'excited-smile': { scaleX: 1.11, scaleY: 1.13, translateY: 3 }
  };
  var JAW_ANCHORED_FACIAL_HAIR_STYLES = {
    'boxed-beard': true,
    'long-rounded-beard': true,
    'curly-beard': true,
    'ducktail-beard': true,
    stubble: true,
    'soft-beard-shadow': true,
    'fine-mustache-stubble': true,
    'soul-patch': true,
    goatee: true,
    'rounded-goatee': true,
    'light-goatee': true,
    sideburns: true,
    'chin-strap': true,
    'short-beard': true,
    'trimmed-beard': true,
    'full-beard': true
  };
  var BEARD_CONTOUR_FACIAL_HAIR_STYLES = {
    'boxed-beard': true,
    'long-rounded-beard': true,
    'curly-beard': true,
    'ducktail-beard': true,
    stubble: true,
    'soft-beard-shadow': true,
    'fine-mustache-stubble': true,
    'chin-strap': true,
    'short-beard': true,
    'trimmed-beard': true,
    'full-beard': true
  };

  // Body-type → body-shape (SVG geometry override). Average uses the default torso.
  // These use distinct but natural profiles so picker previews read without looking caricatured.
  var BODY_SHAPES = {
    'petite':     'narrow-shoulders',
    'lean':            'compact-lean',
    'slim-shouldered': 'slim-shouldered',
    'medium-lean':     'medium-lean',
    'tall':            'tall-lean',
    'tall-soft':       'tall-soft',
    'athletic':        'v-shape',
    'soft-athletic':   'soft-athletic',
    'muscular':        'muscular',
    'compact-strong':  'compact-strong',
    'broad':           'broad',
    'broad-lean':      'broad-lean',
    'solid':           'solid',
    'curvy':           'curvy',
    'short-curved':    'short-curved',
    'balanced-curved': 'balanced-curved',
    'fuller-hip': 'fuller-hip',
    'full-frame': 'full-frame',
    'balanced-full': 'balanced-full',
    'plus-size':  'plus-size'
  };

  // One neutral rig contract fits shared suit surfaces and clothing landmarks
  // to every authored torso. The articulated arms keep fixed shoulder/wrist
  // pivots so they remain registered with the independently moving hands/bar.
  // Values are deliberately independent of presentation or identity.
  var BODY_RIG_FITS = {
    petite: 0.88,
    lean: 0.94,
    'slim-shouldered': 0.91,
    average: 1,
    'medium-lean': 0.98,
    tall: 0.96,
    'tall-soft': 1.02,
    athletic: 1.06,
    'soft-athletic': 1.04,
    muscular: 1.1,
    'compact-strong': 1.06,
    broad: 1.13,
    'broad-lean': 1.1,
    solid: 1.06,
    curvy: 1.03,
    'short-curved': 1.02,
    'balanced-curved': 1.02,
    'fuller-hip': 1.03,
    'full-frame': 1.08,
    'balanced-full': 1.08,
    'plus-size': 1.13
  };
  // Limb volume follows the authored frame without implying training level.
  // Muscle definition remains exclusively controlled by milestone progress.
  var BODY_ARM_VOLUME = {
    petite: 0.92,
    lean: 0.96,
    'slim-shouldered': 0.94,
    average: 1,
    'medium-lean': 0.98,
    tall: 0.98,
    'tall-soft': 1.04,
    athletic: 1.08,
    'soft-athletic': 1.06,
    muscular: 1.18,
    'compact-strong': 1.13,
    broad: 1.14,
    'broad-lean': 1.08,
    solid: 1.13,
    curvy: 1.06,
    'short-curved': 1.06,
    'balanced-curved': 1.06,
    'fuller-hip': 1.08,
    'full-frame': 1.14,
    'balanced-full': 1.12,
    'plus-size': 1.16
  };

  var FINE_TUNE_AXES = ['vertical', 'spread', 'width', 'height'];
  var FINE_TUNE_AXIS_LIMITS = {
    vertical: { min: -20, max: 20 },
    spread: { min: -20, max: 20 },
    width: { min: -20, max: 20 },
    height: { min: -20, max: 20 }
  };
  var FINE_TUNE_TRANSLATE_STEP = 0.35;
  var FINE_TUNE_SPREAD_STEP = 0.0025;
  var FINE_TUNE_SCALE_STEP = 0.0025;
  var HISTORY_LIMIT = 200;
  var FINE_TUNE_TARGETS = [
    { key: 'head', label: 'Head', selectors: ['[data-hero-head-proportions]'], cx: 400, cy: 188 },
    { key: 'hair', label: 'Hair', slots: ['hair', 'hairline', 'hair-root', 'hair-cap'], cx: 400, cy: 166 },
    { key: 'ears', label: 'Ears', slots: ['ear-shape'], cx: 400, cy: 190 },
    { key: 'eyes', label: 'Eyes', slots: ['eye-shape'], selectors: ['[data-hero-eye-catchlights]', '[data-hero-motion="closed-eyelids"]'], cx: 400, cy: 185 },
    { key: 'eyelashes', label: 'Eyelashes', slots: ['eyelash-style'], cx: 400, cy: 184 },
    { key: 'eyebrows', label: 'Eyebrows', slots: ['eyebrow'], cx: 400, cy: 172 },
    { key: 'nose', label: 'Nose', slots: ['nose-shape'], cx: 400, cy: 196 },
    { key: 'mouth', label: 'Mouth', slots: ['mouth-style'], cx: 400, cy: 223 },
    { key: 'cheeks', label: 'Cheeks', selectors: ['[data-hero-cheek-blush]'], cx: 400, cy: 212 },
    { key: 'faceFeature', label: 'Facial details', slots: ['face-feature'], cx: 400, cy: 207 },
    { key: 'facialHair', label: 'Facial hair', slots: ['facial-hair'], cx: 400, cy: 228 },
    { key: 'body', label: 'Body', slots: [], selectors: ['[data-hero-body-fit-target="surface"]', '[data-hero-body-fit-target="chest"]', '[data-hero-body-fit-target="arm-seams"]', '[data-hero-body-fit-target="lower-body"]', '[data-hero-body-fit-target="milestone-shoes"]', '[data-hero-motion="cape-rock"]'], cx: 400, cy: 360 },
    { key: 'outfit', label: 'Outfit', slots: ['outfit-style'], cx: 400, cy: 348 },
    { key: 'accessories', label: 'Accessories/headwear', slots: ['accessory'], cx: 400, cy: 190 },
    { key: 'emblem', label: 'Emblem', slots: ['emblem'], cx: 400, cy: 338 },
    { key: 'mascot', label: 'Bruin mascot', slots: ['mascot', 'mascot-arms', 'mascot-paws'], cx: 400, cy: 302 }
  ];

  function defaultFineTuneState() {
    var tuning = {};
    for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) {
      tuning[FINE_TUNE_TARGETS[i].key] = { vertical: 0, spread: 0, width: 0, height: 0 };
    }
    return tuning;
  }

  var DEFAULTS = {
    version: SCHEMA_VERSION,
    kind: 'human',
    appearance: {
      skin: '#cf9e82',
      hairColor: '#1f140c',
      eyebrowColor: null,
      facialHairColor: null,
      hairStyle: 'short',
      eyeColor: '#1f140c',
      eyebrowStyle: 'arched',
      headStyle: 'default',
      eyeShape: 'round',
      earShape: 'oval',
      eyelashStyle: 'none',
      noseShape: 'soft',
      mouthStyle: 'smile',
      blushStyle: 'natural',
      facialHair: 'none',
      faceFeature: 'none'
    },
    body: { type: 'average' },
    outfit: {
      style: 'super-suit',
      suit: '#1F6EBD',
      capeOuter: '#15538f',
      capeInner: '#FFD100',
      accessory: 'none',
      accessories: [],
      emblem: ''
    },
    fineTune: defaultFineTuneState()
  };

  var PALETTES = {
    // Coverage spans light through deepest tones and varies undertone within
    // each range. These are appearance choices, never race labels.
    skin: ['#f8dfcf', '#f4d0c4', '#e8c8a8', '#ddb08a', '#cf9e82', '#bd8075', '#ad7953', '#9b6042', '#875a50', '#754b39', '#633f2b', '#512d22', '#452a2b', '#35241f', '#291713'],
    hair: ['#1f140c', '#3d2818', '#6a4830', '#a07050', '#c08555', '#d8b074', '#e8d090', '#704530', '#1a1a1a', '#2e2e2e', '#5e3a2f', '#854a3a', '#b85a3a', '#9a3a2a', '#d8b074', '#7a4a2f', '#2774AE', '#b7bdc8', '#eee7dd', '#66418c', '#b74f7e', '#287b7b'],
    eye: ['#1f140c', '#3a2818', '#5a4030', '#3a5a3a', '#3a5a7a', '#5a3a7a', '#7a4a3a', '#2a2a4a'],
    suit: ['#1F6EBD', '#1F8FBD', '#1FBD8F', '#5A1FBD', '#BD1F6E', '#BD8F1F', '#8FBD1F', '#1FBD1F', '#bd2a2a', '#2a4abd', '#222244', '#2a2a2a'],
    cape: ['#15538f', '#8f1515', '#15568f', '#558f15', '#558f15', '#8f8f15', '#5a158f', '#0f0f0f', '#5a5a5a', '#8f4a15', '#15568f', '#3a3a3a'],
    capeInner: ['#FFD100', '#FF8F00', '#FF1F1F', '#1FFF8F', '#8F1FFF', '#FFFFFF', '#0a0a0a', '#FFE470']
  };
  var PALETTE_COLOR_NAMES = {
    skin: {
      '#f8dfcf': 'light neutral',
      '#f4d0c4': 'light cool rosy',
      '#e8c8a8': 'light golden',
      '#ddb08a': 'light-medium golden',
      '#cf9e82': 'medium neutral',
      '#bd8075': 'medium cool rosy',
      '#ad7953': 'medium olive golden',
      '#9b6042': 'medium-deep neutral',
      '#875a50': 'deep cool rosy',
      '#754b39': 'deep neutral',
      '#633f2b': 'deep olive',
      '#512d22': 'very deep warm',
      '#452a2b': 'very deep cool',
      '#35241f': 'deepest golden neutral',
      '#291713': 'deepest neutral'
    }
  };
  var BRUIN_DEFAULTS = {
    skin: '#8b5a35',
    hairColor: '#3d2818',
    eyeColor: '#1f140c',
    bodyType: 'athletic',
    outfitStyle: 'super-suit'
  };
  var COLOR_CONTROLS = [
    { id: 'hero-cust-skin', palette: 'skin', swatchLabel: 'skin', paletteLabel: 'Preset swatches for skin', hslLabel: 'HSL sliders for skin' },
    { id: 'hero-cust-hair-color', palette: 'hair', swatchLabel: 'hair', paletteLabel: 'Preset swatches for hair', hslLabel: 'HSL sliders for hair' },
    { id: 'hero-cust-eyebrow-color', palette: 'hair', swatchLabel: 'eyebrows', paletteLabel: 'Preset swatches for eyebrows', hslLabel: 'HSL sliders for eyebrows', matchId: 'hero-cust-eyebrow-match', customId: 'hero-cust-eyebrow-custom' },
    { id: 'hero-cust-facial-hair-color', palette: 'hair', swatchLabel: 'facial hair', paletteLabel: 'Preset swatches for facial hair', hslLabel: 'HSL sliders for facial hair', matchId: 'hero-cust-facial-hair-match', customId: 'hero-cust-facial-hair-custom' },
    { id: 'hero-cust-eye-color', palette: 'eye', swatchLabel: 'eyes', paletteLabel: 'Preset swatches for eyes', hslLabel: 'HSL sliders for eyes' },
    { id: 'hero-cust-suit', palette: 'suit', swatchLabel: 'suit', paletteLabel: 'Preset swatches for suit', hslLabel: 'HSL sliders for suit' },
    { id: 'hero-cust-cape-outer', palette: 'cape', swatchLabel: 'cape and headwear', paletteLabel: 'Preset swatches for cape and headwear', hslLabel: 'HSL sliders for cape and headwear' },
    { id: 'hero-cust-cape-inner', palette: 'capeInner', swatchLabel: 'accent', paletteLabel: 'Preset swatches for accent', hslLabel: 'HSL sliders for accent' }
  ];

  function randomFrom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function weightedFrom(items) {
    var total = 0;
    for (var i = 0; i < items.length; i++) total += items[i].weight;
    var roll = Math.random() * total;
    for (var j = 0; j < items.length; j++) {
      roll -= items[j].weight;
      if (roll <= 0) return Object.prototype.hasOwnProperty.call(items[j], 'value') ? items[j].value : items[j];
    }
    var fallback = items[items.length - 1];
    return Object.prototype.hasOwnProperty.call(fallback, 'value') ? fallback.value : fallback;
  }

  function weightedValue(value, weight) {
    return { value: value, weight: weight };
  }

  function weightedValues(values, weight) {
    var items = [];
    for (var i = 0; i < values.length; i++) items.push(weightedValue(values[i], weight));
    return items;
  }

  function weightedPalette(values, commonWeight, accentWeight) {
    var items = [];
    for (var i = 0; i < values.length; i++) {
      var weight = i < commonWeight.length ? commonWeight[i] : accentWeight;
      items.push(weightedValue(values[i], weight));
    }
    return items;
  }

  function pickWeightedColor(items) {
    return weightedFrom(items);
  }

  function cheekOpacityForBlush(blushStyle, contrastTokens) {
    var base = parseFloat(contrastTokens.cheekOpacity);
    if (blushStyle === 'none') return '0';
    if (blushStyle === 'subtle') return String(base * 0.55);
    if (blushStyle === 'soft-glow') return String(base * 0.72);
    if (blushStyle === 'warm') return String(base * 0.9);
    if (blushStyle === 'bright') return String(Math.min(0.62, base * 1.2));
    return contrastTokens.cheekOpacity;
  }

  var SKIN_TONE_BANDS = [
    weightedValue(['#f8dfcf', '#f4d0c4', '#e8c8a8'], 1),
    weightedValue(['#ddb08a', '#cf9e82', '#bd8075', '#ad7953'], 1),
    weightedValue(['#9b6042', '#875a50', '#754b39', '#633f2b'], 1),
    weightedValue(['#512d22', '#452a2b', '#35241f', '#291713'], 1)
  ];
  var HAIR_COLOR_WEIGHTS = weightedPalette(PALETTES.hair, [16, 15, 13, 9, 6, 4, 3, 10, 16, 9, 13, 5, 2, 2, 3, 8, 0], 1);
  var EYE_COLOR_WEIGHTS = weightedPalette(PALETTES.eye, [12, 11, 8, 4, 4, 2, 5, 2], 2);
  var SUIT_COLOR_WEIGHTS = weightedPalette(PALETTES.suit, [14, 10, 8, 2, 3, 5, 2, 4, 8, 11, 12, 12], 1);
  var CAPE_COLOR_WEIGHTS = weightedPalette(PALETTES.cape, [13, 5, 10, 5, 5, 2, 2, 9, 8, 4, 10, 9], 1);
  var ACCENT_COLOR_WEIGHTS = weightedPalette(PALETTES.capeInner, [10, 4, 3, 2, 2, 8, 4, 8], 1);
  var BRUIN_FUR_WEIGHTS = weightedPalette(['#7a4e2f', '#8b5a35', '#6a4830', '#5c3a22', '#a06840'], [8, 10, 8, 6, 4], 2);
  var HEAD_STYLE_WEIGHTS = []
    .concat(weightedValues(['high-cheek-oval', 'broad-lower-jaw', 'compact-soft-square', 'long-full-cheek'], 6))
    .concat(weightedValues(['default', 'soft-oval', 'round', 'compact-round', 'full-cheeks', 'full-oval', 'polished-photo-oval', 'soft-full-cheek-jaw', 'long-soft-oval', 'oval', 'soft-square', 'slim-square-jaw', 'slender-soft-square', 'soft-v-jaw', 'full-straight-jaw', 'wide-soft-jaw', 'soft-round-jaw'], 8))
    .concat(weightedValues(['heart', 'diamond', 'square', 'long-tapered-jaw', 'narrow-angular-jaw', 'broad', 'narrow', 'oblong', 'tapered-oval', 'gentle-taper', 'soft-angular', 'soft-features'], 3));
  var FACE_FEATURE_WEIGHTS = []
    .concat(weightedValues(['none'], 18))
    .concat(weightedValues(['freckles', 'cheek-freckles', 'nose-freckles', 'forehead-freckles', 'beauty-mark', 'small-moles'], 2))
    .concat(weightedValues(['dimples', 'soft-dimples', 'chin-dimple', 'smile-lines', 'under-eye-lines'], 1));
  var EAR_SHAPE_WEIGHTS = []
    .concat(weightedValues(['upper-projecting', 'tapered-attached', 'gently-asymmetric'], 6))
    .concat(weightedValues(['oval', 'small-round', 'petite-lobe', 'broad-round', 'photo-rounded-lobe', 'rounded-attached', 'narrow', 'attached-lobe', 'free-lobe'], 8))
    .concat(weightedValues(['prominent', 'soft-angled', 'long-soft'], 3));
  var EYELASH_STYLE_WEIGHTS = []
    .concat(weightedValues(['none'], 18))
    .concat(weightedValues(['short-soft', 'short-dense', 'barely-there', 'subtle', 'short-natural', 'short-corner', 'short-upper', 'outer-corner'], 4))
    .concat(weightedValues(['soft-fan', 'balanced-fan', 'soft-lift', 'full-upper', 'winged', 'dense'], 2))
    .concat(weightedValues(['delicate-long', 'long-classic', 'long-doll', 'long-glam'], 1));
  var CAMPUS_FACE_ACCESSORIES = [
    weightedValue([], 34),
    weightedValue(['glasses'], 14),
    weightedValue(['rectangular-glasses'], 10),
    weightedValue(['thin-rectangular-glasses'], 9),
    weightedValue(['semi-rimless-glasses'], 8),
    weightedValue(['wireframe-glasses'], 9),
    weightedValue(['round-rim-glasses'], 8),
    weightedValue(['spectacles'], 4),
    weightedValue(['earrings'], 6),
    weightedValue(['stud-earrings'], 5),
    weightedValue(['hoop-earrings'], 5),
    weightedValue(['hair-clips'], 5),
    weightedValue(['headband'], 4),
    weightedValue(['beanie'], 4),
    weightedValue(['baseball-cap'], 4),
    weightedValue(['bucket-hat'], 2),
    weightedValue(['bandana'], 2),
    weightedValue(['over-ear-headphones'], 5),
    weightedValue(['wireless-earbuds'], 4),
    weightedValue(['wired-earbuds'], 4),
    weightedValue(['chain-necklace'], 4),
    weightedValue(['delicate-pendant-necklace'], 4),
    weightedValue(['campus-lanyard'], 4),
    weightedValue(['collar-pin'], 4),
    weightedValue(['study-badge'], 3),
    weightedValue(['glasses', 'earrings'], 5),
    weightedValue(['glasses', 'stud-earrings'], 4),
    weightedValue(['wireframe-glasses', 'hoop-earrings'], 4),
    weightedValue(['round-rim-glasses', 'hair-clips'], 4),
    weightedValue(['wireless-earbuds', 'chain-necklace'], 3),
    weightedValue(['wired-earbuds', 'campus-lanyard'], 2)
  ];
  var FACIAL_HAIR_STYLES = ENUMS.facialHair.slice();
  // These are random styling preferences, not identity labels or validation
  // rules. Manual choices and saved avatars may combine any of these traits.
  const RANDOM_FACIAL_HAIR_COMPATIBILITY = {
    hairStylesWithoutFacialHair: [
      'pixie', 'bob', 'layered-bob', 'wavy-lob', 'side-part-lob', 'flipped-lob',
      'sleek-bob-bangs', 'butterfly-layers', 'curtain-bangs', 'soft-bangs',
      'low-pony-bangs', 'long-straight', 'long-layers', 'straight-long-layers',
      'loose-waves', 'shoulder-length', 'long', 'wavy', 'curly-bob', 'curly-layers',
      'voluminous-curls', 'coily-puff', 'double-puffs', 'french-braid', 'side-braid',
      'braided-pony', 'braided-bun', 'low-twist-bun', 'bun', 'space-buns',
      'low-bun', 'messy-bun', 'high-pony', 'sleek-low-pony', 'claw-clip-updo',
      'half-up', 'pigtails', 'braided-bob', 'cheek-length-sidelocks'
    ],
    eyelashStylesWithoutFacialHair: [
      'soft-fan', 'balanced-fan', 'delicate-long', 'soft-lift', 'full-upper',
      'long-classic', 'long-doll', 'long-glam', 'winged', 'dense'
    ]
  };
  // Random generation samples appearance families before applying the narrow
  // styling preferences above. Category-level
  // weighting prevents the larger straight/short catalog from drowning out
  // textured hair, protective styles, long hair, or bald heads.
  function choiceGroupOptionValues(choiceKey, groupKey) {
    var groups = HERO_CHOICE_SETS[choiceKey].groups;
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].key === groupKey) return groups[i].options.map(function (option) { return option.value; });
    }
    return [];
  }

  var RANDOM_HAIR_FAMILY_VALUES = {
    short: choiceGroupOptionValues('hairStyle', 'short'),
    long: choiceGroupOptionValues('hairStyle', 'long'),
    textured: choiceGroupOptionValues('hairStyle', 'textured'),
    'braids-locs-tied': choiceGroupOptionValues('hairStyle', 'braids-locs-tied'),
    bald: choiceGroupOptionValues('hairStyle', 'bald')
  };
  var RANDOM_BODY_FAMILY_VALUES = {
    'narrow-medium': choiceGroupOptionValues('bodyType', 'narrow-medium'),
    'shoulder-broad': choiceGroupOptionValues('bodyType', 'shoulder-broad'),
    'curved-full': choiceGroupOptionValues('bodyType', 'curved-full')
  };
  var RANDOM_TRAIT_POLICY = {
    hairFamilies: RANDOM_HAIR_FAMILY_VALUES,
    bodyFamilies: RANDOM_BODY_FAMILY_VALUES,
    facialHairStyles: FACIAL_HAIR_STYLES.slice(),
    facialHairCompatibility: RANDOM_FACIAL_HAIR_COMPATIBILITY,
    bodyTypes: Object.keys(RANDOM_BODY_FAMILY_VALUES).reduce(function (values, key) {
      return values.concat(RANDOM_BODY_FAMILY_VALUES[key]);
    }, []),
    excludedAccessories: Object.keys(RANDOM_EXCLUDED_ACCESSORIES)
  };

  var INCLUSIVE_HAIR_FAMILIES = [
    weightedValue(RANDOM_HAIR_FAMILY_VALUES.short, 1),
    weightedValue(RANDOM_HAIR_FAMILY_VALUES.long, 1),
    weightedValue(RANDOM_HAIR_FAMILY_VALUES.textured, 1),
    weightedValue(RANDOM_HAIR_FAMILY_VALUES['braids-locs-tied'], 1),
    weightedValue(RANDOM_HAIR_FAMILY_VALUES.bald, 0.32)
  ];
  var INCLUSIVE_BODY_FAMILIES = [
    weightedValue(RANDOM_BODY_FAMILY_VALUES['narrow-medium'], 1),
    weightedValue(RANDOM_BODY_FAMILY_VALUES['shoulder-broad'], 1),
    weightedValue(RANDOM_BODY_FAMILY_VALUES['curved-full'], 1)
  ];
  var INCLUSIVE_OUTFIT_STYLE_WEIGHTS = []
    .concat(weightedValues(['hoodie', 'crewneck-sweatshirt', 'soft-tee', 'varsity-jacket', 'denim-jacket', 'flannel-overshirt', 'striped-knit', 'windbreaker', 'track-jacket', 'polo-shirt', 'collared-shirt', 'open-collar-shirt', 'oxford-shirt', 'kurta-top', 'campus-blouse', 'cardigan', 'scholar-vest', 'blazer'], 8))
    .concat(weightedValues(['lab-coat', 'utility-vest'], 2));
  var INCLUSIVE_ACCESSORY_WEIGHTS = CAMPUS_FACE_ACCESSORIES.concat([
    weightedValue(['headwrap'], 2),
    weightedValue(['draped-scarf'], 2),
    weightedValue(['headwrap', 'hoop-earrings'], 1)
  ]);
  var INCLUSIVE_FACE_RECIPE = {
    mouthStyles: ENUMS.mouthStyle,
    facialHairChance: 0.28,
    facialHairStyles: FACIAL_HAIR_STYLES,
    accessories: INCLUSIVE_ACCESSORY_WEIGHTS
  };
  var FRIENDLY_MOUTH_RANDOM_WEIGHTS = {
    'cheerful-grin': 10,
    'bright-smile': 9,
    'wide-smile': 9,
    'toothy-smile': 9,
    'photo-smile': 10,
    'warm-smile': 8,
    'soft-open-grin': 7,
    'open-smile': 7,
    'soft-smile': 7,
    'smile': 6,
    'closed-smile': 5,
    'excited-smile': 5,
    'small-smile': 5,
    'grin': 4,
    'full-lips': 3,
    'soft-full-lips': 3,
    'rounded-cupid-bow': 6,
    'full-lower-lip': 6,
    'wide-soft-lips': 6,
    'asymmetric-soft-smile': 7,
    'neutral': 1
  };
  var MILESTONE_TIERS = ['none', 'bronze', 'silver', 'gold', 'diamond', 'infinity'];
  // "Earn your gear": showpiece accessories unlock as the learner climbs SE Gym
  // milestone tiers. Items not listed here are always available. The current tier
  // comes from window.SEGymHeroMilestone, which se-gym.html sets in refreshLibrary()
  // from total exercise attempts. Ranks via MILESTONE_TIERS.
  var GATED_ACCESSORIES = {
    'utility-belt': 'bronze',
    'hero-cape-clasp': 'silver',
    'halo': 'gold',
    'crown': 'diamond'
  };
  MILESTONE_ACCESSORY_REWARDS.forEach(reward => { GATED_ACCESSORIES[reward.value] = reward.tier; });
  var MILESTONE_TIER_LABELS = {
    none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', diamond: 'Diamond', infinity: 'Infinity'
  };
  function tierRank(tier) {
    var i = MILESTONE_TIERS.indexOf(tier);
    return i < 0 ? 0 : i;
  }
  function currentMilestoneTier() {
    var t = (typeof window !== 'undefined' && window.SEGymHeroMilestone) ? String(window.SEGymHeroMilestone) : 'none';
    return MILESTONE_TIERS.indexOf(t) === -1 ? 'none' : t;
  }
  // Locked when the user's current tier ranks below the accessory's required tier.
  function accessoryLocked(accessoryValue, tier) {
    // Feature flag: when avatar gating is off, nothing is locked.
    if (typeof window !== 'undefined' && window.SEGymFeatures && window.SEGymFeatures.avatarGating === false) return false;
    var req = GATED_ACCESSORIES[accessoryValue];
    if (!req) return false;
    return tierRank(tier || currentMilestoneTier()) < tierRank(req);
  }
  // Milestones remain the product-facing reward tiers; the arm renderer uses a
  // linear 0-100 strength rig so progress can blend between authored targets.
  var MILESTONE_MUSCLE_STRENGTH = {
    none: 0,
    bronze: 20,
    silver: 40,
    gold: 60,
    diamond: 80,
    infinity: 100
  };
  var MUSCLE_TEMPLATE_TIERS = ['none', 'bronze', 'silver', 'gold', 'diamond', 'infinity'];
  var MUSCLE_STRENGTH_TIERS = MUSCLE_TEMPLATE_TIERS.map(function (tier) {
    return { tier: tier, strength: MILESTONE_MUSCLE_STRENGTH[tier] };
  });
  var MILESTONE_TOKENS = {
    none: {
      metal: '#b7793c',
      metalLight: '#f5d2a5',
      metalDark: '#6b3e1d',
      glow: '#f5a35c',
      jewel: '#f2a45d'
    },
    bronze: {
      metal: '#b7793c',
      metalLight: '#f5d2a5',
      metalDark: '#6b3e1d',
      glow: '#f2a45d',
      jewel: '#f0a15b'
    },
    silver: {
      metal: '#c8d0d9',
      metalLight: '#f8fbff',
      metalDark: '#677381',
      glow: '#c8e4f4',
      jewel: '#8fc7e8'
    },
    gold: {
      metal: '#ffd100',
      metalLight: '#fff6ad',
      metalDark: '#9a6b00',
      glow: '#ffd86f',
      jewel: '#ffbf3a'
    },
    diamond: {
      metal: '#bdefff',
      metalLight: '#ffffff',
      metalDark: '#237a9d',
      glow: '#a7f4ff',
      jewel: '#74dcff'
    },
    infinity: {
      metal: '#8b5cf6',
      metalLight: '#f5e8ff',
      metalDark: '#4c1d95',
      glow: '#c084fc',
      jewel: '#7c3aed'
    }
  };
  function cleanAccessories(values) {
    if (!Array.isArray(values)) return [];
    var seen = {};
    var cleaned = [];
    for (var i = 0; i < values.length; i++) {
      var value = canonicalChoiceValue('accessory', values[i]);
      if (typeof value !== 'string' || value === 'none') continue;
      if (ENUMS.accessory.indexOf(value) === -1 || seen[value]) continue;
      seen[value] = true;
      cleaned.push(value);
    }
    return cleaned;
  }

  function getAccessories(outfit) {
    if (!outfit) return [];
    if (Array.isArray(outfit.accessories)) return cleanAccessories(outfit.accessories);
    return cleanAccessories([outfit.accessory || 'none']);
  }

  function firstSelected(accessories, priority) {
    for (var i = 0; i < priority.length; i++) {
      if (accessories.indexOf(priority[i]) !== -1) return priority[i];
    }
    return null;
  }

  function isHearingAid(accessory) {
    return HEARING_AID_ACCESSORY_PRIORITY.indexOf(accessory) !== -1;
  }

  function hearingAidCanRemainUnderAudio(first, second) {
    return Boolean(
      (isHearingAid(first) && EAR_CONCEALING_AUDIO_ACCESSORIES[second])
      || (isHearingAid(second) && EAR_CONCEALING_AUDIO_ACCESSORIES[first])
    );
  }

  function exclusiveAccessoryFamily(accessory) {
    if (FACE_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return FACE_ACCESSORY_PRIORITY;
    if (HEAD_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return HEAD_ACCESSORY_PRIORITY;
    if (EAR_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return EAR_ACCESSORY_PRIORITY;
    if (AUDIO_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return AUDIO_ACCESSORY_PRIORITY;
    if (NECK_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return NECK_ACCESSORY_PRIORITY;
    if (BAG_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return BAG_ACCESSORY_PRIORITY;
    if (COMPANION_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return COMPANION_ACCESSORY_PRIORITY;
    if (AURA_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return AURA_ACCESSORY_PRIORITY;
    return null;
  }

  function accessoryIsConcealedByHeadwear(accessory, headwear) {
    if (!accessory || !headwear) return false;
    if (accessory === 'hair-clips') return !!HAIR_CLIP_CONCEALING_ACCESSORIES[headwear];
    if (accessory === 'forehead-jewel') return !!FOREHEAD_DETAIL_CONCEALING_ACCESSORIES[headwear];
    if (EAR_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return !!EAR_COVERING_ACCESSORIES[headwear];
    if (CONCEALED_AUDIO_ACCESSORIES[accessory]) return !!EAR_COVERING_ACCESSORIES[headwear];
    if (NECK_ACCESSORY_PRIORITY.indexOf(accessory) !== -1) return !!NECK_COVERING_ACCESSORIES[headwear];
    return false;
  }

  function accessoryIsConcealedByWearables(accessory, headwear, audio) {
    if (accessoryIsConcealedByHeadwear(accessory, headwear)) return true;
    return Boolean(
      audio
      && EAR_CONCEALING_AUDIO_ACCESSORIES[audio]
      && EAR_ACCESSORY_PRIORITY.indexOf(accessory) !== -1
    );
  }

  function hairStyleSupportsHairClips(hairStyle) {
    if (hairStyle === undefined || hairStyle === null) return true;
    return !HAIR_CLIP_INCOMPATIBLE_STYLES[canonicalChoiceValue('hairStyle', hairStyle)];
  }

  function getCompositedAccessories(accessories, hairStyle) {
    var selected = cleanAccessories(accessories);
    if (!hairStyleSupportsHairClips(hairStyle)) {
      selected = selected.filter(function (accessory) { return accessory !== 'hair-clips'; });
    }
    var composited = [];
    var face = firstSelected(selected, FACE_ACCESSORY_PRIORITY);
    var head = firstSelected(selected, HEAD_ACCESSORY_PRIORITY);
    var audio = firstSelected(selected, AUDIO_ACCESSORY_PRIORITY);
    if (face) composited.push(face);
    if (head) composited.push(head);
    var ear = firstSelected(selected, EAR_ACCESSORY_PRIORITY);
    if (ear && !accessoryIsConcealedByWearables(ear, head, audio)) composited.push(ear);
    if (audio && !accessoryIsConcealedByWearables(audio, head, audio)) composited.push(audio);
    var neck = firstSelected(selected, NECK_ACCESSORY_PRIORITY);
    if (neck && !accessoryIsConcealedByWearables(neck, head, audio)) composited.push(neck);
    var bag = firstSelected(selected, BAG_ACCESSORY_PRIORITY);
    if (bag) composited.push(bag);
    const companion = firstSelected(selected, COMPANION_ACCESSORY_PRIORITY);
    if (companion) composited.push(companion);
    const aura = firstSelected(selected, AURA_ACCESSORY_PRIORITY);
    if (aura) composited.push(aura);
    for (var i = 0; i < DETAIL_ACCESSORY_PRIORITY.length; i++) {
      var detail = DETAIL_ACCESSORY_PRIORITY[i];
      if (
        AUDIO_ACCESSORY_PRIORITY.indexOf(detail) !== -1
        || NECK_ACCESSORY_PRIORITY.indexOf(detail) !== -1
        || BAG_ACCESSORY_PRIORITY.indexOf(detail) !== -1
        || AURA_ACCESSORY_PRIORITY.indexOf(detail) !== -1
      ) continue;
      if (accessoryIsConcealedByWearables(detail, head, audio)) continue;
      if (selected.indexOf(detail) !== -1) composited.push(detail);
    }
    return composited;
  }

  function getRetainedAccessories(accessories, hairStyle) {
    var selected = cleanAccessories(accessories);
    var retained = getCompositedAccessories(selected, hairStyle);
    var aid = firstSelected(selected, HEARING_AID_ACCESSORY_PRIORITY);
    var audio = firstSelected(selected, AUDIO_ACCESSORY_PRIORITY);
    // Covering an assistive device changes its visibility, not the saved choice.
    // Earbuds still occupy the same ear placement and remain mutually exclusive.
    if (aid && (audio === aid || hearingAidCanRemainUnderAudio(aid, audio)) && retained.indexOf(aid) === -1) {
      retained.push(aid);
    }
    return retained;
  }

  function randomSkinTone() {
    return randomFrom(weightedFrom(SKIN_TONE_BANDS));
  }

  function randomHairStyle() {
    return randomFrom(weightedFrom(INCLUSIVE_HAIR_FAMILIES));
  }

  function randomFacialHair(recipe) {
    recipe = recipe || INCLUSIVE_FACE_RECIPE;
    if (!recipe.facialHairChance || Math.random() >= recipe.facialHairChance) return 'none';
    var styles = (recipe.facialHairStyles || ['stubble']).slice();
    ['neat-mustache', 'soft-beard-shadow', 'rounded-goatee'].forEach(function (style) {
      if (styles.indexOf(style) === -1) styles.push(style);
    });
    var style = randomFrom(styles);
    return style === 'none' ? 'stubble' : style;
  }

  function randomAccessories(recipe) {
    return cleanAccessories(weightedFrom((recipe && recipe.accessories) || INCLUSIVE_ACCESSORY_WEIGHTS))
      .filter(function (accessory) { return !RANDOM_EXCLUDED_ACCESSORIES[accessory]; });
  }

  function compatibleRandomFacialHair(appearance) {
    const policy = RANDOM_FACIAL_HAIR_COMPATIBILITY;
    if (policy.hairStylesWithoutFacialHair.indexOf(appearance.hairStyle) !== -1
        || policy.eyelashStylesWithoutFacialHair.indexOf(appearance.eyelashStyle) !== -1) {
      return 'none';
    }
    return appearance.facialHair;
  }

  function randomMouthStyle(recipe) {
    var seen = {};
    var styles = (recipe && recipe.mouthStyles && recipe.mouthStyles.length ? recipe.mouthStyles : ['smile']).slice();
    ['bright-smile', 'wide-smile', 'toothy-smile', 'photo-smile', 'cheerful-grin', 'warm-smile', 'soft-open-grin', 'closed-smile', 'small-smile', 'soft-full-lips', 'open-smile', 'excited-smile'].forEach(function (style) {
      if (styles.indexOf(style) === -1) styles.push(style);
    });
    var weighted = [];
    for (var i = 0; i < styles.length; i++) {
      var style = styles[i];
      if (ENUMS.mouthStyle.indexOf(style) === -1 || seen[style]) continue;
      seen[style] = true;
      weighted.push(weightedValue(style, FRIENDLY_MOUTH_RANDOM_WEIGHTS[style] || 3));
    }
    return weightedFrom(weighted.length ? weighted : [weightedValue('smile', 1)]);
  }

  function randomEyelashStyle(heroKind) {
    if (normalizeHeroKind(heroKind) === 'bruin') return 'none';
    return weightedFrom(EYELASH_STYLE_WEIGHTS);
  }


  function normalizeHeroKind(value) {
    return ENUMS.heroKind.indexOf(value) !== -1 ? value : 'human';
  }

  // The fixed portrait uses the shared rig without inheriting editable traits.
  // Preserve form traits so switching back to Human restores them.
  function tobiasAvatar() {
    var state = JSON.parse(JSON.stringify(DEFAULTS));
    state.kind = 'tobias';
    state.appearance.skin = '#edbea5';
    state.appearance.hairColor = '#897257';
    state.appearance.hairStyle = 'bald';
    state.appearance.eyeColor = '#698b94';
    state.outfit.suit = '#009bb7';
    state.outfit.capeOuter = '#075973';
    return state;
  }


  function normalizeFineTuneValue(value, axis) {
    var limits = FINE_TUNE_AXIS_LIMITS[axis] || { min: -3, max: 3 };
    var number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return clampNumber(Math.round(number), limits.min, limits.max);
  }

  function normalizeFineTuneState(value) {
    var normalized = defaultFineTuneState();
    if (!value || typeof value !== 'object') return normalized;
    for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) {
      var key = FINE_TUNE_TARGETS[i].key;
      var source = value[key];
      if (!source || typeof source !== 'object') continue;
      for (var a = 0; a < FINE_TUNE_AXES.length; a++) {
        var axis = FINE_TUNE_AXES[a];
        normalized[key][axis] = normalizeFineTuneValue(source[axis], axis);
      }
    }
    return normalized;
  }

  function isFineTuneStateValid(value) {
    if (value === undefined) return true;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    var allowedTargets = {};
    for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) allowedTargets[FINE_TUNE_TARGETS[i].key] = true;
    for (var key in value) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
      if (!allowedTargets[key]) return false;
      var target = value[key];
      if (!target || typeof target !== 'object' || Array.isArray(target)) return false;
      for (var axis in target) {
        if (!Object.prototype.hasOwnProperty.call(target, axis)) continue;
        if (FINE_TUNE_AXES.indexOf(axis) === -1) return false;
        var axisValue = target[axis];
        var limits = FINE_TUNE_AXIS_LIMITS[axis];
        if (typeof axisValue !== 'number' || !Number.isFinite(axisValue)) return false;
        if (Math.round(axisValue) !== axisValue || axisValue < limits.min || axisValue > limits.max) return false;
      }
    }
    return true;
  }

  function normalizeAvatar(obj) {
    if (!obj || !obj.outfit) return obj;
    obj.kind = normalizeHeroKind(obj.kind);
    if (obj.appearance) {
      // Accept legacy identity metadata during validation, then migrate it out
      // of the trait-only model before rendering or saving again.
      delete obj.appearance.presentation;
      // Missing colors in version 1 saves retain the original match-hair behavior.
      if (obj.appearance.eyebrowColor === undefined) obj.appearance.eyebrowColor = null;
      if (obj.appearance.facialHairColor === undefined) obj.appearance.facialHairColor = null;
      obj.appearance.hairStyle = canonicalChoiceValue('hairStyle', obj.appearance.hairStyle);
      if (obj.appearance.eyeShape !== undefined) obj.appearance.eyeShape = canonicalChoiceValue('eyeShape', obj.appearance.eyeShape);
      if (obj.appearance.headStyle === undefined) obj.appearance.headStyle = 'default';
      obj.appearance.headStyle = canonicalChoiceValue('headStyle', obj.appearance.headStyle);
      if (obj.appearance.eyeShape === undefined) obj.appearance.eyeShape = 'round';
      if (obj.appearance.earShape === undefined) obj.appearance.earShape = 'oval';
      obj.appearance.earShape = canonicalChoiceValue('earShape', obj.appearance.earShape);
      if (obj.appearance.eyelashStyle === undefined) obj.appearance.eyelashStyle = 'none';
      if (obj.appearance.noseShape === undefined) obj.appearance.noseShape = 'soft';
      if (obj.appearance.mouthStyle === undefined) obj.appearance.mouthStyle = 'smile';
      if (obj.appearance.blushStyle === undefined) obj.appearance.blushStyle = 'natural';
      if (obj.appearance.facialHair === undefined) obj.appearance.facialHair = 'none';
      if (obj.appearance.faceFeature === undefined) obj.appearance.faceFeature = 'none';
      obj.appearance.faceFeature = canonicalChoiceValue('faceFeature', obj.appearance.faceFeature);
    }
    var accessories = getRetainedAccessories(
      getAccessories(obj.outfit),
      obj.appearance && obj.appearance.hairStyle
    );
    obj.outfit.accessories = accessories;
    obj.outfit.accessory = accessories[0] || 'none';
    if (obj.body) obj.body.type = canonicalChoiceValue('bodyType', obj.body.type);
    if (obj.outfit.style === undefined) obj.outfit.style = DEFAULTS.outfit.style;
    obj.fineTune = normalizeFineTuneState(obj.fineTune);
    return obj;
  }

  function randomAvatar(_legacyPresentation, kind) {
    var heroKind = normalizeHeroKind(kind);
    if (heroKind === 'tobias') return tobiasAvatar();
    // `presentation` remains in the call signature for backward compatibility,
    // but no trait is selected from a gender-coded bundle.
    var recipe = INCLUSIVE_FACE_RECIPE;
    var accessories = heroKind === 'bruin' ? [] : randomAccessories(recipe);
    var avatar = {
      version: SCHEMA_VERSION,
      kind: heroKind,
      appearance: {
        skin: heroKind === 'bruin' ? pickWeightedColor(BRUIN_FUR_WEIGHTS) : randomSkinTone(),
        hairColor: heroKind === 'bruin' ? '#3d2818' : pickWeightedColor(HAIR_COLOR_WEIGHTS),
        hairStyle: heroKind === 'bruin' ? 'bald' : randomHairStyle(),
        eyeColor: heroKind === 'bruin' ? '#1f140c' : pickWeightedColor(EYE_COLOR_WEIGHTS),
        eyebrowStyle: weightedFrom(weightedValues(['arched', 'straight', 'soft-arched', 'rounded', 'light-straight', 'full-straight', 'tapered-straight'], 4).concat(weightedValues(['thick', 'thin', 'angular', 'expressive-raised'], 2))),
        headStyle: weightedFrom(HEAD_STYLE_WEIGHTS),
        eyeShape: randomFrom(ENUMS.eyeShape),
        earShape: heroKind === 'bruin' ? 'oval' : weightedFrom(EAR_SHAPE_WEIGHTS),
        eyelashStyle: randomEyelashStyle(heroKind),
        noseShape: randomFrom(ENUMS.noseShape),
        mouthStyle: randomMouthStyle(recipe),
        blushStyle: weightedFrom([weightedValue('natural', 5), weightedValue('subtle', 3), weightedValue('soft-glow', 3), weightedValue('warm', 2), weightedValue('bright', 1), weightedValue('none', 1)]),
        facialHair: heroKind === 'bruin' ? 'none' : randomFacialHair(recipe),
        faceFeature: heroKind === 'bruin' ? 'none' : weightedFrom(FACE_FEATURE_WEIGHTS)
      },
      body: { type: heroKind === 'bruin' ? 'athletic' : randomFrom(weightedFrom(INCLUSIVE_BODY_FAMILIES)) },
      outfit: {
        style: heroKind === 'bruin' ? 'super-suit' : weightedFrom(INCLUSIVE_OUTFIT_STYLE_WEIGHTS),
        suit: pickWeightedColor(SUIT_COLOR_WEIGHTS),
        capeOuter: pickWeightedColor(CAPE_COLOR_WEIGHTS),
        capeInner: pickWeightedColor(ACCENT_COLOR_WEIGHTS),
        accessory: accessories[0] || 'none',
        accessories: accessories,
        emblem: ''
      }
    };
    avatar.appearance.facialHair = compatibleRandomFacialHair(avatar.appearance);
    return normalizeAvatar(avatar);
  }

  function clampByte(n) { return Math.max(0, Math.min(255, Math.round(n))); }

  function lighten(hex, pct) {
    var c = hex.replace('#', '');
    var r = parseInt(c.substr(0, 2), 16);
    var g = parseInt(c.substr(2, 2), 16);
    var b = parseInt(c.substr(4, 2), 16);
    var lr = clampByte(r + (255 - r) * pct);
    var lg = clampByte(g + (255 - g) * pct);
    var lb = clampByte(b + (255 - b) * pct);
    return '#' + [lr, lg, lb].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function darken(hex, pct) {
    var c = hex.replace('#', '');
    var r = parseInt(c.substr(0, 2), 16);
    var g = parseInt(c.substr(2, 2), 16);
    var b = parseInt(c.substr(4, 2), 16);
    var dr = clampByte(r * (1 - pct));
    var dg = clampByte(g * (1 - pct));
    var db = clampByte(b * (1 - pct));
    return '#' + [dr, dg, db].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function hexToRgb(hex) {
    var c = (hex || '#000000').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    return {
      r: parseInt(c.substr(0, 2), 16) || 0,
      g: parseInt(c.substr(2, 2), 16) || 0,
      b: parseInt(c.substr(4, 2), 16) || 0
    };
  }

  function rgbToHex(rgb) {
    return '#' + [rgb.r, rgb.g, rgb.b].map(function (v) {
      return clampByte(v).toString(16).padStart(2, '0');
    }).join('');
  }

  function clampPercent(n) {
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function normalizeHue(n) {
    var h = Math.round(Number(n) || 0) % 360;
    return h < 0 ? h + 360 : h;
  }

  function rgbToHsl(rgb) {
    var r = rgb.r / 255;
    var g = rgb.g / 255;
    var b = rgb.b / 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var h = 0;
    var s = 0;
    var l = (max + min) / 2;
    var d = max - min;

    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d) + (g < b ? 6 : 0);
      else if (max === g) h = ((b - r) / d) + 2;
      else h = ((r - g) / d) + 4;
      h *= 60;
    }

    return {
      h: normalizeHue(h),
      s: clampPercent(s * 100),
      l: clampPercent(l * 100)
    };
  }

  function hslToRgb(h, s, l) {
    var hue = normalizeHue(h) / 360;
    var sat = clampPercent(s) / 100;
    var light = clampPercent(l) / 100;

    if (sat === 0) {
      var gray = clampByte(light * 255);
      return { r: gray, g: gray, b: gray };
    }

    function hueToRgb(p, q, t) {
      var next = t;
      if (next < 0) next += 1;
      if (next > 1) next -= 1;
      if (next < 1 / 6) return p + (q - p) * 6 * next;
      if (next < 1 / 2) return q;
      if (next < 2 / 3) return p + (q - p) * (2 / 3 - next) * 6;
      return p;
    }

    var q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
    var p = 2 * light - q;
    return {
      r: clampByte(hueToRgb(p, q, hue + 1 / 3) * 255),
      g: clampByte(hueToRgb(p, q, hue) * 255),
      b: clampByte(hueToRgb(p, q, hue - 1 / 3) * 255)
    };
  }

  function hexToHsl(hex) {
    return rgbToHsl(hexToRgb(hex));
  }

  function hslToHex(hsl) {
    return rgbToHex(hslToRgb(hsl.h, hsl.s, hsl.l));
  }

  function mix(hexA, hexB, amountB) {
    var a = hexToRgb(hexA);
    var b = hexToRgb(hexB);
    var t = Math.max(0, Math.min(1, amountB));
    return rgbToHex({
      r: a.r * (1 - t) + b.r * t,
      g: a.g * (1 - t) + b.g * t,
      b: a.b * (1 - t) + b.b * t
    });
  }

  function relativeLuminance(hex) {
    var rgb = hexToRgb(hex);
    function channel(v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    return channel(rgb.r) * 0.2126 + channel(rgb.g) * 0.7152 + channel(rgb.b) * 0.0722;
  }

  function contrastRatio(hexA, hexB) {
    var a = relativeLuminance(hexA);
    var b = relativeLuminance(hexB);
    var lighter = Math.max(a, b);
    var darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function firstContrastColor(candidates, adjacent, minRatio) {
    var best = candidates[0];
    var bestRatio = contrastRatio(best, adjacent);
    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      var ratio = contrastRatio(candidate, adjacent);
      if (ratio >= minRatio) return candidate;
      if (ratio > bestRatio) {
        best = candidate;
        bestRatio = ratio;
      }
    }
    return best;
  }

  function firstContrastColorAgainstAll(candidates, adjacents, minRatio) {
    var best = candidates[0];
    var bestScore = 0;
    for (var i = 0; i < candidates.length; i++) {
      var candidate = candidates[i];
      var score = Infinity;
      for (var j = 0; j < adjacents.length; j++) {
        score = Math.min(score, contrastRatio(candidate, adjacents[j]));
      }
      if (score >= minRatio) return candidate;
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    return best;
  }

  function skinRelativeAccent(base, accent, amount, maxRatio) {
    var t = Math.max(0, Math.min(1, amount));
    var result = mix(base, accent, t);
    while (t > 0.06 && contrastRatio(result, base) > maxRatio) {
      t -= 0.04;
      result = mix(base, accent, t);
    }
    return result;
  }

  function avatarContrastTokens(skin, hair) {
    var skinLum = relativeLuminance(skin);
    var hairLum = relativeLuminance(hair);
    var skinShadow = darken(skin, 0.22);
    var skinRamp = [skin, skinShadow];
    var darkSkin = skinLum < 0.24;
    var deepSkin = skinLum < 0.13;
    var darkHair = hairLum < 0.18;
    var featureTarget = darkSkin ? 3.12 : 3;
    var compactTarget = darkSkin ? 3.35 : 3;
    var warmHighlight = firstContrastColorAgainstAll(
      darkSkin
        ? [
          mix(skin, '#d4a47d', 0.62),
          '#b08a69',
          mix(skin, '#f1c27d', 0.72),
          '#d7b08b',
          '#f4d7b5'
        ]
        : [
          mix(lighten(skin, 0.28), '#f1c27d', 0.08),
          lighten(skin, 0.38),
          mix(skin, '#ffffff', 0.5)
        ],
      [skin],
      darkSkin ? 2.2 : 1.35
    );
    // Deep complexions need a warm midtone plane between the key light and
    // jaw shadow. Darkening this stop flattened the face into one value;
    // lifting it locally preserves volume without changing the chosen base.
    var skinMid = darkSkin
      ? mix(skin, warmHighlight, deepSkin ? 0.13 : 0.09)
      : mix(skin, skinShadow, 0.24);
    var hairHighlight = darkHair
      ? mix(lighten(hair, darkSkin ? 0.48 : 0.38), '#8a6748', darkSkin ? 0.22 : 0.12)
      : lighten(hair, 0.35);
    var deepFeatureCandidates = [
      '#000000',
      '#2a1710',
      '#3a2014',
      '#8a6a55',
      mix(skin, '#d4a47d', 0.66),
      mix(skin, '#f1c27d', 0.72),
      '#b08a69',
      '#d7b08b',
      '#f4d7b5',
      '#ffffff'
    ];
    var faceLine = firstContrastColorAgainstAll(
      darkSkin
        ? deepFeatureCandidates
        : ['#000000', darken(skin, 0.46), '#7a4a2a', darken(skin, 0.62), '#3a1408', '#ffffff'],
      skinRamp,
      featureTarget
    );
    var faceMark = firstContrastColorAgainstAll(
      darkSkin
        ? ['#000000', '#2a1710', '#3a2014', mix(skin, '#f1c27d', 0.76), '#b08a69', '#d7b08b', '#f4d7b5', '#fff7ed', '#ffffff']
        : ['#000000', '#7a4a2a', '#3a1408', darken(skin, 0.52), darken(skin, 0.65), '#ffffff'],
      skinRamp,
      compactTarget
    );
    var hairRim = firstContrastColorAgainstAll(
      darkHair || contrastRatio(hair, skin) < 2.4
        ? [
          mix(hair, '#b08a69', deepSkin ? 0.62 : 0.52),
          '#8a6a55',
          mix(skin, '#f1c27d', 0.7),
          '#b08a69',
          '#f1c27d',
          '#f7ead7'
        ]
        : [darken(hair, 0.45), lighten(hair, 0.42), '#241208'],
      darkSkin ? [skin, hair] : [skin],
      darkSkin ? 3 : 2.65
    );
    var glassesFrame = firstContrastColorAgainstAll(
      darkSkin
        ? ['#dce8f7', '#f1c46b', '#ffffff', '#203040', '#111827', '#000000']
        : ['#203040', '#111827', '#000000', '#dce8f7', '#f1c46b', '#ffffff'],
      [skin],
      3
    );
    var glassesFrameDark = firstContrastColorAgainstAll(
      darkSkin
        ? ['#f8fbff', '#dce8f7', '#ffffff', '#203040', '#0d1a24', '#000000']
        : ['#0d1a24', '#203040', '#000000', '#f8fbff', '#dce8f7', '#ffffff'],
      [skin],
      3
    );
    var metalFrame = firstContrastColorAgainstAll(
      darkSkin
        ? ['#f1c46b', '#fff2b8', '#ffffff', '#b88030', '#593100', '#000000']
        : ['#b88030', '#593100', '#000000', '#f1c46b', '#fff2b8', '#ffffff'],
      [skin],
      3
    );
    var cheek = darkSkin
      ? skinRelativeAccent(skin, '#9a665d', deepSkin ? 0.32 : 0.28, 1.8)
      : skinRelativeAccent(skin, '#e07a68', skinLum > 0.65 ? 0.34 : 0.28, 1.85);
    var skinScatter = darkSkin
      ? skinRelativeAccent(skin, '#a14e47', deepSkin ? 0.22 : 0.16, 1.75)
      : skinRelativeAccent(skin, '#e07a68', skinLum > 0.65 ? 0.2 : 0.16, 1.65);
    var mouthFill = darkSkin
      ? skinRelativeAccent(skinShadow, '#5a2418', deepSkin ? 0.24 : 0.18, 1.75)
      : '#5a2418';
    // Anatomical edges stay warm and dark; the accessibility-oriented faceLine
    // token may become light on deep skin and would create bright feature rings.
    var faceEdgeInk = mix(skin, '#231411', 0.68);
    // Short anatomical accents remain readable at thumbnail size. Keep the
    // darker form ink for shading; only selected creases use this contrast.
    const faceAccent = firstContrastColorAgainstAll(
      [faceEdgeInk, mix(skin, '#231411', 0.9), warmHighlight, '#f4d7b5'], skinRamp, 3
    );
    var lipSeam = mix(mouthFill, '#170d0c', 0.4);
    var mouthLine = darkSkin
      ? firstContrastColorAgainstAll(['#f1c27d', '#e0a080', '#fff2b8', '#ffffff', '#3a1408', '#000000'], skinRamp, compactTarget)
      : firstContrastColorAgainstAll(['#3a1408', '#000000', '#ffffff'], skinRamp, compactTarget);
    // Small facial surfaces need their own lit pigment. Keeping every accent
    // close to the base skin color loses the nose and closed lips once the
    // SVG gradients, masks, and antialiasing are composited at hero size.
    var lipFill = darkSkin
      ? skinRelativeAccent(skin, '#b97679', deepSkin ? 0.52 : 0.38, 2.7)
      : skinRelativeAccent(skin, '#b85a55', skinLum > 0.65 ? 0.42 : 0.34, 2.2);
    var lipShadow = darkSkin ? mix(lipFill, mix(skinShadow, '#633742', 0.42), 0.39) : mix(lipFill, '#7a2e2e', 0.42);
    var lipHighlight = darkSkin
      ? skinRelativeAccent(lipFill, mix(warmHighlight, '#edb8af', 0.44), 0.78, 1.45)
      : skinRelativeAccent(lipFill, '#ffd0bc', 0.34, 1.55);
    // A thin closed lip needs a compact reflection that survives subpixel
    // coverage; wider lip surfaces keep the softer pigment highlight above.
    var lipReflection = darkSkin
      ? skinRelativeAccent(lipHighlight, '#ffe6cc', 0.14, 1.25)
      : lipHighlight;
    var eyebrow = contrastRatio(hair, skin) < 3
      ? firstContrastColorAgainstAll([hairRim, faceLine, lighten(hair, 0.58), mix(hair, '#f1c27d', 0.38), darken(hair, 0.5)], skinRamp, featureTarget)
      : hair;
    var skinHighlightSoft = darkSkin
      ? mix(skin, warmHighlight, deepSkin ? 0.52 : 0.4)
      : mix(skin, '#fff2df', 0.2);
    // Local form light separates the human cheek, bridge and forehead planes
    // while the larger midtone and shadow areas retain the chosen complexion.
    var faceFormLight = darkSkin
      ? mix(skin, warmHighlight, deepSkin ? 0.78 : 0.6)
      : mix(skin, '#fff2df', 0.26);
    var handHighlight = skinRelativeAccent(skin, skinHighlightSoft, deepSkin ? 0.34 : 0.42, 1.45);
    var noseFill = mix(skin, faceLine, darkSkin ? 0.38 : 0.46);
    var noseHighlight = darkSkin
      ? mix(skin, warmHighlight, deepSkin ? 0.9 : 0.75)
      : skinRelativeAccent(skin, warmHighlight, 0.24, 1.38);
    var hairSpecular = darkHair
      ? mix(hairHighlight, '#fff4e8', 0.12)
      : mix(hairHighlight, '#ffffff', 0.2);
    var skinAmbient = darkSkin
      ? mix(skin, '#7c7180', deepSkin ? 0.18 : 0.14)
      : mix(skin, '#ffe6cc', 0.14);
    var facePlaneShadow = deepSkin
      ? mix(skinShadow, '#000000', 0.24)
      : (darkSkin ? mix(skinShadow, '#2a1710', 0.06) : darken(skin, 0.2));
    var jawLine = firstContrastColorAgainstAll(
      darkSkin
        ? [faceLine, '#b08a69', mix(skin, '#f1c27d', 0.68), '#f4d7b5']
        : [darken(skin, 0.42), '#7a4a2a', darken(skin, 0.58)],
      skinRamp,
      darkSkin ? 2.8 : 2.35
    );

    return {
      skinMid: skinMid,
      skinAmbient: skinAmbient,
      skinScatter: skinScatter,
      skinShadow: skinShadow,
      skinHighlight: warmHighlight,
      skinHighlightSoft: skinHighlightSoft,
      faceFormLight: faceFormLight,
      faceEdgeInk: faceEdgeInk,
      faceAccent: faceAccent,
      lipSeam: lipSeam,
      faceLine: faceLine,
      faceShadow: darkSkin ? mix(skinShadow, faceLine, 0.38) : darken(skin, 0.35),
      facePlaneShadow: facePlaneShadow,
      jawLine: jawLine,
      faceMark: faceMark,
      noseFill: noseFill,
      noseHighlight: noseHighlight,
      handHighlight: handHighlight,
      cheek: cheek,
      mouthFill: mouthFill,
      mouthLine: mouthLine,
      lipFill: lipFill,
      lipShadow: lipShadow,
      lipHighlight: lipHighlight,
      lipReflection: lipReflection,
      lipSurfaceGain: darkSkin ? (deepSkin ? '1.6' : '1.3') : '1',
      eyebrow: eyebrow,
      hairHighlight: hairHighlight,
      hairSpecular: hairSpecular,
      hairRim: hairRim,
      hairShadow: hairLum < 0.28 ? 'rgba(0, 0, 0, 0.42)' : 'rgba(53, 31, 15, 0.24)',
      featureRim: darkSkin ? 'rgba(255, 226, 185, 0.72)' : 'rgba(44, 21, 8, 0.22)',
      featureShadow: darkSkin ? 'rgba(0, 0, 0, 0.44)' : 'rgba(0, 47, 82, 0.18)',
      noseOpacity: darkSkin ? '0.58' : '0.46',
      noseBridgeOpacity: darkSkin ? '0.26' : '0.2',
      nosePlaneOpacity: darkSkin ? '0.3' : '0.24',
      noseHighlightOpacity: darkSkin ? (deepSkin ? '0.36' : '0.33') : '0.34',
      nostrilOpacity: darkSkin ? '0.56' : '0.46',
      cheekOpacity: darkSkin ? '0.16' : '0.24',
      contourOpacity: darkSkin ? '0.38' : '0.18',
      subtleLineOpacity: darkSkin ? '0.16' : '0.14',
      smileCreaseOpacity: darkSkin ? '0.07' : '0.08',
      faceDetailLineOpacity: darkSkin ? '0.09' : '0.1',
      underEyeLineOpacity: darkSkin ? '0.06' : '0.08',
      faceMarkSoftOpacity: darkSkin ? '0.22' : '0.28',
      faceMarkOpacity: darkSkin ? '0.28' : '0.34',
      faceMarkStrongOpacity: darkSkin ? '0.38' : '0.48',
      hairDetailOpacity: darkHair ? (darkSkin ? '0.48' : '0.42') : '0.46',
      faceCoreHighlightOpacity: deepSkin ? '0.35' : (darkSkin ? '0.32' : '0.28'),
      faceFormShadowOpacity: darkSkin ? (deepSkin ? '0.34' : '0.3') : '0.22',
      faceAmbientOpacity: deepSkin ? '0.11' : (darkSkin ? '0.09' : '0.07'),
      jawLineOpacity: darkSkin ? '0.18' : '0.16',
      neckShadowOpacity: darkSkin ? '0.42' : '0.24',
      neckHighlightOpacity: darkSkin ? '0.18' : '0.14',
      glassesFrame: glassesFrame,
      glassesFrameDark: glassesFrameDark,
      glassesMetal: metalFrame,
      // Clear glass transmits the same eye contrast on every complexion.
      // Peripheral reflections, rather than a white veil, describe its surface.
      lensFill: 'rgba(255,255,255,.025)'
    };
  }

  function setSlot(svg, slotName, option) {
    var groups = svg.querySelectorAll('[data-hero-slot="' + slotName + '"]');
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var opt = g.getAttribute('data-hero-option');
      g.setAttribute('display', opt === option ? 'inline' : 'none');
    }
  }

  function keepHairBehindFaceSurface(svg) {
    var faceSurface = svg.querySelector('[data-hero-slot="face-clear"]');
    if (!faceSurface || !faceSurface.parentNode) return;
    var hairGroups = svg.querySelectorAll('[data-hero-slot="hair"]');
    // The full silhouette supplies the crown and lengths behind the face.
    // Dedicated hairline/hair-root groups add only the small foreground
    // contacts after the face surface. Reasserting this invariant on every
    // render also repairs SVGs mutated by an older renderer that promoted a
    // complete hair group over the eyes, eyewear, cheeks, and facial hair.
    for (var i = 0; i < hairGroups.length; i++) {
      if (hairGroups[i].parentNode === faceSurface.parentNode) {
        faceSurface.parentNode.insertBefore(hairGroups[i], faceSurface);
      }
    }
  }

  function syncForegroundHairline(svg, hairStyle) {
    var hair = svg.querySelector('[data-hero-slot="hair"][data-hero-option="' + hairStyle + '"]');
    var hairline = svg.querySelector('[data-hero-slot="hairline"][data-hero-option="' + hairStyle + '"]');
    if (!hair || !hairline || hairStyle === 'bald') return;
    if (hairline.getAttribute('data-hero-foreground-source') === hairStyle) return;

    while (hairline.firstChild) hairline.removeChild(hairline.firstChild);
    for (var i = 0; i < hair.children.length; i++) {
      var child = hair.children[i];
      var isBackfill = child.matches('use[href*="hair-backfill"]');
      var isRearLayer = child.matches('[data-hero-hair-layer="back"]');
      if (isBackfill || isRearLayer) continue;
      var foregroundClone = child.cloneNode(true);
      foregroundClone.setAttribute('data-hero-foreground-hair', 'true');
      hairline.appendChild(foregroundClone);
    }
    hairline.setAttribute('data-hero-foreground-source', hairStyle);
  }

  function promoteSelectedWearableLayers(svg, accessories) {
    var foregroundWearables = ['over-ear-headphones', 'headset-mic'].concat(rewardValues('family', 'audio'));
    for (var i = 0; i < foregroundWearables.length; i++) {
      var option = foregroundWearables[i];
      if (accessories.indexOf(option) === -1) continue;
      var group = svg.querySelector('[data-hero-slot="accessory"][data-hero-option="' + option + '"]');
      if (group && group.parentNode) group.parentNode.appendChild(group);
    }
  }

  function setHeadCoveringHairCap(svg, option) {
    var groups = svg.querySelectorAll('[data-hero-slot="hair-cap"]');
    for (var i = 0; i < groups.length; i++) {
      groups[i].setAttribute(
        'display',
        option && groups[i].getAttribute('data-hero-option') === option ? 'inline' : 'none'
      );
    }
  }

  function setOpaqueHatHairClip(svg, hatOption) {
    var hairClip = svg.querySelector('[data-hero-under-hat-hair-clip]');
    var hairlineClip = svg.querySelector('[data-hero-under-hat-hairline-clip]');
    var hairRootClip = svg.querySelector('[data-hero-under-hat-hair-root-clip]') || hairClip;
    var envelope = hatOption && svg.querySelector('[data-hero-hat-envelope="' + hatOption + '"]');
    svg.querySelectorAll('[data-hero-hat-envelope-ref]').forEach(function (reference) {
      reference.removeAttribute('transform');
      if (envelope) reference.setAttribute('href', '#' + envelope.id);
    });
    var groups = svg.querySelectorAll('[data-hero-slot="hair"], [data-hero-slot="hairline"], [data-hero-slot="hair-root"]');
    for (var i = 0; i < groups.length; i++) groups[i].style.removeProperty('clip-path');
    if (!hatOption || !hairClip || !hairClip.id) return;
    var clips = { hair: hairClip, hairline: hairlineClip, 'hair-root': hairRootClip };
    for (var j = 0; j < groups.length; j++) {
      if (groups[j].getAttribute('display') !== 'inline') continue;
      var clip = clips[groups[j].getAttribute('data-hero-slot')];
      if (clip && clip.id) groups[j].style.setProperty('clip-path', 'url(#' + clip.id + ')');
    }
    fitOpaqueHatHairClips(svg);
  }

  function fitOpaqueHatHairClips(svg) {
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    var hats = svg.querySelectorAll('[data-hero-slot="accessory"][display="inline"]');
    var hat = Array.prototype.find.call(hats, function (group) {
      return !!OPAQUE_HAT_ACCESSORIES[group.getAttribute('data-hero-option')];
    });
    if (!proportions || !hat) return;
    var hatToHead = localSvgMatrix(hat, proportions);
    svg.querySelectorAll('[data-hero-hat-envelope-ref]').forEach(function (reference) {
      var slot = reference.getAttribute('data-hero-hat-envelope-ref');
      // Older exported templates have unlabelled references and retain their
      // authored clipping. Every current slot has its own independent frame.
      if (slot !== 'hair' && slot !== 'hairline' && slot !== 'hair-root') return;
      var hair = svg.querySelector('[data-hero-slot="' + slot + '"][display="inline"]');
      if (!hair || !hair.style.clipPath) return;
      var relative = localSvgMatrix(hair, proportions).inverse().multiply(hatToHead);
      reference.setAttribute('transform', relative.toString());
    });
  }

  function affineFitTransform(fit, centerX, centerY) {
    var scaleX = fit.scaleX === undefined ? 1 : fit.scaleX;
    var scaleY = fit.scaleY === undefined ? 1 : fit.scaleY;
    var translateX = fit.translateX || 0;
    var translateY = fit.translateY || 0;
    if (Math.abs(scaleX - 1) < 0.001 && Math.abs(scaleY - 1) < 0.001 && !translateX && !translateY) return '';
    var matrixX = centerX - scaleX * centerX + translateX;
    var matrixY = centerY - scaleY * centerY + translateY;
    return [
      'matrix(',
      fmtTransformNumber(scaleX), ' 0 0 ', fmtTransformNumber(scaleY), ' ',
      fmtTransformNumber(matrixX), ' ', fmtTransformNumber(matrixY),
      ')'
    ].join('');
  }

  function fmtTransformNumber(value) {
    var rounded = Math.round(value * 1000) / 1000;
    return String(rounded).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  }

  function appendTransform(baseTransform, extraTransform) {
    if (!extraTransform) return baseTransform || '';
    return baseTransform ? baseTransform + ' ' + extraTransform : extraTransform;
  }

  function clampNumber(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function headFitScaleX(widthDelta, growWeight, shrinkWeight, min, max) {
    var weight = widthDelta >= 0 ? growWeight : shrinkWeight;
    return clampNumber(1 + widthDelta * weight, min, max);
  }

  function weightedScale(value, weight) {
    var normalized = value === undefined ? 1 : value;
    return 1 + (normalized - 1) * weight;
  }

  function setBaseTransform(group, transform) {
    if (!group) return;
    if (transform) {
      group.setAttribute('data-hero-base-transform', transform);
      group.setAttribute('transform', transform);
    } else {
      group.removeAttribute('data-hero-base-transform');
      group.removeAttribute('transform');
    }
  }

  function setComposedTransform(group, fineTransform) {
    if (!group) return;
    var baseTransform = group.getAttribute('data-hero-base-transform') || '';
    var transforms = [];
    if (baseTransform) transforms.push(baseTransform);
    if (fineTransform) transforms.push(fineTransform);
    if (transforms.length) group.setAttribute('transform', transforms.join(' '));
    else group.removeAttribute('transform');
  }

  function setGroupTransform(group, transform, fitName, fitValue) {
    if (!group) return;
    setBaseTransform(group, transform);
    if (fitName && fitValue) group.setAttribute(fitName, fitValue);
    else if (fitName) group.removeAttribute(fitName);
  }

  function applyFitToSlot(svg, slotName, transform, fitName, fitValue) {
    var groups = svg.querySelectorAll('[data-hero-slot="' + slotName + '"]');
    for (var i = 0; i < groups.length; i++) setGroupTransform(groups[i], transform, fitName, fitValue);
  }

  function hairStyleVerticalOffset(option, slotName) {
    var fit = HAIR_STYLE_VERTICAL_OFFSETS[option];
    if (!fit) return 0;
    if (typeof fit === 'number') return fit;
    if (slotName === 'hairline') return fit.hairline === undefined ? (fit.hair || 0) : fit.hairline;
    if (slotName === 'hair-root') return fit['hair-root'] === undefined ? (fit.hairline === undefined ? (fit.hair || 0) : fit.hairline) : fit['hair-root'];
    return fit.hair || 0;
  }

  function applyHairFitToSlot(svg, slotName, defaultTransform, headCoveringTransform, fitName, fitValue) {
    var groups = svg.querySelectorAll('[data-hero-slot="' + slotName + '"]');
    for (var i = 0; i < groups.length; i++) {
      var option = groups[i].getAttribute('data-hero-option');
      var transform = option && !PARTIAL_HEAD_COVERAGE_HAIR_STYLES[option]
        ? headCoveringTransform
        : defaultTransform;
      var verticalOffset = hairStyleVerticalOffset(option, slotName);
      transform = appendTransform(transform, verticalOffset ? 'translate(0 ' + fmtTransformNumber(verticalOffset) + ')' : '');
      setGroupTransform(groups[i], transform, fitName, fitValue);
    }
  }

  function applyFitToAccessories(svg, transform, lookup, fitValue) {
    var groups = svg.querySelectorAll('[data-hero-slot="accessory"]');
    for (var i = 0; i < groups.length; i++) {
      var option = groups[i].getAttribute('data-hero-option');
      if (lookup[option]) setGroupTransform(groups[i], transform, 'data-hero-head-fit', fitValue);
    }
  }

  function applyHeadShapeFit(svg, headStyle) {
    var normalized = canonicalChoiceValue('headStyle', headStyle || 'default');
    fitFaceSurfaceToHead(svg, normalized);
    var fit = HEAD_STYLE_FITS[normalized] || HEAD_STYLE_FITS.default;
    var widthDelta = (fit.scaleX || 1) - 1;
    var heightDelta = (fit.scaleY || 1) - 1;
    var lift = fit.translateY || 0;
    var hairTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.18, 0.58, 0.94, 1.17),
      scaleY: 1,
      translateY: lift * 0.34
    }, 400, 176);
    var hairlineTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.24, 0.55, 0.95, 1.18),
      scaleY: 1,
      translateY: lift * 0.36
    }, 400, 166);
    var hairRootTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 0.95, 0.45, 0.96, 1.14),
      scaleY: 1,
      translateY: lift * 0.24
    }, 400, 176);
    var headCoveringHairTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.45, 0.72, 0.94, 1.24),
      scaleY: clampNumber(1 + heightDelta * 0.46, 0.96, 1.08),
      translateY: lift * 0.46
    }, 400, 174);
    var headCoveringHairlineTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.55, 0.7, 0.94, 1.26),
      scaleY: clampNumber(1 + heightDelta * 0.5, 0.97, 1.09),
      translateY: lift * 0.5
    }, 400, 166);
    var headCoveringHairRootTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.25, 0.58, 0.95, 1.2),
      scaleY: clampNumber(1 + heightDelta * 0.25, 0.98, 1.05),
      translateY: lift * 0.32
    }, 400, 176);
    var headwearTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 1.08, 0.5, 0.95, 1.16),
      scaleY: 1,
      translateY: lift * 0.38
    }, 400, 164);
    var faceAccessoryTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 0.16, 0.08, 0.99, 1.03),
      scaleY: 1,
      translateY: lift * 0.03
    }, 400, 188);
    var sideAccessoryTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 0.78, 0.38, 0.96, 1.11),
      scaleY: 1,
      translateY: lift * 0.08
    }, 400, 198);
    var faceFeatureTransform = affineFitTransform({
      scaleX: headFitScaleX(widthDelta, 0.18, 0.1, 0.98, 1.04),
      scaleY: 1,
      translateY: lift * 0.08
    }, 400, 204);
    var accessoryGroups = svg.querySelectorAll('[data-hero-slot="accessory"]');
    for (var i = 0; i < accessoryGroups.length; i++) {
      setBaseTransform(accessoryGroups[i], '');
      accessoryGroups[i].removeAttribute('data-hero-head-fit');
    }

    svg.setAttribute('data-hero-head-fit', normalized);
    applyHairFitToSlot(svg, 'hair', hairTransform, headCoveringHairTransform, 'data-hero-head-fit', normalized);
    applyFitToSlot(svg, 'hair-cap', headCoveringHairlineTransform, 'data-hero-head-fit', normalized);
    applyHairFitToSlot(svg, 'hairline', hairlineTransform, headCoveringHairlineTransform, 'data-hero-head-fit', normalized);
    applyHairFitToSlot(svg, 'hair-root', hairRootTransform, headCoveringHairRootTransform, 'data-hero-head-fit', normalized);
    applyFitToSlot(svg, 'ear-shape', sideAccessoryTransform, 'data-hero-head-fit', normalized);
    applyFitToSlot(svg, 'face-feature', faceFeatureTransform, 'data-hero-head-fit', normalized);
    applyFitToAccessories(svg, headwearTransform, HEADWEAR_FIT_ACCESSORIES, normalized);
    applyFitToAccessories(svg, faceAccessoryTransform, FACE_FIT_ACCESSORIES, normalized);
    applyFitToAccessories(svg, sideAccessoryTransform, SIDE_FIT_ACCESSORIES, normalized);
    fitEarsToHeadSurface(svg);
    fitOpaqueHatHairClips(svg);
  }

  function fitFaceSurfaceToHead(svg, headStyle) {
    const surface = svg.querySelector('[data-hero-slot="head-shape"][data-hero-option="' + headStyle + '"] > path');
    const clip = svg.querySelector('[data-hero-face-surface-clip]');
    // Share the selected silhouette across lighting, skin details, and cheek shading.
    // Older exported templates may not contain this fitted surface clip.
    if (!surface || !clip) return;
    clip.setAttribute('d', surface.getAttribute('d'));
    // Keep the side planes on the cheeks and seat the chin volume on the
    // selected jaw, including broader faces and longer head silhouettes.
    const bounds = surface.getBBox();
    if (!bounds.width || !bounds.height) return;
    const form = svg.querySelector('[data-hero-face-form]');
    const chin = svg.querySelector('[data-hero-chin-form]');
    const cheekTurn = svg.querySelector('[data-hero-cheek-turn]');
    const headForm = HEAD_STYLE_FITS[headStyle] || HEAD_STYLE_FITS.default;
    // Fuller cheeks have a shallower hollow; a shared sculpted shadow should
    // not make every face look equally angular.
    if (cheekTurn) cheekTurn.setAttribute('opacity', headForm.cheekDepth === undefined ? 0.8 : headForm.cheekDepth);
    const width = fmtTransformNumber(bounds.width / 86);
    if (form) form.setAttribute('transform', 'translate(400 0) scale(' + width + ' 1) translate(-400 0)');
    if (chin) chin.setAttribute('transform', 'translate(400 ' + fmtTransformNumber(bounds.y + bounds.height - 240) + ') scale(' + width + ' 1) translate(-400 0)');
  }

  function fitEyeReflections(svg, eyeShape) {
    const eyes = svg.querySelectorAll('[data-hero-slot="eye-shape"][data-hero-option="' + eyeShape + '"] > g[clip-path]');
    const reflections = svg.querySelectorAll('[data-hero-eye-reflection]');
    // Reuse each eye's authored aperture so compact and tilted lids contain
    // the shared catchlights, including after fine tuning.
    reflections.forEach((reflection, index) => {
      if (eyes[index]) reflection.setAttribute('clip-path', eyes[index].getAttribute('clip-path'));
    });
  }

  function facialHairFitForMouth(mouthStyle, headStyle, facialHairStyle) {
    var mouth = MOUTH_STYLE_FITS[canonicalChoiceValue('mouthStyle', mouthStyle || 'smile')] || MOUTH_STYLE_FITS.smile;
    var head = HEAD_STYLE_FITS[canonicalChoiceValue('headStyle', headStyle || 'default')] || HEAD_STYLE_FITS.default;
    var normalizedStyle = canonicalChoiceValue('facialHair', facialHairStyle || 'none');
    var isJawAnchored = !!JAW_ANCHORED_FACIAL_HAIR_STYLES[normalizedStyle];
    var isBeardContour = !!BEARD_CONTOUR_FACIAL_HAIR_STYLES[normalizedStyle];
    var widthDelta = (head.scaleX || 1) - 1;
    var heightDelta = (head.scaleY || 1) - 1;
    var headScaleX = isJawAnchored
      ? headFitScaleX(widthDelta, isBeardContour ? 0.72 : 0.56, isBeardContour ? 0.88 : 0.68, 0.9, 1.12)
      : clampNumber(1 + widthDelta * 0.32, 0.97, 1.04);
    var headScaleY = isJawAnchored
      ? clampNumber(1 + heightDelta * (isBeardContour ? 0.72 : 0.44), 0.95, 1.11)
      : clampNumber(1 + heightDelta * 0.12, 0.98, 1.03);
    var mouthScaleWeightX = isJawAnchored ? (isBeardContour ? 0.12 : 0.32) : 1;
    var mouthScaleWeightY = isJawAnchored ? (isBeardContour ? 0.2 : 0.34) : 1;
    var mouthTranslateWeight = isJawAnchored ? 0.42 : 1;
    var headTranslateWeight = isJawAnchored ? 0.18 : 0.16;
    return {
      scaleX: weightedScale(mouth.scaleX, mouthScaleWeightX) * headScaleX,
      scaleY: weightedScale(mouth.scaleY, mouthScaleWeightY) * headScaleY,
      translateY: (mouth.translateY || 0) * mouthTranslateWeight + (head.translateY || 0) * headTranslateWeight
    };
  }

  const hiddenHeadContourBottomCache = new Map();

  function headContourBottom(path) {
    const bounds = path.getBBox();
    if (bounds.height > 0) return bounds.y + bounds.height;
    // Firefox returns an empty box for an unselected (display:none) head.
    // Measure authored geometry in its own renderable, invisible SVG. This
    // also works when the calling avatar is a detached choice preview.
    const d = path.getAttribute('d');
    if (hiddenHeadContourBottomCache.has(d)) return hiddenHeadContourBottomCache.get(d);
    const measurement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    measurement.setAttribute('aria-hidden', 'true');
    measurement.classList.add('hero-avatar-measure-host');
    measurement.setAttribute('width', '0');
    measurement.setAttribute('height', '0');
    measurement.setAttribute('visibility', 'hidden');
    const contour = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    contour.setAttribute('d', d);
    measurement.appendChild(contour);
    document.body.appendChild(measurement);
    try {
      const measured = contour.getBBox();
      const bottom = measured.y + measured.height;
      hiddenHeadContourBottomCache.set(d, bottom);
      return bottom;
    } finally {
      measurement.remove();
    }
  }

  function beardHeadSurfaceTransform(svg, headStyle) {
    const head = svg.querySelector('[data-hero-slot="head-shape"][data-hero-option="' + headStyle + '"] > path');
    const reference = svg.querySelector('[data-hero-slot="head-shape"][data-hero-option="default"] > path');
    if (!head || !reference || head === reference) return '';
    const cheekY = 185;
    const scaleY = (headContourBottom(head) - cheekY) / (headContourBottom(reference) - cheekY);
    const referenceY = 216;
    const targetY = cheekY + (referenceY - cheekY) * scaleY;
    const width = headEdgeAt(head, targetY, 'right') - headEdgeAt(head, targetY, 'left');
    const originalWidth = headEdgeAt(reference, referenceY, 'right') - headEdgeAt(reference, referenceY, 'left');
    return affineFitTransform({ scaleX: width / originalWidth, scaleY: scaleY }, 400, cheekY);
  }

  function applyFacialHairFit(svg, mouthStyle, headStyle) {
    var normalizedMouth = canonicalChoiceValue('mouthStyle', mouthStyle || 'smile');
    var normalizedHead = canonicalChoiceValue('headStyle', headStyle || 'default');
    const jawTransform = beardHeadSurfaceTransform(svg, normalizedHead);
    var groups = svg.querySelectorAll('[data-hero-slot="facial-hair"]');
    for (var i = 0; i < groups.length; i++) {
      var normalizedStyle = canonicalChoiceValue('facialHair', groups[i].getAttribute('data-hero-option') || 'none');
      const followsJaw = BEARD_CONTOUR_FACIAL_HAIR_STYLES[normalizedStyle] || normalizedStyle === 'sideburns';
      var transform = affineFitTransform(facialHairFitForMouth(normalizedMouth, followsJaw ? 'default' : normalizedHead, normalizedStyle), 400, 224);
      if (followsJaw) transform = appendTransform(jawTransform, transform);
      setGroupTransform(groups[i], transform, 'data-hero-mouth-fit', normalizedMouth);
      groups[i].setAttribute('data-hero-head-fit', normalizedHead);
    }
  }

  function eyelashFitForEyeShape(eyeShape) {
    var normalized = canonicalChoiceValue('eyeShape', eyeShape || 'round');
    if (ROUND_EYE_SHAPES[normalized]) return { family: 'round' };
    if (WIDE_ROUND_EYE_SHAPES[normalized]) return { family: 'wide-round' };
    if (DEEP_SET_EYE_SHAPES[normalized]) return { family: 'deep-set' };
    if (COMPACT_EYE_SHAPES[normalized]) return { family: 'compact' };
    if (ANGLED_ALMOND_EYE_SHAPES[normalized]) return { family: 'angled-almond' };
    return { family: 'almond' };
  }

  function fmtPathNumber(value) {
    var rounded = Math.round(value * 10) / 10;
    return String(rounded).replace(/\.0$/, '');
  }

  function normalizeVector(x, y) {
    var length = Math.sqrt(x * x + y * y) || 1;
    return { x: x / length, y: y / length };
  }

  function quadraticPoint(p0, p1, p2, t) {
    var mt = 1 - t;
    return {
      x: mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
      y: mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
      dx: 2 * mt * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]),
      dy: 2 * mt * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])
    };
  }

  // Samples the selected eye's upper-lid edge, from its outer corner to its
  // inner corner, so lash roots sit on the authored aperture of every shape.
  function upperLidSamplesFromSurface(d) {
    var numbers = String(d || '').match(/-?\d*\.?\d+(?:e-?\d+)?/gi);
    if (!numbers || !/^\s*M/i.test(d) || /[LHVQSTA]/i.test(d)) return null;
    numbers = numbers.map(Number);
    var start = [numbers[0], numbers[1]];
    var segments = [];
    for (var i = 2; i + 5 < numbers.length; i += 6) {
      var from = segments.length ? segments[segments.length - 1][3] : start;
      segments.push([from, [numbers[i], numbers[i + 1]], [numbers[i + 2], numbers[i + 3]], [numbers[i + 4], numbers[i + 5]]]);
    }
    if (segments.length < 2) return null;
    var innerIndex = 0;
    for (var s = 1; s < segments.length; s++) {
      if (segments[s][3][0] > segments[innerIndex][3][0]) innerIndex = s;
    }
    var samples = [];
    var length = 0;
    for (var k = 0; k <= innerIndex; k++) {
      var seg = segments[k];
      for (var step = k === 0 ? 0 : 1; step <= 24; step++) {
        var t = step / 24;
        var mt = 1 - t;
        var point = {
          x: mt * mt * mt * seg[0][0] + 3 * mt * mt * t * seg[1][0] + 3 * mt * t * t * seg[2][0] + t * t * t * seg[3][0],
          y: mt * mt * mt * seg[0][1] + 3 * mt * mt * t * seg[1][1] + 3 * mt * t * t * seg[2][1] + t * t * t * seg[3][1]
        };
        if (samples.length) {
          var previous = samples[samples.length - 1];
          length += Math.sqrt(Math.pow(point.x - previous.x, 2) + Math.pow(point.y - previous.y, 2));
        }
        point.length = length;
        samples.push(point);
      }
    }
    return length > 0 ? samples : null;
  }

  function lashSampleOnLid(lidSamples, familyGeometry, u) {
    var total = lidSamples[lidSamples.length - 1].length;
    // Leave the tear duct and the outer canthus bare, as real lash lines do.
    var target = total * (0.05 + 0.88 * u);
    var index = 1;
    while (index < lidSamples.length - 1 && lidSamples[index].length < target) index++;
    var a = lidSamples[index - 1];
    var b = lidSamples[index];
    var span = (b.length - a.length) || 1;
    var f = clampNumber((target - a.length) / span, 0, 1);
    var tangent = normalizeVector(b.x - a.x, b.y - a.y);
    // Lashes leave the lid along its upward normal, lean toward the outer
    // corner, and never point at the nose near the tear duct.
    var direction = normalizeVector(
      tangent.y - 0.34 - (familyGeometry.fanBias || 0) * (1 - u),
      -tangent.x - 0.25 - (familyGeometry.riseBias || 0)
    );
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, direction: direction };
  }

  function lashSampleForFamily(familyGeometry, u, lidSamples) {
    if (lidSamples) return lashSampleOnLid(lidSamples, familyGeometry, u);
    if (familyGeometry.kind === 'ellipse') {
      var angle = (familyGeometry.startAngle + (familyGeometry.endAngle - familyGeometry.startAngle) * u) * Math.PI / 180;
      var x = familyGeometry.cx + Math.cos(angle) * familyGeometry.rx;
      var y = familyGeometry.cy + Math.sin(angle) * familyGeometry.ry;
      var ellipseFan = familyGeometry.fanBias || 0;
      var ellipseDirection = normalizeVector(
        (x - familyGeometry.cx) / familyGeometry.rx + ellipseFan * (u - 0.5),
        (y - familyGeometry.cy) / familyGeometry.ry - (familyGeometry.riseBias || 0)
      );
      return { x: x, y: y, direction: ellipseDirection };
    }

    var t = familyGeometry.startT + (familyGeometry.endT - familyGeometry.startT) * u;
    var point = quadraticPoint(familyGeometry.p0, familyGeometry.p1, familyGeometry.p2, t);
    var curveFan = familyGeometry.fanBias || 0;
    var curveDirection = normalizeVector(
      point.dy + curveFan * (u - 0.5) * 8,
      -point.dx - (familyGeometry.riseBias || 0) * 10
    );
    return { x: point.x, y: point.y, direction: curveDirection };
  }

  function mirrorLashSegment(segment) {
    return {
      sx: 800 - segment.sx,
      sy: segment.sy,
      cx: 800 - segment.cx,
      cy: segment.cy,
      ex: 800 - segment.ex,
      ey: segment.ey
    };
  }

  function buildEyelashPath(style, family, underFrames, tuning, lidSamples) {
    var config = EYELASH_STYLE_GEOMETRY[style];
    var familyGeometry = EYELASH_FAMILY_GEOMETRY[family] || EYELASH_FAMILY_GEOMETRY.almond;
    if (!config) return '';

    var count = Math.max(1, Math.min(8, config.count || 1));
    var reach = config.reach === undefined ? 1 : config.reach;
    var clusterProfile = EYELASH_CLUSTER_PROFILES[count] || EYELASH_CLUSTER_PROFILES[8];
    var frameLengthScale = underFrames ? 0.72 : 1;
    var segments = [];
    for (var i = 0; i < count; i++) {
      var slot = clusterProfile[i];
      var u = Math.max(0, Math.min(1, slot * reach));
      var values = tuning || {};
      var fan = 1 + (values.spread || 0) * 0.01;
      var sample = lashSampleForFamily(familyGeometry, clampNumber(u * fan, 0, 1), lidSamples);
      var tuftScale = i % 3 === 0 ? 1.08 : (i % 3 === 1 ? 0.82 : 0.95);
      var taper = (1 - slot * 0.12) * tuftScale;
      var outerBoost = config.outerBoost ? Math.max(0, 1 - slot * 1.6) * config.outerBoost : 0;
      var length = (config.length + outerBoost) * (familyGeometry.lengthScale || 1) * taper * frameLengthScale;
      var reachX = sample.direction.x * length * (1 + (values.width || 0) * 0.01);
      var reachY = sample.direction.y * length * (1 + (values.height || 0) * 0.01) + (values.vertical || 0) * 0.035;
      // Each lash leaves the lid along its direction and curls up at the tip.
      var tip = normalizeVector(sample.direction.x, sample.direction.y - 0.32);
      var endX = sample.x + tip.x * length * (1 + (values.width || 0) * 0.01);
      var endY = sample.y + tip.y * length * (1 + (values.height || 0) * 0.01) + (values.vertical || 0) * 0.035;
      var controlX = sample.x + reachX * 0.55 + (i % 2 ? 0.08 : -0.08);
      var controlY = sample.y + reachY * 0.55;
      var segment = { sx: sample.x, sy: sample.y, cx: controlX, cy: controlY, ex: endX, ey: endY };
      segments.push(segment, mirrorLashSegment(segment));
    }

    return segments.map(function (segment) {
      return [
        'M', fmtPathNumber(segment.sx), fmtPathNumber(segment.sy),
        'Q', fmtPathNumber(segment.cx), fmtPathNumber(segment.cy), fmtPathNumber(segment.ex), fmtPathNumber(segment.ey)
      ].join(' ');
    }).join(' ');
  }

  function eyeLidSamples(svg, eyeShape) {
    var surface = svg.querySelector('[data-hero-slot="eye-shape"][data-hero-option="' + canonicalChoiceValue('eyeShape', eyeShape || 'round') + '"] [data-hero-eye-surface="left"]');
    return surface ? upperLidSamplesFromSurface(surface.getAttribute('d')) : null;
  }

  function updateEyelashGeometry(group, family, underFrames, lidSamples) {
    var style = group.getAttribute('data-hero-option') || 'none';
    var path = group.querySelector('[data-hero-lash-path]');
    if (!path) return;
    var config = EYELASH_STYLE_GEOMETRY[style];
    if (!config) {
      path.removeAttribute('d');
      path.setAttribute('display', 'none');
      path.removeAttribute('data-hero-lash-family');
      path.removeAttribute('data-hero-lash-fit');
      return;
    }

    path.setAttribute('d', buildEyelashPath(style, family, underFrames, null, lidSamples));
    path.setAttribute('data-hero-lash-family', family);
    path.setAttribute('data-hero-lash-fit', underFrames ? 'under-frames' : 'open');
    path.setAttribute('display', 'inline');
    path.setAttribute('stroke-width', String(config.strokeWidth));
    path.setAttribute('opacity', String(config.opacity * (underFrames ? 0.82 : 1)));
  }

  function applyEyelashFit(svg, eyeShape, accessories) {
    var fit = eyelashFitForEyeShape(eyeShape);
    var underFrames = (accessories || []).some(function (accessory) {
      return FACE_ACCESSORIES.indexOf(accessory) !== -1;
    });
    svg.setAttribute('data-hero-eye-family', fit.family);
    var lidSamples = eyeLidSamples(svg, eyeShape);
    var groups = svg.querySelectorAll('[data-hero-slot="eyelash-style"]');
    for (var i = 0; i < groups.length; i++) {
      setBaseTransform(groups[i], '');
      updateEyelashGeometry(groups[i], fit.family, underFrames, lidSamples);
    }
  }

  function collectFineTuneElements(svg, target) {
    var elements = [];
    var seen = [];

    function addAll(selector) {
      var nodes = svg.querySelectorAll(selector);
      for (var i = 0; i < nodes.length; i++) {
        if (seen.indexOf(nodes[i]) !== -1) continue;
        seen.push(nodes[i]);
        elements.push(nodes[i]);
      }
    }

    var slots = target.slots || [];
    for (var s = 0; s < slots.length; s++) addAll('[data-hero-slot="' + slots[s] + '"]');
    var selectors = target.selectors || [];
    for (var q = 0; q < selectors.length; q++) addAll(selectors[q]);
    return elements;
  }

  function fineTuneTransformForTarget(target, tuning) {
    var values = tuning || {};
    var vertical = normalizeFineTuneValue(values.vertical, 'vertical');
    var spread = normalizeFineTuneValue(values.spread, 'spread');
    var width = normalizeFineTuneValue(values.width, 'width');
    var height = normalizeFineTuneValue(values.height, 'height');
    var transforms = [];
    if (spread) {
      transforms.push(affineFitTransform({
        scaleX: 1 + spread * FINE_TUNE_SPREAD_STEP,
        scaleY: 1
      }, 400, target.cy));
    }
    if (vertical || width || height) {
      transforms.push(affineFitTransform({
        scaleX: 1 + width * FINE_TUNE_SCALE_STEP,
        scaleY: 1 + height * FINE_TUNE_SCALE_STEP,
        translateY: vertical * FINE_TUNE_TRANSLATE_STEP
      }, target.cx, target.cy));
    }
    return transforms.filter(Boolean).join(' ');
  }

  function applyFineTuneToSvg(svg, fineTune) {
    var normalized = normalizeFineTuneState(fineTune);
    var eyeTarget = FINE_TUNE_TARGETS.find(function (target) { return target.key === 'eyes'; });
    var eyeTransform = fineTuneTransformForTarget(eyeTarget, normalized.eyes);
    for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) {
      var target = FINE_TUNE_TARGETS[i];
      var transform = fineTuneTransformForTarget(target, normalized[target.key]);
      // Lashes grow from the eyelid. Their own controls reshape the fan below;
      // the eye's transform carries the roots, including vertical movement.
      if (target.key === 'eyelashes') transform = eyeTransform;
      var elements = collectFineTuneElements(svg, target);
      for (var e = 0; e < elements.length; e++) {
        setComposedTransform(elements[e], transform);
        if (transform) elements[e].setAttribute('data-hero-fine-tune', target.key);
        else elements[e].removeAttribute('data-hero-fine-tune');
      }
    }
    fitEarsToHeadSurface(svg);
    tuneAttachedEyelashes(svg, normalized.eyelashes);
    keepHairOnCrown(svg);
    keepOpaqueHatsAboveEyes(svg);
    fitOpaqueHatHairClips(svg);
    fitEyewearToEyes(svg);
    fitEyepatchToEye(svg);
    keepMouthOnFace(svg);
    keepNoseAboveMouth(svg);
    keepFacialHairAttachedToJaw(svg);
    fitCloseFacialHairToJaw(svg);
    fitSideburnsToCheeks(svg);
    fitChinDetails(svg);
    fitMustacheToUpperLip(svg);
    counterHeadTuningForBodyAccessories(svg);
    fitUtilityBeltToWaist(svg);
    fitWiredEarbudCables(svg);
  }

  function localSvgMatrix(node, ancestor) {
    var matrix = new DOMMatrix();
    for (var cursor = node; cursor && cursor !== ancestor; cursor = cursor.parentElement) {
      var transform = cursor.transform && cursor.transform.baseVal.consolidate();
      if (transform) matrix = domMatrixFromSvg(transform.matrix).multiply(matrix);
    }
    return matrix;
  }

  function domMatrixFromSvg(matrix) {
    // SVGTransform exposes legacy SVGMatrix in some browsers. Convert before
    // composition rather than relying on SVGMatrix/DOMMatrix interop.
    return new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]);
  }

  function selectedEyeSurfaces(svg) {
    var eyes = svg.querySelector('[data-hero-slot="eye-shape"][display="inline"]');
    if (!eyes) return [];
    var surfaces = eyes.querySelectorAll('[data-hero-eye-surface]');
    // Cached exported templates predate the semantic aperture hooks.
    return surfaces.length ? surfaces : eyes.querySelectorAll(':scope > [fill="#ffffff"]');
  }

  function prependTransformInSvgFrame(node, frame, correction) {
    var parent = localSvgMatrix(node.parentElement, frame);
    var local = parent.inverse().multiply(correction).multiply(parent);
    node.setAttribute('transform', local.toString() + ' ' + (node.getAttribute('transform') || ''));
  }

  function keepOpaqueHatsAboveEyes(svg) {
    var frame = svg.querySelector('[data-hero-head-proportions]');
    var eyes = selectedEyeSurfaces(svg);
    if (!frame || !eyes.length) return;
    var eyeBounds = Array.prototype.map.call(eyes, function (eye) { return boundsInSvgFrame(eye, frame); });
    svg.querySelectorAll('[data-hero-slot="accessory"][display="inline"]').forEach(function (hat) {
      if (!OPAQUE_HAT_ACCESSORIES[hat.getAttribute('data-hero-option')]) return;
      var lift = 0;
      hat.querySelectorAll('path, ellipse, circle, rect').forEach(function (shape) {
        var matrix = localSvgMatrix(shape, frame);
        var stroke = Number(shape.getAttribute('stroke-width') || 0) * Math.hypot(matrix.c, matrix.d) / 2;
        var length = shape.getTotalLength();
        var steps = Math.max(2, Math.ceil(length / 2));
        for (var i = 0; i <= steps; i++) {
          var sample = shape.getPointAtLength(length * i / steps);
          var point = new DOMPoint(sample.x, sample.y).matrixTransform(matrix);
          eyeBounds.forEach(function (eye) {
            if (point.x >= eye.left - stroke && point.x <= eye.right + stroke) {
              lift = Math.max(lift, point.y + stroke + 1 - eye.top);
            }
          });
        }
      });
      // Move the complete hat, including the rim and decoration. Its hair
      // envelope is fitted next, so lifting the brim cannot strand the hair.
      if (lift > 0) prependTransformInSvgFrame(hat, frame, new DOMMatrix().translate(0, -lift));
    });
  }

  function fitEyewearToEyes(svg) {
    var frame = svg.querySelector('[data-hero-head-proportions]');
    var eyes = selectedEyeSurfaces(svg);
    if (!frame || !eyes.length) return;
    function centerOf(shape) {
      var bounds = boundsInSvgFrame(shape, frame);
      return { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
    }
    svg.querySelectorAll('[data-hero-slot="accessory"][display="inline"]').forEach(function (eyewear) {
      var lenses = eyewear.querySelectorAll('[data-hero-lens], [data-hero-eye-opening]');
      if (!lenses.length) return;
      var shiftX = 0;
      var shiftY = 0;
      var count = 0;
      lenses.forEach(function (lens) {
        var side = lens.getAttribute('data-hero-lens') || lens.getAttribute('data-hero-eye-opening');
        var lensCenter = centerOf(lens);
        Array.prototype.forEach.call(eyes, function (eye) {
          if (side !== 'both' && eye.getAttribute('data-hero-eye-surface') !== side) return;
          var eyeCenter = centerOf(eye);
          shiftX += eyeCenter.x - lensCenter.x;
          shiftY += eyeCenter.y - lensCenter.y;
          count++;
        });
      });
      // Frame proportions remain adjustable, but its optical center follows
      // the eyes instead of drifting onto the forehead or cheeks. Move the
      // complete accessory so bridge, temples and reflections stay joined.
      if (count) prependTransformInSvgFrame(eyewear, frame,
        new DOMMatrix().translate(shiftX / count, shiftY / count));
      fitGlassesTemples(svg, eyewear, frame);
    });
  }

  function fitGlassesTemples(svg, eyewear, frame) {
    const temples = eyewear.querySelectorAll('[data-hero-glasses-temple]');
    if (!temples.length) return;
    const head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    const ears = svg.querySelector('[data-hero-slot="ear-shape"][display="inline"]');
    if (!head || !ears) return;
    temples.forEach(function (temple) {
      const side = temple.getAttribute('data-hero-glasses-temple');
      const ear = ears.querySelector('[data-hero-face-detail="ear-' + side + '"]');
      if (!ear) return;
      const bounds = boundsInSvgFrame(ear, frame);
      const earY = bounds.top + (bounds.bottom - bounds.top) * .24;
      const tip = new DOMPoint(headEdgeAt(head, earY, side), earY)
        .matrixTransform(localSvgMatrix(temple, frame).inverse());
      // The first point stays at the lens hinge. Both authored paths run toward
      // the left in their own coordinates since the right arm is mirrored.
      const hinge = temple.getPointAtLength(0);
      const middleX = (hinge.x + tip.x) / 2;
      const middleY = (hinge.y + tip.y) / 2 - .65;
      const point = (x, y) => fmtPathNumber(x) + ' ' + fmtPathNumber(y);
      temple.setAttribute('d', 'M ' + point(hinge.x, hinge.y)
        + ' Q ' + point(middleX, middleY) + ' ' + point(tip.x, tip.y)
        + ' L ' + point(tip.x, tip.y + .48)
        + ' Q ' + point(middleX, middleY + 1.05) + ' ' + point(hinge.x, hinge.y + 1.42) + ' Z');
    });
  }

  function fitEyepatchToEye(svg) {
    var patch = svg.querySelector('[data-hero-slot="accessory"][data-hero-option="eyepatch"][display="inline"]');
    var frame = svg.querySelector('[data-hero-head-proportions]');
    var surfaces = selectedEyeSurfaces(svg);
    var eye = Array.prototype.find.call(surfaces, function (surface) {
      return surface.getAttribute('data-hero-eye-surface') === 'left';
    }) || surfaces[0];
    if (!patch || !frame || !eye) return;
    var cover = patch.querySelector('[data-hero-eye-cover]') || patch.querySelector('path');
    if (!cover) return;
    cover.removeAttribute('transform');
    var aperture = boundsInSvgFrame(eye, frame);
    var coverBounds = boundsInSvgFrame(cover, frame);
    var correction = new DOMMatrix().translate(
      (aperture.left + aperture.right - coverBounds.left - coverBounds.right) / 2,
      (aperture.top + aperture.bottom - coverBounds.top - coverBounds.bottom) / 2);
    prependTransformInSvgFrame(patch, frame, correction);
    fitEyeCoverSize(cover, eye, frame);
    fitEyepatchStrap(svg, patch, cover);
  }

  function eyeCoverStrapAnchor(cover, side) {
    var box = cover.getBBox();
    var targetX = side === 'left' ? box.x : box.x + box.width;
    var targetY = box.y + box.height * 0.2;
    var length = cover.getTotalLength();
    var steps = Math.ceil(length);
    var closest;
    var distance = Infinity;
    for (var i = 0; i <= steps; i++) {
      var point = cover.getPointAtLength(length * i / steps);
      var candidate = Math.hypot(point.x - targetX, point.y - targetY);
      if (candidate < distance) { closest = point; distance = candidate; }
    }
    // A small inset keeps the strap joined to the opaque material after scaling.
    return new DOMPoint(closest.x + (side === 'left' ? 0.35 : -0.35), closest.y);
  }

  function fitEyepatchStrap(svg, patch, cover) {
    var frame = svg.querySelector('[data-hero-head-proportions]');
    var head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    var eyes = selectedEyeSurfaces(svg);
    var openEye = Array.prototype.find.call(eyes, function (eye) { return eye.getAttribute('data-hero-eye-surface') === 'right'; }) || eyes[1];
    var strap = patch.querySelector('[data-hero-eye-strap]') || Array.prototype.find.call(patch.querySelectorAll('path'), function (path) { return path !== cover; });
    if (!frame || !head || !openEye || !strap) return;
    var eyeBounds = boundsInSvgFrame(openEye, frame);
    var brow = svg.querySelector('[data-hero-slot="eyebrow"][display="inline"]');
    var foreheadY = eyeBounds.top - 8;
    if (brow && brow.getBBox().width) foreheadY = Math.min(foreheadY, boundsInSvgFrame(brow, frame).top - 3);
    var coverToFrame = localSvgMatrix(cover, frame);
    var left = eyeCoverStrapAnchor(cover, 'left').matrixTransform(coverToFrame);
    var right = eyeCoverStrapAnchor(cover, 'right').matrixTransform(coverToFrame);
    var leftTempleX = headEdgeAt(head, left.y - 0.5, 'left') + 0.6;
    var rightTempleX = headEdgeAt(head, foreheadY + 0.5, 'right') - 0.6;
    var turnX = right.x + Math.max(0, eyeBounds.left - 3 - right.x) * 0.65;
    var toStrap = localSvgMatrix(strap.parentElement, frame).inverse();
    function pointText(x, y) {
      var point = new DOMPoint(x, y).matrixTransform(toStrap);
      return fmtTransformNumber(point.x) + ' ' + fmtTransformNumber(point.y);
    }
    // Rise beside the covered eye before crossing the forehead. All control
    // points over the uncovered eye stay above it, so the curve cannot cross it.
    strap.setAttribute('d', 'M ' + pointText(leftTempleX, left.y - 0.5)
      + ' C ' + pointText(leftTempleX + 4, left.y - 1.5) + ', ' + pointText(left.x - 3, left.y - 1) + ', ' + pointText(left.x, left.y)
      + ' M ' + pointText(right.x, right.y)
      + ' C ' + pointText(turnX, right.y - 2) + ', ' + pointText(turnX, foreheadY + 6) + ', ' + pointText(turnX, foreheadY + 4)
      + ' C ' + pointText(turnX, foreheadY - 3) + ', '
      + pointText(rightTempleX - 5, foreheadY - 3) + ', ' + pointText(rightTempleX, foreheadY + 0.5));
  }

  function fitEyeCoverSize(cover, eye, frame) {
    var box = cover.getBBox();
    var center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2);
    var toCover = localSvgMatrix(cover, frame).inverse().multiply(localSvgMatrix(eye, frame));
    var length = eye.getTotalLength();
    var steps = Math.max(12, Math.ceil(length));
    var points = [];
    for (var i = 0; i < steps; i++) {
      var sample = eye.getPointAtLength(length * i / steps);
      points.push(new DOMPoint(sample.x, sample.y).matrixTransform(toCover));
    }
    // The aperture controls the minimum cover size. Keep the chosen size when
    // it already fits, and preserve the patch's aspect ratio when enlarging it.
    function fitsAtFraction(fraction) {
      return points.every(function (point) {
        return cover.isPointInFill({ x: center.x + (point.x - center.x) * 1.06 * fraction,
          y: center.y + (point.y - center.y) * 1.06 * fraction });
      });
    }
    if (fitsAtFraction(1)) return;
    // The solid cover contains its center. Bisect inward from the eye contour,
    // then invert that fraction; no arbitrary size cap can leave an eye exposed.
    var inside = 0;
    var outside = 1;
    for (var step = 0; step < 16; step++) {
      var middle = (inside + outside) / 2;
      if (fitsAtFraction(middle)) inside = middle;
      else outside = middle;
    }
    cover.setAttribute('transform', new DOMMatrix().translate(center.x, center.y).scale(1 / inside).translate(-center.x, -center.y).toString());
  }

  function keepHairOnCrown(svg) {
    var hair = svg.querySelector('[data-hero-slot="hair"][display="inline"]');
    var head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    if (!hair || !head || !proportions) return;
    var style = hair.getAttribute('data-hero-option');
    if (PARTIAL_HEAD_COVERAGE_HAIR_STYLES[style] || style === 'cornrows' || hair.style.clipPath) return;
    var cap = [];
    hair.querySelectorAll('path, ellipse, circle').forEach(function (shape) {
      // Sheen, loose texture and translucent shading are not a scalp cover.
      var fill = shape.getAttribute('fill') || '';
      var opacity = Number(shape.getAttribute('opacity') || 1);
      if (fill.indexOf('hair') === -1 || opacity < 0.8) return;
      cap.push({ shape: shape, inverse: localSvgMatrix(shape, proportions).inverse() });
    });
    if (!cap.length) return;
    var samples = [];
    var length = head.getTotalLength();
    var crownBottom = head.getBBox().y + 24;
    for (var i = 0; i < 64; i++) {
      var point = head.getPointAtLength(length * i / 64);
      if (point.y > crownBottom) continue;
      samples.push(new DOMPoint(point.x + (point.x < 400 ? 1 : -1), point.y + 0.6));
    }
    // A pulled-back cap cannot be lowered/shrunk inside the skull. Find the
    // smallest correction at the crown, leaving long tails' height unchanged.
    var correction = new DOMMatrix();
    for (var step = 0; step <= 28; step++) {
      var scaleX = 1 + step * 0.006;
      correction = new DOMMatrix([scaleX, 0, 0, 1, 400 * (1 - scaleX), -step * 0.5]);
      var inverse = correction.inverse();
      var covered = samples.every(function (point) {
        var local = point.matrixTransform(inverse);
        return cap.some(function (part) { return part.shape.isPointInFill(local.matrixTransform(part.inverse)); });
      });
      if (!covered) continue;
      if (step) {
        ['hair', 'hairline', 'hair-root'].forEach(function (slot) {
          var layer = svg.querySelector('[data-hero-slot="' + slot + '"][display="inline"]');
          if (layer) layer.setAttribute('transform', correction.toString() + ' ' + (layer.getAttribute('transform') || ''));
        });
      }
      return;
    }
  }

  function keepMouthOnFace(svg) {
    var head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    var mouth = svg.querySelector('[data-hero-slot="mouth-style"][display="inline"]');
    if (!head || !proportions || !mouth) return;
    var samples = [];
    // Every painted shape counts: a soft lip shadow can sit below the lip paths.
    mouth.querySelectorAll('path, ellipse, circle, rect').forEach(function (shape) {
      var matrix = localSvgMatrix(shape, proportions);
      var length = shape.getTotalLength();
      var steps = Math.max(2, Math.ceil(length / 3));
      for (var i = 0; i <= steps; i++) {
        var point = shape.getPointAtLength(length * i / steps);
        samples.push(new DOMPoint(point.x, point.y).matrixTransform(matrix));
      }
    });
    // At the lower limit, keep the complete lips inside the jaw. Clipping the
    // mouth would conceal the overflow by cutting off the smile itself.
    var hasChinPatch = svg.querySelector('[data-hero-slot="facial-hair"][display="inline"] [data-hero-chin-hair]');
    var hasChinDimple = svg.querySelector('[data-hero-slot="face-feature"][data-hero-option="chin-dimple"][display="inline"]');
    // A short chin patch needs some skin below the lips, including when both
    // controls request the bottom of a compact face.
    var inset = hasChinPatch ? 6 : (hasChinDimple ? 3 : 0.8);
    var lift = 0;
    while (lift < (hasChinPatch ? 20 : 14) && samples.some(function (point) {
      return !head.isPointInFill({ x: point.x, y: point.y - lift + inset });
    })) lift += 0.5;
    if (lift) mouth.setAttribute('transform', 'translate(0 ' + (-lift) + ') ' + (mouth.getAttribute('transform') || ''));
  }

  function keepNoseAboveMouth(svg) {
    var nose = svg.querySelector('[data-hero-slot="nose-shape"][display="inline"]');
    var mouth = svg.querySelector('[data-hero-slot="mouth-style"][display="inline"]');
    var frame = svg.querySelector('[data-hero-head-proportions]');
    if (!nose || !mouth || !frame) return;
    var bounds = boundsInSvgFrame(nose, frame);
    var upperLip = Infinity;
    // A smile's corners sit above its center. Measure the actual lip contour
    // beneath the nose, so high corners do not needlessly shorten the nose.
    mouth.querySelectorAll('path').forEach(function (path) {
      var matrix = localSvgMatrix(path, frame);
      var length = path.getTotalLength();
      var steps = Math.max(2, Math.ceil(length));
      for (var i = 0; i <= steps; i++) {
        var local = path.getPointAtLength(length * i / steps);
        var point = new DOMPoint(local.x, local.y).matrixTransform(matrix);
        if (point.x >= bounds.left - 1 && point.x <= bounds.right + 1) upperLip = Math.min(upperLip, point.y);
      }
    });
    var lift = bounds.bottom + 1.5 - upperLip;
    if (lift > 0) nose.setAttribute('transform', 'translate(0 ' + (-lift) + ') ' + (nose.getAttribute('transform') || ''));
    // The groove below the nose ends at the upper lip, even when the two
    // features are tuned independently. Its soft ridges sit beneath facial hair.
    var philtrum = svg.querySelector('[data-hero-philtrum]');
    if (philtrum && Number.isFinite(upperLip)) {
      var top = bounds.bottom - Math.max(0, lift) - 0.8;
      var center = (bounds.left + bounds.right) / 2;
      philtrum.setAttribute('transform', 'translate(' + fmtTransformNumber(center) + ' ' + fmtTransformNumber(top)
        + ') scale(' + fmtTransformNumber((bounds.right - bounds.left) / 17) + ' ' + fmtTransformNumber((upperLip - top) / 10) + ')');
    }
  }

  function boundsInSvgFrame(node, frame) {
    var box = node.getBBox();
    var matrix = localSvgMatrix(node, frame);
    var corners = [[box.x, box.y], [box.x + box.width, box.y],
      [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]];
    var points = corners.map(function (point) { return new DOMPoint(point[0], point[1]).matrixTransform(matrix); });
    return {
      left: Math.min.apply(null, points.map(function (point) { return point.x; })),
      right: Math.max.apply(null, points.map(function (point) { return point.x; })),
      top: Math.min.apply(null, points.map(function (point) { return point.y; })),
      bottom: Math.max.apply(null, points.map(function (point) { return point.y; }))
    };
  }

  function smoothContourPath(points) {
    let path = 'M ' + fmtPathNumber(points[0].x) + ' ' + fmtPathNumber(points[0].y);
    for (let index = 0; index < points.length - 1; index++) {
      const previous = points[Math.max(0, index - 1)];
      const start = points[index];
      const end = points[index + 1];
      const next = points[Math.min(points.length - 1, index + 2)];
      path += ' C ' + fmtPathNumber(start.x + (end.x - previous.x) / 6) + ' ' + fmtPathNumber(start.y + (end.y - previous.y) / 6)
        + ', ' + fmtPathNumber(end.x - (next.x - start.x) / 6) + ' ' + fmtPathNumber(end.y - (next.y - start.y) / 6)
        + ', ' + fmtPathNumber(end.x) + ' ' + fmtPathNumber(end.y);
    }
    return path;
  }

  function fitCloseFacialHairToJaw(svg) {
    const band = svg.querySelector('[data-hero-slot="facial-hair"][display="inline"] [data-hero-jaw-band]');
    const head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    const frame = svg.querySelector('[data-hero-head-proportions]');
    if (!band || !head || !frame) return;
    const toHead = localSvgMatrix(band, frame);
    const authoredStart = Number(band.getAttribute('data-hero-jaw-start-y'));
    const authoredDepth = Number(band.getAttribute('data-hero-jaw-depth'));
    const startY = clampNumber(new DOMPoint(400, authoredStart).matrixTransform(toHead).y, 198, 224);
    const depth = clampNumber(authoredDepth * toHead.d, 2.5, 10);
    const jaw = head.getBBox();
    const chinY = jaw.y + jaw.height;
    const outer = [{ x: headEdgeAt(head, startY, 'right'), y: startY }];
    const length = head.getTotalLength();
    const steps = Math.ceil(length / 3);
    for (let index = 0; index <= steps; index++) {
      const point = head.getPointAtLength(length * index / steps);
      if (point.y > startY) outer.push({ x: point.x, y: point.y });
    }
    outer.push({ x: headEdgeAt(head, startY, 'left'), y: startY });
    // A narrow band follows the selected jaw, including a square chin. Move
    // both edges just inside skin so no disconnected triangle hangs below it.
    const inside = outer.map(point => ({ x: 400 + (point.x - 400) * 0.985, y: point.y - 0.5 }));
    const inner = inside.map((point, index) => {
      const taper = Math.sin(Math.PI * index / (inside.length - 1));
      const scale = 1 - depth * taper / (chinY - startY);
      return { x: 400 + (point.x - 400) * scale, y: startY + (point.y - startY) * scale };
    }).reverse();
    const inverse = toHead.inverse();
    const local = inside.concat(inner).map(point => new DOMPoint(point.x, point.y).matrixTransform(inverse));
    band.setAttribute('d', smoothContourPath(local) + ' Z');
  }

  // Sideburns grow down from the temple hairline in front of each ear and
  // taper along the selected cheek. Their outer edge is the head contour
  // itself, so they never hang past the face or float on the cheek.
  function fitSideburnsToCheeks(svg) {
    const group = svg.querySelector('[data-hero-slot="facial-hair"][data-hero-option="sideburns"][display="inline"]');
    const head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    const frame = svg.querySelector('[data-hero-head-proportions]');
    if (!group || !head || !frame) return;
    ['left', 'right'].forEach(function (side) {
      const burn = group.querySelector('[data-hero-sideburn="' + side + '"]');
      if (!burn) return;
      const toHead = localSvgMatrix(burn, frame);
      // Authored temple and earlobe heights carry the facial-hair tuning.
      const topY = clampNumber(new DOMPoint(400, 168).matrixTransform(toHead).y, 152, 186);
      const bottomY = clampNumber(new DOMPoint(400, 209).matrixTransform(toHead).y, topY + 20, headContourBottom(head) - 18);
      const width = clampNumber(6.4 * Math.abs(toHead.a), 3.2, 10);
      const inward = side === 'left' ? 1 : -1;
      const outer = [];
      const inner = [];
      const shade = [];
      const strand = [];
      const steps = 10;
      for (let index = 0; index <= steps; index++) {
        const t = index / steps;
        const y = topY + (bottomY - topY) * t;
        const edge = headEdgeAt(head, y, side) + inward * 0.5;
        // Full width under the hairline, then a soft taper to a rounded tip.
        const w = width * (t < 0.35 ? 1 : Math.pow(Math.cos((t - 0.35) / 0.65 * Math.PI / 2), 0.7)) + 0.6;
        outer.push({ x: edge, y: y });
        inner.push({ x: edge + inward * w, y: y + (t === 0 ? 2.6 : 0) });
        shade.push({ x: edge + inward * w * 0.62, y: y + (t === 0 ? 1.6 : 0) });
        if (t >= 0.12 && t <= 0.78) strand.push({ x: edge + inward * w * 0.38, y: y });
      }
      const inverse = toHead.inverse();
      const local = function (points) {
        return points.map(function (point) { return new DOMPoint(point.x, point.y).matrixTransform(inverse); });
      };
      burn.setAttribute('d', smoothContourPath(local(outer.concat(inner.slice().reverse()))) + ' Z');
      const shading = group.querySelector('[data-hero-sideburn-shade="' + side + '"]');
      if (shading) shading.setAttribute('d', smoothContourPath(local(shade.concat(inner.slice().reverse()))) + ' Z');
      const strands = group.querySelector('[data-hero-sideburn-strands="' + side + '"]');
      if (strands && strand.length > 1) strands.setAttribute('d', smoothContourPath(local(strand)));
    });
  }

  function keepFacialHairAttachedToJaw(svg) {
    const hair = svg.querySelector('[data-hero-slot="facial-hair"][display="inline"]');
    const head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    const frame = svg.querySelector('[data-hero-head-proportions]');
    if (!hair || !head || !frame) return;
    const style = hair.getAttribute('data-hero-option');
    if (hair.querySelector('[data-hero-jaw-band]') || !BEARD_CONTOUR_FACIAL_HAIR_STYLES[style]) return;
    const authoredRoots = Array.from(hair.querySelectorAll('[data-hero-beard-root]'));
    const silhouettes = authoredRoots.length ? authoredRoots
      : Array.from(hair.querySelectorAll(':scope > path')).slice(0, 1);
    const roots = [];
    silhouettes.forEach(shape => {
      const matrix = localSvgMatrix(shape, frame);
      const length = shape.getTotalLength();
      const steps = Math.ceil(length / 1.5);
      for (let i = 0; i <= steps; i++) {
        const point = shape.getPointAtLength(length * i / steps);
        // Curled silhouettes have upward-facing tips below the chin; only
        // their authored cheek/underlip boundary is attached to the face.
        if (!authoredRoots.length && (shape.isPointInFill({ x: point.x, y: point.y - 0.35 }) || !shape.isPointInFill({ x: point.x, y: point.y + 0.35 }))) continue;
        roots.push(new DOMPoint(point.x, point.y + 0.6).matrixTransform(matrix));
      }
    });
    if (!roots.length) return;
    let best;
    let cost = Infinity;
    for (let shrink = 0; shrink <= 30; shrink++) {
      const scaleX = 1 - shrink * 0.01;
      for (let lift = 0; lift <= 24; lift += 0.5) {
        if (shrink + lift >= cost) continue;
        if (!roots.every(point => head.isPointInFill({ x: 400 + (point.x - 400) * scaleX, y: point.y - lift }))) continue;
        best = new DOMMatrix([scaleX, 0, 0, 1, 400 * (1 - scaleX), -lift]);
        cost = shrink + lift;
        break;
      }
    }
    if (best && cost) prependTransformInSvgFrame(hair, frame, best);
  }

  function fitChinDetails(svg) {
    var details = svg.querySelectorAll('[data-hero-slot="facial-hair"][display="inline"] [data-hero-chin-hair], [data-hero-slot="face-feature"][display="inline"] [data-hero-chin-detail]');
    details.forEach(function (patch) { fitDetailOnChin(svg, patch); });
  }

  function fitDetailOnChin(svg, patch) {
    var head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    var mouth = svg.querySelector('[data-hero-slot="mouth-style"][display="inline"]');
    var frame = svg.querySelector('[data-hero-head-proportions]');
    if (!patch || !head || !mouth || !frame) return;
    patch.removeAttribute('transform');
    var bounds = boundsInSvgFrame(patch, frame);
    var lip = boundsInSvgFrame(mouth, frame);
    var jaw = head.getBBox();
    var topLimit = lip.bottom + 0.5;
    var bottomLimit = jaw.y + jaw.height - 1;
    var height = Math.min(bounds.bottom - bounds.top, bottomLimit - topLimit);
    var top = clampNumber(bounds.top, topLimit, bottomLimit - height);
    var center = (bounds.left + bounds.right) / 2;
    var scaleY = height / (bounds.bottom - bounds.top);
    var correction = new DOMMatrix([1, 0, 0, scaleY, 400 - center, top - bounds.top * scaleY]);
    // Keep the entire patch rather than masking away its lower tip. Width is
    // bounded by the chin's actual contour, not by a head-style lookup table.
    var leftEdge = headEdgeAt(head, bottomLimit - 0.5, 'left') + 0.6;
    var rightEdge = headEdgeAt(head, bottomLimit - 0.5, 'right') - 0.6;
    var width = Math.min(bounds.right - bounds.left, rightEdge - leftEdge);
    var scaleX = width / (bounds.right - bounds.left);
    correction.a = scaleX;
    correction.e = 400 - center * scaleX;
    var parent = localSvgMatrix(patch.parentElement, frame);
    patch.setAttribute('transform', parent.inverse().multiply(correction).multiply(parent).toString());
  }

  function fitMustacheToUpperLip(svg) {
    var mustache = svg.querySelector('[data-hero-slot="facial-hair"][display="inline"] [data-hero-mustache]');
    var mouth = svg.querySelector('[data-hero-slot="mouth-style"][display="inline"]');
    var frame = svg.querySelector('[data-hero-head-proportions]');
    if (!mustache || !mouth || !frame) return;
    mustache.removeAttribute('transform');
    var hair = boundsInSvgFrame(mustache, frame);
    var lip = boundsInSvgFrame(mouth, frame);
    // Independent facial-hair controls reshape the mustache, but its lower
    // edge stays attached to the upper lip instead of becoming a second mouth.
    var bottom = clampNumber(hair.bottom, lip.top - 1.5, lip.top + 0.25);
    var correction = new DOMMatrix().translate(0, bottom - hair.bottom);
    var parent = localSvgMatrix(mustache.parentElement, frame);
    mustache.setAttribute('transform', parent.inverse().multiply(correction).multiply(parent).toString());
  }

  function fitWiredEarbudCables(svg) {
    var accessory = svg.querySelector('[data-hero-slot="accessory"][data-hero-option="wired-earbuds"][display="inline"]');
    var neck = svg.querySelector('[data-hero-neck-base]');
    var outfit = svg.querySelector('[data-hero-slot="outfit-style"][display="inline"]');
    if (!accessory || !neck) return;
    var neckBounds = neck.getBBox();
    // Both garments and the neck are authored in the body surface frame. The
    // selected garment carries its own tuning as well as the fitted body.
    var collarFrame = outfit || neck;
    var toAccessory = localSvgMatrix(accessory, svg).inverse();
    var collarMatrix = toAccessory.multiply(localSvgMatrix(collarFrame, svg));
    ['left', 'right'].forEach(function (side) {
      var bud = accessory.querySelector('[data-hero-ear-attachment="' + side + '"] circle');
      var cable = accessory.querySelector('[data-hero-earbud-cable="' + side + '"]');
      if (!bud || !cable) return;
      var budBounds = bud.getBBox();
      var start = new DOMPoint(budBounds.x + budBounds.width / 2, budBounds.y + budBounds.height - 0.6)
        .matrixTransform(localSvgMatrix(bud, accessory));
      var direction = side === 'left' ? -1 : 1;
      var end = new DOMPoint(neckBounds.x + neckBounds.width / 2, neckBounds.y + neckBounds.height + 3)
        .matrixTransform(collarMatrix);
      var fall = Math.max(12, end.y - start.y);
      // A soft hanging curve keeps the wire outside the jaw and enters the
      // collar by three units, leaving no floating end during the small nod.
      var d = 'M ' + fmtTransformNumber(start.x) + ' ' + fmtTransformNumber(start.y)
        + ' C ' + fmtTransformNumber(start.x + direction * 1.5) + ' ' + fmtTransformNumber(start.y + fall * 0.58)
        + ', ' + fmtTransformNumber(end.x + direction * Math.abs(end.x - start.x) * 0.66) + ' ' + fmtTransformNumber(end.y - 2)
        + ', ' + fmtTransformNumber(end.x) + ' ' + fmtTransformNumber(end.y);
      cable.querySelectorAll('path').forEach(function (path) { path.setAttribute('d', d); });
    });
  }

  function headEdgeAt(surface, y, side) {
    var inside = 400;
    var outside = side === 'left' ? 310 : 490;
    for (var i = 0; i < 12; i++) {
      var middle = (inside + outside) / 2;
      if (surface.isPointInFill({ x: middle, y: y })) inside = middle;
      else outside = middle;
    }
    return inside;
  }

  function fitEarsToHeadSurface(svg) {
    var head = svg.querySelector('[data-hero-slot="head-shape"][display="inline"] > path');
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    var ears = svg.querySelector('[data-hero-slot="ear-shape"][display="inline"]');
    if (!head || !proportions || !ears) return;
    // Ear slots are direct children of the proportions layer. Local matrices
    // also work in detached SVG templates used for choice thumbnails.
    var earTransform = ears.transform.baseVal.consolidate();
    var earToHead = earTransform ? earTransform.matrix : new DOMMatrix();
    ['left', 'right'].forEach(function (side) {
      var ear = ears.querySelector('[data-hero-face-detail="ear-' + side + '"]');
      if (!ear) return;
      ear.removeAttribute('transform');
      var bounds = ear.getBBox();
      var innerX = side === 'left' ? bounds.x + bounds.width : bounds.x;
      var inner = new DOMPoint(innerX, bounds.y + bounds.height / 2).matrixTransform(earToHead);
      // Maintain a small overlap with the actual cheek contour, not an
      // approximate width category that leaves narrow heads with floating ears.
      var anchor = headEdgeAt(head, inner.y, side) + (side === 'left' ? 2 : -2);
      var correction = side === 'left' ? Math.max(0, anchor - inner.x) : Math.min(0, anchor - inner.x);
      if (correction) ear.setAttribute('transform', 'translate(' + fmtTransformNumber(correction / earToHead.a) + ' 0)');
    });
    fitEarMountedAccessories(svg);
  }

  function fitEarMountedAccessories(svg) {
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    var ears = svg.querySelector('[data-hero-slot="ear-shape"][display="inline"]');
    var attachments = svg.querySelectorAll('[data-hero-ear-attachment]');
    attachments.forEach(function (attachment) { attachment.removeAttribute('transform'); });
    if (!proportions || !ears) return;
    var reference = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    reference.setAttribute('transform', ears.getAttribute('data-hero-base-transform') || '');
    var baseMatrix = localSvgMatrix(reference, null);
    attachments.forEach(function (attachment) {
      var accessory = attachment.closest('[data-hero-slot="accessory"]');
      if (!accessory || accessory.getAttribute('display') !== 'inline') return;
      var side = attachment.getAttribute('data-hero-ear-attachment');
      var ear = ears.querySelector('[data-hero-face-detail="ear-' + side + '"]');
      if (!ear) return;
      var bounds = ear.getBBox();
      var anchor = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      var original = anchor.matrixTransform(baseMatrix);
      var fitted = anchor.matrixTransform(localSvgMatrix(ear, proportions));
      // Follow both relative ear tuning and the final contour correction.
      // Mirror transforms stay inside the wrapper; device widths stay intact.
      var moved = new DOMPoint(fitted.x - original.x, fitted.y - original.y);
      var receiver = attachment.querySelector('[data-hero-ear-receiver]');
      if (receiver) {
        // A hearing aid can change size, but its receiver remains inserted in
        // the lower concha rather than following accessory-wide translation.
        var receiverBounds = receiver.getBBox();
        var receiverCenter = new DOMPoint(receiverBounds.x + receiverBounds.width / 2,
          receiverBounds.y + receiverBounds.height / 2).matrixTransform(localSvgMatrix(receiver, proportions));
        var socket = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height * 0.75)
          .matrixTransform(localSvgMatrix(ear, proportions));
        moved = new DOMPoint(socket.x - receiverCenter.x, socket.y - receiverCenter.y);
      }
      var accessoryParent = localSvgMatrix(attachment.parentElement, proportions);
      var inverseDirection = new DOMMatrix([
        accessoryParent.a, accessoryParent.b, accessoryParent.c, accessoryParent.d, 0, 0
      ]).inverse();
      var local = moved.matrixTransform(inverseDirection);
      attachment.setAttribute('transform', 'translate(' + fmtTransformNumber(local.x) + ' ' + fmtTransformNumber(local.y) + ')');
    });
  }

  function tuneAttachedEyelashes(svg, tuning) {
    var eyes = svg.querySelector('[data-hero-slot="eye-shape"][display="inline"]');
    var lidSamples = eyes ? eyeLidSamples(svg, eyes.getAttribute('data-hero-option')) : null;
    var groups = svg.querySelectorAll('[data-hero-slot="eyelash-style"]');
    for (var i = 0; i < groups.length; i++) {
      var path = groups[i].querySelector('[data-hero-lash-path]');
      if (!path || !path.hasAttribute('data-hero-lash-family')) continue;
      var family = path.getAttribute('data-hero-lash-family');
      var underFrames = path.getAttribute('data-hero-lash-fit') === 'under-frames';
      path.setAttribute('d', buildEyelashPath(groups[i].getAttribute('data-hero-option'), family, underFrames, tuning, lidSamples));
    }
  }

  function counterHeadTuningForBodyAccessories(svg) {
    var proportions = svg.querySelector('[data-hero-head-proportions]');
    var transform = proportions && proportions.transform.baseVal.consolidate();
    if (!transform) return;
    var inverse = domMatrixFromSvg(transform.matrix).inverse();
    for (var i = 0; i < BODY_BOUND_ACCESSORIES.length; i++) {
      var group = svg.querySelector('[data-hero-slot="accessory"][data-hero-option="' + BODY_BOUND_ACCESSORIES[i] + '"]');
      if (group) group.setAttribute('transform', inverse.toString() + ' ' + (group.getAttribute('transform') || ''));
    }
  }

  function fitPrimaryBeltToTorso(svg, belt, band) {
    belt.removeAttribute('transform');
    if (svg.getAttribute('data-hero-kind') !== 'human') return;
    var torso = svg.querySelector('[data-hero-slot="body-shape"][display="inline"]')
      || svg.querySelector('[data-hero-default-torso]');
    if (!torso) return;
    var waist = boundsInSvgFrame(band, svg);
    var centerY = (waist.top + waist.bottom) / 2;
    var centerX = (waist.left + waist.right) / 2;
    var edges = [];
    torso.querySelectorAll('path').forEach(function (surface) {
      if (surface.getAttribute('fill') === 'none') return;
      var inverse = localSvgMatrix(surface, svg).inverse();
      function contains(x) {
        return surface.isPointInFill(new DOMPoint(x, centerY).matrixTransform(inverse));
      }
      // Sleeve bridges and decorative planes do not reach the waist center.
      if (!contains(centerX)) return;
      var bounds = boundsInSvgFrame(surface, svg);
      [bounds.left - 1, bounds.right + 1].forEach(function (outside) {
        var inside = centerX;
        for (var step = 0; step < 12; step++) {
          var middle = (inside + outside) / 2;
          if (contains(middle)) inside = middle;
          else outside = middle;
        }
        edges.push(inside);
      });
    });
    if (!edges.length || waist.right <= waist.left) return;
    var left = Math.min.apply(null, edges);
    var right = Math.max.apply(null, edges);
    var scale = (right - left) / (waist.right - waist.left);
    prependTransformInSvgFrame(belt, svg, new DOMMatrix([scale, 0, 0, 1,
      (left + right) / 2 - centerX * scale, 0]));
  }

  function fitUtilityBeltToWaist(svg) {
    var original = svg.querySelector('[data-hero-default-belt]');
    var waistBand = svg.querySelector('[data-hero-belt-band="default"]');
    if (!original || !waistBand) return;
    original.setAttribute('display', 'inline');
    // The shared body-rig scale is deliberately conservative; the actual
    // torso contour is the belt anchor for petite and fuller frames alike.
    fitPrimaryBeltToTorso(svg, original, waistBand);
    var utility = svg.querySelector('[data-hero-slot="accessory"][data-hero-option="utility-belt"][display="inline"]');
    var utilityBand = utility && utility.querySelector('[data-hero-belt-band="utility"]');
    if (!utilityBand) return;
    var waist = boundsInSvgFrame(waistBand, svg);
    var belt = boundsInSvgFrame(utilityBand, svg);
    var waistWidth = waist.right - waist.left;
    var beltWidth = belt.right - belt.left;
    if (waistWidth <= 0 || beltWidth <= 0) return;
    var correction = new DOMMatrix()
      .translate((waist.left + waist.right) / 2, (waist.top + waist.bottom) / 2)
      .scale(waistWidth / beltWidth, 1)
      .translate(-(belt.left + belt.right) / 2, -(belt.top + belt.bottom) / 2);
    prependTransformInSvgFrame(utility, svg, correction);
    // This is an alternative belt, seated on the body's actual waist after
    // tuning. Painting the original beneath it creates a second floating belt.
    original.setAttribute('display', 'none');
  }

  function normalizeMilestoneTier(value) {
    var normalized = String(value || 'none').toLowerCase().replace(/^milestone-/, '');
    return MILESTONE_TIERS.indexOf(normalized) !== -1 ? normalized : 'none';
  }

  function normalizeMuscleStrength(value) {
    var strength = Number(value);
    if (!Number.isFinite(strength)) return 0;
    return Math.max(0, Math.min(100, Math.round(strength)));
  }

  function muscleStrengthBlend(value) {
    var strength = normalizeMuscleStrength(value);
    for (var i = 0; i < MUSCLE_STRENGTH_TIERS.length - 1; i++) {
      var lower = MUSCLE_STRENGTH_TIERS[i];
      var upper = MUSCLE_STRENGTH_TIERS[i + 1];
      if (strength <= upper.strength) {
        var span = upper.strength - lower.strength;
        var weight = span ? (strength - lower.strength) / span : 0;
        if (weight <= 0) return { lower: lower.tier, upper: lower.tier, weight: 0 };
        if (weight >= 1) return { lower: upper.tier, upper: upper.tier, weight: 0 };
        return {
          lower: lower.tier,
          upper: upper.tier,
          weight: Math.max(0, Math.min(1, weight))
        };
      }
    }
    return { lower: 'infinity', upper: 'infinity', weight: 0 };
  }

  function formatMuscleNumber(value) {
    return Number(value).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }

  function pathCommandSignature(d) {
    var commands = String(d || '').match(/[MmLlHhVvCcSsQqTtAaZz]/g);
    return commands ? commands.join('') : '';
  }

  function pathNumbers(d) {
    var matches = String(d || '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig);
    return matches ? matches.map(Number) : [];
  }

  function interpolatePathData(fromD, toD, weight) {
    var fromNumbers = pathNumbers(fromD);
    var toNumbers = pathNumbers(toD);
    if (fromNumbers.length !== toNumbers.length || pathCommandSignature(fromD) !== pathCommandSignature(toD)) return fromD;
    var index = 0;
    return String(fromD).replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig, function () {
      var value = fromNumbers[index] + (toNumbers[index] - fromNumbers[index]) * weight;
      index += 1;
      return formatMuscleNumber(value);
    });
  }

  function rememberMuscleTemplatePath(path) {
    if (!path || path.hasAttribute('data-hero-template-d')) return;
    path.setAttribute('data-hero-template-d', path.getAttribute('d') || '');
    path.setAttribute('data-hero-template-stroke-width', path.getAttribute('stroke-width') || '');
  }

  function restoreMuscleTemplatePath(path) {
    if (!path) return;
    rememberMuscleTemplatePath(path);
    path.setAttribute('d', path.getAttribute('data-hero-template-d') || '');
    var strokeWidth = path.getAttribute('data-hero-template-stroke-width');
    if (strokeWidth) path.setAttribute('stroke-width', strokeWidth);
  }

  function interpolateMuscleSilhouette(activeGroup, upperGroup, weight) {
    if (!activeGroup || !upperGroup || weight <= 0) return;
    var activePath = activeGroup.querySelector('path');
    var upperPath = upperGroup.querySelector('path');
    if (!activePath || !upperPath) return;
    rememberMuscleTemplatePath(activePath);
    rememberMuscleTemplatePath(upperPath);
    var fromD = activePath.getAttribute('data-hero-template-d') || activePath.getAttribute('d') || '';
    var toD = upperPath.getAttribute('data-hero-template-d') || upperPath.getAttribute('d') || '';
    activePath.setAttribute('d', interpolatePathData(fromD, toD, weight));

    var fromStroke = Number(activePath.getAttribute('data-hero-template-stroke-width'));
    var toStroke = Number(upperPath.getAttribute('data-hero-template-stroke-width'));
    if (Number.isFinite(fromStroke) && Number.isFinite(toStroke)) {
      activePath.setAttribute('stroke-width', formatMuscleNumber(fromStroke + (toStroke - fromStroke) * weight));
    }
  }

  function applyBruinMuscleStrength(svg, strength) {
    // Shared definitions drive both mirrored arms. Always interpolate from the
    // authored baseline so rank changes, uploads and preview rerenders cannot drift.
    const weight = strength / 100;
    svg.querySelectorAll('[data-hero-bruin-muscle-max]').forEach(function (path) {
      rememberMuscleTemplatePath(path);
      const baseline = path.getAttribute('data-hero-template-d');
      const maximum = path.getAttribute('data-hero-bruin-muscle-max');
      path.setAttribute('d', weight ? interpolatePathData(baseline, maximum, weight) : baseline);
    });
  }

  function applyMuscleStrengthToSvg(svg, value) {
    if (!svg) return;
    var strength = normalizeMuscleStrength(value);
    var blend = muscleStrengthBlend(strength);
    svg.setAttribute('data-hero-muscle-strength', String(strength));
    svg.setAttribute('data-hero-muscle-lower', blend.lower);
    svg.setAttribute('data-hero-muscle-upper', blend.upper);
    svg.setAttribute('data-hero-muscle-blend', formatMuscleNumber(blend.weight));
    svg.style.setProperty('--hero-muscle-strength', formatMuscleNumber(strength / 100));
    svg.style.setProperty('--hero-muscle-bulk', formatMuscleNumber(strength / 100));
    svg.style.setProperty('--hero-muscle-definition', formatMuscleNumber(Math.max(0, (strength - 20) / 80)));
    svg.style.setProperty('--hero-muscle-separation', formatMuscleNumber(Math.max(0, (strength - 55) / 45)));
    applyBruinMuscleStrength(svg, strength);

    var groups = svg.querySelectorAll('[data-hero-slot="muscle-strength"]');
    var bodyType = svg.getAttribute('data-hero-body') || 'average';
    var armVolume = svg.getAttribute('data-hero-kind') === 'bruin' ? 1 : (BODY_ARM_VOLUME[bodyType] || 1);
    svg.setAttribute('data-hero-arm-volume', formatMuscleNumber(armVolume));
    var zones = {};
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      restoreMuscleTemplatePath(group.querySelector('path'));
      group.removeAttribute('data-hero-muscle-active');
      group.style.opacity = '';
      group.setAttribute('display', 'none');
      setGroupTransform(group, '', 'data-hero-arm-volume');
      zones[group.getAttribute('data-hero-muscle-zone')] = true;
    }

    var zoneNames = Object.keys(zones);
    for (var z = 0; z < zoneNames.length; z++) {
      var zone = zoneNames[z];
      var activeGroup = svg.querySelector('[data-hero-slot="muscle-strength"][data-hero-option="' + blend.lower + '"][data-hero-muscle-zone="' + zone + '"]');
      var upperGroup = svg.querySelector('[data-hero-slot="muscle-strength"][data-hero-option="' + blend.upper + '"][data-hero-muscle-zone="' + zone + '"]');
      if (!activeGroup) continue;
      activeGroup.setAttribute('display', 'inline');
      activeGroup.setAttribute('data-hero-muscle-active', 'true');
      interpolateMuscleSilhouette(activeGroup, upperGroup, blend.weight);
      var armCenterX = zone.indexOf('left-') === 0 ? 322 : 478;
      var volumeTransform = affineFitTransform({ scaleX: armVolume, scaleY: 1 }, armCenterX, 0);
      setGroupTransform(activeGroup, volumeTransform, 'data-hero-arm-volume', formatMuscleNumber(armVolume));
    }
  }

  function applyMilestoneToSvg(svg, tier, muscleStrength) {
    if (!svg) return;
    var normalized = normalizeMilestoneTier(tier);
    var tokens = MILESTONE_TOKENS[normalized] || MILESTONE_TOKENS.none;
    var requestedStrength = muscleStrength === undefined || muscleStrength === null
      ? MILESTONE_MUSCLE_STRENGTH[normalized]
      : muscleStrength;
    requestedStrength = normalizeMuscleStrength(requestedStrength);
    svg.setAttribute('data-hero-milestone', normalized);
    svg.setAttribute('data-hero-progress-muscle-strength', String(requestedStrength));
    svg.removeAttribute('data-hero-body-arm-strength');
    svg.style.setProperty('--hero-milestone-metal', tokens.metal);
    svg.style.setProperty('--hero-milestone-metal-light', tokens.metalLight);
    svg.style.setProperty('--hero-milestone-metal-dark', tokens.metalDark);
    svg.style.setProperty('--hero-milestone-glow', tokens.glow);
    svg.style.setProperty('--hero-milestone-jewel', tokens.jewel);
    setSlot(svg, 'milestone-power', normalized);
    applyMuscleStrengthToSvg(svg, requestedStrength);
  }

  function applyMilestoneToScope(tier, scope, muscleStrength) {
    var root = scope || document;
    var normalized = normalizeMilestoneTier(tier);
    var svgs = root.querySelectorAll('[data-gym-hero-svg]');
    for (var i = 0; i < svgs.length; i++) applyMilestoneToSvg(svgs[i], normalized, muscleStrength);
  }

  function setMultiSlot(svg, slotName, options) {
    var selected = {};
    for (var i = 0; i < options.length; i++) selected[options[i]] = true;
    var groups = svg.querySelectorAll('[data-hero-slot="' + slotName + '"]');
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      var opt = group.getAttribute('data-hero-option');
      var show = opt === 'none' ? options.length === 0 : !!selected[opt];
      group.setAttribute('display', show ? 'inline' : 'none');
    }
  }

  function setHeroKindLayers(svg, kind) {
    var heroKind = normalizeHeroKind(kind);
    var groups = svg.querySelectorAll('[data-hero-kind-layer]');
    for (var i = 0; i < groups.length; i++) {
      var group = groups[i];
      var visible = group.getAttribute('data-hero-kind-layer') === heroKind
        || group.getAttribute('data-hero-also-kind') === heroKind;
      group.setAttribute('display', visible ? 'inline' : 'none');
    }
  }

  function applyBodyRigFit(svg, bodyType) {
    var scaleX = BODY_RIG_FITS[bodyType] || 1;
    var targets = svg.querySelectorAll('[data-hero-body-fit-target]');
    for (var i = 0; i < targets.length; i++) {
      var target = targets[i].getAttribute('data-hero-body-fit-target');
      // The animated forearms terminate in fixed barbell hands. Horizontal
      // scaling belongs on clothing/body surfaces, never on that articulated
      // arm chain, or the wrists detach at narrow and broad frame extremes.
      var targetScaleX = target === 'arms' ? 1 : scaleX;
      var transform = affineFitTransform({
        scaleX: targetScaleX,
        scaleY: 1
      }, 400, 268);
      setGroupTransform(targets[i], transform, 'data-hero-body-fit', bodyType);
    }
    svg.style.setProperty('--hero-body-fit-x', formatMuscleNumber(scaleX));
    svg.style.setProperty('--hero-lower-body-fit-y', '1');
  }

  function applyBodyAccessoryFit(svg, bodyType) {
    var frameScale = BODY_RIG_FITS[bodyType] || 1;
    // Torso-width differences are stronger than the conservative shared-rig
    // fit. Amplify that delta for belts/straps while keeping useful bounds.
    var accessoryScaleX = clampNumber(1 + (frameScale - 1) * 2.4, 0.7, 1.25);
    var inverseHeadScale = 1 / 1.16;
    var transform = affineFitTransform({
      scaleX: inverseHeadScale * accessoryScaleX,
      scaleY: inverseHeadScale
    }, 400, 252);
    for (var i = 0; i < BODY_BOUND_ACCESSORIES.length; i++) {
      var group = svg.querySelector(
        '[data-hero-slot="accessory"][data-hero-option="' + BODY_BOUND_ACCESSORIES[i] + '"]'
      );
      setGroupTransform(group, transform, 'data-hero-body-accessory-fit', bodyType);
    }
    svg.style.setProperty('--hero-body-accessory-fit-x', formatMuscleNumber(accessoryScaleX));
  }

  function applyBodyTypeToSvg(svg, bodyType) {
    bodyType = canonicalChoiceValue('bodyType', bodyType);
    svg.setAttribute('data-hero-body', bodyType);
    var features = BODY_SILHOUETTES[bodyType] || [];
    for (var f = 0; f < ALL_SILHOUETTE_FEATURES.length; f++) {
      var feat = ALL_SILHOUETTE_FEATURES[f];
      var groups = svg.querySelectorAll('[data-hero-slot="silhouette"][data-hero-feature="' + feat + '"]');
      var show = features.indexOf(feat) !== -1;
      for (var i = 0; i < groups.length; i++) {
        groups[i].setAttribute('display', show ? 'inline' : 'none');
      }
    }

    var bodyShape = BODY_SHAPES[bodyType];
    var bodyShapeGroups = svg.querySelectorAll('[data-hero-slot="body-shape"]');
    for (var bi = 0; bi < bodyShapeGroups.length; bi++) {
      var bg = bodyShapeGroups[bi];
      bg.setAttribute('display', bg.getAttribute('data-hero-option') === bodyShape ? 'inline' : 'none');
    }
    var defaultTorso = svg.querySelector('[data-hero-default-torso]');
    if (defaultTorso) {
      defaultTorso.style.display = bodyShape ? 'none' : '';
    }
    applyBodyRigFit(svg, bodyType);
    applyBodyAccessoryFit(svg, bodyType);
  }

  function applyHairMaterialTokens(target, prefix, color, tokens) {
    target.style.setProperty(prefix, color);
    target.style.setProperty(prefix + '-light', tokens.hairHighlight);
    target.style.setProperty(prefix + '-specular', tokens.hairSpecular);
    target.style.setProperty(prefix + '-dark', darken(color, 0.35));
    target.style.setProperty(prefix + '-rim', tokens.hairRim);
    target.style.setProperty(prefix + '-shadow', tokens.hairShadow);
    target.style.setProperty(prefix + '-detail-opacity', tokens.hairDetailOpacity);
  }

  function applyIndependentHairColors(svg, appearance, hairTokens) {
    var beardColor = appearance.facialHairColor || appearance.hairColor;
    var beardTokens = beardColor === appearance.hairColor
      ? hairTokens : avatarContrastTokens(appearance.skin, beardColor);
    // Paint servers live in defs, so their colors must also exist on the SVG.
    applyHairMaterialTokens(svg, '--hero-facial-hair', beardColor, beardTokens);
    svg.querySelectorAll('[data-hero-slot="facial-hair"]').forEach(function (group) {
      applyHairMaterialTokens(group, '--hero-hair', beardColor, beardTokens);
    });
    var eyebrowColor = appearance.eyebrowColor || appearance.hairColor;
    var eyebrowTokens = eyebrowColor === appearance.hairColor
      ? hairTokens : avatarContrastTokens(appearance.skin, eyebrowColor);
    // Preserve the chosen hair pigment; a fine edge supplies local definition.
    svg.querySelectorAll('[data-hero-slot="eyebrow"]').forEach(function (group) {
      group.style.setProperty('--hero-eyebrow', eyebrowColor);
      group.style.setProperty('--hero-eyebrow-rim', eyebrowTokens.eyebrow);
    });
    // Lashes grow from the dark lid line. The brow contrast token may turn
    // light on similar skin and hair, which reads as rays instead of lashes.
    svg.style.setProperty('--hero-eyelash', mix(mix(hairTokens.faceEdgeInk, darken(eyebrowColor, 0.5), 0.45), '#0b0706', 0.35));
  }

  function applyAvatarColorTokens(svg, state, contrastTokens) {
    contrastTokens = contrastTokens || avatarContrastTokens(state.appearance.skin, state.appearance.hairColor);
    svg.style.setProperty('--hero-skin-light', state.appearance.skin);
    svg.style.setProperty('--hero-skin', darken(state.appearance.skin, 0.22));
    svg.style.setProperty('--hero-skin-mid', contrastTokens.skinMid);
    svg.style.setProperty('--hero-skin-ambient', contrastTokens.skinAmbient);
    svg.style.setProperty('--hero-skin-scatter', contrastTokens.skinScatter);
    svg.style.setProperty('--hero-skin-shadow', contrastTokens.skinShadow);
    svg.style.setProperty('--hero-skin-highlight', contrastTokens.skinHighlight);
    svg.style.setProperty('--hero-skin-highlight-soft', contrastTokens.skinHighlightSoft);
    svg.style.setProperty('--hero-face-form-light', contrastTokens.faceFormLight);
    svg.style.setProperty('--hero-face-edge-ink', contrastTokens.faceEdgeInk);
    svg.style.setProperty('--hero-face-accent', contrastTokens.faceAccent);
    svg.style.setProperty('--hero-lip-seam', contrastTokens.lipSeam);
    svg.style.setProperty('--hero-face-line', contrastTokens.faceLine);
    svg.style.setProperty('--hero-face-shadow', contrastTokens.faceShadow);
    svg.style.setProperty('--hero-face-plane-shadow', contrastTokens.facePlaneShadow);
    svg.style.setProperty('--hero-jaw-line', contrastTokens.jawLine);
    svg.style.setProperty('--hero-face-mark', contrastTokens.faceMark);
    svg.style.setProperty('--hero-nose-fill', contrastTokens.noseFill);
    svg.style.setProperty('--hero-nose-highlight', contrastTokens.noseHighlight);
    svg.style.setProperty('--hero-hand-highlight', contrastTokens.handHighlight);
    svg.style.setProperty('--hero-cheek', contrastTokens.cheek);
    var blushStyle = state.appearance.blushStyle || 'natural';
    svg.style.setProperty('--hero-cheek-opacity', cheekOpacityForBlush(blushStyle, contrastTokens));
    svg.style.setProperty('--hero-mouth-fill', contrastTokens.mouthFill);
    svg.style.setProperty('--hero-mouth-line', contrastTokens.mouthLine);
    svg.style.setProperty('--hero-lip-fill', contrastTokens.lipFill);
    svg.style.setProperty('--hero-lip-shadow', contrastTokens.lipShadow);
    svg.style.setProperty('--hero-lip-highlight', contrastTokens.lipHighlight);
    svg.style.setProperty('--hero-lip-reflection', contrastTokens.lipReflection);
    svg.style.setProperty('--hero-lip-surface-gain', contrastTokens.lipSurfaceGain);
    applyHairMaterialTokens(svg, '--hero-hair', state.appearance.hairColor, contrastTokens);
    applyIndependentHairColors(svg, state.appearance, contrastTokens);
    svg.style.setProperty('--hero-eye', state.appearance.eyeColor);
    svg.style.setProperty('--hero-eye-light', lighten(state.appearance.eyeColor, 0.38));
    svg.style.setProperty('--hero-eye-dark', darken(state.appearance.eyeColor, 0.54));
    svg.style.setProperty('--hero-eyebrow', contrastTokens.eyebrow);
    svg.style.setProperty('--hero-feature-rim', contrastTokens.featureRim);
    svg.style.setProperty('--hero-feature-shadow', contrastTokens.featureShadow);
    svg.style.setProperty('--hero-nose-opacity', contrastTokens.noseOpacity);
    svg.style.setProperty('--hero-nose-bridge-opacity', contrastTokens.noseBridgeOpacity);
    svg.style.setProperty('--hero-nose-plane-opacity', contrastTokens.nosePlaneOpacity);
    svg.style.setProperty('--hero-nose-highlight-opacity', contrastTokens.noseHighlightOpacity);
    svg.style.setProperty('--hero-nostril-opacity', contrastTokens.nostrilOpacity);
    svg.style.setProperty('--hero-contour-opacity', contrastTokens.contourOpacity);
    svg.style.setProperty('--hero-subtle-line-opacity', contrastTokens.subtleLineOpacity);
    svg.style.setProperty('--hero-smile-crease-opacity', contrastTokens.smileCreaseOpacity);
    svg.style.setProperty('--hero-face-detail-line-opacity', contrastTokens.faceDetailLineOpacity);
    svg.style.setProperty('--hero-under-eye-line-opacity', contrastTokens.underEyeLineOpacity);
    svg.style.setProperty('--hero-face-mark-soft-opacity', contrastTokens.faceMarkSoftOpacity);
    svg.style.setProperty('--hero-face-mark-opacity', contrastTokens.faceMarkOpacity);
    svg.style.setProperty('--hero-face-mark-strong-opacity', contrastTokens.faceMarkStrongOpacity);
    svg.style.setProperty('--hero-face-core-highlight-opacity', contrastTokens.faceCoreHighlightOpacity);
    svg.style.setProperty('--hero-face-form-shadow-opacity', contrastTokens.faceFormShadowOpacity);
    svg.style.setProperty('--hero-face-ambient-opacity', contrastTokens.faceAmbientOpacity);
    svg.style.setProperty('--hero-jaw-line-opacity', contrastTokens.jawLineOpacity);
    svg.style.setProperty('--hero-neck-shadow-opacity', contrastTokens.neckShadowOpacity);
    svg.style.setProperty('--hero-neck-highlight-opacity', contrastTokens.neckHighlightOpacity);
    svg.style.setProperty('--hero-glasses-frame', contrastTokens.glassesFrame);
    svg.style.setProperty('--hero-glasses-frame-dark', contrastTokens.glassesFrameDark);
    svg.style.setProperty('--hero-glasses-metal', contrastTokens.glassesMetal);
    svg.style.setProperty('--hero-lens-fill', contrastTokens.lensFill);
    svg.style.setProperty('--hero-bruin-fur-light', lighten(state.appearance.skin, 0.28));
    svg.style.setProperty('--hero-bruin-fur', state.appearance.skin);
    svg.style.setProperty('--hero-bruin-fur-dark', darken(state.appearance.skin, 0.42));
    var bruinMuzzle = mix(lighten(state.appearance.skin, 0.42), '#f1c27d', 0.18);
    svg.style.setProperty('--hero-bruin-muzzle', bruinMuzzle);
    svg.style.setProperty('--hero-bruin-muzzle-ink', firstContrastColorAgainstAll(
      ['#1f140c', '#000000'], ['#fff2d4', bruinMuzzle], 3
    ));
    svg.style.setProperty('--hero-bruin-line', firstContrastColorAgainstAll(['#1f140c', '#2a1609', '#f7ead7', '#ffffff'], [state.appearance.skin], 3));
    var suitLight = lighten(state.outfit.suit, 0.35);
    var suitShadow = darken(state.outfit.suit, 0.55);
    svg.style.setProperty('--hero-suit-light', suitLight);
    svg.style.setProperty('--hero-suit', state.outfit.suit);
    svg.style.setProperty('--hero-suit-dark', darken(state.outfit.suit, 0.4));
    svg.style.setProperty('--hero-suit-shadow', suitShadow);
    svg.style.setProperty('--hero-suit-rim', mix(suitLight, '#ffffff', 0.34));
    svg.style.setProperty('--hero-suit-specular', mix(suitLight, '#ffffff', 0.58));
    svg.style.setProperty('--hero-suit-ambient', mix(state.outfit.suit, '#7eb7d8', 0.18));
    var armColor = state.outfit.style === 'lab-coat' ? '#eef3f7' : state.outfit.suit;
    var armLight = lighten(armColor, state.outfit.style === 'lab-coat' ? 0.16 : 0.35);
    svg.style.setProperty('--hero-arm-light', armLight);
    svg.style.setProperty('--hero-arm', armColor);
    svg.style.setProperty('--hero-arm-dark', darken(armColor, state.outfit.style === 'lab-coat' ? 0.22 : 0.4));
    svg.style.setProperty('--hero-arm-shadow', darken(armColor, state.outfit.style === 'lab-coat' ? 0.34 : 0.55));
    svg.style.setProperty('--hero-arm-rim', mix(armLight, '#ffffff', 0.34));
    svg.style.setProperty('--hero-arm-specular', mix(armLight, '#ffffff', 0.58));
    svg.style.setProperty('--hero-cape-light', lighten(state.outfit.capeOuter, 0.3));
    svg.style.setProperty('--hero-cape', state.outfit.capeOuter);
    svg.style.setProperty('--hero-cape-dark', darken(state.outfit.capeOuter, 0.55));
    svg.style.setProperty('--hero-cape-inner-light', lighten(state.outfit.capeInner, 0.4));
    svg.style.setProperty('--hero-cape-inner', state.outfit.capeInner);
  }

  function applyVectorEmblem(svg, value) {
    var emblemGroup = svg.querySelector('[data-hero-slot="emblem"]');
    var emblemArt = svg.querySelector('[data-hero-emblem-art]');
    var defaultBuckle = svg.querySelector('[data-hero-buckle-default]');
    var emblemValue = typeof value === 'string' ? value : '';
    var hasEmblem = VECTOR_EMBLEM_VALUES.indexOf(emblemValue) !== -1;

    if (emblemArt) {
      emblemArt.setAttribute('data-hero-emblem-value', hasEmblem ? emblemValue : '');
      var vectors = emblemArt.querySelectorAll('[data-hero-emblem-vector]');
      for (var i = 0; i < vectors.length; i++) {
        var selected = hasEmblem && vectors[i].getAttribute('data-hero-emblem-vector') === emblemValue;
        vectors[i].setAttribute('display', selected ? 'inline' : 'none');
      }
    }
    if (emblemGroup) emblemGroup.setAttribute('display', hasEmblem ? 'inline' : 'none');
    if (defaultBuckle) defaultBuckle.style.display = hasEmblem ? 'none' : '';
  }

  function applyToSvg(svg, state) {
    if (!svg) return;
    var bounds = svg.getBoundingClientRect();
    if (svg.isConnected && bounds.width > 0 && bounds.height > 0) return renderAvatarToSvg(svg, state);
    // Detached or hidden choice templates need layout for group bounds. Measure the
    // real artwork, then return it to its original owner without a visible flash.
    var parent = svg.parentNode;
    var next = svg.nextSibling;
    var host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.className = 'hero-avatar-measure-host';
    var layoutProperties = ['display', 'width', 'height'].map(function (name) {
      return { name: name, value: svg.style.getPropertyValue(name), priority: svg.style.getPropertyPriority(name) };
    });
    var viewBox = svg.viewBox.baseVal;
    svg.style.setProperty('display', 'block', 'important');
    svg.style.setProperty('width', viewBox.width + 'px', 'important');
    svg.style.setProperty('height', viewBox.height + 'px', 'important');
    document.body.appendChild(host);
    host.appendChild(svg);
    try {
      return renderAvatarToSvg(svg, state);
    } finally {
      layoutProperties.forEach(function (property) {
        if (property.value) svg.style.setProperty(property.name, property.value, property.priority);
        else svg.style.removeProperty(property.name);
      });
      if (parent) parent.insertBefore(svg, next);
      else svg.remove();
      host.remove();
    }
  }

  // Pose wrappers own only yaw. Fit, fine tuning, blinking, expression and
  // paint order remain on their original elements, including their clips.
  const headTurns = new WeakMap();

  function clearHeadTurn(svg) {
    svg.querySelectorAll('[data-hero-turn-plane]').forEach(wrapper => wrapper.replaceWith(...wrapper.childNodes));
    headTurns.delete(svg);
  }

  function headPlaneDepth(node) {
    const slot = node.getAttribute('data-hero-slot');
    const option = node.getAttribute('data-hero-option');
    if (slot === 'accessory') {
      if (BODY_BOUND_ACCESSORIES.includes(option)) return null;
      if (SIDE_FIT_ACCESSORIES[option]) return -1.1;
      return FACE_FIT_ACCESSORIES[option] ? 3 : 1.1;
    }
    if (slot === 'ear-shape') return -1.1;
    if (['hair', 'hairline', 'hair-root', 'hair-cap'].includes(slot)) return 1.1;
    if (slot === 'eyebrow' || node.matches('[data-hero-motion="eye-blink"], [data-hero-motion="closed-eyelids"], [data-hero-motion="eyelash-blink"], [data-hero-motion="lower-face-breath-position"]')) return 3;
    return Number(node.getAttribute('data-hero-turn-depth') || 0);
  }

  function wrapHeadPlane(node, depth, local = false) {
    const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    wrapper.setAttribute('data-hero-turn-plane', String(depth));
    if (local) wrapper.setAttribute('data-hero-turn-local', 'true');
    node.before(wrapper);
    wrapper.appendChild(node);
    return wrapper;
  }

  function headTurnPlanes(svg) {
    const existing = svg.querySelectorAll('[data-hero-turn-plane]');
    if (existing.length) return Array.from(existing);
    const kind = svg.getAttribute('data-hero-kind') || 'human';
    const head = svg.querySelector(kind === 'bruin' ? '[data-hero-bruin-anatomy="head"]'
      : kind === 'tobias' ? '[data-hero-tobias="portrait"]' : '[data-hero-head-proportions]');
    if (!head) return [];
    const planes = [];
    for (const node of Array.from(head.children)) {
      if (!['g', 'path', 'ellipse', 'use'].includes(node.localName) || node.getAttribute('display') === 'none') continue;
      const depth = kind === 'human' ? headPlaneDepth(node) : Number(node.getAttribute('data-hero-turn-depth') || 0);
      if (depth !== null && !node.hasAttribute('data-hero-turn-fixed')) planes.push(wrapHeadPlane(node, depth));
    }
    // The nose projects farther than the lips, keeping the facial midline
    // dimensional without moving the neck or flattening the chosen head.
    const nose = head.querySelector('[data-hero-motion="nose-breath-scale"]');
    if (nose) planes.push(wrapHeadPlane(nose, 1.7, true));
    return planes;
  }

  /**
   * Pose any rendered/cloned hero with a subtle screen-left (-1) to right (1)
   * turn. Call from the consumer's animation clock with an eased amount; this
   * setter starts no clock. Zero restores the fitted frontal geometry exactly.
   * Reduced motion forces frontal; pause freezes the consumer's clock.
   */
  function setHeadTurn(svg, amount, nod = 0) {
    const still = prefersReducedMotion();
    const turn = still || !Number.isFinite(amount) ? 0 : Math.max(-1, Math.min(1, amount));
    const pitch = still || !Number.isFinite(nod) ? 0 : Math.max(-.36, Math.min(.36, nod));
    let rig = headTurns.get(svg);
    if (!rig) {
      rig = { planes: headTurnPlanes(svg), turn: null };
      headTurns.set(svg, rig);
    }
    if (rig.turn === turn && rig.pitch === pitch) return;
    rig.turn = turn;
    rig.pitch = pitch;
    svg.setAttribute('data-hero-head-turn', String(turn));
    const angle = turn * Math.PI / 15;
    const depth = Math.sin(angle) / Math.sin(Math.PI / 15);
    // Use the same depth ordering for a nod. Project about the eye line
    // once, then let the local nose plane inherit the parent's scale.
    const inclination = pitch * Math.PI / 15;
    const vertical = Math.sin(inclination) / Math.sin(Math.PI / 15);
    for (const plane of rig.planes) {
      const local = plane.hasAttribute('data-hero-turn-local');
      const width = local ? 1 : Math.cos(angle);
      const height = local ? 1 : Math.cos(inclination);
      const z = Number(plane.getAttribute('data-hero-turn-plane'));
      const x = 400 * (1 - width) + z * depth;
      const y = 185 * (1 - height) + z * vertical;
      plane.setAttribute('transform', `matrix(${width} 0 0 ${height} ${x} ${y})`);
    }
  }

  function renderAvatarToSvg(svg, state) {
    const previousTurn = Number(svg.getAttribute('data-hero-head-turn') || 0);
    clearHeadTurn(svg);
    if (state.kind === 'tobias') state = tobiasAvatar();
    var heroKind = normalizeHeroKind(state.kind);
    var bodyType = canonicalChoiceValue('bodyType', state.body.type);
    var hairStyle = canonicalChoiceValue('hairStyle', state.appearance.hairStyle);
    var eyeShape = canonicalChoiceValue('eyeShape', state.appearance.eyeShape || 'round');
    var earShape = canonicalChoiceValue('earShape', state.appearance.earShape || 'oval');
    var headStyle = canonicalChoiceValue('headStyle', state.appearance.headStyle || 'default');
    var mouthStyle = canonicalChoiceValue('mouthStyle', state.appearance.mouthStyle || 'smile');
    var contrastTokens = avatarContrastTokens(state.appearance.skin, state.appearance.hairColor);
    applyAvatarColorTokens(svg, state, contrastTokens);

    svg.setAttribute('data-hero-kind', heroKind);
    setHeroKindLayers(svg, heroKind);

    var accessories = getAccessories(state.outfit);
    var compositedAccessories = getCompositedAccessories(accessories, hairStyle);
    var fullHairCovering = compositedAccessories.some(function (accessory) { return !!HAIR_COVERING_ACCESSORIES[accessory]; });
    var opaqueHat = compositedAccessories.find(function (accessory) { return !!OPAQUE_HAT_ACCESSORIES[accessory]; });
    var hidesHair = fullHairCovering;
    var renderedHairStyle = hidesHair ? 'bald' : hairStyle;
    setSlot(svg, 'hair', renderedHairStyle);
    keepHairBehindFaceSurface(svg);
    setSlot(svg, 'eyebrow', state.appearance.eyebrowStyle);
    setSlot(svg, 'eye-shape', eyeShape);
    fitEyeReflections(svg, eyeShape);
    setSlot(svg, 'ear-shape', earShape);
    setSlot(svg, 'eyelash-style', state.appearance.eyelashStyle || 'none');
    applyEyelashFit(svg, eyeShape, compositedAccessories);
    setSlot(svg, 'head-shape', headStyle);
    setSlot(svg, 'face-clear', headStyle);
    setSlot(svg, 'head-features', headStyle);
    setSlot(svg, 'hairline', hidesHair ? 'none' : renderedHairStyle);
    if (!hidesHair) syncForegroundHairline(svg, renderedHairStyle);
    var revealsHairline = compositedAccessories.some(function (accessory) { return !!HAIRLINE_VISIBLE_COVERINGS[accessory]; });
    var hairCapOption = hairStyle === 'bald'
      ? null
      : (fullHairCovering && revealsHairline ? 'head-covering' : null);
    setHeadCoveringHairCap(svg, hairCapOption);
    setSlot(svg, 'nose-shape', state.appearance.noseShape || 'soft');
    setSlot(svg, 'face-feature', canonicalChoiceValue('faceFeature', state.appearance.faceFeature || 'none'));
    setSlot(svg, 'facial-hair', state.appearance.facialHair || 'none');
    setSlot(svg, 'mouth-style', mouthStyle);
    setSlot(svg, 'hair-root', hidesHair ? 'none' : renderedHairStyle);
    setOpaqueHatHairClip(svg, hairStyle !== 'bald' ? opaqueHat : null);
    setSlot(svg, 'outfit-style', state.outfit.style || DEFAULTS.outfit.style);
    setMultiSlot(svg, 'accessory', compositedAccessories);
    promoteSelectedWearableLayers(svg, compositedAccessories);
    applyHeadShapeFit(svg, headStyle);
    applyFacialHairFit(svg, mouthStyle, headStyle);

    applyBodyTypeToSvg(svg, heroKind === 'bruin' ? 'athletic' : bodyType);

    applyVectorEmblem(svg, state.outfit.emblem || '');
    applyFineTuneToSvg(svg, state.fineTune);
    applyMilestoneToSvg(
      svg,
      svg.getAttribute('data-hero-milestone') || window.SEGymHeroMilestone || 'none',
      svg.getAttribute('data-hero-progress-muscle-strength') || window.SEGymHeroMuscleStrength
    );
    applyReducedMotionToSvg(svg);
    scheduleStandaloneMotionStop(svg);
    if (previousTurn) setHeadTurn(svg, previousTurn);
    svg.setAttribute('data-hero-avatar-ready', 'true');
  }

  // Per the deep-research validation matrix, prefers-reduced-motion is a
  // release gate. CSS `animation-play-state: paused` does NOT pause SMIL
  // animations — we have to call svg.pauseAnimations() programmatically.
  // We also listen for media-query changes so users who toggle the OS
  // setting at runtime get the new state without reloading.
  var reducedMotionMql = (typeof window !== 'undefined' && window.matchMedia)
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var reducedMotionTrackedSvgs = [];

  function prefersReducedMotion() {
    try {
      if (typeof window !== 'undefined' && typeof window.__prefersReducedMotion === 'function') {
        return !!window.__prefersReducedMotion();
      }
    } catch (e) {}
    return !!(reducedMotionMql && reducedMotionMql.matches);
  }

  function customizerBackgroundShouldPause(svg) {
    var modal = document.getElementById('hero-customizer-modal');
    return !!(svg && modal && !modal.hidden && !modal.contains(svg));
  }

  function heroMotionShouldPause(svg) {
    return prefersReducedMotion()
      || document.hidden
      || !!(svg && svg._seGymOffscreen)
      || !!window.SEGymHeroMotionPaused
      || !!(svg && svg._seGymMotionPaused)
      || !!(svg && svg._seGymStandaloneMotionStopped)
      || customizerBackgroundShouldPause(svg);
  }

  function applyReducedMotionToSvg(svg) {
    if (!svg || typeof svg.pauseAnimations !== 'function') return;
    if (prefersReducedMotion() && headTurns.has(svg)) setHeadTurn(svg, 0);
    if (reducedMotionTrackedSvgs.indexOf(svg) === -1) reducedMotionTrackedSvgs.push(svg);
    if (heroMotionShouldPause(svg)) {
      try {
        if (prefersReducedMotion() && typeof svg.setCurrentTime === 'function') svg.setCurrentTime(0);
        svg.pauseAnimations();
      } catch (e) {}
    } else {
      try { svg.unpauseAnimations(); } catch (e) {}
    }
    if (svg._seGymMotionControl) {
      const reduced = prefersReducedMotion();
      svg._seGymMotionControl.disabled = reduced || !!window.SEGymHeroMotionPaused;
      svg._seGymMotionControl.textContent = reduced ? 'Hero Motion Reduced'
        : (heroMotionShouldPause(svg) ? 'Play Hero Motion' : 'Pause Hero Motion');
    }
  }
  if (reducedMotionMql && typeof reducedMotionMql.addEventListener === 'function') {
    reducedMotionMql.addEventListener('change', function () {
      for (var i = 0; i < reducedMotionTrackedSvgs.length; i++) {
        applyReducedMotionToSvg(reducedMotionTrackedSvgs[i]);
      }
    });
  }
  window.addEventListener('se-gym-hero-motion-change', function () {
    for (var i = 0; i < reducedMotionTrackedSvgs.length; i++) {
      applyReducedMotionToSvg(reducedMotionTrackedSvgs[i]);
    }
  });
  document.addEventListener('visibilitychange', function () {
    reducedMotionTrackedSvgs.forEach(function (svg) {
      if (svg.isConnected) applyReducedMotionToSvg(svg);
    });
  });

  function scheduleStandaloneMotionStop(svg) {
    if (!svg || svg._seGymMotionControl || document.getElementById('toggle-hero-motion-btn')) return;
    if (svg._seGymStandaloneMotionStopped || svg._seGymStandaloneMotionTimer) return;
    // Pages without the SE Gym's visible motion control stop automatically
    // before five seconds. Practice heroes instead have their own control.
    svg._seGymStandaloneMotionTimer = window.setTimeout(function () {
      svg._seGymStandaloneMotionTimer = null;
      if (!svg.isConnected || typeof svg.pauseAnimations !== 'function') return;
      svg._seGymStandaloneMotionStopped = true;
      try { svg.pauseAnimations(); } catch (e) {}
    }, 4800);
  }


  function applyAvatarToScope(state, scope) {
    var svgs = scope.querySelectorAll('[data-gym-hero-svg]');
    for (var i = 0; i < svgs.length; i++) applyToSvg(svgs[i], state);
  }

  function applyRandomAvatarsToScope(scope) {
    var svgs = scope.querySelectorAll('[data-gym-hero-svg]');
    for (var i = 0; i < svgs.length; i++) applyToSvg(svgs[i], randomAvatar());
  }

  var HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
  function isHex(v) { return typeof v === 'string' && HEX_COLOR.test(v); }
  function inEnum(v, key) { return typeof v === 'string' && ENUMS[key].indexOf(canonicalChoiceValue(key, v)) !== -1; }

  function isValidEmblem(v) {
    return typeof v === 'string' && (v === '' || VECTOR_EMBLEM_VALUES.indexOf(v) !== -1);
  }

  function validateAvatar(obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'Invalid JSON object.' };
    if (obj.version !== SCHEMA_VERSION) return { ok: false, error: 'Unsupported version (expected ' + SCHEMA_VERSION + ').' };
    var a = obj.appearance, b = obj.body, o = obj.outfit;
    if (!a || typeof a !== 'object') return { ok: false, error: 'Missing appearance section.' };
    if (!b || typeof b !== 'object') return { ok: false, error: 'Missing body section.' };
    if (!o || typeof o !== 'object') return { ok: false, error: 'Missing outfit section.' };
    if (obj.kind !== undefined && !inEnum(obj.kind, 'heroKind')) return { ok: false, error: 'Invalid hero type.' };
    if (!isHex(a.skin)) return { ok: false, error: 'Invalid skin color (expected #rrggbb).' };
    if (!isHex(a.hairColor)) return { ok: false, error: 'Invalid hair color.' };
    if (a.eyebrowColor != null && !isHex(a.eyebrowColor)) return { ok: false, error: 'Invalid eyebrow color.' };
    if (a.facialHairColor != null && !isHex(a.facialHairColor)) return { ok: false, error: 'Invalid facial hair color.' };
    if (!isHex(a.eyeColor)) return { ok: false, error: 'Invalid eye color.' };
    if (a.presentation !== undefined && LEGACY_PRESENTATION_VALUES.indexOf(a.presentation) === -1) return { ok: false, error: 'Invalid presentation.' };
    if (!inEnum(a.hairStyle, 'hairStyle')) return { ok: false, error: 'Invalid hair style.' };
    if (!inEnum(a.eyebrowStyle, 'eyebrowStyle')) return { ok: false, error: 'Invalid eyebrow style.' };
    if (a.headStyle !== undefined && !inEnum(a.headStyle, 'headStyle')) return { ok: false, error: 'Invalid head style.' };
    if (a.eyeShape !== undefined && !inEnum(a.eyeShape, 'eyeShape')) return { ok: false, error: 'Invalid eye shape.' };
    if (a.earShape !== undefined && !inEnum(a.earShape, 'earShape')) return { ok: false, error: 'Invalid ear shape.' };
    if (a.eyelashStyle !== undefined && !inEnum(a.eyelashStyle, 'eyelashStyle')) return { ok: false, error: 'Invalid eyelash style.' };
    if (a.noseShape !== undefined && !inEnum(a.noseShape, 'noseShape')) return { ok: false, error: 'Invalid nose shape.' };
    if (a.mouthStyle !== undefined && !inEnum(a.mouthStyle, 'mouthStyle')) return { ok: false, error: 'Invalid mouth style.' };
    if (a.blushStyle !== undefined && !inEnum(a.blushStyle, 'blushStyle')) return { ok: false, error: 'Invalid cheek tint.' };
    if (a.facialHair !== undefined && !inEnum(a.facialHair, 'facialHair')) return { ok: false, error: 'Invalid facial hair style.' };
    if (a.faceFeature !== undefined && !inEnum(a.faceFeature, 'faceFeature')) return { ok: false, error: 'Invalid facial feature.' };
    if (!inEnum(b.type, 'bodyType')) return { ok: false, error: 'Invalid body frame.' };
    if (o.style !== undefined && !inEnum(o.style, 'outfitStyle')) return { ok: false, error: 'Invalid outfit style.' };
    if (!isHex(o.suit)) return { ok: false, error: 'Invalid suit color.' };
    if (!isHex(o.capeOuter)) return { ok: false, error: 'Invalid cape outer color.' };
    if (!isHex(o.capeInner)) return { ok: false, error: 'Invalid cape inner color.' };
    if (o.accessory !== undefined && !inEnum(o.accessory, 'accessory')) return { ok: false, error: 'Invalid accessory.' };
    if (o.accessories !== undefined) {
      if (!Array.isArray(o.accessories)) return { ok: false, error: 'Accessories must be a list.' };
      for (var ai = 0; ai < o.accessories.length; ai++) {
        if (!inEnum(o.accessories[ai], 'accessory')) return { ok: false, error: 'Invalid accessory.' };
      }
    }
    if (!isFineTuneStateValid(obj.fineTune)) return { ok: false, error: 'Invalid fine tuning.' };
    if (!isValidEmblem(o.emblem)) return { ok: false, error: 'Choose one of the available vector emblems or leave it empty.' };
    return { ok: true };
  }

  function loadAvatar() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!validateAvatar(parsed).ok) return null;
      return normalizeAvatar(parsed);
    } catch (e) {
      return null;
    }
  }

  function saveAvatar(state) {
    var normalized = normalizeAvatar(JSON.parse(JSON.stringify(state)));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }

  function clearAvatar() {
    localStorage.removeItem(STORAGE_KEY);
  }

  var HERO_TEMPLATE_URL = '/assets/se-gym-hero-template.svg';
  var heroTemplatePromise = null;
  var heroTemplateMountCount = 0;

  function avatarTemplateUrl() {
    var gym = document.getElementById('se-gym-app');
    return window.SEGymHeroTemplateUrl || (gym && gym.getAttribute('data-hero-template-url')) || HERO_TEMPLATE_URL;
  }

  function fetchHeroTemplate() {
    if (heroTemplatePromise) return heroTemplatePromise;
    if (!window.fetch || !window.Promise) {
      heroTemplatePromise = Promise.resolve(null);
      return heroTemplatePromise;
    }
    heroTemplatePromise = fetch(avatarTemplateUrl())
      .then(function (response) {
        return response.ok ? response.text() : null;
      })
      .then(function (source) {
        if (!source) { heroTemplatePromise = null; return null; }
        var template = document.createElement('template');
        template.innerHTML = source.trim();
        var svg = template.content.querySelector('svg');
        if (!svg) heroTemplatePromise = null;
        return svg;
      })
      .catch(function () { heroTemplatePromise = null; return null; });
    return heroTemplatePromise;
  }

  function safeIdToken(value) {
    return String(value || 'avatar')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'avatar';
  }

  function rewriteSvgReferences(value, idMap) {
    var next = String(value);
    var fragment = next.charAt(0) === '#' ? idMap[next.slice(1)] : null;
    if (fragment) return '#' + fragment;
    // Read each local reference once. Scanning every template ID for every
    // attribute made mounting the full hero stall the page's main thread.
    return next.replace(/url\((["']?)#([^"'()\s]+)\1\)/g, function (reference, quote, id) {
      return idMap[id] ? 'url(#' + idMap[id] + ')' : reference;
    });
  }

  function uniquifySvgIds(svg, seed) {
    var token = safeIdToken(seed) + '-' + (++heroTemplateMountCount);
    var styleScope = 'se-gym-hero-instance-' + token;
    // A copy of a mounted avatar arrives scoped like its source; rescope it.
    var sourceScope = svg.getAttribute('data-hero-style-scope');
    var scopeSelector = sourceScope
      ? new RegExp('\\.' + sourceScope + '\\b', 'g')
      : /\.se-gym-hero-svg-avatar-template\b/g;
    if (sourceScope) svg.classList.remove(sourceScope);
    svg.classList.add(styleScope);
    svg.setAttribute('data-hero-style-scope', styleScope);
    var idMap = Object.create(null);
    svg.querySelectorAll('[id]').forEach(function (el) {
      var oldId = el.getAttribute('id');
      if (!oldId || idMap[oldId]) return;
      idMap[oldId] = oldId + '-' + token;
    });
    svg.querySelectorAll('[id]').forEach(function (el) {
      var oldId = el.getAttribute('id');
      if (idMap[oldId]) el.setAttribute('id', idMap[oldId]);
    });
    svg.querySelectorAll('*').forEach(function (el) {
      for (var i = 0; i < el.attributes.length; i++) {
        var attr = el.attributes[i];
        if (attr.value.indexOf('#') === -1 && attr.value.indexOf('url(') === -1) continue;
        var rewritten = rewriteSvgReferences(attr.value, idMap);
        if (rewritten !== attr.value) el.setAttribute(attr.name, rewritten);
      }
    });
    svg.querySelectorAll('style').forEach(function (styleEl) {
      styleEl.textContent = rewriteSvgReferences(styleEl.textContent, idMap)
        .replace(scopeSelector, '.' + styleScope);
    });
  }

  // A rendered avatar's private copy. Its own IDs and style scope mean that
  // hiding or removing one copy never breaks another copy's clips or paints.
  function cloneAvatarSvg(svg, seed) {
    var copy = svg.cloneNode(true);
    uniquifySvgIds(copy, seed);
    return copy;
  }

  function buildAvatarSvg(seed) {
    return fetchHeroTemplate().then(function (sourceSvg) {
      if (!sourceSvg) return null;
      var svg = document.importNode(sourceSvg, true);
      svg.classList.remove('se-gym-hero-svg-avatar-template');
      svg.classList.add('se-gym-hero-svg-' + safeIdToken(seed));
      uniquifySvgIds(svg, seed);
      return svg;
    });
  }

  function mountSavedAvatar(host, options) {
    if (!host) return Promise.resolve(false);
    var state = loadAvatar();
    // Optional display-only fallback. Other mounts keep their saved-only
    // behavior, and viewing a song never creates a customization in storage.
    if (!state && options && options.fallbackKind === 'bruin') {
      state = JSON.parse(JSON.stringify(DEFAULTS));
      state.kind = 'bruin';
      state.appearance.skin = BRUIN_DEFAULTS.skin;
      state.appearance.hairColor = BRUIN_DEFAULTS.hairColor;
      state.appearance.eyeColor = BRUIN_DEFAULTS.eyeColor;
      state.body.type = BRUIN_DEFAULTS.bodyType;
      state.outfit.style = BRUIN_DEFAULTS.outfitStyle;
    }
    if (!state) return Promise.resolve(false);
    var variant = options && options.variant ? options.variant : host.getAttribute('data-hero-avatar-variant');
    return buildAvatarSvg(variant).then(function (svg) {
      if (!svg) return false;
      host.innerHTML = '';
      host.appendChild(svg);
      if (host.hasAttribute('data-hero-motion-control')) mountHeroMotionControl(host, svg);
      applyToSvg(svg, state);
      host.style.display = '';
      return true;
    });
  }

  function mountHeroMotionControl(host, svg) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sebook-hero-motion-control';
    svg._seGymMotionControl = button;
    button.addEventListener('click', function () {
      svg._seGymMotionPaused = !svg._seGymMotionPaused;
      applyReducedMotionToSvg(svg);
    });
    host.appendChild(button);
  }

  function isPracticeHeroWrap(el) {
    return !!(el && el.nodeType === 1 && el.classList &&
      (el.classList.contains('quiz-outer-wrap') || el.classList.contains('flashcards-outer-wrap')));
  }

  function hasPracticeHeroGroupAncestor(el) {
    var node = el ? el.parentElement : null;
    while (node) {
      if (node.classList && node.classList.contains('sebook-practice-hero-group')) return true;
      node = node.parentElement;
    }
    return false;
  }

  function directPracticeHeroSide(wrap) {
    if (!wrap) return null;
    for (var i = 0; i < wrap.children.length; i++) {
      var child = wrap.children[i];
      if (child.classList &&
          (child.classList.contains('quiz-avatar-side') || child.classList.contains('flashcards-avatar-side'))) {
        return child;
      }
    }
    return null;
  }

  function nextPracticeHeroCandidate(el) {
    var next = el ? el.nextElementSibling : null;
    while (next && next.tagName === 'SCRIPT') next = next.nextElementSibling;
    return next;
  }

  function pickPracticeHeroSide(run) {
    var firstSide = null;
    for (var i = 0; i < run.length; i++) {
      var side = directPracticeHeroSide(run[i]);
      if (!side) continue;
      if (!firstSide) firstSide = side;
      if (side.querySelector('[data-gym-hero-svg]')) return side;
    }
    return firstSide;
  }

  function mountSharedPracticeHero(side) {
    if (!side || side.querySelector('[data-gym-hero-svg]')) return;
    mountSavedAvatar(side);
  }

  function groupPracticeHeroRun(run) {
    if (!run || run.length < 2) return;
    var parent = run[0].parentNode;
    var sharedSide = pickPracticeHeroSide(run);
    if (!parent || !sharedSide) return;

    var group = document.createElement('div');
    group.className = 'sebook-practice-hero-group';

    var boxes = document.createElement('div');
    boxes.className = 'sebook-practice-boxes';

    parent.insertBefore(group, run[0]);
    group.appendChild(boxes);

    for (var i = 0; i < run.length; i++) {
      var wrap = run[i];
      var side = directPracticeHeroSide(wrap);
      wrap.setAttribute('data-practice-hero-grouped', 'true');
      if (side && side !== sharedSide) side.parentNode.removeChild(side);
      boxes.appendChild(wrap);
    }

    sharedSide.classList.add('sebook-practice-hero-side');
    sharedSide.setAttribute('data-practice-hero-shared', 'true');
    group.appendChild(sharedSide);
    mountSharedPracticeHero(sharedSide);
  }

  function consolidatePracticeHeroGroups(root) {
    if (!root || !root.querySelectorAll) return;
    var wraps = root.querySelectorAll('.quiz-outer-wrap, .flashcards-outer-wrap');
    for (var i = 0; i < wraps.length; i++) {
      var wrap = wraps[i];
      if (!isPracticeHeroWrap(wrap) ||
          wrap.getAttribute('data-practice-hero-grouped') === 'true' ||
          hasPracticeHeroGroupAncestor(wrap)) {
        continue;
      }

      var run = [wrap];
      var next = nextPracticeHeroCandidate(wrap);
      while (isPracticeHeroWrap(next) &&
          next.getAttribute('data-practice-hero-grouped') !== 'true' &&
          !hasPracticeHeroGroupAncestor(next)) {
        run.push(next);
        next = nextPracticeHeroCandidate(next);
      }

      groupPracticeHeroRun(run);
    }
  }

  function initPracticeHeroGroups() {
    function run() {
      consolidatePracticeHeroGroups(document);
      window.setTimeout(function () {
        consolidatePracticeHeroGroups(document);
      }, 250);
    }

    if (document.readyState === 'complete') {
      run();
    } else {
      window.addEventListener('load', run);
    }
  }

  window.HeroAvatar = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    ENUMS: ENUMS,
    CHOICE_SETS: HERO_CHOICE_SETS,
    PALETTES: PALETTES,
    RANDOM_TRAIT_POLICY: RANDOM_TRAIT_POLICY,
    ACCESSORY_COMPATIBILITY: ACCESSORY_COMPATIBILITY,
    DEFAULTS: DEFAULTS,
    FINE_TUNE_TARGETS: FINE_TUNE_TARGETS,
    randomAvatar: randomAvatar,
    validateAvatar: validateAvatar,
    loadAvatar: loadAvatar,
    saveAvatar: saveAvatar,
    clearAvatar: clearAvatar,
    normalizeAvatar: normalizeAvatar,
    normalizeFineTuneState: normalizeFineTuneState,
    normalizeMilestoneTier: normalizeMilestoneTier,
    normalizeMuscleStrength: normalizeMuscleStrength,
    avatarContrastTokens: avatarContrastTokens,
    contrastRatio: contrastRatio,
    hslToHex: hslToHex,
    getCompositedAccessories: getCompositedAccessories,
    BRUIN_DEFAULTS: BRUIN_DEFAULTS,
    applyMuscleStrengthToSvg: applyMuscleStrengthToSvg,
    applyMilestoneToSvg: applyMilestoneToSvg,
    applyMilestoneToScope: applyMilestoneToScope,
    applyRandomAvatarsToScope: applyRandomAvatarsToScope,
    applyAvatarToScope: applyAvatarToScope,
    applyToSvg: applyToSvg,
    createSvg: buildAvatarSvg,
    cloneSvg: cloneAvatarSvg,
    syncMotion: applyReducedMotionToSvg,
    setHeadTurn: setHeadTurn,
    mountSavedAvatar: mountSavedAvatar,
    consolidatePracticeHeroGroups: consolidatePracticeHeroGroups,
    isValidEmblem: isValidEmblem
  };

  function initAvatar() {
    var saved = loadAvatar();
    if (saved) {
      applyAvatarToScope(saved, document);
    } else {
      applyRandomAvatarsToScope(document);
    }
  }

  function initModal() {
    var modal = document.getElementById('hero-customizer-modal');
    var openBtn = document.getElementById('customize-hero-btn');
    if (!modal || !openBtn) return;

    var previousFocus = null;
    var choiceControls = [];
    var choicePreviewId = 0;
    var choicePreviewRenderToken = 0;
    var choicePreviewForegroundHandle = 0;
    var choicePreviewBackgroundHandle = 0;
    var choicePreviewScrollHandle = 0;
    var choicePreviewForegroundQueue = [];
    var choicePreviewBackgroundQueue = [];
    var choicePreviewTemplateCache = {};
    var latestChoicePreviewState = null;
    var latestChoicePreviewSnapshot = null;
    var choicePreviewObserver = null;
    var fineTuneControls = [];
    var undoStack = [];
    var redoStack = [];
    var historyCurrent = null;
    var suppressHistory = false;
    var undoButton = null;
    var redoButton = null;

    function $(id) { return modal.querySelector('#' + id); }

    function normalizedColorValue(input) {
      return input && isHex(input.value) ? input.value.toLowerCase() : '#000000';
    }

    function rememberHsl(input, hsl, hex) {
      input._heroHsl = {
        h: normalizeHue(hsl.h),
        s: clampPercent(hsl.s),
        l: clampPercent(hsl.l)
      };
      input._heroHslHex = (hex || hslToHex(input._heroHsl)).toLowerCase();
      return input._heroHsl;
    }

    function hslForInput(input, hex) {
      var normalizedHex = (hex || normalizedColorValue(input)).toLowerCase();
      if (input._heroHsl && input._heroHslHex === normalizedHex) return input._heroHsl;
      return rememberHsl(input, hexToHsl(normalizedHex), normalizedHex);
    }

    function setText(el, text) {
      if (el) el.textContent = text;
    }

    function formatHslValue(channel, value) {
      return channel === 'hue' || channel === 'h' ? String(value) + ' deg' : String(value) + '%';
    }

    function setRangeValue(range, output, channel, value) {
      if (!range) return;
      range.value = String(value);
      range.setAttribute('aria-valuetext', formatHslValue(channel, value));
      setText(output, formatHslValue(channel, value));
    }

  function normalizeHexEntry(value) {
      var text = String(value || '').trim();
      if (text && text.charAt(0) !== '#') text = '#' + text;
    return isHex(text) ? text.toLowerCase() : null;
  }

  function paletteColorName(paletteName, color) {
    var paletteNames = PALETTE_COLOR_NAMES[paletteName] || {};
    return paletteNames[color] || color.toUpperCase();
  }

    function setHexInputValidity(hexInput, isValid) {
      if (!hexInput) return;
      if (isValid) {
        hexInput.removeAttribute('aria-invalid');
        hexInput.setCustomValidity('');
      } else {
        hexInput.setAttribute('aria-invalid', 'true');
        hexInput.setCustomValidity('Enter a hex color like #2774AE.');
      }
    }

    function syncHexInput(tool, hex) {
      if (!tool || !tool.hexInput) return;
      tool.hexInput.value = hex.toUpperCase();
      setHexInputValidity(tool.hexInput, true);
    }

    function hslCss(h, s, l) {
      return 'hsl(' + normalizeHue(h) + ', ' + clampPercent(s) + '%, ' + clampPercent(l) + '%)';
    }

    function applyRangeSpectrums(tool, hsl) {
      if (!tool) return;
      tool.hue.style.setProperty('--hero-cust-range-bg', [
        'linear-gradient(90deg',
        hslCss(0, hsl.s, hsl.l),
        hslCss(60, hsl.s, hsl.l),
        hslCss(120, hsl.s, hsl.l),
        hslCss(180, hsl.s, hsl.l),
        hslCss(240, hsl.s, hsl.l),
        hslCss(300, hsl.s, hsl.l),
        hslCss(360, hsl.s, hsl.l) + ')'
      ].join(', '));
      tool.saturation.style.setProperty('--hero-cust-range-bg',
        'linear-gradient(90deg, ' + hslCss(hsl.h, 0, hsl.l) + ', ' + hslCss(hsl.h, 100, hsl.l) + ')');
      tool.lightness.style.setProperty('--hero-cust-range-bg',
        'linear-gradient(90deg, ' + hslCss(hsl.h, hsl.s, 0) + ', ' + hslCss(hsl.h, hsl.s, 50) + ', ' + hslCss(hsl.h, hsl.s, 100) + ')');
    }

    function syncColorTool(input) {
      if (!input || !input._heroColorTool) return;
      var tool = input._heroColorTool;
      var hex = normalizedColorValue(input);
      var hsl = hslForInput(input, hex);
      syncHexInput(tool, hex);
      setRangeValue(tool.hue, tool.hueOutput, 'h', hsl.h);
      setRangeValue(tool.saturation, tool.saturationOutput, 's', hsl.s);
      setRangeValue(tool.lightness, tool.lightnessOutput, 'l', hsl.l);
      applyRangeSpectrums(tool, hsl);
      for (var i = 0; i < tool.swatches.length; i++) {
        var swatch = tool.swatches[i];
        swatch.setAttribute('aria-pressed', swatch.getAttribute('data-color') === hex ? 'true' : 'false');
      }
    }

    function syncAllColorTools() {
      syncMatchingHairColors();
      for (var i = 0; i < COLOR_CONTROLS.length; i++) {
        syncColorTool($(COLOR_CONTROLS[i].id));
      }
    }

    function syncMatchingHairColors() {
      var hairInput = $('hero-cust-hair-color');
      if (!hairInput) return;
      COLOR_CONTROLS.forEach(function (config) {
        if (!config.matchId) return;
        var match = $(config.matchId);
        var input = $(config.id);
        var custom = $(config.customId);
        if (!match || !input || !custom) return;
        custom.hidden = match.checked;
        custom.disabled = match.checked;
        if (match.checked && input.value !== hairInput.value) {
          input.value = hairInput.value;
          resetColorHslFromInput(input);
          syncColorTool(input);
        }
      });
    }

    function readOptionalHairColor(inputId, matchId) {
      var match = $(matchId);
      var input = $(inputId);
      return !match || match.checked || !input ? null : input.value;
    }

    function writeOptionalHairColor(inputId, matchId, color, hairColor) {
      var match = $(matchId);
      var input = $(inputId);
      if (match) match.checked = color == null;
      if (input) input.value = color || hairColor;
    }

    function resetColorHslFromInput(input) {
      if (!input) return;
      rememberHsl(input, hexToHsl(normalizedColorValue(input)), normalizedColorValue(input));
    }

    function resetAllColorHslFromForm() {
      for (var i = 0; i < COLOR_CONTROLS.length; i++) {
        resetColorHslFromInput($(COLOR_CONTROLS[i].id));
      }
    }

    function updateColorInput(input, hex, hsl, silent) {
      if (!input || !isHex(hex)) return;
      var previous = silent ? null : normalizedFormState();
      input.value = hex.toLowerCase();
      rememberHsl(input, hsl || hexToHsl(input.value), input.value);
      syncColorTool(input);
      if (!silent) commitPreviewEdit(previous);
    }

    function updateColorFromHsl(input) {
      if (!input || !input._heroColorTool) return;
      var tool = input._heroColorTool;
      var nextHsl = {
        h: Number(tool.hue.value),
        s: Number(tool.saturation.value),
        l: Number(tool.lightness.value)
      };
      updateColorInput(input, hslToHex(nextHsl), nextHsl);
    }

    function updateColorFromHex(input, commit) {
      if (!input || !input._heroColorTool || !input._heroColorTool.hexInput) return;
      var hexInput = input._heroColorTool.hexInput;
      var hex = normalizeHexEntry(hexInput.value);
      if (!hex) {
        if (commit) {
          syncHexInput(input._heroColorTool, normalizedColorValue(input));
        } else {
          setHexInputValidity(hexInput, false);
        }
        return;
      }
      setHexInputValidity(hexInput, true);
      updateColorInput(input, hex);
    }

    function createHexEntry(input, swatchLabel) {
      var wrapper = document.createElement('div');
      wrapper.className = 'hero-cust-color-entry';

      var fieldId = input.id + '-hex';
      var labelEl = document.createElement('label');
      labelEl.setAttribute('for', fieldId);
      labelEl.textContent = 'Hex';

      var field = document.createElement('input');
      field.type = 'text';
      field.id = fieldId;
      field.className = 'hero-cust-color-value';
      field.maxLength = 7;
      field.pattern = '#?[0-9A-Fa-f]{6}';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.setAttribute('aria-label', 'Hex color for ' + swatchLabel);
      field.setAttribute('data-original-title', 'Enter a hex color like #2774AE');
      field.addEventListener('input', function () { updateColorFromHex(input, false); });
      field.addEventListener('change', function () { updateColorFromHex(input, true); });
      field.addEventListener('blur', function () { updateColorFromHex(input, true); });

      wrapper.appendChild(labelEl);
      wrapper.appendChild(field);
      return { wrapper: wrapper, input: field };
    }

    function createHslRow(input, channel, label, min, max) {
      var row = document.createElement('div');
      row.className = 'hero-cust-hsl-row';

      var labelEl = document.createElement('label');
      var rangeId = input.id + '-' + channel;
      var output = document.createElement('output');
      output.id = rangeId + '-value';
      output.setAttribute('for', rangeId);
      labelEl.setAttribute('for', rangeId);
      labelEl.appendChild(document.createTextNode(label + ' '));
      labelEl.appendChild(output);

      var range = document.createElement('input');
      range.type = 'range';
      range.id = rangeId;
      range.min = String(min);
      range.max = String(max);
      range.step = '1';
      range.addEventListener('input', function () { updateColorFromHsl(input); });
      range.addEventListener('change', function () { updateColorFromHsl(input); });

      row.appendChild(labelEl);
      row.appendChild(range);
      return { row: row, range: range, output: output };
    }

    function buildColorTools(config) {
      var input = $(config.id);
      if (!input || input._heroColorTool) return;

      var tools = document.createElement('div');
      tools.className = 'hero-cust-color-tools';
      tools.setAttribute('data-hero-color-tools', config.id);

      var hexEntry = createHexEntry(input, config.swatchLabel);
      tools.appendChild(hexEntry.wrapper);

      var palette = document.createElement('div');
      palette.className = 'hero-cust-color-palette';
      palette.setAttribute('role', 'group');
      palette.setAttribute('aria-label', config.paletteLabel);

      var swatches = [];
      var colors = PALETTES[config.palette] || [];
      var seenColors = {};
      for (var i = 0; i < colors.length; i++) {
        var color = colors[i].toLowerCase();
        if (seenColors[color]) continue;
        seenColors[color] = true;
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'hero-cust-color-swatch';
        button.setAttribute('data-color', color);
        button.setAttribute(
          'aria-label',
          'Use ' + config.swatchLabel + ' preset ' + paletteColorName(config.palette, color)
        );
        button.setAttribute('aria-pressed', 'false');
        button.style.setProperty('--hero-cust-swatch', color);
        button.addEventListener('click', function () {
          updateColorInput(input, this.getAttribute('data-color'));
        });
        palette.appendChild(button);
        swatches.push(button);
      }
      tools.appendChild(palette);

      var hslGroup = document.createElement('div');
      hslGroup.className = 'hero-cust-hsl-controls';
      hslGroup.setAttribute('role', 'group');
      hslGroup.setAttribute('aria-label', config.hslLabel);

      var hue = createHslRow(input, 'hue', 'Hue', 0, 359);
      var saturation = createHslRow(input, 'saturation', 'Saturation', 0, 100);
      var lightness = createHslRow(input, 'lightness', 'Lightness', 0, 100);
      hslGroup.appendChild(hue.row);
      hslGroup.appendChild(saturation.row);
      hslGroup.appendChild(lightness.row);
      tools.appendChild(hslGroup);

      input._heroColorTool = {
        hexInput: hexEntry.input,
        swatches: swatches,
        hue: hue.range,
        hueOutput: hue.output,
        saturation: saturation.range,
        saturationOutput: saturation.output,
        lightness: lightness.range,
        lightnessOutput: lightness.output
      };
      input.insertAdjacentElement('afterend', tools);
      syncColorTool(input);
    }

    function initColorTools() {
      for (var i = 0; i < COLOR_CONTROLS.length; i++) {
        buildColorTools(COLOR_CONTROLS[i]);
      }
    }

    function formatFineTuneValue(value) {
      return value > 0 ? '+' + value : String(value);
    }

    function fineTuneControl(targetKey, axis) {
      for (var i = 0; i < fineTuneControls.length; i++) {
        var control = fineTuneControls[i];
        if (control.targetKey === targetKey && control.axis === axis) return control;
      }
      return null;
    }

    function setFineTuneControlValue(targetKey, axis, value) {
      var control = fineTuneControl(targetKey, axis);
      if (!control) return;
      var normalized = normalizeFineTuneValue(value, axis);
      if (control.input) {
        control.input.value = String(normalized);
        control.input.setAttribute('aria-valuetext', formatFineTuneValue(normalized));
      }
      control.output.value = formatFineTuneValue(normalized);
      control.output.textContent = formatFineTuneValue(normalized);
      control.output.setAttribute('data-hero-tune-value', String(normalized));
      var limits = FINE_TUNE_AXIS_LIMITS[axis];
      if (control.decrease) control.decrease.disabled = normalized <= limits.min;
      if (control.increase) control.increase.disabled = normalized >= limits.max;
    }

    function writeFineTuneForm(state) {
      var tuning = normalizeFineTuneState(state && state.fineTune);
      for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) {
        var target = FINE_TUNE_TARGETS[i];
        for (var a = 0; a < FINE_TUNE_AXES.length; a++) {
          var axis = FINE_TUNE_AXES[a];
          setFineTuneControlValue(target.key, axis, tuning[target.key][axis]);
        }
      }
    }

    function readFineTuneForm() {
      var tuning = defaultFineTuneState();
      var inputs = modal.querySelectorAll('[data-hero-tune-input]');
      for (var i = 0; i < inputs.length; i++) {
        var targetKey = inputs[i].getAttribute('data-hero-tune-target');
        var axis = inputs[i].getAttribute('data-hero-tune-axis');
        if (!tuning[targetKey] || FINE_TUNE_AXES.indexOf(axis) === -1) continue;
        tuning[targetKey][axis] = normalizeFineTuneValue(
          Number(inputs[i].value || 0),
          axis
        );
      }
      return tuning;
    }

    function adjustFineTuneControl(targetKey, axis, delta) {
      var control = fineTuneControl(targetKey, axis);
      if (!control) return;
      var current = Number(control.output.getAttribute('data-hero-tune-value') || 0);
      setFineTuneControlValue(targetKey, axis, current + delta);
      commitPreviewEdit();
    }

    function resetFineTuneTarget(targetKey) {
      for (var a = 0; a < FINE_TUNE_AXES.length; a++) {
        setFineTuneControlValue(targetKey, FINE_TUNE_AXES[a], 0);
      }
      commitPreviewEdit();
    }

    function createFineTuneButton(text, ariaLabel, targetKey, axis, delta) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'hero-cust-tune-button';
      button.textContent = text;
      button.setAttribute('aria-label', ariaLabel);
      button.addEventListener('click', function () {
        adjustFineTuneControl(targetKey, axis, delta);
      });
      return button;
    }

    function createFineTuneStepper(target, axis, axisLabel, decreaseText, increaseText, decreaseLabel, increaseLabel) {
      var limits = FINE_TUNE_AXIS_LIMITS[axis];
      var inputId = 'hero-cust-tune-' + target.key + '-' + axis + '-range';

      var stepper = document.createElement('div');
      stepper.className = 'hero-cust-tune-stepper';
      stepper.setAttribute('role', 'group');
      stepper.setAttribute('aria-label', target.label + ' ' + axisLabel);

      var label = document.createElement('label');
      label.className = 'hero-cust-tune-axis';
      label.setAttribute('for', inputId);
      label.textContent = axisLabel;
      stepper.appendChild(label);

      var decrease = createFineTuneButton(decreaseText, decreaseLabel, target.key, axis, -1);
      stepper.appendChild(decrease);

      var input = document.createElement('input');
      input.id = inputId;
      input.className = 'hero-cust-tune-range';
      input.type = 'range';
      input.min = String(limits.min);
      input.max = String(limits.max);
      input.step = '1';
      input.value = '0';
      input.setAttribute('aria-label', target.label + ' ' + axisLabel + ' adjustment');
      input.setAttribute('aria-valuetext', '0');
      input.setAttribute('data-hero-tune-input', '');
      input.setAttribute('data-hero-tune-target', target.key);
      input.setAttribute('data-hero-tune-axis', axis);
      input.addEventListener('input', function () {
        setFineTuneControlValue(target.key, axis, input.value);
        commitPreviewEdit();
      });
      input.addEventListener('change', function () {
        setFineTuneControlValue(target.key, axis, input.value);
        commitPreviewEdit();
      });
      stepper.appendChild(input);

      var output = document.createElement('output');
      output.id = 'hero-cust-tune-' + target.key + '-' + axis;
      output.className = 'hero-cust-tune-value';
      output.setAttribute('aria-label', target.label + ' ' + axisLabel + ' adjustment');
      output.setAttribute('data-hero-tune-output', '');
      output.setAttribute('data-hero-tune-target', target.key);
      output.setAttribute('data-hero-tune-axis', axis);
      stepper.appendChild(output);

      var increase = createFineTuneButton(increaseText, increaseLabel, target.key, axis, 1);
      stepper.appendChild(increase);

      fineTuneControls.push({
        targetKey: target.key,
        axis: axis,
        input: input,
        output: output,
        decrease: decrease,
        increase: increase
      });
      return stepper;
    }

    function buildFineTuneControls() {
      var container = modal.querySelector('[data-hero-fine-tune-controls]');
      if (!container || container._heroFineTuneBuilt) return;
      container.textContent = '';
      fineTuneControls = [];

      for (var i = 0; i < FINE_TUNE_TARGETS.length; i++) {
        var target = FINE_TUNE_TARGETS[i];
        var row = document.createElement('fieldset');
        row.className = 'hero-cust-tune-row';
        row.setAttribute('aria-label', target.label + ' fine tuning');
        if (target.key !== 'mascot') row.setAttribute('data-hero-human-only', '');
        row.setAttribute('data-hero-tune-row', target.key);

        var name = document.createElement('span');
        name.className = 'hero-cust-tune-name';
        name.textContent = target.label;
        row.appendChild(name);

        var lowerName = target.label.toLowerCase();
        var controls = document.createElement('div');
        controls.className = 'hero-cust-tune-controls';
        row.appendChild(controls);

        controls.appendChild(createFineTuneStepper(
          target,
          'vertical',
          'Up/down',
          'Up',
          'Down',
          'Move ' + lowerName + ' up',
          'Move ' + lowerName + ' down'
        ));
        controls.appendChild(createFineTuneStepper(
          target,
          'spread',
          'In/out',
          'In',
          'Out',
          'Move ' + lowerName + ' inward',
          'Move ' + lowerName + ' outward'
        ));
        controls.appendChild(createFineTuneStepper(
          target,
          'width',
          'Width',
          'Less',
          'More',
          'Make ' + lowerName + ' width less',
          'Make ' + lowerName + ' width more'
        ));
        controls.appendChild(createFineTuneStepper(
          target,
          'height',
          'Height',
          'Less',
          'More',
          'Make ' + lowerName + ' height less',
          'Make ' + lowerName + ' height more'
        ));

        var reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'hero-cust-tune-reset';
        reset.textContent = 'Reset';
        reset.setAttribute('aria-label', 'Reset ' + lowerName + ' fine tuning');
        reset.addEventListener('click', function () {
          resetFineTuneTarget(this.getAttribute('data-hero-tune-reset'));
        });
        reset.setAttribute('data-hero-tune-reset', target.key);
        row.appendChild(reset);
        container.appendChild(row);
      }

      container._heroFineTuneBuilt = true;
      writeFineTuneForm(DEFAULTS);
    }

    function populateSelectFromChoiceSet(select, key, definition) {
      if (!select || !definition || select._heroChoicePopulated) return;
      var current = select.value;
      select.textContent = '';
      var groups = definition.groups || [];
      var needsGroups = groups.length > 1 || (groups[0] && groups[0].label !== definition.label);
      for (var g = 0; g < groups.length; g++) {
        var group = groups[g];
        var parent = select;
        if (needsGroups) {
          parent = document.createElement('optgroup');
          parent.label = group.label;
          select.appendChild(parent);
        }
        var options = group.options || [];
        for (var i = 0; i < options.length; i++) {
          var option = document.createElement('option');
          option.value = options[i].value;
          option.textContent = options[i].label;
          parent.appendChild(option);
        }
      }
      if (current && ENUMS[key] && ENUMS[key].indexOf(current) !== -1) select.value = current;
      select._heroChoicePopulated = true;
    }

    function populateAccessoryCheckboxes() {
      var definition = HERO_CHOICE_SETS.accessory;
      var container = modal.querySelector('[data-hero-choice="accessory"]');
      if (!definition || !container || container._heroChoicePopulated) return;
      container.textContent = '';
      for (var g = 0; g < definition.groups.length; g++) {
        var group = definition.groups[g];
        var options = group.options || [];
        var visibleOptions = options.filter(function (option) { return option.value !== 'none'; });
        if (visibleOptions.length === 0) continue;

        if (definition.groups.length > 1) {
          var heading = document.createElement('span');
          heading.className = 'hero-cust-checkbox-heading';
          heading.textContent = group.label;
          container.appendChild(heading);
        }

        for (var i = 0; i < visibleOptions.length; i++) {
          var option = visibleOptions[i];
          var label = document.createElement('label');
          label.className = 'hero-cust-accessory-choice';
          label.setAttribute('data-choice-value', option.value);
          var input = document.createElement('input');
          input.type = 'checkbox';
          input.name = 'hero-cust-accessory';
          input.value = option.value;
          label.appendChild(input);
          var preview = document.createElement('span');
          preview.className = 'hero-cust-choice-preview';
          preview.setAttribute('aria-hidden', 'true');
          label.appendChild(preview);
          var text = document.createElement('span');
          text.className = 'hero-cust-accessory-label';
          text.textContent = option.label;
          label.appendChild(text);
          label.addEventListener('focusin', function () {
            renderChoiceButtonPreviewOnDemand(this, this._heroChoiceDefinition);
          });
          label.addEventListener('pointerenter', function () {
            renderChoiceButtonPreviewOnDemand(this, this._heroChoiceDefinition);
          });
          container.appendChild(label);
          if (!renderStaticChoicePreview(label, definition)) observeChoiceButton(label, definition);
        }
      }
      container._heroChoicePopulated = true;
      applyAccessoryLocks();
    }

    // Lock showpiece accessories the learner hasn't earned yet (see GATED_ACCESSORIES).
    // Disables + unchecks the checkbox and adds a "🔒 <Tier>" note; re-enables when
    // the current milestone tier reaches the requirement. Safe to call repeatedly.
    function applyAccessoryLocks() {
      var container = modal && modal.querySelector ? modal.querySelector('[data-hero-choice="accessory"]') : null;
      if (!container) return;
      var tier = currentMilestoneTier();
      var labels = container.querySelectorAll('.hero-cust-accessory-choice');
      for (var i = 0; i < labels.length; i++) {
        var label = labels[i];
        var value = label.getAttribute('data-choice-value');
        var input = label.querySelector('input[type="checkbox"]');
        var lockNote = label.querySelector('.hero-cust-accessory-lock');
        var baseLabel = label.querySelector('.hero-cust-accessory-label');
        var name = baseLabel ? baseLabel.textContent : value;
        if (accessoryLocked(value, tier)) {
          var tierLabel = MILESTONE_TIER_LABELS[GATED_ACCESSORIES[value]] || GATED_ACCESSORIES[value];
          label.classList.add('is-locked');
          if (input) { input.disabled = true; input.checked = false; }
          if (!lockNote) {
            lockNote = document.createElement('span');
            lockNote.className = 'hero-cust-accessory-lock';
            label.appendChild(lockNote);
          }
          lockNote.textContent = '🔒 ' + tierLabel;
          label.setAttribute('title', name + ' — reach the ' + tierLabel + ' milestone to unlock.');
        } else {
          label.classList.remove('is-locked');
          if (input) input.disabled = false;
          if (lockNote && lockNote.parentNode) lockNote.parentNode.removeChild(lockNote);
          label.removeAttribute('title');
        }
      }
    }

    function cloneAvatarState(state) {
      return JSON.parse(JSON.stringify(state || DEFAULTS));
    }

    function setPathValue(obj, path, value) {
      var cursor = obj;
      for (var i = 0; i < path.length - 1; i++) {
        if (!cursor[path[i]]) cursor[path[i]] = {};
        cursor = cursor[path[i]];
      }
      cursor[path[path.length - 1]] = value;
    }

    function choiceState(definition, value, baseState) {
      var state = cloneAvatarState(baseState || readForm());
      if (definition.key === 'accessory') {
        var accessory = canonicalChoiceValue('accessory', value);
        state.outfit.accessory = accessory === 'none' ? 'none' : accessory;
        state.outfit.accessories = accessory === 'none' ? [] : [accessory];
        return normalizeAvatar(state);
      }
      setPathValue(state, definition.path, value);
      if (definition.key === 'heroKind' && value === 'bruin') {
        state.appearance.skin = BRUIN_DEFAULTS.skin;
        state.appearance.eyeColor = BRUIN_DEFAULTS.eyeColor;
      }
      return normalizeAvatar(state);
    }

    function representativeChoiceBaseState(definition) {
      var state = cloneAvatarState(DEFAULTS);
      state.appearance.skin = REPRESENTATIVE_PREVIEW_SKIN;
      state.appearance.hairColor = REPRESENTATIVE_PREVIEW_HAIR;
      if (definition && (definition.key === 'bodyType' || definition.key === 'outfitStyle' || definition.key === 'accessory')) {
        state.appearance.hairStyle = 'short';
      }
      if (definition && (definition.key === 'outfitStyle' || definition.key === 'accessory')) {
        state.body.type = 'athletic';
      }
      return normalizeAvatar(state);
    }

    function representativeChoiceState(definition, optionValue) {
      return choiceState(definition, optionValue, representativeChoiceBaseState(definition));
    }

    function updateUrlReference(value, idMap) {
      if (!value) return value;
      var next = value.replace(/url\(#([^)]+)\)/g, function (match, id) {
        return idMap[id] ? 'url(#' + idMap[id] + ')' : match;
      });
      if (next.charAt(0) === '#') {
        var plain = next.slice(1);
        if (idMap[plain]) return '#' + idMap[plain];
      }
      return next;
    }

    function uniquifySvgIds(svg, suffix) {
      var idMap = {};
      var idNodes = svg.querySelectorAll('[id]');
      for (var i = 0; i < idNodes.length; i++) {
        var oldId = idNodes[i].id;
        var newId = oldId + '-' + suffix;
        idMap[oldId] = newId;
        idNodes[i].id = newId;
      }

      var attrs = ['href', 'xlink:href', 'clip-path', 'fill', 'stroke', 'filter', 'mask', 'marker-start', 'marker-mid', 'marker-end'];
      var nodes = svg.querySelectorAll('*');
      for (var n = 0; n < nodes.length; n++) {
        for (var a = 0; a < attrs.length; a++) {
          if (!nodes[n].hasAttribute(attrs[a])) continue;
          nodes[n].setAttribute(attrs[a], updateUrlReference(nodes[n].getAttribute(attrs[a]), idMap));
        }
      }
      var previousScope = svg.getAttribute('data-hero-style-scope');
      if (previousScope) {
        var scope = previousScope + '-' + safeIdToken(suffix);
        svg.classList.replace(previousScope, scope);
        svg.setAttribute('data-hero-style-scope', scope);
        svg.querySelectorAll('style').forEach(function (style) {
          style.textContent = rewriteSvgReferences(style.textContent, idMap)
            .split('.' + previousScope).join('.' + scope);
        });
      }
    }

    var CHOICE_PREVIEW_VIEWBOXES = {
      full: '238 34 324 596',
      hair: '288 38 224 268',
      eyebrows: '352 138 96 78',
      eyes: '352 154 96 78',
      ears: '326 154 148 80',
      nose: '370 178 60 50',
      mouth: '360 202 80 66',
      cheeks: '342 178 116 94',
      'head-shape': '326 92 148 184',
      'facial-hair': '344 184 112 92',
      'face-detail': '350 178 100 82',
      body: '270 228 260 340',
      outfit: '286 226 228 294',
      face: '346 138 108 118',
      head: '318 78 164 208',
      upper: '246 86 308 374'
    };

    var CHOICE_PREVIEW_SOURCE_VIEWBOX = '80 -20 640 665';

    var FACE_PREVIEW_CROPS = {
      hair: true,
      eyebrows: true,
      eyes: true,
      ears: true,
      nose: true,
      mouth: true,
      cheeks: true,
      'head-shape': true,
      'facial-hair': true,
      'face-detail': true,
      face: true,
      head: true
    };

    var UPPER_PREVIEW_CROPS = {
      body: true,
      outfit: true,
      upper: true
    };

    function previewViewBox(crop) {
      return CHOICE_PREVIEW_VIEWBOXES[crop] || CHOICE_PREVIEW_VIEWBOXES.full;
    }

    function parseSvgBox(value) {
      var parts = String(value || '').trim().split(/\s+/).map(Number);
      if (parts.length !== 4 || parts.some(function (part) { return Number.isNaN(part); })) return null;
      return {
        x: parts[0],
        y: parts[1],
        width: parts[2],
        height: parts[3],
        right: parts[0] + parts[2],
        bottom: parts[1] + parts[3]
      };
    }

    function formatSvgBox(box) {
      function clean(value) {
        var rounded = Math.round(value * 10) / 10;
        return String(Math.abs(rounded) < 0.05 ? 0 : rounded);
      }
      return [clean(box.x), clean(box.y), clean(box.width), clean(box.height)].join(' ');
    }

    function unionSvgBox(a, b) {
      if (!a) return b;
      if (!b) return a;
      var x = Math.min(a.x, b.x);
      var y = Math.min(a.y, b.y);
      var right = Math.max(a.right, b.right);
      var bottom = Math.max(a.bottom, b.bottom);
      return { x: x, y: y, width: right - x, height: bottom - y, right: right, bottom: bottom };
    }

    function paddedPreviewBox(box, padding, minWidth, minHeight) {
      if (!box) return null;
      var result = {
        x: box.x - padding,
        y: box.y - padding,
        width: box.width + padding * 2,
        height: box.height + padding * 2,
        right: box.right + padding,
        bottom: box.bottom + padding
      };
      var centerX = (result.x + result.right) / 2;
      var centerY = (result.y + result.bottom) / 2;
      if (minWidth && result.width < minWidth) {
        result.x = centerX - minWidth / 2;
        result.width = minWidth;
        result.right = result.x + result.width;
      }
      if (minHeight && result.height < minHeight) {
        result.y = centerY - minHeight / 2;
        result.height = minHeight;
        result.bottom = result.y + result.height;
      }
      return result;
    }

    function isSvgNodeVisible(node) {
      var cursor = node;
      while (cursor && cursor.nodeType === 1) {
        if (cursor.getAttribute('display') === 'none' || cursor.style.display === 'none') return false;
        cursor = cursor.parentElement;
      }
      return true;
    }

    function visibleSelectorBox(svg, selector) {
      var nodes = svg.querySelectorAll(selector);
      var box = null;
      for (var i = 0; i < nodes.length; i++) {
        if (!isSvgNodeVisible(nodes[i])) continue;
        try {
          var bbox = nodes[i].getBBox();
          if (!bbox || bbox.width <= 0 || bbox.height <= 0) continue;
          box = unionSvgBox(box, transformedSelectorBox(svg, nodes[i], bbox));
        } catch (e) {
          // Hidden SVG nodes may not expose a bounding box in every browser.
        }
      }
      return box;
    }

    function transformedSelectorBox(svg, node, bbox) {
      var rawBox = {
        x: bbox.x,
        y: bbox.y,
        width: bbox.width,
        height: bbox.height,
        right: bbox.x + bbox.width,
        bottom: bbox.y + bbox.height
      };
      if (!node.getCTM || !svg.getCTM) return rawBox;
      var nodeMatrix = node.getCTM();
      var svgMatrix = svg.getCTM();
      if (!nodeMatrix || !svgMatrix || !svgMatrix.inverse) return rawBox;
      var matrix = svgMatrix.inverse().multiply(nodeMatrix);
      var points = [
        transformedSvgPoint(svg, bbox.x, bbox.y, matrix),
        transformedSvgPoint(svg, bbox.x + bbox.width, bbox.y, matrix),
        transformedSvgPoint(svg, bbox.x, bbox.y + bbox.height, matrix),
        transformedSvgPoint(svg, bbox.x + bbox.width, bbox.y + bbox.height, matrix)
      ];
      var minX = Math.min(points[0].x, points[1].x, points[2].x, points[3].x);
      var minY = Math.min(points[0].y, points[1].y, points[2].y, points[3].y);
      var maxX = Math.max(points[0].x, points[1].x, points[2].x, points[3].x);
      var maxY = Math.max(points[0].y, points[1].y, points[2].y, points[3].y);
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, right: maxX, bottom: maxY };
    }

    function transformedSvgPoint(svg, x, y, matrix) {
      if (typeof window.DOMPoint === 'function') {
        return new window.DOMPoint(x, y).matrixTransform(matrix);
      }
      var point = svg.createSVGPoint();
      point.x = x;
      point.y = y;
      return point.matrixTransform(matrix);
    }

    function clampSvgBox(box, bounds) {
      if (!box || !bounds) return box;
      var x = Math.max(bounds.x, box.x);
      var y = Math.max(bounds.y, box.y);
      var right = Math.min(bounds.right, box.right);
      var bottom = Math.min(bounds.bottom, box.bottom);
      if (right <= x || bottom <= y) return box;
      return { x: x, y: y, width: right - x, height: bottom - y, right: right, bottom: bottom };
    }

    function expandedPreviewBox(svg, definition, optionValue) {
      var base = parseSvgBox(previewViewBox(definition.preview));
      var selectors = [];
      if (definition.key === 'heroKind') {
        selectors.push('[data-hero-kind-layer="' + optionValue + '"]');
      } else if (definition.key === 'hairStyle') {
        selectors.push('[data-hero-slot="hair"][data-hero-option="' + optionValue + '"]');
        selectors.push('[data-hero-slot="hairline"][data-hero-option="' + optionValue + '"]');
        selectors.push('[data-hero-slot="hair-root"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'eyebrowStyle') {
        selectors.push('[data-hero-slot="eyebrow"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'eyeShape') {
        selectors.push('[data-hero-slot="eye-shape"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'earShape') {
        selectors.push('[data-hero-slot="ear-shape"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'eyelashStyle') {
        selectors.push('[data-hero-slot="eyelash-style"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'noseShape') {
        selectors.push('[data-hero-slot="nose-shape"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'mouthStyle') {
        selectors.push('[data-hero-slot="mouth-style"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'headStyle') {
        selectors.push('[data-hero-slot="head-shape"][data-hero-option="' + optionValue + '"]');
        selectors.push('[data-hero-slot="head-features"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'facialHair') {
        selectors.push('[data-hero-slot="facial-hair"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'faceFeature') {
        selectors.push('[data-hero-slot="face-feature"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'bodyType') {
        selectors.push('[data-hero-slot="body-shape"][display="inline"]');
        selectors.push('[data-hero-slot="silhouette"][display="inline"]');
        selectors.push('[data-hero-default-torso]');
      } else if (definition.key === 'outfitStyle') {
        selectors.push('[data-hero-slot="outfit-style"][data-hero-option="' + optionValue + '"]');
      } else if (definition.key === 'accessory') {
        selectors.push('[data-hero-slot="accessory"][data-hero-option="' + optionValue + '"]');
      }

      var featureBox = null;
      for (var i = 0; i < selectors.length; i++) featureBox = unionSvgBox(featureBox, visibleSelectorBox(svg, selectors[i]));
      if (!featureBox) return base;
      if (definition.key === 'accessory') {
        return clampSvgBox(paddedPreviewBox(featureBox, 18, 96, 96), parseSvgBox(CHOICE_PREVIEW_SOURCE_VIEWBOX)) || base;
      }
      var padding = definition.key === 'hairStyle' ? 24 : 14;
      var expanded = unionSvgBox(base, paddedPreviewBox(featureBox, padding, 0, 0));
      return clampSvgBox(expanded, parseSvgBox(CHOICE_PREVIEW_SOURCE_VIEWBOX)) || base;
    }

    function choicePreviewBox(svg, definition, optionValue) {
      if (definition.key === 'hairStyle' || definition.key === 'facialHair' || definition.key === 'accessory' || definition.key === 'faceFeature') {
        return expandedPreviewBox(svg, definition, optionValue);
      }
      return parseSvgBox(previewViewBox(definition.preview)) || parseSvgBox(CHOICE_PREVIEW_VIEWBOXES.full);
    }

    function collectDisplaySnapshot(root, selector) {
      var nodes = root.querySelectorAll(selector);
      var values = [];
      for (var i = 0; i < nodes.length; i++) values.push(nodes[i].getAttribute('display') || '');
      return values;
    }

    function collectInlineDisplaySnapshot(root, selector) {
      var nodes = root.querySelectorAll(selector);
      var values = [];
      for (var i = 0; i < nodes.length; i++) values.push(nodes[i].style.display || '');
      return values;
    }

    function applyDisplaySnapshot(root, selector, values) {
      var nodes = root.querySelectorAll(selector);
      for (var i = 0; i < nodes.length && i < values.length; i++) {
        if (values[i]) nodes[i].setAttribute('display', values[i]);
        else nodes[i].removeAttribute('display');
      }
    }

    function applyInlineDisplaySnapshot(root, selector, values) {
      var nodes = root.querySelectorAll(selector);
      for (var i = 0; i < nodes.length && i < values.length; i++) {
        nodes[i].style.display = values[i] || '';
      }
    }

    function setSnapshotAttribute(svg, name, value) {
      if (value) svg.setAttribute(name, value);
      else svg.removeAttribute(name);
    }

    function captureChoicePreviewSnapshot() {
      var source = modal.querySelector('.hero-cust-preview [data-gym-hero-svg]');
      if (!source) return null;
      var emblemArt = source.querySelector('[data-hero-emblem-art]');
      return {
        source: source,
        styleCssText: source.style.cssText,
        kind: source.getAttribute('data-hero-kind') || '',
        body: source.getAttribute('data-hero-body') || '',
        milestone: source.getAttribute('data-hero-milestone') || '',
        ready: source.getAttribute('data-hero-avatar-ready') || '',
        slots: collectDisplaySnapshot(source, '[data-hero-slot]'),
        kindLayers: collectDisplaySnapshot(source, '[data-hero-kind-layer]'),
        defaultTorsoDisplay: collectInlineDisplaySnapshot(source, '[data-hero-default-torso]'),
        defaultBuckleDisplay: collectInlineDisplaySnapshot(source, '[data-hero-buckle-default]'),
        emblemValue: emblemArt ? emblemArt.getAttribute('data-hero-emblem-value') || '' : ''
      };
    }

    function applyChoicePreviewSnapshot(svg, snapshot, baseState) {
      if (!snapshot) {
        applyToSvg(svg, baseState);
        return;
      }
      svg.style.cssText = snapshot.styleCssText;
      setSnapshotAttribute(svg, 'data-hero-kind', snapshot.kind);
      setSnapshotAttribute(svg, 'data-hero-body', snapshot.body);
      setSnapshotAttribute(svg, 'data-hero-milestone', snapshot.milestone);
      setSnapshotAttribute(svg, 'data-hero-avatar-ready', snapshot.ready);
      applyDisplaySnapshot(svg, '[data-hero-slot]', snapshot.slots);
      applyDisplaySnapshot(svg, '[data-hero-kind-layer]', snapshot.kindLayers);
      applyInlineDisplaySnapshot(svg, '[data-hero-default-torso]', snapshot.defaultTorsoDisplay);
      applyInlineDisplaySnapshot(svg, '[data-hero-buckle-default]', snapshot.defaultBuckleDisplay);
      var snapshotAccessories = getCompositedAccessories(
        getAccessories(baseState.outfit),
        baseState.appearance.hairStyle
      );
      var snapshotOpaqueHat = snapshotAccessories.find(function (accessory) { return !!OPAQUE_HAT_ACCESSORIES[accessory]; });
      setOpaqueHatHairClip(svg, baseState.appearance.hairStyle !== 'bald' ? snapshotOpaqueHat : null);
      applyVectorEmblem(svg, snapshot.emblemValue);
      fitFaceSurfaceToHead(svg, baseState.appearance.headStyle || 'default');
      fitEyeReflections(svg, baseState.appearance.eyeShape || 'round');
    }

    function applyChoicePreviewDelta(svg, definition, optionValue, baseState) {
      if (!definition || !definition.key) return;
      if (definition.key === 'heroKind') {
        applyToSvg(svg, choiceState(definition, optionValue, baseState));
        return;
      }
      if (definition.key === 'hairStyle') {
        var accessories = getAccessories(baseState.outfit);
        var compositedAccessories = getCompositedAccessories(accessories, optionValue);
        var fullHairCovering = compositedAccessories.some(function (accessory) { return !!HAIR_COVERING_ACCESSORIES[accessory]; });
        var opaqueHat = compositedAccessories.find(function (accessory) { return !!OPAQUE_HAT_ACCESSORIES[accessory]; });
        var hidesHair = fullHairCovering;
        var renderedHairStyle = hidesHair ? 'bald' : canonicalChoiceValue('hairStyle', optionValue);
        setSlot(svg, 'hair', renderedHairStyle);
        keepHairBehindFaceSurface(svg);
        setSlot(svg, 'hairline', hidesHair ? 'none' : renderedHairStyle);
        if (!hidesHair) syncForegroundHairline(svg, renderedHairStyle);
        setSlot(svg, 'hair-root', hidesHair ? 'none' : renderedHairStyle);
        var revealsHairline = compositedAccessories.some(function (accessory) { return !!HAIRLINE_VISIBLE_COVERINGS[accessory]; });
        var normalizedHairStyle = canonicalChoiceValue('hairStyle', optionValue);
        var hairCapOption = normalizedHairStyle === 'bald'
          ? null
          : (fullHairCovering && revealsHairline ? 'head-covering' : null);
        setHeadCoveringHairCap(svg, hairCapOption);
        setOpaqueHatHairClip(svg, normalizedHairStyle !== 'bald' ? opaqueHat : null);
        applyHeadShapeFit(svg, baseState.appearance.headStyle || 'default');
      } else if (definition.key === 'eyebrowStyle') {
        setSlot(svg, 'eyebrow', optionValue);
      } else if (definition.key === 'eyeShape') {
        setSlot(svg, 'eye-shape', canonicalChoiceValue('eyeShape', optionValue));
        fitEyeReflections(svg, canonicalChoiceValue('eyeShape', optionValue));
        applyEyelashFit(svg, optionValue, getCompositedAccessories(getAccessories(baseState.outfit), baseState.appearance.hairStyle || 'short'));
      } else if (definition.key === 'earShape') {
        setSlot(svg, 'ear-shape', canonicalChoiceValue('earShape', optionValue));
        applyHeadShapeFit(svg, baseState.appearance.headStyle || 'default');
      } else if (definition.key === 'eyelashStyle') {
        setSlot(svg, 'eyelash-style', optionValue);
        applyEyelashFit(svg, baseState.appearance.eyeShape || 'round', getCompositedAccessories(getAccessories(baseState.outfit), baseState.appearance.hairStyle || 'short'));
      } else if (definition.key === 'noseShape') {
        setSlot(svg, 'nose-shape', optionValue);
      } else if (definition.key === 'mouthStyle') {
        setSlot(svg, 'mouth-style', optionValue);
        applyFacialHairFit(svg, optionValue, baseState.appearance.headStyle || 'default');
      } else if (definition.key === 'blushStyle') {
        var contrastTokens = avatarContrastTokens(baseState.appearance.skin, baseState.appearance.hairColor);
        svg.style.setProperty('--hero-cheek-opacity', cheekOpacityForBlush(optionValue, contrastTokens));
      } else if (definition.key === 'headStyle') {
        setSlot(svg, 'head-shape', optionValue);
        setSlot(svg, 'face-clear', optionValue);
        setSlot(svg, 'head-features', optionValue);
        applyHeadShapeFit(svg, optionValue);
        applyFacialHairFit(svg, baseState.appearance.mouthStyle || 'smile', optionValue);
      } else if (definition.key === 'facialHair') {
        setSlot(svg, 'facial-hair', optionValue);
        applyFacialHairFit(svg, baseState.appearance.mouthStyle || 'smile', baseState.appearance.headStyle || 'default');
      } else if (definition.key === 'faceFeature') {
        setSlot(svg, 'face-feature', optionValue);
        applyHeadShapeFit(svg, baseState.appearance.headStyle || 'default');
      } else if (definition.key === 'bodyType') {
        applyBodyTypeToSvg(svg, normalizeHeroKind(baseState.kind) === 'bruin' ? 'athletic' : canonicalChoiceValue('bodyType', optionValue));
      } else if (definition.key === 'outfitStyle') {
        setSlot(svg, 'outfit-style', optionValue);
      } else if (definition.key === 'accessory') {
        setSlot(svg, 'accessory', canonicalChoiceValue('accessory', optionValue));
        applyEyelashFit(svg, baseState.appearance.eyeShape || 'round', [canonicalChoiceValue('accessory', optionValue)]);
        applyHeadShapeFit(svg, baseState.appearance.headStyle || 'default');
      }
    }

    function choicePreviewTemplateSlots(definition) {
      var slots = {};
      if (!definition || !definition.key) return slots;
      if (definition.key === 'heroKind') {
        // The representative template starts human. Keep the alternate body
        // layers until the thumbnail's actual hero kind has been applied.
        slots.mascot = true;
        slots['mascot-arms'] = true;
        slots['mascot-paws'] = true;
      } else if (definition.key === 'hairStyle') {
        slots.hair = true;
        slots.hairline = true;
        slots['hair-root'] = true;
      } else if (definition.key === 'headStyle') {
        slots['head-shape'] = true;
        slots['face-clear'] = true;
        slots['head-features'] = true;
      } else if (definition.key === 'bodyType') {
        slots['body-shape'] = true;
        slots.silhouette = true;
      } else {
        var slotByKey = {
          eyebrowStyle: 'eyebrow',
          eyeShape: 'eye-shape',
          earShape: 'ear-shape',
          eyelashStyle: 'eyelash-style',
          noseShape: 'nose-shape',
          mouthStyle: 'mouth-style',
          facialHair: 'facial-hair',
          faceFeature: 'face-feature',
          outfitStyle: 'outfit-style',
          accessory: 'accessory'
        };
        if (slotByKey[definition.key]) slots[slotByKey[definition.key]] = true;
      }
      return slots;
    }

    function pruneChoicePreviewTemplate(svg, definition) {
      if (!svg) return;
      var keepSlots = choicePreviewTemplateSlots(definition);
      var slotNodes = svg.querySelectorAll('[data-hero-slot]');
      for (var i = slotNodes.length - 1; i >= 0; i--) {
        var node = slotNodes[i];
        var slot = node.getAttribute('data-hero-slot');
        if (keepSlots[slot]) continue;
        if (node.getAttribute('display') === 'none') node.remove();
      }
      if (!definition || definition.key !== 'heroKind') {
        var hiddenKindLayers = svg.querySelectorAll('[data-hero-kind-layer][display="none"]');
        for (var k = hiddenKindLayers.length - 1; k >= 0; k--) hiddenKindLayers[k].remove();
      }
    }

    function choicePreviewTemplate(definition, baseState, snapshot) {
      var cacheKey = definition && definition.key ? definition.key : 'default';
      if (choicePreviewTemplateCache[cacheKey]) return choicePreviewTemplateCache[cacheKey].cloneNode(true);
      var source = modal.querySelector('.hero-cust-preview [data-gym-hero-svg]');
      if (!source) return null;
      var template = source.cloneNode(true);
      template.querySelectorAll('animate, animateTransform').forEach(function (node) { node.remove(); });
      // Apply the representative base state to the template so the pruning
      // step keeps the representative slots (e.g. short hair behind a face
      // preview) and removes only the always-hidden alternates. The snapshot
      // was previously applied here, but it bakes the user's current avatar
      // (e.g. a hijab that hides every hair slot) into the cache, which then
      // strips hair entirely from face / body / outfit previews.
      applyToSvg(template, representativeChoiceBaseState(definition));
      pruneChoicePreviewTemplate(template, definition);
      choicePreviewTemplateCache[cacheKey] = template;
      return template.cloneNode(true);
    }

    function createChoicePreviewSvg(definition, optionValue, baseState, snapshot) {
      var svg = choicePreviewTemplate(definition, baseState, snapshot);
      if (!svg) return null;
      var suffix = 'choice-' + definition.key + '-' + optionValue + '-' + (++choicePreviewId);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.removeAttribute('data-gym-hero-svg');
      svg.setAttribute('data-hero-choice-svg', '');
      svg.removeAttribute('id');
      svg._heroChoicePreviewIdSuffix = suffix;
      svg._heroChoicePreviewIdsUnique = false;
      return svg;
    }

    function updateChoicePreviewSvg(svg, definition, optionValue, baseState, snapshot) {
      // Choice preview thumbnails must stay representative — their job is to
      // show "what this option looks like", not "what your avatar would look
      // like with this option". The live snapshot was previously applied
      // here as a perf shortcut, but it copies the user's skin/hair/suit
      // tones and accessory-induced slot visibilities (e.g. hidden hair
      // under a hijab) into every preview, which fails the contract checked
      // by "Style preview buttons keep representative thumbnails after
      // randomize…" and "…remain representative across mixed avatar
      // changes". Always render the representative state instead.
      var state = representativeChoiceState(definition, optionValue);
      applyToSvg(svg, state);
      svg._heroChoiceRepresentativeState = state;
      pruneChoicePreviewSvg(svg);
      if (!svg._heroChoicePreviewIdsUnique) {
        uniquifySvgIds(svg, svg._heroChoicePreviewIdSuffix || ('choice-' + (++choicePreviewId)));
        svg._heroChoicePreviewIdsUnique = true;
      }
      svg.setAttribute('viewBox', formatSvgBox(choicePreviewBox(svg, definition, optionValue)));
    }

    function pruneChoicePreviewSvg(svg) {
      if (!svg) return;
      var hiddenNodes = svg.querySelectorAll('[data-hero-slot][display="none"], [data-hero-kind-layer][display="none"]');
      for (var i = hiddenNodes.length - 1; i >= 0; i--) {
        hiddenNodes[i].remove();
      }
    }

    function choicePreviewBaseUrl() {
      return window.SEGymHeroChoicePreviewBaseUrl || '/assets/se-gym-hero-choice-previews/';
    }

    function choicePreviewAsset(key, optionValue) {
      var manifest = window.SEGymHeroChoicePreviews;
      if (!manifest || !manifest.assets || !manifest.assets[key]) return null;
      var file = manifest.assets[key][optionValue];
      if (!file) return null;
      return choicePreviewBaseUrl() + file;
    }

    function renderStaticChoicePreview(button, definition) {
      var preview = button && button.querySelector('.hero-cust-choice-preview');
      if (!preview || !definition) return false;
      var optionValue = button.getAttribute('data-choice-value');
      var src = choicePreviewAsset(definition.key, optionValue);
      if (!src) return false;
      if (preview.querySelector('[data-hero-choice-preview-img]')) return true;
      var img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.setAttribute('aria-hidden', 'true');
      img.setAttribute('data-hero-choice-preview-img', '');
      img.setAttribute('data-hero-choice-preview-src', src);
      img.className = 'se-gym-hero-choice-preview-img';
      preview.textContent = '';
      preview.appendChild(img);
      button._heroChoicePreviewRendered = true;
      button._heroChoicePreviewSignature = choicePreviewSignature(definition, optionValue);
      button._heroChoicePendingSignature = '';
      button._heroChoiceQueuedSignature = '';
      button._heroChoiceQueuedToken = 0;
      setChoicePreviewPending(button, false);
      return true;
    }

    function loadStaticChoicePreviewImages() {
      var images = modal.querySelectorAll('[data-hero-choice-preview-img][data-hero-choice-preview-src]');
      for (var i = 0; i < images.length; i++) {
        var img = images[i];
        if (img.getAttribute('src')) continue;
        img.loading = 'lazy';
        img.src = img.getAttribute('data-hero-choice-preview-src');
      }
    }

    function choiceButtonHasPreview(button) {
      return !!(button && button.querySelector('[data-hero-choice-svg], [data-hero-choice-preview-img]'));
    }

    function renderChoicePreview(button, definition, baseState, signature, snapshot) {
      var preview = button.querySelector('.hero-cust-choice-preview');
      if (!preview) return;
      var optionValue = button.getAttribute('data-choice-value');
      if (renderStaticChoicePreview(button, definition)) return;
      var existing = preview.querySelector('[data-hero-choice-svg]');
      if (existing) {
        button._heroChoicePreviewRendered = true;
        button._heroChoicePreviewSignature = signature || choicePreviewSignature(definition, optionValue);
        button._heroChoicePendingSignature = '';
        button._heroChoiceQueuedSignature = '';
        button._heroChoiceQueuedToken = 0;
        setChoicePreviewPending(button, false);
        return;
      }
      var svg = createChoicePreviewSvg(definition, optionValue, baseState, snapshot);
      if (!svg) return;
      preview.textContent = '';
      preview.appendChild(svg);
      updateChoicePreviewSvg(svg, definition, optionValue, baseState, snapshot);
      button._heroChoicePreviewRendered = true;
      button._heroChoicePreviewSignature = signature || choicePreviewSignature(definition, optionValue);
      button._heroChoicePendingSignature = '';
      button._heroChoiceQueuedSignature = '';
      button._heroChoiceQueuedToken = 0;
      setChoicePreviewPending(button, false);
    }

    function syncChoiceControl(control) {
      if (!control || !control.select) return;
      var value = control.select.value;
      var buttons = control.picker ? control.picker.querySelectorAll('[data-choice-value]') : [];
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-choice-value') === value ? 'true' : 'false');
      }
    }

    function syncAllChoiceControls() {
      for (var i = 0; i < choiceControls.length; i++) syncChoiceControl(choiceControls[i]);
    }

    function scheduleChoicePreviewFrame(callback) {
      if (typeof window.requestAnimationFrame === 'function') {
        return window.requestAnimationFrame(callback);
      }
      return window.setTimeout(callback, 16);
    }

    function cancelChoicePreviewFrame(handle) {
      if (!handle) return;
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(handle);
      } else {
        window.clearTimeout(handle);
      }
    }

    function scheduleChoicePreviewIdle(callback) {
      if (typeof window.requestIdleCallback === 'function') {
        return window.requestIdleCallback(callback, { timeout: 800 });
      }
      return window.setTimeout(function () {
        callback({
          didTimeout: true,
          timeRemaining: function () { return 8; }
        });
      }, 80);
    }

    function cancelChoicePreviewIdle(handle) {
      if (!handle) return;
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    }

    function cancelQueuedChoicePreviewRenders() {
      cancelChoicePreviewFrame(choicePreviewForegroundHandle);
      cancelChoicePreviewIdle(choicePreviewBackgroundHandle);
      choicePreviewForegroundHandle = 0;
      choicePreviewBackgroundHandle = 0;
      choicePreviewForegroundQueue = [];
      choicePreviewBackgroundQueue = [];
      choicePreviewTemplateCache = {};
    }

    function refreshLatestChoicePreviewContext(baseState) {
      latestChoicePreviewState = normalizeAvatar(cloneAvatarState(baseState || readForm() || DEFAULTS));
      latestChoicePreviewSnapshot = captureChoicePreviewSnapshot();
      return latestChoicePreviewState;
    }

    function choicePreviewValue(definition, optionValue, baseState, key) {
      if (definition.key === key) return optionValue;
      if (key === 'heroKind') return normalizeHeroKind(baseState.kind);
      if (key === 'hairStyle') return canonicalChoiceValue('hairStyle', baseState.appearance.hairStyle);
      if (key === 'eyebrowStyle') return baseState.appearance.eyebrowStyle;
      if (key === 'eyeShape') return canonicalChoiceValue('eyeShape', baseState.appearance.eyeShape || 'round');
      if (key === 'earShape') return canonicalChoiceValue('earShape', baseState.appearance.earShape || 'oval');
      if (key === 'eyelashStyle') return baseState.appearance.eyelashStyle || 'none';
      if (key === 'noseShape') return baseState.appearance.noseShape || 'soft';
      if (key === 'mouthStyle') return baseState.appearance.mouthStyle || 'smile';
      if (key === 'blushStyle') return baseState.appearance.blushStyle || 'natural';
      if (key === 'headStyle') return baseState.appearance.headStyle || 'default';
      if (key === 'facialHair') return baseState.appearance.facialHair || 'none';
      if (key === 'faceFeature') return baseState.appearance.faceFeature || 'none';
      if (key === 'bodyType') return canonicalChoiceValue('bodyType', baseState.body.type);
      if (key === 'outfitStyle') return baseState.outfit.style || DEFAULTS.outfit.style;
      return '';
    }

    function choiceAppearanceSignature(definition, optionValue, baseState) {
      return {
        skin: baseState.appearance.skin,
        hairColor: baseState.appearance.hairColor,
        eyeColor: baseState.appearance.eyeColor,
        hairStyle: choicePreviewValue(definition, optionValue, baseState, 'hairStyle'),
        eyebrowStyle: choicePreviewValue(definition, optionValue, baseState, 'eyebrowStyle'),
        eyeShape: choicePreviewValue(definition, optionValue, baseState, 'eyeShape'),
        earShape: choicePreviewValue(definition, optionValue, baseState, 'earShape'),
        eyelashStyle: choicePreviewValue(definition, optionValue, baseState, 'eyelashStyle'),
        noseShape: choicePreviewValue(definition, optionValue, baseState, 'noseShape'),
        mouthStyle: choicePreviewValue(definition, optionValue, baseState, 'mouthStyle'),
        blushStyle: choicePreviewValue(definition, optionValue, baseState, 'blushStyle'),
        headStyle: choicePreviewValue(definition, optionValue, baseState, 'headStyle'),
        facialHair: choicePreviewValue(definition, optionValue, baseState, 'facialHair'),
        faceFeature: choicePreviewValue(definition, optionValue, baseState, 'faceFeature')
      };
    }

    function choicePreviewSignature(definition, optionValue, baseState) {
      return JSON.stringify({
        key: definition.key,
        option: optionValue,
        crop: definition.preview || 'full',
        representative: true
      });
    }

    function setChoicePreviewPending(button, isPending) {
      if (!button) return;
      if (isPending) {
        button.setAttribute('data-choice-pending', 'true');
        button.setAttribute('aria-busy', 'true');
      } else {
        button.removeAttribute('data-choice-pending');
        button.removeAttribute('aria-busy');
      }
    }

    function choicePreviewViewportBox() {
      if (modal.hidden) return null;
      var root = modal.querySelector('.hero-cust-box') || modal;
      return root.getBoundingClientRect();
    }

    function isChoiceButtonInViewportBox(button, rootBox, margin) {
      if (!button || !rootBox || modal.hidden || button.offsetParent === null) return false;
      var extra = typeof margin === 'number' ? margin : 0;
      var box = button.getBoundingClientRect();
      return box.bottom >= rootBox.top - extra
        && box.top <= rootBox.bottom + extra
        && box.right >= rootBox.left - extra
        && box.left <= rootBox.right + extra;
    }

    function shouldRetainQueuedChoicePreview(item, rootBox) {
      if (!item || !item.button || item.token !== choicePreviewRenderToken) return false;
      return item.button.getAttribute('aria-pressed') === 'true'
        || item.button.matches(':focus, :focus-within, :hover')
        || isChoiceButtonInViewportBox(item.button, rootBox, CHOICE_PREVIEW_QUEUE_RETAIN_MARGIN);
    }

    function releaseQueuedChoicePreview(item) {
      if (!item || !item.button) return;
      if (item.button._heroChoiceQueuedSignature === item.signature) {
        item.button._heroChoiceQueuedSignature = '';
        item.button._heroChoiceQueuedToken = 0;
      }
      setChoicePreviewPending(item.button, choiceButtonHasPreview(item.button));
    }

    function pruneQueuedChoicePreviewRenders() {
      if (!choicePreviewForegroundQueue.length) return;
      var rootBox = choicePreviewViewportBox();
      if (!rootBox) return;
      var retained = [];
      for (var i = 0; i < choicePreviewForegroundQueue.length; i++) {
        var item = choicePreviewForegroundQueue[i];
        if (shouldRetainQueuedChoicePreview(item, rootBox)) {
          retained.push(item);
        } else {
          releaseQueuedChoicePreview(item);
        }
      }
      choicePreviewForegroundQueue = retained;
    }

    function processChoicePreviewItem(item, state, token) {
      if (!item || token !== choicePreviewRenderToken) return false;
      if (!shouldRetainQueuedChoicePreview(item, choicePreviewViewportBox())) {
        releaseQueuedChoicePreview(item);
        return false;
      }
      item.button._heroChoiceQueuedSignature = '';
      item.button._heroChoiceQueuedToken = 0;
      if (item.button._heroChoicePreviewSignature === item.signature && choiceButtonHasPreview(item.button)) {
        setChoicePreviewPending(item.button, false);
        return false;
      }
      renderChoicePreview(item.button, item.definition, item.state || state, item.signature, item.snapshot);
      return true;
    }

    function queueChoiceButtonPreviewForState(button, definition, state, snapshot, targetQueue) {
      if (!button || !definition || !state) return false;
      var optionValue = button.getAttribute('data-choice-value');
      var signature = choicePreviewSignature(definition, optionValue, state);
      if (button._heroChoicePreviewSignature === signature && choiceButtonHasPreview(button)) {
        setChoicePreviewPending(button, false);
        return false;
      }
      button._heroChoicePendingSignature = signature;
      setChoicePreviewPending(button, true);
      if (button._heroChoiceQueuedSignature === signature && button._heroChoiceQueuedToken === choicePreviewRenderToken) {
        return false;
      }
      button._heroChoiceQueuedSignature = signature;
      button._heroChoiceQueuedToken = choicePreviewRenderToken;
      var item = { button: button, definition: definition, signature: signature, state: state, snapshot: snapshot, token: choicePreviewRenderToken };
      if (targetQueue) {
        targetQueue.push(item);
      } else {
        choicePreviewForegroundQueue.push(item);
        scheduleForegroundChoicePreviewWork(choicePreviewRenderToken, state);
      }
      return true;
    }

    function renderChoiceButtonPreviewForState(button, definition, state, snapshot) {
      if (!button || !definition || !state) return false;
      var optionValue = button.getAttribute('data-choice-value');
      var signature = choicePreviewSignature(definition, optionValue, state);
      if (button._heroChoicePreviewSignature === signature && choiceButtonHasPreview(button)) {
        setChoicePreviewPending(button, false);
        return false;
      }
      button._heroChoicePendingSignature = signature;
      setChoicePreviewPending(button, true);
      renderChoicePreview(button, definition, state, signature, snapshot);
      return true;
    }

    function renderVisibleChoicePreviewButtons() {
      if (modal.hidden) return;
      var rootBox = choicePreviewViewportBox();
      if (!rootBox) return;
      pruneQueuedChoicePreviewRenders();
      var state = latestChoicePreviewState || refreshLatestChoicePreviewContext();
      for (var c = 0; c < choiceControls.length; c++) {
        var control = choiceControls[c];
        if (!control.picker) continue;
        var buttons = control.picker.querySelectorAll('[data-choice-value]');
        for (var b = 0; b < buttons.length; b++) {
          if (isChoiceButtonInViewportBox(buttons[b], rootBox)) {
            queueChoiceButtonPreviewForState(buttons[b], control.definition, state, latestChoicePreviewSnapshot);
          }
        }
      }
    }

    function scheduleVisibleChoicePreviewRefresh() {
      if (choicePreviewScrollHandle) return;
      choicePreviewScrollHandle = scheduleChoicePreviewFrame(function () {
        choicePreviewScrollHandle = 0;
        renderVisibleChoicePreviewButtons();
      });
    }

    function runChoicePreviewQueue(queue, state, token, maxItems, budgetMs) {
      var start = Date.now();
      var rendered = 0;
      while (queue.length && rendered < maxItems && Date.now() - start < budgetMs) {
        var item = queue.shift();
        if (processChoicePreviewItem(item, state, token)) rendered++;
      }
      return queue.length > 0;
    }

    function scheduleForegroundChoicePreviewWork(token, state) {
      if (choicePreviewForegroundHandle) return;
      choicePreviewForegroundHandle = scheduleChoicePreviewFrame(function step() {
        choicePreviewForegroundHandle = 0;
        if (token !== choicePreviewRenderToken) return;
        pruneQueuedChoicePreviewRenders();
        if (runChoicePreviewQueue(choicePreviewForegroundQueue, state, token, 4, 20)) {
          scheduleForegroundChoicePreviewWork(token, state);
        }
      });
    }

    function scheduleBackgroundChoicePreviewWork(token, state) {
      if (choicePreviewBackgroundHandle || choicePreviewForegroundQueue.length) return;
      choicePreviewBackgroundHandle = scheduleChoicePreviewIdle(function step(deadline) {
        choicePreviewBackgroundHandle = 0;
        if (token !== choicePreviewRenderToken) return;
        var budget = deadline && typeof deadline.timeRemaining === 'function'
          ? Math.max(6, Math.min(18, deadline.timeRemaining()))
          : 8;
        if (runChoicePreviewQueue(choicePreviewBackgroundQueue, state, token, 5, budget)) {
          scheduleBackgroundChoicePreviewWork(token, state);
        }
      });
    }

    function observeChoiceButton(button, definition) {
      button._heroChoiceDefinition = definition;
      if (!('IntersectionObserver' in window)) {
        button._heroChoiceInView = false;
        return;
      }
      if (!choicePreviewObserver) {
        choicePreviewObserver = new IntersectionObserver(function (entries) {
          var state = null;
          var snapshot = null;
          for (var i = 0; i < entries.length; i++) {
            var button = entries[i].target;
            button._heroChoiceInView = entries[i].isIntersecting;
            if (!entries[i].isIntersecting) continue;
            if (!state) {
              state = refreshLatestChoicePreviewContext();
              snapshot = latestChoicePreviewSnapshot;
            }
            var definition = button._heroChoiceDefinition;
            queueChoiceButtonPreviewForState(button, definition, state, snapshot);
          }
        }, {
          root: modal.querySelector('.hero-cust-box') || null,
          rootMargin: CHOICE_PREVIEW_OBSERVER_MARGIN + 'px',
          threshold: 0.01
        });
      }
      choicePreviewObserver.observe(button);
    }

    function isChoiceButtonDemanded(button, rootBox) {
      if (!button) return false;
      return button.getAttribute('aria-pressed') === 'true'
        || !!button._heroChoiceInView
        || isChoiceButtonInViewportBox(button, rootBox, CHOICE_PREVIEW_OBSERVER_MARGIN)
        || button.matches(':focus, :focus-within, :hover');
    }

    function renderChoiceButtonPreviewOnDemand(button, definition) {
      if (!button || !definition || modal.hidden) return;
      var state = latestChoicePreviewState || refreshLatestChoicePreviewContext();
      renderChoiceButtonPreviewForState(button, definition, state, latestChoicePreviewSnapshot);
    }

    function queueAllChoicePreviewRenders(baseState) {
      var state = normalizeAvatar(cloneAvatarState(baseState || DEFAULTS));
      latestChoicePreviewState = state;
      latestChoicePreviewSnapshot = captureChoicePreviewSnapshot();
      choicePreviewTemplateCache = {};
      var token = ++choicePreviewRenderToken;
      var foreground = [];
      var queued = [];
      var rootBox = choicePreviewViewportBox();

      cancelQueuedChoicePreviewRenders();

      function add(button, definition) {
        if (!button || queued.indexOf(button) !== -1) return;
        var optionValue = button.getAttribute('data-choice-value');
        var signature = choicePreviewSignature(definition, optionValue, state);
        var hasCurrentPreview = button._heroChoicePreviewSignature === signature && choiceButtonHasPreview(button);
        if (hasCurrentPreview) {
          setChoicePreviewPending(button, false);
          return;
        }
        button._heroChoicePendingSignature = signature;
        var hasRenderedPreview = choiceButtonHasPreview(button);
        if (!isChoiceButtonDemanded(button, rootBox)) {
          setChoicePreviewPending(button, hasRenderedPreview);
          return;
        }
        queued.push(button);
        queueChoiceButtonPreviewForState(button, definition, state, latestChoicePreviewSnapshot, foreground);
      }

      for (var c = 0; c < choiceControls.length; c++) {
        var control = choiceControls[c];
        if (!control.picker) continue;
        var buttons = control.picker.querySelectorAll('[data-choice-value]');
        for (var b = 0; b < buttons.length; b++) add(buttons[b], control.definition);
      }

      choicePreviewForegroundQueue = foreground;
      choicePreviewBackgroundQueue = [];
      scheduleForegroundChoicePreviewWork(token, state);
    }

    function refreshChoicePreviews(baseState) {
      latestChoicePreviewState = normalizeAvatar(cloneAvatarState(baseState || DEFAULTS));
      latestChoicePreviewSnapshot = captureChoicePreviewSnapshot();
      choicePreviewTemplateCache = {};
      renderVisibleChoicePreviewButtons();
    }

    function buildChoicePicker(select, key, definition) {
      if (!select || !definition || !definition.preview || select._heroChoicePicker) return null;

      var picker = document.createElement('div');
      picker.className = 'hero-cust-choice-picker';
      picker.setAttribute('role', 'group');
      picker.setAttribute('aria-label', definition.label + ' preview choices');
      picker.setAttribute('data-hero-choice-picker', key);
      picker.setAttribute('data-preview-crop', definition.preview);
      picker.setAttribute('data-preview-viewbox', previewViewBox(definition.preview));

      for (var g = 0; g < definition.groups.length; g++) {
        var group = definition.groups[g];
        var section = document.createElement('div');
        section.className = 'hero-cust-choice-section';

        if (definition.groups.length > 1) {
          var heading = document.createElement('p');
          heading.className = 'hero-cust-choice-section-title';
          heading.textContent = group.label;
          section.appendChild(heading);
        }

        var grid = document.createElement('div');
        grid.className = 'hero-cust-choice-grid';
        var options = group.options || [];
        for (var i = 0; i < options.length; i++) {
          var option = options[i];
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'hero-cust-choice-button';
          button.setAttribute('data-choice-value', option.value);
          button.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-label', 'Choose ' + definition.label + ': ' + option.label);

          var preview = document.createElement('span');
          preview.className = 'hero-cust-choice-preview';
          button.appendChild(preview);

          var check = document.createElement('span');
          check.className = 'hero-cust-choice-check';
          check.setAttribute('aria-hidden', 'true');
          button.appendChild(check);

          var label = document.createElement('span');
          label.className = 'hero-cust-choice-label';
          label.textContent = option.label;
          button.appendChild(label);

          button.addEventListener('click', function () {
            select.value = this.getAttribute('data-choice-value');
            select.dispatchEvent(new Event('change', { bubbles: true }));
          });
          button.addEventListener('focus', function () {
            renderChoiceButtonPreviewOnDemand(this, this._heroChoiceDefinition);
          });
          button.addEventListener('pointerenter', function () {
            renderChoiceButtonPreviewOnDemand(this, this._heroChoiceDefinition);
          });

          grid.appendChild(button);
          if (!renderStaticChoicePreview(button, definition)) observeChoiceButton(button, definition);
        }
        section.appendChild(grid);
        picker.appendChild(section);
      }

      select.insertAdjacentElement('afterend', picker);
      select._heroChoicePicker = picker;
      return picker;
    }

    function initChoiceControls() {
      Object.keys(HERO_CHOICE_SETS).forEach(function (key) {
        var definition = HERO_CHOICE_SETS[key];
        definition.key = key;
        if (definition.multiple) return;
        if (!definition.id) return;
        var select = $(definition.id);
        if (!select) return;
        populateSelectFromChoiceSet(select, key, definition);
        choiceControls.push({
          key: key,
          definition: definition,
          select: select,
          picker: buildChoicePicker(select, key, definition)
        });
      });
      populateAccessoryCheckboxes();
      syncAllChoiceControls();
    }

    function readAccessoriesForm() {
      var selected = [];
      var checkboxes = modal.querySelectorAll('input[name="hero-cust-accessory"]:checked');
      for (var i = 0; i < checkboxes.length; i++) selected.push(checkboxes[i].value);
      return cleanAccessories(selected);
    }

    function writeAccessoriesForm(state) {
      var selected = {};
      var accessories = getRetainedAccessories(getAccessories(state.outfit), state.appearance.hairStyle);
      for (var i = 0; i < accessories.length; i++) selected[accessories[i]] = true;
      var checkboxes = modal.querySelectorAll('input[name="hero-cust-accessory"]');
      for (var c = 0; c < checkboxes.length; c++) {
        checkboxes[c].checked = !!selected[checkboxes[c].value];
      }
    }

    function readForm() {
      var bodyChoice = $('hero-cust-body-type');
      var accessories = readAccessoriesForm();
      return {
        version: SCHEMA_VERSION,
        kind: ($('hero-cust-kind') ? $('hero-cust-kind').value : 'human'),
        appearance: {
          skin: $('hero-cust-skin').value,
          hairColor: $('hero-cust-hair-color').value,
          eyebrowColor: readOptionalHairColor('hero-cust-eyebrow-color', 'hero-cust-eyebrow-match'),
          facialHairColor: readOptionalHairColor('hero-cust-facial-hair-color', 'hero-cust-facial-hair-match'),
          hairStyle: $('hero-cust-hair-style').value,
          eyeColor: $('hero-cust-eye-color').value,
          eyebrowStyle: $('hero-cust-eyebrow').value,
          headStyle: ($('hero-cust-head-style') ? $('hero-cust-head-style').value : 'default'),
          eyeShape: ($('hero-cust-eye-shape') ? $('hero-cust-eye-shape').value : 'round'),
          earShape: ($('hero-cust-ear-shape') ? $('hero-cust-ear-shape').value : 'oval'),
          eyelashStyle: ($('hero-cust-eyelash-style') ? $('hero-cust-eyelash-style').value : 'none'),
          noseShape: ($('hero-cust-nose-shape') ? $('hero-cust-nose-shape').value : 'soft'),
          mouthStyle: ($('hero-cust-mouth-style') ? $('hero-cust-mouth-style').value : 'smile'),
          blushStyle: ($('hero-cust-blush-style') ? $('hero-cust-blush-style').value : 'natural'),
          facialHair: ($('hero-cust-facial-hair') ? $('hero-cust-facial-hair').value : 'none'),
          faceFeature: ($('hero-cust-face-feature') ? $('hero-cust-face-feature').value : 'none')
        },
        body: { type: bodyChoice ? bodyChoice.value : DEFAULTS.body.type },
        outfit: {
          style: $('hero-cust-outfit-style').value,
          suit: $('hero-cust-suit').value,
          capeOuter: $('hero-cust-cape-outer').value,
          capeInner: $('hero-cust-cape-inner').value,
          accessory: accessories[0] || 'none',
          accessories: accessories,
          emblem: $('hero-cust-emblem').value
        },
        fineTune: readFineTuneForm()
      };
    }

    function writeForm(state) {
      if ($('hero-cust-kind')) $('hero-cust-kind').value = normalizeHeroKind(state.kind);
      $('hero-cust-skin').value = state.appearance.skin;
      $('hero-cust-hair-color').value = state.appearance.hairColor;
      writeOptionalHairColor('hero-cust-eyebrow-color', 'hero-cust-eyebrow-match', state.appearance.eyebrowColor, state.appearance.hairColor);
      writeOptionalHairColor('hero-cust-facial-hair-color', 'hero-cust-facial-hair-match', state.appearance.facialHairColor, state.appearance.hairColor);
      $('hero-cust-hair-style').value = canonicalChoiceValue('hairStyle', state.appearance.hairStyle);
      $('hero-cust-eye-color').value = state.appearance.eyeColor;
      $('hero-cust-eyebrow').value = state.appearance.eyebrowStyle;
      if ($('hero-cust-head-style')) $('hero-cust-head-style').value = state.appearance.headStyle || 'default';
      if ($('hero-cust-eye-shape')) $('hero-cust-eye-shape').value = canonicalChoiceValue('eyeShape', state.appearance.eyeShape || 'round');
      if ($('hero-cust-ear-shape')) $('hero-cust-ear-shape').value = canonicalChoiceValue('earShape', state.appearance.earShape || 'oval');
      if ($('hero-cust-eyelash-style')) $('hero-cust-eyelash-style').value = state.appearance.eyelashStyle || 'none';
      if ($('hero-cust-nose-shape')) $('hero-cust-nose-shape').value = state.appearance.noseShape || 'soft';
      if ($('hero-cust-mouth-style')) $('hero-cust-mouth-style').value = state.appearance.mouthStyle || 'smile';
      if ($('hero-cust-blush-style')) $('hero-cust-blush-style').value = state.appearance.blushStyle || 'natural';
      if ($('hero-cust-facial-hair')) $('hero-cust-facial-hair').value = state.appearance.facialHair || 'none';
      if ($('hero-cust-face-feature')) $('hero-cust-face-feature').value = state.appearance.faceFeature || 'none';
      var bodySelect = $('hero-cust-body-type');
      if (bodySelect && inEnum(state.body.type, 'bodyType')) bodySelect.value = canonicalChoiceValue('bodyType', state.body.type);
      $('hero-cust-outfit-style').value = state.outfit.style || DEFAULTS.outfit.style;
      $('hero-cust-suit').value = state.outfit.suit;
      $('hero-cust-cape-outer').value = state.outfit.capeOuter;
      $('hero-cust-cape-inner').value = state.outfit.capeInner;
      writeAccessoriesForm(state);
      $('hero-cust-emblem').value = state.outfit.emblem;
      writeFineTuneForm(state);
      resetAllColorHslFromForm();
      syncAllColorTools();
    }

    function normalizedFormState() {
      return normalizeAvatar(cloneAvatarState(readForm()));
    }

    function historySignature(state) {
      return JSON.stringify(normalizeAvatar(cloneAvatarState(state)));
    }

    function updateHistoryButtons() {
      if (undoButton) undoButton.disabled = undoStack.length === 0;
      if (redoButton) redoButton.disabled = redoStack.length === 0;
    }

    function resetHistory(state) {
      undoStack = [];
      redoStack = [];
      historyCurrent = normalizeAvatar(cloneAvatarState(state));
      updateHistoryButtons();
    }

    function pushHistorySnapshot(stack, state) {
      stack.push(normalizeAvatar(cloneAvatarState(state)));
      if (stack.length > HISTORY_LIMIT) stack.shift();
    }

    function recordHistoryEdit(previousState) {
      if (suppressHistory) return;
      var next = normalizedFormState();
      if (!historyCurrent) {
        historyCurrent = next;
        updateHistoryButtons();
        return;
      }
      if (previousState) {
        var previous = normalizeAvatar(cloneAvatarState(previousState));
        if (historySignature(next) === historySignature(previous)) {
          updateHistoryButtons();
          return;
        }
        pushHistorySnapshot(undoStack, previous);
        redoStack = [];
        historyCurrent = next;
        updateHistoryButtons();
        return;
      }
      if (historySignature(next) === historySignature(historyCurrent)) {
        updateHistoryButtons();
        return;
      }
      pushHistorySnapshot(undoStack, historyCurrent);
      redoStack = [];
      historyCurrent = next;
      updateHistoryButtons();
    }

    function applyHistoryState(state, message) {
      suppressHistory = true;
      try {
        writeForm(normalizeAvatar(cloneAvatarState(state)));
        refreshPreview();
      } finally {
        suppressHistory = false;
      }
      historyCurrent = normalizeAvatar(cloneAvatarState(state));
      updateHistoryButtons();
      setStatus(message || '');
    }

    function undoHistory() {
      if (!undoStack.length) {
        updateHistoryButtons();
        return;
      }
      var current = historyCurrent ? normalizeAvatar(cloneAvatarState(historyCurrent)) : normalizedFormState();
      var previous = undoStack.pop();
      pushHistorySnapshot(redoStack, current);
      applyHistoryState(previous, 'Undid the last hero edit.');
    }

    function redoHistory() {
      if (!redoStack.length) {
        updateHistoryButtons();
        return;
      }
      var current = historyCurrent ? normalizeAvatar(cloneAvatarState(historyCurrent)) : normalizedFormState();
      var next = redoStack.pop();
      pushHistorySnapshot(undoStack, current);
      applyHistoryState(next, 'Redid the hero edit.');
    }

    function applyBruinFormDefaults() {
      // Only initialize colors used by the mascot; retain inactive human choices.
      if ($('hero-cust-skin')) updateColorInput($('hero-cust-skin'), BRUIN_DEFAULTS.skin, null, true);
      if ($('hero-cust-eye-color')) updateColorInput($('hero-cust-eye-color'), BRUIN_DEFAULTS.eyeColor, null, true);
    }

    function refreshPreview() {
      syncMatchingHairColors();
      var s = readForm();
      syncCustomizationAvailability(s.kind);
      var preview = modal.querySelector('[data-gym-hero-svg]');
      if (preview) applyToSvg(preview, s);
      syncAllChoiceControls();
      refreshChoicePreviews(s);
    }

    function syncCustomizationAvailability(kind) {
      var fixed = kind === 'tobias';
      modal.querySelectorAll('[data-hero-customization]').forEach(function (fieldset) {
        fieldset.hidden = fixed;
        fieldset.disabled = fixed;
      });
      modal.querySelectorAll('[data-hero-cust-action="randomize"]').forEach(function (button) {
        button.hidden = fixed;
        button.disabled = fixed;
      });
      // Native fieldsets disable every alternative input (previews, swatches,
      // sliders and reset buttons) without overwriting each control's own locks.
      modal.querySelectorAll('[data-hero-human-only]').forEach(function (fieldset) {
        fieldset.disabled = kind === 'bruin';
      });
      $('hero-cust-bruin-note').hidden = kind !== 'bruin';
      $('hero-cust-fixed-note').hidden = !fixed;
    }

    function commitPreviewEdit(previousState) {
      refreshPreview();
      recordHistoryEdit(previousState);
    }

    function setStatus(msg, isError) {
      var status = $('hero-cust-status');
      if (!status) return;
      status.textContent = msg;
      status.classList.toggle('hero-cust-status-error', !!isError);
    }

    function setOriginalHeroAnimationsPaused(paused) {
      var svgs = document.querySelectorAll('[data-gym-hero-svg]');
      for (var i = 0; i < svgs.length; i++) {
        var svg = svgs[i];
        if (modal.contains(svg)) continue;
        try {
          if (paused && typeof svg.pauseAnimations === 'function') svg.pauseAnimations();
          else if (!paused && heroMotionShouldPause(svg)) {
            if (prefersReducedMotion() && typeof svg.setCurrentTime === 'function') svg.setCurrentTime(0);
            if (typeof svg.pauseAnimations === 'function') svg.pauseAnimations();
          } else if (!paused && typeof svg.unpauseAnimations === 'function') svg.unpauseAnimations();
        } catch (e) {
          // Some embedded SVG contexts may not expose SMIL controls.
        }
      }
    }

    function openModal() {
      previousFocus = document.activeElement;
      var initial = loadAvatar() || randomAvatar();
      writeForm(initial);
      applyAccessoryLocks(); // refresh locked state for the current tier; unchecks any now-locked items
      resetHistory(normalizedFormState());
      setStatus('');
      modal.hidden = false;
      modal.showModal();
      modal.oncancel = function (event) { event.preventDefault(); closeModal(); };
      loadStaticChoicePreviewImages();
      document.body.classList.add('hero-cust-modal-open');
      modal.classList.add('hero-cust-open');
      setOriginalHeroAnimationsPaused(true);
      refreshPreview();
      if (window.SEGymHeroLoader) {
        window.SEGymHeroLoader.mount(modal.querySelector('[data-gym-hero-host]')).then(function (svg) {
          if (modal.hidden) return;
          if (svg) refreshPreview();
          else setStatus('The hero preview could not load. Close and reopen Customize Hero to retry.', true);
        });
      }
      resetHistory(normalizedFormState());
      var first = $('hero-cust-kind') || $('hero-cust-skin');
      if (first) first.focus();
    }

    function closeModal() {
      modal.close();
      modal.hidden = true;
      document.body.classList.remove('hero-cust-modal-open');
      modal.classList.remove('hero-cust-open');
      setOriginalHeroAnimationsPaused(false);
      if (previousFocus && document.contains(previousFocus) && typeof previousFocus.focus === 'function') previousFocus.focus();
    }

    function onKeydown(e) {
      if (modal.hidden || !modal.contains(e.target)) return;
      var key = String(e.key || '').toLowerCase();
      var code = String(e.code || '').toLowerCase();
      var isHistoryShortcut = (e.ctrlKey || e.metaKey) && !e.altKey;
      if (isHistoryShortcut && (key === 'z' || key === '\u001a' || code === 'keyz') && !e.shiftKey) {
        e.preventDefault();
        undoHistory();
        return;
      }
      if (isHistoryShortcut && (key === 'y' || key === '\u0019' || code === 'keyy') && !e.shiftKey) {
        e.preventDefault();
        redoHistory();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusables = modal.querySelectorAll('input:not([type="file"]), select, button, [tabindex]:not([tabindex="-1"])');
      var visible = [];
      for (var i = 0; i < focusables.length; i++) {
        var el = focusables[i];
        if (!el.matches(':disabled') && el.offsetParent !== null && !el.hidden) visible.push(el);
      }
      if (visible.length === 0) return;
      var first = visible[0], last = visible[visible.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    function saveAndClose() {
      var state = normalizeAvatar(readForm());
      var v = validateAvatar(state);
      if (!v.ok) { setStatus(v.error, true); return; }
      saveAvatar(state);
      applyAvatarToScope(state, document);
      closeModal();
    }

    function doRandomize() {
      var current = readForm();
      var r = randomAvatar(null, current.kind);
      r.fineTune = current.fineTune;
      writeForm(r);
      commitPreviewEdit();
      setStatus('Randomized — press Save to keep it.');
    }

    function doReset() {
      writeForm(DEFAULTS);
      commitPreviewEdit();
      setStatus('Reset to defaults — press Save to keep it.');
    }

    function doUseRandomHeroes() {
      clearAvatar();
      applyRandomAvatarsToScope(document);
      writeForm(randomAvatar());
      commitPreviewEdit();
      setStatus('Saved hero removed. Page heroes now randomize separately on each load.');
    }

    function doDownload() {
      var state = normalizeAvatar(readForm());
      var v = validateAvatar(state);
      if (!v.ok) { setStatus(v.error, true); return; }
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'se-gym-hero-avatar.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setStatus('Downloaded hero avatar JSON.');
    }

    function doUpload(file) {
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var parsed = JSON.parse(String(e.target.result));
          var v = validateAvatar(parsed);
          if (!v.ok) { setStatus(v.error, true); return; }
          normalizeAvatar(parsed);
          writeForm(parsed);
          commitPreviewEdit();
          setStatus('Avatar loaded into preview — press Save to keep it.');
        } catch (err) {
          setStatus('Could not parse JSON file.', true);
        }
      };
      reader.onerror = function () { setStatus('Could not read file.', true); };
      reader.readAsText(file);
    }

    openBtn.addEventListener('click', openModal);

    initChoiceControls();
    initColorTools();
    COLOR_CONTROLS.forEach(function (config) {
      var match = config.matchId && $(config.matchId);
      if (match) match.addEventListener('change', function () { commitPreviewEdit(); });
    });
    buildFineTuneControls();

    var choicePreviewScrollRoot = modal.querySelector('.hero-cust-box');
    if (choicePreviewScrollRoot) choicePreviewScrollRoot.addEventListener('scroll', scheduleVisibleChoicePreviewRefresh, { passive: true });
    window.addEventListener('resize', scheduleVisibleChoicePreviewRefresh);

    modal.querySelectorAll('input[type="color"]').forEach(function (el) {
      el.addEventListener('input', function () {
        resetColorHslFromInput(el);
        syncColorTool(el);
        commitPreviewEdit();
      });
      el.addEventListener('change', function () {
        resetColorHslFromInput(el);
        syncColorTool(el);
        commitPreviewEdit();
      });
    });

    modal.querySelectorAll('select').forEach(function (el) {
      function onSelectChange() {
        if (el.id === 'hero-cust-kind' && el.value === 'bruin') applyBruinFormDefaults();
        if (el.id === 'hero-cust-hair-style' && !hairStyleSupportsHairClips(el.value)) {
          var hairClips = modal.querySelector('input[name="hero-cust-accessory"][value="hair-clips"]');
          if (hairClips && hairClips.checked) {
            hairClips.checked = false;
            setStatus('Removed hair clips because this hair style has no compatible placement.');
          }
        }
        commitPreviewEdit();
      }
      el.addEventListener('input', onSelectChange);
      el.addEventListener('change', onSelectChange);
    });

    modal.querySelectorAll('input[name="hero-cust-accessory"]').forEach(function (el) {
      el.addEventListener('change', function () {
        var compatibilityMessage = '';
        var selectedHairStyle = $('hero-cust-hair-style') && $('hero-cust-hair-style').value;
        if (el.checked && el.value === 'hair-clips' && !hairStyleSupportsHairClips(selectedHairStyle)) {
          el.checked = false;
          setStatus('Hair clips need a hair style with a compatible placement.', true);
          commitPreviewEdit();
          return;
        }
        if (el.checked) {
          var selectedValues = Array.prototype.map.call(
            modal.querySelectorAll('input[name="hero-cust-accessory"]:checked'),
            function (checkbox) { return checkbox.value; }
          );
          var selectedHeadwear = firstSelected(selectedValues, HEAD_ACCESSORY_PRIORITY);
          var selectedAudio = firstSelected(selectedValues, AUDIO_ACCESSORY_PRIORITY);
          if (!isHearingAid(el.value) && accessoryIsConcealedByWearables(el.value, selectedHeadwear, selectedAudio)) {
            el.checked = false;
            setStatus('The selected headwear or audio gear conceals this accessory.', true);
            commitPreviewEdit();
            return;
          }
        }
        if (el.checked) {
          var family = exclusiveAccessoryFamily(el.value);
          var checkboxes = modal.querySelectorAll('input[name="hero-cust-accessory"]');
          for (var i = 0; i < checkboxes.length; i++) {
            var checkbox = checkboxes[i];
            if (
              checkbox !== el && family && family.indexOf(checkbox.value) !== -1
              && !hearingAidCanRemainUnderAudio(el.value, checkbox.value)
            ) checkbox.checked = false;
          }
          var activeValues = Array.prototype.map.call(
            modal.querySelectorAll('input[name="hero-cust-accessory"]:checked'),
            function (checkbox) { return checkbox.value; }
          );
          var activeHeadwear = firstSelected(activeValues, HEAD_ACCESSORY_PRIORITY);
          var activeAudio = firstSelected(activeValues, AUDIO_ACCESSORY_PRIORITY);
          var concealedCount = 0;
          for (var ci = 0; ci < checkboxes.length; ci++) {
            var activeCheckbox = checkboxes[ci];
            if (
              activeCheckbox !== el
              && activeCheckbox.checked
              && !isHearingAid(activeCheckbox.value)
              && accessoryIsConcealedByWearables(activeCheckbox.value, activeHeadwear, activeAudio)
            ) {
              activeCheckbox.checked = false;
              concealedCount++;
            }
          }
          if (concealedCount) {
            compatibilityMessage = concealedCount === 1
              ? 'Removed one accessory because the selected gear conceals it.'
              : 'Removed ' + concealedCount + ' accessories because the selected gear conceals them.';
          }
        }
        var retainedAccessories = readAccessoriesForm();
        var retainedAid = firstSelected(retainedAccessories, HEARING_AID_ACCESSORY_PRIORITY);
        if (retainedAid && getCompositedAccessories(retainedAccessories, selectedHairStyle).indexOf(retainedAid) === -1) {
          compatibilityMessage += (compatibilityMessage ? ' ' : '') + 'Your hearing aid selection is kept while covered.';
        }
        setStatus(compatibilityMessage);
        commitPreviewEdit();
      });
    });

    var emblemInput = $('hero-cust-emblem');
    emblemInput.addEventListener('input', function () {
      var v = emblemInput.value;
      if (!isValidEmblem(v)) {
        setStatus('Choose one of the available vector emblems or leave it empty.', true);
        return;
      }
      setStatus('');
      commitPreviewEdit();
    });

    modal.querySelectorAll('[data-emblem-quickpick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        emblemInput.value = btn.getAttribute('data-emblem-quickpick');
        setStatus('');
        commitPreviewEdit();
      });
    });

    var clearBtn = $('hero-cust-emblem-clear');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      emblemInput.value = '';
      setStatus('');
      commitPreviewEdit();
    });

    $('hero-cust-close').addEventListener('click', closeModal);

    var uploadInput = $('hero-cust-upload-input');
    function bindActionButtons(action, handler) {
      modal.querySelectorAll('[data-hero-cust-action="' + action + '"]').forEach(function (button) {
        button.addEventListener('click', handler);
      });
    }

    bindActionButtons('cancel', closeModal);
    bindActionButtons('save', saveAndClose);
    bindActionButtons('randomize', doRandomize);
    bindActionButtons('reset', doReset);
    bindActionButtons('use-random', doUseRandomHeroes);
    bindActionButtons('download', doDownload);
    bindActionButtons('upload', function () {
      if (uploadInput) uploadInput.click();
    });
    uploadInput.addEventListener('change', function (e) {
      doUpload(e.target.files && e.target.files[0]);
      uploadInput.value = '';
    });

    undoButton = $('hero-cust-undo');
    redoButton = $('hero-cust-redo');
    if (undoButton) undoButton.addEventListener('click', undoHistory);
    if (redoButton) redoButton.addEventListener('click', redoHistory);
    updateHistoryButtons();

    document.addEventListener('keydown', onKeydown, true);

    var backdrop = modal.querySelector('.hero-cust-backdrop');
    if (backdrop) backdrop.addEventListener('click', closeModal);
    return openModal;
  }

  function initModalOnDemand() {
    var button = document.getElementById('customize-hero-btn');
    if (!button) return;
    button.addEventListener('click', function () {
      var open = initModal();
      if (open) open();
    }, { once: true });
  }

  function updateCustomizeButtonVisibility() {
    var btn = document.getElementById('customize-hero-btn');
    if (!btn) return;
    var active = !!(window.PersonalGym && typeof window.PersonalGym.isPersonalGymActive === 'function' && window.PersonalGym.isPersonalGymActive());
    btn.hidden = !active;
  }

  function initButtonVisibility() {
    updateCustomizeButtonVisibility();
    var toggle = document.getElementById('activatePersonalGymToggle');
    if (toggle) toggle.addEventListener('change', updateCustomizeButtonVisibility);
  }

  function start() {
    initAvatar();
    initModalOnDemand();
    initButtonVisibility();
    initPracticeHeroGroups();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
