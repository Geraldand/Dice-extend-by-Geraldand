import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { Advantage, DiceCounts } from "./store";
import { Die } from "../types/Die";
import { DiceType } from "../types/DiceType";
import { DiceStyle } from "../types/DiceStyle";

export interface RecentRoll {
  counts: DiceCounts;
  bonus: number;
  advantage: Advantage;
  diceById: Record<string, Die>;
}

// Group interface for multi-pair roll history
export interface DiceGroupHistory {
  combination: "SUM" | "NONE" | "HIGHEST" | "LOWEST";
  dice: { id: string; type: DiceType; style: DiceStyle; value: number }[];
}

export interface RoomRollHistory {
  id: string;
  playerName: string;
  playerColor: string;
  groups: DiceGroupHistory[];
  dice?: { id: string; type: DiceType; style: DiceStyle; value: number }[];
  total: number;
  bonus: number;
  combination?: "SUM" | "NONE" | "HIGHEST" | "LOWEST";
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
    pinnedRolls: [],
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