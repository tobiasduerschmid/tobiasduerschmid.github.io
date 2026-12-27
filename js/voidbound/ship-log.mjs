import { engineer, missions, stations } from './voyage.mjs';
import { exercises } from './exercise-registry.mjs';
import { currentMission, orderedDeployments, voyageEnding } from './bridge-story.mjs';
import { showPanel, closePanel, element, button } from './console.mjs';
import { stopVoice } from './sound.mjs';
import { qualitySheetTable } from './quality-sheet-view.mjs';
import { DEBRIEF, dueCheckIns } from './check-ins.mjs';
import { renderCheckIns } from './check-in-view.mjs';

function koreanName(name) {
  const label = element('span', name);
  label.lang = 'ko';
  return label;
}

export function createShipLog({ flow, library, log }) {
  const { recovered, drills } = log;
  let designTools;

  function showLog() {
    stopVoice();
    const content = logEntries();
    if (!currentMission(flow)) content.prepend(scannerDebrief(), debriefCheckIns());
    const actions = element('div', '', 'actions');
    actions.append(button('Back to bridge', closePanel, 'action'));
    content.append(actions);
    showPanel('Stargazer', currentMission(flow) ? 'Ship log' : 'Voyage debrief', content);
  }

  function refreshPaper() {
    document.querySelector('.paper').replaceChildren(logEntries(true));
  }

  // The ship log offers the Studio project once a mission is deployed, which needs the design tools.
  function loadDesignTools() {
    if (designTools) return;
    import('./design-tools.mjs').then(tools => {
      designTools ??= tools;
      refreshPaper();
    }).catch(() => {});
  }

  function recordDrill(index, summary) {
    drills.set(index, summary);
    refreshPaper();
  }

  // Leave the panel dismissible on slow connections. A late module must
  // never take focus back from a player who already closed the panel.
  async function practice(index, back, variation) {
    stopVoice();
    const label = 'Engineering drill';
    const loading = element('p', 'Loading…');
    const panel = document.querySelector('#console');
    showPanel('Stargazer', label, loading);
    const tools = await import('./drills.mjs').catch(() => null);
    if (!panel.open || !loading.isConnected) return;
    if (!tools) {
      loading.setAttribute('role', 'alert');
      loading.textContent = 'Could not load ' + label + '. Check your connection and try again.';
      loading.after(button('Retry', () => practice(index, back, variation)));
      return;
    }
    tools.openDrill(index, { back, solved: summary => recordDrill(index, summary), variation });
  }

  function logEntries(printing = false) {
    const content = element('div');
    const current = currentMission(flow);
    if (!current) {
      const final = voyageEnding(log);
      if (!printing) content.append(element('h3', final.title));
      content.append(element('p', final.dialogue), element('p', final.reunion));
    }
    const voyage = element('p', 'For years, a star twelve light-years from Earth has dimmed in groups that count the prime numbers. Crews on the Moon built the Stargazer to find out who is counting. Captain Minho Ko (');
    voyage.append(koreanName('고민호'), ') and his daughter, astrophysicist Sophia Ko (',
      koreanName('고소피아'), '), lead the expedition.');
    content.append(element('h3', 'Research vessel Stargazer'), voyage,
      element('p', 'As software architect, you test the designs that keep all 24 of us alive and check every patch Kite writes.'));
    if (current) {
      content.append(element('p', current.recap));
      // An exercise whose handbook offers a drill offers it here too; the other drills are listed below.
      const drill = flow.content().handbook.variation?.drill;
      if (!printing && Number.isInteger(drill)) content.append(button('Practice this mission', () => practice(drill, showLog)));
    }
    const decisions = orderedDeployments(log);
    appendDecisions(content, { decisions, current, printing });
    appendLessons(content);
    appendDrills(content, printing, decisions.length);
    appendRecordings(content, printing);
    return content;
  }

  function appendDecisions(content, { decisions, current, printing }) {
    content.append(element('h3', `Engineering log · ${decisions.length} of ${exercises.length}`));
    if (current) content.append(element('p', `Current task — ${current.objective} at ${stations[current.station].name}.`));
    for (const { id, title, entry } of decisions) {
      const { design, trace, verification } = entry;
      const record = element(printing ? 'section' : 'details');
      const [decision] = design.review.decisions;
      const heading = text => element(printing ? 'h5' : 'strong', text);
      record.append(element(printing ? 'h4' : 'summary', title),
        heading('Interview notes'), element('p', design.review.requirements[0].markdown),
        heading('Decision'), element('p', decision.choice),
        heading('Alternatives considered'), element('p', decision.alternatives),
        heading('Tradeoffs and risks'), element('p', decision.consequences),
        heading('Kite regression test'), element('p', verification.join('\n')),
        heading('Simulation results'), element('p', trace.join('\n')));
      if (flow.finished(id)) record.append(...exerciseDebrief(heading, id));
      content.append(record);
    }
    if (decisions.length && !printing && designTools) {
      content.append(designTools.projectDownload(decisions.map(item => item.entry), decisions.map(item => item.title)));
    }
    if (flow.voyage().sheet.length) content.append(element('h3', 'Ship’s quality sheet'), qualitySheetTable(flow.voyage().sheet));
  }

  // An exercise's plans as committed, and how many questions were right at the first try: for the student, not a grade.
  function exerciseDebrief(heading, id) {
    const { plans, firstTries, guide } = flow.debrief(id);
    const parts = [];
    if (plans.length) {
      const list = element('ol');
      list.append(...plans.map(plan => element('li', plan)));
      parts.push(heading(plans.length > 1 ? 'Your plans, in the order you committed them' : 'Your plan'), list);
    }
    if (firstTries.asked) parts.push(heading('Right at the first try'),
      element('p', `${firstTries.right} of the ${firstTries.asked} questions you answered. This count is for you, not a grade.`));
    if (guide.length) parts.push(heading('How you used Kite’s guide'), ...guide.map(line => element('p', line)));
    return parts;
  }

  function appendLessons(content) {
    if (library.completed.size) {
      content.append(element('h3', 'Ship library · Checks passed'));
      for (const lesson of library.completed) {
        const note = element('p');
        note.append(element('strong', lesson.title + ' — '), lesson.takeaway);
        content.append(note);
      }
    }
  }

  function appendDrills(content, printing, completedCount) {
    content.append(element('h3', `Engineering drills · ${drills.size} of ${missions.length}`));
    for (let index = 0; index < Math.min(missions.length, completedCount + 1); index++) {
      const row = element('p');
      if (!printing) row.append(button(missions[index].lesson + ' drill', () => practice(index, showLog)));
      else row.append(element('strong', missions[index].lesson));
      row.append(' — ' + (drills.get(index) ?? 'Available for practice'));
      content.append(row);
    }
    if (drills.size === missions.length) {
      content.append(element('p', 'Private channel · ' + engineer.name), element('p', '“Kite asked me which of us gets the next watch. I told it to take notes. You’ve earned the chair.”'));
    }
  }

  function appendRecordings(content, printing) {
    content.append(element('h3', `Lost recordings · ${recovered.size} of ${Object.keys(stations).length}`));
    if (recovered.size < Object.keys(stations).length) {
      content.append(element('p', document.querySelector('.stations').hidden
        ? 'Pin your first crew quote to open the bridge stations.'
        : 'Visit the other bridge stations to recover recordings from the Stargazer’s flight log.'));
    }
    for (const [id, station] of Object.entries(stations)) {
      const entry = element('p');
      entry.append(element(printing ? 'span' : 'strong', station.name), recovered.has(id) ? ' — ' + station.message : ' — Unrecovered');
      content.append(entry);
    }
  }

  // A short transfer problem. Students can compare their reasoning aloud without another written submission.
  function scannerDebrief() {
    const part = element('section');
    const sample = element('details');
    sample.append(element('summary', 'Compare your reasoning'),
      element('p', 'Time each scan from capture until the display shows it. Check the longest wait during the pause against 200 ms. A scan can reach the log eventually while the display waits for the log to reply.'),
      element('p', 'Try one change. The log now has its own queue. If that queue fills and the sender must wait, where could a scan get stuck?'));
    part.append(element('h3', 'Two minutes on a new case'),
      element('p', 'A warehouse scanner sends each scan to a live display and an audit log. The display must update within 200 ms. The log must keep every scan. The log pauses for two seconds.'),
      element('p', 'The developer says, “All scans were saved, so we passed.” Before opening the example, say what you would measure and how the display could still fail. Trace one scan if you get stuck.'), sample);
    return part;
  }

  // In the debrief every check of the voyage comes back once more, right or wrong (design section 12).
  function debriefCheckIns() {
    const items = dueCheckIns(flow.voyage(), DEBRIEF);
    const part = element('div', '', 'debrief-check-ins');
    if (!items.length) return part;
    renderCheckIns(part, {
      items, headingLevel: 3, intro: 'Every check of the voyage once more, whether you answered it right before or not.',
      onAnswer: (lesson, index) => flow.answerCheckIn(lesson, DEBRIEF, index),
    });
    return part;
  }

  return { showLog, refreshPaper, recordDrill, practice, loadDesignTools };
}
