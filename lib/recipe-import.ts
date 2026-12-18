import { isIP } from "node:net";
import { convertAmount } from "./recipe-units.ts";

export type ImportedIngredient = {
  metric: string;
  imperial: string;
  name: string;
  sourceSystem?: "metric" | "imperial";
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
  "l", "liter", "liters", "litre", "litres", "dl", "cl", "msk", "matsked",
  "matskedar", "tsk", "tesked", "teskedar", "krm", "kryddmått", "kopp", "°c",
]);
const IMPERIAL_UNITS = new Set([
  "cup", "cups", "c", "oz", "ounce", "ounces", "lb", "lbs", "pound", "pounds",
  "fl-oz", "fl oz", "fluid ounce", "fluid ounces", "pint", "pints", "quart",
  "quarts", "gallon", "gallons", "°f", "tsp", "teaspoon", "teaspoons", "tbsp",
  "tbs", "tablespoon", "tablespoons",
]);
const SHARED_UNITS = new Set(["st"]);
const FRACTIONS = "¼½¾⅓⅔⅛⅜⅝⅞⅙⅚⅕⅖⅗⅘⅐⅑⅒";
const NUMBER = `(?:\\d+(?:[.,]\\d+)?(?:\\s*(?:\\d+\\/\\d+|[${FRACTIONS}]))?|\\d+\\/\\d+|[${FRACTIONS}])`;
const QUANTITY_PREFIX = new RegExp(
<<<<<<< HEAD
  `^(${NUMBER}(?:\\s*(?:to|[-–])\\s*${NUMBER})?(?:\\s*[x×]\\s*${NUMBER})?)(?:\\s+|(?=[a-zA-Zµ°])|$)(.*)$`,
=======
  `^((?:\\d+(?:[.,]\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|[${FRACTIONS}])(?:\\s*(?:to|[-–])\\s*(?:\\d+(?:[.,]\\d+)?|[${FRACTIONS}]))?(?:\\s*[x×]\\s*\\d+(?:[.,]\\d+)?)?)(?:\\s+|(?=[a-zA-Zµ°])|$)(.*)$`,
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
  "i",
);
const RECIPE_UNIT =
  "(?:fluid\\s+ounces?|fl\\.?\\s*oz|millilit(?:er|re)s?|centilit(?:er|re)s?|decilit(?:er|re)s?|lit(?:er|re)s?|kilograms?|kg|grams?|g|milligrams?|mg|pounds?|lbs?|lb|ounces?|oz|cups?|c|tablespoons?|tbsp|tbs|teaspoons?|tsp|pints?|quarts?|gallons?|msk|matskedar?|tsk|teskedar?|krm|kryddmått|kopp|°\\s?[cf])";

function parseQuantity(value: string): number | null {
  const mixed = value.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const denominator = Number(mixed[3]);
    return denominator ? Number(mixed[1]) + Number(mixed[2]) / denominator : null;
  }
  const attachedFraction = value.match(new RegExp(`^(\\d+)\\s*([${FRACTIONS}])$`));
  const fractionValues: Record<string, number> = {
    "¼": 1 / 4, "½": 1 / 2, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3,
    "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8, "⅙": 1 / 6,
    "⅚": 5 / 6, "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5,
    "⅐": 1 / 7, "⅑": 1 / 9, "⅒": 1 / 10,
  };
  if (attachedFraction) return Number(attachedFraction[1]) + fractionValues[attachedFraction[2]];
  if (fractionValues[value]) return fractionValues[value];
  const fraction = value.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function quantityValue(value: string): number | null {
  const multiplication = value.match(new RegExp(`^(${NUMBER})\\s*[x×]\\s*(${NUMBER})$`, "i"));
  if (multiplication) {
    const count = parseQuantity(multiplication[1]);
    const size = parseQuantity(multiplication[2]);
    return count === null || size === null ? null : count * size;
  }
  return parseQuantity(value);
}

function formatQuantity(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function normalizeUnit(value: string): string {
  return value.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
}

function parsePairedAmounts(value: string): ImportedIngredient | null {
  const paired = new RegExp(
    `^(${NUMBER})\\s*(${RECIPE_UNIT})\\s*(?:\\/|\\bor\\b|\\(\\s*)\\s*(${NUMBER})\\s*(${RECIPE_UNIT})\\s*\\)?(.*)$`,
    "i",
  ).exec(value);
  if (!paired) return null;

  const firstUnit = normalizeUnit(paired[2]);
  const secondUnit = normalizeUnit(paired[4]);
  const firstMetric = METRIC_UNITS.has(firstUnit);
  const firstImperial = IMPERIAL_UNITS.has(firstUnit);
  const secondMetric = METRIC_UNITS.has(secondUnit);
  const secondImperial = IMPERIAL_UNITS.has(secondUnit);
  if (!(firstMetric && secondImperial) && !(firstImperial && secondMetric)) return null;

  const formatMeasure = (quantity: string, unit: string) => `${quantity.trim()} ${unit.trim().replace(/\s+/g, " ")}`;
  let firstAmount = formatMeasure(paired[1], paired[2]);
  let secondAmount = formatMeasure(paired[3], paired[4]);
  let name = paired[5].trim();

  const poundsUnit = firstImperial ? firstUnit : secondUnit;
  if (["lb", "lbs", "pound", "pounds"].includes(poundsUnit)) {
    const extraOunces = name.match(new RegExp(`^(${NUMBER})\\s*(?:oz|ounces?)\\b(.*)$`, "i"));
    if (extraOunces) {
      const pounds = parseQuantity(firstImperial ? paired[1] : paired[3]);
      const ounces = parseQuantity(extraOunces[1]);
      if (pounds !== null && ounces !== null) {
        const compound = `${formatQuantity(pounds)} lb ${formatQuantity(ounces)} oz`;
        if (firstImperial) firstAmount = compound;
        else secondAmount = compound;
        name = extraOunces[2].trim();
      }
    }
  }

  return {
    metric: firstMetric ? firstAmount : secondAmount,
    imperial: firstImperial ? firstAmount : secondAmount,
    name,
  };
}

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
  return decodeHtml(
    value.replace(/<[^>]*>/g, " ").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim(),
  );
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
  if (
    types.some(
      (type) =>
        typeof type === "string" &&
        RECIPE_TYPES.has(type.split(/[\/#]/).filter(Boolean).pop()?.toLowerCase() ?? ""),
    )
  ) {
    recipes.push(object);
  }
  for (const nested of Object.values(object)) {
    if (nested && typeof nested === "object") collectRecipeObjects(nested, recipes, depth + 1);
  }
}

type HtmlNode = {
  tag: string;
  attributes: Record<string, string>;
  children: Array<HtmlNode | string>;
};

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
  "param", "source", "track", "wbr",
]);

function parseHtml(html: string): HtmlNode {
  const root: HtmlNode = { tag: "root", attributes: {}, children: [] };
  const stack = [root];
  const tokens = html.match(/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][^>]*>|[^<]+/gi) ?? [];

  for (const token of tokens) {
    if (token.startsWith("<!--") || token.startsWith("<!")) continue;
    const closing = token.match(/^<\/\s*([a-z][\w:-]*)/i);
    if (closing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === closing[1].toLowerCase()) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    const opening = token.match(/^<\s*([a-z][\w:-]*)\b([\s\S]*?)\/?>$/i);
    if (opening) {
      const tag = opening[1].toLowerCase();
      const attributes: Record<string, string> = {};
      const attributeText = opening[2].replace(/\/\s*$/, "");
      for (const match of attributeText.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
        attributes[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? "");
      }
      const node: HtmlNode = { tag, attributes, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID_TAGS.has(tag) && !token.endsWith("/>")) stack.push(node);
      continue;
    }

    if (!token.startsWith("<")) stack[stack.length - 1].children.push(token);
  }

  return root;
}

function descendants(node: HtmlNode): HtmlNode[] {
  return node.children.flatMap((child) =>
    typeof child === "string" ? [] : [child, ...descendants(child)],
  );
}

function nodeText(node: HtmlNode): string {
  if (node.tag === "script" || node.tag === "style" || node.tag === "noscript") return "";
  const text = node.children
    .map((child) => typeof child === "string" ? child : nodeText(child))
    .filter(Boolean)
    .join(" ");
  return decodeHtml(text.replace(/\s+/g, " ").trim());
}

function itemProperties(node: HtmlNode): HtmlNode[] {
  return descendants(node).filter((child) => {
    const properties = child.attributes.itemprop?.split(/\s+/) ?? [];
    return properties.some(Boolean);
  });
}

function propertyValue(node: HtmlNode): string {
  const attribute =
    node.tag === "meta" ? "content" :
      node.tag === "time" ? "datetime" :
        node.tag === "img" ? "src" :
            node.tag === "a" || node.tag === "link" ? "href" :
            node.tag === "data" ? "value" : "";
  return (attribute && node.attributes[attribute]) || nodeText(node);
}

function findMicrodataRecipe(html: string): Record<string, unknown> | null {
  const root = parseHtml(html);
  const recipe = descendants(root).find((node) =>
    (node.attributes.itemtype ?? "").split(/\s+/).some((type) =>
      RECIPE_TYPES.has(type.split(/[\/#]/).filter(Boolean).pop()?.toLowerCase() ?? ""),
    ),
  );
  if (!recipe) return null;

  const properties = itemProperties(recipe).filter((node) => {
    const itemType = node.attributes.itemtype ?? "";
    return !itemType.split(/\s+/).some((type) =>
      RECIPE_TYPES.has(type.split(/[\/#]/).filter(Boolean).pop()?.toLowerCase() ?? ""),
    );
  });
  const values = (name: string) =>
    properties
      .filter((node) => node.attributes.itemprop?.split(/\s+/).includes(name))
      .map(propertyValue)
      .filter(Boolean);
  const first = (name: string) => values(name)[0];
  const instructions = values("recipeInstructions");
  const instructionSteps = values("text");

  return {
    "@type": "Recipe",
    name: first("name"),
    description: first("description"),
    image: values("image"),
    recipeYield: values("recipeYield"),
    prepTime: first("prepTime"),
    cookTime: first("cookTime"),
    totalTime: first("totalTime"),
    recipeIngredient: values("recipeIngredient"),
    recipeInstructions: instructionSteps.length ? instructionSteps : instructions,
    recipeCategory: values("recipeCategory"),
    recipeCuisine: values("recipeCuisine"),
    keywords: values("keywords"),
  };
}

function nodeClasses(node: HtmlNode): string[] {
  return (node.attributes.class ?? "").toLowerCase().split(/\s+/).filter(Boolean);
}

function findRecipeCard(html: string): Record<string, unknown> | null {
  const root = parseHtml(html);
  const nodes = descendants(root);
  const findFirst = (classes: Set<string>) =>
    nodes.find((node) => nodeClasses(node).some((name) => classes.has(name)));
  const title = findFirst(new Set([
    "wprm-recipe-name", "tasty-recipes-name", "recipe-card-title", "recipe-title",
  ]));
  const collectRows = (rowClasses: Set<string>, containerClasses: Set<string>) => {
    const rows = nodes.filter((node) => nodeClasses(node).some((name) => rowClasses.has(name)));
    for (const container of nodes.filter((node) => nodeClasses(node).some((name) => containerClasses.has(name)))) {
      rows.push(...descendants(container).filter((node) => node.tag === "li"));
    }
    return rows
      .filter((node, index, candidates) =>
        candidates.findIndex((candidate) => candidate === node) === index &&
        nodeText(node) &&
        !nodeClasses(node).some((name) => /(?:group|title|container)$/.test(name)),
      )
      .map(nodeText);
  };

  const ingredients = collectRows(
    new Set(["wprm-recipe-ingredient", "recipe-card-ingredient", "recipe-ingredient"]),
    new Set(["tasty-recipes-ingredients", "recipe-ingredients", "recipe-card-ingredients"]),
  );
  const steps = collectRows(
    new Set(["wprm-recipe-instruction-text", "recipe-card-instruction", "recipe-step"]),
    new Set(["tasty-recipes-instructions", "recipe-instructions", "recipe-card-instructions", "recipe-method"]),
  );
  if (!title || (!ingredients.length && !steps.length)) return null;

  const readClass = (classes: string[]) => {
    const node = findFirst(new Set(classes));
    return node ? nodeText(node) : "";
  };
  return {
    "@type": "Recipe",
    name: nodeText(title),
    description: readClass(["wprm-recipe-summary", "tasty-recipes-description", "recipe-card-description"]),
    recipeYield: readClass(["wprm-recipe-servings", "tasty-recipes-yield", "recipe-card-yield", "recipe-yield"]),
    prepTime: readClass(["wprm-recipe-prep_time", "tasty-recipes-prep-time", "recipe-card-prep-time"]),
    cookTime: readClass(["wprm-recipe-cook_time", "tasty-recipes-cook-time", "recipe-card-cook-time"]),
    recipeIngredient: ingredients,
    recipeInstructions: steps,
  };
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

function readIngredientList(value: unknown): string[] {
  if (typeof value === "string") return value.split(/\r?\n/).map(cleanText).filter(Boolean);
  if (Array.isArray(value)) return value.flatMap(readIngredientList);
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    if (typeof object.text === "string") return readIngredientList(object.text);
    if (typeof object.name === "string") return readIngredientList(object.name);
  }
  return [];
}

function readMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (match) {
    const minutes =
      Number(match[1] ?? 0) * 1440 +
      Number(match[2] ?? 0) * 60 +
      Number(match[3] ?? 0) +
      Number(match[4] ?? 0) / 60;
    return Number.isFinite(minutes) ? Math.round(minutes) : null;
  }

  const clock = value.match(/^\s*(?:(\d+):)?(\d{1,2}):(\d{2})\s*$/);
  if (clock) {
    return Number(clock[1] ?? 0) * 60 + Number(clock[2]) + Math.round(Number(clock[3]) / 60);
  }

  const parts = [...value.matchAll(/(\d+(?:[.,]\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|minuten?|minutos?|min|seconds?|secs?|seconden|segundos?|s)\b/gi)];
  if (!parts.length) return null;
  const minutes = parts.reduce((total, part) => {
    const amount = Number(part[1].replace(",", "."));
    const unit = part[2].toLowerCase();
    return total + amount * (
      /^(?:d|days?)$/.test(unit) ? 1440 :
        /^(?:h|hours?|hrs?)$/.test(unit) ? 60 :
          /^(?:s|seconds?|secs?|seconden|segundos?)$/.test(unit) ? 1 / 60 : 1
    );
  }, 0);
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
  const pairedAmounts = parsePairedAmounts(text);
  if (pairedAmounts) return pairedAmounts;

  const match = text.match(QUANTITY_PREFIX);
  if (!match) {
    const handful = text.match(/^(?:(?:a|one)\s+)?(?:(small|large|generous)\s+)?handful\b\s*(?:of\s+)?(.*)$/i);
    if (!handful) return { metric: "", imperial: "", name: text };
    const amount = `1${handful[1] ? ` ${handful[1].toLowerCase()}` : ""} handful`;
    return { metric: amount, imperial: amount, name: handful[2].trim() };
  }

  const rawQuantity = match[1].trim();
  const parsedQuantity = quantityValue(rawQuantity);
  const isMultiplication = /\s*[x×]\s*/i.test(rawQuantity);
  let amount = isMultiplication && parsedQuantity !== null
    ? formatQuantity(parsedQuantity)
    : rawQuantity;
  let name = match[2].trim();
  const unitMatch = name.match(/^(?:(?:fl\.?\s?oz|fluid\s+ounces?)|[^\s,]+)/i);
<<<<<<< HEAD
  const unit = unitMatch && normalizeUnit(unitMatch[0]);
=======
  const unit = unitMatch?.[0]?.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c

  if (
    unitMatch &&
    unit &&
    (METRIC_UNITS.has(unit) || IMPERIAL_UNITS.has(unit) || SHARED_UNITS.has(unit))
  ) {
<<<<<<< HEAD
    const remainder = name.slice(unitMatch[0].length);
    const isPounds = ["lb", "lbs", "pound", "pounds"].includes(unit);
    const extraOunces = isPounds
      ? remainder.match(new RegExp(`^\\s*(${NUMBER})\\s*(?:oz|ounces?)\\b(.*)$`, "i"))
      : null;
    if (extraOunces) {
      amount = `${amount} ${unitMatch[0]} ${extraOunces[1]} oz`;
      name = extraOunces[2].trim();
    } else {
      amount = `${amount} ${unitMatch[0]}`;
      name = remainder.trim();
    }
=======
    amount = `${amount} ${unitMatch[0]}`;
    name = name.slice(unitMatch[0].length).trim();
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
    const sourceSystem = METRIC_UNITS.has(unit)
      ? "metric"
      : IMPERIAL_UNITS.has(unit)
        ? "imperial"
        : undefined;
    const metric = METRIC_UNITS.has(unit) || SHARED_UNITS.has(unit)
      ? amount
      : convertAmount(amount, "metric");
    const imperial = IMPERIAL_UNITS.has(unit) || SHARED_UNITS.has(unit)
      ? amount
      : convertAmount(amount, "imperial");
    return {
      metric: metric === amount && !METRIC_UNITS.has(unit) && !SHARED_UNITS.has(unit) ? "" : metric,
      imperial: imperial === amount && !IMPERIAL_UNITS.has(unit) && !SHARED_UNITS.has(unit) ? "" : imperial,
      name,
      ...(sourceSystem ? { sourceSystem } : {}),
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
  if (object.itemListElement) {
    const section = cleanText(object.name);
    return [...(section ? [section] : []), ...instructionText(object.itemListElement)];
  }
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
  const recipe = findRecipeJsonLd(html) ?? findMicrodataRecipe(html) ?? findRecipeCard(html);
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

  const ingredients = readIngredientList(recipe.recipeIngredient).map(parseIngredient);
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
