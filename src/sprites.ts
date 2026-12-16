/**
 * Cada letra numa cor vira uma imagenzinha pronta (um "sprite").
 * Copiar uma imagem pronta é bem mais rápido do que desenhar texto girado,
 * e é isso que deixa as centenas de letras voando leves.
 */
export class Sprites {
  private map = new Map<string, HTMLCanvasElement>();
  private scale = 0;

  /** `turn` vai de 0 a 7: a letra já sai girada em passos de 45°, aí desenhar é só copiar. */
  get(glyph: string, colour: string, font: string, size: number, k: number, glow = 0, turn = 0) {
    if (k !== this.scale || this.map.size > 2500) {
      // mudou o zoom da tela, ou o tema está trocando de cor: começa de novo
      this.map.clear();
      this.scale = k;
    }
    const key = `${glyph}|${colour}|${font}|${glow}|${turn}`;
    let sprite = this.map.get(key);
    if (!sprite) {
      const pad = Math.ceil(glow * k * 1.5);
      const side = Math.ceil(size * k * 1.35) + pad * 2 + 2;
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = side;
      const g = sprite.getContext('2d')!;
      g.setTransform(k, 0, 0, k, side / 2, side / 2);
      if (turn) g.rotate(turn * Math.PI / 4);
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = colour;
      if (glow) {
        g.shadowColor = colour;
        g.shadowBlur = glow * k;
      }
      g.fillText(glyph, 0, 0);
      this.map.set(key, sprite);
    }
    return sprite;
  }
}

export const sprites = new Sprites();
