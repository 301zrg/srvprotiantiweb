export interface CardStats {
  attack?: number;
  defense?: number;
  baseAttack?: number;
  baseDefense?: number;
  printedAttack?: number;
  printedDefense?: number;
  hasDefense?: boolean;
  level?: number;
  baseLevel?: number;
  isRank?: boolean;
}
const known = (value?: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
export function statText(value?: number) {
  return known(value) ? String(value) : "?";
}
export function statTrend(current?: number, original?: number) {
  if (!known(current) || !known(original)) return "unknown";
  return current > original ? "higher" : current < original ? "lower" : "equal";
}
export function fieldMonsterStats(input: {
  type?: number;
  attack?: number;
  defense?: number;
  baseAttack?: number;
  baseDefense?: number;
  level?: number;
  rank?: number;
  printedType?: number;
  printedLevel?: number;
}): CardStats {
  const type = input.type ?? 0;
  const isLink = (type & 0x4000000) !== 0;
  const isRank = !isLink && (type & 0x800000) !== 0;
  const maskLevel = (value?: number) => (known(value) ? value & 255 : value);
  const level = isLink
    ? undefined
    : isRank
    ? input.rank ?? maskLevel(input.level)
    : maskLevel(input.level);
  const printedLevel = maskLevel(input.printedLevel);
  const baseLevel =
    !isLink &&
    ((input.printedType ?? 0) & 1) !== 0 &&
    known(printedLevel) &&
    printedLevel > 0
      ? printedLevel
      : undefined;
  return {
    attack: input.attack,
    defense: input.defense,
    baseAttack: input.baseAttack,
    baseDefense: input.baseDefense,
    hasDefense: !isLink,
    level,
    baseLevel,
    isRank,
  };
}
export function compactStatsText(stats: CardStats) {
  const levelPrefix =
    stats.level !== undefined
      ? `${stats.isRank ? "☆" : "★"}${statText(stats.level)} `
      : "";
  return `${levelPrefix}${statText(stats.attack)}${
    stats.hasDefense === false ? "" : `/${statText(stats.defense)}`
  }`;
}
export function showPrintedStats(stats: CardStats) {
  const printedValue = (value?: number) =>
    known(value) || value === -1 || value === -2;
  return (
    (printedValue(stats.printedAttack) &&
      stats.printedAttack !== stats.baseAttack) ||
    (stats.hasDefense !== false &&
      printedValue(stats.printedDefense) &&
      stats.printedDefense !== stats.baseDefense)
  );
}

/** Native flags distinguish omitted fields from real zero/unknown values. */
export function updateOnlineStats(
  card: {
    meta: { data: { atk?: number; def?: number } };
    baseAttack?: number;
    baseDefense?: number;
  },
  action: {
    queryFlags?: number;
    attack?: number;
    defense?: number;
    base_attack?: number;
    base_defense?: number;
  },
) {
  const present = (flag: number, value?: number) =>
    action.queryFlags === undefined
      ? value !== undefined && value >= 0
      : (action.queryFlags & flag) !== 0;
  if (present(0x100, action.attack)) card.meta.data.atk = action.attack;
  if (present(0x200, action.defense)) card.meta.data.def = action.defense;
  if (action.queryFlags !== undefined && action.queryFlags & 0x400)
    card.baseAttack = action.base_attack;
  if (action.queryFlags !== undefined && action.queryFlags & 0x800)
    card.baseDefense = action.base_defense;
}

export interface StatRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Screen-space placement keeps numbers upright and leaves the next card free. */
/** Screens large enough (PC, iPad) to print ATK/DEF under monster cards. */
export const roomyStatsQuery = "(min-width: 700px) and (min-height: 600px)";

export function placeFieldStats(
  card: StatRect,
  obstacles: readonly StatRect[],
  clip: StatRect,
  textWidth: number,
  columnWidth = card.width,
) {
  const width = textWidth + 8,
    height = 18;
  if (width > columnWidth + 2) return;
  const x = card.x + (card.width - width) / 2;
  if (x < clip.x || x + width > clip.x + clip.width) return;
  const overlaps = (r: StatRect) => r.x < x + width && r.x + r.width > x;
  // Only cards beyond the monster's edge count: online cards are wrapped in
  // larger animated boxes that overlap their own label strip.
  const freeBelow = (y: number) =>
    y + height <= clip.y + clip.height &&
    !obstacles.some(
      (r) =>
        r.y >= card.y + card.height - 1 && r.y < y + height + 1 && overlaps(r),
    );
  const freeAbove = (y: number) =>
    y >= clip.y &&
    !obstacles.some(
      (r) =>
        r.y + r.height <= card.y + 1 && r.y + r.height > y - 1 && overlaps(r),
    );
  // Under the card as usual; above it when the next row is too close, so a
  // crowded column still shows its stats instead of dropping them.
  const below = card.y + card.height + 1,
    above = card.y - height - 1;
  if (freeBelow(below)) return { x, y: below, width, height };
  if (freeAbove(above)) return { x, y: above, width, height };
  return undefined;
}
