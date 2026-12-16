import { MapHighlighter, parseHexColor } from './gpu.js';
import { checkSize } from './scan.js';

export function createCapture(canvas, settings, onFrame, onRate, onStop) {
  let session = null;
  let gpu;
  const active = s => s && session === s;
  function stop(reason = '') {
    const s = session;
    if (!s) return;
    session = null;
    clearInterval(s.timer);
    if (s.video.cancelVideoFrameCallback) s.video.cancelVideoFrameCallback(s.callback);
    else cancelAnimationFrame(s.callback);
    s.stream?.getTracks().forEach(track => track.stop());
    s.video.srcObject = null;
    gpu?.dispose();
    gpu = null;
    canvas.width = canvas.height = 1;
    onStop(reason);
  }

  function render(original = false) {
    if (!session?.ready) return;
    const { find, paint, tolerance, desaturate } = settings();
    gpu.render({ findColor: parseHexColor(find), paintColor: parseHexColor(paint),
      tolerance255: tolerance, original, desaturate:!original && desaturate });
  }

  async function start() {
    if (session) return;
    const video = document.createElement('video');
    video.muted = video.playsInline = true;
    const s = session = {video, paused:false, ready:false, callback:0, frames:0};
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('Screen sharing is unavailable here. Open a screenshot instead.');
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } }, audio: false
      });
      if (!active(s)) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      s.stream = stream;
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === 'ended') throw new Error('No active video track.');
      track.addEventListener('ended', () => { if (active(s)) stop(); }, { once:true });
      video.srcObject = stream;
      await video.play();
      if (!active(s)) return;
      gpu ??= new MapHighlighter(canvas);
      let due = 0, last = -1;
      s.since = performance.now();
      s.timer = setInterval(() => {
        if (!active(s) || s.paused) return;
        const now = performance.now(), elapsed = now - s.since;
        if (elapsed < Math.max(900, 1000 / settings().fps)) return;
        onRate(s.frames * 1000 / elapsed);
        s.frames = 0;
        s.since = now;
      }, 500);

      const request = () => {
        s.callback = video.requestVideoFrameCallback ?
          video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
      };
      function tick(now, metadata) {
        if (!active(s)) return;
        try {
          const stamp = metadata?.presentedFrames ?? video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.currentTime;
          const width = video.videoWidth, height = video.videoHeight;
          const interval = 1000 / settings().fps;
          if (!s.paused && width && height && stamp !== last && now >= due - 1) {
            const changed = !s.ready || width !== canvas.width || height !== canvas.height;
            if (changed) {
              checkSize(width, height);
              gpu.resize(width, height);
            }
            gpu.upload(video);
            s.ready = true;
            render();
            s.frames++;
            last = stamp;
            due = Math.max(due + interval, now + interval * .5);
            if (changed) onFrame(canvas);
          } else if (due > now + interval) due = now + interval;
          request();
        } catch (error) { stop(error.message); }
      }
      request();
    } catch (error) {
      if (active(s)) stop(error.name === 'NotAllowedError' ? 'Sharing cancelled or unavailable.' : error.message);
    }
  }

  function pause() {
    if (!session?.ready) return false;
    session.paused = !session.paused;
    session.since = performance.now();
    session.frames = 0;
    return session.paused;
  }

  function freeze() {
    if (!session?.ready) return;
    const snapshot = document.createElement('canvas');
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    const context = snapshot.getContext('2d');
    // Pause freezes the GPU texture. Read the original colours from that same frame.
    render(true);
    context.drawImage(canvas, 0, 0);
    stop();
    return snapshot;
  }
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    gpu = null;
    stop('Graphics context lost. Try sharing again.');
  });
  return { start, stop, pause, freeze, render, get active() { return Boolean(session); } };
}
