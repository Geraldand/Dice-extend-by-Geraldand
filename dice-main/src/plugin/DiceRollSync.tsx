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

function extractDiceGroups(
  roll: DiceRoll,
  rollValues: Record<string, number | null>
): DiceGroupHistory[] {
  const groups: DiceGroupHistory[] = [];
  const overrides = roll.dieOverrides || {};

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
            tintColor: overrides[dieOrDice.id]?.tintColor,
          },
        ],
      });
    } else if (isDice(dieOrDice)) {
      const innerDice = getDieFromDice(dieOrDice).map((d) => ({
        id: d.id,
        type: d.type,
        style: d.style,
        value: rollValues[d.id] || 0,
        tintColor: overrides[d.id]?.tintColor,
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
      tintColor: overrides[d.id]?.tintColor,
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
  const pendingExternalContext = useRef<{
    tokenId?: string;
    label?: string;
    characterName?: string;
  } | null>(null);

  // Sync local 3D dice rolls to player metadata, popover broadcast, and IndexedDB history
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
          const throws = isHidden ? undefined : state.rollThrows;
          const values = isHidden ? undefined : state.rollValues;
          const transforms = isHidden ? undefined : state.rollTransforms;
          const rollId = state.roll && !isHidden ? currentRollId.current : undefined;

          OBR.player.setMetadata({
            [getPluginId("roll")]: isHidden ? undefined : state.roll,
            [getPluginId("rollThrows")]: throws,
            [getPluginId("rollValues")]: values,
            [getPluginId("rollTransforms")]: transforms,
            [getPluginId("rollId")]: rollId,
          });

          if (state.roll && !isHidden && rollId) {
            Promise.all([
              OBR.player.getConnectionId(),
              OBR.player.getId(),
              OBR.player.getName(),
              OBR.player.getColor(),
            ]).then(([connectionId, playerId, playerName, playerColor]) => {
              OBR.broadcast.sendMessage(
                getPluginId("popover-roll"),
                {
                  rollId,
                  connectionId,
                  playerId,
                  playerName,
                  playerColor,
                  roll: state.roll,
                  rollThrows: throws,
                  rollValues: values,
                  rollTransforms: transforms,
                },
                { destination: "REMOTE" }
              );
            });
          }

          if (currentIsFinished && !isRollFinished.current && state.roll) {
            isRollFinished.current = true;
            const currentRoll = state.roll;

            const groups = extractDiceGroups(currentRoll, state.rollValues);
            const diceTotal =
              getCombinedDiceValue(currentRoll, state.rollValues as Record<string, number>) ?? 0;
            const bonus = currentRoll.bonus || 0;
            const criticalStatus = evaluateCriticalFromGroups(groups);

            const resolvedLabel =
              currentRoll.label || pendingExternalContext.current?.label || undefined;
            const resolvedCharName =
              currentRoll.characterName ||
              pendingExternalContext.current?.characterName ||
              undefined;
            const resolvedTokenId = pendingExternalContext.current?.tokenId;

            if (resolvedTokenId && resolvedLabel && resolvedLabel.includes("先攻")) {
              OBR.broadcast.sendMessage(
                "rodeo.owlbear.dice/initiative-result",
                {
                  tokenId: resolvedTokenId,
                  total: diceTotal,
                },
                { destination: "ALL" }
              );
            }
            pendingExternalContext.current = null;

            const prefs = usePreferencesStore.getState();

            const recordAndBroadcast = async () => {
              const [playerId, playerName, playerColor] = await Promise.all([
                OBR.player.getId(),
                OBR.player.getName(),
                OBR.player.getColor(),
              ]);

              const historyEntry: RoomRollHistory = {
                id: `${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`,
                playerId,
                playerName,
                playerColor,
                characterName: resolvedCharName,
                label: resolvedLabel,
                groups,
                total: diceTotal,
                bonus,
                criticalStatus,
                hidden: isHidden,
                critTheme: currentRoll.critTheme || prefs.critTheme,
                fumbleTheme: currentRoll.fumbleTheme || prefs.fumbleTheme,
                timestamp: Date.now(),
              };

              await saveRollToDb(OBR.room.id, historyEntry, true);

              if (!isHidden) {
                OBR.broadcast.sendMessage(
                  getPluginId("roll-history-add"),
                  historyEntry,
                  { destination: "ALL" }
                );
              }
            };

            recordAndBroadcast();
          }
        }
      }),
    []
  );

  // Listen for external roll commands from character sheets with advantage and label support
  useEffect(() => {
    let isHandling = false;

    return OBR.player.onChange((player) => {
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

        OBR.player.setMetadata({ [getPluginId("external-command")]: undefined }).then(() => {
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