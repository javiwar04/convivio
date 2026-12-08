'use client';

/** Efectos de sonido sintetizados (no requieren archivos). */
export class Sonido {
  private ctx: AudioContext | null = null;
  private maestro: GainNode | null = null;
  volumen = 0.7;
  activo = true;

  desbloquear() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.maestro = this.ctx.createGain();
      this.maestro.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx.state !== 'suspended';
  }

  get listo() {
    return !!this.ctx && this.ctx.state === 'running' && this.activo;
  }

  private nota(freq: number, ini: number, dur: number, tipo: OscillatorType = 'sine', vol = 0.3) {
    if (!this.ctx || !this.maestro) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = tipo;
    o.frequency.value = freq;
    const t = this.ctx.currentTime + ini;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * this.volumen, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.maestro);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  tic(progreso = 0) {
    if (!this.listo) return;
    this.nota(700 + progreso * 500, 0, 0.06, 'triangle', 0.18);
  }

  cuenta(n: number) {
    if (!this.listo) return;
    this.nota(n === 0 ? 880 : 520, 0, 0.35, 'sine', 0.35);
    this.nota(n === 0 ? 1320 : 780, 0, 0.25, 'sine', 0.12);
  }

  /** Redoble de tambor (ruido filtrado con pulsos). */
  redoble(segundos: number) {
    if (!this.listo || !this.ctx || !this.maestro) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * segundos);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const pulso = 0.55 + 0.45 * Math.abs(Math.sin(t * Math.PI * (14 + t * 6)));
      d[i] = (Math.random() * 2 - 1) * pulso * Math.min(1, t / 0.4 + 0.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 220;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = 0.55 * this.volumen;
    src.connect(f).connect(g).connect(this.maestro);
    src.start();
  }

  fanfarria() {
    if (!this.listo) return;
    const acordes = [
      [523.25, 659.25, 783.99],
      [587.33, 739.99, 880],
      [659.25, 830.61, 987.77, 1318.5],
    ];
    acordes.forEach((ac, i) => ac.forEach((f) => this.nota(f, i * 0.18, i === 2 ? 1.6 : 0.3, 'sawtooth', 0.07)));
    acordes[2].forEach((f) => this.nota(f, 0.36, 1.8, 'sine', 0.12));
    for (let i = 0; i < 10; i++) this.nota(1800 + Math.random() * 1600, 0.5 + i * 0.09, 0.4, 'sine', 0.05);
  }
}
