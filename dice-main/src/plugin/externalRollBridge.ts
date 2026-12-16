// File: src/plugin/externalRollBridge.ts
import { getPluginId } from "./getPluginId";
import { RollModifierEntry } from "../types/DiceRoll";
import { Advantage } from "../controls/store";

export const EXTERNAL_ROLL_CHANNEL = getPluginId("external-roll");
export const EXTERNAL_COMMAND_META_KEY = getPluginId("external-command");
export const PENDING_EXTERNAL_ROLL_KEY = "obr-dice-pending-external-roll-v1";
const LOCAL_EXTERNAL_ROLL_BC = "rodeo.owlbear.dice/local-external-roll";

export interface ExternalRollCommand {
  id: string;
  tokenId?: string;
  characterName?: string;
  rollType?: string;
  createdAt?: number;
  roll: {
    dice?: Array<{ type: string; id?: string }>;
    bonus?: number;
    baseBonus?: number;
    advantage?: Advantage;
    label?: string;
    modifiers?: RollModifierEntry[];
  };
}

export function normalizeExternalCommand(raw: any): ExternalRollCommand | null {
  if (!raw || typeof raw !== "object" || !raw.roll || typeof raw.roll !== "object") {
    return null;
  }
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const rawMods = Array.isArray(raw.roll.modifiers) ? raw.roll.modifiers : [];
  const modifiers: RollModifierEntry[] = [];
  rawMods.forEach((m: any, idx: number) => {
    if (!m || typeof m !== "object" || !m.source || !m.kind) return;
    if (
      m.kind !== "FLAT_BONUS" &&
      m.kind !== "BONUS_DICE" &&
      m.kind !== "ADVANTAGE" &&
      m.kind !== "DISADVANTAGE"
    ) {
      return;
    }
    modifiers.push({
      id: typeof m.id === "string" && m.id ? m.id : `mod_${idx}_${m.source}`,
      source: String(m.source),
      kind: m.kind,
      value: typeof m.value === "number" ? m.value : undefined,
      dice:
        m.dice && typeof m.dice.type === "string"
          ? {
              count: Math.max(1, Math.min(10, Number(m.dice.count) || 1)),
              type: String(m.dice.type).toUpperCase() as any,
              sign: m.dice.sign === -1 ? -1 : 1,
            }
          : undefined,
      remainingLabel:
        typeof m.remainingLabel === "string" && m.remainingLabel.trim()
          ? m.remainingLabel.trim()
          : undefined,
    });
  });

  const advantage: Advantage =
    raw.roll.advantage === "ADVANTAGE" || raw.roll.advantage === "DISADVANTAGE"
      ? raw.roll.advantage
      : null;

  return {
    id,
    tokenId: typeof raw.tokenId === "string" ? raw.tokenId : undefined,
    characterName: typeof raw.characterName === "string" ? raw.characterName : "",
    rollType: typeof raw.rollType === "string" ? raw.rollType : undefined,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    roll: {
      dice: Array.isArray(raw.roll.dice) ? raw.roll.dice : [],
      bonus: typeof raw.roll.bonus === "number" ? raw.roll.bonus : 0,
      baseBonus:
        typeof raw.roll.baseBonus === "number"
          ? raw.roll.baseBonus
          : typeof raw.roll.bonus === "number"
          ? raw.roll.bonus
          : 0,
      advantage,
      label: typeof raw.roll.label === "string" ? raw.roll.label : "",
      modifiers,
    },
  };
}

export function enqueuePendingExternalRoll(cmd: ExternalRollCommand) {
  try {
    localStorage.setItem(PENDING_EXTERNAL_ROLL_KEY, JSON.stringify(cmd));
  } catch {
    // Ignore restricted storage
  }
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(LOCAL_EXTERNAL_ROLL_BC);
      ch.postMessage(cmd);
      ch.close();
    } catch {
      // Ignore restricted broadcast channel
    }
  }
}

export function consumePendingExternalRoll(): ExternalRollCommand | null {
  try {
    const raw = localStorage.getItem(PENDING_EXTERNAL_ROLL_KEY);
    if (!raw) return null;
    localStorage.removeItem(PENDING_EXTERNAL_ROLL_KEY);
    const parsed = JSON.parse(raw);
    const cmd = normalizeExternalCommand(parsed);
    if (!cmd) return null;
    // Discard stale commands older than 20 seconds
    if (cmd.createdAt && Date.now() - cmd.createdAt > 20000) {
      return null;
    }
    return cmd;
  } catch {
    return null;
  }
}

export function subscribeLocalExternalRoll(
  handler: (cmd: ExternalRollCommand) => void
): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  try {
    const ch = new BroadcastChannel(LOCAL_EXTERNAL_ROLL_BC);
    ch.onmessage = (event) => {
      const cmd = normalizeExternalCommand(event.data);
      if (cmd) {
        try {
          const stored = localStorage.getItem(PENDING_EXTERNAL_ROLL_KEY);
          if (stored && stored.includes(cmd.id)) {
            localStorage.removeItem(PENDING_EXTERNAL_ROLL_KEY);
          }
        } catch {
          // Ignore storage error
        }
        handler(cmd);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}
