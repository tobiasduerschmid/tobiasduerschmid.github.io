// Exercise real recordings and their media clocks on headless machines without a speaker.
async function muteTestSpeakers(page) {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    for (const clip of document.querySelectorAll('audio[data-stage-audio], audio[data-opening-audio]')) {
      clip.muted = true;
    }
  }, {once:true}));
}

// A browser that cannot draw WebGL keeps each briefing painting with its light SVG motion.
async function withoutLivingPaintings(page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return type === 'webgl2' ? null : getContext.call(this, type, options);
    };
  });
}

// Enter the dialogue through the same opening a first-time student sees.
// Returning students with saved progress already have access to the questions.
async function enterInterview(page, url, options) {
  await muteTestSpeakers(page);
  await page.goto(url, options);
  const skip = page.getByRole('button', {name:'Skip to interviews', exact:true});
  const choices = page.getByRole('group', {name:'Your next turn', exact:true});
  await skip.or(choices).first().waitFor();
  if (await skip.isVisible()) await skip.click();
  await choices.waitFor();
}

function portraitArtwork(scope) {
  return scope.getByTitle('Stakeholder portrait', {exact:true}).contentFrame();
}

// The people of an interview as the stage draws them: a stakeholder cast from a character sheet
// takes its face from that sheet.
async function interviewPeople(page, interview) {
  const {scenario, cast = {}} = await (await page.request.get(interview + 'scenario.json')).json();
  return scenario.stakeholders.map(person => ({...person, face:person.face ?? cast[person.character]?.face}));
}

module.exports = {enterInterview, interviewPeople, muteTestSpeakers, portraitArtwork, withoutLivingPaintings};
