import { blend, clamp, css, noise, random, smooth, type Point } from './math';
import type { Particles } from './particles';
import type { Inks } from './theme';
import { sprites } from './sprites';

export const FONT = 'bold 9.5px "Courier New", Courier, monospace';
export const PITCH = 8.65;
export const CENTER_X = 450;

export const LID = { top: 352, rows: 8, left: 244, right: 656 };
export const BODY = { top: 430, rows: 33, left: 264, right: 636 };
export const lidBottom = LID.top + (LID.rows - 1) * PITCH;
export const bodyBottom = BODY.top + (BODY.rows - 1) * PITCH;
export const bowTop = 270;

const ribbonHalf = 21;
const bandY = 568;
const bandHalf = 13;
const knot = { x: CENTER_X, y: 336 };
const paperLetters = 'NATALFELIZNOELPRESENTE2026';
const scramble = 'AVWYX1470MNHKFT0237QZLNTX468';

const bodyStamp = [
  '+--------------------+',
  '|                    |',
  '|   PARA: VOCÊ       |',
  '|   DE: PAPAI NOEL   |',
  '|                    |',
  '+--------------------+',
];

type Layer = 'box' | 'stamp' | 'paper' | 'stripe' | 'ribbon';
const layers: Layer[] = ['box', 'stamp', 'paper', 'stripe', 'ribbon'];
type Part = 'body' | 'lid';
/** Escala total (cena x pixel ratio) e onde a cena começa, em pixels do canvas. */
export type View = { k: number; ox: number; oy: number };
const bodyRect = { left: BODY.left - 14, right: BODY.right + 14, top: BODY.top - 9, bottom: bodyBottom + 9 };
const glowRect = { left: LID.left - 20, right: LID.right + 20, top: bowTop - 20, bottom: bodyBottom + 14 };
const bowRect = { left: 326, right: 574, top: 258, bottom: 360 };
const bowFont = 'bold 11px "Courier New", Courier, monospace';
type Blit = { canvas: HTMLCanvasElement; x: number; y: number; sceneX: number; sceneY: number };
const lidRect = { left: LID.left - 14, right: LID.right + 14, top: LID.top - 9, bottom: lidBottom + 9 };

type Cell = {
  x: number;
  y: number;
  col: number;
  row: number;
  paper: boolean;
  ribbon: boolean;
  stripe: boolean;
  stamp: boolean;
  glyph: string;
  ribbonGlyph: string;
  boxGlyph: string;
  seed: number;
};

type Row = { y: number; lid: boolean; x0: number; cells: Cell[]; buffers: Record<Layer, string[]> };
type Bead = Point & { glyph: string; seed: number; attached: boolean };
type Pending = { at: number; kind: 'paper' | 'ribbon' | 'bead'; cell?: Cell; bead?: Bead; vx: number; vy: number; fly: boolean };

function ellipse(p: Point, cx: number, cy: number, rx: number, ry: number, rotation: number) {
  const dx = p.x - cx;
  const dy = p.y - cy;
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  const u = (dx * c + dy * s) / rx;
  const v = (-dx * s + dy * c) / ry;
  return Math.sqrt(u * u + v * v);
}

export class Gift {
  rows: Row[] = [];
  bow: Bead[] = [];
  paperTotal = 0;
  paperLeft = 0;
  hover = 0;
  private hoverTarget = 0;
  private advance = 5.72;
  private pending: Pending[] = [];
  private wobble = 0;
  private wobbleSpeed = 0;
  private nextMutation = 0;
  private gradients = new WeakMap<CanvasRenderingContext2D, { key: string; paper: CanvasGradient; stripe: CanvasGradient }>();
  private caches: Partial<Record<Part, { canvas: HTMLCanvasElement; key: string; at: number }>> = {};
  private dirtyRows: Record<Part, Set<number>> = { body: new Set(), lid: new Set() };
  private bowCache = { canvas: document.createElement('canvas'), key: '', at: 0 };
  private bowDirty = true;
  private glowCache = { canvas: document.createElement('canvas'), key: '' };
  private ribbonTotal = 0;
  private ribbonCount = 0;

  constructor(ctx: CanvasRenderingContext2D) {
    ctx.font = FONT;
    this.advance = ctx.measureText('M').width || 5.72;
  }

  /** Monta (ou remonta) o presente inteiro. `seed` muda o desenho do papel. */
  build(seed: number) {
    this.rows = [];
    this.pending = [];
    this.paperTotal = 0;
    this.wobble = this.wobbleSpeed = 0;
    this.addRows(LID.top, LID.rows, LID.left, LID.right, true, seed);
    this.addRows(BODY.top, BODY.rows, BODY.left, BODY.right, false, seed);
    this.paperLeft = this.paperTotal;
    this.dirtyRows = { body: new Set(), lid: new Set() };
    this.caches = {};
    this.bowCache.key = '';
    this.glowCache.key = '';
    this.placeStamps();
    this.buildBow();
    this.ribbonTotal = this.ribbonCount =
      this.rows.reduce((n, row) => n + row.cells.filter(c => c.ribbon).length, 0) + this.bow.length;
  }

  private addRows(top: number, count: number, left: number, right: number, lid: boolean, seed: number) {
    const cols = Math.floor((right - left) / this.advance);
    const x0 = CENTER_X - cols * this.advance / 2;
    for (let r = 0; r < count; r++) {
      const row = this.rows.length;
      const y = top + r * PITCH;
      const cells: Cell[] = [];
      for (let col = 0; col < cols; col++) {
        const x = x0 + (col + .5) * this.advance;
        const inVertical = Math.abs(x - CENTER_X) <= ribbonHalf;
        const inBand = !lid && Math.abs(y - bandY) <= bandHalf;
        const stripe = Math.floor((x + y + seed * 13) / 34) % 2 === 0;
        const edge = col === 0 || col === cols - 1 || r === 0 || r === count - 1;
        cells.push({
          x, y, col, row,
          paper: true,
          ribbon: inVertical || inBand,
          stripe,
          stamp: false,
          glyph: stripe ? 'HO'[col % 2] : paperLetters[Math.floor(noise(col * 1.3 + seed, row * 2.1) * paperLetters.length)],
          ribbonGlyph: this.ribbonGlyph(x, y, col, r, inVertical, inBand),
          boxGlyph: edge ? (r === 0 || r === count - 1 ? '-' : '|') : noise(col, row + 50) > .86 ? '/' : r % 2 ? ':' : '.',
          seed: noise(col + seed * 3, row + 11),
        });
        this.paperTotal++;
      }
      const buffers = Object.fromEntries(layers.map(layer => [layer, new Array<string>(cols).fill(' ')])) as Record<Layer, string[]>;
      this.rows.push({ y, lid, x0, cells, buffers });
    }
  }

  private ribbonGlyph(x: number, y: number, col: number, r: number, vertical: boolean, band: boolean) {
    if (vertical && band) return '#';
    if (vertical) {
      const rel = (x - (CENTER_X - ribbonHalf)) / (ribbonHalf * 2);
      if (rel < .14 || rel > .86) return '|';
      if (Math.abs(rel - .5) < .16) return r % 2 ? '*' : '+';
      return ':';
    }
    const rel = (y - (bandY - bandHalf)) / (bandHalf * 2);
    if (rel < .2 || rel > .8) return '=';
    return col % 3 === 0 ? '+' : '-';
  }

  /** As etiquetas escondidas embaixo do papel, que aparecem quando você rasga. */
  private placeStamps() {
    const write = (text: string, y: number) => {
      const row = this.rows.find(r => Math.abs(r.y - y) < PITCH / 2);
      if (!row) return;
      const start = Math.round(row.cells.length / 2 - text.length / 2);
      [...text].forEach((ch, i) => {
        const cell = row.cells[start + i];
        if (!cell) return;
        cell.boxGlyph = ch;
        cell.stamp = ch !== ' ';
      });
    };
    bodyStamp.forEach((line, i) => write(line, bandY + (i - (bodyStamp.length - 1) / 2) * PITCH));
  }

  private buildBow() {
    this.bow = [];
    let i = 0;
    for (let y = bowTop; y <= 348; y += 5.6) {
      for (let x = 342; x <= 558; x += 6) {
        const p = { x, y };
        const knotD = ellipse(p, knot.x, knot.y, 13, 10, 0);
        const left = ellipse(p, CENTER_X - 48, 314, 50, 25, .36);
        const right = ellipse(p, CENTER_X + 48, 314, 50, 25, -.36);
        const inLoop = (left > .6 && left <= 1) || (right > .6 && right <= 1);
        if (knotD <= 1) {
          this.bow.push({ x, y, glyph: '@', seed: noise(i++, 4), attached: true });
        } else if (inLoop && knotD > 1.35) {
          this.bow.push({ x, y, glyph: noise(x, y) > .3 ? '*' : '+', seed: noise(i++, 4), attached: true });
        }
      }
    }
  }

  private markDirty(cell: Cell) {
    this.dirtyRows[this.rows[cell.row].lid ? 'lid' : 'body'].add(cell.row);
  }

  /** Empurrão de lado (quando clica fora do laço, por exemplo). */
  kick(speed: number) { this.wobbleSpeed += speed; }

  /** Quanto cada altura do presente está deslocada pelo balanço. */
  shift(y: number) {
    return this.wobble * clamp((bodyBottom - y) / (bodyBottom - bowTop), 0, 1);
  }

  setHover(on: boolean) { this.hoverTarget = on ? 1 : 0; }

  contains(p: Point, lidPresent = true) {
    const x = p.x - this.shift(p.y);
    const inBody = x > BODY.left - 8 && x < BODY.right + 8 && p.y > BODY.top - 8 && p.y < bodyBottom + 8;
    const inLid = lidPresent && x > LID.left - 8 && x < LID.right + 8 && p.y > LID.top - 8 && p.y < lidBottom + 8;
    return inBody || inLid;
  }

  hitBow(p: Point) {
    const x = p.x - this.shift(p.y);
    if (Math.abs(x - CENTER_X) < 112 && p.y > bowTop - 14 && p.y < LID.top + 4) return true;
    return Math.abs(x - CENTER_X) < ribbonHalf + 6 && p.y > LID.top - 6 && p.y < bodyBottom + 6;
  }

  get ribbonAttached() { return this.bow.some(b => b.attached); }

  /** Desamarra: fita e laço saem voando a partir do nó, como se alguém puxasse. */
  untie(now: number) {
    for (const bead of this.bow) {
      const d = Math.hypot(bead.x - knot.x, bead.y - knot.y);
      this.pending.push({
        at: now + d * 2.2 + bead.seed * 60, kind: 'bead', bead, fly: true,
        vx: (bead.x - knot.x) * random(2.5, 4.5), vy: random(-260, -150),
      });
    }
    for (const row of this.rows) for (const cell of row.cells) {
      if (!cell.ribbon) continue;
      const d = Math.hypot(cell.x - knot.x, cell.y - knot.y);
      const side = Math.sign(cell.x - CENTER_X) || (Math.random() < .5 ? -1 : 1);
      this.pending.push({
        at: now + 90 + d * 1.15 + cell.seed * 90, kind: 'ribbon', cell,
        // só metade sai voando; o resto some na onda (menos coisa pra desenhar)
        fly: cell.seed > .6,
        vx: side * random(30, 140), vy: random(-230, -90),
      });
    }
  }

  /** Rasga o papel num círculo em volta de `p`. Devolve quantas letras saíram. */
  tear(p: Point, radius: number, pointer: Point, particles: Particles) {
    let torn = 0;
    // limita a força do arrasto pra as letras não voarem longe demais
    const velocity = { x: clamp(pointer.x, -700, 700), y: clamp(pointer.y, -700, 700) };
    const local = { x: p.x - this.shift(p.y), y: p.y };
    for (const row of this.rows) {
      if (Math.abs(row.y - local.y) > radius) continue;
      for (const cell of row.cells) {
        if (!cell.paper || cell.ribbon) continue;
        const d = Math.hypot(cell.x - local.x, cell.y - local.y);
        // borda irregular: cada letra tem um limite um pouco diferente
        if (d > radius * (.62 + cell.seed * .62)) continue;
        this.detachPaper(cell, velocity.x * .35 + (cell.x - local.x) * random(1.5, 3.5),
          velocity.y * .35 - random(60, 190), particles);
        torn++;
      }
    }
    return torn;
  }

  /** Arranca todo o papel que sobrou, numa onda que sai de `from`. */
  tearAll(from: Point, now: number) {
    for (const row of this.rows) for (const cell of row.cells) {
      if (!cell.paper) continue;
      const d = Math.hypot(cell.x - from.x, cell.y - from.y);
      this.pending.push({
        at: now + d * 1.1 + cell.seed * 140, kind: 'paper', cell, fly: cell.seed > .62,
        vx: (cell.x - from.x) * random(.6, 1.6), vy: random(-220, -60),
      });
    }
  }

  get busy() { return this.pending.length > 0; }

  private detachPaper(cell: Cell, vx: number, vy: number, particles?: Particles) {
    if (!cell.paper) return;
    cell.paper = false;
    this.paperLeft--;
    this.markDirty(cell);
    particles?.spawn({
      x: cell.x + this.shift(cell.y), y: cell.y, vx, vy, spin: random(-7, 7), life: random(1.2, 2.2),
      glyph: cell.glyph, ink: cell.stripe ? 'stripe' : 'ink', confetti: false,
    });
  }

  step(dt: number, now: number, particles: Particles, reduced: boolean) {
    // fila de letras programadas pra sair (desamarrar e arrancar o resto)
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const job = this.pending[i];
      if (job.at > now) continue;
      this.pending[i] = this.pending[this.pending.length - 1];
      this.pending.pop();
      if (job.kind === 'paper' && job.cell) {
        this.detachPaper(job.cell, job.vx, job.vy, job.fly ? particles : undefined);
      } else if (job.kind === 'ribbon' && job.cell?.ribbon) {
        job.cell.ribbon = false;
        this.ribbonCount--;
        this.markDirty(job.cell);
        if (!reduced && job.fly) particles.spawn({
          x: job.cell.x + this.shift(job.cell.y), y: job.cell.y, vx: job.vx, vy: job.vy, spin: random(-5, 5),
          life: random(1.1, 1.9), glyph: job.cell.ribbonGlyph, ink: 'ribbon', confetti: false,
        });
      } else if (job.kind === 'bead' && job.bead?.attached) {
        job.bead.attached = false;
        this.ribbonCount--;
        this.bowDirty = true;
        if (!reduced) particles.spawn({
          x: job.bead.x + this.shift(job.bead.y), y: job.bead.y, vx: job.vx, vy: job.vy, spin: random(-6, 6),
          life: random(1.2, 2), glyph: job.bead.glyph, ink: 'ribbon', confetti: false,
        });
      }
    }

    // balanço de mola
    const acceleration = -this.wobble * 170 - this.wobbleSpeed * 7.5;
    this.wobbleSpeed += acceleration * dt;
    this.wobble += this.wobbleSpeed * dt;
    if (reduced) this.wobble = this.wobbleSpeed = 0;
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 10);

    // algumas letras do papel trocam sozinhas, pra parecer texto vivo
    if (!reduced && now >= this.nextMutation) {
      this.nextMutation = now + 110;
      for (let i = 0; i < 16; i++) {
        const row = this.rows[Math.floor(Math.random() * this.rows.length)];
        const cell = row.cells[Math.floor(Math.random() * row.cells.length)];
        if (cell.stripe || !cell.paper || cell.ribbon) continue;
        cell.glyph = paperLetters[Math.floor(Math.random() * paperLetters.length)];
        this.markDirty(cell);
      }
    }
  }

  /** Gradientes deixam um lado do presente mais claro (volume). Um por canvas, recriado só quando a cor muda. */
  private paint(ctx: CanvasRenderingContext2D, inks: Inks) {
    const key = inks.ink + inks.stripe + inks.background;
    const cached = this.gradients.get(ctx);
    if (cached?.key === key) return cached;
    const make = (colour: typeof inks.raw.ink) => {
      const g = ctx.createLinearGradient(LID.left, 0, LID.right, 0);
      g.addColorStop(0, css(colour));
      g.addColorStop(.55, css(blend(colour, inks.raw.background, .12)));
      g.addColorStop(1, css(blend(colour, inks.raw.background, .4)));
      return g;
    };
    const result = { key, paper: make(inks.raw.ink), stripe: make(inks.raw.stripe) };
    this.gradients.set(ctx, result);
    return result;
  }

  /** Desenha as linhas (da tampa ou do corpo) em qualquer canvas: o da tela ou o de cache. */
  private drawRows(ctx: CanvasRenderingContext2D, lidRows: boolean, inks: Inks, alpha: number, only?: Set<number>) {
    const gradients = this.paint(ctx, inks);
    ctx.font = FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let index = 0; index < this.rows.length; index++) {
      const row = this.rows[index];
      if (row.lid !== lidRows || (only && !only.has(index))) continue;
      const b = row.buffers;
      for (const layer of layers) b[layer].fill(' ');
      for (let i = 0; i < row.cells.length; i++) {
        const cell = row.cells[i];
        if (cell.ribbon) b.ribbon[i] = cell.ribbonGlyph;
        else if (cell.paper) (cell.stripe ? b.stripe : b.paper)[i] = cell.glyph;
        else if (cell.stamp) b.stamp[i] = cell.boxGlyph;
        else b.box[i] = cell.boxGlyph;
      }
      const x = row.x0;
      const depth = row.lid ? .97 : 1 - (row.y - BODY.top) / (bodyBottom - BODY.top) * .2;
      for (const layer of layers) {
        const text = b[layer].join('');
        if (!text.trim()) continue;
        ctx.globalAlpha = alpha * depth;
        ctx.shadowBlur = 0;
        if (layer === 'paper') ctx.fillStyle = gradients.paper;
        else if (layer === 'stripe') ctx.fillStyle = gradients.stripe;
        else if (layer === 'box') ctx.fillStyle = inks.box;
        else if (layer === 'stamp') ctx.fillStyle = inks.stamp;
        else ctx.fillStyle = inks.ribbon;
        ctx.fillText(text, x, row.y);
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  /**
   * Cache: o presente parado vira uma imagem guardada, e a tela só copia essa imagem.
   * Ela é refeita quando alguma letra muda (rasgo, fita, troca de letra, tema ou tamanho da tela).
   */
  private cached(part: Part, inks: Inks, view: View) {
    const r = part === 'lid' ? lidRect : bodyRect;
    const devX = view.ox + r.left * view.k;
    const devY = view.oy + r.top * view.k;
    const fx = devX - Math.floor(devX);
    const fy = devY - Math.floor(devY);
    const key = [view.k.toFixed(4), fx.toFixed(3), fy.toFixed(3), inks.ink, inks.stripe, inks.ribbon, inks.box, inks.stamp].join('|');
    let cache = this.caches[part];
    if (!cache) cache = this.caches[part] = { canvas: document.createElement('canvas'), key: '', at: 0 };
    const width = Math.ceil((r.right - r.left) * view.k) + 2;
    const height = Math.ceil((r.bottom - r.top) * view.k) + 2;
    const c = cache.canvas.getContext('2d')!;
    const rows = this.dirtyRows[part];
    if (cache.key !== key || (rows.size > 10 && performance.now() - cache.at > 50)) {
      // mudou tamanho, posição, cor, ou muitas linhas de uma vez: refaz tudo
      cache.at = performance.now();
      if (cache.canvas.width !== width || cache.canvas.height !== height) {
        cache.canvas.width = width;
        cache.canvas.height = height;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, width, height);
      c.setTransform(view.k, 0, 0, view.k, fx - r.left * view.k, fy - r.top * view.k);
      this.drawRows(c, part === 'lid', inks, 1);
      cache.key = key;
      rows.clear();
    } else if (rows.size && performance.now() - cache.at > 30) {
      // só algumas letras mudaram: apaga e redesenha apenas aquelas linhas
      cache.at = performance.now();
      c.setTransform(view.k, 0, 0, view.k, fx - r.left * view.k, fy - r.top * view.k);
      for (const index of rows) {
        const y = this.rows[index].y;
        c.save();
        c.beginPath();
        c.rect(r.left - 2, y - PITCH / 2, r.right - r.left + 4, PITCH);
        c.clip();
        c.clearRect(r.left - 2, y - PITCH / 2, r.right - r.left + 4, PITCH);
        // as vizinhas também, porque o brilho da fita delas pode encostar nesta faixa
        this.drawRows(c, part === 'lid', inks, 1, new Set([index - 1, index, index + 1]));
        c.restore();
      }
      rows.clear();
    }
    return { canvas: cache.canvas, x: Math.floor(devX), y: Math.floor(devY), sceneX: r.left - fx / view.k, sceneY: r.top - fy / view.k };
  }

  /** Os brilhinhos que acendem letras do papel: sprites com brilho pronto, copiados por cima. */
  private drawGlints(ctx: CanvasRenderingContext2D, inks: Inks, time: number, view: View, lidRows: boolean) {
    if (time <= 0) return;
    const sweep = 120 + ((time % 5.2) / 5.2) * 1000;
    const tick = Math.floor(time * 7);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const row of this.rows) {
      if (row.lid !== lidRows) continue;
      const shift = this.shift(row.y);
      for (const cell of row.cells) {
        if (!cell.paper || cell.ribbon) continue;
        const u = cell.x + (cell.y - 350) * .8;
        const lit = (Math.abs(u - sweep) < 9 && noise(cell.seed * 97, tick) > .4) || noise(cell.col + tick * 7.1, cell.row) > .9965;
        if (!lit) continue;
        const sprite = sprites.get(cell.glyph, inks.sparkle, FONT, 9.5, view.k, 6);
        ctx.drawImage(sprite, Math.round(view.ox + (cell.x + shift) * view.k - sprite.width / 2),
          Math.round(view.oy + cell.y * view.k - sprite.height / 2));
      }
    }
    ctx.restore();
  }

  /**
   * O brilho da fita e do laço, calculado UMA vez e guardado.
   * Desenhar brilho (shadowBlur) letra por letra a cada quadro era o que mais travava.
   * Truque: a letra é desenhada fora da imagem e só a "sombra" cai dentro, então fica só o brilho.
   */
  private glowImage(inks: Inks, view: View): Blit {
    const r = glowRect;
    const devX = view.ox + r.left * view.k;
    const devY = view.oy + r.top * view.k;
    const fx = devX - Math.floor(devX);
    const fy = devY - Math.floor(devY);
    const key = [view.k.toFixed(4), fx.toFixed(3), fy.toFixed(3), inks.ribbon, this.ribbonTotal].join('|');
    const cache = this.glowCache;
    if (cache.key !== key) {
      cache.key = key;
      const width = Math.ceil((r.right - r.left) * view.k) + 2;
      const height = Math.ceil((r.bottom - r.top) * view.k) + 2;
      cache.canvas.width = width;
      cache.canvas.height = height;
      const c = cache.canvas.getContext('2d')!;
      const away = 10000;
      c.setTransform(view.k, 0, 0, view.k, fx - r.left * view.k - away * view.k, fy - r.top * view.k);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = inks.ribbon;
      c.shadowColor = inks.ribbon;
      c.shadowOffsetX = away * view.k;
      c.shadowBlur = 4 * view.k;
      c.font = FONT;
      for (const row of this.rows) for (const cell of row.cells) if (cell.ribbon) c.fillText(cell.ribbonGlyph, cell.x, cell.y);
      c.font = bowFont;
      c.shadowBlur = 5 * view.k;
      for (const bead of this.bow) c.fillText(bead.glyph, bead.x, bead.y);
    }
    return { canvas: cache.canvas, x: Math.floor(devX), y: Math.floor(devY), sceneX: r.left - fx / view.k, sceneY: r.top - fy / view.k };
  }

  /**
   * O balanço é uma inclinação (quanto mais alto, mais anda pro lado).
   * Isso é exatamente um "shear", então dá pra inclinar a imagem pronta em vez de redesenhar letra por letra.
   */
  private shear(ctx: CanvasRenderingContext2D) {
    const height = bodyBottom - bowTop;
    ctx.transform(1, 0, -this.wobble / height, 1, this.wobble * bodyBottom / height, 0);
  }

  private blit(ctx: CanvasRenderingContext2D, image: Blit, view: View, still: boolean) {
    ctx.save();
    if (still) {
      // parado: copia pixel por pixel, fica nítido
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(image.canvas, image.x, image.y);
    } else {
      this.shear(ctx);
      ctx.drawImage(image.canvas, image.sceneX, image.sceneY, image.canvas.width / view.k, image.canvas.height / view.k);
    }
    ctx.restore();
  }

  /**
   * Desenha o presente montado.
   * `lid` diz quanto a tampa já subiu (0 fechada, 1 longe).
   */
  draw(ctx: CanvasRenderingContext2D, inks: Inks, time: number, view: View, lid: number) {
    const still = Math.abs(this.wobble) < .02 && Math.abs(this.wobbleSpeed) < .2;

    // brilho da fita: vai sumindo conforme a fita sai
    const ribbonLeft = this.ribbonTotal ? this.ribbonCount / this.ribbonTotal : 0;
    if (ribbonLeft > 0 && lid === 0) {
      ctx.save();
      ctx.globalAlpha = ribbonLeft;
      this.blit(ctx, this.glowImage(inks, view), view, still);
      ctx.restore();
    }

    this.blit(ctx, this.cached('body', inks, view), view, still);
    this.drawGlints(ctx, inks, time, view, false);

    if (lid > 0 && lid < 1) {
      // a tampa voa girando e some
      const pivot = { x: CENTER_X, y: (LID.top + lidBottom) / 2 };
      ctx.save();
      ctx.translate(pivot.x + lid * 120, pivot.y - lid * 330);
      ctx.rotate(lid * .55);
      ctx.translate(-pivot.x, -pivot.y);
      ctx.globalAlpha = 1 - smooth(.35, 1, lid);
      const top = this.cached('lid', inks, view);
      ctx.drawImage(top.canvas, top.sceneX, top.sceneY, top.canvas.width / view.k, top.canvas.height / view.k);
      ctx.restore();
    } else if (lid === 0) {
      this.blit(ctx, this.cached('lid', inks, view), view, still);
      this.drawGlints(ctx, inks, time, view, true);
    }

    if (this.bow.some(b => b.attached)) this.drawBow(ctx, inks, time, view, still);
  }

  /** O laço também fica pronto numa imagem; só é refeito quando perde pedaços. */
  private bowImage(inks: Inks, view: View): Blit {
    const r = bowRect;
    const devX = view.ox + r.left * view.k;
    const devY = view.oy + r.top * view.k;
    const fx = devX - Math.floor(devX);
    const fy = devY - Math.floor(devY);
    const key = [view.k.toFixed(4), fx.toFixed(3), fy.toFixed(3), inks.ribbon].join('|');
    const cache = this.bowCache;
    const now = performance.now();
    if (cache.key !== key || (this.bowDirty && now - cache.at > 30)) {
      cache.at = now;
      cache.key = key;
      this.bowDirty = false;
      const width = Math.ceil((r.right - r.left) * view.k) + 2;
      const height = Math.ceil((r.bottom - r.top) * view.k) + 2;
      if (cache.canvas.width !== width || cache.canvas.height !== height) {
        cache.canvas.width = width;
        cache.canvas.height = height;
      }
      const c = cache.canvas.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, width, height);
      c.setTransform(view.k, 0, 0, view.k, fx - r.left * view.k, fy - r.top * view.k);
      c.font = bowFont;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = inks.ribbon;
      for (const bead of this.bow) if (bead.attached) c.fillText(bead.glyph, bead.x, bead.y);
    }
    return { canvas: cache.canvas, x: Math.floor(devX), y: Math.floor(devY), sceneX: r.left - fx / view.k, sceneY: r.top - fy / view.k };
  }

  private drawBow(ctx: CanvasRenderingContext2D, inks: Inks, time: number, view: View, still: boolean) {
    const image = this.bowImage(inks, view);
    // quando o mouse passa por cima, o laço "respira"
    const breathe = 1 + this.hover * (.05 + .02 * Math.sin(time * 9));
    ctx.save();
    ctx.globalAlpha = .9 + .1 * Math.cos(time * 1.6);
    if (still && this.hover < .01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(image.canvas, image.x, image.y);
    } else {
      this.shear(ctx);
      ctx.translate(knot.x, knot.y);
      ctx.scale(breathe, breathe);
      ctx.translate(-knot.x, -knot.y);
      ctx.drawImage(image.canvas, image.sceneX, image.sceneY, image.canvas.width / view.k, image.canvas.height / view.k);
    }
    ctx.restore();
  }

  /** Abertura: as letras caem do céu e se encaixam no lugar. `age` em segundos. */
  drawOpening(ctx: CanvasRenderingContext2D, inks: Inks, age: number, view: View) {
    const { k, ox, oy } = view;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const row of this.rows) {
      for (const cell of row.cells) {
        const lane = Math.floor(cell.x / 10);
        const leader = noise(lane, 13);
        const start = .05 + leader * .42 + (1 - cell.y / 800) * .12 + cell.seed * .1;
        const progress = clamp((age - start) / (.95 + leader * .2 + cell.seed * .12), 0, 1);
        if (progress === 0) continue;
        const land = 1 - (1 - progress) ** 2.4;
        const drift = (noise(lane, 30) - .5) * (220 + 100 * cell.seed);
        const originY = -60 - leader * 320 + cell.y * .45;
        const settled = progress > .84;
        const glyph = !settled ? scramble[(Math.floor(cell.x + cell.y + age * 9)) % scramble.length]
          : cell.ribbon ? cell.ribbonGlyph : cell.glyph;
        const colour = cell.ribbon ? inks.ribbon : cell.stripe ? inks.stripe : inks.ink;
        const sprite = sprites.get(glyph, colour, FONT, 9.5, k);
        const x = cell.x + drift * (1 - smooth(0, .83, progress));
        const y = originY + (cell.y - originY) * land;
        ctx.globalAlpha = smooth(0, .13, progress) * (.4 + .6 * land);
        ctx.drawImage(sprite, Math.round(ox + x * k - sprite.width / 2), Math.round(oy + y * k - sprite.height / 2));
      }
    }
    // o laço chega por último, se juntando a partir de pontinhos espalhados
    this.bow.forEach((bead, i) => {
      const enter = 1.7 + bead.seed * .4;
      const progress = smooth(enter, enter + .32, age);
      if (progress <= 0) return;
      const angle = noise(i, 54) * Math.PI * 2;
      const distance = (30 + bead.seed * 90) * (1 - progress);
      const sprite = sprites.get(bead.glyph, inks.ribbon, bowFont, 11, k, 4);
      ctx.globalAlpha = progress;
      ctx.drawImage(sprite, ox + (bead.x + Math.cos(angle) * distance) * k - sprite.width / 2,
        oy + (bead.y + Math.sin(angle) * distance) * k - sprite.height / 2);
    });
    ctx.restore();
  }
}
