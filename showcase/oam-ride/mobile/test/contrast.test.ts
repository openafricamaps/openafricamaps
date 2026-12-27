import { day, night, type Palette } from '@/design/tokens';

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

type Pair = [front: keyof Palette, back: keyof Palette];
const TEXT: Pair[] = [
  ...(['canvas', 'surface', 'raised'] as const).flatMap((back): Pair[] => [
    ['text', back],
    ['muted', back],
  ]),
  ['good', 'surface'],
  ['danger', 'surface'],
  ['danger', 'canvas'],
  ['text', 'dangerSurface'],
  ['danger', 'dangerSurface'],
  ['onDanger', 'danger'],
  ['onTaxi', 'taxi'],
  ['onTaxi', 'taxiPressed'],
  ['onBoard', 'board'],
  ['onBoard', 'boardRaised'],
  ['boardMuted', 'board'],
  ['boardMuted', 'boardRaised'],
  ['taxi', 'board'],
];
const CONTROLS: Pair[] = [
  ['outline', 'surface'],
  ['outline', 'canvas'],
  ['route', 'routeEdge'],
  ['me', 'surface'],
];

describe.each([
  ['de jour', day],
  ['de nuit', night],
])('contrastes %s', (_name, colors) => {
  it.each(TEXT)('%s se lit sur %s (4,5:1)', (front, back) => {
    expect(contrast(colors[front], colors[back])).toBeGreaterThanOrEqual(4.5);
  });
  it.each(CONTROLS)('%s se voit sur %s (3:1)', (front, back) => {
    expect(contrast(colors[front], colors[back])).toBeGreaterThanOrEqual(3);
  });
});
