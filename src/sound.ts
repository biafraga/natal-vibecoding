import { random } from './math';

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

/**
 * Sons feitos no próprio navegador (sem arquivos de áudio).
 *
 * Papel rasgando: em vez de tocar um "tec" a cada movimento (que soava como bombinha),
 * fica um chiado de papel rodando em loop, mudo, e o volume sobe e desce suave
 * conforme você arrasta. O chiado é feito de milhares de estalinhos bem pequenos,
 * que é o que faz papel soar como papel.
 */
class Sound {
  enabled = true;
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  private paper?: AudioBuffer;
  private rustle?: { gain: GainNode; filter: BiquadFilterNode };

  /** O navegador só libera áudio depois de um clique, então chamamos isso no primeiro toque. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.noise = this.makeNoise(this.ctx, .8);
    this.paper = this.makePaper(this.ctx, 2.4);
  }

  private makeNoise(ctx: AudioContext, seconds: number) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** Textura de papel: chiado com volume que oscila rápido + estalinhos curtinhos. */
  private makePaper(ctx: AudioContext, seconds: number) {
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    let level = 0;
    let target = 0;
    let next = 0;
    let crackle = 0;
    for (let i = 0; i < data.length; i++) {
      if (i >= next) {
        // a cada poucos milissegundos a "fibra" do papel muda de força
        target = Math.random() < .3 ? .35 + Math.random() * .65 : Math.random() * .3;
        next = i + Math.floor(rate * random(.004, .02));
      }
      level += (target - level) * .004;
      if (Math.random() < 90 / rate) crackle = random(.3, .8);
      crackle *= .93;
      data[i] = (Math.random() * 2 - 1) * (level * .6 + crackle);
    }
    // suaviza a emenda do loop pra não dar clique
    const fade = Math.floor(rate * .02);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[i] *= t;
      data[data.length - 1 - i] *= t;
    }
    return buffer;
  }

  private ready() {
    if (!this.enabled || !this.ctx || !this.noise || !this.paper) return undefined;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Muda um volume suavemente, sem pular de valor (pulo de volume = estalo). */
  private glide(param: AudioParam, value: number, at: number, softness: number) {
    const holdable = param as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
    if (holdable.cancelAndHoldAtTime) holdable.cancelAndHoldAtTime(at);
    else {
      param.cancelScheduledValues(at);
      param.setValueAtTime(param.value, at);
    }
    param.setTargetAtTime(value, at, softness);
  }

  private ensureRustle(ctx: AudioContext) {
    if (this.rustle) return this.rustle;
    const source = ctx.createBufferSource();
    source.buffer = this.paper!;
    source.loop = true;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 700;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = .5;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(highpass).connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    this.rustle = { gain, filter };
    return this.rustle;
  }

  /** Chamado enquanto você arrasta. `amount` = quantas letras saíram agora. */
  tear(amount: number) {
    const ctx = this.ready();
    if (!ctx) return;
    const { gain, filter } = this.ensureRustle(ctx);
    const t = ctx.currentTime;
    this.glide(gain.gain, Math.min(.9, .3 + amount * .05), t, .03);
    gain.gain.setTargetAtTime(0, t + .1, .09);
    filter.frequency.setTargetAtTime(random(2100, 3300), t, .06);
  }

  /** O resto do papel saindo de uma vez: um rasgão mais longo. */
  rip() {
    const ctx = this.ready();
    if (!ctx) return;
    const { gain, filter } = this.ensureRustle(ctx);
    const t = ctx.currentTime;
    this.glide(gain.gain, .9, t, .05);
    gain.gain.setTargetAtTime(.55, t + .25, .15);
    gain.gain.setTargetAtTime(0, t + .7, .18);
    filter.frequency.setTargetAtTime(2400, t, .1);
  }

  /** Fita deslizando pra fora: um "shhh" macio que desce. */
  untie() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.noise!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = .9;
    filter.frequency.setValueAtTime(3200, t);
    filter.frequency.exponentialRampToValueAtTime(1300, t + .55);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(.13, t + .12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + .6);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t, random(0, .1), .62);
  }

  /** Sininho quando a caixa abre. */
  chime() {
    const ctx = this.ready();
    if (!ctx) return;
    [1046.5, 1318.5, 1568, 2093].forEach((frequency, i) => {
      const start = ctx.currentTime + i * .09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(.07, start + .015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.45);
    });
  }

  /** Um "tic" baixinho pra confirmar que o som ligou. */
  tick() {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.value = 1760;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(.05, t + .005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + .09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + .1);
  }

  /** Silencia o chiado na hora (quando desliga o som ou reembrulha). */
  hush() {
    if (!this.ctx || !this.rustle) return;
    this.glide(this.rustle.gain.gain, 0, this.ctx.currentTime, .02);
  }
}

export const sound = new Sound();
