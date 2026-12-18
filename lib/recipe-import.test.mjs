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
<<<<<<< HEAD
    { metric: "60 ml", imperial: "4 tbsp", name: "vodka", sourceSystem: "imperial" },
=======
    { metric: "59 ml", imperial: "4 tbsp", name: "vodka", sourceSystem: "imperial" },
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
    { metric: "100 ml", imperial: "0.4 cup", name: "double cream", sourceSystem: "metric" },
    { metric: "300 g", imperial: "10.6 oz", name: "raw king prawns", sourceSystem: "metric" },
    { metric: "400 g", imperial: "14⅒ oz", name: "fresh tagliatelle or linguine", sourceSystem: "metric" },
    { metric: "237 ml", imperial: "1 cup", name: "grated cheese", sourceSystem: "imperial" },
  ]);
});

<<<<<<< HEAD
test("parses BBC-style mixed fractions, paired units, package multipliers, and handfuls", () => {
  const ingredients = [
    "\u20601kg/2lb 4oz chicken thighs, skin on, bone in",
    "1½ tbsp olive oil",
    "1 onion, finely chopped",
    "\u20603 large garlic cloves, crushed",
    "2 tbsp tomato purée",
    "2 tsp smoked paprika",
    "100g/3½oz pitted green olives",
    "1 tbsp or 15 ml tomato paste",
    "handful fresh mint, finely chopped",
    "\u2060small handful fresh flatleaf parsley",
    "\u20602 x 250g pouches microwave brown rice",
  ];
  const recipe = extractRecipe(
    `<script type="application/ld+json">${JSON.stringify({
      "@type": "Recipe",
      name: "One pan harissa chicken and chickpeas",
      recipeIngredient: ingredients,
    })}</script>`,
    sourceUrl,
  );
  const byName = (part) => recipe.ingredients.find(({ name }) => name.includes(part));

  assert.deepEqual(byName("chicken thighs"), {
    metric: "1 kg",
    imperial: "2 lb 4 oz",
    name: "chicken thighs, skin on, bone in",
  });
  assert.deepEqual(byName("olive oil"), {
    metric: "23 ml",
    imperial: "1½ tbsp",
    name: "olive oil",
    sourceSystem: "imperial",
  });
  assert.equal(byName("large garlic cloves").metric, "3");
  assert.equal(byName("large garlic cloves").name, "large garlic cloves, crushed");
  assert.equal(byName("tomato purée").imperial, "2 tbsp");
  assert.equal(byName("tomato purée").metric, "30 ml");
  assert.equal(byName("smoked paprika").imperial, "2 tsp");
  assert.equal(byName("smoked paprika").metric, "10 ml");
  assert.equal(byName("olives").imperial, "3½ oz");
  assert.equal(byName("olives").metric, "100 g");
  assert.equal(byName("tomato paste").metric, "15 ml");
  assert.equal(byName("tomato paste").imperial, "1 tbsp");
  assert.equal(byName("fresh mint").metric, "1 handful");
  assert.equal(byName("fresh flatleaf parsley").metric, "1 small handful");
  assert.equal(byName("brown rice").metric, "500 g");
  assert.equal(byName("brown rice").name, "pouches microwave brown rice");
});

=======
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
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
<<<<<<< HEAD

test("scales and converts compound pounds-and-ounces amounts", () => {
  const recipe = extractRecipe(`<script type="application/ld+json">
    {"@type":"Recipe","name":"Chicken","recipeYield":"4 servings",
    "recipeIngredient":["1kg/2lb 4oz chicken thighs"]}
  </script>`, sourceUrl);

  assert.equal(getDisplayAmount(recipe.ingredients[0], "imperial", 2, recipe.servings), "1 lb 2 oz");
  assert.equal(getDisplayAmount(recipe.ingredients[0], "metric", 2, recipe.servings), "½ kg");
});
=======
>>>>>>> e22a03536562f315bbddb8faa58fe609fe7a597c
