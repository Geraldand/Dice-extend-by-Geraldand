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
  getCritFailureMeta,
  getCritSuccessMeta,
} from "./preferencesStore";

const spinSlow = keyframes`
  0% { transform: translate(-50%, -50%) rotate(0deg) scale(0.75); opacity: 0; }
  18% { opacity: 0.95; }
  80% { opacity: 0.7; }
  100% { transform: translate(-50%, -50%) rotate(140deg) scale(1.2); opacity: 0; }
`;

const ringBurst = keyframes`
  0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0.95; }
  70% { opacity: 0.55; }
  100% { transform: translate(-50%, -50%) scale(1.65); opacity: 0; }
`;

const flashFade = keyframes`
  0% { opacity: 0; }
  12% { opacity: 0.78; }
  45% { opacity: 0.25; }
  100% { opacity: 0; }
`;

const screenShake = keyframes`
  0%, 100% { transform: translate3d(0, 0, 0); }
  10% { transform: translate3d(-5px, -3px, 0); }
  20% { transform: translate3d(5px, 3px, 0); }
  30% { transform: translate3d(-4px, 3px, 0); }
  40% { transform: translate3d(4px, -2px, 0); }
  55% { transform: translate3d(-2px, 1px, 0); }
  70% { transform: translate3d(2px, -1px, 0); }
`;

const sparkRise = keyframes`
  0% { transform: translate3d(0, 18px, 0) scale(0.4); opacity: 0; }
  25% { opacity: 1; }
  100% { transform: translate3d(var(--dx), var(--dy), 0) scale(1.15); opacity: 0; }
`;

const bannerPop = keyframes`
  0% { transform: translate(-50%, 10px) scale(0.7); opacity: 0; }
  16% { transform: translate(-50%, 0) scale(1.06); opacity: 1; }
  26% { transform: translate(-50%, 0) scale(1); opacity: 1; }
  84% { transform: translate(-50%, 0) scale(1); opacity: 1; }
  100% { transform: translate(-50%, -8px) scale(0.96); opacity: 0; }
`;

const crackAppear = keyframes`
  0% { opacity: 0; transform: scale(1.12); }
  15% { opacity: 0.95; transform: scale(1); }
  75% { opacity: 0.75; }
  100% { opacity: 0; transform: scale(0.98); }
`;

const boltFlicker = keyframes`
  0%, 100% { opacity: 0; }
  12%, 22% { opacity: 1; }
  28% { opacity: 0.15; }
  36%, 46% { opacity: 0.95; }
  65% { opacity: 0.25; }
`;

const PARTICLES = [
  { left: "14%", top: "76%", dx: "-14px", dy: "-92px", delay: "0.05s", size: 6 },
  { left: "26%", top: "82%", dx: "10px", dy: "-115px", delay: "0.14s", size: 8 },
  { left: "38%", top: "78%", dx: "-18px", dy: "-105px", delay: "0.08s", size: 5 },
  { left: "50%", top: "84%", dx: "4px", dy: "-130px", delay: "0.18s", size: 9 },
  { left: "62%", top: "78%", dx: "16px", dy: "-108px", delay: "0.1s", size: 6 },
  { left: "74%", top: "82%", dx: "-10px", dy: "-118px", delay: "0.22s", size: 7 },
  { left: "86%", top: "75%", dx: "14px", dy: "-95px", delay: "0.12s", size: 5 },
  { left: "20%", top: "54%", dx: "-22px", dy: "-74px", delay: "0.24s", size: 6 },
  { left: "80%", top: "54%", dx: "22px", dy: "-74px", delay: "0.2s", size: 6 },
  { left: "48%", top: "62%", dx: "-12px", dy: "-86px", delay: "0.28s", size: 7 },
  { left: "54%", top: "60%", dx: "18px", dy: "-82px", delay: "0.32s", size: 5 },
  { left: "32%", top: "66%", dx: "8px", dy: "-90px", delay: "0.26s", size: 6 },
];

// Shared Web Audio fallback chord when browser or audio file fails
function playSynthesizedStinger(status: "SUCCESS" | "FAILURE", volume: number) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = status === "SUCCESS" ? [523.25, 659.25, 783.99, 1046.5] : [185, 174.61, 130.81];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = status === "SUCCESS" ? "triangle" : "sawtooth";
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.01, volume * (status === "SUCCESS" ? 0.16 : 0.11)),
        now + idx * 0.06 + 0.04
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.8);
    });

    window.setTimeout(() => ctx.close().catch(() => {}), 1400);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playCriticalSound(
  status: "SUCCESS" | "FAILURE",
  volume = 0.4
) {
  if (volume <= 0.01) return;
  try {
    const audio = new Audio(status === "SUCCESS" ? "/success.mp3" : "/failure.mp3");
    audio.volume = Math.max(0.02, Math.min(1, volume));
    audio.play().catch(() => {
      playSynthesizedStinger(status, volume);
    });
  } catch {
    playSynthesizedStinger(status, volume);
  }
}

// Evaluate effective natural 20 or natural 1 directly from a DiceRoll and its values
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
  fumbleTheme = "shatter",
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
    const duration = intensity === "compact" ? 2200 : 3400;
    const timer = window.setTimeout(() => setActive(false), duration);
    return () => window.clearTimeout(timer);
  }, [status, triggerKey, intensity]);

  const meta = useMemo(() => {
    if (status === "SUCCESS") return getCritSuccessMeta(critTheme);
    if (status === "FAILURE") return getCritFailureMeta(fumbleTheme);
    return null;
  }, [status, critTheme, fumbleTheme]);

  if (!active || !status || !meta || intensity === "off") return null;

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
        animation: !isSuccess && isDramatic ? `${screenShake} 0.55s ease-out` : undefined,
      }}
    >
      {/* Glowing border vignette */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          inset: 0,
          borderRadius: "inherit",
          boxShadow: isDramatic
            ? `inset 0 0 36px ${meta.glow}, inset 0 0 12px ${meta.primary}`
            : `inset 0 0 18px ${meta.glow}`,
          border: `2px solid ${meta.primary}`,
          animation: `${flashFade} ${isDramatic ? "3.2s" : "2.1s"} ease-out forwards`,
        }}
      />

      {/* Initial radial impact flash */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          inset: 0,
          background: isSuccess
            ? `radial-gradient(circle at 50% 48%, ${meta.glow} 0%, transparent 70%)`
            : `radial-gradient(circle at 50% 50%, transparent 22%, ${meta.glow} 100%)`,
          animation: `${flashFade} 1.3s ease-out forwards`,
        }}
      />

      {/* Dramatic theme-specific vector artwork */}
      {isDramatic && (
        <>
          {/* Expanding shockwave rings */}
          <Box
            component="div"
            sx={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: compactSize ? 180 : 260,
              height: compactSize ? 180 : 260,
              borderRadius: "50%",
              border: `2.5px solid ${meta.primary}`,
              boxShadow: `0 0 22px ${meta.glow}`,
              animation: `${ringBurst} 1.45s cubic-bezier(0.16, 1, 0.3, 1) forwards`,
            }}
          />

          {/* Critical Success themed visuals */}
          {isSuccess && critTheme === "arcane" && (
            <Box
              component="svg"
              viewBox="0 0 200 200"
              sx={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: compactSize ? 210 : 300,
                height: compactSize ? 210 : 300,
                animation: `${spinSlow} 3s ease-out forwards`,
              }}
            >
              <circle cx="100" cy="100" r="84" fill="none" stroke={meta.primary} strokeWidth="2" strokeDasharray="8 6" />
              <circle cx="100" cy="100" r="64" fill="none" stroke={meta.secondary} strokeWidth="1.5" />
              <polygon points="100,18 171,141 29,141" fill="none" stroke={meta.primary} strokeWidth="2" />
              <polygon points="100,182 29,59 171,59" fill="none" stroke={meta.secondary} strokeWidth="1.8" />
            </Box>
          )}

          {isSuccess && (critTheme === "radiant" || critTheme === "inferno" || critTheme === "astral" || critTheme === "blossom") && (
            <Box
              component="div"
              sx={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: compactSize ? 260 : 380,
                height: compactSize ? 260 : 380,
                borderRadius: "50%",
                background:
                  critTheme === "astral"
                    ? `conic-gradient(from 0deg, transparent 0deg, ${meta.glow} 12deg, transparent 28deg, transparent 90deg, ${meta.glow} 102deg, transparent 118deg, transparent 180deg, ${meta.glow} 192deg, transparent 208deg, transparent 270deg, ${meta.glow} 282deg, transparent 298deg)`
                    : `repeating-conic-gradient(from 0deg, transparent 0deg 18deg, ${meta.glow} 22deg 27deg, transparent 31deg 45deg)`,
                maskImage: "radial-gradient(circle, black 20%, transparent 72%)",
                WebkitMaskImage: "radial-gradient(circle, black 20%, transparent 72%)",
                animation: `${spinSlow} 3.1s ease-out forwards`,
              }}
            />
          )}

          {isSuccess && critTheme === "thunder" && (
            <Box
              component="svg"
              viewBox="0 0 240 240"
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                animation: `${boltFlicker} 1.5s ease-out forwards`,
              }}
            >
              <polyline
                points="28,0 64,62 46,74 92,138"
                fill="none"
                stroke={meta.secondary}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points="214,6 176,72 194,86 150,154"
                fill="none"
                stroke={meta.primary}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Box>
          )}

          {/* Critical Failure themed visuals */}
          {!isSuccess && (fumbleTheme === "shatter" || fumbleTheme === "bloodmoon") && (
            <Box
              component="svg"
              viewBox="0 0 240 240"
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                animation: `${crackAppear} 3s ease-out forwards`,
              }}
            >
              <g stroke={meta.primary} strokeWidth="2.2" fill="none" strokeLinecap="round">
                <polyline points="120,120 82,78 44,58 10,16" />
                <polyline points="120,120 162,84 198,66 232,26" />
                <polyline points="120,120 90,158 52,190 18,228" />
                <polyline points="120,120 156,162 204,196 230,230" />
                <polyline points="82,78 108,42 118,8" />
                <polyline points="156,162 126,198 122,236" />
              </g>
            </Box>
          )}

          {!isSuccess && fumbleTheme === "frost" && (
            <Box
              component="svg"
              viewBox="0 0 240 240"
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                animation: `${crackAppear} 3s ease-out forwards`,
              }}
            >
              <g stroke={meta.secondary} strokeWidth="2.4" fill="none" strokeLinecap="round">
                <polyline points="0,0 44,44 68,36" />
                <polyline points="44,44 36,72" />
                <polyline points="240,0 196,44 172,36" />
                <polyline points="196,44 204,72" />
                <polyline points="0,240 44,196 68,204" />
                <polyline points="240,240 196,196 172,204" />
              </g>
            </Box>
          )}

          {!isSuccess && (fumbleTheme === "abyss" || fumbleTheme === "void" || fumbleTheme === "scorch") && (
            <Box
              component="div"
              sx={{
                position: "absolute",
                inset: 0,
                background:
                  fumbleTheme === "void"
                    ? "repeating-linear-gradient(0deg, rgba(148,163,184,0.16) 0px, rgba(148,163,184,0.16) 2px, transparent 2px, transparent 8px)"
                    : `radial-gradient(circle at 50% 50%, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.65) 100%)`,
                animation: `${flashFade} 2.8s ease-out forwards`,
              }}
            />
          )}

          {/* Rising sparks or falling ash particles */}
          {PARTICLES.map((p, idx) => (
            <Box
              key={idx}
              component="div"
              style={
                {
                  "--dx": p.dx,
                  "--dy": isSuccess ? p.dy : `${Math.abs(parseInt(p.dy, 10)) * 0.7}px`,
                } as React.CSSProperties
              }
              sx={{
                position: "absolute",
                left: p.left,
                top: isSuccess ? p.top : "18%",
                width: compactSize ? Math.max(4, p.size - 1) : p.size,
                height: compactSize ? Math.max(4, p.size - 1) : p.size,
                borderRadius: critTheme === "blossom" && isSuccess ? "60% 0 60% 0" : "50%",
                backgroundColor: idx % 2 === 0 ? meta.primary : meta.secondary,
                boxShadow: `0 0 10px ${meta.glow}`,
                animation: `${sparkRise} 1.8s ease-out ${p.delay} forwards`,
                opacity: 0,
              }}
            />
          ))}
        </>
      )}

      {/* Dramatic proclamation banner */}
      <Box
        component="div"
        sx={{
          position: "absolute",
          left: "50%",
          bottom: compactSize ? 40 : 28,
          px: compactSize ? 1.5 : 2.2,
          py: compactSize ? 0.5 : 0.75,
          borderRadius: "9999px",
          background: "rgba(15, 23, 42, 0.88)",
          border: `1.5px solid ${meta.primary}`,
          boxShadow: `0 0 20px ${meta.glow}, 0 8px 24px rgba(0, 0, 0, 0.5)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          maxWidth: "88%",
          animation: `${bannerPop} ${isDramatic ? "3.2s" : "2.1s"} ease-out forwards`,
        }}
      >
        <Typography
          sx={{
            fontSize: compactSize ? "0.78rem" : "0.92rem",
            fontWeight: 900,
            letterSpacing: "0.08em",
            color: meta.primary,
            textShadow: `0 0 10px ${meta.glow}`,
            lineHeight: 1.25,
            whiteSpace: "nowrap",
          }}
        >
          {meta.bannerText}
        </Typography>
        {subtitle && (
          <Typography
            sx={{
              fontSize: "0.68rem",
              fontWeight: 700,
              color: "#e2e8f0",
              lineHeight: 1.2,
              mt: 0.2,
              maxWidth: compactSize ? 180 : 230,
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