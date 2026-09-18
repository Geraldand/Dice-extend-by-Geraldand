import { useDiceControlsStore } from "../controls/store";
import OBR from "@owlbear-rodeo/sdk";
import { useEffect, useRef } from "react";
import { useDiceRollStore } from "../dice/store";
import { getDieFromDice } from "../helpers/getDieFromDice";
import { getPluginId } from "./getPluginId";
import { RoomRollHistory, DiceGroupHistory } from "../controls/history";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { isDie } from "../types/Die";
import { Dice, isDice } from "../types/Dice";

// Helper function to extract grouped dice structure from a roll
function extractDiceGroups(
  roll: Dice,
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
  const isRollFinished = useRef(false);
  const pendingInitiativeContext = useRef<{ tokenId: string } | null>(null);

  useEffect(
    () =>
      useDiceRollStore.subscribe((state) => {
        let changed = false;

        const currentIsFinished =
          state.roll !== null &&
          Object.keys(state.rollValues).length > 0 &&
          Object.values(state.rollValues).every((value) => value !== null);

        if (!currentIsFinished) {
          isRollFinished.current = false;
        }

        if (!state.roll) {
          changed = true;
          prevIds.current = [];
          isRollFinished.current = false;
        } else {
          const ids = getDieFromDice(state.roll).map((die) => die.id);
          if (prevIds.current.length !== ids.length) {
            changed = true;
          } else if (!ids.every((id, index) => id === prevIds.current[index])) {
            changed = true;
          } else if (currentIsFinished && !isRollFinished.current) {
            changed = true;
          }
          prevIds.current = ids;
        }

        if (changed) {
          const throws = state.roll?.hidden ? undefined : state.rollThrows;
          const values = state.roll?.hidden ? undefined : state.rollValues;
          const transforms = state.roll?.hidden
            ? undefined
            : state.rollTransforms;

          OBR.player.setMetadata({
            [getPluginId("roll")]: state.roll,
            [getPluginId("rollThrows")]: throws,
            [getPluginId("rollValues")]: values,
            [getPluginId("rollTransforms")]: transforms,
          });

          if (currentIsFinished && !isRollFinished.current && state.roll && !state.roll.hidden) {
            isRollFinished.current = true;

            const currentRoll = state.roll;
            const groups = extractDiceGroups(currentRoll, state.rollValues);
            const diceTotal = getCombinedDiceValue(currentRoll, state.rollValues as Record<string, number>) ?? 0;
            const bonus = currentRoll.bonus || 0;

            // Broadcast initiative result
            if (pendingInitiativeContext.current) {
              OBR.broadcast.sendMessage("rodeo.owlbear.dice/initiative-result", {
                tokenId: pendingInitiativeContext.current.tokenId,
                total: diceTotal
              }, { destination: "ALL" });
              pendingInitiativeContext.current = null;
            }

            const updateRoomHistory = async () => {
              const playerName = await OBR.player.getName();
              const playerColor = await OBR.player.getColor();
              const historyEntry: RoomRollHistory = {
                id: Math.random().toString(36).substring(2, 9),
                playerName,
                playerColor,
                groups,
                total: diceTotal,
                bonus,
                timestamp: Date.now(),
              };

              const historyKey = getPluginId("rollHistory");
              const metadata = await OBR.room.getMetadata();
              const currentHistory = (metadata[historyKey] as RoomRollHistory[]) || [];

              // Reduce the history limit to prevent 16kB overflow
              const newHistory = [...currentHistory, historyEntry].slice(-3);

              await OBR.room.setMetadata({ [historyKey]: newHistory });
            };
            updateRoomHistory();
            
          }
        }
      }),
    []
  );

  // Listen for external roll commands from character sheets
  useEffect(() => {
    let isHandling = false;
    
    return OBR.player.onChange((player) => {
      const command = player.metadata[getPluginId("external-command")] as any;

      if (command && command.roll && !isHandling) {
        if (command.tokenId && command.roll.label && command.roll.label.includes("先攻")) {
          pendingInitiativeContext.current = { tokenId: command.tokenId };
        } else {
          pendingInitiativeContext.current = null;
        }
        isHandling = true;

        // Clear the command metadata immediately to prevent duplicate triggers
        OBR.player.setMetadata({ [getPluginId("external-command")]: undefined }).then(() => {

          // Clear previous 3D physical dice models from the tray
          useDiceRollStore.setState({
            roll: undefined,
            rollValues: {},
            rollThrows: {},
            rollTransforms: {},
          });

          // Get current dice controls store state
          const state = useDiceControlsStore.getState();

          // Reset dice counts to zero
          const newCounts = { ...state.defaultDiceCounts };

          // Calculate counts for incoming dice
          if (Array.isArray(command.roll.dice)) {
            command.roll.dice.forEach((incomingDie: any) => {
              const targetType = incomingDie.type.toUpperCase();

              const matchedDieId = Object.keys(state.diceById).find(
                (id) => state.diceById[id].type.toUpperCase() === targetType
              );

              if (matchedDieId) {
                newCounts[matchedDieId] = (newCounts[matchedDieId] || 0) + 1;
              }
            });
          }

          // Set new dice counts and bonus into controls store
          useDiceControlsStore.setState({
            diceCounts: newCounts,
            diceBonus: command.roll.bonus || 0,
            diceAdvantage: null,
          });

          // Open the dice extension action UI
          OBR.action.open().catch(() => { });

          isHandling = false;
        });
      }
    });
  }, []);

  return null;
}