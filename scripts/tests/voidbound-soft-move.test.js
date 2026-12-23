const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let arrived, stroke, followed;
before(async () => ({ arrived, stroke, followed } = await import('../../js/face-engine/soft-move.mjs')));

const range = (from,to,step) =>
  Array.from({length:Math.round((to-from)/step)+1},(_,i)=>from+i*step);
const near = (value,wanted,tolerance,what) =>
  assert.ok(Math.abs(value-wanted)<=tolerance,`${what}: ${value} instead of ${wanted}`);
const largest = values => Math.max(...values.map(Math.abs));

// The first and second derivative of a movement, one value per step.
const speeds = (move,times,step) => times.map(t=>(move(t+step/2)-move(t-step/2))/step);
const accelerations = (move,times,step) =>
  times.map(t=>(move(t+step)-2*move(t)+move(t-step))/step**2);

test('a step starts softly, is fastest early and eases into the end', () => {
  assert.equal(arrived(-1),0);
  assert.equal(arrived(0),0);
  assert.ok(arrived(10)>.989 && arrived(10)<1,'after ten time constants '+arrived(10));

  const step=.01, times=range(0,14,step);
  const speed=speeds(arrived,times,step);
  const fastest=Math.max(...speed);
  near(times[speed.indexOf(fastest)],3,.05,'fastest after');
  near(fastest,.224,.002,'peak speed');
  assert.ok(Math.min(...speed)>=0,'never goes back');

  const force=accelerations(arrived,times,step);
  assert.ok(Math.abs(force[0])<.01*largest(force),'no jump in acceleration: '+force[0]);
});

test('a stroke of any allowed length is as high as asked and never hard', () => {
  const step=.001;
  for (const rise of [.055,.07,.085,.1]) for (const ratio of [1.7,2,2.3,2.6]) {
    const fall=ratio*rise, name=`rise ${rise}, fall ${fall.toFixed(3)}`;
    const move=u=>stroke(u,rise,fall);
    const times=range(-6*rise-.1,14*fall,step);
    const heights=times.map(move);
    const height=Math.max(...heights), deepest=times[heights.indexOf(height)];
    assert.ok(height>=1 && height<=1.07,`${name}: height ${height}`);
    assert.ok(deepest>=.04 && deepest<=.18,`${name}: deepest at ${deepest}`);
    assert.equal(heights[0],0,name+': at rest before');
    near(heights.at(-1),0,.001,name+': at rest after');
    const speed=largest(speeds(move,times,step));
    assert.ok(speed>=2.6*.9 && speed<=4.7*1.1,`${name}: speed ${speed}`);
    const force=largest(accelerations(move,times,step));
    assert.ok(force>=15*.9 && force<=50*1.1,`${name}: acceleration ${force}`);
  }
});

test('a changing command is followed as softly as a single step', () => {
  const pace=.1;
  const constant=followed(()=>({ yaw:2, pitch:-1 }),5,pace);
  near(constant.yaw,2,1e-9,'yaw of a constant');
  near(constant.pitch,-1,1e-9,'pitch of a constant');

  const command=t=>({ yaw:t<0 ? 0 : 1 });
  const answers=range(-.1,1,.01).map(t=>followed(command,t,pace).yaw);
  assert.equal(answers[0],0);
  near(answers.at(-1),1,1e-9,'the step arrives');
  assert.ok(answers.every((yaw,i)=>!i || yaw>=answers[i-1]),'never goes back');
  // Ten samples stand for the lag, so the answer rises in tenths.
  for (const x of [1,2,3,4,5,6,8]) near(followed(command,x*pace,pace).yaw,arrived(x),.06,x+' time constants on');
});
