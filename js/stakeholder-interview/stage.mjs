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

/** Present a stakeholder intro or a complete, individually voiced exchange. */
export function createInterviewStage(root, media, ended, sceneChanged) {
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
  const portrait = createPortrait(part('portrait'), audio);
  let pendingScene;
  let visibleScene;
  let playbackState;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const captions = createStageCaptions(root, audio, listeners.signal, portrait.read);
  bindSpeechSpeed(root, audio, listeners.signal);
  let stakeholderId;
  let replyId;
  let questionId;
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
    play.disabled = !state.available;
    replay.disabled = !state.available || state.phase === 'idle';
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
    // The face acts the reply while it is heard, and while it is read without sound. It listens to the
    // student's question, and settles back to listening once a spoken reply is over.
    const acting = state.speaker === 'stakeholder' || ['idle', 'failed'].includes(state.phase)
      || (state.phase === 'ended' && state.missing.includes('stakeholder'));
    portrait.express(acting, { settle: state.phase === 'ended' });
    if (state.speaker !== 'stakeholder') portrait.rest();
    else if (state.phase === 'playing') portrait.start();
    else if (['paused', 'loading'].includes(state.phase)) portrait.pause();
    else portrait.rest();
  }

  function selectDialogue(person, student, id, text) {
    questionId = id;
    const cues = exchangeRecordings(media, stakeholderId, replyId, student ? {...student, id} : null);
    captions.select(person.name, student?.label ?? '', text, cues);
    playback.select(cues);
  }

  function prepare(person, priority) {
    return Promise.all([settings.prepare(person, priority), portrait.prepare(person.face)]);
  }

  function preload(people, first) {
    for (const person of people) void prepare(person, person.id === first ? 'auto' : 'low');
  }

  function show(person, turnId, text, { play: autoplay = false, student, gesture, emotion, delivery, phrasing } = {}) {
    // The face follows the same directions as the voice, on the clock of this reply's recording.
    const recording = media.clips?.[person.id + '/' + turnId];
    const expression = { cues: expressionCues(text, { emotion, delivery, phrasing }),
      marks: media.words?.[recording] ?? [], sentences: media.sentences?.[recording] ?? [] };
    const ready = visibleScene?.person === person
      ? visibleScene
      : {person, nodes:settings.ready(person), look:portrait.ready(person.face)};
    const request = {person, autoplay};
    pendingScene = ready.nodes && ready.look ? undefined : request;
    if (pendingScene) portrait.rest();
    stakeholderId = person.id;
    replyId = turnId;
    selectDialogue(person, student, student?.id ?? turnId, text);

    function present(nodes, look) {
      pendingScene = undefined;
      visibleScene = {person, nodes, look};
      const changed = settings.show(nodes);
      portrait.show(person, text, gesture, emotion, look, expression);
      part('name').textContent = person.name;
      part('role').textContent = person.role;
      captions.reflect(playbackState, true);
      if (request.focusReading && document.activeElement === cc) captions.focusReading();
      fitBadges();
      if (changed) sceneChanged();
      updatePortrait(playbackState);
      renderNotice();
      if (request.autoplay && playbackState.phase === 'idle' && playbackState.available) playback.replay();
    }
    if (!pendingScene) present(ready.nodes, ready.look);
    else void prepare(person, 'auto').then(([nodes, look]) => {
      if (pendingScene === request) present(nodes, look);
    });
  }

  function setStudentVoice(voice) {
    if (!questionId) return;
    const cue = speechCue(media, `student/${voice}/${questionId}`, 'student');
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
    portrait.destroy();
  }
  return { show, preload, setStudentVoice, setAmbientMotion: portrait.setAmbientMotion, stop, focusExchange,
    position:playback.position, seek:playback.seek, setSeekNotice, destroy };
}
