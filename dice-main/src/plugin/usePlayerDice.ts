import { Player } from "@owlbear-rodeo/sdk";
import { useEffect, useMemo, useRef } from "react";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { DiceRoll } from "../types/DiceRoll";
import { DiceThrow } from "../types/DiceThrow";
import { DiceTransform } from "../types/DiceTransform";
import { getPluginId } from "./getPluginId";
import { Die, isDie } from "../types/Die"; // 這裡補上了 Die
import { isDice } from "../types/Dice";

export function usePlayerDice(player?: Player) {
  const diceRoll = useMemo(() => {
    return player?.metadata[getPluginId("roll")] as DiceRoll | undefined;
  }, [player]);

  const rollThrows = useMemo(() => {
    return player?.metadata[getPluginId("rollThrows")] as
      | Record<string, DiceThrow>
      | undefined;
  }, [player]);

  const rollValues = useMemo(() => {
    return player?.metadata[getPluginId("rollValues")] as
      | Record<string, number | null>
      | undefined;
  }, [player]);

  const rollTransforms = useMemo(() => {
    return player?.metadata[getPluginId("rollTransforms")] as
      | Record<string, DiceTransform | null>
      | undefined;
  }, [player]);

  const finishedRollTransforms = useMemo(() => {
    if (!rollTransforms) {
      return undefined;
    }
    const values: Record<string, DiceTransform> = {};
    for (const [id, value] of Object.entries(rollTransforms)) {
      if (value !== null) {
        values[id] = value;
      }
    }
    return values;
  }, [rollTransforms]);

  const transformsRef = useRef<Record<string, DiceTransform | null> | null>(
    null
  );
  useEffect(() => {
    transformsRef.current = rollTransforms || null;
  }, [rollTransforms]);

  const finishedRollValues = useMemo(() => {
    if (!rollValues) {
      return undefined;
    }
    const values: Record<string, number> = {};
    for (const [id, value] of Object.entries(rollValues)) {
      if (value !== null) {
        values[id] = value;
      }
    }
    return values;
  }, [rollValues]);

  const finalValue = useMemo(() => {
    if (diceRoll && finishedRollValues) {
      return getCombinedDiceValue(diceRoll, finishedRollValues);
    } else {
      return null;
    }
  }, [diceRoll, finishedRollValues]);

  const finishedRolling = useMemo(() => {
    if (!rollValues) {
      return false;
    }
    const values = Object.values(rollValues);
    if (values.length === 0) {
      return false;
    } else {
      return values.every((value) => value !== null);
    }
  }, [rollValues]);

  // Determine Critical Success or Failure based on retained D20 values
  const criticalStatus = useMemo<"SUCCESS" | "FAILURE" | null>(() => {
    if (!diceRoll || !finishedRollValues || !finishedRolling) return null;

    let has20 = false;
    let has1 = false;

    // 1. Check top-level advantage/disadvantage grouping
    if (diceRoll.combination === "HIGHEST" || diceRoll.combination === "LOWEST") {
      const topD20s = diceRoll.dice.filter((d): d is Die => isDie(d) && d.type === "D20");
      if (topD20s.length >= 2) {
        const vals = topD20s.map((d) => finishedRollValues[d.id] || 0);
        const finalVal = diceRoll.combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
        if (finalVal === 20) return "SUCCESS";
        if (finalVal === 1) return "FAILURE";
        return null;
      }
    }

    // 2. Check individual dice and inner nested groups
    for (const dieOrDice of diceRoll.dice) {
      if (isDie(dieOrDice)) {
        if (dieOrDice.type === "D20") {
          const val = finishedRollValues[dieOrDice.id];
          if (val === 20) has20 = true;
          if (val === 1) has1 = true;
        }
      } else if (isDice(dieOrDice)) {
        const innerD20s = dieOrDice.dice.filter((d): d is Die => isDie(d) && d.type === "D20");
        if (innerD20s.length > 0) {
          const vals = innerD20s.map((d) => finishedRollValues[d.id] || 0);
          let finalVal = vals[0];
          if (dieOrDice.combination === "HIGHEST") {
            finalVal = Math.max(...vals);
          } else if (dieOrDice.combination === "LOWEST") {
            finalVal = Math.min(...vals);
          } else {
            // Normal SUM - evaluate all
            vals.forEach((v) => {
              if (v === 20) has20 = true;
              if (v === 1) has1 = true;
            });
            continue;
          }

          if (finalVal === 20) has20 = true;
          if (finalVal === 1) has1 = true;
        }
      }
    }

    if (has20) return "SUCCESS";
    if (has1) return "FAILURE";
    return null;
  }, [diceRoll, finishedRollValues, finishedRolling]);

  return {
    diceRoll,
    rollThrows,
    rollValues,
    rollTransforms,
    transformsRef,
    finishedRollTransforms,
    finalValue,
    finishedRollValues,
    finishedRolling,
    criticalStatus, // Export new status
  };
}