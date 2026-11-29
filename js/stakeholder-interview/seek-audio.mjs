// Reuse seekable copies only for recordings the learner scrubs through. Some
// servers stream without byte ranges, so their media duration can be Infinity.
export function createSeekAudio() {
  const clips = new Map();
  const urls = new Set();
  const lifetime = new AbortController();

  async function prepare(src) {
    const response = await fetch(src, {signal:lifetime.signal});
    if (!response.ok) throw new Error('Audio could not be loaded');
    const url = URL.createObjectURL(await response.blob());
    urls.add(url);
    const probe = new Audio();
    try {
      const duration = await new Promise((resolve, reject) => {
        const options = {once:true, signal:lifetime.signal};
        probe.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) resolve(probe.duration);
          else reject(new Error('Unknown audio duration'));
        }, options);
        probe.addEventListener('error', () => reject(new Error('Audio could not be read')), options);
        probe.preload = 'metadata';
        probe.src = url;
      });
      return {url, duration};
    } catch (error) {
      URL.revokeObjectURL(url);
      urls.delete(url);
      throw error;
    } finally {
      probe.removeAttribute('src');
      probe.load();
    }
  }

  function clip(src) {
    if (!clips.has(src)) clips.set(src, prepare(src).catch(error => {
      clips.delete(src);
      throw error;
    }));
    return clips.get(src);
  }

  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    lifetime.abort();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    clips.clear();
  });

  return async (timeline, index, time, fromEnd) => {
    if (fromEnd) time += (await clip(timeline[index].src)).duration;
    while (true) {
      if (time < 0 && index > 0) {
        index--;
        time += (await clip(timeline[index].src)).duration;
        continue;
      }
      const entry = timeline[index];
      const {url, duration} = await clip(entry.src);
      if (time >= duration && index < timeline.length - 1) {
        time -= duration;
        index++;
      } else {
        return {entry, url, time:Math.max(0, Math.min(time, duration)), atEnd:time >= duration};
      }
    }
  };
}
