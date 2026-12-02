/* Звук заставки — поверх процедурного движка из audio.ts */
import { Snd } from "./audio";

let rainNode: { src: AudioBufferSourceNode; g: GainNode } | null = null;

export const IA = {
  tick() { Snd.tone("square", 740 + Math.random() * 140, 600, 0.025, 0.016); },
  cut() { Snd.noise(0.14, 0.14, "bandpass", 5200, 1200); Snd.tone("sawtooth", 900, 120, 0.12, 0.05); },
  slam() { Snd.hit(true); Snd.tone("sine", 120, 38, 0.3, 0.36); Snd.noise(0.12, 0.2, "lowpass", 3000, 300); },
  stinger() { Snd.tone("sawtooth", 196, 98, 0.8, 0.07); Snd.tone("sawtooth", 207, 104, 0.8, 0.06); Snd.noise(0.3, 0.1, "bandpass", 900, 200); },
  impact() {
    Snd.boom(); Snd.hit(true);
    Snd.noise(0.6, 0.5, "bandpass", 1400, 90); Snd.tone("square", 70, 24, 0.5, 0.3);
    Snd.noise(0.25, 0.3, "highpass", 3000, 8000, 0.05);
  },
  low() { Snd.tone("sine", 70, 46, 1.2, 0.3); },
  title() { Snd.boom(); Snd.glitch(); },
  riser(d = 1.6) {
    const c: AudioContext | null = Snd.ctx; if (!c || !Snd.on) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = "sawtooth"; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(520, t + d);
    f.type = "lowpass"; f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(3200, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
    o.connect(f); f.connect(g); g.connect(Snd.out); o.start(t); o.stop(t + d + 0.1);
    Snd.noise(d, 0.16, "highpass", 600, 7000);
  },
  hiss(d = 0.8) { Snd.noise(d, 0.22, "highpass", 1500, 6500); Snd.tone("square", 60, 60, d * 0.6, 0.03); },
  tvOff() { Snd.tone("sine", 1800, 40, 0.38, 0.18); Snd.noise(0.3, 0.2, "highpass", 3000, 500); },
  rainStart() {
    const c: AudioContext | null = Snd.ctx; if (!c || !Snd.nb || rainNode) return;
    const src = c.createBufferSource(); src.buffer = Snd.nb; src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2200;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 9000;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(Snd.on ? 0.05 : 0, c.currentTime + 1.2);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(Snd.out); src.start();
    rainNode = { src, g };
  },
  rainStop() {
    const c: AudioContext | null = Snd.ctx; if (!c || !rainNode) return;
    const { src, g } = rainNode; rainNode = null;
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.6);
    window.setTimeout(() => { try { src.stop(); } catch { /* ignore */ } }, 700);
  },
};
