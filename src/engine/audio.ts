// Audio 100% sintetizado con Web Audio (sin ficheros): efectos y música arcade con cadencia andaluza.
/** Ritmo de la música según el escenario (el mismo sintetizador con otro tempo, tono, palmas y bajo). */
interface MusicStyle { bpm: number; tr: number; claps: number[]; bass: OscillatorType; lead: number }
const STYLES: Record<string, MusicStyle> = {
  menu: { bpm: 148, tr: 0, claps: [4, 12], bass: 'triangle', lead: 0 },
  plaza: { bpm: 148, tr: 0, claps: [4, 12], bass: 'triangle', lead: 0 },
  caleta: { bpm: 132, tr: 2, claps: [0, 6, 8, 12], bass: 'triangle', lead: 0 },          // tanguillo
  santamaria: { bpm: 172, tr: -1, claps: [3, 6, 8, 10, 12], bass: 'triangle', lead: 0 }, // bulería
  candelaria: { bpm: 118, tr: -2, claps: [8], bass: 'square', lead: 0 },                 // pasodoble
  falla: { bpm: 160, tr: 5, claps: [2, 6, 10, 14], bass: 'triangle', lead: 12 },         // chirigota
  rinconada: { bpm: 140, tr: 3, claps: [4, 10, 12], bass: 'triangle', lead: 0 },
  zonafranca: { bpm: 150, tr: -4, claps: [4, 12], bass: 'sawtooth', lead: 0 },
  tiza: { bpm: 156, tr: -3, claps: [2, 4, 10, 12], bass: 'sawtooth', lead: -12 },        // jefe final
};
/** Tono de los gritos de cada luchador (semitonos respecto a un grito medio). */
const VOICE_PITCH: Record<string, number> = { chapa: -3, ares: 0, alba: -5, martin: -2, selu: 2, canijo: -8, bizcocho: 1, heredero: 5, cheza: 3, tiza: -6 };

export type Sfx = 'punch' | 'kick' | 'heavy' | 'block' | 'jump' | 'land' | 'whoosh' | 'ko' | 'special' | 'select' | 'start' | 'win' | 'fall' | 'guardbreak' | 'tick' | 'gameover' | 'coin';

const N = (semi: number) => 440 * Math.pow(2, semi / 12); // semitonos respecto a La4

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private noise!: AudioBuffer;
  private timer: number | null = null;
  private step = 0;
  private nextT = 0;
  muted = false;
  /** Opciones de la pausa (se recuerdan entre partidas). */
  musicOn = true;
  sfxOn = true;
  private style: MusicStyle = STYLES.menu;
  constructor() {
    try { this.musicOn = localStorage.getItem('sc-music') !== '0'; this.sfxOn = localStorage.getItem('sc-sfx') !== '0'; } catch { /* sin almacenamiento */ }
  }
  setMusicOn(on: boolean) { this.musicOn = on; try { localStorage.setItem('sc-music', on ? '1' : '0'); } catch { /* */ } if (on) this.startMusic(); else this.stopMusic(); }
  setSfxOn(on: boolean) { this.sfxOn = on; try { localStorage.setItem('sc-sfx', on ? '1' : '0'); } catch { /* */ } }
  /** Cambia el estilo de la música (escenario del combate o 'menu'). */
  setStyle(id: string) { this.style = STYLES[id] || STYLES.menu; }

  /** Grito sintetizado (sin voces grabadas): dos dientes de sierra a través de dos formantes de vocal. */
  grunt(id: string, kind: 'attack' | 'pain') {
    if (!this.ctx || this.muted || !this.sfxOn) return;
    const c = this.ctx, t = c.currentTime, p = VOICE_PITCH[id] ?? 0;
    const f0 = 150 * Math.pow(2, p / 12) * (kind === 'pain' ? 1.25 : 1), dur = kind === 'pain' ? 0.22 : 0.16;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    for (const [fq, q] of [[kind === 'pain' ? 750 : 650, 6], [kind === 'pain' ? 1250 : 1100, 8]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; bp.connect(g);
      for (const det of [0, 7]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (kind === 'pain' ? 0.7 : 0.85), t + dur);
        o.connect(bp); o.start(t); o.stop(t + dur + 0.02);
      }
    }
    g.connect(this.master);
    if (id === 'selu') setTimeout(() => this.grunt('canijo', kind), 60); // el dúo grita a dos voces
  }

  /** Sonido de cada técnica al salir. */
  projSfx(kind: string) {
    if (!this.ctx || this.muted || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    switch (kind) {
      case 'viento': this.burst(1200, 0.45, 0.5, 'bandpass'); this.burst(600, 0.5, 0.3, 'lowpass', t + 0.05); break;
      case 'ola': this.burst(500, 0.6, 0.7); this.burst(2500, 0.4, 0.2, 'highpass', t + 0.1); break;
      case 'sombrero': for (let i = 0; i < 4; i++) this.burst(2000, 0.05, 0.25, 'bandpass', t + i * 0.07); break;
      case 'notas': case 'copla': [0, 4, 7].forEach((s, i) => this.tone('square', N(s + (kind === 'copla' ? 5 : 0)), N(s + (kind === 'copla' ? 5 : 0)), 0.1, 0.12, t + i * 0.07)); break;
      case 'papelillos': for (let i = 0; i < 5; i++) this.burst(3000 + i * 600, 0.05, 0.2, 'bandpass', t + i * 0.04); this.tone('square', N(7), N(12), 0.18, 0.1); break;
      case 'quejio': this.tone('sawtooth', N(-2), N(1), 0.45, 0.16); this.tone('sine', N(10), N(12), 0.45, 0.1); break;
      case 'nube': this.tone('sawtooth', 90, 55, 0.5, 0.35); this.burst(250, 0.5, 0.6); break;
      case 'tiza': this.tone('square', 1800, 2400, 0.08, 0.1); this.burst(5000, 0.12, 0.25, 'highpass', t + 0.02); break;
      default: this.play('special');
    }
  }
  /** Música retenida (pantalla de moneda e intro de la portada). */
  private musicHold = false;

  /** Debe llamarse desde un gesto del usuario. */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.32; this.musicGain.connect(this.master);
    const len = this.ctx.sampleRate * 0.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startMusic(); // la música suena por defecto desde el primer gesto (salvo si está retenida)
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, t0 = 0, dest?: AudioNode) {
    const c = this.ctx!; const t = (t0 || c.currentTime);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  private burst(freq: number, dur: number, vol: number, type: BiquadFilterType = 'lowpass', t0 = 0, dest?: AudioNode) {
    const c = this.ctx!; const t = (t0 || c.currentTime);
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.master); s.start(t); s.stop(t + dur + 0.02);
  }

  play(name: Sfx) {
    if (!this.ctx || this.muted || !this.sfxOn) return;
    switch (name) {
      case 'punch': this.burst(1400, 0.09, 0.8); this.tone('square', 180, 70, 0.08, 0.3); break;
      case 'kick': this.burst(900, 0.12, 0.9); this.tone('sine', 150, 50, 0.12, 0.5); break;
      case 'heavy': this.burst(700, 0.2, 1); this.tone('sawtooth', 140, 35, 0.22, 0.45); this.burst(3000, 0.05, 0.4, 'highpass'); break;
      case 'block': this.burst(2600, 0.06, 0.5, 'bandpass'); this.tone('square', 520, 380, 0.05, 0.15); break;
      case 'jump': this.tone('square', 220, 520, 0.12, 0.12); break;
      case 'land': this.burst(300, 0.08, 0.5); break;
      case 'fall': this.burst(220, 0.25, 1); this.tone('sine', 90, 40, 0.25, 0.6); break;
      case 'whoosh': this.burst(1800, 0.08, 0.16, 'bandpass'); break;
      case 'special': this.tone('sawtooth', 200, 900, 0.3, 0.22); this.burst(2400, 0.3, 0.25, 'bandpass'); break;
      case 'guardbreak': this.tone('square', 900, 120, 0.35, 0.3); this.burst(4000, 0.2, 0.4, 'highpass'); break;
      case 'ko': this.tone('sawtooth', 500, 50, 0.9, 0.4); this.burst(500, 0.6, 0.8); break;
      case 'select': this.tone('square', 660, 880, 0.07, 0.15); break;
      case 'start': [0, 4, 7, 12].forEach((s, i) => this.tone('square', N(s), N(s), 0.12, 0.18, this.ctx!.currentTime + i * 0.08)); break;
      case 'win': [0, 4, 7, 12, 16].forEach((s, i) => this.tone('square', N(s - 5), N(s - 5), 0.2, 0.18, this.ctx!.currentTime + i * 0.13)); break;
      case 'tick': this.tone('square', N(-5), N(-5), 0.09, 0.2); this.tone('square', N(-17), N(-17), 0.12, 0.14); break;
      case 'coin': this.tone('square', 988, 988, 0.07, 0.2); this.tone('square', 1319, 1319, 0.5, 0.18, this.ctx.currentTime + 0.07); break;
      case 'gameover': [7, 3, 0, -5, -9].forEach((s, i) => this.tone('square', N(s - 5), N(s - 6), 0.32, 0.17, this.ctx!.currentTime + i * 0.26)); break;
    }
  }

  // ---- Locutor: frases pregrabadas con Piper TTS (tools/generate_voices.py) ----
  private voiceData = new Map<string, Promise<ArrayBuffer | null>>();
  private voiceBuf = new Map<string, AudioBuffer>();
  private voiceSrc: AudioBufferSourceNode | null = null;

  /** Descarga las frases (se puede llamar antes del primer gesto; se decodifican al iniciar el audio). */
  loadVoices(ids: string[]) {
    const base = import.meta.env.BASE_URL;
    for (const id of ids) {
      if (this.voiceData.has(id)) continue;
      this.voiceData.set(id, fetch(`${base}assets/voice/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    }
  }

  /** Decodifica ya las frases (cuando ya se han descargado) para que suenen sin retraso al usarlas. */
  prime(ids: string[]) { for (const id of ids) void this.decodeVoice(id); }

  private async decodeVoice(id: string): Promise<AudioBuffer | null> {
    const have = this.voiceBuf.get(id);
    if (have || !this.ctx) return have || null;
    const data = await this.voiceData.get(id);
    if (!data) return null;
    // decodeAudioData consume el buffer: se le pasa una copia
    const buf = await this.ctx.decodeAudioData(data.slice(0)).catch(() => null);
    if (buf) this.voiceBuf.set(id, buf);
    return buf;
  }

  /** Dice una frase del locutor (corta la anterior) y baja la música mientras habla. */
  voice(id: string) {
    if (!this.ctx || this.muted) return;
    void this.decodeVoice(id).then((buf) => {
      if (!buf || !this.ctx || this.muted) return;
      try { this.voiceSrc?.stop(); } catch { /* ya parada */ }
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = buf; g.gain.value = 1.1;
      src.connect(g); g.connect(this.master); src.start();
      this.voiceSrc = src;
      const t = this.ctx.currentTime, mg = this.musicGain.gain;
      mg.cancelScheduledValues(t); mg.setValueAtTime(mg.value, t);
      mg.linearRampToValueAtTime(0.1, t + 0.06); mg.setValueAtTime(0.1, t + buf.duration); mg.linearRampToValueAtTime(0.32, t + buf.duration + 0.4);
    });
  }


  // Música: cadencia andaluza (Lam - Sol - Fa - Mi) a 16 pasos por compás.
  private static ROOTS = [-12, -14, -16, -17];
  private static THIRD = [3, 4, 4, 4];
  private static LEAD = [
    [12, -1, 12, 15, 19, -1, 15, 12, 19, -1, 15, 12, 10, 12, 15, -1],
    [10, -1, 10, 14, 17, -1, 14, 10, 17, -1, 14, 10, 8, 10, 14, -1],
    [8, -1, 8, 12, 15, -1, 12, 8, 15, -1, 17, 15, 12, 8, 12, -1],
    [7, -1, 11, 14, 19, -1, 17, 16, 14, 11, 8, 11, 7, -1, 7, 8],
  ];

  /** Retener la música (no suena aunque se pida) o soltarla (arranca). */
  setMusicHold(hold: boolean) {
    this.musicHold = hold;
    if (hold) this.stopMusic(); else this.startMusic();
  }

  startMusic() {
    if (!this.ctx || this.timer !== null || this.musicHold || !this.musicOn) return;
    this.step = 0; this.nextT = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }
  stopMusic() { if (this.timer !== null) { clearInterval(this.timer); this.timer = null; } }

  private schedule() {
    const c = this.ctx!, st = this.style; const dt = 60 / st.bpm / 4;
    while (this.nextT < c.currentTime + 0.15) {
      const bar = Math.floor(this.step / 16) % 4, s = this.step % 16, t = this.nextT;
      const root = AudioManager.ROOTS[bar] + st.tr;
      if (s % 2 === 0) this.tone(st.bass, N(root + (s % 8 === 6 ? 7 : 0)), N(root + (s % 8 === 6 ? 7 : 0)), dt * 1.8, st.bass === 'triangle' ? 0.5 : 0.18, t, this.musicGain);
      if (s % 4 === 2) { // rasgueo
        [0, AudioManager.THIRD[bar], 7].forEach((iv) => this.tone('square', N(root + 12 + iv), N(root + 12 + iv), dt * 0.9, 0.07, t, this.musicGain));
      }
      const lead = AudioManager.LEAD[bar][s];
      if (lead >= 0) this.tone('square', N(lead - 12 + st.tr + st.lead), N(lead - 12 + st.tr + st.lead), dt * 0.95, 0.13, t, this.musicGain);
      if (s % 4 === 0) this.tone('sine', 130, 40, 0.1, 0.7, t, this.musicGain);
      // palmas: el compás de cada estilo
      if (st.claps.includes(s)) this.burst(1800, 0.09, 0.35, 'bandpass', t, this.musicGain);
      if (s % 2 === 1) this.burst(7000, 0.03, 0.12, 'highpass', t, this.musicGain);
      this.nextT += dt; this.step++;
    }
  }
}
