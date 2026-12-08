const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
};

function parseQuantityToken(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;

  // Mixed Unicode fraction: "1 ½" or "1½"
  const mixedUni = s.match(/^(\d+)\s*([¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])$/);
  if (mixedUni) {
    return Number(mixedUni[1]) + (UNICODE_FRACTIONS[mixedUni[2]] ?? 0);
  }

  // Standalone Unicode fraction: "½"
  if (UNICODE_FRACTIONS[s] !== undefined) {
    return UNICODE_FRACTIONS[s];
  }

  // Mixed ASCII fraction: "1 1/2"
  const mixedAscii = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedAscii) {
    const den = Number(mixedAscii[3]);
    if (den > 0) return Number(mixedAscii[1]) + Number(mixedAscii[2]) / den;
  }

  // Simple ASCII fraction: "1/2"
  const simpleAscii = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (simpleAscii) {
    const den = Number(simpleAscii[2]);
    if (den > 0) return Number(simpleAscii[1]) / den;
  }

  // German or English decimal number: "1,5" or "250" or "0.5"
  const num = Number(s.replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

const FRACTION_DISPLAY: Array<[number, string]> = [
  [0.125, '⅛'],
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

export function formatGermanQuantity(value: number, useFractions = true): string {
  if (!Number.isFinite(value) || value <= 0) return '';

  // For larger measurements (like grams or ml >= 20), round cleanly
  if (value >= 100) {
    return String(Math.round(value));
  }
  if (value >= 20) {
    const rounded = Math.round(value * 2) / 2;
    return Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toFixed(1).replace('.', ',');
  }

  const whole = Math.floor(value);
  const frac = value - whole;

  if (frac < 0.04) {
    return String(Math.max(whole, 0) || formatDecimal(value));
  }
  if (frac > 0.96) {
    return String(whole + 1);
  }

  if (useFractions) {
    for (const [target, glyph] of FRACTION_DISPLAY) {
      if (Math.abs(frac - target) <= 0.045) {
        return whole > 0 ? `${whole} ${glyph}` : glyph;
      }
    }
  }

  return formatDecimal(value);
}

function formatDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace('.', ',');
}

const MASS_OR_VOLUME_UNIT_RE = /^(g|kg|mg|ml|l|cl|dl)\b/i;

const QTY_PART = '(?:\\d+\\s*[¼½¾⅓⅔⅛⅜⅝⅞]|\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*/\\s*\\d+|[¼½¾⅓⅔⅛⅜⅝⅞]|\\d+(?:[.,]\\d+)?)';

const LEADING_RANGE_RE = new RegExp(
  `^((?:ca\\.?|etwa|knapp|gut|rund)\\s+)?(${QTY_PART})\\s*(?:[-–—]|bis)\\s*(${QTY_PART})(\\s+.*|$)`,
  'i'
);

const LEADING_SINGLE_RE = new RegExp(
  `^((?:ca\\.?|etwa|knapp|gut|rund)\\s+)?(${QTY_PART})(\\s*\\S.*|$)`,
  'i'
);

export function scaleIngredientLine(line: string, factor: number): string {
  if (!Number.isFinite(factor) || Math.abs(factor - 1) < 0.0001) {
    return line;
  }

  const trimmed = line.trim();
  if (!trimmed) return line;

  // Range: "2–3 EL Öl" or "1 bis 2 Zwiebeln"
  const rangeMatch = trimmed.match(LEADING_RANGE_RE);
  if (rangeMatch) {
    const [, prefix = '', rawA, rawB, rest] = rangeMatch;
    const a = parseQuantityToken(rawA);
    const b = parseQuantityToken(rawB);
    if (a !== null && b !== null) {
      const useFrac = !MASS_OR_VOLUME_UNIT_RE.test(rest.trim());
      return `${prefix}${formatGermanQuantity(a * factor, useFrac)}–${formatGermanQuantity(b * factor, useFrac)}${rest}`;
    }
  }

  // Single leading quantity: "250 ml Milch", "1/2 TL Salz", "500g Mehl"
  const singleMatch = trimmed.match(LEADING_SINGLE_RE);
  if (singleMatch) {
    const [, prefix = '', rawNum, rest] = singleMatch;
    // Do not scale temperature or time accidentally at start (rare in ingredients)
    if (/^\s*°/i.test(rest)) return line;
    const val = parseQuantityToken(rawNum);
    if (val !== null) {
      const useFrac = !MASS_OR_VOLUME_UNIT_RE.test(rest.trim());
      return `${prefix}${formatGermanQuantity(val * factor, useFrac)}${rest}`;
    }
  }

  return line;
}

export interface DetectedTimer {
  label: string;
  seconds: number;
}

export function detectTimersInStep(stepText: string): DetectedTimer[] {
  const results: DetectedTimer[] = [];
  const seen = new Set<number>();

  // Hours: e.g. "1,5 Stunden", "2 Std.", "1 Stunde"
  const hourRe = /(\d+(?:[.,]\d+)?)\s*(?:[-–—]|bis\s+)?(?:\d+(?:[.,]\d+)?\s*)?(Stunden?|Std\.?)\b/gi;
  for (const m of stepText.matchAll(hourRe)) {
    const val = Number(m[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0 && val <= 12) {
      const seconds = Math.round(val * 3600);
      if (!seen.has(seconds)) {
        seen.add(seconds);
        results.push({ label: `${m[1]} Std.`, seconds });
      }
    }
  }

  // Minutes: e.g. "25 Min.", "15–20 Minuten", "30 min"
  const minRe = /(\d+(?:[.,]\d+)?)\s*(?:(?:[-–—]|bis)\s*(\d+(?:[.,]\d+)?)\s*)?(Minuten?|Min\.?)\b/gi;
  for (const m of stepText.matchAll(minRe)) {
    const first = Number(m[1].replace(',', '.'));
    const second = m[2] ? Number(m[2].replace(',', '.')) : null;
    const val = second && Number.isFinite(second) ? second : first;
    if (Number.isFinite(val) && val >= 1 && val <= 240) {
      const seconds = Math.round(val * 60);
      if (!seen.has(seconds)) {
        seen.add(seconds);
        const label = second ? `${m[1]}–${m[2]} Min.` : `${m[1]} Min.`;
        results.push({ label, seconds });
      }
    }
  }

  return results;
}
