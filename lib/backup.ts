import { parseSavedState, type PlannerState } from "./planner-state";

// The backup file IS the storage format. An imported file therefore passes
// through exactly the same strict validator that already guards localStorage:
// no second format, no second parser, no new trust boundary.
export function serializeBackup(state: PlannerState): string {
  return JSON.stringify(state);
}

export function parseBackup(raw: string): PlannerState {
  return parseSavedState(raw);
}

export function backupFilename(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `fridge-friends-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate(),
  )}.json`;
}

export function describeBackup(state: PlannerState): string {
  const saved = state.customRecipes.length;
  const planned = Object.keys(state.mealPlan).length;
  return `${saved} personal ${saved === 1 ? "recipe" : "recipes"} and ${planned} planned ${planned === 1 ? "recipe" : "recipes"}`;
}

// Starts a download of text the user already has on this device.
export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Release the object URL once the download has had time to start.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
