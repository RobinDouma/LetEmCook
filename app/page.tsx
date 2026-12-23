"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dispatch, FormEvent, ReactNode, SetStateAction } from "react";
import {
  convertAmount,
  getDisplayAmount,
  transformStepAmounts,
  type UnitSystem,
} from "@/lib/recipe-units";
import {
  isAppLanguage,
  languageOptions,
  translate,
  type AppLanguage,
  type TranslationKey,
} from "@/lib/translations";
import { supabase } from "@/lib/supabase";

type Ingredient = {
  metric: string;
  imperial: string;
  name: string;
  sourceSystem?: UnitSystem;
};

type Recipe = {
  id: string;
  title: string;
  description: string;
  image: string;
  tags: string[];
  favorite: boolean;
  servings: number;
  prepTime: number;
  cookTime: number;
  ingredients: Ingredient[];
  steps: string[];
  sharedBy?: string;
  copiedFrom?: string;
  source?: string;
};

type View = "cookbook" | "favorites" | "shared" | "recent";
type ImportMethod = "link" | "text" | "photo" | "manual";

const totalRecipeTime = (recipe: Recipe) => recipe.prepTime + recipe.cookTime;

type RecipeImportResult = {
  title: string;
  description: string;
  image: string;
  servings: number | null;
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  sourceUrl: string;
  foundRecipe: boolean;
  warnings: string[];
  error?: string;
};

const toRow = (recipe: Recipe) => ({
  id: recipe.id,
  title: recipe.title,
  description: recipe.description,
  image: recipe.image,
  tags: recipe.tags,
  favorite: recipe.favorite,
  servings: recipe.servings,
  prep_time: recipe.prepTime,
  cook_time: recipe.cookTime,
  ingredients: recipe.ingredients,
  steps: recipe.steps,
  shared_by: recipe.sharedBy ?? null,
  copied_from: recipe.copiedFrom ?? null,
  source: recipe.source ?? null,
});

const fromRow = (row: Record<string, unknown>): Recipe => ({
  id: String(row.id),
  title: String(row.title ?? ""),
  description: String(row.description ?? ""),
  image: String(row.image ?? ""),
  tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
  favorite: Boolean(row.favorite),
  servings: Number(row.servings ?? 1),
  prepTime: Number(row.prep_time ?? 0),
  cookTime: Number(row.cook_time ?? 0),
  ingredients: Array.isArray(row.ingredients) ? (row.ingredients as Ingredient[]) : [],
  steps: Array.isArray(row.steps) ? (row.steps as string[]) : [],
  sharedBy: row.shared_by ? String(row.shared_by) : undefined,
  copiedFrom: row.copied_from ? String(row.copied_from) : undefined,
  source: row.source ? String(row.source) : undefined,
});

const initialRecipes: Recipe[] = [
  {
    id: "lemon-pancakes",
    title: "Lemon ricotta pancakes",
    description: "Cloud-soft middles, golden edges, and a little lemon zest.",
    image:
      "https://images.unsplash.com/photo-1528207776546-365bb710ee93?auto=format&fit=crop&w=1200&q=85",
    tags: ["Brunch", "Vegetarian", "Weekend", "Breakfast", "Cheese"],
    favorite: true,
    servings: 4,
    prepTime: 10,
    cookTime: 15,
    ingredients: [
      { metric: "180 g", imperial: "1½ cups", name: "all-purpose flour" },
      { metric: "250 g", imperial: "1 cup", name: "whole-milk ricotta" },
      { metric: "2", imperial: "2", name: "large eggs" },
      { metric: "1", imperial: "1", name: "lemon, zested" },
      { metric: "180 ml", imperial: "¾ cup", name: "milk" },
    ],
    steps: [
      "Whisk the flour, a pinch of salt, and lemon zest in a large bowl.",
      "In another bowl, gently mix ricotta, eggs, and milk until just combined.",
      "Fold the wet ingredients into the flour. A few small lumps are just right.",
      "Cook small ladles of batter in a buttered pan until golden on both sides.",
    ],
  },
  {
    id: "crunchy-chickpea-bowls",
    title: "Crunchy chickpea bowls",
    description: "Herby greens, warm spiced chickpeas, and a bright lemon tahini.",
    image:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=85",
    tags: ["Quick", "Vegetarian", "Weeknight", "Vegan"],
    favorite: false,
    servings: 2,
    prepTime: 15,
    cookTime: 15,
    ingredients: [
      { metric: "400 g", imperial: "14 oz", name: "chickpeas, drained" },
      { metric: "1", imperial: "1", name: "cucumber, chopped" },
      { metric: "100 g", imperial: "3½ oz", name: "baby spinach" },
      { metric: "2 tbsp", imperial: "2 tbsp", name: "tahini" },
      { metric: "1", imperial: "1", name: "lemon, juiced" },
    ],
    steps: [
      "Pat the chickpeas dry, then toss with olive oil, cumin, and flaky salt.",
      "Roast at 220°C / 425°F until crisp, about 20 minutes.",
      "Whisk tahini, lemon juice, and a splash of cold water until pourable.",
      "Pile the greens and cucumber into bowls. Add chickpeas and plenty of sauce.",
    ],
  },
  {
    id: "miso-salmon",
    title: "Miso butter salmon",
    description: "A glossy, savory-sweet glaze with rice and quick greens.",
    image:
      "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=1200&q=85",
    tags: ["Quick", "Seafood", "Weeknight", "Fish", "Asian", "Japanese"],
    favorite: true,
    servings: 2,
    prepTime: 10,
    cookTime: 12,
    ingredients: [
      { metric: "2 × 150 g", imperial: "2 × 5 oz", name: "salmon fillets" },
      { metric: "1 tbsp", imperial: "1 tbsp", name: "white miso" },
      { metric: "25 g", imperial: "2 tbsp", name: "unsalted butter" },
      { metric: "1 tbsp", imperial: "1 tbsp", name: "honey" },
      { metric: "200 g", imperial: "7 oz", name: "tenderstem broccoli" },
    ],
    steps: [
      "Stir the miso, softened butter, and honey together into a smooth paste.",
      "Sear the salmon skin-side down in a hot pan until the skin is crisp.",
      "Turn, brush with miso butter, and cook for 3–4 minutes until just done.",
      "Serve with steamed rice and greens, spooning over any buttery pan sauce.",
    ],
  },
  {
    id: "tomato-orzo",
    title: "Brown butter tomato orzo",
    description: "One-pan comfort with sweet tomatoes, basil, and parmesan.",
    image:
      "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1200&q=85",
    tags: ["Vegetarian", "Comfort", "Weeknight", "Italian", "Cheese"],
    favorite: false,
    servings: 3,
    prepTime: 10,
    cookTime: 25,
    ingredients: [
      { metric: "250 g", imperial: "1¼ cups", name: "orzo" },
      { metric: "300 g", imperial: "10½ oz", name: "cherry tomatoes" },
      { metric: "700 ml", imperial: "3 cups", name: "vegetable stock" },
      { metric: "40 g", imperial: "⅓ cup", name: "parmesan, finely grated" },
      { metric: "1 handful", imperial: "1 handful", name: "fresh basil" },
    ],
    steps: [
      "Melt the butter in a deep pan and let it turn nutty and golden.",
      "Add tomatoes and a pinch of salt. Cook until they begin to burst.",
      "Stir in the orzo and stock. Simmer gently, stirring now and then.",
      "Finish with parmesan, torn basil, and plenty of black pepper.",
    ],
  },
  {
    id: "citrus-focaccia",
    title: "Sunday citrus focaccia",
    description: "Olive-oil rich, crisp underneath, and dotted with rosemary.",
    image:
      "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=1200&q=85",
    tags: ["Baking", "Vegetarian", "Weekend", "Italian"],
    favorite: false,
    servings: 8,
    prepTime: 25,
    cookTime: 25,
    sharedBy: "Elise",
    ingredients: [
      { metric: "500 g", imperial: "4 cups", name: "strong white flour" },
      { metric: "7 g", imperial: "2¼ tsp", name: "instant yeast" },
      { metric: "350 ml", imperial: "1½ cups", name: "warm water" },
      { metric: "80 ml", imperial: "⅓ cup", name: "good olive oil" },
      { metric: "2 tbsp", imperial: "2 tbsp", name: "fresh rosemary" },
    ],
    steps: [
      "Mix flour, yeast, water, and a generous glug of olive oil into a sticky dough.",
      "Cover and leave somewhere warm until doubled, about 90 minutes.",
      "Stretch into an oiled tray. Dimple all over and scatter with rosemary and salt.",
      "Bake at 220°C / 425°F until puffed, deeply golden, and irresistible.",
    ],
  },
  {
    id: "lemon-cake",
    title: "Olive oil lemon cake",
    description: "Tender crumb, lots of zest, and a spoonful of thick yogurt.",
    image:
      "https://images.unsplash.com/photo-1519915028121-7d3463d20b13?auto=format&fit=crop&w=1200&q=85",
    tags: ["Baking", "Vegetarian", "Sweet", "Dessert", "Italian"],
    favorite: false,
    servings: 8,
    prepTime: 15,
    cookTime: 40,
    sharedBy: "Jo",
    ingredients: [
      { metric: "200 g", imperial: "1 cup", name: "caster sugar" },
      { metric: "3", imperial: "3", name: "eggs" },
      { metric: "180 ml", imperial: "¾ cup", name: "olive oil" },
      { metric: "220 g", imperial: "1¾ cups", name: "plain flour" },
      { metric: "2", imperial: "2", name: "lemons, zested and juiced" },
    ],
    steps: [
      "Whisk the sugar and eggs until pale and a little foamy.",
      "Slowly whisk in the olive oil, then fold in flour and lemon zest.",
      "Pour into a lined tin and bake at 175°C / 350°F for 35–40 minutes.",
      "Cool before slicing. Lovely with thick yogurt and a little honey.",
    ],
  },
  {
    id: "gnocchi-tray",
    title: "Crispy tray-bake gnocchi",
    description: "No boiling, one pan, and plenty of melty mozzarella.",
    image:
      "https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=1200&q=85",
    tags: ["Quick", "Vegetarian", "Weeknight", "Italian", "Cheese"],
    favorite: false,
    servings: 4,
    prepTime: 8,
    cookTime: 22,
    sharedBy: "Sam",
    ingredients: [
      { metric: "500 g", imperial: "1 lb", name: "shelf-stable gnocchi" },
      { metric: "250 g", imperial: "9 oz", name: "cherry tomatoes" },
      { metric: "1", imperial: "1", name: "red onion, sliced" },
      { metric: "150 g", imperial: "5 oz", name: "mozzarella" },
      { metric: "1 handful", imperial: "1 handful", name: "fresh basil" },
    ],
    steps: [
      "Tip the gnocchi, tomatoes, and onion onto an oiled baking tray.",
      "Season generously and toss everything together.",
      "Roast at 220°C / 425°F for 18 minutes, then tear over mozzarella.",
      "Bake until the cheese melts and the gnocchi is crisp at the edges.",
    ],
  },
];

const suggestedTags = [
  "Air fryer",
  "American",
  "Asian",
  "Baking",
  "Beef",
  "Breakfast",
  "Brunch",
  "Budget-friendly",
  "Cheese",
  "Chicken",
  "Chinese",
  "Comfort",
  "Dairy-free",
  "Dessert",
  "Dinner",
  "Freezer-friendly",
  "Fish",
  "French",
  "Gluten-free",
  "High-protein",
  "Indian",
  "Italian",
  "Japanese",
  "Kid-friendly",
  "Korean",
  "Lamb",
  "Lunch",
  "Make-ahead",
  "Meal prep",
  "Mediterranean",
  "Mexican",
  "Middle Eastern",
  "Nut-free",
  "One-pot",
  "Pescatarian",
  "Pork",
  "Quick",
  "Seafood",
  "Snack",
  "Sweet",
  "Thai",
  "Turkey",
  "Vegan",
  "Vegetarian",
  "Weeknight",
  "Weekend",
];

const filters: { id: View; icon: IconName }[] = [
  { id: "cookbook", icon: "book" },
  { id: "favorites", icon: "heart" },
  { id: "shared", icon: "people" },
  { id: "recent", icon: "clock" },
];

type IconName =
  | "arrow"
  | "book"
  | "camera"
  | "check"
  | "chevron"
  | "clock"
  | "close"
  | "globe"
  | "heart"
  | "link"
  | "minus"
  | "more"
  | "people"
  | "plus"
  | "search"
  | "sparkle"
  | "sun"
  | "upload";

function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    book: (
      <>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" />
        <path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20" />
      </>
    ),
    camera: (
      <>
        <path d="M14 5h-4L8 7H4v12h16V7h-4z" />
        <circle cx="12" cy="13" r="3.2" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    chevron: <path d="m6 9 6 6 6-6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
      </>
    ),
    heart: (
      <path d="M20.8 8.7c0 5.1-8.8 10.1-8.8 10.1S3.2 13.8 3.2 8.7A4.4 4.4 0 0 1 12 6.5a4.4 4.4 0 0 1 8.8 2.2Z" />
    ),
    link: (
      <>
        <path d="M10 13a5 5 0 0 0 7.1 0l2-2A5 5 0 0 0 12 3.9l-1.1 1.1" />
        <path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1" />
      </>
    ),
    minus: <path d="M5 12h14" />,
    more: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
    people: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    sparkle: (
      <>
        <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
        <path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </>
    ),
    upload: (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m17 8-5-5-5 5m5-5v12" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function makeEditableCopy(recipe: Recipe): Recipe {
  return {
    ...recipe,
    id: `${recipe.id}-copy-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    favorite: false,
    sharedBy: undefined,
    copiedFrom: recipe.sharedBy,
    ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient })),
    steps: [...recipe.steps],
  };
}


function TagEditor({
  selectedTags,
  availableTags,
  suggestedTags: tagSuggestions,
  onChange,
  label,
  chooseTags,
  placeholder,
  addLabel,
  localizeTag,
  language,
}: {
  selectedTags: string[];
  availableTags: string[];
  suggestedTags: string[];
  onChange: (tags: string[]) => void;
  label: string;
  chooseTags: string;
  placeholder: string;
  addLabel: string;
  localizeTag: (tag: string) => string;
  language: AppLanguage;
}) {
  const [newTag, setNewTag] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const choiceMap = new Map<string, string>();

  for (const tag of [...tagSuggestions, ...availableTags, ...selectedTags]) {
    if (tag.trim()) {
      choiceMap.set(
        tag.toLowerCase(),
        choiceMap.get(tag.toLowerCase()) ?? tag.trim(),
      );
    }
  }

  const choices = [...choiceMap.values()].sort(
    (a, b) => localizeTag(a).localeCompare(localizeTag(b), language),
  );

  const isSelected = (tag: string) =>
    selectedTags.some(
      (selectedTag) => selectedTag.toLowerCase() === tag.toLowerCase(),
    );

  const query = newTag.trim().toLocaleLowerCase();

  const matches = choices.filter(
    (tag) =>
      (!query || localizeTag(tag).toLocaleLowerCase().includes(query)) &&
      !isSelected(tag),
  );

  const listId = "tag-editor-suggestions";

  const addTag = (tag: string) => {
    const canonicalTag =
      choices.find((choice) => choice.toLowerCase() === tag.toLowerCase()) ?? tag.trim();

    if (canonicalTag && !isSelected(canonicalTag)) {
      onChange([...selectedTags, canonicalTag]);
    }

    setNewTag("");
    setIsOpen(false);
    setActiveSuggestion(-1);
  };

  const toggleTag = (tag: string) => {
    onChange(
      isSelected(tag)
        ? selectedTags.filter(
            (selectedTag) => selectedTag.toLowerCase() !== tag.toLowerCase(),
          )
        : [...selectedTags, tag],
    );
  };

  return (
    <div className="tag-editor">
      <span className="tag-editor-label">{label}</span>

      <div className="tag-select">
        <div className="tag-select-summary-text">
          {selectedTags.length
            ? selectedTags.map(localizeTag).join(", ")
            : chooseTags}
        </div>

        <div className="tag-entry ingredient-name-field">
          <input
            role="combobox"
            aria-label={placeholder}
            aria-autocomplete="list"
            aria-expanded={isOpen && matches.length > 0}
            aria-controls={listId}
            aria-activedescendant={
              isOpen && activeSuggestion >= 0
                ? `${listId}-option-${activeSuggestion}`
                : undefined
            }
            value={newTag}
            onFocus={() => setIsOpen(true)}
            onBlur={() => setIsOpen(false)}
            onChange={(event) => {
              setNewTag(event.target.value);
              setActiveSuggestion(-1);
              setIsOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && matches.length > 0) {
                event.preventDefault();
                setIsOpen(true);
                setActiveSuggestion((current) =>
                  (current + 1) % matches.length,
                );
              } else if (event.key === "ArrowUp" && matches.length > 0) {
                event.preventDefault();
                setIsOpen(true);
                setActiveSuggestion((current) =>
                  current <= 0 ? matches.length - 1 : current - 1,
                );
              } else if (event.key === "Enter") {
                event.preventDefault();

                if (isOpen && matches.length > 0) {
                  addTag(matches[activeSuggestion] ?? matches[0]);
                } else if (newTag.trim()) {
                  addTag(newTag);
                }
              } else if (event.key === "Escape") {
                setIsOpen(false);
                setActiveSuggestion(-1);
              }
            }}
            placeholder={placeholder}
            autoComplete="off"
          />

          {isOpen && matches.length > 0 && (
            <div
              id={listId}
              className="ingredient-filter-suggestions ingredient-name-suggestions"
              role="listbox"
            >
              {matches.map((tag, index) => (
                <button
                  type="button"
                  role="option"
                  id={`${listId}-option-${index}`}
                  aria-selected={activeSuggestion === index}
                  key={tag}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActiveSuggestion(index)}
                  onClick={() => addTag(tag)}
                >
                  {localizeTag(tag)}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="small-add"
            onClick={() => addTag(newTag)}
            disabled={!newTag.trim()}
          >
            {addLabel}
          </button>
        </div>
      </div>

      <div className="tag-select-options" role="group" aria-label={label}>
        {selectedTags.map((tag) => (
          <label className="tag-select-option" key={tag}>
            <input
              type="checkbox"
              checked
              onChange={() => toggleTag(tag)}
            />
            <span>{localizeTag(tag)}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function IngredientNameInput({
  id,
  value,
  suggestions,
  label,
  placeholder,
  onChange,
}: {
  id: string;
  value: string;
  suggestions: string[];
  label: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const query = value.trim().toLocaleLowerCase();
  const matches = query
    ? suggestions
        .filter(
          (suggestion) =>
            suggestion.toLocaleLowerCase().includes(query) &&
            suggestion.toLocaleLowerCase() !== query,
        )
        .slice(0, 6)
    : [];
  const listId = `${id}-suggestions`;

  const selectSuggestion = (suggestion: string) => {
    onChange(suggestion);
    setIsOpen(false);
    setActiveSuggestion(-1);
  };

  return (
    <div className="ingredient-name-field">
      <input
        id={id}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={isOpen && matches.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && activeSuggestion >= 0
            ? `${listId}-option-${activeSuggestion}`
            : undefined
        }
        value={value}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onChange={(event) => {
          onChange(event.target.value);
          setActiveSuggestion(-1);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && matches.length > 0) {
            event.preventDefault();
            setIsOpen(true);
            setActiveSuggestion((current) => (current + 1) % matches.length);
          } else if (event.key === "ArrowUp" && matches.length > 0) {
            event.preventDefault();
            setIsOpen(true);
            setActiveSuggestion((current) =>
              current <= 0 ? matches.length - 1 : current - 1,
            );
          } else if (event.key === "Enter" && isOpen && matches.length > 0) {
            event.preventDefault();
            selectSuggestion(matches[activeSuggestion] ?? matches[0]);
          } else if (event.key === "Escape") {
            setIsOpen(false);
            setActiveSuggestion(-1);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
      />
      {isOpen && matches.length > 0 && (
        <div
          id={listId}
          className="ingredient-filter-suggestions ingredient-name-suggestions"
          role="listbox"
        >
          {matches.map((suggestion, index) => (
            <button
              type="button"
              role="option"
              id={`${listId}-option-${index}`}
              aria-selected={activeSuggestion === index}
              key={suggestion}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActiveSuggestion(index)}
              onClick={() => selectSuggestion(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipesLoaded, setRecipesLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadRecipes = async () => {
      const { data, error } = await supabase.from("recipes").select("*");
      if (cancelled) return;
      if (error) {
        setRecipes(initialRecipes);
      } else {
        setRecipes((data ?? []).map(fromRow));
      }
      setRecipesLoaded(true);
    };
    loadRecipes();
    return () => {
      cancelled = true;
    };
  }, []);
  const [view, setView] = useState<View>("cookbook");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [selectedFilterTags, setSelectedFilterTags] = useState<string[]>([]);
  const [minimumCookTimeFilter, setMinimumCookTimeFilter] = useState(0);
  const [maxCookTimeFilter, setMaxCookTimeFilter] = useState<number | null>(null);
  const [selectedFilterIngredients, setSelectedFilterIngredients] = useState<string[]>([]);
  const [ingredientInput, setIngredientInput] = useState("");
  const [activeIngredientSuggestion, setActiveIngredientSuggestion] = useState(-1);
  const [search, setSearch] = useState("");
  const [units, setUnits] = useState<UnitSystem>("metric");
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [languageOpen, setLanguageOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [selectedServings, setSelectedServings] = useState(1);
  const [editDraft, setEditDraft] = useState<Recipe | null>(null);
  const [checkedIngredients, setCheckedIngredients] = useState<number[]>([]);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [importMethod, setImportMethod] = useState<ImportMethod>("link");
  const [importValue, setImportValue] = useState("");
  const [importPhoto, setImportPhoto] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [draftImportNotice, setDraftImportNotice] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftImage, setDraftImage] = useState("");
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftIngredients, setDraftIngredients] = useState<Ingredient[]>([
    { metric: "", imperial: "", name: "" },
  ]);
  const [draftSteps, setDraftSteps] = useState<string[]>([""]);
  const [draftDescription, setDraftDescription] = useState("");
  const [draftServings, setDraftServings] = useState(2);
  const [draftPrepTime, setDraftPrepTime] = useState(15);
  const [draftCookTime, setDraftCookTime] = useState(20);
  const [toast, setToast] = useState("");
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const t = (key: TranslationKey, values?: Record<string, string | number>) =>
    translate(language, key, values);
  const importWarningKeys: Record<string, TranslationKey> = {
    "This page doesn't publish machine-readable recipe details. We filled in page information where available; add the ingredients and steps yourself.":
      "noStructuredData",
    "The page didn't publish an ingredient list; add the ingredients yourself.": "noIngredients",
    "The page didn't publish cooking steps; add them yourself.": "noSteps",
    "The page didn't specify servings; check the default.": "noServings",
    "The page didn't list a separate cook time; review that field.": "noCookTime",
  };
  const localizeImportWarning = (warning: string) =>
    importWarningKeys[warning] ? t(importWarningKeys[warning]) : warning;

  const availableTags = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const recipe of recipes) {
      for (const tag of new Set(recipe.tags.map((item) => item.trim()).filter(Boolean))) {
        const key = tag.toLowerCase();
        const current = counts.get(key);
        counts.set(key, current ? { ...current, count: current.count + 1 } : { label: tag, count: 1 });
      }
    }
    return [...counts.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .map(({ label }) => label);
  }, [recipes]);
  const allRecipeIngredients = useMemo(() => {
    const ingredientsByName = new Map<string, string>();
    for (const recipe of recipes) {
      for (const ingredient of recipe.ingredients) {
        const name = ingredient.name.trim();
        const key = name.toLowerCase();
        if (name && !ingredientsByName.has(key)) ingredientsByName.set(key, name);
      }
    }
    return [...ingredientsByName.values()].sort((a, b) =>
      a.localeCompare(b, language, { sensitivity: "base" }),
    );
  }, [language, recipes]);
  const cookbookIngredients = useMemo(() => {
    const ingredientsByName = new Map<string, string>();
    for (const recipe of recipes) {
      if (recipe.sharedBy) continue;
      for (const ingredient of recipe.ingredients) {
        const name = ingredient.name.trim();
        const key = name.toLowerCase();
        if (name && !ingredientsByName.has(key)) ingredientsByName.set(key, name);
      }
    }
    return [...ingredientsByName.values()].sort((a, b) =>
      a.localeCompare(b, language, { sensitivity: "base" }),
    );
  }, [language, recipes]);
  const ingredientSuggestions = useMemo(() => {
    const query = ingredientInput.trim().toLowerCase();
    if (!query) return [];
    return cookbookIngredients
      .filter(
        (ingredient) =>
          ingredient.toLowerCase().includes(query) &&
          !selectedFilterIngredients.some(
            (selected) => selected.toLowerCase() === ingredient.toLowerCase(),
          ),
      )
      .slice(0, 6);
  }, [cookbookIngredients, ingredientInput, selectedFilterIngredients]);
  const recipeCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    return recipes.filter((recipe) => {
      const matchesView =
        view === "shared"
          ? Boolean(recipe.sharedBy)
          : view === "favorites"
            ? recipe.favorite
            : !recipe.sharedBy;
      const matchesTags =
        selectedFilterTags.length === 0 ||
        selectedFilterTags.some((tag) =>
          recipe.tags.some((recipeTag) => recipeTag.toLowerCase() === tag.toLowerCase()),
        );
      const matchesIngredients =
        selectedFilterIngredients.length === 0 ||
        selectedFilterIngredients.every((selectedIngredient) =>
          recipe.ingredients.some((ingredient) =>
            ingredient.name.toLowerCase().includes(selectedIngredient.toLowerCase()),
          ),
        );
      const matchesSearch =
        !query ||
        [recipe.title, recipe.description, ...recipe.tags, recipe.sharedBy ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return matchesView && matchesTags && matchesIngredients && matchesSearch;
    });
  }, [recipes, search, selectedFilterIngredients, selectedFilterTags, view]);
  const maxAvailableCookTime = Math.max(
    0,
    ...recipeCandidates.map(totalRecipeTime),
  );
  const timeSliderMax = Math.max(1, maxAvailableCookTime);
  const minimumCookTimeValue = Math.min(minimumCookTimeFilter, maxAvailableCookTime);
  const maxCookTimeValue = Math.max(
    minimumCookTimeValue,
    Math.min(maxCookTimeFilter ?? maxAvailableCookTime, maxAvailableCookTime),
  );
  const activeFilterCount =
    selectedFilterTags.length +
    (minimumCookTimeValue > 0 || maxCookTimeValue < maxAvailableCookTime ? 1 : 0) +
    selectedFilterIngredients.length;
  const clearRecipeFilters = () => {
    setSelectedFilterTags([]);
    setMinimumCookTimeFilter(0);
    setMaxCookTimeFilter(null);
    setSelectedFilterIngredients([]);
    setIngredientInput("");
    setActiveIngredientSuggestion(-1);
  };
  const addIngredientFilter = (ingredient: string) => {
    const name = ingredient.trim();
    const cookbookName = cookbookIngredients.find(
      (item) => item.toLowerCase() === name.toLowerCase(),
    ) ?? ingredientSuggestions[0];
    if (!cookbookName) return;
    setSelectedFilterIngredients((current) =>
      current.some((item) => item.toLowerCase() === cookbookName.toLowerCase())
        ? current
        : [...current, cookbookName],
    );
    setIngredientInput("");
    setActiveIngredientSuggestion(-1);
  };

  useEffect(() => {
    setSelectedFilterTags((current) => current.filter((tag) => availableTags.includes(tag)));
  }, [availableTags]);

  useEffect(() => {
    setSelectedFilterIngredients((current) =>
      current.filter((ingredient) =>
        cookbookIngredients.some(
          (item) => item.toLowerCase() === ingredient.toLowerCase(),
        ),
      ),
    );
  }, [cookbookIngredients]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = translate(language, "documentTitle");
  }, [language]);

  useEffect(() => {
    try {
      const savedLanguage = window.localStorage.getItem("letemcook-language");
      if (savedLanguage && isAppLanguage(savedLanguage)) setLanguage(savedLanguage);
    } catch {
      setToast(translate("en", "languageLoadError"));
    }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
        console.error("Service worker registration failed.", error);
        setToast(translate(language, "offlineShellError"));
      });
    }
  }, [language]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterMenuRef.current?.contains(event.target)) {
        setFilterMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [filterMenuOpen]);

  const filteredRecipes = useMemo(
    () =>
      recipeCandidates.filter(
        (recipe) =>
          totalRecipeTime(recipe) >= minimumCookTimeValue &&
          totalRecipeTime(recipe) <= maxCookTimeValue,
      ),
    [maxCookTimeValue, minimumCookTimeValue, recipeCandidates],
  );

  const viewCopy: Record<View, { title: string; eyebrow: string; description: string }> = {
    cookbook: {
      title: t("yourCookbook"),
      eyebrow: t("cookbookEyebrow"),
      description: t("cookbookDescription"),
    },
    favorites: {
      title: t("yourFavorites"),
      eyebrow: t("favoritesEyebrow"),
      description: t("favoritesDescription"),
    },
    shared: {
      title: t("sharedWithYou"),
      eyebrow: t("sharedEyebrow"),
      description: t("sharedDescription"),
    },
    recent: {
      title: t("recentlyAdded"),
      eyebrow: t("recentEyebrow"),
      description: t("recentDescription"),
    },
  };

  const openRecipe = (recipe: Recipe) => {
    setSelectedRecipe(recipe);
    setSelectedServings(recipe.servings);
    setEditDraft(null);
    setCheckedIngredients([]);
    setCheckedSteps([]);
  };

  const toggleFavorite = (id: string) => {
    let nextFavorite = false;
    setRecipes((current) =>
      current.map((recipe) => {
        if (recipe.id !== id) return recipe;
        nextFavorite = !recipe.favorite;
        return { ...recipe, favorite: nextFavorite };
      }),
    );
    setSelectedRecipe((current) =>
      current?.id === id ? { ...current, favorite: !current.favorite } : current,
    );
    void supabase.from("recipes").update({ favorite: nextFavorite }).eq("id", id);
  };

  const toggleSelected = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  const addSelected = () => {
    const selected = recipes.filter((recipe) => selectedIds.includes(recipe.id));
    if (!selected.length) return;
    const copies = selected.map(makeEditableCopy);
    setRecipes((current) => [...copies, ...current]);
    void supabase.from("recipes").upsert(copies.map(toRow));
    setSelectedIds([]);
    setView("cookbook");
    clearRecipeFilters();
    setToast(
      t("editableCopiesAdded", {
        count: copies.length,
        label: t(copies.length === 1 ? "copyAdded" : "copiesAdded"),
      }),
    );
  };

  const addSharedCopy = (recipe: Recipe) => {
    const copy = makeEditableCopy(recipe);
    setRecipes((current) => [copy, ...current]);
    void supabase.from("recipes").upsert(toRow(copy));
    setSelectedRecipe(copy);
    setSelectedServings(copy.servings);
    setView("cookbook");
    clearRecipeFilters();
    setToast(t("editableCopyAdded"));
  };

  const setEditField = <K extends keyof Recipe>(key: K, value: Recipe[K]) => {
    setEditDraft((current) => (current ? { ...current, [key]: value } : current));
  };

  const updateIngredient = (
    setter: Dispatch<SetStateAction<Ingredient[]>>,
    index: number,
    key: "metric" | "imperial" | "name",
    value: string,
  ) => {
    setter((current) => current.map((ingredient, ingredientIndex) => {
      if (ingredientIndex !== index) return ingredient;
      if (key === "name") return { ...ingredient, name: value };
      const sourceSystem = key;
      const counterpart = key === "metric" ? "imperial" : "metric";
      return {
        ...ingredient,
        [key]: value,
        [counterpart]: convertAmount(value, counterpart),
        sourceSystem,
      };
    }));
  };

  const moveInList = <T,>(
    list: T[],
    index: number,
    direction: -1 | 1,
    setter: (next: T[]) => void,
  ) => {
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const moved = [...list];
    [moved[index], moved[target]] = [moved[target], moved[index]];
    setter(moved);
  };

  const saveEdits = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editDraft) return;
    const updated = {
      ...editDraft,
      ingredients: editDraft.ingredients.filter(
        (ingredient) => ingredient.name.trim() || ingredient.metric.trim() || ingredient.imperial.trim(),
      ),
      steps: editDraft.steps.filter((step) => step.trim()),
    };
    setRecipes((current) => current.map((recipe) => (recipe.id === updated.id ? updated : recipe)));
    void supabase.from("recipes").upsert(toRow(updated));
    setSelectedRecipe(updated);
    setSelectedServings(updated.servings);
    setEditDraft(null);
    setToast(t("recipeUpdated"));
  };

  const deleteRecipe = (id: string) => {
    setRecipes((current) => current.filter((recipe) => recipe.id !== id));
    void supabase.from("recipes").delete().eq("id", id);
    setEditDraft(null);
    setSelectedRecipe(null);
    setToast(t("recipeDeleted"));
  };

  const startImport = () => {
    setImportOpen(true);
    setImportMethod("link");
    setImportValue("");
    setImportPhoto("");
    setImportError("");
    setDraftImportNotice("");
    setDraftTitle("");
    setDraftImage("");
    setDraftTags([]);
    setDraftDescription("");
    setDraftIngredients([{ metric: "", imperial: "", name: "" }]);
    setDraftSteps([""]);
    setDraftServings(2);
    setDraftPrepTime(15);
    setDraftCookTime(20);
  };

  const createReviewDraft = async () => {
    setImportError("");
    if (importMethod === "link") {
      let url: URL;
      try {
        url = new URL(importValue.trim());
      } catch {
        setImportError(t("completeRecipeLink"));
        return;
      }
      if (url.protocol !== "https:") {
        setImportError(t("httpsRequired"));
        return;
      }

      setImporting(true);
      try {
        const response = await fetch("/api/recipes/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url.toString() }),
        });
        const result = (await response.json()) as RecipeImportResult;
        if (!response.ok) throw new Error(result.error || t("importFailed"));

        setDraftTitle(result.title);
        setDraftDescription(result.description || "");
        setDraftImage(result.image);
        setDraftIngredients(result.ingredients);
        setDraftSteps(result.steps);
        setDraftServings(result.servings ?? 2);
        setDraftPrepTime(result.prepTimeMinutes ?? 0);
        setDraftCookTime(result.cookTimeMinutes ?? 0);
        setDraftTags(result.tags);
        setImportValue(result.sourceUrl);
        setDraftImportNotice(
          result.warnings.length
            ? result.warnings.map(localizeImportWarning).join(" ")
            : t("recipeDetailsFound"),
        );
      } catch (error) {
        setImportError(
          error instanceof Error ? error.message : t("importFailedManual"),
        );
      } finally {
        setImporting(false);
      }
      return;
    }

    setDraftTitle((current) => current || t("discoveryTitle"));
    setDraftDescription(
      importMethod === "text" && importValue
        ? importValue
        : importMethod === "photo" && importValue
          ? t("photoNote", { note: importValue })
        : t("newRecipeNote"),
    );
    if (importMethod === "photo" && importPhoto) setDraftImage(importPhoto);
    setDraftImportNotice("");
  };

  const saveNewRecipe = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const recipe: Recipe = {
      id: `my-recipe-${Date.now()}`,
      title: draftTitle.trim() || t("untitledRecipe"),
      description: draftDescription.trim() || t("newRecipeDescription"),
      image:
        draftImage ||
        importPhoto ||
        "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=85",
      tags: draftTags,
      favorite: false,
      servings: draftServings,
      prepTime: draftPrepTime,
      cookTime: draftCookTime,
      ingredients: draftIngredients.filter(
        (ingredient) => ingredient.name.trim() || ingredient.metric.trim() || ingredient.imperial.trim(),
      ),
      steps: draftSteps.filter((step) => step.trim()),
      source:
        (importMethod === "link" || importMethod === "photo") && importValue.trim()
          ? importValue.trim()
          : undefined,
    };
    setRecipes((current) => [recipe, ...current]);
    void supabase.from("recipes").upsert(toRow(recipe));
    setImportOpen(false);
    setView("cookbook");
    clearRecipeFilters();
    setToast(t("draftSaved"));
  };

  const handlePhoto = (
    file: File | undefined,
    onLoaded: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setToast(t("imageRequired"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const importMethods: { id: ImportMethod; label: string; icon: IconName }[] = [
    { id: "link", label: t("websiteOrVideo"), icon: "link" },
    { id: "text", label: t("pasteText"), icon: "book" },
    { id: "photo", label: t("photo"), icon: "camera" },
    { id: "manual", label: t("startFresh"), icon: "plus" },
  ];

  const localizedTag = (tag: string) => {
    const tagKeys: Record<string, TranslationKey> = {
      "All recipes": "allRecipes",
      Quick: "quick",
      Vegetarian: "vegetarian",
      Weeknight: "weeknight",
      Comfort: "comfort",
      Brunch: "brunch",
      Weekend: "weekend",
      Seafood: "seafood",
      Baking: "baking",
      Sweet: "sweet",
      "Air fryer": "airFryer",
      Breakfast: "breakfast",
      "Budget-friendly": "budgetFriendly",
      "Dairy-free": "dairyFree",
      Dessert: "dessert",
      Dinner: "dinner",
      "Freezer-friendly": "freezerFriendly",
      "Gluten-free": "glutenFree",
      "High-protein": "highProtein",
      "Kid-friendly": "kidFriendly",
      Lunch: "lunch",
      "Make-ahead": "makeAhead",
      "Meal prep": "mealPrep",
      "Nut-free": "nutFree",
      "One-pot": "onePot",
      Pescatarian: "pescatarian",
      Snack: "snack",
      Vegan: "vegan",
      American: "american",
      Asian: "asian",
      Beef: "beef",
      Cheese: "cheese",
      Chicken: "chicken",
      Chinese: "chinese",
      Fish: "fish",
      French: "french",
      Indian: "indian",
      Italian: "italian",
      Japanese: "japanese",
      Korean: "korean",
      Lamb: "lamb",
      Mediterranean: "mediterranean",
      Mexican: "mexican",
      "Middle Eastern": "middleEastern",
      Pork: "pork",
      Thai: "thai",
      Turkey: "turkey",
    };
    const matchingTag = Object.keys(tagKeys).find(
      (knownTag) => knownTag.toLowerCase() === tag.toLowerCase(),
    );
    return matchingTag ? t(tagKeys[matchingTag]) : tag;
  };

  const localizedFilter = (filter: View) => {
    const filterKeys: Record<View, TranslationKey> = {
      cookbook: "cookbookNav",
      favorites: "favoritesNav",
      shared: "sharedNav",
      recent: "recentNav",
    };
    return t(filterKeys[filter]);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("cookbook")} aria-label={t("home")}>
          <span className="brand-mark"><Icon name="book" size={19} /></span>
          <span>Let<span>Em</span>Cook</span>
        </button>
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            aria-label={t("searchAria")}
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <kbd>⌘ K</kbd>
        </label>
        <div className="top-actions">
          <div className="unit-toggle" aria-label={t("measurementUnits")}>
            <button
              className={units === "metric" ? "unit-active" : ""}
              onClick={() => setUnits("metric")}
              aria-pressed={units === "metric"}
            >
              {t("metric")}
            </button>
            <button
              className={units === "imperial" ? "unit-active" : ""}
              onClick={() => setUnits("imperial")}
              aria-pressed={units === "imperial"}
            >
              {t("imperial")}
            </button>
          </div>
          <div className="language-wrap">
            <button
              className="icon-button language-button"
              onClick={() => setLanguageOpen((open) => !open)}
              aria-label={t("languagePreference", {
                language: languageOptions.find((option) => option.code === language)?.label ?? "English",
              })}
              aria-expanded={languageOpen}
            >
              <Icon name="globe" size={18} />
              <span>{languageOptions.find((option) => option.code === language)?.short ?? "EN"}</span>
            </button>
            {languageOpen && (
              <div className="language-menu">
                <p>{t("interfaceLanguage")}</p>
                {languageOptions.map((option) => (
                  <button
                    className={language === option.code ? "language-selected" : ""}
                    key={option.code}
                    onClick={() => {
                      setLanguage(option.code);
                      setLanguageOpen(false);
                      try {
                        window.localStorage.setItem("letemcook-language", option.code);
                        setToast(translate(option.code, "languageSaved", { language: option.label }));
                      } catch {
                        setToast(translate(option.code, "languageSaveError"));
                      }
                    }}
                  >
                    {option.label}
                    {language === option.code && <Icon name="check" size={15} />}
                  </button>
                ))}
                <small>{t("sourceLanguageNote")}</small>
              </div>
            )}
          </div>
          <button className="button button-primary top-add" onClick={startImport} aria-label={t("addRecipeAlt")}>
            <Icon name="plus" size={18} />
            <span>{t("addRecipe")}</span>
          </button>
          <button className="avatar" aria-label={t("demoProfile")}>R</button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-label">{t("yourKitchen")}</div>
          <nav className="side-nav" aria-label={t("yourKitchen")}>
            {filters.map((filter) => (
              <button
                className={`side-link ${view === filter.id ? "side-link-active" : ""}`}
                key={filter.id}
                onClick={() => {
                  setView(filter.id);
                  setSelectedIds([]);
                  setSelectedFilterTags([]);
                }}
              >
                <Icon name={filter.icon} size={19} />
                <span>{localizedFilter(filter.id)}</span>
                {filter.id === "shared" && <span className="nav-count">3</span>}
                {filter.id === "favorites" && (
                  <span className="nav-count">{recipes.filter((recipe) => recipe.favorite).length}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="sidebar-rule" />
          <div className="sidebar-label collection-label">
            <span>{t("collections")}</span>
            <button className="quiet-icon" onClick={() => setToast(t("collectionsComingSoon"))} aria-label={t("addCollection")}>
              <Icon name="plus" size={16} />
            </button>
          </div>
          <button className="collection-link" onClick={() => { setSelectedFilterTags(["Weeknight"]); setView("cookbook"); }}>
            <span className="collection-dot dot-sage" /> {t("weeknightCollection")}
          </button>
          <button className="collection-link" onClick={() => { setSelectedFilterTags(["Vegetarian"]); setView("cookbook"); }}>
            <span className="collection-dot dot-peach" /> {t("plantsCollection")}
          </button>
          <button className="collection-link" onClick={() => { setSelectedFilterTags(["Weekend"]); setView("cookbook"); }}>
            <span className="collection-dot dot-lilac" /> {t("sundayCollection")}
          </button>
          <div className="sidebar-bottom">
            <div className="kitchen-card">
              <div className="kitchen-card-icon"><Icon name="sparkle" size={17} /></div>
              <div>
                <strong>{t("privateTitle")}</strong>
                <p>{t("privateCopy")}</p>
              </div>
            </div>
            <div className="demo-profile">
              <div className="avatar avatar-small">R</div>
              <div><strong>{t("profileKitchen")}</strong><span>{t("personalCookbook")}</span></div>
              <button className="quiet-icon profile-more" onClick={() => setToast(t("profileComingSoon"))} aria-label={t("profileSettings")}>
                <Icon name="more" size={18} />
              </button>
            </div>
            <p className="demo-note">{t("demoMode")} <span>·</span> {t("resetsOnRefresh")}</p>
          </div>
        </aside>

        <main className="main-content">
          <div className="content-wrap">
            <div className="page-heading">
              <div>
                <p className="eyebrow">{viewCopy[view].eyebrow}</p>
                <h1>{viewCopy[view].title}<span className="heading-period">.</span></h1>
                <p className="page-description">{viewCopy[view].description}</p>
              </div>
              <div className="recipe-total">
                <span className="total-number">{view === "shared" ? "03" : String(recipes.filter((recipe) => !recipe.sharedBy).length).padStart(2, "0")}</span>
                <span>{view === "shared" ? t("sharedRecipes") : t("recipesSaved")}</span>
              </div>
            </div>

            {view === "shared" && (
              <section className="sharing-note">
                <div className="sharing-icon"><Icon name="people" size={19} /></div>
                <div><strong>{t("onlySharedHeadline")}</strong><p>{t("onlySharedBody")}</p></div>
                {filteredRecipes.length > 0 && (
                  <button
                    className="select-all-button"
                    onClick={() => {
                      const allSelected = filteredRecipes.every((recipe) => selectedIds.includes(recipe.id));
                      setSelectedIds((current) =>
                        allSelected
                          ? current.filter((id) => !filteredRecipes.some((recipe) => recipe.id === id))
                          : [...new Set([...current, ...filteredRecipes.map((recipe) => recipe.id)])],
                      );
                    }}
                  >
                    {filteredRecipes.every((recipe) => selectedIds.includes(recipe.id))
                      ? t("clearSelection")
                      : t("selectAllCount", { count: filteredRecipes.length })}
                  </button>
                )}
              </section>
            )}

            <div className="section-top">
              <div>
                <h2>{view === "shared" ? t("fromYourPeople") : view === "favorites" ? t("savedWithLove") : t("yourRecipes")}</h2>
                <span>{t("recipeCount", { count: filteredRecipes.length, label: t(filteredRecipes.length === 1 ? "recipeSingular" : "recipePlural") })}</span>
              </div>
              <button className="sort-button" onClick={() => setToast(t("sortLoved"))}>
                <span className="sort-dot" /> {t("curated")} <Icon name="chevron" size={15} />
              </button>
            </div>

            <div className="filter-row">
              <div className="recipe-filter-dropdown" ref={filterMenuRef}>
                <button
                  type="button"
                  className="filter-menu-button"
                  aria-expanded={filterMenuOpen}
                  aria-controls="recipe-filter-panel"
                  onClick={() => setFilterMenuOpen((open) => !open)}
                >
                  <Icon name="more" size={17} />
                  <span>{t("filterRecipes")}</span>
                  {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
                </button>
                {filterMenuOpen && <div className="filter-popover" id="recipe-filter-panel">
                  <fieldset className="filter-tag-group">
                    <legend>{t("filterTags")}</legend>
                    <div className="filter-tag-options">
                      {[...new Set([...suggestedTags, ...availableTags])]
                        .slice()
                        .sort((a, b) => localizedTag(a).localeCompare(localizedTag(b), language))
                        .map((tag) => (
                          <label className="filter-tag-option" key={tag}>
                            <input
                              type="checkbox"
                              checked={selectedFilterTags.includes(tag)}
                              onChange={(event) =>
                                setSelectedFilterTags((current) =>
                                  event.target.checked
                                    ? [...current, tag]
                                    : current.filter((selectedTag) => selectedTag !== tag),
                                )
                              }
                            />
                            <span>{localizedTag(tag)}</span>
                          </label>
                        ))}
                    </div>
                  </fieldset>
                  <div className="filter-field">
                    <span>{t("minimumCookTime")}</span>
                    <div className="time-range-slider">
                      <div className="time-range-track" />
                      <div
                        className="time-range-selected-track"
                        style={{
                          left: `${(minimumCookTimeValue / timeSliderMax) * 100}%`,
                          width: `${((maxCookTimeValue - minimumCookTimeValue) / timeSliderMax) * 100}%`,
                        }}
                      />
                      <input
                        className="time-range-min"
                        type="range"
                        min="0"
                        max={timeSliderMax}
                        value={minimumCookTimeValue}
                        aria-label={t("minimumCookTime")}
                        disabled={maxAvailableCookTime === 0}
                        onChange={(event) =>
                          setMinimumCookTimeFilter(
                            Math.min(Number(event.target.value), maxCookTimeValue),
                          )
                        }
                      />
                      <input
                        className="time-range-max"
                        type="range"
                        min="0"
                        max={timeSliderMax}
                        value={maxCookTimeValue}
                        aria-label={t("maximumCookTime")}
                        disabled={maxAvailableCookTime === 0}
                        onChange={(event) =>
                          setMaxCookTimeFilter(
                            Math.max(Number(event.target.value), minimumCookTimeValue),
                          )
                        }
                      />
                    </div>
                    <strong>{t("betweenMinutes", { min: minimumCookTimeValue, max: maxCookTimeValue })}</strong>
                  </div>
                  <div className="filter-field ingredient-filter-field">
                    <label htmlFor="ingredient-filter-input">{t("filterByIngredient")}</label>
                    <input
                      id="ingredient-filter-input"
                      type="search"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={ingredientSuggestions.length > 0}
                      aria-controls="ingredient-filter-suggestions"
                      aria-activedescendant={
                        activeIngredientSuggestion >= 0
                          ? `ingredient-filter-option-${activeIngredientSuggestion}`
                          : undefined
                      }
                      value={ingredientInput}
                      onChange={(event) => {
                        setIngredientInput(event.target.value);
                        setActiveIngredientSuggestion(-1);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowDown" && ingredientSuggestions.length > 0) {
                          event.preventDefault();
                          setActiveIngredientSuggestion(
                            (current) => (current + 1) % ingredientSuggestions.length,
                          );
                        } else if (event.key === "ArrowUp" && ingredientSuggestions.length > 0) {
                          event.preventDefault();
                          setActiveIngredientSuggestion((current) =>
                            current <= 0 ? ingredientSuggestions.length - 1 : current - 1,
                          );
                        } else if (event.key === "Enter") {
                          event.preventDefault();
                          addIngredientFilter(
                            ingredientSuggestions[activeIngredientSuggestion] ?? ingredientInput,
                          );
                        } else if (event.key === "Escape") {
                          setActiveIngredientSuggestion(-1);
                        }
                      }}
                      placeholder={t("ingredientFilterPlaceholder")}
                      autoComplete="off"
                    />
                    {ingredientSuggestions.length > 0 && (
                      <div
                        id="ingredient-filter-suggestions"
                        className="ingredient-filter-suggestions"
                        role="listbox"
                      >
                        {ingredientSuggestions.map((ingredient, index) => (
                          <button
                            type="button"
                            role="option"
                            id={`ingredient-filter-option-${index}`}
                            aria-selected={activeIngredientSuggestion === index}
                            aria-label={t("addIngredientFilter", { ingredient })}
                            key={ingredient}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseMove={() => setActiveIngredientSuggestion(index)}
                            onClick={() => addIngredientFilter(ingredient)}
                          >
                            {ingredient}
                          </button>
                        ))}
                      </div>
                    )}
                    {selectedFilterIngredients.length > 0 && (
                      <div className="selected-ingredient-filters">
                        {selectedFilterIngredients.map((ingredient) => (
                          <button
                            type="button"
                            className="selected-ingredient-chip"
                            key={ingredient}
                            aria-label={t("removeIngredientFilter", { ingredient })}
                            onClick={() =>
                              setSelectedFilterIngredients((current) =>
                                current.filter((item) => item !== ingredient),
                              )
                            }
                          >
                            {ingredient}<Icon name="close" size={12} />
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="filter-hint">{t("ingredientFilterHint")}</p>
                  </div>
                  {activeFilterCount > 0 && (
                    <button type="button" className="filter-clear-button" onClick={clearRecipeFilters}>
                      {t("clearFilters")}
                    </button>
                  )}
                </div>}
              </div>
            </div>

            {filteredRecipes.length ? (
              <div className="recipe-grid">
                {filteredRecipes.map((recipe, index) => {
                  const isSelected = selectedIds.includes(recipe.id);
                  return (
                    <article
                      className={`recipe-card ${view === "shared" && isSelected ? "recipe-card-selected" : ""}`}
                      key={recipe.id}
                      style={{ animationDelay: `${Math.min(index, 5) * 55}ms` }}
                    >
                      <div className="card-photo-wrap">
                        <button className="card-photo-button" onClick={() => openRecipe(recipe)} aria-label={t("openRecipe", { title: recipe.title })}>
                          <Image src={recipe.image} alt="" fill sizes="(max-width: 760px) 100vw, (max-width: 1150px) 50vw, 33vw" unoptimized />
                        </button>
                        {recipe.sharedBy && (
                          <button
                            className={`select-recipe ${isSelected ? "select-recipe-active" : ""}`}
                            onClick={() => toggleSelected(recipe.id)}
                            aria-label={t(isSelected ? "deselectRecipe" : "selectRecipe", { title: recipe.title })}
                            aria-pressed={isSelected}
                          >
                            {isSelected && <Icon name="check" size={15} />}
                          </button>
                        )}
                        <button
                          className={`favorite-button ${recipe.favorite ? "favorite-on" : ""}`}
                          onClick={() => toggleFavorite(recipe.id)}
                          aria-label={t(recipe.favorite ? "removeFavorite" : "addFavorite", { title: recipe.title })}
                          aria-pressed={recipe.favorite}
                        >
                          <Icon name="heart" size={18} />
                        </button>
                      </div>
                      <div className="card-body">
                        <div className="card-heading">
                          <button className="recipe-title" onClick={() => openRecipe(recipe)}>{recipe.title}</button>
                          {recipe.sharedBy && <span className="shared-by">{t("fromPerson", { name: recipe.sharedBy })}</span>}
                          {recipe.copiedFrom && <span className="shared-by">{t("copyFromPerson", { name: recipe.copiedFrom })}</span>}
                        </div>
                        <p className="recipe-description">{recipe.description}</p>
                        <div className="card-meta">
                          <span><Icon name="book" size={14} /> {totalRecipeTime(recipe)} {t("minutesShort")}</span>
                          <span className="meta-divider">·</span>
                          <span>{recipe.servings} {t("servings").toLowerCase()}</span>
                        </div>
                        {recipe.tags.length > 0 && (
                          <div className="card-tags">
                            {[...new Set(recipe.tags)].map((tag) => (
                              <span className="card-tag" key={tag}>{localizedTag(tag)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <span className="empty-icon"><Icon name={view === "favorites" ? "heart" : "book"} size={24} /></span>
                <h3>{search ? t("noRecipesFound") : view === "favorites" ? t("noFavorites") : t("freshPage")}</h3>
                <p>{search ? t("trySearchOrClear") : t("tryFilterOrAdd")}</p>
                <button className="button button-soft" onClick={() => { setSearch(""); clearRecipeFilters(); }}>
                  {t("clearFilters")}
                </button>
              </div>
            )}

            <footer className="content-footer">
              <span>{t("madeForHome")}</span>
              <span>LetEmCook <i>✳</i> {t("cookbookPrivateFooter")}</span>
            </footer>
          </div>
        </main>
      </div>

      {view === "shared" && selectedIds.length > 0 && (
        <div className="selection-bar">
          <span>{t(selectedIds.length === 1 ? "selectedCountSingular" : "selectedCountPlural", { count: selectedIds.length, label: t(selectedIds.length === 1 ? "recipeSingular" : "recipePlural") })}</span>
          <button className="button button-primary" onClick={addSelected}>
            {t("addEditableCopies")} <Icon name="arrow" size={17} />
          </button>
          <button className="selection-clear" onClick={() => setSelectedIds([])}>{t("cancel")}</button>
        </div>
      )}

      {selectedRecipe && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedRecipe(null); setEditDraft(null); } }}>
          <section className={`recipe-modal ${editDraft ? "recipe-modal-editing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="recipe-dialog-title">
            <button className="modal-close" onClick={() => { setSelectedRecipe(null); setEditDraft(null); }} aria-label={t("closeRecipe")}>
              <Icon name="close" size={19} />
            </button>
            {editDraft ? (
              <form className="edit-form" onSubmit={saveEdits}>
                <div className="edit-form-top"><span className="modal-eyebrow">{t("kitchenNotes")}</span><h2 id="recipe-dialog-title">{t("makeItYours")}</h2><p>{t("editRecipeHelp")}</p></div>
                <label className="form-field">{t("recipeName")}<input value={editDraft.title} onChange={(event) => setEditField("title", event.target.value)} required /></label>
                <label className="form-field">{t("aLittleNote")}<textarea value={editDraft.description} onChange={(event) => setEditField("description", event.target.value)} rows={2} /></label>
                <div className="edit-time-grid">
                  <label className="form-field">{t("servings")}<input type="number" min="1" value={editDraft.servings} onChange={(event) => setEditField("servings", Number(event.target.value))} /></label>
                  <label className="form-field">{t("prepMin")}<input type="number" min="0" value={editDraft.prepTime} onChange={(event) => setEditField("prepTime", Number(event.target.value))} /></label>
                  <label className="form-field">{t("cookMin")}<input type="number" min="0" value={editDraft.cookTime || ""} onChange={(event) => setEditField("cookTime", Number(event.target.value))} /></label>
                </div>
                <TagEditor selectedTags={editDraft.tags} availableTags={availableTags} suggestedTags={suggestedTags} onChange={(value) => setEditField("tags", value)} label={t("recipeTags")} chooseTags={t("chooseTags")} placeholder={t("tagNamePlaceholder")} addLabel={t("addTag")} localizeTag={localizedTag} language={language} />
                <label className="form-field">{t("photoUrl")}<input type="url" value={editDraft.image.startsWith("data:") ? "" : editDraft.image} onChange={(event) => setEditField("image", event.target.value)} placeholder="https://…" /></label>
                <label className="form-field photo-upload-label">{t("addPhotoDevice")}<input type="file" accept="image/*" onChange={(event) => handlePhoto(event.target.files?.[0], (dataUrl) => setEditField("image", dataUrl))} /></label>
                <div className="editor-section-head"><div><h3>{t("ingredients")}</h3><span>{t("keepBothAmounts")}</span></div><button type="button" className="small-add" onClick={() => setEditField("ingredients", [...editDraft.ingredients, { metric: "", imperial: "", name: "" }])}><Icon name="plus" size={15} /> {t("add")}</button></div>
                <div className="ingredient-editor">
                  {editDraft.ingredients.map((ingredient, index) => (
                    <div className="ingredient-edit-row" key={`ingredient-${index}`}>
                      <input aria-label={t("metricAmount", { number: index + 1 })} value={ingredient.metric} onChange={(event) => setEditField("ingredients", editDraft.ingredients.map((item, itemIndex) => itemIndex === index ? { ...item, metric: event.target.value } : item))} placeholder={t("metricPlaceholder")} />
                      <input aria-label={t("imperialAmount", { number: index + 1 })} value={ingredient.imperial} onChange={(event) => setEditField("ingredients", editDraft.ingredients.map((item, itemIndex) => itemIndex === index ? { ...item, imperial: event.target.value } : item))} placeholder={t("imperialPlaceholder")} />
                      <IngredientNameInput
                        id={`edit-ingredient-${index}`}
                        value={ingredient.name}
                        suggestions={allRecipeIngredients}
                        label={t("ingredientNumber", { number: index + 1 })}
                        placeholder={t("ingredientPlaceholder")}
                        onChange={(name) =>
                          setEditField(
                            "ingredients",
                            editDraft.ingredients.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, name } : item,
                            ),
                          )
                        }
                      />
                      <button type="button" className="move-button" disabled={index === 0} onClick={() => moveInList(editDraft.ingredients, index, -1, (next) => setEditField("ingredients", next))} aria-label={t("moveIngredientUp", { number: index + 1 })}>↑</button>
                      <button type="button" className="move-button" disabled={index === editDraft.ingredients.length - 1} onClick={() => moveInList(editDraft.ingredients, index, 1, (next) => setEditField("ingredients", next))} aria-label={t("moveIngredientDown", { number: index + 1 })}>↓</button>
                      <button type="button" className="row-remove" onClick={() => setEditField("ingredients", editDraft.ingredients.filter((_, itemIndex) => itemIndex !== index))} aria-label={t("removeIngredient", { number: index + 1 })}><Icon name="close" size={14} /></button>
                    </div>
                  ))}
                </div>
                <div className="editor-section-head steps-editor-head"><div><h3>{t("method")}</h3><span>{t("stepsHelp")}</span></div><button type="button" className="small-add" onClick={() => setEditField("steps", [...editDraft.steps, ""])}><Icon name="plus" size={15} /> {t("add")}</button></div>
                <div className="steps-editor">
                  {editDraft.steps.map((step, index) => (
                    <div className="step-edit-row" key={`step-${index}`}>
                      <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
                      <textarea aria-label={t("stepNumber", { number: index + 1 })} rows={2} value={step} onChange={(event) => setEditField("steps", editDraft.steps.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={t("addStepPlaceholder")} />
                      <button type="button" className="move-button" disabled={index === 0} onClick={() => moveInList(editDraft.steps, index, -1, (next) => setEditField("steps", next))} aria-label={t("moveStepUp", { number: index + 1 })}>↑</button>
                      <button type="button" className="move-button" disabled={index === editDraft.steps.length - 1} onClick={() => moveInList(editDraft.steps, index, 1, (next) => setEditField("steps", next))} aria-label={t("moveStepDown", { number: index + 1 })}>↓</button>
                      <button type="button" className="row-remove" onClick={() => setEditField("steps", editDraft.steps.filter((_, itemIndex) => itemIndex !== index))} aria-label={t("removeStep", { number: index + 1 })}><Icon name="close" size={14} /></button>
                    </div>
                  ))}
                </div>
                <div className="edit-actions">
                  <button type="button" className="button button-soft" onClick={() => setEditDraft(null)}>{t("cancel")}</button>
                  <button
                    type="button"
                    className="button button-soft delete-recipe-button"
                    style={{ color: "#e11d48", borderColor: "#fecdd3" }}
                    onClick={() => {
                      if (window.confirm(t("deleteRecipe") + "?")) {
                        deleteRecipe(editDraft.id);
                      }
                    }}
                  >
                    {t("deleteRecipe")} <Icon name="close" size={17} />
                  </button>
                  <button type="submit" className="button button-primary">{t("saveChanges")} <Icon name="check" size={17} /></button>
                </div>
              </form>
            ) : (
              <>
                <div className="detail-hero">
                  <Image src={selectedRecipe.image} alt="" fill sizes="(max-width: 700px) 100vw, 520px" unoptimized />
                  <div className="detail-image-shade" />
                  <div className="detail-image-text">
                    <span>{selectedRecipe.tags.slice(0, 2).map(localizedTag).join("  ·  ")}</span>
                    <h2 id="recipe-dialog-title">{selectedRecipe.title}</h2>
                    {selectedRecipe.sharedBy && <p>{t("sharedBy", { name: selectedRecipe.sharedBy })}</p>}
                    {selectedRecipe.copiedFrom && <p>{t("copyFromKitchen", { name: selectedRecipe.copiedFrom })}</p>}
                  </div>
                </div>
                <div className="detail-content">
                  <div className="detail-intro">
                    <p>{selectedRecipe.description}</p>
                    <div className="detail-actions">
                      <button className={`detail-favorite ${selectedRecipe.favorite ? "favorite-on" : ""}`} onClick={() => toggleFavorite(selectedRecipe.id)} aria-label={t("toggleFavorite")}><Icon name="heart" size={18} /></button>
                      {selectedRecipe.sharedBy ? (
                        <button className="button button-soft edit-recipe-button" onClick={() => addSharedCopy(selectedRecipe)}>{t("addEditableCopies")} <Icon name="plus" size={16} /></button>
                      ) : (
                        <button className="button button-soft edit-recipe-button" onClick={() => setEditDraft({ ...selectedRecipe, ingredients: selectedRecipe.ingredients.map((ingredient) => ({ ...ingredient })), steps: [...selectedRecipe.steps] })}>{t("editRecipe")} <Icon name="more" size={17} /></button>
                      )}
                    </div>
                  </div>
                  <div className="detail-stats">
                    <div><span>{t("prep")}</span><strong>{selectedRecipe.prepTime} <small>{t("minutesShort")}</small></strong></div>
                    <div><span>{t("cook")}</span><strong>{selectedRecipe.cookTime ? <>{selectedRecipe.cookTime} <small>{t("minutesShort")}</small></> : "—"}</strong></div>
                    <div className="servings-stat"><span>{t("makes")}</span><div className="servings-control"><button onClick={() => setSelectedServings((current) => Math.max(1, current - 1))} aria-label={t("reduceServing")}><Icon name="minus" size={14} /></button><strong>{selectedServings}</strong><button onClick={() => setSelectedServings((current) => current + 1)} aria-label={t("addServing")}><Icon name="plus" size={14} /></button></div></div>
                  </div>
                  <div className="detail-section">
                    <div className="detail-section-title"><h3>{t("whatYouNeed")}</h3><span>{t(units)} · {selectedServings} {t("servings").toLowerCase()}</span></div>
                    <div className="ingredient-list">
                      {selectedRecipe.ingredients.map((ingredient, index) => (
                        <button className={`ingredient-line ${checkedIngredients.includes(index) ? "ingredient-checked" : ""}`} key={`${ingredient.name}-${index}`} onClick={() => setCheckedIngredients((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index])}>
                          <span className="ingredient-checkbox">{checkedIngredients.includes(index) && <Icon name="check" size={12} />}</span>
                          <span className="ingredient-amount">{getDisplayAmount(ingredient, units, selectedServings, selectedRecipe.servings)}</span>
                          <span>{ingredient.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="detail-section method-section">
                    <div className="detail-section-title"><h3>{t("method")}</h3><span>{t(selectedRecipe.steps.length === 1 ? "oneStep" : "manySteps", { count: selectedRecipe.steps.length })}</span></div>
                    <div className="method-list">
                      {selectedRecipe.steps.map((step, index) => (
                        <button key={`${index}-${step}`} className={`method-step ${checkedSteps.includes(index) ? "method-step-done" : ""}`} onClick={() => setCheckedSteps((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index])}>
                          <span className="method-number">{checkedSteps.includes(index) ? <Icon name="check" size={17} /> : String(index + 1).padStart(2, "0")}</span>
                          <span>{transformStepAmounts(step, units, selectedServings, selectedRecipe.servings)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedRecipe.source && <p className="source-note"><Icon name="link" size={15} /> {t("originalSource", { source: selectedRecipe.source })}</p>}
                  <button className="button button-primary cook-button" onClick={() => { setCheckedIngredients([]); setCheckedSteps([]); setToast(t("cookingReadyToast")); }}>
                    {t("readyWhenYouAre")} <Icon name="arrow" size={17} />
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {importOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImportOpen(false); }}>
          <section className="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
            <button className="modal-close" onClick={() => setImportOpen(false)} aria-label={t("closeRecipe")}><Icon name="close" size={19} /></button>
            <div className="import-heading">
              <span className="modal-eyebrow">{t("saveForLater")}</span>
              <h2 id="import-title">{draftTitle ? t("makeDraftYours") : t("bringRecipeIn")}</h2>
              <p>{draftTitle ? t("reviewDraftHint") : t("importIntro")}</p>
            </div>
            {!draftTitle ? (
              <>
                <div className="import-methods" role="tablist" aria-label={t("recipeSource")}>
                  {importMethods.map((method) => (
                    <button role="tab" aria-selected={importMethod === method.id} className={importMethod === method.id ? "import-method-active" : ""} key={method.id} onClick={() => setImportMethod(method.id)}>
                      <Icon name={method.icon} size={16} /><span>{method.label}</span>
                    </button>
                  ))}
                </div>
                {importMethod === "link" && (
                  <div className="import-panel">
                    <label className="form-field">{t("recipeLink")}<input type="url" placeholder={t("recipeLinkPlaceholder")} value={importValue} onChange={(event) => { setImportValue(event.target.value); setImportError(""); }} /></label>
                    <p className="import-hint"><Icon name="sparkle" size={14} /> {t("importDetailsHint")}</p>
                    {importError && <p className="import-error" role="alert">{importError}</p>}
                  </div>
                )}
                {importMethod === "text" && (
                  <div className="import-panel">
                    <label className="form-field">{t("pasteRecipe")}<textarea rows={6} placeholder={t("pasteRecipePlaceholder")} value={importValue} onChange={(event) => setImportValue(event.target.value)} /></label>
                    <p className="import-hint">{t("pastedTextHint")}</p>
                  </div>
                )}
                {importMethod === "photo" && (
                  <div className="import-panel">
                    <label className="photo-drop">
                      <span className="photo-drop-icon"><Icon name="upload" size={22} /></span>
                      <strong>{importPhoto ? t("photoReady") : t("chooseRecipePhoto")}</strong>
                      <span>{importPhoto ? t("changePhotoLater") : t("photoStaysLocal")}</span>
                      <input type="file" accept="image/*" onChange={(event) => handlePhoto(event.target.files?.[0], setImportPhoto)} />
                    </label>
                    <label className="form-field import-source-field">{t("optionalSourceNote")}<input placeholder={t("sourceNotePlaceholder")} value={importValue} onChange={(event) => setImportValue(event.target.value)} /></label>
                  </div>
                )}
                {importMethod === "manual" && (
                  <div className="import-panel manual-panel">
                    <div className="manual-note"><span className="manual-note-icon">✳</span><div><strong>{t("noFancyNeeded")}</strong><p>{t("manualDraftHint")}</p></div></div>
                    <label className="form-field">{t("workingTitle")}<input placeholder={t("workingTitlePlaceholder")} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} /></label>
                  </div>
                )}
                <div className="import-footer">
                  <p><span className="privacy-lock">⌑</span> {t("privateAlways")}</p>
                  <button className="button button-primary" onClick={() => void createReviewDraft()} disabled={importing}>
                    {importing ? t("lookingForDetails") : t("continueToDraft")}
                    {!importing && <Icon name="arrow" size={17} />}
                  </button>
                </div>
              </>
            ) : (
              <form className="new-draft-form" onSubmit={saveNewRecipe}>
                {draftImportNotice && <p className="draft-import-note" role="status"><Icon name="sparkle" size={15} />{draftImportNotice}</p>}
                <label className="form-field">{t("recipeName")}<input autoFocus value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} required /></label>
                <label className="form-field">{t("yourNote")}<textarea rows={2} value={draftDescription} onChange={(event) => setDraftDescription(event.target.value)} placeholder={t("notePlaceholder")} /></label>
                <div className="edit-time-grid draft-time-grid">
                  <label className="form-field">{t("servings")}<input type="number" min="1" value={draftServings} onChange={(event) => setDraftServings(Number(event.target.value))} /></label>
                  <label className="form-field">{t("prepMin")}<input type="number" min="0" value={draftPrepTime} onChange={(event) => setDraftPrepTime(Number(event.target.value))} /></label>
                  <label className="form-field">{t("cookMin")}<input type="number" min="0" value={draftCookTime || ""} onChange={(event) => setDraftCookTime(Number(event.target.value))} /></label>
                </div>
                <TagEditor selectedTags={draftTags} availableTags={availableTags} suggestedTags={suggestedTags} onChange={setDraftTags} label={t("recipeTags")} chooseTags={t("chooseTags")} placeholder={t("tagNamePlaceholder")} addLabel={t("addTag")} localizeTag={localizedTag} language={language} />
                <label className="form-field">{t("photoUrl")}<input type="url" value={draftImage.startsWith("data:") ? "" : draftImage} onChange={(event) => setDraftImage(event.target.value)} placeholder="https://…" /></label>
                <label className="form-field photo-upload-label">{t("addPhotoDevice")}<input type="file" accept="image/*" onChange={(event) => handlePhoto(event.target.files?.[0], setDraftImage)} /></label>
                {(draftImage || importPhoto) && <div className="draft-photo-preview"><Image src={draftImage || importPhoto} alt={t("selectedPhotoAlt")} fill sizes="480px" unoptimized /></div>}
                <div className="editor-section-head"><div><h3>{t("ingredients")}</h3><span>{t("amountsStay")}</span></div><button type="button" className="small-add" onClick={() => setDraftIngredients((current) => [...current, { metric: "", imperial: "", name: "" }])}><Icon name="plus" size={15} /> {t("add")}</button></div>
                <div className="ingredient-editor">
                  {draftIngredients.map((ingredient, index) => (
                    <div className="ingredient-edit-row" key={`new-ingredient-${index}`}>
                      <input aria-label={t("metricAmount", { number: index + 1 })} value={ingredient.metric} onChange={(event) => updateIngredient(setDraftIngredients, index, "metric", event.target.value)} placeholder={t("metricPlaceholder")} />
                      <input aria-label={t("imperialAmount", { number: index + 1 })} value={ingredient.imperial} onChange={(event) => updateIngredient(setDraftIngredients, index, "imperial", event.target.value)} placeholder={t("imperialPlaceholder")} />
                      <IngredientNameInput
                        id={`new-ingredient-${index}`}
                        value={ingredient.name}
                        suggestions={allRecipeIngredients}
                        label={t("ingredientNumber", { number: index + 1 })}
                        placeholder={t("ingredientPlaceholder")}
                        onChange={(name) => updateIngredient(setDraftIngredients, index, "name", name)}
                      />
                      <button type="button" className="row-remove" onClick={() => setDraftIngredients((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={t("removeIngredient", { number: index + 1 })}><Icon name="close" size={14} /></button>
                    </div>
                  ))}
                </div>
                <div className="editor-section-head steps-editor-head"><div><h3>{t("method")}</h3><span>{t("stepsToRemember")}</span></div><button type="button" className="small-add" onClick={() => setDraftSteps((current) => [...current, ""])}><Icon name="plus" size={15} /> {t("add")}</button></div>
                <div className="steps-editor">
                  {draftSteps.map((step, index) => (
                    <div className="step-edit-row" key={`new-step-${index}`}>
                      <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
                      <textarea aria-label={t("stepNumber", { number: index + 1 })} rows={2} value={step} onChange={(event) => setDraftSteps((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={t("addStepPlaceholder")} />
                      <button type="button" className="row-remove" onClick={() => setDraftSteps((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={t("removeStep", { number: index + 1 })}><Icon name="close" size={14} /></button>
                    </div>
                  ))}
                </div>
                <div className="import-footer draft-footer">
                  <button type="button" className="button button-soft" onClick={() => setDraftTitle("")}>{t("back")}</button>
                  <button type="submit" className="button button-primary">{t("saveToCookbook")} <Icon name="check" size={17} /></button>
                </div>
                <p className="draft-demo-note">{t("draftDemoNote")}</p>
              </form>
            )}
          </section>
        </div>
      )}

      {toast && <div className="toast-message" role="status"><Icon name="check" size={16} /> {toast}</div>}
    </div>
  );
}
