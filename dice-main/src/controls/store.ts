// File: src/controls/store.ts
import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { diceSets } from "../sets/diceSets";
import { Dice } from "../types/Dice";
import { DiceSet } from "../types/DiceSet";
import { Die } from "../types/Die";
import { generateDiceId } from "../helpers/generateDiceId";
import { DiceStyle } from "../types/DiceStyle";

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
  diceLabel: string;
  diceCharacterName: string;
  diceRollPressTime: number | null;
  fairnessTesterOpen: boolean;
  onboardingCompleted: boolean;
  customStyles: Record<string, DiceStyle>;
  changeDiceSet: (diceSet: DiceSet) => void;
  resetDiceCounts: () => void;
  changeDieCount: (id: string, count: number) => void;
  incrementDieCount: (id: string) => void;
  decrementDieCount: (id: string) => void;
  setDiceAdvantage: (advantage: Advantage) => void;
  setDiceBonus: (bonus: number) => void;
  setRollMeta: (label: string, characterName?: string) => void;
  toggleDiceHidden: () => void;
  setDiceRollPressTime: (time: number | null) => void;
  toggleFairnessTester: () => void;
  setOnboardingCompleted: (completed: boolean) => void;
  setCustomStyle: (id: string, style: DiceStyle) => void;
  setCustomStylesBatch: (styles: Record<string, DiceStyle>) => void;
  resetCustomStyles: () => void;
}

const initialSet = diceSets[0];
const initialDiceCounts = getDiceCountsFromSet(initialSet);
const initialDiceById = getDiceByIdFromSet(initialSet);

const savedStyles = localStorage.getItem("obr-custom-dice-styles");
const initialCustomStyles = savedStyles ? JSON.parse(savedStyles) : {};
const initialOnboarding = localStorage.getItem("obr-dice-onboarding-done") === "1";

export const useDiceControlsStore = create<DiceControlsState>()(
  immer((set) => ({
    diceSet: initialSet,
    diceById: initialDiceById,
    defaultDiceCounts: initialDiceCounts,
    diceCounts: { ...initialDiceCounts },
    diceBonus: 0,
    diceAdvantage: null,
    diceHidden: false,
    diceLabel: "",
    diceCharacterName: "",
    diceRollPressTime: null,
    fairnessTesterOpen: false,
    onboardingCompleted: initialOnboarding,
    customStyles: initialCustomStyles,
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
    setRollMeta(label, characterName = "") {
      set((state) => {
        state.diceLabel = label;
        state.diceCharacterName = characterName;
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
    setOnboardingCompleted(completed) {
      set((state) => {
        state.onboardingCompleted = completed;
      });
      if (completed) localStorage.setItem("obr-dice-onboarding-done", "1");
    },
    setCustomStyle(id, style) {
      set((state) => {
        state.customStyles[id] = style;
      });
      const currentStyles = JSON.parse(localStorage.getItem("obr-custom-dice-styles") || "{}");
      currentStyles[id] = style;
      localStorage.setItem("obr-custom-dice-styles", JSON.stringify(currentStyles));
    },
    setCustomStylesBatch(styles) {
      set((state) => {
        state.customStyles = { ...styles };
      });
      localStorage.setItem("obr-custom-dice-styles", JSON.stringify(styles));
    },
    resetCustomStyles() {
      set((state) => {
        state.customStyles = {};
      });
      localStorage.removeItem("obr-custom-dice-styles");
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
  const customStyles = useDiceControlsStore.getState().customStyles;

  for (const [id, count] of Object.entries(counts)) {
    const originalDie = diceById[id];
    if (!originalDie) {
      continue;
    }

    const style = customStyles[id] || originalDie.style;
    const type = originalDie.type;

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