import { BODY, CENTER_X, FONT, PITCH } from './gift';
import { blend, css, easeOutBack, noise, smooth } from './math';
import { sprites } from './sprites';
import type { Inks } from './theme';

/*
 * As surpresas são desenhadas do mesmo jeito que o presente: uma grade de letras.
 * Cada desenho é uma função que responde "o que tem neste ponto?" (corpo, olho,
 * cachecol...). A grade pergunta isso pra cada letrinha e pinta com a cor certa.
 */

type Kind = 'body' | 'warm' | 'shade' | 'accent' | 'ribbon' | 'spark';
type Hit = { kind: Kind | 'hole'; glyph?: string } | null;

type Design = {
  caption: string;
  big?: boolean;
  /** letras que preenchem o corpo, lidas em sequência */
  word: string;
  /** topo do desenho e meia largura, em coordenadas da cena */
  top: number;
  half: number;
  hit: (x: number, y: number) => Hit;
};

const floor = BODY.top;
const scrambleLetters = 'AVWYX1470MNHKFT0237QZLNTX468';

/* ---------- formas básicas ---------- */

const circle = (x: number, y: number, cx: number, cy: number, r: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const ellipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const box = (x: number, y: number, left: number, top: number, right: number, bottom: number) =>
  x >= left && x <= right && y >= top && y <= bottom;

function capsule(x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) <= r;
}

function triangle(x: number, y: number, a: number[], b: number[], c: number[]) {
  const s = (p: number[], q: number[]) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]);
  const d1 = s(a, b);
  const d2 = s(b, c);
  const d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

/** Um único quadradinho da grade (olho, botão...). */
let cellW = 5.72;
const dot = (x: number, y: number, cx: number, cy: number) => Math.abs(x - cx) < cellW * .52 && Math.abs(y - cy) < PITCH * .52;

/** Espelha pro lado direito, pra desenhar coisas simétricas uma vez só. */
const mirror = (x: number) => CENTER_X + Math.abs(x - CENTER_X);

/* ---------- os desenhos ---------- */

const cat: Design = {
  caption: 'Miau! Feliz Natal!',
  word: 'MIAU',
  top: 200,
  half: 134,
  hit(x, y) {
    const X = mirror(x);
    if (dot(X, y, CENTER_X + 4 * cellW, 279)) return { kind: 'spark', glyph: 'o' };
    if (ellipse(X, y, 474, 283, 10, 9.5)) return { kind: 'hole' };
    if (Math.abs(x - CENTER_X) < cellW * 1.1 && y > 296 && y < 305) return { kind: 'accent', glyph: 'v' };
    if (dot(x, y, CENTER_X, 308)) return { kind: 'shade', glyph: 'w' };
    if (capsule(X, y, 494, 300, 545, 291, 2.4) || capsule(X, y, 494, 309, 545, 314, 2.4)) return { kind: 'shade', glyph: '-' };
    if (triangle(X, y, [492, 250], [495, 218], [474, 238])) return { kind: 'accent' };
    if (y >= 326 && y <= 338 && Math.abs(x - CENTER_X) < 44) return { kind: 'ribbon', glyph: '=' };
    if (circle(x, y, CENTER_X, 346, 6.5)) return { kind: 'spark', glyph: '@' };
    const head = ellipse(x, y, CENTER_X, 282, 60, 46) || triangle(X, y, [504, 264], [495, 203], [452, 240]);
    if (head) {
      // listrinhas de gato tigrado na testa
      if (y > 240 && y < 260 && Math.abs(x - CENTER_X) < 16 && Math.round((x - CENTER_X) / cellW) % 2 === 0) return { kind: 'shade' };
      return { kind: 'body' };
    }
    if (ellipse(x, y, CENTER_X, 394, 76, 64)) {
      const stripe = (y + Math.abs(x - CENTER_X) * .55) % 24 < 6 && Math.abs(x - CENTER_X) > 36;
      return { kind: stripe ? 'shade' : 'body' };
    }
    // rabo: o pedaço da ponta é colorido
    if (capsule(x, y, 566, 336, 574, 362, 8.5)) return { kind: 'accent' };
    if (capsule(x, y, 522, 420, 562, 398, 8.5) || capsule(x, y, 562, 398, 574, 362, 8.5)) return { kind: 'body' };
    return null;
  },
};

const snowman: Design = {
  caption: 'Um friozinho pra você!',
  word: 'NEVE',
  top: 205,
  half: 132,
  hit(rawX, y) {
    // boneco de neve gordinho: o desenho é esticado pros lados
    const x = CENTER_X + (rawX - CENTER_X) / 1.32;
    const X = mirror(x);
    if (dot(X, y, CENTER_X + 2 * cellW / 1.32, 263)) return { kind: 'hole' };
    for (const [sx, sy] of [[437, 281], [443, 285], [450, 287], [457, 285], [463, 281]]) if (dot(x, y, sx, sy)) return { kind: 'hole' };
    if (triangle(x, y, [452, 268], [490, 274], [452, 279])) return { kind: 'accent', glyph: '>' };
    for (const by of [316, 333, 350]) if (dot(x, y, CENTER_X, by)) return { kind: 'shade', glyph: '@' };
    if (box(x, y, 430, 228, 470, 237)) return { kind: 'ribbon', glyph: '=' };
    if (box(x, y, 418, 238, 482, 246) || box(x, y, 430, 206, 470, 238)) return { kind: 'shade' };
    if (box(x, y, 420, 288, 480, 298) || box(x, y, 462, 298, 476, 330)) return { kind: 'ribbon', glyph: y > 298 ? ':' : '=' };
    if (capsule(X, y, 482, 322, 522, 296, 2.6) || capsule(X, y, 522, 296, 532, 281, 2.2)) return { kind: 'shade', glyph: x > CENTER_X ? '/' : '\\' };
    for (const [sx, sy] of [[388, 232], [515, 216], [380, 318], [524, 372], [400, 380]]) if (dot(x, y, sx, sy)) return { kind: 'spark', glyph: '*' };
    const balls = [circle(x, y, CENTER_X, 271, 26), circle(x, y, CENTER_X, 331, 34), circle(x, y, CENTER_X, 404, 47)].filter(Boolean).length;
    if (balls >= 2) return { kind: 'hole' }; // a "costura" entre as bolas de neve
    if (balls === 1) return { kind: 'body' };
    return null;
  },
};

const cookie: Design = {
  caption: 'Um biscoito fresquinho!',
  word: 'BISCOITO',
  top: 214,
  half: 100,
  hit(x, y) {
    const X = mirror(x);
    if (dot(X, y, CENTER_X + 2 * cellW, 243)) return { kind: 'hole' };
    for (const [sx, sy] of [[438, 257], [444, 262], [450, 264], [456, 262], [462, 257]]) if (dot(x, y, sx, sy)) return { kind: 'hole' };
    if (dot(X, y, CENTER_X + 4 * cellW, 254)) return { kind: 'accent', glyph: 'o' };
    if (dot(x, y, CENTER_X, 287)) return { kind: 'spark', glyph: '@' };
    if (triangle(X, y, [452, 287], [470, 279], [470, 295])) return { kind: 'accent' };
    for (const by of [314, 332, 350]) if (dot(x, y, CENTER_X, by)) return { kind: 'accent', glyph: '@' };
    const arm = capsule(X, y, CENTER_X, 306, 512, 288, 15);
    const leg = capsule(X, y, 462, 362, 488, 428, 16);
    // glacê nos pulsos e tornozelos
    if (arm && X > 492 && X < 500) return { kind: 'spark', glyph: '~' };
    if (leg && y > 403 && y < 412) return { kind: 'spark', glyph: '~' };
    if (circle(x, y, CENTER_X, 250, 31) || ellipse(x, y, CENTER_X, 338, 42, 54) || arm || leg) return { kind: 'warm' };
    return null;
  },
};

const reindeer: Design = {
  caption: 'O Rodolfo passou pra te ver!',
  word: 'RENA',
  top: 206,
  half: 112,
  hit(x, y) {
    const X = mirror(x);
    if (dot(X, y, CENTER_X + 3 * cellW, 296)) return { kind: 'hole' };
    if (dot(X, y, CENTER_X + 3 * cellW, 287)) return { kind: 'spark', glyph: '.' };
    for (const [sx, sy] of [[444, 368], [450, 370], [456, 368]]) if (dot(x, y, sx, sy)) return { kind: 'hole' };
    // o nariz vermelho do Rodolfo, com um brilhinho
    if (dot(x, y, CENTER_X - cellW, 342)) return { kind: 'spark', glyph: '*' };
    if (ellipse(x, y, CENTER_X, 346, 13, 10)) return { kind: 'accent', glyph: '@' };
    // chifres
    if (capsule(X, y, 470, 264, 500, 216, 7) || capsule(X, y, 488, 240, 526, 226, 6) ||
      capsule(X, y, 526, 226, 534, 212, 5) || capsule(X, y, 498, 220, 486, 208, 5)) return { kind: 'shade' };
    if (triangle(X, y, [492, 284], [524, 268], [496, 300])) return { kind: 'accent' };
    if (triangle(X, y, [486, 278], [536, 258], [496, 304])) return { kind: 'body' };
    // cachecol
    if (y > 384 && y < 396 && Math.abs(x - CENTER_X) < 52) return { kind: 'ribbon', glyph: '=' };
    if (box(x, y, 472, 394, 486, 424)) return { kind: 'ribbon', glyph: ':' };
    if (ellipse(x, y, CENTER_X, 300, 44, 50) || ellipse(x, y, CENTER_X, 352, 31, 26) || ellipse(x, y, CENTER_X, 430, 60, 44)) {
      // focinho mais claro que a cabeça
      return { kind: ellipse(x, y, CENTER_X, 356, 27, 21) ? 'warm' : 'body' };
    }
    return null;
  },
};

const hat: Design = {
  caption: 'Ho ho ho! Agora você é o Noel.',
  word: 'HOHO',
  top: 218,
  half: 120,
  hit(x, y) {
    for (const [sx, sy] of [[364, 248], [356, 330], [548, 350], [420, 226]]) if (dot(x, y, sx, sy)) return { kind: 'spark', glyph: '+' };
    const fluffy = () => ({ kind: 'body' as const, glyph: 'oO@o'[Math.floor(noise(x, y) * 4)] });
    if (circle(x, y, 538, 268, 19)) return fluffy();
    if (box(x, y, 366, 384, 534, 424) && !(x < 372 && y < 390) && !(x > 528 && y < 390)) return fluffy();
    // o cone do gorro caindo pro lado, com a ponta molinha
    if (triangle(x, y, [376, 386], [524, 386], [468, 236]) || capsule(x, y, 470, 240, 528, 262, 13)) {
      const fold = (x - CENTER_X) * .35 + y;
      return { kind: fold % 34 < 4 ? 'shade' : 'accent' };
    }
    return null;
  },
};

const tree: Design = {
  caption: 'Uma árvore só pra você!',
  word: 'NATAL',
  top: 206,
  half: 96,
  hit(x, y) {
    if (circle(x, y, CENTER_X, 214, 9) || capsule(x, y, CENTER_X - 13, 214, CENTER_X + 13, 214, 2.5)) return { kind: 'spark', glyph: '*' };
    const balls: Array<[number, number, Kind]> = [
      [434, 276, 'ribbon'], [470, 266, 'accent'], [412, 326, 'accent'], [458, 316, 'ribbon'], [494, 330, 'ribbon'],
      [404, 386, 'ribbon'], [446, 372, 'accent'], [488, 384, 'accent'], [520, 392, 'ribbon'], [430, 244, 'accent'],
    ];
    for (const [bx, by, kind] of balls) if (dot(x, y, bx, by)) return { kind, glyph: '@' };
    const inTree = triangle(x, y, [450, 222], [400, 294], [500, 294]) || triangle(x, y, [450, 258], [384, 346], [516, 346]) ||
      triangle(x, y, [450, 306], [366, 404], [534, 404]);
    if (inTree) {
      // pisca-pisca: um festão em zigue-zague descendo a árvore
      if (capsule(x, y, 418, 288, 482, 272, 2.6) || capsule(x, y, 398, 338, 506, 316, 2.6) || capsule(x, y, 380, 398, 524, 372, 2.6)) {
        return { kind: 'warm', glyph: '~' };
      }
      return { kind: 'body' };
    }
    if (box(x, y, 436, 404, 464, 440)) return { kind: 'shade', glyph: '#' };
    return null;
  },
};

const cane: Design = {
  caption: 'Uma bengalinha docinha!',
  word: 'DOCE',
  top: 214,
  half: 96,
  hit(x, y) {
    for (const [sx, sy] of [[376, 250], [530, 330], [370, 380], [528, 226]]) if (dot(x, y, sx, sy)) return { kind: 'spark', glyph: '+' };
    // lacinho amarrado na bengala
    if (circle(x, y, 432, 330, 7)) return { kind: 'spark', glyph: '@' };
    const left = ellipse(x, y, 404, 326, 26, 13);
    const right = ellipse(x, y, 460, 326, 26, 13);
    if ((left && !ellipse(x, y, 404, 326, 12, 5)) || (right && !ellipse(x, y, 460, 326, 12, 5)) ||
      capsule(x, y, 426, 338, 410, 372, 5) || capsule(x, y, 438, 338, 454, 372, 5)) return { kind: 'ribbon' };
    // gancho de cima (meio anel) + cabo reto + pontinha do gancho
    const d = Math.hypot(x - 468, y - 262);
    const hook = y <= 262 && d >= 24 && d <= 48;
    const stick = capsule(x, y, 432, 262, 432, 440, 12);
    const tip = capsule(x, y, 504, 262, 504, 290, 12);
    if (hook || stick || tip) {
      // listras na diagonal, como bengala de verdade
      return { kind: (x + y) % 30 < 14 ? 'accent' : 'body' };
    }
    return null;
  },
};

const starPoints = Array.from({ length: 10 }, (_, i) => {
  const angle = -Math.PI / 2 + i * Math.PI / 5;
  const r = i % 2 ? 40 : 92;
  return [CENTER_X + Math.cos(angle) * r, 336 + Math.sin(angle) * r];
});
function inStar(x: number, y: number) {
  let inside = false;
  for (let i = 0, j = starPoints.length - 1; i < starPoints.length; j = i++) {
    const [xi, yi] = starPoints[i];
    const [xj, yj] = starPoints[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const messages = [
  'Que seu Natal seja cheio de carinho!',
  'Que não falte rabanada nem abraço.',
  'Seu presente: um Natal sem bug em produção.',
  'Você tá na lista dos bonzinhos!',
  'Que 2027 chegue cheio de coisa boa.',
];

const star = (caption: string): Design => ({
  caption,
  big: true,
  word: 'FELIZNATAL',
  top: 236,
  half: 112,
  hit(x, y) {
    if (circle(x, y, CENTER_X, 338, 11)) return { kind: 'spark', glyph: '*' };
    for (const [sx, sy] of [[362, 262], [548, 286], [366, 396], [536, 402], [556, 340]]) if (dot(x, y, sx, sy)) return { kind: 'spark', glyph: '+' };
    if (inStar(x, y)) return { kind: 'warm' };
    return null;
  },
});

/* ---------- sorteio ---------- */

const designs = [cat, snowman, cookie, reindeer, hat, tree, cane];

export type Surprise = Design;

/** Sorteia sem repetir até passar por todas as surpresas (7 desenhos + 1 mensagem). */
export class SurpriseBag {
  private bag: number[] = [];
  private last = -1;

  next(): Surprise {
    if (!this.bag.length) {
      this.bag = [...designs.keys(), designs.length].sort(() => Math.random() - .5);
      if (this.bag[this.bag.length - 1] === this.last) this.bag.reverse();
    }
    this.last = this.bag.pop()!;
    if (this.last < designs.length) return designs[this.last];
    return star(messages[Math.floor(Math.random() * messages.length)]);
  }
}

/* ---------- grade e desenho ---------- */

type Cell = { x: number; y: number; kind: Kind; glyph: string; settle: number; col: number };
type Row = { y: number; x0: number; cols: number; cells: Cell[] };
type Grid = { rows: Row[]; sparks: Cell[]; lines: string[]; captionFont: string; captionLine: number; captionTop: number; height: number };

const layers: Kind[] = ['shade', 'body', 'warm', 'accent', 'ribbon'];
const grids = new WeakMap<Design, Grid>();

function grid(ctx: CanvasRenderingContext2D, design: Design): Grid {
  const cached = grids.get(design);
  if (cached) return cached;
  ctx.font = FONT;
  cellW = ctx.measureText('M').width || 5.72;

  // colunas centradas no meio exato do presente, pra simetria perfeita
  const side = Math.floor(design.half / cellW);
  const cols = side * 2 + 1;
  const x0 = CENTER_X - (side + .5) * cellW;
  const rows: Row[] = [];
  const sparks: Cell[] = [];
  for (let y = floor - 6; y >= design.top - PITCH; y -= PITCH) {
    const cells: Cell[] = [];
    for (let c = 0; c < cols; c++) {
      const x = x0 + (c + .5) * cellW;
      const hit = design.hit(x, y);
      if (!hit || hit.kind === 'hole') continue;
      const cell: Cell = {
        x, y, col: c,
        kind: hit.kind,
        glyph: hit.glyph ?? design.word[(c + rows.length * 3) % design.word.length],
        settle: .25 + noise(c, rows.length + 7) * .55 + (floor - y) / 900,
      };
      if (hit.kind === 'spark') sparks.push(cell);
      else cells.push(cell);
    }
    rows.push({ y, x0, cols, cells });
  }

  const captionFont = design.big ? 'bold 22px "Courier New", Courier, monospace' : 'bold 19px "Courier New", Courier, monospace';
  const captionLine = design.big ? 28 : 25;
  ctx.font = captionFont;
  const lines = [''];
  for (const word of design.caption.split(' ')) {
    const attempt = `${lines[lines.length - 1]} ${word}`.trim();
    if (ctx.measureText(attempt).width > 470 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = attempt;
  }
  const captionTop = design.top - 16 - lines.length * captionLine;
  const result = { rows, sparks, lines, captionFont, captionLine, captionTop, height: floor - captionTop };
  grids.set(design, result);
  return result;
}

type View = { k: number; ox: number; oy: number };
const still = { canvas: document.createElement('canvas'), key: '' };

/**
 * Desenha a surpresa saindo de dentro da caixa.
 * `age` = segundos desde que ela começou a subir.
 * Enquanto sobe, as letras "embaralham" e vão se acertando (estilo código).
 * Quando para, vira uma imagem pronta, e daí em diante só é copiada.
 */
export function drawSurprise(ctx: CanvasRenderingContext2D, design: Design, age: number, inks: Inks, view: View, reduced: boolean) {
  if (age <= 0) return;
  const g = grid(ctx, design);
  const rise = reduced ? 1 : smooth(0, 1.25, age);
  const done = reduced || age > 1.6;
  const offset = (1 - easeOutBack(rise)) * (g.height + 30);

  if (done) {
    const key = [design.caption, view.k, view.ox, view.oy, inks.ink, inks.stripe, inks.ribbon, inks.sparkle].join('|');
    const width = design.half * 2 + 60;
    const w = Math.ceil(Math.max(width, 520) * view.k);
    const h = Math.ceil((g.height + 20) * view.k);
    const sceneLeft = CENTER_X - Math.max(width, 520) / 2;
    if (still.key !== key) {
      still.key = key;
      still.canvas.width = w;
      still.canvas.height = h;
      const c = still.canvas.getContext('2d')!;
      c.setTransform(view.k, 0, 0, view.k, -sceneLeft * view.k, -(g.captionTop - 10) * view.k);
      paint(c, g, inks, Infinity, 0, view.k, true);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(still.canvas, Math.round(view.ox + sceneLeft * view.k), Math.round(view.oy + (g.captionTop - 10) * view.k));
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(-2000, -2000, 5000, floor - 3 + 2000);
  ctx.clip();
  paint(ctx, g, inks, age, offset, view.k, false);
  ctx.restore();
}

function paint(ctx: CanvasRenderingContext2D, g: Grid, inks: Inks, age: number, offset: number, k: number, glow: boolean) {
  const tick = Math.floor(age * 14);
  const left = CENTER_X - 140;
  const gradient = ctx.createLinearGradient(left, 0, CENTER_X + 140, 0);
  gradient.addColorStop(0, inks.ink);
  gradient.addColorStop(1, css(blend(inks.raw.ink, inks.raw.background, .3)));
  const warm = ctx.createLinearGradient(left, 0, CENTER_X + 140, 0);
  warm.addColorStop(0, inks.ribbon);
  warm.addColorStop(1, css(blend(inks.raw.ribbon, inks.raw.background, .3)));
  const fills: Record<Kind, string | CanvasGradient> = {
    body: gradient, warm, shade: inks.box, accent: inks.stripe, ribbon: inks.ribbon, spark: inks.sparkle,
  };

  // legenda
  ctx.font = g.captionFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = inks.ink;
  if (glow) {
    ctx.shadowColor = inks.sparkle;
    ctx.shadowBlur = 8 * k;
  }
  g.lines.forEach((line, i) => ctx.fillText(line, CENTER_X, g.captionTop + i * g.captionLine + offset));
  ctx.shadowBlur = 0;

  // o desenho, linha por linha, uma string por cor (igual ao presente)
  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const buffer: string[] = [];
  for (const row of g.rows) {
    for (const kind of layers) {
      buffer.length = row.cols;
      buffer.fill(' ');
      let any = false;
      for (const cell of row.cells) {
        if (cell.kind !== kind) continue;
        buffer[cell.col] = age >= cell.settle ? cell.glyph : scrambleLetters[(cell.col * 7 + tick + Math.round(row.y)) % scrambleLetters.length];
        any = true;
      }
      if (!any) continue;
      ctx.fillStyle = fills[kind];
      ctx.fillText(buffer.join(''), row.x0, row.y + offset);
    }
  }

  // olhos, sininho, glacê: poucos, com brilho
  if (glow) {
    ctx.fillStyle = inks.sparkle;
    ctx.shadowColor = inks.sparkle;
    ctx.shadowBlur = 5 * k;
    ctx.textAlign = 'center';
    for (const cell of g.sparks) ctx.fillText(cell.glyph, cell.x, cell.y);
    ctx.shadowBlur = 0;
  } else {
    ctx.save();
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const cell of g.sparks) {
      if (age < cell.settle) continue;
      const sprite = sprites.get(cell.glyph, inks.sparkle, FONT, 9.5, k, 5);
      const px = m.a * cell.x + m.e;
      const py = m.d * (cell.y + offset) + m.f;
      ctx.drawImage(sprite, Math.round(px - sprite.width / 2), Math.round(py - sprite.height / 2));
    }
    ctx.restore();
  }
}