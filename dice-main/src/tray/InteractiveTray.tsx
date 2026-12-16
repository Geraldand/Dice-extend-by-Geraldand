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
  isSpecialEasterEggRoll,
  evaluateCriticalFromDiceRoll,
  playCriticalSound,
} from "../controls/CriticalEffectOverlay";
import { CriticalEffectTheme } from "../types/DiceRoll";

interface PreviewEffectState {
  status: "SUCCESS" | "FAILURE";
  key: number;
  critTheme?: CriticalEffectTheme;
}

export function InteractiveTray() {
  const allowOrbit = useDebugStore((state) => state.allowOrbit);
  const roll = useDiceRollStore((state) => state.roll);
  const rollValues = useDiceRollStore((state) => state.rollValues);
  const rollThrows = useDiceRollStore((state) => state.rollThrows);

  const trayVolume = usePreferencesStore((state) => state.trayVolume);
  const critVolume = usePreferencesStore((state) => state.critVolume);
  const effectIntensity = usePreferencesStore((state) => state.effectIntensity);
  const localEffectTheme = usePreferencesStore((state) => state.effectTheme);

  const [previewEffect, setPreviewEffect] = useState<PreviewEffectState | null>(null);

  useEffect(() => {
    const handlePreview = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        status: "SUCCESS" | "FAILURE";
        critTheme?: CriticalEffectTheme;
      };
      if (!detail?.status) return;
      const prefs = usePreferencesStore.getState();
      const targetTheme = detail.critTheme || prefs.effectTheme;
      setPreviewEffect({
        status: detail.status,
        key: Date.now(),
        critTheme: targetTheme,
      });
      playCriticalSound(detail.status, prefs.critVolume, targetTheme);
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

  useEffect(() => {
    if (triggerKey) {
      setPreviewEffect(null);
    }
  }, [triggerKey]);

  // Play local critical audio directly inside the active user gesture frame for all own rolls
  const lastSoundKeyRef = useRef<string>("");
  useEffect(() => {
    if (
      criticalStatus &&
      !roll?.isFairnessTest &&
      triggerKey &&
      triggerKey !== lastSoundKeyRef.current &&
      effectIntensity !== "off"
    ) {
      lastSoundKeyRef.current = triggerKey;
      const activeTheme = roll?.critTheme || localEffectTheme;
      const isSpecial = isSpecialEasterEggRoll(roll);
      playCriticalSound(criticalStatus, critVolume, activeTheme, { isSpecial });
    }
  }, [criticalStatus, triggerKey, effectIntensity, critVolume, roll?.critTheme, roll?.isFairnessTest, localEffectTheme]);

  const subtitleText = previewEffect
    ? ""
    : [roll?.characterName, roll?.label].filter(Boolean).join("・");

  const activeOverlayStatus = previewEffect ? previewEffect.status : criticalStatus;
  const activeOverlayKey = previewEffect ? `preview_${previewEffect.key}` : triggerKey;
  const activeTheme =
    previewEffect?.critTheme || roll?.critTheme || localEffectTheme;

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
        critTheme={activeTheme}
        intensity={previewEffect ? "dramatic" : effectIntensity}
        subtitle={subtitleText}
      />
      <FairnessTester />
    </Box>
  );
}