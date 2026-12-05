// File: src/plugin/PopoverTray.tsx
import { Environment } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Player } from "@owlbear-rodeo/sdk";
import { useEffect, useMemo, useState, useRef } from "react";
import Box from "@mui/material/Box";
import Slide from "@mui/material/Slide";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Paper from "@mui/material/Paper";

import environment from "../environment.hdr";
import { usePlayerDice } from "./usePlayerDice";
import { PlayerDiceRoll } from "./PlayerDiceRoll";
import { AudioListenerProvider } from "../audio/AudioListenerProvider";
import { Tray } from "../tray/Tray";
import { TraySuspense } from "../tray/TraySuspense";
import { AnimatedPlayerCamera } from "./AnimatedPlayerCamera";
import { CriticalEffectOverlay } from "../controls/CriticalEffectOverlay";
import {
  getCritFailureMeta,
  getCritSuccessMeta,
  usePreferencesStore,
} from "../controls/preferencesStore";
import { Dice } from "../types/Dice";
import { isDie } from "../types/Die";

const POPOVER_DURATION_MS = 40000;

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
    isDie(item) ? { min: 1, max: getDieMaxSides(item.type) } : getDiceRange(item)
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

export function PopoverTray({
  player,
  rollId,
  dismissAllCount,
  isActive,
  onToggle,
}: {
  player: Player;
  rollId?: string;
  dismissAllCount: number;
  isActive: boolean;
  onToggle: (connectionId: string, show: boolean) => void;
  onOpen: (connectionId: string) => void;
}) {
  const {
    diceRoll,
    finalValue,
    finishedRolling,
    finishedRollTransforms,
    criticalStatus,
  } = usePlayerDice(player);

  const theme = useTheme();
  const trayVolume = usePreferencesStore((state) => state.trayVolume);
  const effectIntensity = usePreferencesStore((state) => state.effectIntensity);
  const localEffectTheme = usePreferencesStore((state) => state.effectTheme);

  const hidden = !diceRoll || Boolean(diceRoll.hidden);
  const [timedOut, setTimedOut] = useState(true);
  const [rollingDisplayNum, setRollingDisplayNum] = useState<number | null>(null);

  const onToggleRef = useRef(onToggle);
  useEffect(() => {
    onToggleRef.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    if (rollId) {
      setTimedOut(false);
    }
  }, [rollId]);

  useEffect(() => {
    if (dismissAllCount > 0) {
      setTimedOut(true);
    }
  }, [dismissAllCount]);

  useEffect(() => {
    if (!hidden && finishedRolling && !timedOut) {
      const timeout = setTimeout(() => {
        setTimedOut(true);
      }, POPOVER_DURATION_MS);

      return () => clearTimeout(timeout);
    }
  }, [hidden, finishedRolling, timedOut, rollId]);

  useEffect(() => {
    onToggleRef.current(player.connectionId, !hidden && !timedOut);
  }, [hidden, timedOut, player.connectionId]);

  const shouldShow = !hidden && !timedOut;
  const rollRange = useMemo(
    () => (diceRoll ? getDiceRange(diceRoll) : { min: 1, max: 20 }),
    [diceRoll]
  );

  // Tumble random numbers within the roll's valid range while remote dice are rolling
  useEffect(() => {
    if (!shouldShow || finishedRolling || !diceRoll) {
      setRollingDisplayNum(null);
      return;
    }
    const span = Math.max(1, rollRange.max - rollRange.min + 1);
    setRollingDisplayNum(Math.floor(Math.random() * span) + rollRange.min);
    const interval = window.setInterval(() => {
      setRollingDisplayNum(Math.floor(Math.random() * span) + rollRange.min);
    }, 70);
    return () => window.clearInterval(interval);
  }, [shouldShow, finishedRolling, diceRoll, rollRange.min, rollRange.max]);

  const activeTheme = diceRoll?.critTheme || localEffectTheme;
  const critColor =
    criticalStatus === "SUCCESS"
      ? getCritSuccessMeta(activeTheme).primary
      : criticalStatus === "FAILURE"
      ? getCritFailureMeta(activeTheme).primary
      : undefined;

  const displayOwner = diceRoll?.characterName || player?.name;
  const subtitleText = [displayOwner, diceRoll?.label].filter(Boolean).join("・");

  return (
    <Box
      component="div"
      sx={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "266px",
        height: "314px",
        padding: "8px",
        opacity: isActive ? 1 : 0,
        pointerEvents: isActive && shouldShow ? "auto" : "none",
        zIndex: isActive ? 2 : 1,
        transition: "opacity 150ms ease-in-out",
      }}
    >
      <Slide direction="up" in={shouldShow}>
        <Paper
          elevation={8}
          sx={{
            position: "relative",
            width: "250px",
            minHeight: "298px",
            borderRadius: 2,
            overflow: "hidden",
            border:
              finishedRolling && critColor
                ? `1.5px solid ${critColor}`
                : "1px solid rgba(255,255,255,0.08)",
            backgroundColor:
              theme.palette.mode === "dark"
                ? "rgba(34, 38, 57, 0.85)"
                : "rgba(255, 255, 255, 0.65)",
          }}
        >
          <Box component="div" height="250px" width="250px" position="relative">
            <TraySuspense>
              <Canvas frameloop="demand">
                <AudioListenerProvider volume={trayVolume}>
                  <Environment files={environment} />
                  <Tray />
                  <PlayerDiceRoll player={player} />
                  <AnimatedPlayerCamera
                    rollTransforms={
                      finishedRolling ? finishedRollTransforms : undefined
                    }
                  />
                </AudioListenerProvider>
              </Canvas>
            </TraySuspense>
          </Box>

          <CriticalEffectOverlay
            status={finishedRolling ? criticalStatus : null}
            triggerKey={finishedRolling && rollId ? rollId : ""}
            critTheme={activeTheme}
            intensity={effectIntensity}
            subtitle={subtitleText}
            compactSize
          />

          <Box
            component="div"
            sx={{
              bgcolor: "background.default",
              px: 1.25,
              py: 0.65,
              minHeight: "48px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Typography
              variant="subtitle2"
              color="text.primary"
              textAlign="center"
              fontWeight={700}
              lineHeight={1.25}
              sx={{ maxWidth: "100%", fontVariantNumeric: "tabular-nums" }}
              noWrap
            >
              <span style={{ color: player?.color }}>{displayOwner}</span>
              {finishedRolling ? (
                <span style={{ marginLeft: 6, color: critColor || "inherit", fontWeight: 900 }}>
                  | {finalValue}
                </span>
              ) : rollingDisplayNum !== null ? (
                <span style={{ marginLeft: 6, opacity: 0.55, fontWeight: 700 }}>
                  | {rollingDisplayNum}
                </span>
              ) : null}
              {finishedRolling && criticalStatus === "SUCCESS" && (
                <span style={{ color: critColor, fontWeight: 900, marginLeft: 6 }}>
                  大成功
                </span>
              )}
              {finishedRolling && criticalStatus === "FAILURE" && (
                <span style={{ color: critColor, fontWeight: 900, marginLeft: 6 }}>
                  大失敗
                </span>
              )}
            </Typography>
            {diceRoll?.label && (
              <Typography
                variant="caption"
                color="text.secondary"
                lineHeight={1.15}
                sx={{ maxWidth: "100%", fontSize: "0.7rem" }}
                noWrap
              >
                {diceRoll.label}
              </Typography>
            )}
          </Box>
        </Paper>
      </Slide>
    </Box>
  );
}