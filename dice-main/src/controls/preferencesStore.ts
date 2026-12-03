// File: src/controls/preferencesStore.ts
import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { DiceStyle } from "../types/DiceStyle";
import {
  CriticalEffectTheme,
  DieVisualOverride,
  FumbleEffectTheme,
} from "../types/DiceRoll";
import { Advantage, DiceCounts } from "./store";

export type UiAccentThemeId =
  | "arcane"
  | "solar"
  | "astral"
  | "emerald"
  | "crimson"
  | "aurora"
  | "rose"
  | "obsidian";

export type EffectIntensity = "dramatic" | "compact" | "off";

export interface UiAccentTheme {
  id: UiAccentThemeId;
  label: string;
  main: string;
  light: string;
  dark: string;
  glow: string;
}

export const UI_ACCENT_THEMES: UiAccentTheme[] = [
  { id: "arcane", label: "奧術紫", main: "#bb99ff", light: "#d4bfff", dark: "#9666f5", glow: "rgba(187, 153, 255, 0.45)" },
  { id: "solar", label: "聖光金", main: "#fbbf24", light: "#fde68a", dark: "#d97706", glow: "rgba(251, 191, 36, 0.45)" },
  { id: "astral", label: "星辰藍", main: "#38bdf8", light: "#7dd3fc", dark: "#0284c7", glow: "rgba(56, 189, 248, 0.45)" },
  { id: "emerald", label: "森語翠", main: "#34d399", light: "#6ee7b7", dark: "#059669", glow: "rgba(52, 211, 153, 0.45)" },
  { id: "crimson", label: "血月紅", main: "#fb7185", light: "#fda4af", dark: "#e11d48", glow: "rgba(251, 113, 133, 0.45)" },
  { id: "aurora", label: "極光青", main: "#2dd4bf", light: "#5eead4", dark: "#0d9488", glow: "rgba(45, 212, 191, 0.45)" },
  { id: "rose", label: "櫻華粉", main: "#f472b6", light: "#f9a8d4", dark: "#db2777", glow: "rgba(244, 114, 182, 0.45)" },
  { id: "obsidian", label: "月銀灰", main: "#cbd5e1", light: "#f1f5f9", dark: "#64748b", glow: "rgba(203, 213, 225, 0.4)" },
];

export interface CriticalThemeMeta {
  id: CriticalEffectTheme;
  label: string;
  bannerText: string;
  primary: string;
  secondary: string;
  glow: string;
}

export const CRIT_SUCCESS_THEMES: CriticalThemeMeta[] = [
  { id: "radiant", label: "聖光降臨", bannerText: "大成功・天命降臨", primary: "#ffd700", secondary: "#fff7cc", glow: "rgba(255, 215, 0, 0.75)" },
  { id: "astral", label: "星辰爆發", bannerText: "大成功・星軌共鳴", primary: "#38bdf8", secondary: "#e0f2fe", glow: "rgba(56, 189, 248, 0.75)" },
  { id: "inferno", label: "烈焰冠冕", bannerText: "大成功・烈焰破陣", primary: "#fb923c", secondary: "#fef08a", glow: "rgba(249, 115, 22, 0.78)" },
  { id: "arcane", label: "奧術法陣", bannerText: "大成功・奧術超載", primary: "#c084fc", secondary: "#f3e8ff", glow: "rgba(192, 132, 252, 0.78)" },
  { id: "blossom", label: "翠影飛花", bannerText: "大成功・風華絕代", primary: "#34d399", secondary: "#d1fae5", glow: "rgba(52, 211, 153, 0.75)" },
  { id: "thunder", label: "雷霆覺醒", bannerText: "大成功・雷霆萬鈞", primary: "#60a5fa", secondary: "#fef9c3", glow: "rgba(96, 165, 250, 0.8)" },
];

export interface FumbleThemeMeta {
  id: FumbleEffectTheme;
  label: string;
  bannerText: string;
  primary: string;
  secondary: string;
  glow: string;
}

export const CRIT_FAILURE_THEMES: FumbleThemeMeta[] = [
  { id: "shatter", label: "命運碎裂", bannerText: "大失敗・命運崩裂", primary: "#ef4444", secondary: "#fecaca", glow: "rgba(239, 68, 68, 0.78)" },
  { id: "abyss", label: "深淵吞噬", bannerText: "大失敗・墜入深淵", primary: "#a855f7", secondary: "#e9d5ff", glow: "rgba(168, 85, 247, 0.75)" },
  { id: "frost", label: "寒霜凍結", bannerText: "大失敗・冰封凝滯", primary: "#38bdf8", secondary: "#bae6fd", glow: "rgba(56, 189, 248, 0.7)" },
  { id: "bloodmoon", label: "血月詛咒", bannerText: "大失敗・厄運纏身", primary: "#e11d48", secondary: "#fda4af", glow: "rgba(225, 29, 72, 0.82)" },
  { id: "scorch", label: "餘燼焦土", bannerText: "大失敗・灰飛煙滅", primary: "#f97316", secondary: "#fed7aa", glow: "rgba(234, 88, 12, 0.78)" },
  { id: "void", label: "虛空靜默", bannerText: "大失敗・萬籟俱寂", primary: "#94a3b8", secondary: "#e2e8f0", glow: "rgba(148, 163, 184, 0.65)" },
];

export const DICE_TINT_SWATCHES: Array<{ label: string; color: string }> = [
  { label: "原色", color: "" },
  { label: "皇室金", color: "#fbbf24" },
  { label: "星海藍", color: "#38bdf8" },
  { label: "奧術紫", color: "#bb99ff" },
  { label: "翡翠綠", color: "#34d399" },
  { label: "赤炎紅", color: "#f43f5e" },
  { label: "熔岩橘", color: "#fb923c" },
  { label: "極光青", color: "#2dd4bf" },
  { label: "薔薇粉", color: "#f472b6" },
  { label: "月光白", color: "#f8fafc" },
  { label: "玄鐵灰", color: "#64748b" },
  { label: "幽影黑", color: "#312e81" },
];

export interface SavedDicePreset {
  id: string;
  name: string;
  baseSetId: string;
  customStyles: Record<string, DiceStyle>;
  globalTint: string;
  customTints: Record<string, string>;
  roughnessOffset: number;
  metalnessOffset: number;
}

export interface QuickRollMacro {
  id: string;
  name: string;
  counts: DiceCounts;
  bonus: number;
  advantage: Advantage;
}

export interface PersistedPreferences {
  uiAccent: UiAccentThemeId;
  critTheme: CriticalEffectTheme;
  fumbleTheme: FumbleEffectTheme;
  effectIntensity: EffectIntensity;
  critVolume: number;
  trayVolume: number;
  globalTint: string;
  customTints: Record<string, string>;
  roughnessOffset: number;
  metalnessOffset: number;
  savedPresets: SavedDicePreset[];
  quickMacros: QuickRollMacro[];
}

const STORAGE_KEY = "obr-dice-player-prefs-v1";
const PREFS_SYNC_CHANNEL = "rodeo.owlbear.dice/prefs-sync";

const DEFAULT_PREFS: PersistedPreferences = {
  uiAccent: "arcane",
  critTheme: "radiant",
  fumbleTheme: "shatter",
  effectIntensity: "dramatic",
  critVolume: 0.4,
  trayVolume: 0.2,
  globalTint: "",
  customTints: {},
  roughnessOffset: 0,
  metalnessOffset: 0,
  savedPresets: [],
  quickMacros: [],
};

function loadInitialPrefs(): PersistedPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      customTints: parsed.customTints || {},
      savedPresets: Array.isArray(parsed.savedPresets) ? parsed.savedPresets : [],
      quickMacros: Array.isArray(parsed.quickMacros) ? parsed.quickMacros : [],
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function persistPrefs(prefs: PersistedPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(PREFS_SYNC_CHANNEL);
      ch.postMessage(prefs);
      ch.close();
    }
  } catch {
    // Ignore storage quota or private mode issues
  }
}

function extractPersisted(state: PreferencesState): PersistedPreferences {
  return {
    uiAccent: state.uiAccent,
    critTheme: state.critTheme,
    fumbleTheme: state.fumbleTheme,
    effectIntensity: state.effectIntensity,
    critVolume: state.critVolume,
    trayVolume: state.trayVolume,
    globalTint: state.globalTint,
    customTints: state.customTints,
    roughnessOffset: state.roughnessOffset,
    metalnessOffset: state.metalnessOffset,
    savedPresets: state.savedPresets,
    quickMacros: state.quickMacros,
  };
}

export interface PreferencesState extends PersistedPreferences {
  setUiAccent: (id: UiAccentThemeId) => void;
  setCritTheme: (id: CriticalEffectTheme) => void;
  setFumbleTheme: (id: FumbleEffectTheme) => void;
  setEffectIntensity: (mode: EffectIntensity) => void;
  setCritVolume: (vol: number) => void;
  setTrayVolume: (vol: number) => void;
  setGlobalTint: (hex: string) => void;
  setDieTint: (dieTypeKey: string, hex: string) => void;
  setFinishOffsets: (roughness: number, metalness: number) => void;
  resetVisualOverrides: () => void;
  saveDicePreset: (preset: SavedDicePreset) => void;
  deleteDicePreset: (id: string) => void;
  applyDicePreset: (preset: SavedDicePreset) => void;
  addQuickMacro: (macro: QuickRollMacro) => void;
  removeQuickMacro: (id: string) => void;
  hydrateFromRemote: (prefs: PersistedPreferences) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  immer((set, get) => ({
    ...loadInitialPrefs(),

    setUiAccent(id) {
      set((s) => { s.uiAccent = id; });
      persistPrefs(extractPersisted(get()));
    },
    setCritTheme(id) {
      set((s) => { s.critTheme = id; });
      persistPrefs(extractPersisted(get()));
    },
    setFumbleTheme(id) {
      set((s) => { s.fumbleTheme = id; });
      persistPrefs(extractPersisted(get()));
    },
    setEffectIntensity(mode) {
      set((s) => { s.effectIntensity = mode; });
      persistPrefs(extractPersisted(get()));
    },
    setCritVolume(vol) {
      set((s) => { s.critVolume = Math.max(0, Math.min(1, vol)); });
      persistPrefs(extractPersisted(get()));
    },
    setTrayVolume(vol) {
      set((s) => { s.trayVolume = Math.max(0, Math.min(1, vol)); });
      persistPrefs(extractPersisted(get()));
    },
    setGlobalTint(hex) {
      set((s) => { s.globalTint = hex; });
      persistPrefs(extractPersisted(get()));
    },
    setDieTint(dieTypeKey, hex) {
      set((s) => {
        if (!hex) delete s.customTints[dieTypeKey];
        else s.customTints[dieTypeKey] = hex;
      });
      persistPrefs(extractPersisted(get()));
    },
    setFinishOffsets(roughness, metalness) {
      set((s) => {
        s.roughnessOffset = Math.max(-0.5, Math.min(0.5, roughness));
        s.metalnessOffset = Math.max(-0.5, Math.min(0.5, metalness));
      });
      persistPrefs(extractPersisted(get()));
    },
    resetVisualOverrides() {
      set((s) => {
        s.globalTint = "";
        s.customTints = {};
        s.roughnessOffset = 0;
        s.metalnessOffset = 0;
      });
      persistPrefs(extractPersisted(get()));
    },
    saveDicePreset(preset) {
      set((s) => {
        const idx = s.savedPresets.findIndex((p) => p.id === preset.id);
        if (idx !== -1) s.savedPresets[idx] = preset;
        else s.savedPresets.push(preset);
      });
      persistPrefs(extractPersisted(get()));
    },
    deleteDicePreset(id) {
      set((s) => {
        s.savedPresets = s.savedPresets.filter((p) => p.id !== id);
      });
      persistPrefs(extractPersisted(get()));
    },
    applyDicePreset(preset) {
      set((s) => {
        s.globalTint = preset.globalTint || "";
        s.customTints = { ...(preset.customTints || {}) };
        s.roughnessOffset = preset.roughnessOffset || 0;
        s.metalnessOffset = preset.metalnessOffset || 0;
      });
      persistPrefs(extractPersisted(get()));
    },
    addQuickMacro(macro) {
      set((s) => {
        s.quickMacros.push(macro);
      });
      persistPrefs(extractPersisted(get()));
    },
    removeQuickMacro(id) {
      set((s) => {
        s.quickMacros = s.quickMacros.filter((m) => m.id !== id);
      });
      persistPrefs(extractPersisted(get()));
    },
    hydrateFromRemote(prefs) {
      set((s) => {
        Object.assign(s, { ...DEFAULT_PREFS, ...prefs });
      });
    },
  }))
);

export function getUiAccentTheme(id: UiAccentThemeId): UiAccentTheme {
  return UI_ACCENT_THEMES.find((t) => t.id === id) || UI_ACCENT_THEMES[0];
}

export function getCritSuccessMeta(id?: CriticalEffectTheme): CriticalThemeMeta {
  return CRIT_SUCCESS_THEMES.find((t) => t.id === id) || CRIT_SUCCESS_THEMES[0];
}

export function getCritFailureMeta(id?: FumbleEffectTheme): FumbleThemeMeta {
  return CRIT_FAILURE_THEMES.find((t) => t.id === id) || CRIT_FAILURE_THEMES[0];
}

export function buildDieOverrideForType(
  dieType: string,
  prefs: PersistedPreferences
): DieVisualOverride | undefined {
  const tintColor = prefs.customTints[dieType] || prefs.globalTint || "";
  const hasRough = Math.abs(prefs.roughnessOffset) > 0.01;
  const hasMetal = Math.abs(prefs.metalnessOffset) > 0.01;
  if (!tintColor && !hasRough && !hasMetal) return undefined;
  return {
    tintColor: tintColor || undefined,
    roughness: hasRough ? prefs.roughnessOffset : undefined,
    metalness: hasMetal ? prefs.metalnessOffset : undefined,
  };
}

// Keep index.html and popover.html preference stores synchronized automatically
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        usePreferencesStore.getState().hydrateFromRemote(JSON.parse(e.newValue));
      } catch {
        // Ignore malformed localStorage payload
      }
    }
  });
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(PREFS_SYNC_CHANNEL);
      ch.onmessage = (event) => {
        if (event.data) {
          usePreferencesStore.getState().hydrateFromRemote(event.data);
        }
      };
    } catch {
      // Ignore broadcast channel restrictions
    }
  }
}