// File: src/types/DiceRoll.ts
import { Dice } from "./Dice";
import { DiceType } from "./DiceType";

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

export interface RollModifierEntry {
  id: string;
  source: string;
  kind: "FLAT_BONUS" | "BONUS_DICE" | "ADVANTAGE" | "DISADVANTAGE";
  value?: number;
  dice?: { count: number; type: DiceType; sign?: 1 | -1 };
  remainingLabel?: string;
}

export interface DiceRoll extends Dice {
  hidden?: boolean;
  label?: string;
  characterName?: string;
  tokenId?: string;
  rollType?: string;
  baseBonus?: number;
  modifiers?: RollModifierEntry[];
  isFairnessTest?: boolean;
  critTheme?: CriticalEffectTheme;
  fumbleTheme?: FumbleEffectTheme;
  dieOverrides?: Record<string, DieVisualOverride>;
}