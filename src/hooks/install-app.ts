"use client";

import { useSyncExternalStore } from "react";

/**
 * "Install Hynor" from inside the dashboard.
 *
 * Chrome and Edge fire `beforeinstallprompt` once, early in the page load, when
 * the app can be installed. It is kept here, at module level, so the button in
 * Preferences still has it after a client-side navigation. Safari and Firefox
 * never fire it: the card shows how to do it by hand there.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallState = "installed" | "available" | "dismissed" | "manual";

let deferred: InstallPromptEvent | null = null;
let installed = false;
/** The person closed the dialog: there is no prompt to show again until the browser fires a new one. */
let dismissed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

const standalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Our button asks instead of the browser's mini-infobar.
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): InstallState {
  if (installed || standalone()) return "installed";
  if (deferred) return "available";
  return dismissed ? "dismissed" : "manual";
}

/** Opens the browser's own install dialog. Resolves to whether it was accepted. */
async function install(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  // The event can be used once: after the dialog the browser fires a new one if needed.
  if (deferred === event) deferred = null;
  dismissed = outcome === "dismissed";
  emit();
  return outcome === "accepted";
}

export function useInstallApp() {
  const state = useSyncExternalStore(subscribe, snapshot, () => "manual" as const);
  return { state, install };
}
