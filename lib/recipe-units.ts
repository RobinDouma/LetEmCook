export type UnitSystem = "metric" | "imperial";

type IngredientAmount = {
  metric: string;
  imperial: string;
  sourceSystem?: UnitSystem;
};

const fractionValues: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅒": 1 / 10,
};

const fractionGlyphs = new Map(
  Object.entries(fractionValues).map(([glyph, value]) => [value, glyph]),
);
const fractionPattern = Object.keys(fractionValues).join("");
const numberPattern =
  `(?:\\d+\\s+(?:\\d+\\/\\d+|[${fractionPattern}])|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?[${fractionPattern}]?|[${fractionPattern}])`;
const amountPattern = new RegExp(
  `^\\s*(${numberPattern})(?:\\s*(?:-|–|—|to)\\s*(${numberPattern}))?(\\s*)(.*)$`,
  "i",
);

type UnitInfo = {
  dimension: "mass" | "volume" | "temperature";
  metric: boolean;
  unit: string;
  factor: number;
};

const unitPatterns: Array<{ pattern: RegExp; info: UnitInfo }> = [
  { pattern: /^(?:mg|milligrams?)$/i, info: { dimension: "mass", metric: true, unit: "mg", factor: 0.001 } },
  { pattern: /^(?:g|grams?)$/i, info: { dimension: "mass", metric: true, unit: "g", factor: 1 } },
  { pattern: /^(?:kg|kilograms?)$/i, info: { dimension: "mass", metric: true, unit: "kg", factor: 1000 } },
  { pattern: /^(?:oz|ounces?)$/i, info: { dimension: "mass", metric: false, unit: "oz", factor: 28.349523125 } },
  { pattern: /^(?:lbs?|pounds?)$/i, info: { dimension: "mass", metric: false, unit: "lb", factor: 453.59237 } },
  { pattern: /^(?:ml|millilit(?:er|re)s?)$/i, info: { dimension: "volume", metric: true, unit: "ml", factor: 1 } },
  { pattern: /^(?:cl|centilit(?:er|re)s?)$/i, info: { dimension: "volume", metric: true, unit: "cl", factor: 10 } },
  { pattern: /^(?:dl|decilit(?:er|re)s?)$/i, info: { dimension: "volume", metric: true, unit: "dl", factor: 100 } },
  { pattern: /^(?:l|lit(?:er|re)s?)$/i, info: { dimension: "volume", metric: true, unit: "l", factor: 1000 } },
  { pattern: /^(?:fl\s?oz|fluid ounces?)$/i, info: { dimension: "volume", metric: false, unit: "fl oz", factor: 29.5735295625 } },
  { pattern: /^(?:cups?|c)$/i, info: { dimension: "volume", metric: false, unit: "cup", factor: 236.5882365 } },
  { pattern: /^(?:tbsp|tbs|tablespoons?)$/i, info: { dimension: "volume", metric: false, unit: "tbsp", factor: 14.78676478125 } },
  { pattern: /^(?:tsp|teaspoons?)$/i, info: { dimension: "volume", metric: false, unit: "tsp", factor: 4.92892159375 } },
  { pattern: /^(?:msk|matskedar?)$/i, info: { dimension: "volume", metric: true, unit: "msk", factor: 15 } },
  { pattern: /^(?:tsk|teskedar?)$/i, info: { dimension: "volume", metric: true, unit: "tsk", factor: 5 } },
  { pattern: /^(?:krm|kryddmått)$/i, info: { dimension: "volume", metric: true, unit: "krm", factor: 1 } },
  { pattern: /^(?:kopp)$/i, info: { dimension: "volume", metric: true, unit: "kopp", factor: 240 } },
  { pattern: /^(?:°\s?c|degrees?\s+celsius|celsius)$/i, info: { dimension: "temperature", metric: true, unit: "°C", factor: 1 } },
  { pattern: /^(?:°\s?f|degrees?\s+fahrenheit|fahrenheit)$/i, info: { dimension: "temperature", metric: false, unit: "°F", factor: 1 } },
];

function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  const mixed = normalized.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const denominator = Number(mixed[3]);
    return denominator ? Number(mixed[1]) + Number(mixed[2]) / denominator : null;
  }

  const mixedUnicode = normalized.match(new RegExp(`^(\\d+)\\s+([${fractionPattern}])$`));
  if (mixedUnicode) return Number(mixedUnicode[1]) + fractionValues[mixedUnicode[2]];

  const attachedFraction = normalized.match(/^(\d+)([^\d]+)$/);
  if (attachedFraction && fractionValues[attachedFraction[2]]) {
    return Number(attachedFraction[1]) + fractionValues[attachedFraction[2]];
  }

  if (fractionValues[normalized]) return fractionValues[normalized];
  const asciiFraction = normalized.match(/^(\d+)\/(\d+)$/);
  if (asciiFraction) {
    const denominator = Number(asciiFraction[2]);
    return denominator ? Number(asciiFraction[1]) / denominator : null;
  }

  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  const whole = Math.floor(value + 1e-8);
  const fraction = value - whole;
  if (fraction < 1e-6) return String(whole);

  let closest: { numerator: number; denominator: number; difference: number } | null = null;
  for (const denominator of [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]) {
    const numerator = Math.round(fraction * denominator);
    if (numerator === 0 || numerator === denominator) continue;
    const difference = Math.abs(fraction - numerator / denominator);
    if (!closest || difference < closest.difference) {
      closest = { numerator, denominator, difference };
    }
  }

  if (closest && closest.difference < 0.0125) {
    const divisor = greatestCommonDivisor(closest.numerator, closest.denominator);
    const simplifiedNumerator = closest.numerator / divisor;
    const simplifiedDenominator = closest.denominator / divisor;
    const glyph = fractionGlyphs.get(simplifiedNumerator / simplifiedDenominator);
    if (glyph) return whole ? `${whole}${glyph}` : glyph;
  }

  return Number(value.toFixed(1)).toString();
}

function greatestCommonDivisor(left: number, right: number): number {
  let a = left;
  let b = right;
  while (b) [a, b] = [b, a % b];
  return a;
}

function parseAmount(value: string) {
  const match = value.match(amountPattern);
  if (!match) return null;
  const first = parseNumber(match[1]);
  const second = match[2] ? parseNumber(match[2]) : null;
  if (first === null || (match[2] && second === null)) return null;
  return {
    first,
    second,
    separator: match[2] ? value.match(/\s*(?:-|–|—|to)\s*/i)?.[0] ?? "–" : "",
    spacing: match[3] || " ",
    remainder: match[4],
  };
}

function parsePoundsAndOunces(value: string): number | null {
  const match = value.match(
    new RegExp(`^\\s*(${numberPattern})\\s*(?:lb|lbs|pounds?)\\s+(${numberPattern})\\s*(?:oz|ounces?)\\s*$`, "i"),
  );
  if (!match) return null;
  const pounds = parseNumber(match[1]);
  const ounces = parseNumber(match[2]);
  return pounds === null || ounces === null ? null : pounds * 16 + ounces;
}

function formatPoundsAndOunces(totalOunces: number): string {
  const roundedOunces = Number(totalOunces.toFixed(2));
  const pounds = Math.floor((roundedOunces + 1e-8) / 16);
  const ounces = Number((roundedOunces - pounds * 16).toFixed(2));
  return [
    pounds ? `${pounds} lb` : "",
    ounces > 1e-6 ? `${formatNumber(ounces)} oz` : "",
  ].filter(Boolean).join(" ");
}

function formatAmountValues(
  first: number,
  second: number | null,
  separator: string,
  spacing: string,
  remainder: string,
): string {
  const metricUnit = /^(?:mg|g|ml|cl|dl)$/i.test(remainder.trim());
  const format = (value: number) =>
    metricUnit
      ? Number(value.toFixed(Math.abs(value) >= 10 ? 0 : 1)).toString()
      : formatNumber(value);
  const firstText = format(first);
  const secondText = second === null ? "" : `${separator}${format(second)}`;
  return `${firstText}${secondText}${spacing}${remainder}`.trimEnd();
}

function findUnit(unitText: string): UnitInfo | null {
  const normalized = unitText.trim().toLowerCase();
  const match = unitPatterns.find(({ pattern }) => pattern.test(normalized));
  return match?.info ?? null;
}

function convertParsedAmount(
  first: number,
  second: number | null,
  unitText: string,
  target: UnitSystem,
): { first: number; second: number | null; unit: string } | null {
  const source = findUnit(unitText);
  if (!source) return null;
  if (source.dimension === "temperature") {
    const convert = (value: number) => {
      if (target === "metric" && !source.metric) return ((value - 32) * 5) / 9;
      if (target === "imperial" && source.metric) return (value * 9) / 5 + 32;
      return value;
    };
    return {
      first: convert(first),
      second: second === null ? null : convert(second),
      unit: target === "metric" ? "°C" : "°F",
    };
  }
<<<<<<< HEAD
  if (target === "metric" && (source.unit === "tbsp" || source.unit === "tsp")) {
    const factor = source.unit === "tbsp" ? 15 : 5;
    return {
      first: first * factor,
      second: second === null ? null : second * factor,
      unit: "ml",
    };
  }
=======
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
  if (source.metric === (target === "metric")) {
    if (target === "metric" && ["msk", "tsk", "krm", "kopp"].includes(source.unit)) {
      return {
        first: first * source.factor,
        second: second === null ? null : second * source.factor,
        unit: "ml",
      };
    }
    return { first, second, unit: source.unit };
  }

  const toBase = (value: number) => value * source.factor;
  const baseFirst = toBase(first);
  const baseSecond = second === null ? null : toBase(second);

  if (source.dimension === "mass") {
    if (target === "metric") {
      const unit = Math.abs(baseFirst) >= 1000 ? "kg" : "g";
      const factor = unit === "kg" ? 1000 : 1;
      return {
        first: baseFirst / factor,
        second: baseSecond === null ? null : baseSecond / factor,
        unit,
      };
    }
    const unit = Math.abs(baseFirst) >= 453.59237 ? "lb" : "oz";
    const factor = unit === "lb" ? 453.59237 : 28.349523125;
    return {
      first: baseFirst / factor,
      second: baseSecond === null ? null : baseSecond / factor,
      unit,
    };
  }

  if (target === "metric") {
    const unit = Math.abs(baseFirst) >= 1000 ? "l" : "ml";
    const factor = unit === "l" ? 1000 : 1;
    return {
      first: baseFirst / factor,
      second: baseSecond === null ? null : baseSecond / factor,
      unit,
    };
  }

  const absolute = Math.abs(baseFirst);
  const unit =
    absolute >= 60
      ? "cup"
      : absolute >= 30
        ? "fl oz"
        : absolute >= 5
          ? "tbsp"
          : "tsp";
  const factor =
    unit === "cup"
      ? 236.5882365
      : unit === "fl oz"
        ? 29.5735295625
        : unit === "tbsp"
          ? 14.78676478125
          : 4.92892159375;
  return {
    first: baseFirst / factor,
    second: baseSecond === null ? null : baseSecond / factor,
    unit,
  };
}

export function scaleAmount(amount: string, servings: number, originalServings: number): string {
  const poundsAndOunces = parsePoundsAndOunces(amount);
  if (poundsAndOunces !== null && originalServings > 0) {
    return formatPoundsAndOunces(poundsAndOunces * (servings / originalServings));
  }
  const parsed = parseAmount(amount);
  if (!parsed || originalServings <= 0 || servings === originalServings) return amount;
  const factor = servings / originalServings;
  return formatAmountValues(
    parsed.first * factor,
    parsed.second === null ? null : parsed.second * factor,
    parsed.separator,
    parsed.spacing,
    parsed.remainder,
  );
}

export function convertAmount(amount: string, target: UnitSystem): string {
  const poundsAndOunces = parsePoundsAndOunces(amount);
  if (poundsAndOunces !== null) {
    if (target === "imperial") return formatPoundsAndOunces(poundsAndOunces);
    const grams = poundsAndOunces * 28.349523125;
    const unit = grams >= 1000 ? "kg" : "g";
    return `${formatNumber(grams / (unit === "kg" ? 1000 : 1))} ${unit}`;
  }
  const parsed = parseAmount(amount);
  if (!parsed || !parsed.remainder.trim()) return amount;
  const converted = convertParsedAmount(parsed.first, parsed.second, parsed.remainder, target);
  if (!converted) return amount;
  const value = formatAmountValues(
    converted.first,
    converted.second,
    parsed.separator,
    " ",
    converted.unit,
  );
  const displayedQuantity = parseAmount(value);
  const singular = displayedQuantity?.second === null && (displayedQuantity?.first ?? 2) <= 1;
  return value.replace(
    /\b(?:cup|cups)\b$/i,
    singular ? "cup" : "cups",
  );
}

export function getDisplayAmount(
  ingredient: IngredientAmount,
  target: UnitSystem,
  servings: number,
  originalServings: number,
): string {
  const source = ingredient.sourceSystem ?? target;
  const preferred = source === "metric" ? ingredient.metric : ingredient.imperial;
  const fallback = source === "metric" ? ingredient.imperial : ingredient.metric;
  const amount = preferred || fallback;
  const temperature = /(?:°\s?[cf]|degrees?\s+(?:celsius|fahrenheit))\s*$/i.test(amount);
  const scaled = temperature ? amount : scaleAmount(amount, servings, originalServings);
  return convertAmount(scaled, target);
}

const stepUnitPattern =
  "(?:fluid\\s+ounces?|fl\\.?\\s*oz|millilit(?:er|re)s?|centilit(?:er|re)s?|decilit(?:er|re)s?|lit(?:er|re)s?|kryddmått|cups?|tablespoons?|tbsp|tbs|teaspoons?|tsp|kilograms?|kg|milligrams?|mg|grams?|g|pounds?|lbs?|ounces?|oz|msk|tsk|krm|ml|cl|dl|l)";
const stepAmountPattern = new RegExp(
  `(^|[^\\p{L}\\d])(${numberPattern})(?:\\s*(?:-|–|—|to)\\s*(${numberPattern}))?(\\s+)(${stepUnitPattern})(?=$|[^\\p{L}])`,
  "giu",
);

function convertTemperatureText(step: string, target: UnitSystem): string {
  const paired = step.replace(
    /(\d+(?:[.,]\d+)?)\s*°?\s*C\s*\/\s*(\d+(?:[.,]\d+)?)\s*°?\s*F/gi,
    (_, celsius: string, fahrenheit: string) =>
      target === "metric" ? `${celsius}°C` : `${fahrenheit}°F`,
  );
  return paired.replace(/(\d+(?:[.,]\d+)?)\s*°\s*([CF])\b/gi, (_, rawValue: string, unit: string) => {
    const value = Number(rawValue.replace(",", "."));
    if (unit.toUpperCase() === "C" && target === "imperial") {
      return `${Math.round((value * 9) / 5 + 32)}°F`;
    }
    if (unit.toUpperCase() === "F" && target === "metric") {
      return `${Math.round(((value - 32) * 5) / 9)}°C`;
    }
    return `${rawValue}°${unit.toUpperCase()}`;
  });
}

export function transformStepAmounts(
  step: string,
  target: UnitSystem,
  servings: number,
  originalServings: number,
): string {
  const convertedTemperatures = convertTemperatureText(step, target);
  return convertedTemperatures.replace(
    stepAmountPattern,
    (
      whole: string,
      prefix: string,
      first: string,
      second: string | undefined,
      spacing: string,
      unit: string,
    ) => {
      const sourceAmount = `${first}${second ? `–${second}` : ""}${spacing}${unit}`;
      const displayAmount = convertAmount(scaleAmount(sourceAmount, servings, originalServings), target);
      return `${prefix}${displayAmount}`;
    },
  );
}
