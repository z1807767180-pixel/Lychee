(() => {
  const preference = 'lychee.painter.design.sound.v1';
  const sounds = {
    wait: '实录音效/等待鼓点.wav',
    win: '实录音效/抓到收尾.wav',
    miss: '实录音效/首次未中-轻声惋惜.wav',
    escapeFinal: '实录音效/最终逃脱-观众惋惜.wav',
    fullWin: 'Mapex小鼓-交画与抓到.wav',
    fullMiss: 'Mapex小鼓-逃脱与观众惋惜.wav'
  };
  const cue = {check: 'wait', checkFirst: 'wait', checkAgain: 'wait', win: 'win', winFirst: 'win', miss: 'miss', escape: null, escapeAgain: 'escapeFinal'};
  let enabled = true, currentPage, active;
  try { enabled = localStorage.getItem(preference) !== 'off'; } catch {}
  function stop() {
    if (!active) return;
    active.pause();
    active = null;
  }
  function play(kind) {
    stop();
    if (!sounds[kind] || !enabled || document.hidden) return;
    const player = new Audio(sounds[kind]);
    active = player;
    player.addEventListener('ended', () => { if (active === player) active = null; }, {once: true});
    player.play().catch(() => {
      if (active !== player) return;
      active = null;
      window.dispatchEvent(new CustomEvent('painter-audio-error', {detail: '浏览器未能播放这段实录'}));
    });
  }
  function setEnabled(value) {
    enabled = value;
    try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
    if (!enabled) stop();
    window.dispatchEvent(new Event('painter-audio-change'));
  }
  window.PainterAudio = {
    get enabled() { return enabled; },
    get playing() { return !!active && !active.paused; },
    supports: id => Object.hasOwn(cue, id),
    enter(id, fromGesture) { currentPage = id; if (fromGesture) play(cue[id]); else stop(); },
    toggle() { setEnabled(!enabled); if (enabled) play(cue[currentPage]); },
    preview(kind) { if (!enabled) setEnabled(true); play(kind === 'miss' ? 'fullMiss' : 'fullWin'); },
    stop
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
})();
