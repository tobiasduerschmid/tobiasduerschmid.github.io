import { expressionCues } from './expression-cues.mjs';
import { createPortrait } from './portrait.mjs';
import { bindSpeechSpeed, exchangeRecordings, speechCue } from './speech-media.mjs';
import { createSpeechPlayback } from './speech-playback.mjs';
import { createStageCaptions } from './stage-captions.mjs';
import { createStageSettings } from './stage-settings.mjs';

const action = { idle: 'Play', loading: 'Pause', playing: 'Pause', paused: 'Resume', ended: 'Play', failed: 'Play' };

function audioNotice({ available, dialogue, missing, failed }) {
  if (!missing.length) return '';
  if (!available) return dialogue ? 'This conversation is available as text.' : 'This reply is available as text.';
  if (!dialogue || missing.length === 2) return 'Audio could not play. Use closed captions to read the exchange, or try again.';
  const line = missing[0] === 'student' ? 'your question' : 'the stakeholder’s reply';
  return failed ? `Audio could not play for ${line}. Both lines are available in closed captions.`
    : `The recording for ${line} is unavailable. Both lines are available in closed captions.`;
}

/**
 * Present a stakeholder intro or a complete, individually voiced exchange.
 * `actors` gives the figure each stakeholder is played by (cast.mjs).
 */
export function createInterviewStage(root, media, ended, sceneChanged, actors) {
  const part = name => root.querySelector(`[data-stage-${name}]`);
  const audio = part('audio');
  const play = part('play');
  const playLabel = part('play-label');
  const playIcon = part('play-icon');
  const replay = part('replay');
  const notice = part('status');
  const questionLine = part('student-line');
  const responseLine = part('reply-line');
  const cc = part('cc');
  const byline = part('byline');
  const settings = createStageSettings(part('setting'), root.querySelectorAll('template[data-setting-for]'));
  function updateBylineFocus() {
    if (byline.scrollHeight > byline.clientHeight || byline.scrollWidth > byline.clientWidth) byline.tabIndex = 0;
    else byline.removeAttribute('tabindex');
  }
  // Balanced lines can be much shorter than the half-screen collision limit.
  // Fit each badge to its painted words, including the location icon and padding.
  function fitBadges() {
    for (const badge of [root.querySelector('.interview-stage__location'), byline]) {
      if (!badge) continue;
      badge.style.removeProperty('inline-size');
      if (!window.matchMedia('(max-width: 41em)').matches) continue;
      const box = badge.getBoundingClientRect();
      if (!box.width) continue;
      const range = document.createRange();
      const text = document.createTreeWalker(badge, NodeFilter.SHOW_TEXT);
      let right = box.left;
      while (text.nextNode()) {
        if (!text.currentNode.textContent.trim()) continue;
        range.selectNodeContents(text.currentNode);
        for (const rect of range.getClientRects()) right = Math.max(right, rect.right);
      }
      const style = getComputedStyle(badge);
      const width = Math.ceil(right - box.left + parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth));
      if (width > 0 && width < box.width - 1) badge.style.inlineSize = width + 'px';
    }
    updateBylineFocus();
  }
  const sceneSize = new ResizeObserver(fitBadges);
  sceneSize.observe(root.querySelector('.interview-stage__scene'));
  const bylineSize = new ResizeObserver(updateBylineFocus);
  bylineSize.observe(byline);
  // Stills follow the same stage, dialogue and transport without mounting the animated actor.
  const picture = part('portrait');
  const portrait = picture && createPortrait(picture, audio);
  // The scene's light leaves a rim on the figure's edge. A painted close-up carries its own.
  function lightPicture({material, lighting}) {
    picture.toggleAttribute('data-painted', Boolean(material));
    const rim = lighting?.rim;
    for (const [name, value] of [['--rim-x', rim && rim.offset + 'px'], ['--scene-rim', rim?.color]]) {
      if (value) picture.style.setProperty(name, value);
      else picture.style.removeProperty(name);
    }
  }
  let pendingScene;
  let visibleScene;
  let playbackState;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const captions = createStageCaptions(root, audio, listeners.signal, portrait?.read);
  bindSpeechSpeed(root, audio, listeners.signal, media.dialogueSpeed);
  let questionId;
  let questionAt;
  let playbackNotice = '';
  let seekNotice = '';
  let seekNoticeOnlyForReaders = false;

  function renderNotice() {
    const loading = pendingScene ? 'Loading the scene for ' + pendingScene.person.name + '…' : '';
    const otherNotice = [loading, playbackNotice].filter(Boolean).join(' ');
    const message = (seekNoticeOnlyForReaders && otherNotice) ? otherNotice : [seekNotice, otherNotice].filter(Boolean).join(' ');
    notice.classList.toggle('sr-only', seekNoticeOnlyForReaders && !otherNotice);
    if (notice.textContent !== message) notice.textContent = message;
  }

  function setSeekNotice(message, {announceOnly = false} = {}) {
    seekNotice = message;
    seekNoticeOnlyForReaders = announceOnly;
    renderNotice();
  }

  function reflectPlayback(state) {
    playbackState = state;
    captions.reflect(state, Boolean(visibleScene && !pendingScene));
    const noun = state.dialogue ? 'dialogue' : 'reply';
    playLabel.textContent = action[state.phase];
    playIcon.classList.toggle('fa-play', action[state.phase] !== 'Pause');
    playIcon.classList.toggle('fa-pause', action[state.phase] === 'Pause');
    play.setAttribute('aria-label', action[state.phase] + ' ' + noun);
    replay.setAttribute('aria-label', 'Replay ' + noun);
    play.disabled = Boolean(pendingScene) || !state.available;
    replay.disabled = play.disabled || state.phase === 'idle';
    const speaking = state.phase === 'playing' ? state.speaker : null;
    if (speaking) root.dataset.speaking = speaking;
    else delete root.dataset.speaking;
    for (const [speaker, line] of [['student', questionLine], ['stakeholder', responseLine]]) {
      if (speaker === speaking) line.setAttribute('aria-current', 'true');
      else line.removeAttribute('aria-current');
    }
    if (!pendingScene) updatePortrait(state);
    playbackNotice = audioNotice(state);
    renderNotice();
    if (state.phase === 'ended') ended();
  }
  const playback = createSpeechPlayback(audio, reflectPlayback);

  function updatePortrait(state) {
    if (!portrait) return;
    // The face acts the reply while it is heard, and while it is read without sound. It listens to the
    // student's question, and settles back to listening once a spoken reply is over.
    const acting = state.speaker === 'stakeholder' || ['idle', 'failed'].includes(state.phase)
      || (state.phase === 'ended' && state.missing.includes('stakeholder'));
    portrait.express(acting, { settle: state.phase === 'ended' });
    if (['paused', 'loading'].includes(state.phase)) portrait.pause();
    else if (state.speaker !== 'stakeholder') portrait.rest(state.speaker === 'student' && state.phase === 'playing', questionAt);
    else if (state.phase === 'playing') portrait.start();
    else portrait.rest();
  }

  function selectDialogue(person, turnId, student, text) {
    questionId = student?.id ?? turnId;
    const cues = exchangeRecordings(media, person.id, turnId, student ? {...student, id:questionId} : null);
    questionAt = cues.find(cue => cue.speaker === 'student')?.timings?.at(-1)?.[1];
    captions.select(person.name, student?.label ?? '', text, cues);
    playback.select(cues);
  }

  function prepare(person, priority) {
    return Promise.all([settings.prepare(person, priority), portrait?.prepare(actors.get(person), priority)]);
  }

  function preload(people, first) {
    for (const person of people) void prepare(person, person.id === first ? 'auto' : 'low');
  }

  function show(person, turnId, text, { play: autoplay = false, student, gesture, counts, emotion, delivery, phrasing, expressions } = {}) {
    // The face follows the same directions as the voice, on the clock of this reply's recording.
    const recording = media.clips?.[person.id + '/' + turnId];
    const expression = { counts, cues: expressionCues(text, { emotion, delivery, phrasing, expressions }),
      rhythm: media.rhythm?.[recording],
      marks: media.words?.[recording] ?? [], sentences: media.sentences?.[recording] ?? [] };
    const ready = visibleScene?.person === person
      ? visibleScene
      : {person, nodes:settings.ready(person), look:portrait?.ready(actors.get(person))};
    const request = {person, autoplay, student};
    pendingScene = ready.nodes && (!portrait || ready.look) ? undefined : request;

    function present(nodes, look) {
      pendingScene = undefined;
      visibleScene = {person, nodes, look};
      const changed = settings.show(nodes);
      if (portrait) {
        const actor = actors.get(person);
        lightPicture(actor);
        portrait.show(actor, text, gesture, emotion, look, expression);
      } else root.dataset.person = person.id;
      part('name').textContent = person.name;
      part('role').textContent = person.role;
      selectDialogue(person, turnId, request.student, text);
      if (request.focusReading && document.activeElement === cc) focusExchange(request.autoplay);
      fitBadges();
      if (changed) sceneChanged();
      if (request.autoplay && playbackState.available) playback.replay();
    }
    if (!pendingScene) return present(ready.nodes, ready.look);
    // Keep the transcript with its speaker. On first load it can be read before any face appears.
    portrait?.rest();
    if (visibleScene) playback.stop();
    else selectDialogue(person, turnId, student, text);
    return prepare(person, 'auto').then(([nodes, look]) => {
      if (pendingScene === request) present(nodes, look);
    });
  }

  function setStudentVoice(voice) {
    if (pendingScene) {
      if (pendingScene.student) pendingScene.student = {...pendingScene.student, voice};
      return;
    }
    if (!questionId) return;
    const cue = speechCue(media, `student/${voice}/${questionId}`, 'student');
    questionAt = cue.timings?.at(-1)?.[1];
    captions.retimeQuestion(cue.timings);
    playback.changeStudentSource(cue.src);
  }

  function focusExchange(playRequested) {
    if (playRequested && !play.disabled) play.focus();
    else if (!captions.focusReading()) {
      cc.focus();
      if (pendingScene) pendingScene.focusReading = true;
    }
  }

  play.addEventListener('click', playback.toggle, options);
  replay.addEventListener('click', () => playback.replay({pressed:true}), options);
  function samplePaused() {
    if (pendingScene || playbackState.phase !== 'paused' || audio.seeking || !audio.paused) return;
    portrait?.seekPaused(playbackState.speaker === 'student', questionAt);
  }
  // A jump to the beginning of another recording can load at zero
  // without a separate seek event.
  audio.addEventListener('loadedmetadata', samplePaused, options);
  audio.addEventListener('seeked', samplePaused, options);
  window.addEventListener('pagehide', stop, options);

  function stop() {
    if (pendingScene) pendingScene.autoplay = false;
    playback.stop();
  }

  function destroy() {
    pendingScene = undefined;
    listeners.abort();
    sceneSize.disconnect();
    bylineSize.disconnect();
    playback.destroy();
    portrait?.destroy();
  }
  return { show, preload, setStudentVoice, setAmbientMotion: portrait?.setAmbientMotion, stop, focusExchange,
    get loading() { return Boolean(pendingScene); },
    position:playback.position, seek:playback.seek, setSeekNotice, destroy };
}
