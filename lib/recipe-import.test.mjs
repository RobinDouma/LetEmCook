import assert from "node:assert/strict";
import test from "node:test";
import { extractRecipe } from "./recipe-import.ts";
import { getDisplayAmount, transformStepAmounts } from "./recipe-units.ts";

const sourceUrl = "https://recipes.example.org/buns";

test("extracts JSON-LD recipes using schema.org URL types and nested ingredient lists", () => {
  const html = `<script type="application/ld+json">
    {"@graph":[{"@type":"https://schema.org/Recipe","name":"Furikake rice",
    "recipeIngredient":[["2 dl rice","1 tbsp furikake"],"½ cucumber"],
    "recipeInstructions":[{"@type":"HowToSection","name":"Rice","itemListElement":[
      {"@type":"HowToStep","text":"Cook the rice."}]}],"recipeYield":"2 servings"}]}
  </script>`;

  const recipe = extractRecipe(html, sourceUrl);
  assert.equal(recipe.foundRecipe, true);
  assert.equal(recipe.title, "Furikake rice");
  assert.deepEqual(recipe.ingredients.map((ingredient) => ingredient.name), ["rice", "furikake", "cucumber"]);
  assert.deepEqual(recipe.steps, ["Rice", "Cook the rice."]);
  assert.equal(recipe.servings, 2);
});

test("extracts microdata recipes with duration, grouped steps, and quantities", () => {
  const html = `<div itemscope itemtype="https://schema.org/Recipe">
    <h1 itemprop="name">Kanelbullar</h1>
    <meta itemprop="recipeYield" content="20 st">
    <meta itemprop="prepTime" content="PT30M">
    <ul><li itemprop="recipeIngredient">5 dl vetemjöl</li></ul>
    <div itemprop="recipeInstructions"><p itemprop="text">Rör ihop degen.</p></div>
  </div>`;

  const recipe = extractRecipe(html, sourceUrl);
  assert.equal(recipe.foundRecipe, true);
  assert.equal(recipe.title, "Kanelbullar");
  assert.equal(recipe.servings, 20);
  assert.equal(recipe.prepTimeMinutes, 30);
  assert.equal(recipe.ingredients[0].metric, "5 dl");
  assert.deepEqual(recipe.steps, ["Rör ihop degen."]);
});

test("reads common recipe-card classes and human-readable times", () => {
  const html = `<article>
    <h2 class="wprm-recipe-name">Chorizo risotto</h2>
    <span class="wprm-recipe-servings">4 servings</span>
    <span class="wprm-recipe-prep_time">15 min</span>
    <span class="wprm-recipe-cook_time">1 hr 20 min</span>
    <li class="wprm-recipe-ingredient"><span>200 g</span><span>risotto rice</span></li>
    <li class="wprm-recipe-instruction-text">Toast the rice.</li>
  </article>`;

  const recipe = extractRecipe(html, sourceUrl);
  assert.equal(recipe.title, "Chorizo risotto");
  assert.equal(recipe.servings, 4);
  assert.equal(recipe.prepTimeMinutes, 15);
  assert.equal(recipe.cookTimeMinutes, 80);
  assert.equal(recipe.ingredients[0].metric, "200 g");
  assert.deepEqual(recipe.steps, ["Toast the rice."]);
});

test("extracts attached amounts and fills the counterpart unit", () => {
  const html = `<script type="application/ld+json">
    {"@type":"Recipe","name":"Prawn pasta",
    "recipeIngredient":["400g jar spicy tomato pasta sauce","4 tbsp vodka",
    "100ml double cream","300g raw king prawns","400g fresh tagliatelle or linguine",
    "1 cup grated cheese"]}
  </script>`;

  const recipe = extractRecipe(html, sourceUrl);
  assert.deepEqual(recipe.ingredients, [
    { metric: "400 g", imperial: "14⅒ oz", name: "jar spicy tomato pasta sauce", sourceSystem: "metric" },
    { metric: "59 ml", imperial: "4 tbsp", name: "vodka", sourceSystem: "imperial" },
    { metric: "100 ml", imperial: "0.4 cup", name: "double cream", sourceSystem: "metric" },
    { metric: "300 g", imperial: "10.6 oz", name: "raw king prawns", sourceSystem: "metric" },
    { metric: "400 g", imperial: "14⅒ oz", name: "fresh tagliatelle or linguine", sourceSystem: "metric" },
    { metric: "237 ml", imperial: "1 cup", name: "grated cheese", sourceSystem: "imperial" },
  ]);
});

test("converts amounts from a newly imported recipe for the selected system and servings", () => {
  const recipe = extractRecipe(`<script type="application/ld+json">
    {"@type":"Recipe","name":"Weeknight rice","recipeYield":"2 servings",
    "recipeIngredient":["1 cup rice","100 g onion"],
    "recipeInstructions":["Add 1 cup stock and bake at 180°C."]}
  </script>`, sourceUrl);

  assert.equal(getDisplayAmount(recipe.ingredients[0], "metric", 4, recipe.servings), "473 ml");
  assert.equal(getDisplayAmount(recipe.ingredients[1], "imperial", 4, recipe.servings), "7.1 oz");
  assert.equal(
    transformStepAmounts(recipe.steps[0], "imperial", 4, recipe.servings),
    "Add 2 cups stock and bake at 356°F.",
  );
});
