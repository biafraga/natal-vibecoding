import { noise, smooth } from './math';

type Flake = { x: number; y: number; speed: number; phase: number; size: number; glyph: string };

/** Neve de símbolos no fundo. As posições vêm de ruído fixo, então não pesa nada. */
export class Snow {
  private flakes: Flake[] = Array.from({ length: 110 }, (_, i) => ({
    x: noise(i, 15),
    y: noise(i, 66),
    speed: 12 + noise(i, 43) * 29,
    phase: noise(i, 7) * 6,
    size: 6 + noise(i, 92) * 7,
    glyph: i % 11 === 0 ? '*' : i % 4 === 0 ? '+' : '·',
  })).sort((a, b) => Math.round(a.size) - Math.round(b.size)); // agrupa por tamanho: troca a fonte menos vezes

  /**
   * `view` é o retângulo visível em coordenadas da cena.
   * `hidden` diz se um ponto está atrás do presente (aí a neve não aparece).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    view: { x: number; y: number; w: number; h: number },
    time: number,
    reveal: number,
    ink: string,
    hidden: (x: number, y: number) => boolean,
  ) {
    if (reveal <= 0) return;
    ctx.save();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let font = 0;
    for (const flake of this.flakes) {
      const x = view.x + flake.x * view.w + 14 * Math.sin(time * .42 + flake.phase);
      const y = view.y + (flake.y * view.h + time * flake.speed) % view.h;
      if (hidden(x, y)) continue;
      const size = Math.round(flake.size);
      if (size !== font) {
        ctx.font = `${size}px "Courier New", Courier, monospace`;
        font = size;
      }
      ctx.globalAlpha = reveal * (.26 + .39 * (.5 + .5 * Math.sin(flake.phase + time)));
      ctx.fillText(flake.glyph, x, y);
    }
    ctx.restore();
  }
}

export const snowReveal = (age: number) => smooth(2.2, 2.7, age);
