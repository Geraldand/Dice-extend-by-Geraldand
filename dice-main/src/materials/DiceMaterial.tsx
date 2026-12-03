// File: src/materials/DiceMaterial.tsx
import { useMemo } from "react";
import * as THREE from "three";
import { DiceStyle } from "../types/DiceStyle";
import { DieVisualOverride } from "../types/DiceRoll";
import { GalaxyMaterial } from "./galaxy/GalaxyMaterial";
import { GemstoneMaterial } from "./gemstone/GemstoneMaterial";
import { GlassMaterial } from "./glass/GlassMaterial";
import { IronMaterial } from "./iron/IronMaterial";
import { NebulaMaterial } from "./nebula/NebulaMaterial";
import { SunriseMaterial } from "./sunrise/SunriseMaterial";
import { SunsetMaterial } from "./sunset/SunsetMaterial";
import { WalnutMaterial } from "./walnut/WalnutMaterial";

function clamp01(value: number) {
  return Math.max(0.05, Math.min(1, value));
}

export function DiceMaterial({
  diceStyle,
  visualOverride,
}: {
  diceStyle: DiceStyle;
  visualOverride?: DieVisualOverride;
}) {
  const tintThreeColor = useMemo(() => {
    if (!visualOverride?.tintColor) return undefined;
    try {
      return new THREE.Color(visualOverride.tintColor);
    } catch {
      return undefined;
    }
  }, [visualOverride?.tintColor]);

  const commonProps = useMemo(() => {
    const props: Record<string, any> = {};
    if (tintThreeColor) {
      props.color = tintThreeColor;
    }
    if (visualOverride?.roughness !== undefined) {
      const baseRoughness = diceStyle === "GLASS" ? 0.3 : 0.85;
      props.roughness = clamp01(baseRoughness + visualOverride.roughness);
    }
    if (visualOverride?.metalness !== undefined) {
      const baseMetalness = diceStyle === "IRON" ? 1 : 0.15;
      props.metalness = clamp01(baseMetalness + visualOverride.metalness);
    }
    return props;
  }, [tintThreeColor, visualOverride?.roughness, visualOverride?.metalness, diceStyle]);

  switch (diceStyle) {
    case "GALAXY":
      return <GalaxyMaterial {...commonProps} />;
    case "GEMSTONE":
      return <GemstoneMaterial {...commonProps} />;
    case "GLASS":
      return (
        <GlassMaterial
          {...commonProps}
          {...(tintThreeColor
            ? {
                sheenColor: tintThreeColor,
                attenuationColor: tintThreeColor,
              }
            : {})}
        />
      );
    case "IRON":
      return <IronMaterial {...commonProps} />;
    case "NEBULA":
      return <NebulaMaterial {...commonProps} />;
    case "SUNRISE":
      return <SunriseMaterial {...commonProps} />;
    case "SUNSET":
      return <SunsetMaterial {...commonProps} />;
    case "WALNUT":
      return <WalnutMaterial {...commonProps} />;
    default:
      throw Error(`Dice style ${diceStyle} error: not implemented`);
  }
}