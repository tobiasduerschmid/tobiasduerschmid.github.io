/*
 * Choreography for the Quality attribute scenarios video narration (script:
 * _data/narrations/quality_attribute_scenarios.yml). The narration reaches
 * this stage as a song: each scene is a section and each cue a line, and
 * `at(cue, word)` is the estimated time the narrator says that word
 * (repeated words are word2, word3, ...). Cues are named by their stable
 * script ids ('presale/queue'), looked up in the storyboard, so reordering
 * the script never misplaces a picture.
 *
 * This file is the entry point. It builds the helpers every scene draws with
 * (`stage`, below) and calls the scenes in the script's order. The scenes
 * live in one module per part of the lesson, each registering its functions
 * on window.QualityScenarioScenes:
 *
 *   quality-scenarios-motivation.js  presale, walls
 *   quality-scenarios-parts.js       words, parts, trigger, context, outcome, whole
 *   quality-scenarios-qualities.js   faults, changes, smells
 *   quality-scenarios-practice.js    use, summary
 *
 * The teaching rule for the pictures: show the mechanism the cue names, on
 * the ticket presale. A quality attribute scenario is always the same six
 * parts in the same places and colors (ScenarioKit); a flawed requirement is
 * a slip whose flaw is underlined and named in words; the load-bearing walls
 * are a floor plan (ScenarioArt). Stamps never shake the stage, and nothing
 * large changes brightness quickly (WCAG 2.3.1). Layout: the 960x540 picture
 * body; nothing readable within 12px of an edge.
 */
(function () {
  'use strict';

  /** The heading strip of each scene: what the picture teaches, and its icon. */
  const TOPICS = {
    presale: { kind: 'Example', name: 'A ticket presale', iconName: 'cart' },
    walls: { kind: 'Idea', name: 'Load-bearing walls', iconName: 'house' },
    words: { kind: 'Problem', name: 'A quality word', iconName: 'warning' },
    parts: { kind: 'Scenario', name: 'Six parts', iconName: 'list' },
    trigger: { kind: 'Scenario', name: 'Stimulus and source', iconName: 'list' },
    context: { kind: 'Scenario', name: 'Environment and artifact', iconName: 'list' },
    outcome: { kind: 'Scenario', name: 'Response and response measure', iconName: 'list' },
    whole: { kind: 'Scenario', name: 'The whole scenario', iconName: 'check' },
    faults: { kind: 'Quality', name: 'Availability', iconName: 'shield' },
    changes: { kind: 'Quality', name: 'Modifiability', iconName: 'pencil' },
    smells: { kind: 'Pitfall', name: 'Three common flaws', iconName: 'bug' },
    use: { kind: 'In practice', name: 'Rank and test', iconName: 'target' },
    summary: { kind: 'Recap', name: 'Six questions', iconName: 'check' },
  };
  /**
   * Headings for cues whose subject differs from their scene's: the lesson's
   * opening, the part of the scenario a cue teaches, and a neutral heading
   * for a prediction, which must not name its answer.
   */
  const HEADINGS = {
    lesson: { kind: 'Lesson', name: 'How well a system works', iconName: 'target' },
    // Each part's heading asks the question that the part answers (the kit's PARTS questions).
    stimulus: { kind: 'Part', name: 'Stimulus: what arrives?', iconName: 'bolt' },
    source: { kind: 'Part', name: 'Source: who or what causes it?', iconName: 'user' },
    environment: { kind: 'Part', name: 'Environment: under which conditions?', iconName: 'cloud' },
    artifact: { kind: 'Part', name: 'Artifact: where does it apply?', iconName: 'box' },
    response: { kind: 'Part', name: 'Response: what happens?', iconName: 'forward' },
    measure: { kind: 'Part', name: 'Response measure: how well?', iconName: 'timer' },
    predict: { kind: 'Predict', name: 'What do you expect?', iconName: 'question' },
  };

  /** The scenes in the script's order, each drawn by the module that registered it. */
  const ORDER = ['presale', 'walls', 'words', 'parts', 'trigger', 'context', 'outcome', 'whole', 'faults', 'changes', 'smells', 'use', 'summary'];

  /** The stage's line id for each cue ('scene/cue' to 'scene-n'), from the storyboard. */
  function lineIds() {
    const story = JSON.parse(document.getElementById('narration-storyboard').textContent);
    const ids = {};
    story.scenes.forEach((scene) => scene.cues.forEach((cue, i) => { ids[`${scene.id}/${cue.id}`] = `${scene.id}-${i + 1}`; }));
    return ids;
  }

  window.SongChoreographies = window.SongChoreographies || {};
  window.SongChoreographies.quality_attribute_scenarios = function choreograph({ song, kit, layers }) {
    const { fx } = window.Timeline;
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
     * by its scene's topic, or by `headings` in turn (each after the first
     * from its `at`). Returns the picture's body, which every piece is drawn in.
     */
    function picture(from, to = from, headings = [TOPICS[from.split('/')[0]]]) {
      const node = kit.scene(content, begin(from), end(to), { exit: 'fade' });
      headings.forEach((heading, i) => {
        const tag = wall.topicTag(node, { ...heading, at: i === 0 ? begin(from) + 0.15 : heading.at });
        if (headings[i + 1]) fx.fadeOut(tag, headings[i + 1].at - 0.3, 0.3);
      });
      return wall.body(node);
    }
    const sticker = (parent, text, options) => kit.sticker(parent, text, { rotate: -3, ...options });
    const stamp = (parent, text, options) => kit.stamp(parent, text, { shake: false, from: 1.8, ...options });

    const stage = {
      song, kit, fx, wall, begin, end, at, picture, sticker, stamp,
      arch: window.ArchKit, uml: window.UmlKit, scenario: window.ScenarioKit, art: window.ScenarioArt,
      TOPICS, HEADINGS,
    };
    const scenes = window.QualityScenarioScenes || {};
    ORDER.forEach((id) => {
      if (!scenes[id]) throw new Error(`No scene module drew ${id}`);
      scenes[id](stage);
    });
  };
})();
