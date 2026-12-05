// File: src/controls/preferencesStore.ts
import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { CriticalEffectTheme, FumbleEffectTheme } from "../types/DiceRoll";

export type EffectIntensity = "dramatic" | "compact" | "off";
export type SoundPackId = "auto" | "1" | "2" | "3" | "4" | "5" | "6";

export interface EffectColorTone {
  primary: string;
  secondary: string;
  glow: string;
}

export interface PairedEffectTheme {
  id: CriticalEffectTheme;
  label: string;
  soundIndex: "1" | "2" | "3" | "4" | "5" | "6";
  success: EffectColorTone;
  failure: EffectColorTone;
}

// 6 harmonious paired themes with corresponding MP3 tracks
export const PAIRED_EFFECT_THEMES: PairedEffectTheme[] = [
  {
    id: "radiant",
    label: "金紅",
    soundIndex: "1",
    success: { primary: "#fbbf24", secondary: "#fef3c7", glow: "rgba(251, 191, 36, 0.55)" },
    failure: { primary: "#f87171", secondary: "#fecaca", glow: "rgba(220, 38, 38, 0.52)" },
  },
  {
    id: "blossom",
    label: "翠海",
    soundIndex: "2",
    success: { primary: "#34d399", secondary: "#d1fae5", glow: "rgba(52, 211, 153, 0.52)" },
    failure: { primary: "#3b82f6", secondary: "#bfdbfe", glow: "rgba(29, 78, 216, 0.56)" },
  },
  {
    id: "arcane",
    label: "紫墨",
    soundIndex: "3",
    success: { primary: "#c084fc", secondary: "#f3e8ff", glow: "rgba(192, 132, 252, 0.54)" },
    failure: { primary: "#8b5cf6", secondary: "#ddd6fe", glow: "rgba(76, 29, 149, 0.62)" },
  },
  {
    id: "astral",
    label: "星緋",
    soundIndex: "4",
    success: { primary: "#38bdf8", secondary: "#e0f2fe", glow: "rgba(56, 189, 248, 0.54)" },
    failure: { primary: "#fb7185", secondary: "#ffe4e6", glow: "rgba(225, 29, 72, 0.54)" },
  },
  {
    id: "inferno",
    label: "暖暮",
    soundIndex: "5",
    success: { primary: "#fb923c", secondary: "#ffedd5", glow: "rgba(249, 115, 22, 0.55)" },
    failure: { primary: "#6366f1", secondary: "#e0e7ff", glow: "rgba(67, 56, 202, 0.58)" },
  },
  {
    id: "thunder",
    label: "月影",
    soundIndex: "6",
    success: { primary: "#f8fafc", secondary: "#e2e8f0", glow: "rgba(241, 245, 249, 0.5)" },
    failure: { primary: "#64748b", secondary: "#94a3b8", glow: "rgba(30, 41, 59, 0.65)" },
  },
];

export const SOUND_PACK_OPTIONS: Array<{ id: SoundPackId; label: string }> = [
  { id: "auto", label: "預設" },
  { id: "1", label: "經典" },
  { id: "2", label: "木笛" },
  { id: "3", label: "簡易" },
  { id: "4", label: "豐沛" },
  { id: "5", label: "戲劇" },
  { id: "6", label: "讚嘆" },
];

const LEGACY_FUMBLE_TO_PAIR: Record<string, CriticalEffectTheme> = {
  shatter: "radiant",
  frost: "blossom",
  abyss: "arcane",
  void: "astral",
  scorch: "inferno",
  bloodmoon: "thunder",
};

export function getPairedEffectTheme(
  themeId?: CriticalEffectTheme | FumbleEffectTheme | string
): PairedEffectTheme {
  if (themeId) {
    const direct = PAIRED_EFFECT_THEMES.find((t) => t.id === themeId);
    if (direct) return direct;
    const mapped = LEGACY_FUMBLE_TO_PAIR[themeId];
    if (mapped) {
      const fromLegacy = PAIRED_EFFECT_THEMES.find((t) => t.id === mapped);
      if (fromLegacy) return fromLegacy;
    }
  }
  return PAIRED_EFFECT_THEMES[0];
}

export function getCritSuccessMeta(id?: CriticalEffectTheme) {
  const pair = getPairedEffectTheme(id);
  return { id: pair.id, label: pair.label, ...pair.success };
}

export function getCritFailureMeta(id?: CriticalEffectTheme | FumbleEffectTheme) {
  const pair = getPairedEffectTheme(id);
  return { id: pair.id, label: pair.label, ...pair.failure };
}

export interface PersistedPreferences {
  effectTheme: CriticalEffectTheme;
  soundPack: SoundPackId;
  effectIntensity: EffectIntensity;
  critVolume: number;
  trayVolume: number;
}

const STORAGE_KEY = "obr-dice-player-prefs-v4";
const PREFS_SYNC_CHANNEL = "rodeo.owlbear.dice/prefs-sync";

const DEFAULT_PREFS: PersistedPreferences = {
  effectTheme: "radiant",
  soundPack: "auto",
  effectIntensity: "dramatic",
  critVolume: 0.45,
  trayVolume: 0.2,
};

function loadInitialPrefs(): PersistedPreferences {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem("obr-dice-player-prefs-v3") ||
      localStorage.getItem("obr-dice-player-prefs-v2");
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    const resolvedTheme = getPairedEffectTheme(parsed.effectTheme || parsed.critTheme).id;
    return {
      effectTheme: resolvedTheme,
      soundPack: parsed.soundPack && parsed.soundPack !== "special" ? parsed.soundPack : "auto",
      effectIntensity: parsed.effectIntensity || DEFAULT_PREFS.effectIntensity,
      critVolume: typeof parsed.critVolume === "number" ? parsed.critVolume : DEFAULT_PREFS.critVolume,
      trayVolume: typeof parsed.trayVolume === "number" ? parsed.trayVolume : DEFAULT_PREFS.trayVolume,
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
    // Ignore storage issues
  }
}

function toLegacyFumble(id: CriticalEffectTheme): FumbleEffectTheme {
  const map: Record<CriticalEffectTheme, FumbleEffectTheme> = {
    radiant: "shatter",
    blossom: "frost",
    arcane: "abyss",
    astral: "void",
    inferno: "scorch",
    thunder: "bloodmoon",
  };
  return map[id] || "shatter";
}

export interface PreferencesState extends PersistedPreferences {
  critTheme: CriticalEffectTheme;
  fumbleTheme: FumbleEffectTheme;
  setEffectTheme: (id: CriticalEffectTheme) => void;
  setSoundPack: (pack: SoundPackId) => void;
  setEffectIntensity: (mode: EffectIntensity) => void;
  setCritVolume: (vol: number) => void;
  setTrayVolume: (vol: number) => void;
  hydrateFromRemote: (prefs: PersistedPreferences) => void;
}

const initial = loadInitialPrefs();

function snapshotPrefs(st: PreferencesState): PersistedPreferences {
  return {
    effectTheme: st.effectTheme,
    soundPack: st.soundPack,
    effectIntensity: st.effectIntensity,
    critVolume: st.critVolume,
    trayVolume: st.trayVolume,
  };
}

export const usePreferencesStore = create<PreferencesState>()(
  immer((set, get) => ({
    ...initial,
    critTheme: initial.effectTheme,
    fumbleTheme: toLegacyFumble(initial.effectTheme),

    setEffectTheme(id) {
      set((s) => {
        s.effectTheme = id;
        s.critTheme = id;
        s.fumbleTheme = toLegacyFumble(id);
      });
      persistPrefs(snapshotPrefs(get()));
    },
    setSoundPack(pack) {
      set((s) => {
        s.soundPack = pack;
      });
      persistPrefs(snapshotPrefs(get()));
    },
    setEffectIntensity(mode) {
      set((s) => {
        s.effectIntensity = mode;
      });
      persistPrefs(snapshotPrefs(get()));
    },
    setCritVolume(vol) {
      set((s) => {
        s.critVolume = Math.max(0, Math.min(1, vol));
      });
      persistPrefs(snapshotPrefs(get()));
    },
    setTrayVolume(vol) {
      set((s) => {
        s.trayVolume = Math.max(0, Math.min(1, vol));
      });
      persistPrefs(snapshotPrefs(get()));
    },
    hydrateFromRemote(prefs) {
      const safeTheme = getPairedEffectTheme(prefs.effectTheme).id;
      set((s) => {
        s.effectTheme = safeTheme;
        s.critTheme = safeTheme;
        s.fumbleTheme = toLegacyFumble(safeTheme);
        s.soundPack = prefs.soundPack && (prefs.soundPack as string) !== "special" ? prefs.soundPack : "auto";
        s.effectIntensity = prefs.effectIntensity || DEFAULT_PREFS.effectIntensity;
        s.critVolume = typeof prefs.critVolume === "number" ? prefs.critVolume : DEFAULT_PREFS.critVolume;
        s.trayVolume = typeof prefs.trayVolume === "number" ? prefs.trayVolume : DEFAULT_PREFS.trayVolume;
      });
    },
  }))
);

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        usePreferencesStore.getState().hydrateFromRemote(JSON.parse(e.newValue));
      } catch {
        // Ignore malformed payload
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
      // Ignore broadcast channel issues
    }
  }
}