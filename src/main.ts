import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './style.css';
import { BODY, CENTER_X, Gift, LID, bodyBottom, bowTop } from './gift';
import { Particles, type Ink } from './particles';
import { Snow, snowReveal } from './snow';
import { SurpriseBag, drawSurprise, type Surprise } from './surprise';
import { sound } from './sound';
import { ThemeState, themes } from './theme';
import { Controls } from './controls';
import { random, smooth, type Point } from './math';
import { sprites } from './sprites';

/*
 * Etapas do presente:
 *   opening  -> as letras caem e montam o presente
 *   bow      -> clique no laço pra desamarrar
 *   paper    -> arraste pra rasgar o papel
 *   lid      -> clique pra abrir a tampa
 *   surprise -> a surpresa sai da caixa (clique de novo pra outra)
 */
type Phase = 'opening' | 'bow' | 'paper' | 'lid' | 'surprise';

const hints: Record<Phase, [string, string]> = {
  opening: ['embrulhando...', ''],
  bow: ['puxe o laço (clique nele)', '1/3'],
  paper: ['arraste por cima pra rasgar o papel', '2/3'],
  lid: ['toque na caixa pra abrir a tampa', '3/3'],
  surprise: ['ho ho ho! toque de novo pra outra surpresa', ''],
};

const canvas = document.querySelector<HTMLCanvasElement>('#cena')!;
const ctx = canvas.getContext('2d', { alpha: true })!;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const openingDuration = 2650;
const tearDone = .55;
const fixedStep = 1 / 60;

const gift = new Gift(ctx);
const particles = new Particles();
const snow = new Snow();
const bag = new SurpriseBag();

const storage = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* modo privado */ } },
};

const savedTheme = Number(storage.get('presente:tema'));
const theme = new ThemeState(Number.isInteger(savedTheme) && savedTheme >= 0 && savedTheme < themes.length ? savedTheme : 0);
sound.enabled = storage.get('presente:som') !== 'off';

let phase: Phase = 'opening';
let openedAt = performance.now();
let lidOpenedAt = Infinity;
let surpriseAt = Infinity;
let surprise: Surprise | undefined;
let dragging: { id: number; last: Point; lastTime: number } | undefined;
let lastFrame: number | undefined;
let accumulator = 0;
let paintedAt = -Infinity;
let view = { x: 0, y: 0, scale: 1, dpr: 1, width: 1, height: 1 };

const controls = new Controls({
  theme: index => setTheme(index),
  next: () => nextStep(),
  replay: () => wrapAgain(),
  sound: () => toggleSound(),
});
controls.applyTheme(theme.index);
controls.setSound(sound.enabled);

function setPhase(next: Phase) {
  phase = next;
  const [text, step] = hints[next];
  controls.setHint(text, step);
}

function setTheme(index: number) {
  if (index === theme.index) return;
  theme.set(index, performance.now(), !reducedMotion.matches);
  controls.applyTheme(index);
  storage.set('presente:tema', String(index));
}

function toggleSound() {
  if (sound.enabled) sound.hush();
  sound.enabled = !sound.enabled;
  if (sound.enabled) { sound.unlock(); sound.tick(); }
  controls.setSound(sound.enabled);
  storage.set('presente:som', sound.enabled ? 'on' : 'off');
}

function wrapAgain() {
  dragging = undefined;
  sound.hush();
  particles.clear();
  gift.build(Math.floor(Math.random() * 1000));
  surprise = undefined;
  lidOpenedAt = surpriseAt = Infinity;
  openedAt = performance.now() - (reducedMotion.matches ? openingDuration : 0);
  controls.reveal(false);
  setPhase('opening');
  paintedAt = -Infinity;
}

function untie() {
  if (phase !== 'bow') return;
  gift.untie(performance.now());
  sound.untie();
  setPhase('paper');
}

function tearAt(p: Point, radius: number, velocity: Point) {
  if (phase !== 'paper') return;
  const torn = gift.tear(p, radius, velocity, particles);
  if (torn) sound.tear(torn);
  if (gift.paperLeft <= gift.paperTotal * (1 - tearDone)) {
    gift.tearAll(p, performance.now());
    sound.rip();
    setPhase('lid');
  }
}

function confetti(count: number) {
  if (reducedMotion.matches) return;
  const glyphs = '*+o·x';
  const inks: Ink[] = ['stripe', 'ribbon', 'sparkle'];
  for (let i = 0; i < count; i++) {
    const angle = random(-Math.PI * .92, -Math.PI * .08);
    const speed = random(260, 720);
    particles.spawn({
      x: CENTER_X + random(-60, 60), y: BODY.top - 6,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      spin: random(-8, 8), life: random(1.6, 2.6),
      glyph: glyphs[i % glyphs.length], ink: inks[i % inks.length], confetti: true,
    });
  }
}

function open() {
  if (phase !== 'lid' || gift.busy) return;
  const now = performance.now();
  lidOpenedAt = now;
  surpriseAt = now + 260;
  surprise = bag.next();
  sound.chime();
  confetti(150);
  setPhase('surprise');
}

function anotherSurprise() {
  surprise = bag.next();
  surpriseAt = performance.now();
  sound.chime();
  confetti(90);
}

function nextStep() {
  sound.unlock();
  if (phase === 'bow') untie();
  else if (phase === 'paper') {
    // simula um puxão de papel num lugar aleatório
    const p = { x: random(BODY.left + 40, BODY.right - 40), y: random(LID.top, bodyBottom - 20) };
    tearAt(p, 115, { x: random(-300, 300), y: random(-200, 0) });
  } else if (phase === 'lid') open();
  else if (phase === 'surprise') anotherSurprise();
}

/* ---------- tamanho da tela ---------- */

// Área da cena que sempre precisa caber na tela (o presente + a surpresa saindo dele)
const fit = { left: 222, right: 678, top: 160, bottom: 718 };

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const compact = height < 560;
  const top = compact ? 52 : 82;
  const bottom = compact ? 62 : 90;
  const scale = Math.max(.2, Math.min((width - 16) / (fit.right - fit.left), (height - top - bottom) / (fit.bottom - fit.top)));
  view = {
    scale, dpr, width, height,
    x: width / 2 - CENTER_X * scale,
    y: top + (height - top - bottom - (fit.bottom - fit.top) * scale) / 2 - fit.top * scale,
  };
  paintedAt = -Infinity;
}

function toScene(event: { clientX: number; clientY: number }): Point {
  const box = canvas.getBoundingClientRect();
  return { x: (event.clientX - box.left - view.x) / view.scale, y: (event.clientY - box.top - view.y) / view.scale };
}

/* ---------- mouse e toque ---------- */

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || phase === 'opening') return;
  sound.unlock();
  const p = toScene(event);
  if (phase === 'bow') {
    if (gift.hitBow(p)) untie();
    else if (gift.contains(p)) { gift.kick(Math.sign(p.x - CENTER_X) * 70 || 70); controls.nudge(); }
  } else if (phase === 'paper' && gift.contains(p)) {
    dragging = { id: event.pointerId, last: p, lastTime: event.timeStamp };
    canvas.setPointerCapture(event.pointerId);
    tearAt(p, 30, { x: 0, y: 0 });
  } else if (phase === 'lid' && gift.contains(p)) {
    open();
  } else if (phase === 'surprise' && performance.now() - surpriseAt > 900) {
    anotherSurprise();
  }
  event.preventDefault();
});

canvas.addEventListener('pointermove', event => {
  const p = toScene(event);
  if (dragging && event.pointerId === dragging.id) {
    // eventos "coalescidos" pegam todos os pontos do movimento, sem buracos no rasgo
    const moves = event.getCoalescedEvents?.() ?? [];
    for (const move of moves.length ? moves : [event]) {
      const point = toScene(move);
      const dt = Math.max(1, move.timeStamp - dragging.lastTime) / 1000;
      const velocity = { x: (point.x - dragging.last.x) / dt, y: (point.y - dragging.last.y) / dt };
      const distance = Math.hypot(point.x - dragging.last.x, point.y - dragging.last.y);
      const steps = Math.max(1, Math.ceil(distance / 8));
      for (let i = 1; i <= steps; i++) {
        tearAt({
          x: dragging.last.x + (point.x - dragging.last.x) * i / steps,
          y: dragging.last.y + (point.y - dragging.last.y) * i / steps,
        }, 30, velocity);
      }
      dragging.last = point;
      dragging.lastTime = move.timeStamp;
    }
    return;
  }
  const overBow = phase === 'bow' && gift.hitBow(p);
  gift.setHover(overBow);
  canvas.style.cursor = overBow ? 'pointer'
    : phase === 'paper' && gift.contains(p) ? 'crosshair'
    : (phase === 'lid' && gift.contains(p)) || phase === 'surprise' ? 'pointer' : '';
});

const stopDrag = (event: PointerEvent) => {
  if (dragging?.id === event.pointerId) dragging = undefined;
};
canvas.addEventListener('pointerup', stopDrag);
canvas.addEventListener('pointercancel', stopDrag);
canvas.addEventListener('pointerleave', () => gift.setHover(false));

window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  const onButton = (event.target as HTMLElement | null)?.closest('button');
  if ((key === ' ' || key === 'enter') && !onButton) { event.preventDefault(); nextStep(); }
  if (key === 'r') wrapAgain();
  if (key === 'm') toggleSound();
  if (/^[1-6]$/.test(key)) setTheme(Number(key) - 1);
});

/* ---------- desenho ---------- */

function installGrain() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const g = tile.getContext('2d');
  if (!g) return;
  const pixels = g.createImageData(256, 256);
  let seed = 30217;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = seed >>> 24;
    const tone = value < 128 ? 0 : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = tone;
    pixels.data[i + 3] = Math.round(Math.abs(value - 128) / 128 * 12);
  }
  g.putImageData(pixels, 0, 0);
  document.documentElement.style.setProperty('--grain', `url("${tile.toDataURL()}")`);
}

function render(now: number, age: number) {
  const { scale, dpr, x, y } = view;
  const k = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, x * dpr, y * dpr);

  const inks = theme.inks(now);
  const time = reducedMotion.matches ? 0 : Math.max(0, age - openingDuration / 1000);
  const lid = smooth(0, 950, now - lidOpenedAt);

  // neve atrás de tudo, desviando do presente
  snow.draw(ctx, { x: -x / scale, y: -y / scale, w: view.width / scale, h: view.height / scale },
    time, snowReveal(age), inks.ink,
    (sx, sy) => gift.contains({ x: sx, y: sy }, lid < .5) || (lid < .5 && Math.abs(sx - CENTER_X) < 125 && sy > bowTop - 20 && sy < LID.top));

  if (surprise) drawSurprise(ctx, surprise, (now - surpriseAt) / 1000, inks, { k, ox: x * dpr, oy: y * dpr }, reducedMotion.matches);

  if (phase === 'opening') gift.drawOpening(ctx, inks, age, { k, ox: x * dpr, oy: y * dpr });
  else gift.draw(ctx, inks, time, { k, ox: x * dpr, oy: y * dpr }, lid);

  particles.draw(ctx, inks, k, x * dpr, y * dpr);
}

/*
 * Pré-carrega os sprites das letras que vão voar (papel, fita, confete) aos pouquinhos,
 * nos momentos parados. Assim o primeiro clique não engasga criando tudo de uma vez.
 */
let warmKey = '';
let warmQueue: Array<[string, string, string, number]> = [];
function warmSprites(now: number) {
  const inks = theme.inks(now);
  const k = view.scale * view.dpr;
  const key = `${k}|${inks.ink}|${inks.stripe}|${inks.ribbon}|${inks.sparkle}`;
  if (key !== warmKey) {
    warmKey = key;
    const debris = 'bold 9.5px "Courier New", Courier, monospace';
    const confetti = 'bold 15px "Courier New", Courier, monospace';
    const sets: Array<[string, string, string, number]> = [
      ['NATFLIZOEPRS026', inks.ink, debris, 9.5],
      ['HO', inks.stripe, debris, 9.5],
      ['|:*+#=-@', inks.ribbon, debris, 9.5],
      ['*+o·x', inks.stripe, confetti, 15],
      ['*+o·x', inks.ribbon, confetti, 15],
      ['*+o·x', inks.sparkle, confetti, 15],
    ];
    warmQueue = sets.flatMap(([glyphs, colour, font, size]) => [...glyphs].map(g => [g, colour, font, size] as [string, string, string, number]));
  }
  for (let n = 0; n < 6 && warmQueue.length; n++) {
    const [glyph, colour, font, size] = warmQueue.pop()!;
    for (let turn = 0; turn < 8; turn++) sprites.get(glyph, colour, font, size, k, 0, turn);
  }
}

function frame(now: number) {
  const dt = Math.min((now - (lastFrame ?? now)) / 1000, .05);
  lastFrame = now;
  const age = Math.max(0, (now - openedAt) / 1000);

  if (phase === 'opening' && now - openedAt >= openingDuration) {
    setPhase('bow');
    controls.reveal(true);
  }

  // física em passos fixos: anda igual em tela de 60Hz ou 120Hz
  accumulator += dt;
  while (accumulator >= fixedStep) {
    gift.step(fixedStep, now, particles, reducedMotion.matches);
    particles.step(fixedStep);
    accumulator -= fixedStep;
  }

  // quando nada está se mexendo muito, desenha a ~40fps pra poupar bateria
  const busy = phase === 'opening' || particles.count > 0 || dragging || theme.changing(now) || now - surpriseAt < 1500;
  if (now - paintedAt >= (busy ? 0 : 24)) {
    paintedAt = now;
    render(now, age);
  }
  if (phase !== 'opening' && !busy) warmSprites(now);
  requestAnimationFrame(frame);
}

installGrain();
new ResizeObserver(resize).observe(canvas);
resize();
wrapAgain();
requestAnimationFrame(frame);
