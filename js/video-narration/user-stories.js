/*
 * Choreography for the User Stories video narration (script:
 * _data/narrations/user_stories.yml; teaching design and sources:
 * docs/user-stories-narration.md). The narration reaches this stage as a
 * song: each scene is a section and each cue a line, and `at(cue, word)` is
 * the estimated time the narrator says that word (lowercase, no punctuation;
 * a repeated word is word2, word3, ...). Cues are named by their stable
 * script ids ('role/empathy'), looked up in the storyboard, so reordering
 * the script never misplaces a picture.
 *
 * This file owns what every picture shares: each scene's heading strip, the
 * cue clock, and the picture frame. The pictures themselves are drawn by one
 * module per part of the lesson, loaded before this file, each of which
 * registers a function on window.UserStoriesScenes:
 *
 *   user-stories-motivation.js   intro, why
 *   user-stories-anatomy.js      role, goal, criteria
 *   user-stories-invest.js       invest, independent, negotiable, valuable
 *   user-stories-ready.js        estimable, small, testable
 *   user-stories-guidelines.js   guidelines, summary
 *
 * The teaching rule for the pictures: show the mechanism the cue names on
 * Reunite, the campus lost-and-found app, and write every state as a word as
 * well as a color. One story, the alert for a lost item, runs through the
 * lesson: it is written line by line, scoped by its acceptance criteria, and
 * comes back when a letter of INVEST needs it. Stamps never shake the stage,
 * and nothing large changes brightness quickly (WCAG 2.3.1). Layout: the
 * 960x540 stage; the player draws captions outside the picture.
 */
(function () {
  'use strict';

  // Each picture's heading: what its scene teaches, with the icon that
  // stands for it wherever it appears.
  const TOPICS = {
    intro: { kind: 'Motivation', name: 'The wrong feature', iconName: 'search' },
    why: { kind: 'Motivation', name: 'Why user stories', iconName: 'card' },
    role: { kind: 'Story part', name: 'As a: the role', iconName: 'user' },
    goal: { kind: 'Story part', name: 'I want, so that', iconName: 'flag' },
    criteria: { kind: 'Story part', name: 'Acceptance criteria', iconName: 'list' },
    invest: { kind: 'INVEST', name: 'Six criteria', iconName: 'question' },
    independent: { kind: 'INVEST', name: 'Independent', iconName: 'loop' },
    negotiable: { kind: 'INVEST', name: 'Negotiable', iconName: 'chat' },
    valuable: { kind: 'INVEST', name: 'Valuable', iconName: 'sparkle' },
    estimable: { kind: 'INVEST', name: 'Estimable', iconName: 'timer' },
    small: { kind: 'INVEST', name: 'Small', iconName: 'scissors' },
    testable: { kind: 'INVEST', name: 'Testable', iconName: 'check' },
    guidelines: { kind: 'INVEST', name: 'Guidelines, not laws', iconName: 'eye' },
    summary: { kind: 'Recap', name: 'User stories', iconName: 'check' },
  };

  /** The stage's line id for each cue ('scene/cue' to 'scene-n'), from the storyboard. */
  function lineIds() {
    const story = JSON.parse(document.getElementById('narration-storyboard').textContent);
    const ids = {};
    story.scenes.forEach((scene) => scene.cues.forEach((cue, i) => { ids[`${scene.id}/${cue.id}`] = `${scene.id}-${i + 1}`; }));
    return ids;
  }

  window.SongChoreographies = window.SongChoreographies || {};
  window.SongChoreographies.user_stories = function choreograph({ song, kit, layers }) {
    const wall = window.WallKit;
    const { content } = layers;
    const ids = lineIds();
    const line = (cue) => {
      if (!ids[cue]) throw new Error(`Unknown cue ${cue}`);
      return ids[cue];
    };
    const begin = (cue) => song.line(line(cue)).start;
    const end = (cue) => song.line(line(cue)).end;
    const at = (cue, word) => song.mark(line(cue), word);

    /**
     * One picture from the start of cue `from` to the end of cue `to`, headed
     * by its scene's topic. Returns the picture's body; draw every piece in it.
     */
    function picture(from, to = from) {
      const node = kit.scene(content, begin(from), end(to), { exit: 'fade' });
      wall.topicTag(node, { ...TOPICS[from.split('/')[0]], at: begin(from) + 0.15 });
      return wall.body(node);
    }
    const sticker = (parent, text, options) => kit.sticker(parent, text, { rotate: -3, ...options });
    const stamp = (parent, text, options) => kit.stamp(parent, text, { shake: false, from: 1.8, ...options });
    /** A large heading in the top-left corner of a picture. */
    function heading(parent, text, { x = 40, y = 20, w, at: when, until }) {
      const node = wall.label(parent, { x, y, w, text, at: when, until });
      node.classList.add('sk-text-xl');
      return node;
    }

    const stage = {
      song, kit, layers, wall,
      story: window.StoryKit,
      us: window.UserStoriesKit,
      art: window.UserStoriesArt,
      begin, end, at, picture, sticker, stamp, heading,
    };
    const scenes = window.UserStoriesScenes || {};
    for (const part of ['motivation', 'anatomy', 'invest', 'ready', 'guidelines']) {
      if (scenes[part]) scenes[part](stage);
    }
  };
})();
