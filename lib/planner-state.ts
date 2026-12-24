import { recipes } from "./recipes";
import { recipeSchema, type Recipe } from "./recipe-schema";
import { z } from "zod";
import {
  buildGroceryList,
  grocerySignature,
  targetOptions,
  unitOptions,
  type UnitSystem,
} from "./ingredients";

export const STORAGE_KEY = "fridge-friends:planner:v1";
// Holds the untouched text of saved data that could not be fully read.
export const ORIGINAL_KEY = "fridge-friends:planner:original";
export const MAX_SAVED_LENGTH = 1_000_000;
const MAX_CUSTOM_RECIPES = 100;
export type PlannerState = {
  version: 1;
  selectedId: string;
  servings: number;
  unitSystem: UnitSystem;
  mealPlan: Record<string, number>;
  ingredientUnits: Record<string, string>;
  groceryUnits: Record<string, string>;
  checked: Record<string, string>;
  customRecipes: Recipe[];
};
export const initialState: PlannerState = {
  version: 1,
  selectedId: recipes[0].id,
  servings: 1,
  unitSystem: "original",
  mealPlan: {},
  ingredientUnits: {},
  groceryUnits: {},
  checked: {},
  customRecipes: [],
};
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const quantity = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0.5 &&
  value <= 24 &&
  Number.isInteger(value * 2);

// Storage is untrusted and versioned. Whitelist known IDs/units and cap work.
// Everything written, and every imported backup, must pass this in full.
export function validateState(value: unknown): PlannerState {
  if (!object(value) || value.version !== 1)
    throw new Error("Unsupported saved list");
  const customRecipes = z
    .array(recipeSchema)
    .max(MAX_CUSTOM_RECIPES)
    .parse(value.customRecipes ?? []);
  const ids = new Set(recipes.map((recipe) => recipe.id));
  for (const recipe of customRecipes) {
    if (!isNewCustomId(recipe.id, ids))
      throw new Error("Invalid custom recipe ID");
    ids.add(recipe.id);
  }
  return buildState(value, customRecipes);
}

// Reading back what this browser saved is more forgiving: one recipe that no
// longer validates must not take the others with it. `complete` is false when
// anything was left out, so the caller can keep the original text.
export function recoverSavedState(raw: string): {
  state: PlannerState;
  complete: boolean;
} {
  const value = parseSaved(raw);
  if (!object(value) || value.version !== 1)
    throw new Error("Unsupported saved list");
  const saved = value.customRecipes ?? [];
  if (!Array.isArray(saved)) throw new Error("Unsupported saved recipes");
  const customRecipes: Recipe[] = [];
  const ids = new Set(recipes.map((recipe) => recipe.id));
  for (const candidate of saved.slice(0, MAX_CUSTOM_RECIPES)) {
    const parsed = recipeSchema.safeParse(candidate);
    if (!parsed.success || !isNewCustomId(parsed.data.id, ids)) continue;
    ids.add(parsed.data.id);
    customRecipes.push(parsed.data);
  }
  return {
    state: buildState(value, customRecipes),
    complete: customRecipes.length === saved.length,
  };
}

const isNewCustomId = (id: string, taken: Set<string>) =>
  id.startsWith("custom-") && !taken.has(id);

function buildState(
  value: Record<string, unknown>,
  customRecipes: Recipe[],
): PlannerState {
  const state: PlannerState = {
    ...initialState,
    mealPlan: {},
    ingredientUnits: {},
    groceryUnits: {},
    checked: {},
    customRecipes,
  };
  const catalog = [...recipes, ...customRecipes];
  const ids = new Set(catalog.map((recipe) => recipe.id));
  if (ids.has(value.selectedId as string))
    state.selectedId = value.selectedId as string;
  if (quantity(value.servings)) state.servings = value.servings;
  if (["original", "us", "metric"].includes(value.unitSystem as string))
    state.unitSystem = value.unitSystem as UnitSystem;
  for (const recipe of catalog) {
    const count =
      object(value.mealPlan) && Object.hasOwn(value.mealPlan, recipe.id)
        ? value.mealPlan[recipe.id]
        : undefined;
    if (quantity(count)) state.mealPlan[recipe.id] = count;
    for (const item of recipe.ingredients) {
      const key = `${recipe.id}:${item}`;
      const unit = object(value.ingredientUnits)
        ? value.ingredientUnits[key]
        : undefined;
      if (typeof unit === "string" && targetOptions(item).includes(unit))
        state.ingredientUnits[key] = unit;
    }
  }
  for (const entry of buildGroceryList(state.mealPlan, catalog)) {
    const unit = object(value.groceryUnits)
      ? value.groceryUnits[entry.key]
      : undefined;
    if (typeof unit === "string" && unitOptions(entry.dimension).includes(unit))
      state.groceryUnits[entry.key] = unit;
    if (
      object(value.checked) &&
      value.checked[entry.key] === grocerySignature(entry)
    )
      state.checked[entry.key] = grocerySignature(entry);
  }
  return state;
}

function parseSaved(raw: string): unknown {
  if (raw.length > MAX_SAVED_LENGTH) throw new Error("Saved list is too large");
  return JSON.parse(raw);
}

export function parseSavedState(raw: string): PlannerState {
  return validateState(parseSaved(raw));
}
