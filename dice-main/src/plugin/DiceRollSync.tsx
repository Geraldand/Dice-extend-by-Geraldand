// File: src/plugin/DiceRollSync.tsx
import { Advantage, useDiceControlsStore } from "../controls/store";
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

const MAX_TOTAL_PLAYER_META_BYTES = 14000;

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

export function DiceRollSync() {
  const prevIds = useRef<string[]>([]);
  const prevThrowsJson = useRef<string>("");
  const currentRollId = useRef<string>("");
  const isRollFinished = useRef(false);
  const otherPlayerMetaBytesRef = useRef<number>(0);
  const hasWrittenPlayerRollRef = useRef<boolean>(false);
  const pendingExternalContext = useRef<{
    tokenId?: string;
    label?: string;
    characterName?: string;
  } | null>(null);

  useEffect(() => {
    OBR.player.getMetadata().then((meta) => {
      otherPlayerMetaBytesRef.current = measureOtherPlayerMetaBytes(meta);
      hasWrittenPlayerRollRef.current = Boolean(meta[getPluginId("roll")]);
    });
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
          const slimThrows = isHidden ? undefined : compactThrows(state.rollThrows);
          const values = isHidden ? undefined : state.rollValues;
          const slimTransforms = isHidden ? undefined : compactTransforms(state.rollTransforms);
          const rollId = state.roll && !isHidden ? currentRollId.current : undefined;

          // Always broadcast live 3D roll snapshot directly without touching metadata size limits
          if (state.roll && !isHidden && rollId) {
            Promise.all([
              OBR.player.getConnectionId(),
              OBR.player.getId(),
              OBR.player.getName(),
              OBR.player.getColor(),
            ]).then(([connectionId, playerId, playerName, playerColor]) => {
              OBR.broadcast
                .sendMessage(
                  getPluginId("popover-roll"),
                  {
                    rollId,
                    connectionId,
                    playerId,
                    playerName,
                    playerColor,
                    roll: state.roll,
                    rollThrows: slimThrows,
                    rollValues: values,
                    rollTransforms: slimTransforms,
                  },
                  { destination: "REMOTE" }
                )
                .catch(() => {});
            });
          }

          // Only update player.metadata when total size across all extensions fits safely under 16 kB
          if (!state.roll || isHidden) {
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

          if (currentIsFinished && !isRollFinished.current && state.roll) {
            isRollFinished.current = true;
            const currentRoll = state.roll;

            const groups = extractDiceGroups(currentRoll, state.rollValues);
            const diceTotal =
              getCombinedDiceValue(currentRoll, state.rollValues as Record<string, number>) ?? 0;
            const bonus = currentRoll.bonus || 0;
            const criticalStatus = evaluateCriticalFromGroups(groups);
            const isSpecialCrit = isSpecialEasterEggRoll(currentRoll);

            const resolvedLabel =
              currentRoll.label || pendingExternalContext.current?.label || undefined;
            const resolvedCharName =
              currentRoll.characterName ||
              pendingExternalContext.current?.characterName ||
              undefined;
            const resolvedTokenId = pendingExternalContext.current?.tokenId;

            if (resolvedTokenId && resolvedLabel && resolvedLabel.includes("先攻")) {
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
            pendingExternalContext.current = null;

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
                    destination: "ALL",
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

  // Listen for external roll commands and keep player metadata size estimate up to date
  useEffect(() => {
    let isHandling = false;

    return OBR.player.onChange((player) => {
      otherPlayerMetaBytesRef.current = measureOtherPlayerMetaBytes(player.metadata);

      const command = player.metadata[getPluginId("external-command")] as any;
      if (command && command.roll && !isHandling) {
        const incomingLabel = typeof command.roll.label === "string" ? command.roll.label : "";
        const incomingChar =
          typeof command.characterName === "string" ? command.characterName : "";
        const incomingAdv: Advantage =
          command.roll.advantage === "ADVANTAGE" || command.roll.advantage === "DISADVANTAGE"
            ? command.roll.advantage
            : null;

        pendingExternalContext.current = {
          tokenId: command.tokenId,
          label: incomingLabel,
          characterName: incomingChar,
        };
        isHandling = true;

        OBR.player
          .setMetadata({ [getPluginId("external-command")]: undefined })
          .catch(() => {})
          .finally(() => {
            useDiceRollStore.setState({
              roll: null,
              rollValues: {},
              rollThrows: {},
              rollTransforms: {},
            });

            const state = useDiceControlsStore.getState();
            const newCounts = { ...state.defaultDiceCounts };

            if (Array.isArray(command.roll.dice)) {
              command.roll.dice.forEach((incomingDie: any) => {
                const targetType = String(incomingDie.type || "").toUpperCase();
                const matchedDieId = Object.keys(state.diceById).find(
                  (id) => state.diceById[id].type.toUpperCase() === targetType
                );
                if (matchedDieId) {
                  newCounts[matchedDieId] = (newCounts[matchedDieId] || 0) + 1;
                }
              });
            }

            useDiceControlsStore.setState({
              diceCounts: newCounts,
              diceBonus: command.roll.bonus || 0,
              diceAdvantage: incomingAdv,
              diceLabel: incomingLabel,
              diceCharacterName: incomingChar,
            });

            OBR.action.open().catch(() => {});
            isHandling = false;
          });
      }
    });
  }, []);

  return null;
}