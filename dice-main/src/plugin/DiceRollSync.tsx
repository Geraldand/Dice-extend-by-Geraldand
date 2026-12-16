// File: src/plugin/DiceRollSync.tsx
import { useDiceControlsStore } from "../controls/store";
import OBR from "@owlbear-rodeo/sdk";
import { useEffect, useRef } from "react";
import { useDiceRollStore } from "../dice/store";
import { getDieFromDice } from "../helpers/getDieFromDice";
import { getPluginId } from "./getPluginId";
import { RoomRollHistory, DiceGroupHistory } from "../controls/history";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { isDie } from "../types/Die";
import { isDice } from "../types/Dice";
import { DiceRoll } from "../types/DiceRoll";
import {
  evaluateCriticalFromGroups,
  saveRollToDb,
} from "../controls/historyDb";
import { usePreferencesStore } from "../controls/preferencesStore";
import { isSpecialEasterEggRoll } from "../controls/CriticalEffectOverlay";
import {
  EXTERNAL_COMMAND_META_KEY,
  EXTERNAL_ROLL_CHANNEL,
  ExternalRollCommand,
  consumePendingExternalRoll,
  normalizeExternalCommand,
  subscribeLocalExternalRoll,
} from "./externalRollBridge";

const MAX_TOTAL_PLAYER_META_BYTES = 14000;
const MAX_BROADCAST_BYTES = 15000;

const OWNED_ROLL_META_KEYS = new Set([
  getPluginId("roll"),
  getPluginId("rollThrows"),
  getPluginId("rollValues"),
  getPluginId("rollTransforms"),
  getPluginId("rollId"),
]);

function measureOtherPlayerMetaBytes(meta: Record<string, unknown> | undefined): number {
  if (!meta) return 0;
  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (!OWNED_ROLL_META_KEYS.has(key) && value !== undefined) {
      filtered[key] = value;
    }
  }
  return new Blob([JSON.stringify(filtered)]).size;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function compactThrows(throws?: Record<string, any>): Record<string, any> | undefined {
  if (!throws) return undefined;
  const out: Record<string, any> = {};
  for (const [id, t] of Object.entries(throws)) {
    if (!t) continue;
    out[id] = {
      position: { x: round3(t.position.x), y: round3(t.position.y), z: round3(t.position.z) },
      rotation: { x: round3(t.rotation.x), y: round3(t.rotation.y), z: round3(t.rotation.z), w: round3(t.rotation.w) },
      linearVelocity: { x: round3(t.linearVelocity.x), y: round3(t.linearVelocity.y), z: round3(t.linearVelocity.z) },
      angularVelocity: { x: round3(t.angularVelocity.x), y: round3(t.angularVelocity.y), z: round3(t.angularVelocity.z) },
    };
  }
  return out;
}

function compactTransforms(transforms?: Record<string, any>): Record<string, any> | undefined {
  if (!transforms) return undefined;
  const out: Record<string, any> = {};
  for (const [id, t] of Object.entries(transforms)) {
    if (!t) {
      out[id] = null;
      continue;
    }
    out[id] = {
      position: { x: round3(t.position.x), y: round3(t.position.y), z: round3(t.position.z) },
      rotation: { x: round3(t.rotation.x), y: round3(t.rotation.y), z: round3(t.rotation.z), w: round3(t.rotation.w) },
    };
  }
  return out;
}

function extractDiceGroups(
  roll: DiceRoll,
  rollValues: Record<string, number | null>
): DiceGroupHistory[] {
  const groups: DiceGroupHistory[] = [];

  for (const dieOrDice of roll.dice) {
    if (isDie(dieOrDice)) {
      groups.push({
        combination: "SUM",
        dice: [
          {
            id: dieOrDice.id,
            type: dieOrDice.type,
            style: dieOrDice.style,
            value: rollValues[dieOrDice.id] || 0,
          },
        ],
      });
    } else if (isDice(dieOrDice)) {
      const innerDice = getDieFromDice(dieOrDice).map((d) => ({
        id: d.id,
        type: d.type,
        style: d.style,
        value: rollValues[d.id] || 0,
      }));
      groups.push({
        combination: dieOrDice.combination || roll.combination || "SUM",
        sign: dieOrDice.sign,
        source: dieOrDice.source,
        dice: innerDice,
      });
    }
  }

  if (groups.length === 0) {
    const allDice = getDieFromDice(roll).map((d) => ({
      id: d.id,
      type: d.type,
      style: d.style,
      value: rollValues[d.id] || 0,
    }));
    groups.push({
      combination: roll.combination || "SUM",
      dice: allDice,
    });
  }

  return groups;
}

function applyExternalCommandToControls(cmd: ExternalRollCommand) {
  useDiceRollStore.setState({
    roll: null,
    rollValues: {},
    rollThrows: {},
    rollTransforms: {},
  });

  const state = useDiceControlsStore.getState();
  const newCounts = { ...state.defaultDiceCounts };

  if (Array.isArray(cmd.roll.dice)) {
    // Handle D100+D10 pairs without double-adding the companion D10
    let pendingD100Count = 0;
    for (const incomingDie of cmd.roll.dice) {
      const targetType = String(incomingDie?.type || "").toUpperCase();
      if (targetType === "D100") {
        pendingD100Count++;
      }
      if (targetType === "D10" && pendingD100Count > 0) {
        pendingD100Count--;
        continue;
      }
      const matchedDieId = Object.keys(state.diceById).find(
        (id) => state.diceById[id].type.toUpperCase() === targetType
      );
      if (matchedDieId) {
        newCounts[matchedDieId] = (newCounts[matchedDieId] || 0) + 1;
      }
    }
  }

  const modifiers = Array.isArray(cmd.roll.modifiers) ? cmd.roll.modifiers : [];
  const hasStructuredFlat = modifiers.some((m) => m.kind === "FLAT_BONUS");
  const baseBonus =
    typeof cmd.roll.baseBonus === "number"
      ? cmd.roll.baseBonus
      : hasStructuredFlat
      ? (cmd.roll.bonus || 0) -
        modifiers
          .filter((m) => m.kind === "FLAT_BONUS")
          .reduce((acc, m) => acc + (m.value || 0), 0)
      : cmd.roll.bonus || 0;

  state.setExternalRollContext({
    counts: newCounts,
    baseBonus,
    baseAdvantage: cmd.roll.advantage ?? null,
    label: cmd.roll.label || "",
    characterName: cmd.characterName || "",
    tokenId: cmd.tokenId,
    rollType: cmd.rollType,
    modifiers,
  });

  OBR.action.open().catch(() => {});
}

export function DiceRollSync() {
  const prevIds = useRef<string[]>([]);
  const prevThrowsJson = useRef<string>("");
  const currentRollId = useRef<string>("");
  const isRollFinished = useRef(false);
  const otherPlayerMetaBytesRef = useRef<number>(0);
  const hasWrittenPlayerRollRef = useRef<boolean>(false);
  const handledCommandIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const acceptCommand = (raw: unknown) => {
      const cmd = normalizeExternalCommand(raw);
      if (!cmd) return;
      const seen = handledCommandIdsRef.current;
      if (seen.has(cmd.id)) return;
      seen.add(cmd.id);
      if (seen.size > 60) {
        const first = seen.values().next().value;
        if (first) seen.delete(first);
      }
      applyExternalCommandToControls(cmd);
    };

    // Consume any command queued by background.ts while the action popover was closed
    const pending = consumePendingExternalRoll();
    if (pending) {
      acceptCommand(pending);
    }

    const unsubLocalBc = subscribeLocalExternalRoll(acceptCommand);
    const unsubExternalBroadcast = OBR.broadcast.onMessage(
      EXTERNAL_ROLL_CHANNEL,
      (event) => acceptCommand(event.data)
    );

    let clearingMeta = false;
    const inspectPlayerMeta = (meta: Record<string, unknown> | undefined) => {
      otherPlayerMetaBytesRef.current = measureOtherPlayerMetaBytes(meta);
      if (!meta || clearingMeta) return;
      const raw = meta[EXTERNAL_COMMAND_META_KEY];
      if (!raw) return;
      clearingMeta = true;
      acceptCommand(raw);
      OBR.player
        .setMetadata({ [EXTERNAL_COMMAND_META_KEY]: undefined })
        .catch(() => {})
        .finally(() => {
          clearingMeta = false;
        });
    };

    OBR.player.getMetadata().then((meta) => {
      hasWrittenPlayerRollRef.current = Boolean(meta[getPluginId("roll")]);
      inspectPlayerMeta(meta);
    });

    const unsubPlayer = OBR.player.onChange((player) => {
      inspectPlayerMeta(player.metadata);
    });

    return () => {
      unsubLocalBc();
      unsubExternalBroadcast();
      unsubPlayer();
    };
  }, []);

  useEffect(
    () =>
      useDiceRollStore.subscribe((state) => {
        let changed = false;

        const currentIsFinished =
          state.roll !== null &&
          state.roll !== undefined &&
          Object.keys(state.rollValues).length > 0 &&
          Object.values(state.rollValues).every((value) => value !== null);

        if (!currentIsFinished) {
          isRollFinished.current = false;
        }

        if (!state.roll) {
          changed = true;
          prevIds.current = [];
          prevThrowsJson.current = "";
          currentRollId.current = "";
          isRollFinished.current = false;
        } else {
          const ids = getDieFromDice(state.roll).map((die) => die.id);
          const throwsJson = JSON.stringify(state.rollThrows);
          const throwsChanged = throwsJson !== prevThrowsJson.current;

          if (throwsChanged) {
            changed = true;
            prevThrowsJson.current = throwsJson;
            currentRollId.current = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          } else if (prevIds.current.length !== ids.length) {
            changed = true;
          } else if (!ids.every((id, index) => id === prevIds.current[index])) {
            changed = true;
          } else if (currentIsFinished && !isRollFinished.current) {
            changed = true;
          }
          prevIds.current = ids;
        }

        if (changed) {
          const isHidden = Boolean(state.roll?.hidden);
          const isFairnessTest = Boolean(state.roll?.isFairnessTest);
          const slimThrows = isHidden ? undefined : compactThrows(state.rollThrows);
          const values = isHidden ? undefined : state.rollValues;
          const slimTransforms = isHidden ? undefined : compactTransforms(state.rollTransforms);
          const rollId = state.roll && !isHidden ? currentRollId.current : undefined;

          // Always broadcast live 3D roll snapshot directly without touching metadata size limits
          if (state.roll && !isHidden && !isFairnessTest && rollId) {
            Promise.all([
              OBR.player.getConnectionId(),
              OBR.player.getId(),
              OBR.player.getName(),
              OBR.player.getColor(),
            ]).then(([connectionId, playerId, playerName, playerColor]) => {
              const payload: Record<string, unknown> = {
                rollId,
                connectionId,
                playerId,
                playerName,
                playerColor,
                roll: state.roll,
                rollThrows: slimThrows,
                rollValues: values,
                rollTransforms: slimTransforms,
              };
              // If giant pool (e.g. 40+ dice) nears 16KB broadcast ceiling, omit intermediate throws on finished frame
              if (new Blob([JSON.stringify(payload)]).size > MAX_BROADCAST_BYTES) {
                delete payload.rollThrows;
              }
              OBR.broadcast
                .sendMessage(getPluginId("popover-roll"), payload, {
                  destination: "REMOTE",
                })
                .catch(() => {});
            });
          }

          // Only update player.metadata when total size across all extensions fits safely under 16 kB
          if (!state.roll || isHidden || isFairnessTest) {
            if (hasWrittenPlayerRollRef.current) {
              hasWrittenPlayerRollRef.current = false;
              OBR.player
                .setMetadata({
                  [getPluginId("roll")]: undefined,
                  [getPluginId("rollThrows")]: undefined,
                  [getPluginId("rollValues")]: undefined,
                  [getPluginId("rollTransforms")]: undefined,
                  [getPluginId("rollId")]: undefined,
                })
                .catch(() => {});
            }
          } else {
            const metaPayload = {
              [getPluginId("roll")]: state.roll,
              [getPluginId("rollThrows")]: slimThrows,
              [getPluginId("rollValues")]: values,
              [getPluginId("rollTransforms")]: slimTransforms,
              [getPluginId("rollId")]: rollId,
            };
            const diceBytes = new Blob([JSON.stringify(metaPayload)]).size;
            const estimatedTotal = otherPlayerMetaBytesRef.current + diceBytes;

            if (estimatedTotal <= MAX_TOTAL_PLAYER_META_BYTES) {
              hasWrittenPlayerRollRef.current = true;
              OBR.player.setMetadata(metaPayload).catch(() => {});
            } else if (hasWrittenPlayerRollRef.current) {
              hasWrittenPlayerRollRef.current = false;
              OBR.player
                .setMetadata({
                  [getPluginId("roll")]: undefined,
                  [getPluginId("rollThrows")]: undefined,
                  [getPluginId("rollValues")]: undefined,
                  [getPluginId("rollTransforms")]: undefined,
                  [getPluginId("rollId")]: undefined,
                })
                .catch(() => {});
            }
          }

          if (currentIsFinished && !isRollFinished.current && state.roll && !isFairnessTest) {
            isRollFinished.current = true;
            const currentRoll = state.roll;

            const groups = extractDiceGroups(currentRoll, state.rollValues);
            const diceTotal =
              getCombinedDiceValue(currentRoll, state.rollValues as Record<string, number>) ?? 0;
            const bonus = currentRoll.bonus || 0;
            const criticalStatus = evaluateCriticalFromGroups(groups);
            const isSpecialCrit = isSpecialEasterEggRoll(currentRoll);

            const resolvedLabel = currentRoll.label || undefined;
            const resolvedCharName = currentRoll.characterName || undefined;
            const resolvedTokenId = currentRoll.tokenId || undefined;
            const isInitiativeRoll =
              currentRoll.rollType === "INITIATIVE" ||
              Boolean(resolvedLabel && resolvedLabel.includes("先攻"));

            if (resolvedTokenId && isInitiativeRoll) {
              OBR.broadcast
                .sendMessage(
                  "rodeo.owlbear.dice/initiative-result",
                  {
                    tokenId: resolvedTokenId,
                    total: diceTotal,
                  },
                  { destination: "ALL" }
                )
                .catch(() => {});
            }

            const prefs = usePreferencesStore.getState();

            const recordAndBroadcast = async () => {
              const [playerId, playerName, playerColor] = await Promise.all([
                OBR.player.getId(),
                OBR.player.getName(),
                OBR.player.getColor(),
              ]);

              let avatarUrl: string | undefined;
              if (resolvedTokenId) {
                try {
                  const found = await OBR.scene.items.getItems([resolvedTokenId]);
                  const imgUrl = (found[0] as any)?.image?.url;
                  if (typeof imgUrl === "string" && imgUrl.startsWith("http")) {
                    avatarUrl = imgUrl;
                  }
                } catch {
                  // Ignore avatar lookup error
                }
              }

              const historyEntry: RoomRollHistory = {
                id: `${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`,
                playerId,
                playerName,
                playerColor,
                characterName: resolvedCharName,
                tokenId: resolvedTokenId,
                avatarUrl,
                label: resolvedLabel,
                groups,
                total: diceTotal,
                bonus,
                baseBonus: currentRoll.baseBonus,
                modifiers: currentRoll.modifiers,
                criticalStatus,
                isSpecialCrit,
                hidden: isHidden,
                critTheme: currentRoll.critTheme || prefs.effectTheme,
                fumbleTheme: currentRoll.fumbleTheme || prefs.fumbleTheme,
                timestamp: Date.now(),
              };

              await saveRollToDb(OBR.room.id, historyEntry, true);

              if (!isHidden) {
                OBR.broadcast
                  .sendMessage(getPluginId("roll-history-add"), historyEntry, {
                    destination: "REMOTE",
                  })
                  .catch(() => {});
              }
            };

            recordAndBroadcast();
          }
        }
      }),
    []
  );

  return null;
}
