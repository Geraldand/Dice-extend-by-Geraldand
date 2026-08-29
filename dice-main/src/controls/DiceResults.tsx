import { useMemo } from "react";

import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Grow from "@mui/material/Grow";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";

import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { DiceRoll } from "../types/DiceRoll";
import { Die, isDie } from "../types/Die";
import { Dice, isDice } from "../types/Dice";
import { DicePreview } from "../previews/DicePreview";

export function DiceResults({
  diceRoll,
  rollValues,
  expanded,
  onExpand,
}: {
  diceRoll: DiceRoll;
  rollValues: Record<string, number>;
  expanded: boolean;
  onExpand: (expand: boolean) => void;
}) {
  const finalValue = useMemo(() => {
    return getCombinedDiceValue(diceRoll, rollValues);
  }, [diceRoll, rollValues]);

  // 獨立計算大成功與大失敗的顏色
  const criticalColor = useMemo(() => {
    let has20 = false;
    let has1 = false;

    // 1. 檢查外層的優劣勢群組
    if (diceRoll.combination === "HIGHEST" || diceRoll.combination === "LOWEST") {
      const topD20s = diceRoll.dice.filter((d): d is Die => isDie(d) && d.type === "D20");
      if (topD20s.length >= 2) {
        const vals = topD20s.map((d) => rollValues[d.id] || 0);
        const finalVal = diceRoll.combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
        if (finalVal === 20) return "#FFD700"; // 金黃色
        if (finalVal === 1) return "#FF3333";  // 鮮紅色
        return "white";
      }
    }

    // 2. 檢查獨立骰子與內層群組
    for (const dieOrDice of diceRoll.dice) {
      if (isDie(dieOrDice)) {
        if (dieOrDice.type === "D20") {
          const val = rollValues[dieOrDice.id];
          if (val === 20) has20 = true;
          if (val === 1) has1 = true;
        }
      } else if (isDice(dieOrDice)) {
        const innerD20s = dieOrDice.dice.filter((d): d is Die => isDie(d) && d.type === "D20");
        if (innerD20s.length > 0) {
          const vals = innerD20s.map((d) => rollValues[d.id] || 0);
          let finalVal = vals[0];
          if (dieOrDice.combination === "HIGHEST") {
            finalVal = Math.max(...vals);
          } else if (dieOrDice.combination === "LOWEST") {
            finalVal = Math.min(...vals);
          } else {
            // 普通加總則全部檢查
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

    if (has20) return "#FFD700"; // 金黃色
    if (has1) return "#FF3333";  // 鮮紅色
    return "white";
  }, [diceRoll, rollValues]);

  return (
    <Stack alignItems="center" maxHeight="calc(100vh - 100px)">
      <Tooltip
        title={expanded ? "隱藏過程" : "顯示過程"}
        disableInteractive
      >
        <Button
          sx={{ pointerEvents: "all", padding: 0.5, minWidth: "40px" }}
          onClick={() => onExpand(!expanded)}
          color="inherit"
        >
          <Typography 
            variant="h4" 
            sx={{ 
              color: criticalColor, 
              fontWeight: criticalColor !== "white" ? "bold" : "normal",
              textShadow: criticalColor !== "white" ? "0px 0px 10px rgba(0,0,0,0.8)" : "none", // 加上陰影讓亮色在深色背景更明顯
              transition: "color 0.3s ease" 
            }}
          >
            {finalValue}
          </Typography>
        </Button>
      </Tooltip>
      <Grow
        in={expanded}
        mountOnEnter
        unmountOnExit
        style={{ transformOrigin: "50% 0 0" }}
      >
        <Stack overflow="auto" sx={{ pointerEvents: "all" }}>
          <DiceResultsExpanded diceRoll={diceRoll} rollValues={rollValues} />
        </Stack>
      </Grow>
    </Stack>
  );
}

function combination(dice: Dice) {
  if (dice.combination === "HIGHEST") {
    return ">";
  } else if (dice.combination === "LOWEST") {
    return "<";
  } else if (dice.combination === "NONE") {
    return ",";
  } else {
    return "+";
  }
}

function sortDice(
  die: Die[],
  rollValues: Record<string, number>,
  combination: "HIGHEST" | "LOWEST" | "SUM" | "NONE" | undefined
) {
  return die.sort((a, b) => {
    const aValue = rollValues[a.id];
    const bValue = rollValues[b.id];
    if (combination === "HIGHEST") {
      return bValue - aValue;
    } else if (combination === "LOWEST") {
      return aValue - bValue;
    } else {
      return 0;
    }
  });
}

function DiceResultsExpanded({
  diceRoll,
  rollValues,
}: {
  diceRoll: DiceRoll;
  rollValues: Record<string, number>;
}) {
  const die = useMemo(
    () =>
      sortDice(diceRoll.dice.filter(isDie), rollValues, diceRoll.combination),
    [diceRoll, rollValues]
  );
  const dice = useMemo(() => diceRoll.dice.filter(isDice), [diceRoll]);

  return (
    <Stack divider={<Divider />} gap={1}>
      <Stack direction="row" flexWrap="wrap" gap={1} justifyContent="center">
        {die.map((d, i) => (
          <Stack direction="row" key={d.id} gap={1}>
            <DicePreview diceStyle={d.style} diceType={d.type} size="small" />
            <Typography lineHeight="28px" color="white">
              {rollValues[d.id]}
            </Typography>
            {i < die.length - 1 && (
              <Typography lineHeight="28px" color="white">
                {combination(diceRoll)}
              </Typography>
            )}
          </Stack>
        ))}
        {die.length > 0 && (
          <>
            <Typography lineHeight="28px" color="white">
              =
            </Typography>
            <Typography lineHeight="28px" color="white">
              {getCombinedDiceValue(
                { dice: die, combination: diceRoll.combination },
                rollValues
              )}
            </Typography>
          </>
        )}
      </Stack>
      {dice.map((d, i) => (
        <DiceResultsExpanded key={i} diceRoll={d} rollValues={rollValues} />
      ))}
      {diceRoll.bonus && (
        <Typography textAlign="center" lineHeight="28px" color="white">
          {diceRoll.bonus > 0 && "+"}
          {diceRoll.bonus}
        </Typography>
      )}
    </Stack>
  );
}