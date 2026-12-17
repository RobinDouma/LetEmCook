import { isIP } from "node:net";

export type ImportedIngredient = {
  metric: string;
  imperial: string;
  name: string;
};

export type ImportedRecipe = {
  title: string;
  description: string;
  image: string;
  servings: number | null;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  ingredients: ImportedIngredient[];
  steps: string[];
  tags: string[];
  sourceUrl: string;
  foundRecipe: boolean;
  warnings: string[];
};

const RECIPE_TYPES = new Set(["recipe"]);
const METRIC_UNITS = new Set([
  "g", "gram", "grams", "kg", "kilogram", "kilograms", "mg", "milligram",
  "milligrams", "ml", "milliliter", "milliliters", "millilitre", "millilitres",
  "l", "liter", "liters", "litre", "litres", "dl", "cl", "msk", "tsk",
  "krm", "kryddmått", "°c", "c",
]);
const IMPERIAL_UNITS = new Set([
  "cup", "cups", "oz", "ounce", "ounces", "lb", "lbs", "pound", "pounds",
  "fl-oz", "pint", "pints", "quart", "quarts", "gallon", "gallons", "°f", "f",
]);
const SHARED_UNITS = new Set([
  "tsp", "teaspoon", "teaspoons", "tbsp", "tablespoon", "tablespoons",
  "st",
]);
const FRACTIONS = "¼½¾⅓⅔⅛⅜⅝⅞⅙⅚⅕⅖⅗⅘⅐⅑⅒";
const QUANTITY_PREFIX = new RegExp(
  `^((?:\\d+(?:[.,]\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|[${FRACTIONS}])(?:\\s*(?:to|[-–])\\s*(?:\\d+(?:[.,]\\d+)?|[${FRACTIONS}]))?(?:\\s*[x×]\\s*\\d+(?:[.,]\\d+)?)?)(?:\\s+|$)(.*)$`,
  "i",
);

function decodeHtml(value: string): string {
  const namedEntities: Record<string, string> = {
    amp: "&",
    apos: "'",
    nbsp: " ",
    gt: ">",
    lt: "<",
    quot: '"',
    ndash: "–",
    mdash: "—",
    rsquo: "’",
    lsquo: "‘",
    rdquo: "”",
    ldquo: "“",
  };

  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code[0] !== "#") return namedEntities[code.toLowerCase()] ?? entity;
    const numeric = code[1]?.toLowerCase() === "x"
      ? Number.parseInt(code.slice(2), 16)
      : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(numeric) && numeric > 0 && numeric <= 0x10ffff
      ? String.fromCodePoint(numeric)
      : entity;
  });
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return decodeHtml(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

function readMetaContent(html: string, key: string): string {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const keyMatch = tag.match(/(?:name|property)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (!keyMatch || (keyMatch[1] ?? keyMatch[2] ?? keyMatch[3]).toLowerCase() !== key.toLowerCase()) {
      continue;
    }
    const contentMatch = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const content = contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3];
    if (content) return cleanText(content);
  }
  return "";
}

function findRecipeJsonLd(html: string): Record<string, unknown> | null {
  const scripts = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
  const candidates: Record<string, unknown>[] = [];

  for (const match of scripts) {
    if (!/\btype\s*=\s*(?:"application\/ld\+json(?:\s*;[^"]*)?"|'application\/ld\+json(?:\s*;[^']*)?'|application\/ld\+json(?:\s|>))/i.test(match[1])) {
      continue;
    }
    const json = match[2].replace(/^\s*<!--|-->\s*$/g, "").trim();
    try {
      collectRecipeObjects(JSON.parse(json) as unknown, candidates, 0);
    } catch {
      continue;
    }
  }

  candidates.sort((left, right) => recipeCompleteness(right) - recipeCompleteness(left));
  return candidates[0] ?? null;
}

function collectRecipeObjects(
  value: unknown,
  recipes: Record<string, unknown>[],
  depth: number,
): void {
  if (depth > 12 || !value) return;
  if (Array.isArray(value)) {
    for (const entry of value) collectRecipeObjects(entry, recipes, depth + 1);
    return;
  }
  if (typeof value !== "object") return;

  const object = value as Record<string, unknown>;
  const types = Array.isArray(object["@type"]) ? object["@type"] : [object["@type"]];
  if (types.some((type) => typeof type === "string" && RECIPE_TYPES.has(type.toLowerCase()))) {
    recipes.push(object);
  }
  for (const nested of Object.values(object)) {
    if (nested && typeof nested === "object") collectRecipeObjects(nested, recipes, depth + 1);
  }
}

function recipeCompleteness(recipe: Record<string, unknown>): number {
  return (
    Number(Boolean(recipe.name)) * 2 +
    Number(Boolean(recipe.recipeIngredient)) * 4 +
    Number(Boolean(recipe.recipeInstructions)) * 4
  );
}

function readImage(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const image of value) {
      const result = readImage(image);
      if (result) return result;
    }
    return "";
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return readImage(object.url ?? object.contentUrl);
  }
  return "";
}

function readStringList(value: unknown): string[] {
  if (typeof value === "string") return value.split(",").map(cleanText).filter(Boolean);
  if (Array.isArray(value)) {
    return value.flatMap((item) => typeof item === "string" ? [cleanText(item)] : []).filter(Boolean);
  }
  return [];
}

function readMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!match) return null;
  const minutes =
    Number(match[1] ?? 0) * 1440 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0) +
    Number(match[4] ?? 0) / 60;
  return Number.isFinite(minutes) ? Math.round(minutes) : null;
}

function readServings(value: unknown): number | null {
  const values = Array.isArray(value) ? value : [value];
  for (const item of values) {
    const match = String(item ?? "").match(/\d+(?:[.,]\d+)?/);
    if (!match) continue;
    const servings = Number(match[0].replace(",", "."));
    if (Number.isFinite(servings) && servings > 0 && servings <= 100) return Math.round(servings);
  }
  return null;
}

function parseIngredient(value: string): ImportedIngredient {
  const text = cleanText(value);
  const match = text.match(QUANTITY_PREFIX);
  if (!match) return { metric: "", imperial: "", name: text };

  let amount = match[1].trim();
  let name = match[2].trim();
  const unitMatch = name.match(/^([^\s,]+)/);
  const unit = unitMatch?.[1]?.toLowerCase().replace(/[.,]$/, "");

  if (
    unitMatch &&
    unit &&
    (METRIC_UNITS.has(unit) || IMPERIAL_UNITS.has(unit) || SHARED_UNITS.has(unit))
  ) {
    amount = `${amount} ${unitMatch[1]}`;
    name = name.slice(unitMatch[0].length).trim();
    return {
      metric: METRIC_UNITS.has(unit) || SHARED_UNITS.has(unit) ? amount : "",
      imperial: IMPERIAL_UNITS.has(unit) || SHARED_UNITS.has(unit) ? amount : "",
      name,
    };
  }

  return { metric: amount, imperial: amount, name };
}

function instructionText(value: unknown): string[] {
  if (typeof value === "string") {
    const text = cleanText(value);
    return text ? [text] : [];
  }
  if (Array.isArray(value)) return value.flatMap(instructionText);
  if (!value || typeof value !== "object") return [];

  const object = value as Record<string, unknown>;
  if (typeof object.text === "string") return instructionText(object.text);
  if (object.itemListElement) return instructionText(object.itemListElement);
  if (object.recipeInstructions) return instructionText(object.recipeInstructions);
  if (typeof object.name === "string") return instructionText(object.name);
  return [];
}

function publicImageUrl(image: string, sourceUrl: string): string {
  if (!image) return "";
  try {
    const url = new URL(image, sourceUrl);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      isIP(hostname) ||
      /(?:^|\.)(?:localhost|local|internal|test|invalid|example)$/i.test(hostname)
    ) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function extractRecipe(html: string, sourceUrl: string): ImportedRecipe {
  const recipe = findRecipeJsonLd(html);
  const pageTitle =
    readMetaContent(html, "og:title") ||
    readMetaContent(html, "twitter:title") ||
    cleanText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? "");
  const pageDescription =
    readMetaContent(html, "og:description") ||
    readMetaContent(html, "description") ||
    readMetaContent(html, "twitter:description");

  if (!recipe) {
    return {
      title: pageTitle,
      description: pageDescription,
      image: publicImageUrl(readMetaContent(html, "og:image"), sourceUrl),
      servings: null,
      prepTimeMinutes: null,
      cookTimeMinutes: null,
      ingredients: [],
      steps: [],
      tags: [],
      sourceUrl,
      foundRecipe: false,
      warnings: [
        "This page doesn't publish machine-readable recipe details. We filled in page information where available; add the ingredients and steps yourself.",
      ],
    };
  }

  const ingredients = Array.isArray(recipe.recipeIngredient)
    ? recipe.recipeIngredient.filter((item): item is string => typeof item === "string").map(parseIngredient)
    : typeof recipe.recipeIngredient === "string"
      ? recipe.recipeIngredient.split(/\r?\n/).filter(Boolean).map(parseIngredient)
      : [];
  const prepTimeMinutes = readMinutes(recipe.prepTime);
  const cookTimeMinutes = readMinutes(recipe.cookTime);
  const totalTimeMinutes = readMinutes(recipe.totalTime);
  const image = publicImageUrl(readImage(recipe.image), sourceUrl);
  const steps = instructionText(recipe.recipeInstructions);
  const tags = [
    ...readStringList(recipe.recipeCategory),
    ...readStringList(recipe.recipeCuisine),
    ...readStringList(recipe.keywords),
  ].filter((tag, index, values) => values.findIndex((value) => value.toLowerCase() === tag.toLowerCase()) === index);
  const warnings: string[] = [];
  if (!ingredients.length) warnings.push("The page didn't publish an ingredient list; add the ingredients yourself.");
  if (!steps.length) warnings.push("The page didn't publish cooking steps; add them yourself.");
  if (readServings(recipe.recipeYield) === null) warnings.push("The page didn't specify servings; check the default.");
  if (cookTimeMinutes === null && prepTimeMinutes !== null) {
    warnings.push("The page didn't list a separate cook time; review that field.");
  }

  return {
    title: cleanText(recipe.name) || pageTitle,
    description: cleanText(recipe.description) || pageDescription,
    image: image || publicImageUrl(readMetaContent(html, "og:image"), sourceUrl),
    servings: readServings(recipe.recipeYield),
    prepTimeMinutes: prepTimeMinutes ?? (cookTimeMinutes === null ? 0 : null),
    cookTimeMinutes:
      cookTimeMinutes ??
      (totalTimeMinutes !== null && prepTimeMinutes !== null
        ? Math.max(0, totalTimeMinutes - prepTimeMinutes)
        : totalTimeMinutes),
    ingredients,
    steps,
    tags: tags.slice(0, 8),
    sourceUrl,
    foundRecipe: true,
    warnings,
  };
}
