// File: src/types/DiceRoll.ts
import { Dice } from "./Dice";

export type CriticalEffectTheme =
  | "radiant"
  | "astral"
  | "inferno"
  | "arcane"
  | "blossom"
  | "thunder";

export type FumbleEffectTheme =
  | "shatter"
  | "abyss"
  | "frost"
  | "bloodmoon"
  | "scorch"
  | "void";

export interface DieVisualOverride {
  tintColor?: string;
  roughness?: number;
  metalness?: number;
}

export interface DiceRoll extends Dice {
  hidden?: boolean;
  label?: string;
  characterName?: string;
  critTheme?: CriticalEffectTheme;
  fumbleTheme?: FumbleEffectTheme;
  dieOverrides?: Record<string, DieVisualOverride>;
}