// File: src/tray/InteractiveTray.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  OrbitControls,
  PerspectiveCamera,
} from "@react-three/drei";

import Box from "@mui/material/Box";

import { InteractiveDiceRoll } from "../dice/InteractiveDiceRoll";
import { DiceRollControls } from "../controls/DiceRollControls";
import environment from "../environment.hdr";
import { AudioListenerProvider } from "../audio/AudioListenerProvider";
import { Tray } from "./Tray";
import { useDebugStore } from "../debug/store";
import { TraySuspense } from "./TraySuspense";
import { PreviewDiceRoll } from "../dice/PreviewDiceRoll";
import { FairnessTester } from "../tests/FairnessTester";
import { useDiceRollStore } from "../dice/store";
import { usePreferencesStore } from "../controls/preferencesStore";
import {
  CriticalEffectOverlay,
  evaluateCriticalFromDiceRoll,
  playCriticalSound,
} from "../controls/CriticalEffectOverlay";
import { CriticalEffectTheme, FumbleEffectTheme } from "../types/DiceRoll";

interface PreviewEffectState {
  status: "SUCCESS" | "FAILURE";
  key: number;
  critTheme?: CriticalEffectTheme;
  fumbleTheme?: FumbleEffectTheme;
}

export function InteractiveTray() {
  const allowOrbit = useDebugStore((state) => state.allowOrbit);
  const roll = useDiceRollStore((state) => state.roll);
  const rollValues = useDiceRollStore((state) => state.rollValues);
  const rollThrows = useDiceRollStore((state) => state.rollThrows);

  const trayVolume = usePreferencesStore((state) => state.trayVolume);
  const critVolume = usePreferencesStore((state) => state.critVolume);
  const effectIntensity = usePreferencesStore((state) => state.effectIntensity);
  const localCritTheme = usePreferencesStore((state) => state.critTheme);
  const localFumbleTheme = usePreferencesStore((state) => state.fumbleTheme);

  const [previewEffect, setPreviewEffect] = useState<PreviewEffectState | null>(null);

  useEffect(() => {
    const handlePreview = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        status: "SUCCESS" | "FAILURE";
        critTheme?: CriticalEffectTheme;
        fumbleTheme?: FumbleEffectTheme;
      };
      if (!detail?.status) return;
      setPreviewEffect({
        status: detail.status,
        key: Date.now(),
        critTheme: detail.critTheme,
        fumbleTheme: detail.fumbleTheme,
      });
      const prefs = usePreferencesStore.getState();
      if (prefs.effectIntensity !== "off") {
        playCriticalSound(detail.status, prefs.critVolume);
      }
    };
    window.addEventListener("obr-dice-preview-effect", handlePreview);
    return () => window.removeEventListener("obr-dice-preview-effect", handlePreview);
  }, []);

  const criticalStatus = useMemo(
    () => evaluateCriticalFromDiceRoll(roll, rollValues),
    [roll, rollValues]
  );

  const triggerKey = useMemo(() => {
    if (!roll || !criticalStatus) return "";
    return `${Object.keys(rollThrows).join("_")}_${Object.values(rollValues).join("_")}`;
  }, [roll, criticalStatus, rollThrows, rollValues]);

  // Clear preview state once a real roll produces a critical result
  useEffect(() => {
    if (triggerKey) {
      setPreviewEffect(null);
    }
  }, [triggerKey]);

  const lastHiddenSoundKeyRef = useRef<string>("");
  useEffect(() => {
    if (
      roll?.hidden &&
      criticalStatus &&
      triggerKey &&
      triggerKey !== lastHiddenSoundKeyRef.current &&
      effectIntensity !== "off"
    ) {
      lastHiddenSoundKeyRef.current = triggerKey;
      playCriticalSound(criticalStatus, critVolume);
    }
  }, [roll?.hidden, criticalStatus, triggerKey, effectIntensity, critVolume]);

  const subtitleText = previewEffect
    ? "效果預覽測試"
    : [roll?.characterName, roll?.label].filter(Boolean).join("・");

  const activeOverlayStatus = previewEffect ? previewEffect.status : criticalStatus;
  const activeOverlayKey = previewEffect ? `preview_${previewEffect.key}` : triggerKey;
  const activeCritTheme =
    previewEffect?.critTheme || roll?.critTheme || localCritTheme;
  const activeFumbleTheme =
    previewEffect?.fumbleTheme || roll?.fumbleTheme || localFumbleTheme;

  return (
    <Box
      component="div"
      borderRadius={1}
      height="100vh"
      width="calc(100vh / 2)"
      overflow="hidden"
      position="relative"
      id="interactive-tray"
      sx={{
        "& canvas": {
          touchAction: "manipulation",
          userSelect: "none",
        },
      }}
    >
      <TraySuspense>
        <Canvas frameloop="demand">
          <AudioListenerProvider volume={trayVolume}>
            <Environment files={environment} />
            <ContactShadows
              resolution={256}
              scale={[1, 2]}
              position={[0, 0, 0]}
              blur={0.5}
              opacity={0.5}
              far={1}
              color="#222222"
            />
            <Tray />
            <PreviewDiceRoll />
            <InteractiveDiceRoll />
            <PerspectiveCamera
              makeDefault
              fov={28}
              position={[0, 4.3, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
            {allowOrbit && <OrbitControls />}
          </AudioListenerProvider>
        </Canvas>
      </TraySuspense>
      <DiceRollControls />
      <CriticalEffectOverlay
        status={activeOverlayStatus}
        triggerKey={activeOverlayKey}
        critTheme={activeCritTheme}
        fumbleTheme={activeFumbleTheme}
        intensity={previewEffect ? "dramatic" : effectIntensity}
        subtitle={subtitleText}
      />
      <FairnessTester />
    </Box>
  );
}