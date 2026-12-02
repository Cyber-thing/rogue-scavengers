/* Процедурный звук (Web Audio) — приглушённый ночной синтвейв + уличные эффекты. */
export const Snd: any = {
  ctx: null as AudioContext | null, out: null as GainNode | null, on: true, nb: null as AudioBuffer | null,
  fails: 0, keepAlive: null as HTMLAudioElement | null,
  /* Создаём контекст ТОЛЬКО из пользовательского жеста. Ошибки больше не глотаются молча,
     а недостроенный контекст закрывается (раньше каждый клик плодил новый «мёртвый» контекст). */
  init() {
    if (this.ctx || this.fails >= 3 || typeof window === "undefined") return;
    let c: AudioContext | null = null;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) { this.fails = 3; return; }
      c = new AC({ latencyHint: "interactive" });
      const out = c.createGain();
      out.gain.value = this.on ? 0.55 : 0;
      const comp = c.createDynamicsCompressor();
      out.connect(comp); comp.connect(c.destination);
      const n = (c.sampleRate * 1.6) | 0;
      const nb = c.createBuffer(1, n, c.sampleRate);
      const d = nb.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.ctx = c; this.out = out; this.nb = nb;
      c.addEventListener("statechange", () => { if (c!.state !== "running") this.resume(); });
      Music.start();
    } catch (err) {
      this.fails++; this.ctx = null; this.out = null; this.nb = null;
      console.warn("[audio] init failed:", err);
      try { c?.close(); } catch { /* ignore */ }
    }
  },
  /* Вызывать из любого жеста (pointerdown/up, touchend, click, keydown). Дёшево, если уже играет. */
  unlock() {
    this.init();
    const c: AudioContext | null = this.ctx; if (!c) return;
    // iOS Safari: звук Web Audio глушится боковым переключателем «без звука» — переводим сессию в «playback»
    try { const s = (navigator as any).audioSession; if (s && s.type !== "playback") s.type = "playback"; } catch { /* ignore */ }
    this.resume();
    if (!this.keepAlive) this.startKeepAlive();
  },
  /* Безгромкий <audio> в цикле: заставляет iOS считать страницу «медиаплеером» (иначе беззвучный режим) */
  startKeepAlive() {
    try {
      const SR = 8000, N = 800, buf = new ArrayBuffer(44 + N * 2), v = new DataView(buf);
      const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, "RIFF"); v.setUint32(4, 36 + N * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
      v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, "data"); v.setUint32(40, N * 2, true);
      const a = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
      a.loop = true; a.volume = 0.0001; a.setAttribute("playsinline", "");
      this.keepAlive = a;
      a.play().catch(() => { this.keepAlive = null; });
    } catch { this.keepAlive = null; }
  },
  resume() {
    const c: AudioContext | null = this.ctx;
    if (c && c.state !== "running" && (c.state as string) !== "closed") c.resume().catch(() => { /* нужен жест — повторим на следующем */ });
  },
  setOn(v: boolean) { this.on = v; if (this.out) this.out.gain.setTargetAtTime(v ? 0.55 : 0, this.ctx.currentTime, 0.02); },
  tone(type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.15, dl = 0, dest?: AudioNode) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime + dl, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.out); o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur: number, vol: number, ft: BiquadFilterType, f0: number, f1: number, dl = 0, dest?: AudioNode) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime + dl, s = c.createBufferSource();
    s.buffer = this.nb; const f = c.createBiquadFilter(); f.type = ft; f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.03);
  },
  hit(h?: boolean) { this.noise(0.09, h ? 0.35 : 0.2, "lowpass", h ? 1800 : 1200, 300); this.tone("square", h ? 140 : 200, 50, 0.1, h ? 0.2 : 0.1); },
  zap() { this.noise(0.12, 0.12, "bandpass", 4200, 900); this.tone("sawtooth", 1400, 200, 0.12, 0.06); },
  /* Глитч при прокачке здания: рваный шум + падающий «пила»-тон + щелчок включения неона */
  glitch() {
    for (let i = 0; i < 6; i++) this.noise(0.04 + Math.random() * 0.05, 0.1, "bandpass", 1400 + Math.random() * 4200, 700, i * 0.1 + Math.random() * 0.04);
    this.tone("sawtooth", 240, 55, 0.5, 0.05);
    this.tone("square", 90, 90, 0.05, 0.08, 0.62);
    this.noise(0.16, 0.12, "highpass", 3000, 6000, 0.66);
  },
  swing() { this.noise(0.07, 0.07, "highpass", 2000, 4000); },
  shoot() { this.noise(0.06, 0.16, "bandpass", 2600, 900); this.tone("square", 700, 150, 0.07, 0.08); },
  coin() { this.tone("square", 988, 988, 0.06, 0.06); this.tone("square", 1319, 1319, 0.14, 0.06, 0.06); },
  tick() { this.tone("square", 300 + Math.random() * 300, 200, 0.03, 0.04); },
  stop() { this.tone("square", 220, 170, 0.08, 0.09); },
  win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone("square", f, f, 0.15, 0.08, i * 0.09)); },
  lose() { this.tone("sawtooth", 180, 80, 0.3, 0.09); },
  glass() { for (let i = 0; i < 5; i++) this.noise(0.08, 0.18, "highpass", 3500 + Math.random() * 2500, 5000, i * 0.035); },
  siren(d = 1.6) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = "square"; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.05); g.gain.setValueAtTime(0.06, t + d - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.frequency.setValueAtTime(440, t);
    for (let k = 1; k * 0.3 <= d; k++) o.frequency.setValueAtTime(k % 2 ? 660 : 440, t + k * 0.3);
    f.type = "lowpass"; f.frequency.value = 1500; o.connect(f); f.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + 0.05);
  },
  boom() { this.noise(0.9, 0.6, "lowpass", 2200, 60); this.tone("sine", 90, 28, 0.7, 0.5); },
  hire() { [392, 494, 587, 784].forEach((f, i) => this.tone("triangle", f, f, 0.13, 0.14, i * 0.07)); },
  arrest() { this.siren(2.2); [300, 250, 200, 150].forEach((f, i) => this.tone("sawtooth", f, f * 0.8, 0.3, 0.09, i * 0.28)); },
  click() { this.tone("square", 600, 500, 0.04, 0.05); },
  buy() { this.tone("square", 660, 880, 0.08, 0.07); this.tone("square", 880, 1100, 0.1, 0.07, 0.08); },
  level() { [440, 554, 659, 880].forEach((f, i) => this.tone("triangle", f, f, 0.1, 0.12, i * 0.06)); },
  bad() { this.tone("square", 160, 110, 0.12, 0.08); },
};

/* Музыка: 84 BPM, минор, тёплый пад через ФНЧ + эхо, бас, арпеджио */
export const Music: any = {
  step: 0, next: 0, bus: null as GainNode | null, hubBus: null as GainNode | null, timer: 0, scene: "main" as "main" | "hub",
  start() {
    const c: AudioContext = Snd.ctx;
    this.bus = c.createGain(); this.bus.gain.value = 0.5;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
    const dly = c.createDelay(1); dly.delayTime.value = 60 / 84 * 0.75;
    const fb = c.createGain(); fb.gain.value = 0.32; const wet = c.createGain(); wet.gain.value = 0.35;
    this.bus.connect(lp); lp.connect(Snd.out); lp.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(Snd.out);
    // отдельная шина для музыки хаба: мягче, глуше, своё пунктирное эхо
    this.hubBus = c.createGain(); this.hubBus.gain.value = 0.55;
    const hlp = c.createBiquadFilter(); hlp.type = "lowpass"; hlp.frequency.value = 1700; hlp.Q.value = 0.6;
    const hd = c.createDelay(1); hd.delayTime.value = 60 / 74 * 0.75;
    const hfb = c.createGain(); hfb.gain.value = 0.38; const hwet = c.createGain(); hwet.gain.value = 0.3;
    const hdl = c.createBiquadFilter(); hdl.type = "lowpass"; hdl.frequency.value = 1400;
    this.hubBus.connect(hlp); hlp.connect(Snd.out); hlp.connect(hd); hd.connect(hdl); hdl.connect(hfb); hfb.connect(hd); hdl.connect(hwet); hwet.connect(Snd.out);
    this.next = c.currentTime + 0.15; this.loop();
  },
  /* Смена темы: «main» — основная, «hub» — убежище банды */
  setScene(sc: "main" | "hub") {
    if (this.scene === sc) return;
    this.scene = sc; this.step = 0;
    if (Snd.ctx) this.next = Snd.ctx.currentTime + 0.12;
  },
  loop() {
    const c: AudioContext | null = Snd.ctx; if (!c) return;
    let n = 0;
    while (this.next < c.currentTime + 0.3 && n++ < 32) { const dl = Math.max(0, this.next - c.currentTime); if (this.scene === "hub") { this.playHub(this.step, dl); this.next += 60 / 74 / 4; } else { this.play(this.step, dl); this.next += 60 / 84 / 4; } this.step = (this.step + 1) % 64; }
    if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.1;
    this.timer = window.setTimeout(() => this.loop(), 90);
  },
  play(s: number, dl: number) {
    if (!Snd.on) return;
    const bar = s >> 4, st = s & 15;
    const roots = [55, 43.65, 65.41, 49];
    const ch = [[220, 261.63, 329.63, 493.88], [174.61, 220, 261.63, 329.63], [261.63, 329.63, 392, 493.88], [196, 246.94, 293.66, 392]][bar];
    if (st % 4 === 0 || st === 10) Snd.tone("sawtooth", roots[bar] * (st === 10 ? 2 : 1), roots[bar] * (st === 10 ? 2 : 1), 0.3, 0.075, dl, this.bus);
    const ap = [0, 2, 1, 3, 2, 1, 3, 2][st % 8];
    if (st % 2 === 1 || st % 4 === 0) Snd.tone("square", ch[ap] * (st > 7 ? 2 : 1), ch[ap] * (st > 7 ? 2 : 1), 0.12, 0.028, dl, this.bus);
    if (st === 0) { Snd.tone("sawtooth", ch[0], ch[0] * 1.004, 3.2, 0.03, dl, this.bus); Snd.tone("sawtooth", ch[2], ch[2] * 0.996, 3.2, 0.026, dl, this.bus); Snd.tone("triangle", ch[3], ch[3], 3.2, 0.03, dl, this.bus); }
    if (st % 8 === 0) Snd.tone("sine", 140, 40, 0.18, 0.22, dl, this.bus);
    if (st % 8 === 4) Snd.noise(0.12, 0.08, "bandpass", 1800, 1000, dl, this.bus);
    if (st % 2 === 1) Snd.noise(0.03, 0.03, "highpass", 7000, 7000, dl, this.bus);
  },
  /* Мягкий звук с плавной атакой (для пэдов и «рабочих» аккордов) */
  soft(type: OscillatorType, f: number, dur: number, vol: number, att: number, dl: number, dest: AudioNode, det = 0) {
    const c: AudioContext = Snd.ctx; if (!c || !Snd.on) return;
    const t = c.currentTime + dl, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f; if (det) o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  },
  /* Тема хаба: 74 BPM, d-moll, даунтемпо — электропиано, сабы, свинговый бит, редкая мелодия */
  playHub(s: number, dl: number) {
    if (!Snd.on) return;
    const bus: AudioNode = this.hubBus, bar = s >> 4, st = s & 15, sd = 60 / 74 / 4;
    const d = dl + (st & 1 ? sd * 0.2 : 0); // свинг
    const roots = [73.42, 58.27, 49, 55];
    const keys = [
      [146.83, 174.61, 220, 261.63, 329.63],   // Dm9
      [116.54, 146.83, 174.61, 220, 261.63],   // Bbmaj7
      [116.54, 146.83, 174.61, 220, 293.66],   // Gm9
      [138.59, 164.81, 196, 220, 277.18],      // A7
    ][bar];
    // пэд на весь такт
    if (st === 0) for (const f of [keys[0], keys[2], keys[4]]) { this.soft("sawtooth", f, 3.7, 0.014, 1.0, dl, bus, -7); this.soft("sawtooth", f, 3.7, 0.014, 1.0, dl, bus, 7); }
    // электропиано: аккорд на раз и синкопа на «и» третьей доли
    const rhodes = (vel: number, strum: number) => keys.forEach((f, i) => {
      this.soft("sine", f * 2, 1.7, 0.05 * vel, 0.012, d + i * strum, bus);
      this.soft("triangle", f, 1.3, 0.04 * vel, 0.01, d + i * strum, bus);
      this.soft("sine", f * 4, 0.35, 0.012 * vel, 0.005, d + i * strum, bus);
    });
    if (st === 0) rhodes(1, 0.018);
    if (st === 10) rhodes(0.7, 0.012);
    if (st === 6 && bar % 2 === 1) rhodes(0.45, 0.01);
    // саб-бас
    if (st === 0 || st === 7 || st === 10) { const f = roots[bar] * (st === 10 ? 2 : 1); Snd.tone("sine", f, f, st === 0 ? 0.9 : 0.35, 0.2, d, bus); Snd.tone("triangle", f * 2, f * 2, 0.2, 0.025, d, bus); }
    // ударные
    if (st === 0 || st === 7 || (st === 10 && bar % 2 === 0) || (st === 14 && bar === 3)) Snd.tone("sine", 125, 40, 0.24, 0.34, d, bus);
    if (st === 8) { Snd.noise(0.2, 0.16, "bandpass", 1900, 800, d, bus); Snd.tone("triangle", 200, 130, 0.12, 0.09, d, bus); }
    if (st % 2 === 0) Snd.noise(0.035, st % 4 === 2 ? 0.05 : 0.03, "highpass", 8200, 8200, d, bus);
    if (st === 15 && bar % 2 === 1) Snd.noise(0.05, 0.04, "highpass", 7500, 7500, d, bus);
    // виниловый треск
    if (Math.random() < 0.22) Snd.noise(0.012, 0.03 + Math.random() * 0.03, "highpass", 4500 + Math.random() * 2500, 6000, dl + Math.random() * sd, bus);
    // редкая мелодия (треугольник, тонет в эхо)
    const lead: Record<number, number>[] = [
      { 2: 440, 6: 587.33, 12: 523.25 },
      { 2: 587.33, 8: 698.46, 12: 659.25 },
      { 4: 587.33, 10: 466.16 },
      { 0: 554.37, 6: 659.25, 10: 440 },
    ];
    const lf = lead[bar][st];
    if (lf) { this.soft("triangle", lf, 1.1, 0.05, 0.03, d, bus); this.soft("sine", lf * 2, 0.6, 0.012, 0.03, d, bus); }
  },
};
