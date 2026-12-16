import { blend, css, luminance, rgb, smooth, type RGB } from './math';

export type Theme = {
  name: string;
  background: string;
  /** cor principal das letrinhas do papel */
  ink: string;
  /** listras do papel de presente */
  stripe: string;
  /** fita e laço */
  ribbon: string;
  /** brilhos, etiqueta e confete */
  sparkle: string;
};

export const themes: Theme[] = [
  { name: 'Cereja', background: '#920D32', ink: '#FFF1E8', stripe: '#FF9EBB', ribbon: '#FFCB83', sparkle: '#FDFDFD' },
  { name: 'Meia-noite', background: '#081A50', ink: '#F0F5FF', stripe: '#779DFF', ribbon: '#FF91CB', sparkle: '#C4F8FF' },
  { name: 'Chiclete', background: '#F5A9D0', ink: '#73143F', stripe: '#F04483', ribbon: '#FFFFFF', sparkle: '#FFEDF6' },
  { name: 'Visão noturna', background: '#000000', ink: '#70EF88', stripe: '#FFFFFF', ribbon: '#FF474F', sparkle: '#FFD63C' },
  { name: 'Neon', background: '#1B1028', ink: '#C3A5FF', stripe: '#FF6DB9', ribbon: '#D5FF81', sparkle: '#FFF0FF' },
  { name: 'Lavanda', background: '#DAD5F7', ink: '#5141A2', stripe: '#83B6F5', ribbon: '#F06AA8', sparkle: '#FFFFFF' },
];

export const transitionMs = 780;

export type Palette = { background: RGB; ink: RGB; stripe: RGB; ribbon: RGB; sparkle: RGB };

/** As cores prontas pra usar no canvas (strings CSS). */
export type Inks = {
  background: string;
  ink: string;
  stripe: string;
  ribbon: string;
  sparkle: string;
  box: string;
  stamp: string;
  light: boolean;
  /** cores cruas, pra quem precisa misturar (gradientes) */
  raw: Palette;
};

const toPalette = (theme: Theme): Palette => ({
  background: rgb(theme.background),
  ink: rgb(theme.ink),
  stripe: rgb(theme.stripe),
  ribbon: rgb(theme.ribbon),
  sparkle: rgb(theme.sparkle),
});

/** Guarda o tema atual e faz a transição suave entre um tema e outro. */
export class ThemeState {
  private from: Palette;
  private changedAt = -Infinity;

  constructor(public index: number) {
    this.from = toPalette(themes[index]);
  }

  set(index: number, now: number, animate: boolean) {
    this.from = this.palette(now);
    this.index = index;
    this.changedAt = animate ? now : -Infinity;
  }

  changing(now: number) {
    return now - this.changedAt < transitionMs;
  }

  palette(now: number): Palette {
    const t = smooth(0, transitionMs, now - this.changedAt);
    const to = toPalette(themes[this.index]);
    return {
      background: blend(this.from.background, to.background, t),
      ink: blend(this.from.ink, to.ink, t),
      stripe: blend(this.from.stripe, to.stripe, t),
      ribbon: blend(this.from.ribbon, to.ribbon, t),
      sparkle: blend(this.from.sparkle, to.sparkle, t),
    };
  }

  inks(now: number): Inks {
    const p = this.palette(now);
    return {
      background: css(p.background),
      ink: css(p.ink),
      stripe: css(p.stripe),
      ribbon: css(p.ribbon),
      sparkle: css(p.sparkle),
      box: css(blend(p.ink, p.background, .58)),
      stamp: css(blend(p.ribbon, p.ink, .35)),
      light: luminance(p.background) > 145,
      raw: p,
    };
  }
}
