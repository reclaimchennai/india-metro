/**
 * The Android app (metro-android) shows this page in a WebView behind its own
 * native screens: welcome, menu, settings. In the app the page drops its own
 * top bar and map buttons, takes commands from `window.metroApp`, and reports
 * what it shows back through the `MetroAndroid` interface the app injects.
 */

export interface AppInitial { lang?: string; city?: string; dark?: boolean; view?: 'schematic' | 'geo'; future?: boolean }

interface NativeBridge {
  initial(): string;
  onState(json: string): void;
  share(title: string, text: string, url: string): void;
}

// /?appfake=1 (dev) stands in for the app's interface, to try app mode in a desktop browser;
// /?appexport=1 is the app bundle exporter (scripts/app_bundle.mjs) reading the app-mode map.
if (typeof window !== 'undefined' && (
  (import.meta.env.DEV && new URLSearchParams(location.search).has('appfake')) ||
  new URLSearchParams(location.search).has('appexport'))) {
  (window as unknown as { MetroAndroid: NativeBridge }).MetroAndroid = {
    initial: () => '{}',
    onState: (json) => { (window as unknown as { __appState?: unknown }).__appState = JSON.parse(json); console.info('[app] state', json); },
    share: (title, text, url) => console.info('[app] share', title, text, url),
  };
}

const native = (): NativeBridge | null => (window as unknown as { MetroAndroid?: NativeBridge }).MetroAndroid ?? null;

/** Running inside the Android app. */
export const IN_APP = typeof window !== 'undefined' && native() !== null;

/** Settings the app chose before the page loaded (welcome screen, saved preferences). */
export const APP_INITIAL: AppInitial = (() => {
  if (!IN_APP) return {};
  try { return JSON.parse(native()!.initial()) as AppInitial; } catch { return {}; }
})();

export interface AppState {
  ready: boolean;
  city: string;
  lang: string;
  dark: boolean;
  view: 'schematic' | 'geo';
  future: boolean;
  hasFuture: boolean;
  disrupted: boolean;
  route: boolean;
  /** This city has the experimental 3D map, and whether it is open. */
  has3d: boolean;
  threeD: boolean;
  /** A panel the app's menu opened (it returns to the menu when the panel closes). */
  panel: 'service' | 'timeline' | null;
}

export const reportState = (s: AppState) => {
  try { native()?.onState(JSON.stringify(s)); } catch { /* app gone */ }
};

/** The system share sheet (a WebView has no navigator.share). */
export const appShare = (title: string, text: string, url: string): boolean => {
  const n = native();
  if (!n) return false;
  n.share(title, text, url);
  return true;
};

/** Commands from the app. */
export interface AppCommands {
  setCity(id: string): void;
  setLang(lang: string): void;
  setDark(dark: boolean): void;
  setView(view: 'schematic' | 'geo'): void;
  setFuture(on: boolean): void;
  openService(): void;
  openTimeline(): void;
  /** Experimental 3D map (switches to the geographic view). */
  set3d(on: boolean): void;
  /** Zoom from the whole network into the start view (after the welcome screen). */
  intro(): void;
  /** Android back: close the top-most sheet or the route. False when there is nothing to close. */
  back(): boolean;
}

export const exposeCommands = (cmds: AppCommands) => {
  (window as unknown as { metroApp?: AppCommands }).metroApp = cmds;
};
