import { smooth } from './math';
import type { Inks } from './theme';
import { sprites } from './sprites';

const debrisFont = 'bold 9.5px "Courier New", Courier, monospace';
const confettiFont = 'bold 15px "Courier New", Courier, monospace';

/** Qual cor do tema a partícula usa. */
export type Ink = 'ink' | 'stripe' | 'ribbon' | 'sparkle' | 'box';

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  glyph: string;
  ink: Ink;
  /** confete usa letra maior e sofre mais resistência do ar */
  confetti: boolean;
};

const gravity = 760;
const limitY = 1150;

/**
 * Letrinhas soltas voando (papel rasgado, fita, confete).
 * Cada uma some sozinha quando cai da tela ou termina a vida,
 * então a lista nunca cresce sem parar (isso deixava a versão antiga lenta).
 */
export class Particles {
  private items: Particle[] = [];
  max = 900;

  get count() { return this.items.length; }

  clear() { this.items.length = 0; }

  spawn(p: Omit<Particle, 'age' | 'rot'> & { rot?: number }) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({ ...p, rot: p.rot ?? 0, age: 0 });
  }

  step(dt: number) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.age += dt;
      if (p.confetti) {
        p.vx *= 1 - 1.6 * dt;
        p.vy = p.vy * (1 - 1.3 * dt) + gravity * .55 * dt;
      } else {
        p.vx *= 1 - .4 * dt;
        p.vy += gravity * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.age > p.life || p.y > limitY) {
        // troca com o último e remove: bem mais rápido que splice no meio da lista
        items[i] = items[items.length - 1];
        items.pop();
      }
    }
  }

  /**
   * Desenha cada letra copiando um sprite pronto (ver sprites.ts).
   * `k` é a escala total (cena x pixel ratio) e `ox/oy` o deslocamento em pixels do canvas.
   */
  draw(ctx: CanvasRenderingContext2D, inks: Inks, k: number, ox: number, oy: number) {
    if (!this.items.length) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const p of this.items) {
      const turn = ((Math.round(p.rot / (Math.PI / 4)) % 8) + 8) % 8;
      const sprite = p.confetti
        ? sprites.get(p.glyph, inks[p.ink], confettiFont, 15, k, 0, turn)
        : sprites.get(p.glyph, inks[p.ink], debrisFont, 9.5, k, 0, turn);
      const half = sprite.width / 2;
      ctx.globalAlpha = 1 - smooth(p.life * .55, p.life, p.age);
      // posição inteira: copia sem precisar suavizar pixels
      ctx.drawImage(sprite, Math.round(ox + p.x * k - half), Math.round(oy + p.y * k - half));
    }
    ctx.restore();
  }
}
