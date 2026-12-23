import { spaceTelescope } from './space-telescope-shape.mjs';
import { telescopeStudio } from './space-telescope-studio.mjs';

// The pictures behind Sophia's telescope photograph take a while to make.
// They are made step by step while the newspapers are still on screen.
// What they show never depends on how they were scheduled.

// Two pictures further apart than this are a jump to another moment.
const cut=.25;
// Nobody watches a moving picture while the film waits.
const stepsPerWait=4;
// After so many milliseconds a jump shows the photograph without the
// instrument, which then appears as it does in a running film.
const patience=8000;

const appear=t=>t*t*(3-2*t);

/**
 * `pictures` draws the parts that do not need the model:
 * `skies(textures)` yields between its steps, `assemble(textures)` makes the
 * finished print, `rehearse(textures)` draws the flight once.
 * `loadModel(signal)` answers with the mesh, or with nothing if there is no worker.
 */
export function photoLab(gl,compile,{compact,loadModel,pictures}) {
  const studio=telescopeStudio(gl,compile,{compact});
  let rehearsed=false;
  let work, order, mesh, last, waiting=false, waitingSince, overdue=false;
  let atRest=Promise.resolve(), rest=()=>{};

  function orderModel() {
    order=new AbortController();
    const {signal}=order;
    void Promise.resolve(loadModel(signal)).then(model=>{
      if (!signal.aborted) mesh=model ?? spaceTelescope();
    });
  }
  function replace(textures,name,image) {
    const former=textures.get(name);
    if (former && former!==image) gl.deleteTexture(former);
    textures.set(name,image);
  }
  // The programs need a while for their first picture. Best is to take it on
  // the cover. Otherwise the shot begins with a cut, which hides that.
  function rehearse(textures) {
    if (rehearsed || !textures.has('basalt')) return;
    studio.rehearse(textures.get('basalt'));
    rehearsed=true;
  }
  // An empty sheet stands in for the instrument until its picture exists.
  function emptySheet() {
    const image=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,1,1);
    return image;
  }
  function show(textures,presence) {
    replace(textures,'spaceTelescope',studio.print(presence));
    replace(textures,'telescopePrint',pictures.assemble(textures));
  }
  function *develop(textures) {
    if (!rehearsed) {
      rehearse(textures);
      yield;
    }
    yield* pictures.skies(textures);
    replace(textures,'spaceTelescope',emptySheet());
    replace(textures,'telescopePrint',pictures.assemble(textures));
    yield;
    pictures.rehearse(textures);
    yield;
    while (!mesh) yield;
    yield* studio.prepare(mesh);
    mesh=undefined;
    while (studio.progress<1) {
      studio.expose(textures.get('basalt'));
      yield;
    }
    show(textures,1);
    studio.release();
  }
  function release() {
    order?.abort();
    studio.release();
    rest();
    work=order=mesh=last=undefined;
    waiting=overdue=false;
  }

  /**
   * Does the next step. Answers whether the photograph can be shown now.
   * `inView` says whether the picture at `story` seconds contains it.
   */
  function advance(story,inView,textures) {
    if (!work) {
      if (textures.has('telescopePrint')) return true;
      if (!order) orderModel();
      work=develop(textures);
      atRest=new Promise(resolve=>{ rest=resolve; });
    }
    const jumped=last===undefined || Math.abs(story-last)>cut;
    last=story;
    // After a jump the film can wait for the finished picture, as it waits
    // for its other images. A running film must not stop.
    if (jumped) {
      overdue=false;
      waitingSince=performance.now();
    }
    waiting=inView && (waiting || jumped);
    if (waiting && performance.now()-waitingSince>patience) {
      waiting=false;
      overdue=true;
    }
    for (let i=0;i<(waiting ? stepsPerWait : 1) && work;i++) if (work.next().done) work=undefined;
    if (!work) {
      release();
      return true;
    }
    if (waiting) return false;
    if (inView) {
      while (!textures.has('telescopePrint')) work.next();
      // Too late: the instrument appears slowly while its light builds up.
      if (studio.progress>0) show(textures,appear(studio.progress));
    }
    return true;
  }
  orderModel();
  return {
    advance, release, rehearse,
    /** Resolves once the lab has nothing to do, so that other work can take its turn. */
    settled:()=>atRest,
    /** Whether a picture is on show whose instrument is still to come. */
    overdue:()=>overdue,
  };
}
