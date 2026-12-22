/**
 * The judge of an alarm a student sets on a panel: which failure the test causes, what the alarm counts ticks from,
 * and after how many ticks it rings. The setting becomes the scenario card's stimulus and response measure, as the
 * products keep them (`{ choice, correct, tries }`, with the card's own choice ids), and the panel's table says why
 * a wrong setting is refused. Pure: no document, no products written.
 *
 * `panel` is the exercise's alarm table (Dead Air's `alarmPanel`, exercises/dead-air-panels.mjs): two rows of
 * options, each option naming the card choice it stands for and, when wrong, its refusal; the ticks with their
 * refusals; the limit; the armed and unset texts. `card` is the exercise's scenario card, whose choices say which
 * setting is right.
 */

const correctChoice = (question, choiceId) => question.choices.find(choice => choice.id === choiceId)?.correct === true;

// A row changed when its setting differs from the last arming; after a reload only the saved answer is known.
function changed(row, now, setting, previous) {
  if (!previous?.[row.product]) return true;
  if (previous.setting) {
    const same = row.id === 'count'
      ? previous.setting.count === setting.count && previous.setting.ticks === setting.ticks
      : previous.setting[row.id] === setting[row.id];
    return !same;
  }
  const saved = previous[row.product];
  return saved.choice !== now.choice || saved.correct !== now.correct;
}

function answerOf(row, now, setting, previous) {
  if (!changed(row, now, setting, previous)) return previous[row.product];
  return { ...now, tries: (previous?.[row.product]?.tries ?? 0) + 1 };
}

/**
 * `setting = { test, count, ticks }` with the panel's option ids (null while a row is unset); `previous =
 * { setting?, stimulus?, measure? }` from the last arming or the saved products. Returns `{ stimulus, measure,
 * refusal, refusedRow, armed }`: both answers null when a row is unset, `refusal` the text for the first wrong row
 * ('test', 'count' or 'ticks') and `armed` the armed text when the whole setting is right.
 */
export function judgeAlarm(setting, { panel, card }, previous = null) {
  const unset = panel.rows.find(row => !setting[row.id]);
  if (unset) return { stimulus: null, measure: null, refusal: panel.unset(unset.legend), refusedRow: unset.id, armed: null };

  const [testRow, countRow] = panel.rows;
  const test = testRow.options.find(option => option.id === setting.test);
  const count = countRow.options.find(option => option.id === setting.count);
  const counts = count.counts !== false;
  const limit = panel.limitTicks;
  const ticksRight = !counts || setting.ticks === limit;

  const stimulusNow = { choice: test.choice, correct: correctChoice(card.stimulus, test.choice) };
  const measureNow = { choice: count.choice, correct: correctChoice(card.measure, count.choice) && ticksRight };
  const stimulus = answerOf(testRow, stimulusNow, setting, previous);
  const measure = answerOf(countRow, measureNow, setting, previous);

  let refusal = null;
  let refusedRow = null;
  if (!stimulusNow.correct) [refusal, refusedRow] = [test.refused, testRow.id];
  else if (!correctChoice(card.measure, count.choice)) [refusal, refusedRow] = [count.refused, countRow.id];
  else if (!ticksRight) {
    refusal = setting.ticks > limit ? panel.ticks.tooLate(setting.ticks, limit) : panel.ticks.tooEarly(setting.ticks, limit);
    refusedRow = 'ticks';
  }
  return { stimulus, measure, refusal, refusedRow, armed: refusal ? null : panel.armed };
}
