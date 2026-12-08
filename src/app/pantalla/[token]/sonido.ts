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
    this.nota(700 + progreso * 500, 0, 0.06, 'triangle', 0.14 + progreso * 0.12);
  }

  /** Cuenta regresiva: cada número un poco más agudo (3 → 2 → 1). */
  cuenta(n: number) {
    if (!this.listo) return;
    const f = [0, 660, 587.33, 523.25][n] ?? 523.25;
    this.nota(f, 0, 0.55, 'sine', 0.4);
    this.nota(f * 1.5, 0, 0.35, 'sine', 0.12);
    this.nota(f / 2, 0, 0.45, 'triangle', 0.2);
  }

  /**
   * Redoble de tambor (ruido filtrado con golpes cada vez más seguidos) que va creciendo
   * de volumen. `progresoInicial` (0–1) permite retomarlo a medias al recargar la página.
   */
  redoble(segundos: number, progresoInicial = 0) {
    if (!this.listo || !this.ctx || !this.maestro || segundos <= 0.05) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * segundos);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let fase = 0;
    for (let i = 0; i < len; i++) {
      const p = progresoInicial + (1 - progresoInicial) * (i / len);
      fase += (9 + p * p * 22) / ctx.sampleRate; // de ~9 a ~31 golpes por segundo
      const golpe = Math.pow(1 - (fase % 1), 3);
      d[i] = (Math.random() * 2 - 1) * (0.3 + 0.7 * golpe) * Math.min(1, i / (ctx.sampleRate * 0.3));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 240;
    f.Q.value = 0.7;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    const desde = 0.18 + 0.62 * progresoInicial * progresoInicial;
    g.gain.setValueAtTime(desde * this.volumen, t0);
    g.gain.linearRampToValueAtTime(0.8 * this.volumen, t0 + segundos * 0.97);
    g.gain.linearRampToValueAtTime(0.0001, t0 + segundos);
    src.connect(f).connect(g).connect(this.maestro);
    src.start();
  }

  /** Latido grave (dos golpes) para el silencio antes de revelar. */
  latido() {
    if (!this.listo) return;
    this.nota(62, 0, 0.28, 'sine', 0.9);
    this.nota(124, 0, 0.12, 'sine', 0.25);
    this.nota(58, 0.2, 0.32, 'sine', 0.7);
  }

  /** Platillazo: ruido agudo con caída larga. */
  platillo() {
    if (!this.listo || !this.ctx || !this.maestro) return;
    const ctx = this.ctx;
    const dur = 2.6;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3200;
    const g = ctx.createGain();
    g.gain.value = 0.5 * this.volumen;
    src.connect(f).connect(g).connect(this.maestro);
    src.start();
    // golpe de bombo debajo del platillo
    this.nota(70, 0, 0.5, 'sine', 0.9);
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
