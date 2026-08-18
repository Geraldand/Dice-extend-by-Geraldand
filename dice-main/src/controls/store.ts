import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { diceSets } from "../sets/diceSets";
import { Dice } from "../types/Dice";
import { DiceSet } from "../types/DiceSet";
import { Die } from "../types/Die";
import { generateDiceId } from "../helpers/generateDiceId";

export type Advantage = "ADVANTAGE" | "DISADVANTAGE" | null;
export type DiceCounts = Record<string, number>;

interface DiceControlsState {
  diceSet: DiceSet;
  diceById: Record<string, Die>;
  defaultDiceCounts: DiceCounts;
  diceCounts: DiceCounts;
  diceBonus: number;
  diceAdvantage: Advantage;
  diceHidden: boolean;
  diceRollPressTime: number | null;
  fairnessTesterOpen: boolean;
  onboardingCompleted: boolean;
  changeDiceSet: (diceSet: DiceSet) => void;
  resetDiceCounts: () => void;
  changeDieCount: (id: string, count: number) => void;
  incrementDieCount: (id: string) => void;
  decrementDieCount: (id: string) => void;
  setDiceAdvantage: (advantage: Advantage) => void;
  setDiceBonus: (bonus: number) => void;
  toggleDiceHidden: () => void;
  setDiceRollPressTime: (time: number | null) => void;
  toggleFairnessTester: () => void;
  setOnboardingCompleted: (completed: boolean) => void;
}

const initialSet = diceSets[0];
const initialDiceCounts = getDiceCountsFromSet(initialSet);
const initialDiceById = getDiceByIdFromSet(initialSet);

export const useDiceControlsStore = create<DiceControlsState>()(
  immer((set) => ({
    diceSet: initialSet,
    diceById: initialDiceById,
    defaultDiceCounts: initialDiceCounts,
    diceCounts: { ...initialDiceCounts },
    diceBonus: 0,
    diceAdvantage: null,
    diceHidden: false,
    diceRollPressTime: null,
    fairnessTesterOpen: false,
    // Always default to false so dialog shows on every page re-entry
    onboardingCompleted: false,
    changeDiceSet: (diceSet) =>
      set((state) => {
        state.diceSet = diceSet;
        state.defaultDiceCounts = getDiceCountsFromSet(diceSet);
        state.diceCounts = { ...state.defaultDiceCounts };
        state.diceById = getDiceByIdFromSet(diceSet);
      }),
    resetDiceCounts: () =>
      set((state) => {
        state.diceCounts = { ...state.defaultDiceCounts };
      }),
    changeDieCount(id, count) {
      set((state) => {
        state.diceCounts[id] = count;
      });
    },
    incrementDieCount(id) {
      set((state) => {
        state.diceCounts[id] = (state.diceCounts[id] || 0) + 1;
      });
    },
    decrementDieCount(id) {
      set((state) => {
        if (state.diceCounts[id] && state.diceCounts[id] > 0) {
          state.diceCounts[id] -= 1;
        }
      });
    },
    setDiceAdvantage(advantage) {
      set((state) => {
        state.diceAdvantage = advantage;
      });
    },
    setDiceBonus(bonus) {
      set((state) => {
        state.diceBonus = bonus;
      });
    },
    toggleDiceHidden() {
      set((state) => {
        state.diceHidden = !state.diceHidden;
      });
    },
    setDiceRollPressTime(time) {
      set((state) => {
        state.diceRollPressTime = time;
      });
    },
    toggleFairnessTester() {
      set((state) => {
        state.fairnessTesterOpen = !state.fairnessTesterOpen;
      });
    },
    // Keep in runtime state only
    setOnboardingCompleted(completed) {
      set((state) => {
        state.onboardingCompleted = completed;
      });
    },
  }))
);

function getDiceCountsFromSet(diceSet: DiceSet): DiceCounts {
  return diceSet.dice.reduce((acc, die) => ({ ...acc, [die.id]: 0 }), {});
}

function getDiceByIdFromSet(diceSet: DiceSet): Record<string, Die> {
  return diceSet.dice.reduce((acc, die) => ({ ...acc, [die.id]: die }), {});
}

export function getDiceToRoll(
  counts: DiceCounts,
  advantage: Advantage,
  diceById: Record<string, Die>
): (Die | Dice)[] {
  const dice: (Die | Dice)[] = [];
  for (const [id, count] of Object.entries(counts)) {
    const die = diceById[id];
    if (!die) {
      continue;
    }
    const { style, type } = die;
    for (let i = 0; i < count; i++) {
      if (advantage === null) {
        if (type === "D100") {
          dice.push({
            dice: [
              { id: generateDiceId(), style, type: "D100" },
              { id: generateDiceId(), style, type: "D10" },
            ],
          });
        } else {
          dice.push({ id: generateDiceId(), style, type });
        }
      } else {
        const combination = advantage === "ADVANTAGE" ? "HIGHEST" : "LOWEST";
        if (type === "D100") {
          dice.push({
            dice: [
              {
                dice: [
                  { id: generateDiceId(), style, type: "D100" },
                  { id: generateDiceId(), style, type: "D10" },
                ],
              },
              {
                dice: [
                  { id: generateDiceId(), style, type: "D100" },
                  { id: generateDiceId(), style, type: "D10" },
                ],
              },
            ],
            combination,
          });
        } else {
          dice.push({
            dice: [
              { id: generateDiceId(), style, type },
              { id: generateDiceId(), style, type },
            ],
            combination,
          });
        }
      }
    }
  }
  return dice;
}