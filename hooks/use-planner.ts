"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  initialState,
  MAX_SAVED_LENGTH,
  ORIGINAL_KEY,
  recoverSavedState,
  STORAGE_KEY,
  validateState,
  type PlannerState,
} from "@/lib/planner-state";
import { recipes as builtInRecipes } from "@/lib/recipes";

type Snapshot = {
  state: PlannerState;
  error: string | null;
  // Text of saved data that could not be fully read, kept for the user.
  original: string | null;
};
const serverSnapshot: Snapshot = {
  state: initialState,
  error: null,
  original: null,
};
let snapshot = serverSnapshot;
let loaded = false;
// Set while STORAGE_KEY still holds text that could not be fully read. It must
// be copied to ORIGINAL_KEY before anything overwrites it.
let unread: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function read() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    let state = raw ? snapshot.state : initialState;
    unread = null;
    if (raw) {
      try {
        const recovered = recoverSavedState(raw);
        state = recovered.state;
        if (!recovered.complete) unread = raw;
      } catch {
        unread = raw;
      }
    }
    snapshot = {
      state,
      error: null,
      original: window.localStorage.getItem(ORIGINAL_KEY) ?? unread,
    };
  } catch {
    snapshot = {
      ...snapshot,
      error:
        "Saved data could not be loaded. Changes will remain in this window unless saving succeeds.",
    };
  }
  loaded = true;
}
function getSnapshot() {
  if (!loaded) read();
  return snapshot;
}
function onStorage(event: StorageEvent) {
  if (
    event.storageArea === window.localStorage &&
    (event.key === STORAGE_KEY ||
      event.key === ORIGINAL_KEY ||
      event.key === null)
  ) {
    read();
    emit();
  }
}
function subscribe(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener("storage", onStorage);
    read();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}
function update(change: (state: PlannerState) => PlannerState) {
  const state = validateState(change(getSnapshot().state));
  const serialized = JSON.stringify(state);
  if (serialized.length > MAX_SAVED_LENGTH)
    throw new Error(
      "Your recipe collection is full. Shorten or remove a custom recipe before adding more.",
    );
  save(state, serialized);
}
function save(state: PlannerState, serialized: string) {
  let error: string | null = null;
  try {
    if (unread !== null && !keepOriginal(unread))
      error =
        "Your changes are only in this window. To save them, download the original data, then delete that copy.";
    else {
      window.localStorage.setItem(STORAGE_KEY, serialized);
      unread = null;
    }
  } catch {
    error =
      "This browser could not save your changes. Keep this window open to retain your list.";
  }
  snapshot = { ...snapshot, state, error };
  emit();
}
// False when an earlier, different copy is still waiting for the user: neither
// one may be lost, so the caller must not overwrite anything.
function keepOriginal(raw: string) {
  const kept = window.localStorage.getItem(ORIGINAL_KEY);
  if (kept === null) window.localStorage.setItem(ORIGINAL_KEY, raw);
  return kept === null || kept === raw;
}
function deleteOriginal() {
  const { original, state } = snapshot;
  try {
    window.localStorage.removeItem(ORIGINAL_KEY);
  } catch {
    // Storage is blocked; the save below reports it.
  }
  // An earlier copy was deleted, but newer unread data still needs keeping.
  const remaining = unread === original ? null : unread;
  unread = remaining;
  snapshot = { ...snapshot, original: remaining };
  save(state, JSON.stringify(state));
}

export function usePlanner() {
  const current = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => serverSnapshot,
  );
  const recipes = useMemo(
    () => [...builtInRecipes, ...current.state.customRecipes],
    [current.state.customRecipes],
  );
  return { ...current, recipes, update, deleteOriginal };
}
