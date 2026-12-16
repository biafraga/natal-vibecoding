// Funções pequenas de matemática e cor usadas no projeto todo.

export type Point = { x: number; y: number };
export type RGB = [number, number, number];

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Ruído "aleatório" que sempre dá o mesmo resultado pros mesmos números. */
export function noise(x: number, y = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** Vai de 0 a 1 suavemente quando `time` passa de `start` até `finish`. */
export function smooth(start: number, finish: number, time: number) {
  const t = clamp((time - start) / (finish - start), 0, 1);
  return t * t * (3 - 2 * t);
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export function easeOutBack(t: number) {
  const c = 1.4;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

export const random = (min: number, max: number) => min + Math.random() * (max - min);

export function rgb(hex: string): RGB {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function blend(from: RGB, to: RGB, t: number): RGB {
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ];
}

export const css = ([r, g, b]: RGB) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;

/** Luminosidade aproximada (0 a 255), pra saber se o fundo é claro. */
export const luminance = ([r, g, b]: RGB) => r * .21 + g * .72 + b * .07;
