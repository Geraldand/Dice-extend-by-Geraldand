// File: src/controls/store.ts
import create from "zustand";
import { immer } from "zustand/middleware/immer";
import { diceSets } from "../sets/diceSets";
import { Dice } from "../types/Dice";
import { DiceSet } from "../types/DiceSet";
import { Die } from "../types/Die";
import { generateDiceId } from "../helpers/generateDiceId";
import { DiceStyle } from "../types/DiceStyle";
import { RollModifierEntry } from "../types/DiceRoll";

export type Advantage = "ADVANTAGE" | "DISADVANTAGE" | null;
export type DiceCounts = Record<string, number>;

export function resolveAdvantageWithModifiers(
  baseAdvantage: Advantage,
  modifiers: RollModifierEntry[],
  disabledIds: string[]
): { effective: Advantage; cancelled: boolean } {
  const disabled = new Set(disabledIds);
  let hasAdv = baseAdvantage === "ADVANTAGE";
  let hasDis = baseAdvantage === "DISADVANTAGE";
  for (const mod of modifiers) {
    if (disabled.has(mod.id)) continue;
    if (mod.kind === "ADVANTAGE") hasAdv = true;
    if (mod.kind === "DISADVANTAGE") hasDis = true;
  }
  if (hasAdv && hasDis) {
    return { effective: null, cancelled: true };
  }
  if (hasAdv) return { effective: "ADVANTAGE", cancelled: false };
  if (hasDis) return { effective: "DISADVANTAGE", cancelled: false };
  return { effective: null, cancelled: false };
}

export function computeFlatModifierSum(
  modifiers: RollModifierEntry[],
  disabledIds: string[]
): number {
  const disabled = new Set(disabledIds);
  let sum = 0;
  for (const mod of modifiers) {
    if (disabled.has(mod.id)) continue;
    if (mod.kind === "FLAT_BONUS" && typeof mod.value === "number") {
      sum += mod.value;
    }
  }
  return sum;
}

interface DiceControlsState {
  diceSet: DiceSet;
  diceById: Record<string, Die>;
  defaultDiceCounts: DiceCounts;
  diceCounts: DiceCounts;
  diceBonus: number;
  diceBaseBonus: number;
  diceBaseAdvantage: Advantage;
  diceAdvantage: Advantage;
  diceAdvCancelled: boolean;
  diceHidden: boolean;
  diceLabel: string;
  diceCharacterName: string;
  diceTokenId: string;
  diceRollType: string;
  diceModifiers: RollModifierEntry[];
  disabledModifierIds: string[];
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
  setRollMeta: (label: string, characterName?: string, tokenId?: string, rollType?: string) => void;
  setExternalRollContext: (params: {
    counts: DiceCounts;
    baseBonus: number;
    baseAdvantage: Advantage;
    label: string;
    characterName: string;
    tokenId?: string;
    rollType?: string;
    modifiers: RollModifierEntry[];
  }) => void;
  toggleModifier: (modifierId: string) => void;
  clearExternalContext: () => void;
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

function readSavedCustomStyles(): Record<string, DiceStyle> {
  try {
    const raw = localStorage.getItem("obr-custom-dice-styles");
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function readSavedOnboarding(): boolean {
  try {
    return localStorage.getItem("obr-dice-onboarding-done") === "1";
  } catch {
    return false;
  }
}

const initialCustomStyles = readSavedCustomStyles();
const initialOnboarding = readSavedOnboarding();

export const useDiceControlsStore = create<DiceControlsState>()(
  immer((set) => ({
    diceSet: initialSet,
    diceById: initialDiceById,
    defaultDiceCounts: initialDiceCounts,
    diceCounts: { ...initialDiceCounts },
    diceBonus: 0,
    diceBaseBonus: 0,
    diceBaseAdvantage: null,
    diceAdvantage: null,
    diceAdvCancelled: false,
    diceHidden: false,
    diceLabel: "",
    diceCharacterName: "",
    diceTokenId: "",
    diceRollType: "",
    diceModifiers: [],
    disabledModifierIds: [],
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
        state.diceAdvCancelled = false;
      });
    },
    setDiceBonus(bonus) {
      set((state) => {
        state.diceBonus = bonus;
      });
    },
    setRollMeta(label, characterName = "", tokenId = "", rollType = "") {
      set((state) => {
        state.diceLabel = label;
        state.diceCharacterName = characterName;
        state.diceTokenId = tokenId;
        state.diceRollType = rollType;
      });
    },
    setExternalRollContext({
      counts,
      baseBonus,
      baseAdvantage,
      label,
      characterName,
      tokenId = "",
      rollType = "",
      modifiers,
    }) {
      set((state) => {
        const flatModSum = computeFlatModifierSum(modifiers, []);
        const resolvedAdv = resolveAdvantageWithModifiers(baseAdvantage, modifiers, []);
        state.diceCounts = counts;
        state.diceBaseBonus = baseBonus;
        state.diceBonus = baseBonus + flatModSum;
        state.diceBaseAdvantage = baseAdvantage;
        state.diceAdvantage = resolvedAdv.effective;
        state.diceAdvCancelled = resolvedAdv.cancelled;
        state.diceLabel = label;
        state.diceCharacterName = characterName;
        state.diceTokenId = tokenId;
        state.diceRollType = rollType;
        state.diceModifiers = modifiers;
        state.disabledModifierIds = [];
      });
    },
    toggleModifier(modifierId) {
      set((state) => {
        const idx = state.disabledModifierIds.indexOf(modifierId);
        if (idx >= 0) {
          state.disabledModifierIds.splice(idx, 1);
        } else {
          state.disabledModifierIds.push(modifierId);
        }
        const flatModSum = computeFlatModifierSum(state.diceModifiers, state.disabledModifierIds);
        state.diceBonus = state.diceBaseBonus + flatModSum;
        const resolvedAdv = resolveAdvantageWithModifiers(
          state.diceBaseAdvantage,
          state.diceModifiers,
          state.disabledModifierIds
        );
        state.diceAdvantage = resolvedAdv.effective;
        state.diceAdvCancelled = resolvedAdv.cancelled;
      });
    },
    clearExternalContext() {
      set((state) => {
        state.diceBaseBonus = 0;
        state.diceBaseAdvantage = null;
        state.diceAdvCancelled = false;
        state.diceTokenId = "";
        state.diceRollType = "";
        state.diceModifiers = [];
        state.disabledModifierIds = [];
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
      try {
        if (completed) localStorage.setItem("obr-dice-onboarding-done", "1");
      } catch {
        // Ignore restricted storage
      }
    },
    setCustomStyle(id, style) {
      set((state) => {
        state.customStyles[id] = style;
      });
      try {
        const currentStyles = readSavedCustomStyles();
        currentStyles[id] = style;
        localStorage.setItem("obr-custom-dice-styles", JSON.stringify(currentStyles));
      } catch {
        // Ignore restricted storage
      }
    },
    setCustomStylesBatch(styles) {
      set((state) => {
        state.customStyles = { ...styles };
      });
      try {
        localStorage.setItem("obr-custom-dice-styles", JSON.stringify(styles));
      } catch {
        // Ignore restricted storage
      }
    },
    resetCustomStyles() {
      set((state) => {
        state.customStyles = {};
      });
      try {
        localStorage.removeItem("obr-custom-dice-styles");
      } catch {
        // Ignore restricted storage
      }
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
  diceById: Record<string, Die>,
  enabledModifiers?: RollModifierEntry[]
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

  // Append status bonus/penalty dice as independent SUM groups so Advantage never duplicates them
  if (Array.isArray(enabledModifiers)) {
    const fallbackStyle = Object.values(diceById)[0]?.style || diceSets[0].dice[0].style;
    for (const mod of enabledModifiers) {
      if (mod.kind !== "BONUS_DICE" || !mod.dice) continue;
      const targetType = mod.dice.type;
      const matchedEntry = Object.entries(diceById).find(
        ([, d]) => d.type.toUpperCase() === String(targetType).toUpperCase()
      );
      const style = matchedEntry
        ? customStyles[matchedEntry[0]] || matchedEntry[1].style
        : fallbackStyle;
      const groupDice: Die[] = [];
      const count = Math.max(1, Math.min(8, mod.dice.count || 1));
      for (let i = 0; i < count; i++) {
        groupDice.push({
          id: generateDiceId(),
          style,
          type: targetType,
        });
      }
      dice.push({
        dice: groupDice,
        combination: "SUM",
        sign: mod.dice.sign === -1 ? -1 : 1,
        source: mod.source,
      });
    }
  }

  return dice;
}
