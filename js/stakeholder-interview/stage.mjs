import { createPortrait } from './portrait.mjs';
import { bindSpeechSpeed, recordingUrl } from './speech-media.mjs';
import { createSpeechPlayback } from './speech-playback.mjs';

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
export function createInterviewStage(root, media) {
  const part = name => root.querySelector(`[data-stage-${name}]`);
  const audio = part('audio');
  const play = part('play');
  const replay = part('replay');
  const notice = part('status');
  const questionLine = part('student-line');
  const responseLine = part('reply-line');
  const byline = part('byline');
  const settings = new Map(Array.from(root.querySelectorAll('template[data-setting-for]'), template => [template.dataset.settingFor, template]));
  let currentSetting;
  function updateBylineFocus() {
    if (byline.scrollHeight > byline.clientHeight || byline.scrollWidth > byline.clientWidth) byline.tabIndex = 0;
    else byline.removeAttribute('tabindex');
  }
  const bylineSize = new ResizeObserver(updateBylineFocus);
  bylineSize.observe(byline);
  const portrait = createPortrait(part('portrait'), audio);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  bindSpeechSpeed(root, audio, listeners.signal);
  let replySource;
  let questionId;

  function reflectPlayback(state) {
    const noun = state.dialogue ? 'dialogue' : 'reply';
    play.textContent = action[state.phase];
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
    portrait.express(state.speaker === 'stakeholder' || ['idle','failed'].includes(state.phase) || (state.phase === 'ended' && state.missing.includes('stakeholder')));
    if (speaking === 'stakeholder') portrait.start();
    else if (state.speaker === 'stakeholder' && ['paused', 'loading'].includes(state.phase)) portrait.pause();
    else portrait.rest();
    const message = audioNotice(state);
    if (notice.textContent !== message) notice.textContent = message;
  }
  const playback = createSpeechPlayback(audio, reflectPlayback);

  function selectDialogue(student, id, autoplay) {
    questionId = id;
    part('question').textContent = student?.label ?? '';
    questionLine.hidden = !student;
    part('transcript').scrollTop = 0;
    const cues = [];
    if (student) cues.push({ speaker: 'student', src: recordingUrl(media, `student/${student.voice}/${id}`) });
    cues.push({ speaker: 'stakeholder', src: replySource });
    playback.select(cues);
    if (autoplay && cues.some(cue => cue.src)) playback.replay();
  }

  function show(stakeholder, turnId, text, { play: autoplay = false, student, gesture, emotion } = {}) {
    const setting = settings.get(stakeholder.id) ?? settings.get('');
    if (setting !== currentSetting) {
      part('setting').replaceChildren(setting.content.cloneNode(true));
      currentSetting = setting;
    }
    replySource = recordingUrl(media, `${stakeholder.id}/${turnId}`);
    part('name').textContent = stakeholder.name;
    part('role').textContent = stakeholder.role;
    updateBylineFocus();
    part('caption').textContent = text;
    portrait.show(stakeholder, text, gesture, emotion);
    selectDialogue(student, turnId, autoplay);
  }

  function repeatReply(voice, label, autoplay = false) {
    if (replySource !== undefined) selectDialogue({ voice, label }, 'repeat', autoplay);
  }

  function setStudentVoice(voice) {
    playback.changeStudentSource(recordingUrl(media, `student/${voice}/${questionId}`));
  }

  play.addEventListener('click', playback.toggle, options);
  replay.addEventListener('click', playback.replay, options);
  window.addEventListener('pagehide', playback.stop, options);

  function destroy() {
    listeners.abort();
    bylineSize.disconnect();
    playback.destroy();
    portrait.destroy();
  }
  return { show, repeatReply, setStudentVoice, setAmbientMotion: portrait.setAmbientMotion, stop: playback.stop, destroy };
}
