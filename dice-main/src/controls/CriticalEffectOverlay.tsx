// File: src/controls/CriticalEffectOverlay.tsx
import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import {
  CriticalEffectTheme,
  DiceRoll,
  FumbleEffectTheme,
} from "../types/DiceRoll";
import { Die, isDie } from "../types/Die";
import { isDice } from "../types/Dice";
import {
  EffectIntensity,
  getPairedEffectTheme,
  SoundPackId,
  usePreferencesStore,
} from "./preferencesStore";

const softBloom = keyframes`
  0% { opacity: 0; transform: scale(0.35); }
  18% { opacity: 0.92; transform: scale(1); }
  55% { opacity: 0.58; transform: scale(1.18); }
  100% { opacity: 0; transform: scale(1.38); }
`;

const mistRipple = keyframes`
  0% { opacity: 0.8; transform: translate(-50%, -50%) scale(0.18); }
  65% { opacity: 0.28; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.65); }
`;

const lingerBorder = keyframes`
  0% { opacity: 0; }
  15% { opacity: 0.9; }
  65% { opacity: 0.52; }
  100% { opacity: 0; }
`;

const bannerFade = keyframes`
  0% { transform: translate(-50%, 6px) scale(0.88); opacity: 0; }
  16% { transform: translate(-50%, 0) scale(1); opacity: 1; }
  80% { transform: translate(-50%, 0) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -4px) scale(0.98); opacity: 0; }
`;

function resolveSoundFilePath(
  status: "SUCCESS" | "FAILURE",
  themeId?: CriticalEffectTheme | FumbleEffectTheme,
  soundPackOverride?: SoundPackId,
  isSpecial = false
): string {
  const isSuccess = status === "SUCCESS";
  if (isSpecial) {
    return isSuccess ? "/specialsuccess.mp3" : "/specialfailure.mp3";
  }

  const chosenPack =
    soundPackOverride || usePreferencesStore.getState().soundPack || "auto";

  const index =
    chosenPack === "auto"
      ? getPairedEffectTheme(themeId).soundIndex
      : chosenPack;

  if (index === "1") {
    return isSuccess ? "/success.mp3" : "/failure.mp3";
  }
  return isSuccess ? `/success${index}.mp3` : `/failure${index}.mp3`;
}

export function playCriticalSound(
  status: "SUCCESS" | "FAILURE",
  volume = 0.45,
  themeId?: CriticalEffectTheme | FumbleEffectTheme,
  options?: { soundPack?: SoundPackId; isSpecial?: boolean }
) {
  if (volume <= 0.01) return;
  const primaryPath = resolveSoundFilePath(
    status,
    themeId,
    options?.soundPack,
    Boolean(options?.isSpecial)
  );
  const clampedVol = Math.max(0.02, Math.min(1, volume));

  try {
    const audio = new Audio(primaryPath);
    audio.volume = clampedVol;
    audio.play().catch(() => {
      // Fall back to default success.mp3 / failure.mp3 if custom track fails
      const fallbackPath = status === "SUCCESS" ? "/success.mp3" : "/failure.mp3";
      if (fallbackPath !== primaryPath) {
        const fb = new Audio(fallbackPath);
        fb.volume = clampedVol;
        fb.play().catch(() => {});
      }
    });
  } catch {
    // Ignore blocked audio playback
  }
}

// Deterministic 5% easter egg roll based on unique die IDs so all players hear the same result
export function isSpecialEasterEggRoll(
  diceRoll: DiceRoll | null | undefined
): boolean {
  if (!diceRoll) return false;
  const ids: string[] = [];
  const collect = (list: any[]) => {
    for (const item of list) {
      if (isDie(item)) ids.push(item.id);
      else if (isDice(item)) collect(item.dice);
    }
  };
  collect(diceRoll.dice);
  if (ids.length === 0) return false;

  const seed = ids.sort().join("|");
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296 < 0.05;
}

export function evaluateCriticalFromDiceRoll(
  diceRoll: DiceRoll | null | undefined,
  rollValues: Record<string, number | null> | undefined
): "SUCCESS" | "FAILURE" | null {
  if (!diceRoll || !rollValues) return null;
  const entries = Object.values(rollValues);
  if (entries.length === 0 || entries.some((v) => v === null)) return null;

  let has20 = false;
  let has1 = false;

  if (diceRoll.combination === "HIGHEST" || diceRoll.combination === "LOWEST") {
    const topD20s = diceRoll.dice.filter((d): d is Die => isDie(d) && d.type === "D20");
    if (topD20s.length >= 2) {
      const vals = topD20s.map((d) => rollValues[d.id] || 0);
      const finalVal =
        diceRoll.combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
      if (finalVal === 20) return "SUCCESS";
      if (finalVal === 1) return "FAILURE";
      return null;
    }
  }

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
        if (dieOrDice.combination === "HIGHEST") {
          const v = Math.max(...vals);
          if (v === 20) has20 = true;
          if (v === 1) has1 = true;
        } else if (dieOrDice.combination === "LOWEST") {
          const v = Math.min(...vals);
          if (v === 20) has20 = true;
          if (v === 1) has1 = true;
        } else {
          vals.forEach((v) => {
            if (v === 20) has20 = true;
            if (v === 1) has1 = true;
          });
        }
      }
    }
  }

  if (has20) return "SUCCESS";
  if (has1) return "FAILURE";
  return null;
}

export function CriticalEffectOverlay({
  status,
  triggerKey,
  critTheme = "radiant",
  fumbleTheme,
  intensity = "dramatic",
  subtitle,
  compactSize = false,
}: {
  status: "SUCCESS" | "FAILURE" | null;
  triggerKey: string | number;
  critTheme?: CriticalEffectTheme;
  fumbleTheme?: FumbleEffectTheme;
  intensity?: EffectIntensity;
  subtitle?: string;
  compactSize?: boolean;
}) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!status || !triggerKey || intensity === "off") {
      setActive(false);
      return;
    }
    setActive(true);
    const duration = intensity === "compact" ? 2200 : 3200;
    const timer = window.setTimeout(() => setActive(false), duration);
    return () => window.clearTimeout(timer);
  }, [status, triggerKey, intensity]);

  const tone = useMemo(() => {
    if (!status) return null;
    const pair = getPairedEffectTheme(critTheme || fumbleTheme);
    return status === "SUCCESS" ? pair.success : pair.failure;
  }, [status, critTheme, fumbleTheme]);

  if (!active || !status || !tone || intensity === "off") return null;

  const isSuccess = status === "SUCCESS";
  const isDramatic = intensity === "dramatic";

  return (
    <Box
      key={`${status}-${triggerKey}`}
      component="div"
      sx={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        zIndex: 25,
        borderRadius: "inherit",
      }}
    >
      {/* Lingering outer edge glow */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          inset: 0,
          borderRadius: "inherit",
          boxShadow: isDramatic
            ? `inset 0 0 36px ${tone.glow}, inset 0 0 12px ${tone.primary}`
            : `inset 0 0 18px ${tone.glow}`,
          border: `1.5px solid ${tone.primary}`,
          animation: `${lingerBorder} ${isDramatic ? "3.1s" : "2.1s"} ease-out forwards`,
        }}
      />

      {/* Soft radial diffusion from center with lingering afterglow */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          inset: "-18%",
          background: isSuccess
            ? `radial-gradient(circle at 50% 48%, ${tone.glow} 0%, ${tone.primary}33 36%, transparent 72%)`
            : `radial-gradient(circle at 50% 48%, ${tone.glow} 0%, ${tone.primary}2b 42%, transparent 76%)`,
          animation: `${softBloom} ${isDramatic ? "3.1s" : "2.1s"} cubic-bezier(0.22, 1, 0.36, 1) forwards`,
        }}
      />

      {isDramatic && (
        <Box
          component="div"
          sx={{
            position: "absolute",
            left: "50%",
            top: "48%",
            width: compactSize ? 190 : 280,
            height: compactSize ? 190 : 280,
            borderRadius: "50%",
            border: `2px solid ${tone.primary}`,
            filter: "blur(3px)",
            animation: `${mistRipple} 1.85s cubic-bezier(0.16, 1, 0.3, 1) forwards`,
          }}
        />
      )}

      {/* Minimal proclamation badge */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          left: "50%",
          bottom: compactSize ? 40 : 24,
          px: compactSize ? 1.8 : 2.4,
          py: compactSize ? 0.45 : 0.6,
          borderRadius: "9999px",
          background: "rgba(18, 22, 34, 0.82)",
          border: `1px solid ${tone.primary}cc`,
          boxShadow: `0 0 18px ${tone.glow}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          maxWidth: "86%",
          animation: `${bannerFade} ${isDramatic ? "3.1s" : "2.1s"} ease-out forwards`,
        }}
      >
        <Typography
          sx={{
            fontSize: compactSize ? "0.84rem" : "0.95rem",
            fontWeight: 900,
            letterSpacing: "0.14em",
            color: tone.primary,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
          }}
        >
          {isSuccess ? "大成功" : "大失敗"}
        </Typography>
        {subtitle && (
          <Typography
            sx={{
              fontSize: "0.66rem",
              fontWeight: 600,
              color: "rgba(241, 245, 249, 0.85)",
              lineHeight: 1.2,
              mt: 0.15,
              maxWidth: compactSize ? 175 : 220,
            }}
            noWrap
          >
            {subtitle}
          </Typography>
        )}
      </Box>
    </Box>
  );
}