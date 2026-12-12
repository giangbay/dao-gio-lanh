'use strict';
// Nhạc nền tự sinh bằng Web Audio: giai điệu ngũ cung nhẹ nhàng, nền pad + bass + đàn gảy.
(function () {
  const KEY = 'dgl_music';
  let ctx = null, master = null, on = localStorage.getItem(KEY) !== 'off', timer = null;
  let step = 0, nextT = 0, bar = 0;
  const BPM = 76, STEP = 60 / BPM / 2; // nốt móc đơn
  // Ngũ cung (Đô - Rê - Fa - Sol - La), quanh A3 = 220Hz
  const SCALE = [0, 2, 5, 7, 9];
  const ROOT = 196; // G3
  const freq = deg => {
    const oct = Math.floor(deg / 5), i = ((deg % 5) + 5) % 5;
    return ROOT * Math.pow(2, oct + SCALE[i] / 12);
  };
  const CHORDS = [[0, 2, 4], [-2, 0, 2], [1, 3, 5], [-1, 1, 3]]; // bậc trong ngũ cung
  let melodyPos = 4;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    // Tiếng vọng đơn giản
    const delay = ctx.createDelay(); delay.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const wet = ctx.createGain(); wet.gain.value = 0.25;
    master.connect(comp); master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(comp);
    comp.connect(ctx.destination);
  }

  function note(f, t, dur, type, vol, attack = 0.01) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.value = type === 'sine' ? 4000 : 1800;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function schedule() {
    while (nextT < ctx.currentTime + 0.3) {
      const chord = CHORDS[bar % CHORDS.length];
      const s = step % 8;
      if (s === 0) {
        for (const d of chord) note(freq(d), nextT, STEP * 8, 'triangle', 0.045, 0.6); // pad
        note(freq(chord[0] - 5), nextT, STEP * 4, 'sine', 0.12, 0.02);               // bass
      }
      if (s === 4) note(freq(chord[0] - 5), nextT, STEP * 3, 'sine', 0.09, 0.02);
      // Giai điệu: bước ngẫu nhiên nhỏ, đôi khi nghỉ
      if (Math.random() < (s % 2 ? 0.35 : 0.7)) {
        melodyPos += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
        melodyPos = Math.max(3, Math.min(11, melodyPos));
        if (s === 0) melodyPos = chord[Math.floor(Math.random() * 3)] + 5;
        note(freq(melodyPos), nextT, STEP * 2.5, 'sine', 0.07, 0.005);
      }
      nextT += STEP; step++;
      if (step % 8 === 0) bar++;
    }
  }

  function start() {
    if (!ctx) init();
    ctx.resume();
    nextT = ctx.currentTime + 0.1;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 2);
    if (!timer) timer = setInterval(schedule, 100);
  }
  function stop() {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
    setTimeout(() => { if (!on) { clearInterval(timer); timer = null; } }, 600);
  }

  const btn = document.createElement('button');
  btn.id = 'musicBtn';
  btn.title = 'Bật/tắt nhạc nền (N)';
  btn.className = 'btn';
  const render = () => { btn.innerHTML = on ? '<i class="bi bi-volume-up-fill"></i>' : '<i class="bi bi-volume-mute-fill"></i>'; };
  render();
  (document.getElementById('toolbar') || document.body).appendChild(btn);

  function toggle() {
    on = !on; localStorage.setItem(KEY, on ? 'on' : 'off'); render();
    on ? start() : stop();
  }
  btn.addEventListener('click', e => { e.stopPropagation(); toggle(); btn.blur(); });
  addEventListener('keydown', e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if ((e.key === 'n' || e.key === 'N') && tag !== 'INPUT' && tag !== 'TEXTAREA' && !document.activeElement.isContentEditable) toggle();
  });
  // Trình duyệt chỉ cho phát âm thanh sau thao tác đầu tiên của người chơi
  const first = () => { if (on) start(); removeEventListener('pointerdown', first); removeEventListener('keydown', first); };
  addEventListener('pointerdown', first);
  addEventListener('keydown', first);
})();
