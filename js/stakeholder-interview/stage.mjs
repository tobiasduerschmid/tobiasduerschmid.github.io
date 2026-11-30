import { createPortrait } from './portrait.mjs';
import { bindSpeechSpeed, exchangeRecordings, speechCue } from './speech-media.mjs';
import { createSpeechPlayback } from './speech-playback.mjs';
import { createSentenceHighlight } from './sentence-highlight.mjs';
import { createStageSettings } from './stage-settings.mjs';

const action = { idle: 'Play', loading: 'Pause', playing: 'Pause', paused: 'Resume', ended: 'Play', failed: 'Play' };

function audioNotice({ available, dialogue, missing, failed }) {
  if (!missing.length) return '';
  if (!available) return dialogue ? 'This conversation is available as text.' : 'This reply is available as text.';
  if (!dialogue || missing.length === 2) return 'Audio could not play. You can read the transcript or try again.';
  const line = missing[0] === 'student' ? 'your question' : 'the stakeholder’s reply';
  return failed ? `Audio could not play for ${line}. Both lines are in the transcript.`
    : `The recording for ${line} is unavailable. Both lines are in the transcript.`;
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
  const question = part('question');
  const responseLine = part('reply-line');
  const transcript = part('transcript');
  const fullReply = part('full-reply');
  const sound = root.querySelector('[data-sound]');
  const subtitles = part('subtitles');
  const subtitleSpeaker = part('subtitle-speaker');
  const subtitleText = part('subtitle-text');
  const byline = part('byline');
  const settings = createStageSettings(part('setting'), root.querySelectorAll('template[data-setting-for]'));
  function updateBylineFocus() {
    if (byline.scrollHeight > byline.clientHeight || byline.scrollWidth > byline.clientWidth) byline.tabIndex = 0;
    else byline.removeAttribute('tabindex');
  }
  const bylineSize = new ResizeObserver(updateBylineFocus);
  bylineSize.observe(byline);
  const portrait = createPortrait(part('portrait'), audio);
  let pendingScene;
  let visibleScene;
  let playbackState;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const captions = createSentenceHighlight(audio, listeners.signal, {transcript, onSentence(speaker, text) {
    subtitles.hidden = !text;
    subtitleSpeaker.textContent = text ? (speaker === 'student' ? 'You' : part('name').textContent) + ':' : '';
    subtitleText.textContent = text;
    subtitles.scrollTop = 0;
  }});
  bindSpeechSpeed(root, audio, listeners.signal);
  let stakeholderId;
  let replyId;
  let questionId;
  let playbackNotice = '';
  let seekNotice = '';
  let needsWrittenReply = false;

  function updateReadingMode(state) {
    const needsText = !sound.checked || state.missing.length > 0;
    if (needsText && !needsWrittenReply) fullReply.open = true;
    needsWrittenReply = needsText;
  }

  function renderNotice() {
    const loading = pendingScene ? 'Loading the scene for ' + pendingScene.person.name + '…' : '';
    const message = [loading, seekNotice, playbackNotice].filter(Boolean).join(' ');
    if (notice.textContent !== message) notice.textContent = message;
  }

  function setSeekNotice(message) {
    seekNotice = message;
    renderNotice();
  }

  function reflectPlayback(state) {
    captions.reflect(pendingScene ? {phase:'idle'} : state);
    updateReadingMode(state);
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
    playbackState = state;
    if (!pendingScene) updatePortrait(state);
    playbackNotice = audioNotice(state);
    renderNotice();
    if (state.phase === 'ended') ended();
  }
  const playback = createSpeechPlayback(audio, reflectPlayback);

  function updatePortrait(state) {
    portrait.express(state.speaker === 'stakeholder' || ['idle','failed'].includes(state.phase) || (state.phase === 'ended' && state.missing.includes('stakeholder')));
    if (state.speaker !== 'stakeholder') portrait.rest();
    else if (state.phase === 'playing') portrait.start();
    else if (['paused', 'loading'].includes(state.phase)) portrait.pause();
    else portrait.rest();
  }

  function selectDialogue(student, id, text) {
    questionId = id;
    questionLine.hidden = !student;
    const cues = exchangeRecordings(media, stakeholderId, replyId, student ? {...student, id} : null);
    captions.setText('student', question, student?.label ?? '', student ? cues[0].timings : undefined);
    captions.setText('stakeholder', part('caption'), text, cues.at(-1).timings);
    transcript.scrollTop = 0;
    playback.select(cues);
  }

  function prepare(person, priority) {
    return Promise.all([settings.prepare(person, priority), portrait.prepare(person.face)]);
  }

  function preload(people, first) {
    for (const person of people) void prepare(person, person.id === first ? 'auto' : 'low');
  }

  function show(person, turnId, text, { play: autoplay = false, student, gesture, emotion } = {}) {
    const ready = visibleScene?.person === person
      ? visibleScene
      : {person, nodes:settings.ready(person), look:portrait.ready(person.face)};
    const request = {person, autoplay};
    pendingScene = ready.nodes && ready.look ? undefined : request;
    if (pendingScene) portrait.rest();
    stakeholderId = person.id;
    replyId = turnId;
    selectDialogue(student, student?.id ?? turnId, text);

    function present(nodes, look) {
      pendingScene = undefined;
      visibleScene = {person, nodes, look};
      const changed = settings.show(nodes);
      portrait.show(person, text, gesture, emotion, look);
      part('name').textContent = person.name;
      part('role').textContent = person.role;
      captions.reflect(playbackState);
      updateBylineFocus();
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
    captions.setText(cue.speaker, question, question.textContent, cue.timings);
    playback.changeStudentSource(cue.src);
  }

  play.addEventListener('click', playback.toggle, options);
  replay.addEventListener('click', playback.replay, options);
  sound.addEventListener('change', () => updateReadingMode(playbackState), options);
  window.addEventListener('pagehide', stop, options);

  function stop() {
    if (pendingScene) pendingScene.autoplay = false;
    playback.stop();
  }

  function destroy() {
    pendingScene = undefined;
    listeners.abort();
    bylineSize.disconnect();
    playback.destroy();
    portrait.destroy();
  }
  return { show, preload, setStudentVoice, setAmbientMotion: portrait.setAmbientMotion, stop,
    position:playback.position, seek:playback.seek, setSeekNotice, destroy };
}
