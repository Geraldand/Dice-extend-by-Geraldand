// File: src/controls/history.ts
import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { Advantage, DiceCounts } from "./store";
import { Die } from "../types/Die";
import { DiceType } from "../types/DiceType";
import { DiceStyle } from "../types/DiceStyle";
import {
  CriticalEffectTheme,
  FumbleEffectTheme,
  RollModifierEntry,
} from "../types/DiceRoll";

export interface RecentRoll {
  counts: DiceCounts;
  bonus: number;
  advantage: Advantage;
  diceById: Record<string, Die>;
  label?: string;
}

export interface DiceGroupHistory {
  combination: "SUM" | "NONE" | "HIGHEST" | "LOWEST";
  sign?: 1 | -1;
  source?: string;
  dice: {
    id: string;
    type: DiceType;
    style: DiceStyle;
    value: number;
    tintColor?: string;
  }[];
}

export interface RoomRollHistory {
  id: string;
  playerId?: string;
  playerName: string;
  playerColor: string;
  characterName?: string;
  tokenId?: string;
  avatarUrl?: string;
  isSpecialCrit?: boolean;
  label?: string;
  groups: DiceGroupHistory[];
  dice?: { id: string; type: DiceType; style: DiceStyle; value: number }[];
  total: number;
  bonus: number;
  baseBonus?: number;
  modifiers?: RollModifierEntry[];
  combination?: "SUM" | "NONE" | "HIGHEST" | "LOWEST";
  criticalStatus?: "SUCCESS" | "FAILURE" | null;
  hidden?: boolean;
  critTheme?: CriticalEffectTheme;
  fumbleTheme?: FumbleEffectTheme;
  timestamp: number;
}

interface DiceHistoryState {
  recentRolls: RecentRoll[];
  pushRecentRoll: (roll: RecentRoll) => void;
  removeRecentRoll: (index: number) => void;
}

export const useDiceHistoryStore = create<DiceHistoryState>()(
  immer((set) => ({
    recentRolls: [],
    pushRecentRoll(roll) {
      set((state) => {
        if (state.recentRolls.length > 9) {
          state.recentRolls.splice(0, state.recentRolls.length - 9);
        }
        state.recentRolls.push(roll);
      });
    },
    removeRecentRoll(index) {
      set((state) => {
        state.recentRolls.splice(index, 1);
      });
    },
  }))
);