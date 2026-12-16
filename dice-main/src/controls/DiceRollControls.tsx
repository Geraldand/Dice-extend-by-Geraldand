// File: src/controls/DiceRollControls.tsx
import { useEffect, useMemo, useState } from "react";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Fade from "@mui/material/Fade";
import { useTheme, keyframes } from "@mui/material/styles";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";

import CloseIcon from "@mui/icons-material/CloseRounded";
import HiddenIcon from "@mui/icons-material/VisibilityOffRounded";
import RollIcon from "@mui/icons-material/ArrowForwardRounded";
import AddIcon from "@mui/icons-material/AddRounded";
import RemoveIcon from "@mui/icons-material/RemoveRounded";

import { RerollDiceIcon } from "../icons/RerollDiceIcon";

import { GradientOverlay } from "./GradientOverlay";
import { useDiceRollStore } from "../dice/store";
import { DiceResults } from "./DiceResults";
import { Advantage, getDiceToRoll, useDiceControlsStore } from "./store";
import { DiceType } from "../types/DiceType";
import { useDiceHistoryStore } from "./history";
import { Die, isDie } from "../types/Die";
import { Dice } from "../types/Dice";
import { usePreferencesStore } from "./preferencesStore";

const jiggle = keyframes`
0% { transform: translate(0, 0) rotate(0deg); }
25% { transform: translate(2px, 2px) rotate(2deg); }
50% { transform: translate(0, 0) rotate(0deg); }
75% { transform: translate(-2px, 2px) rotate(-2deg); }
100% { transform: translate(0, 0) rotate(0deg); }
`;

function getDieMaxSides(type: string): number {
  switch (type) {
    case "D4": return 4;
    case "D6": return 6;
    case "D8": return 8;
    case "D10": return 10;
    case "D12": return 12;
    case "D20": return 20;
    case "D100": return 100;
    default: return 20;
  }
}

// Compute actual possible min and max total for a roll
function getDiceRange(dice: Dice): { min: number; max: number } {
  const bonus = dice.bonus || 0;
  if (
    dice.dice.length === 2 &&
    (dice.combination === undefined || dice.combination === "SUM") &&
    isDie(dice.dice[0]) &&
    isDie(dice.dice[1]) &&
    dice.dice[0].type === "D100" &&
    dice.dice[1].type === "D10"
  ) {
    return { min: 1 + bonus, max: 100 + bonus };
  }

  const childRanges = dice.dice.map((item) =>
    isDie(item)
      ? { min: 1, max: getDieMaxSides(item.type) }
      : getDiceRange(item)
  );

  if (childRanges.length === 0) return { min: bonus, max: bonus };

  if (dice.combination === "HIGHEST" || dice.combination === "LOWEST") {
    return {
      min: Math.min(...childRanges.map((r) => r.min)) + bonus,
      max: Math.max(...childRanges.map((r) => r.max)) + bonus,
    };
  }

  return {
    min: childRanges.reduce((acc, r) => acc + r.min, 0) + bonus,
    max: childRanges.reduce((acc, r) => acc + r.max, 0) + bonus,
  };
}

export function DiceRollControls() {
  const defaultDiceCounts = useDiceControlsStore(
    (state) => state.defaultDiceCounts
  );

  const counts = useDiceControlsStore((state) => state.diceCounts);
  const bonus = useDiceControlsStore((state) => state.diceBonus);
  const advantage = useDiceControlsStore((state) => state.diceAdvantage);
  const isDefault = useMemo(
    () =>
      Object.entries(defaultDiceCounts).every(
        ([type, count]) => counts[type as DiceType] === count
      ) &&
      advantage === null &&
      bonus === 0,
    [counts, defaultDiceCounts, advantage, bonus]
  );

  const roll = useDiceRollStore((state) => state.roll);
  const rollValues = useDiceRollStore((state) => state.rollValues);
  const finishedRolling = useMemo(() => {
    const values = Object.values(rollValues);
    if (values.length === 0) {
      return false;
    } else {
      return values.every((value) => value !== null);
    }
  }, [rollValues]);

  const isActivelyRolling = Boolean(
    roll && !finishedRolling && Object.keys(rollValues).length > 0
  );

  if (!isDefault) {
    return (
      <Fade in>
        <span>
          <DicePickedControls />
        </span>
      </Fade>
    );
  } else if (finishedRolling) {
    return (
      <Fade in>
        <span>
          <FinishedRollControls />
        </span>
      </Fade>
    );
  } else if (isActivelyRolling && roll) {
    return <RollingNumberControls roll={roll} />;
  } else {
    return null;
  }
}

// Display rapid random numbers within the roll's possible range while dice are tumbling
function RollingNumberControls({ roll }: { roll: Dice & { label?: string; characterName?: string } }) {
  const range = useMemo(() => getDiceRange(roll), [roll]);
  const [displayNum, setDisplayNum] = useState<number>(() =>
    Math.floor(Math.random() * (range.max - range.min + 1)) + range.min
  );

  useEffect(() => {
    const span = Math.max(1, range.max - range.min + 1);
    const interval = window.setInterval(() => {
      setDisplayNum(Math.floor(Math.random() * span) + range.min);
    }, 65);
    return () => window.clearInterval(interval);
  }, [range.min, range.max]);

  return (
    <>
      <GradientOverlay top />
      <Stack
        sx={{
          position: "absolute",
          top: 0,
          left: "50%",
          transform: "translateX(-50%)",
          pointerEvents: "none",
          padding: 3,
          alignItems: "center",
        }}
        component="div"
      >
        {(roll.label || roll.characterName) && (
          <Typography
            variant="caption"
            sx={{
              px: 1,
              mb: 0.25,
              color: "rgba(255, 255, 255, 0.72)",
              fontWeight: 700,
              maxWidth: "170px",
            }}
            noWrap
          >
            {roll.characterName ? `${roll.characterName}・` : ""}
            {roll.label}
          </Typography>
        )}
        <Typography
          variant="h4"
          sx={{
            color: "rgba(255, 255, 255, 0.78)",
            fontWeight: "normal",
            lineHeight: "48px",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {displayNum}
        </Typography>
      </Stack>
    </>
  );
}

function DicePickedControls() {
  const startRoll = useDiceRollStore((state) => state.startRoll);

  const defaultDiceCounts = useDiceControlsStore(
    (state) => state.defaultDiceCounts
  );
  const diceById = useDiceControlsStore((state) => state.diceById);
  const counts = useDiceControlsStore((state) => state.diceCounts);
  const hidden = useDiceControlsStore((state) => state.diceHidden);
  const bonus = useDiceControlsStore((state) => state.diceBonus);
  const setBonus = useDiceControlsStore((state) => state.setDiceBonus);
  const advantage = useDiceControlsStore((state) => state.diceAdvantage);
  const setAdvantage = useDiceControlsStore((state) => state.setDiceAdvantage);
  const diceLabel = useDiceControlsStore((state) => state.diceLabel);
  const diceCharacterName = useDiceControlsStore((state) => state.diceCharacterName);
  const diceTokenId = useDiceControlsStore((state) => state.diceTokenId);
  const diceRollType = useDiceControlsStore((state) => state.diceRollType);
  const diceBaseBonus = useDiceControlsStore((state) => state.diceBaseBonus);
  const diceAdvCancelled = useDiceControlsStore((state) => state.diceAdvCancelled);
  const diceModifiers = useDiceControlsStore((state) => state.diceModifiers);
  const disabledModifierIds = useDiceControlsStore((state) => state.disabledModifierIds);
  const toggleModifier = useDiceControlsStore((state) => state.toggleModifier);
  const clearExternalContext = useDiceControlsStore((state) => state.clearExternalContext);
  const setRollMeta = useDiceControlsStore((state) => state.setRollMeta);
  const resetDiceCounts = useDiceControlsStore(
    (state) => state.resetDiceCounts
  );

  const pushRecentRoll = useDiceHistoryStore((state) => state.pushRecentRoll);
  const enabledModifiers = useMemo(
    () => diceModifiers.filter((m) => !disabledModifierIds.includes(m.id)),
    [diceModifiers, disabledModifierIds]
  );

  function handleRoll() {
    if (hasDice && rollPressTime) {
      const dice = getDiceToRoll(counts, advantage, diceById, enabledModifiers);
      const activeTimeSeconds = (performance.now() - rollPressTime) / 1000;
      const speedMultiplier = Math.max(1, Math.min(10, activeTimeSeconds * 2));
      const prefs = usePreferencesStore.getState();

      startRoll(
        {
          dice,
          bonus,
          baseBonus: enabledModifiers.length > 0 ? diceBaseBonus : undefined,
          modifiers: enabledModifiers.length > 0 ? enabledModifiers : undefined,
          hidden,
          label: diceLabel || undefined,
          characterName: diceCharacterName || undefined,
          tokenId: diceTokenId || undefined,
          rollType: diceRollType || undefined,
          critTheme: prefs.effectTheme,
          fumbleTheme: prefs.fumbleTheme,
        },
        speedMultiplier
      );

      const rolledDiceById: Record<string, Die> = {};
      for (const id of Object.keys(counts)) {
        if (!(id in rolledDiceById)) {
          rolledDiceById[id] = diceById[id];
        }
      }
      pushRecentRoll({
        advantage,
        counts,
        bonus,
        diceById: rolledDiceById,
        label: diceLabel || undefined,
      });

      handleReset();
    }
    setRollPressTime(null);
  }

  function handleReset() {
    resetDiceCounts();
    setBonus(0);
    setAdvantage(null);
    setRollMeta("", "", "", "");
    clearExternalContext();
  }

  function handleCycleAdvantage(e: React.MouseEvent) {
    e.stopPropagation();
    const next: Advantage =
      advantage === null
        ? "ADVANTAGE"
        : advantage === "ADVANTAGE"
        ? "DISADVANTAGE"
        : null;
    setAdvantage(next);
  }

  const rollPressTime = useDiceControlsStore(
    (state) => state.diceRollPressTime
  );
  const setRollPressTime = useDiceControlsStore(
    (state) => state.setDiceRollPressTime
  );

  function handlePointerDown() {
    setRollPressTime(performance.now());
  }

  useEffect(() => {
    if (rollPressTime) {
      const handlePointerUp = () => {
        setRollPressTime(null);
      };
      window.addEventListener("pointerup", handlePointerUp);
      return () => {
        window.removeEventListener("pointerup", handlePointerUp);
      };
    }
  }, [rollPressTime, setRollPressTime]);

  const hasDice = useMemo(
    () =>
      !Object.entries(defaultDiceCounts).every(
        ([type, count]) => counts[type as DiceType] === count
      ),
    [counts, defaultDiceCounts]
  );

  const theme = useTheme();
  const stopBubble = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <>
      <ButtonBase
        sx={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: "100%",
          cursor: hasDice ? "pointer" : "default",
          backgroundColor: "rgba(0, 0, 0, 0.25)",
          ":focus": {
            outline: 0,
          },
          ":hover #dice-roll-button": hasDice
            ? {
                color: theme.palette.primary.contrastText,
                width: "100px",
                "& span": {
                  transform: "translateX(0)",
                },
                backgroundColor: theme.palette.primary.main,
              }
            : {},
          ":active #dice-roll-button": hasDice
            ? {
                backgroundColor: theme.palette.primary.dark,
              }
            : {},
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handleRoll}
        aria-label="ROLL"
        disabled={!hasDice}
      >
        <Box
          component="div"
          sx={{
            ":active": {
              animation: `${jiggle} 0.3s infinite`,
            },
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        >
          <Button
            sx={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              color: hasDice ? "transparent" : "transparent !important",
              "& span": {
                transform: "translate(-23px)",
                color: theme.palette.primary.contrastText,
                transition: theme.transitions.create("transform"),
              },
              transition: theme.transitions.create([
                "width",
                "color",
                "background-color",
              ]),
              minWidth: 0,
              width: "36px",
              overflow: "hidden",
              borderRadius: "20px",
              whiteSpace: "nowrap",
              fontWeight: 700,
            }}
            endIcon={<RollIcon />}
            variant="contained"
            disabled={!hasDice}
            id="dice-roll-button"
            // @ts-ignore
            component="div"
          >
            ROLL
          </Button>
        </Box>
      </ButtonBase>

      <GradientOverlay top />

      {/* Centered Clear Icon + Left Advantage Toggle + Right Bonus Stepper */}
      <Box
        component="div"
        onPointerDown={stopBubble}
        onPointerUp={stopBubble}
        onClick={stopBubble}
        sx={{
          position: "absolute",
          top: 12,
          left: 0,
          right: 0,
          height: "40px",
          zIndex: 10,
          pointerEvents: "none",
        }}
      >
        {/* Left: Distinct Advantage (Emerald) / Disadvantage (Rose) Switcher */}
        <Tooltip title="點擊切換一般、優勢或劣勢" disableInteractive>
          <Button
            size="small"
            onClick={handleCycleAdvantage}
            sx={{
              position: "absolute",
              left: 12,
              top: "50%",
              transform: "translateY(-50%)",
              pointerEvents: "all",
              minWidth: "48px",
              px: 1.1,
              height: "30px",
              borderRadius: "9999px",
              fontSize: "0.82rem",
              fontWeight: advantage ? 900 : 600,
              bgcolor:
                advantage === "ADVANTAGE"
                  ? "rgba(16, 185, 129, 0.24)"
                  : advantage === "DISADVANTAGE"
                  ? "rgba(244, 63, 94, 0.24)"
                  : "transparent",
              color:
                advantage === "ADVANTAGE"
                  ? "#34d399"
                  : advantage === "DISADVANTAGE"
                  ? "#fb7185"
                  : "rgba(255, 255, 255, 0.62)",
              border:
                advantage === "ADVANTAGE"
                  ? "1px solid rgba(52, 211, 153, 0.65)"
                  : advantage === "DISADVANTAGE"
                  ? "1px solid rgba(251, 113, 133, 0.65)"
                  : "1px solid transparent",
              "&:hover": {
                bgcolor:
                  advantage === "ADVANTAGE"
                    ? "rgba(16, 185, 129, 0.36)"
                    : advantage === "DISADVANTAGE"
                    ? "rgba(244, 63, 94, 0.36)"
                    : "rgba(255, 255, 255, 0.1)",
                color:
                  advantage === "ADVANTAGE"
                    ? "#6ee7b7"
                    : advantage === "DISADVANTAGE"
                    ? "#fda4af"
                    : "white",
              },
            }}
          >
            {advantage === "ADVANTAGE"
              ? "優勢"
              : advantage === "DISADVANTAGE"
              ? "劣勢"
              : "一般"}
          </Button>
        </Tooltip>

        {/* Dead-center: Clear Icon */}
        <Tooltip title="清除" disableInteractive>
          <IconButton
            onClick={handleReset}
            sx={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              pointerEvents: "all",
              color: "white",
              "&:hover": { bgcolor: "rgba(255, 255, 255, 0.12)" },
            }}
          >
            <CloseIcon />
          </IconButton>
        </Tooltip>

        {/* Right: Clean inline bonus stepper */}
        <Stack
          direction="row"
          alignItems="center"
          sx={{
            position: "absolute",
            right: 8,
            top: "50%",
            transform: "translateY(-50%)",
            pointerEvents: "all",
          }}
        >
          <IconButton
            size="small"
            onClick={() => setBonus(bonus - 1)}
            sx={{
              p: 0.35,
              color: "rgba(255, 255, 255, 0.68)",
              "&:hover": { color: "white", bgcolor: "rgba(255, 255, 255, 0.1)" },
            }}
          >
            <RemoveIcon sx={{ fontSize: 15 }} />
          </IconButton>
          <Typography
            variant="h6"
            sx={{
              minWidth: "26px",
              textAlign: "center",
              lineHeight: "32px",
              fontSize: "0.95rem",
              fontWeight: bonus !== 0 ? 700 : 400,
              color: bonus !== 0 ? "white" : "rgba(255, 255, 255, 0.62)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {bonus > 0 ? `+${bonus}` : bonus}
          </Typography>
          <IconButton
            size="small"
            onClick={() => setBonus(bonus + 1)}
            sx={{
              p: 0.35,
              color: "rgba(255, 255, 255, 0.68)",
              "&:hover": { color: "white", bgcolor: "rgba(255, 255, 255, 0.1)" },
            }}
          >
            <AddIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </Stack>
      </Box>

      {(diceLabel || diceCharacterName || diceModifiers.length > 0 || diceAdvCancelled) && (
        <Stack
          alignItems="center"
          gap={0.5}
          onPointerDown={stopBubble}
          onPointerUp={stopBubble}
          onClick={stopBubble}
          sx={{
            position: "absolute",
            top: 52,
            left: 8,
            right: 8,
            pointerEvents: "none",
            zIndex: 10,
          }}
        >
          {(diceLabel || diceCharacterName) && (
            <Typography
              variant="caption"
              sx={{
                px: 1.25,
                py: 0.15,
                borderRadius: "9999px",
                bgcolor: "rgba(34, 38, 57, 0.78)",
                color: "rgba(255, 255, 255, 0.92)",
                fontWeight: 700,
                maxWidth: "210px",
              }}
              noWrap
            >
              {diceCharacterName ? `${diceCharacterName}・` : ""}
              {diceLabel}
            </Typography>
          )}
          {(diceModifiers.length > 0 || diceAdvCancelled) && (
            <Stack
              direction="row"
              flexWrap="wrap"
              justifyContent="center"
              gap={0.4}
              sx={{ pointerEvents: "all", maxWidth: "100%" }}
            >
              {diceAdvCancelled && (
                <Typography
                  variant="caption"
                  sx={{
                    px: 0.75,
                    py: 0.1,
                    borderRadius: "9999px",
                    fontSize: "0.66rem",
                    fontWeight: 800,
                    bgcolor: "rgba(156, 129, 216, 0.28)",
                    color: "#d8b4fe",
                    border: "1px solid rgba(187, 153, 255, 0.45)",
                  }}
                >
                  優劣抵銷
                </Typography>
              )}
              {diceModifiers.map((mod) => {
                const disabled = disabledModifierIds.includes(mod.id);
                const effectText =
                  mod.kind === "FLAT_BONUS"
                    ? `${(mod.value || 0) >= 0 ? "+" : ""}${mod.value || 0}`
                    : mod.kind === "BONUS_DICE" && mod.dice
                    ? `${mod.dice.sign === -1 ? "-" : "+"}${mod.dice.count}${mod.dice.type.toLowerCase()}`
                    : mod.kind === "ADVANTAGE"
                    ? "優勢"
                    : "劣勢";
                const isPenalty =
                  mod.kind === "DISADVANTAGE" ||
                  (mod.kind === "FLAT_BONUS" && (mod.value || 0) < 0) ||
                  (mod.kind === "BONUS_DICE" && mod.dice?.sign === -1);
                return (
                  <Tooltip
                    key={mod.id}
                    title={`${disabled ? "點擊重新套用" : "點擊暫時停用"}：${mod.source} ${effectText}${
                      mod.remainingLabel ? `（${mod.remainingLabel}）` : ""
                    }`}
                    disableInteractive
                  >
                    <ButtonBase
                      onClick={(e: React.MouseEvent) => {
                        e.stopPropagation();
                        toggleModifier(mod.id);
                      }}
                      sx={{
                        px: 0.8,
                        py: 0.15,
                        borderRadius: "9999px",
                        fontSize: "0.66rem",
                        fontWeight: 800,
                        opacity: disabled ? 0.42 : 1,
                        textDecoration: disabled ? "line-through" : "none",
                        bgcolor: isPenalty
                          ? "rgba(244, 63, 94, 0.25)"
                          : "rgba(156, 129, 216, 0.28)",
                        color: isPenalty ? "#fda4af" : "#e9d5ff",
                        border: isPenalty
                          ? "1px solid rgba(251, 113, 133, 0.55)"
                          : "1px solid rgba(187, 153, 255, 0.55)",
                      }}
                    >
                      {mod.source} {effectText}
                    </ButtonBase>
                  </Tooltip>
                );
              })}
            </Stack>
          )}
        </Stack>
      )}
    </>
  );
}

function FinishedRollControls() {
  const roll = useDiceRollStore((state) => state.roll);
  const clearRoll = useDiceRollStore((state) => state.clearRoll);
  const reroll = useDiceRollStore((state) => state.reroll);

  const rollValues = useDiceRollStore((state) => state.rollValues);
  const finishedRollValues = useMemo(() => {
    const values: Record<string, number> = {};
    for (const [id, value] of Object.entries(rollValues)) {
      if (value !== null) {
        values[id] = value;
      }
    }
    return values;
  }, [rollValues]);

  const [resultsExpanded, setResultsExpanded] = useState(false);

  return (
    <>
      <GradientOverlay top height={resultsExpanded ? 500 : undefined} />
      <Box
        sx={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          pointerEvents: "none",
          padding: 3,
        }}
        component="div"
      >
        <Stack
          direction="row"
          justifyContent="space-between"
          width="100%"
          alignItems="start"
        >
          <Tooltip title="重擲" sx={{ pointerEvents: "all" }}>
            <IconButton
              onClick={() => reroll()}
              sx={{ pointerEvents: "all", color: "white" }}
            >
              <RerollDiceIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="清除" sx={{ pointerEvents: "all" }}>
            <IconButton
              onClick={() => clearRoll()}
              sx={{ pointerEvents: "all", color: "white" }}
            >
              <CloseIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>
      <Stack
        sx={{
          position: "absolute",
          top: 0,
          left: "50%",
          transform: "translateX(-50%)",
          pointerEvents: "none",
          padding: 3,
          alignItems: "center",
        }}
        component="div"
      >
        {roll && (roll.label || roll.characterName) && (
          <Typography
            variant="caption"
            sx={{
              px: 1,
              mb: 0.25,
              color: "rgba(255, 255, 255, 0.82)",
              fontWeight: 700,
              maxWidth: "170px",
            }}
            noWrap
          >
            {roll.characterName ? `${roll.characterName}・` : ""}
            {roll.label}
          </Typography>
        )}
        {roll && (
          <DiceResults
            diceRoll={roll}
            rollValues={finishedRollValues}
            expanded={resultsExpanded}
            onExpand={setResultsExpanded}
          />
        )}
        {roll?.hidden && (
          <Tooltip title="暗骰" sx={{ pointerEvents: "all" }}>
            <HiddenIcon htmlColor="white" />
          </Tooltip>
        )}
      </Stack>
    </>
  );
}