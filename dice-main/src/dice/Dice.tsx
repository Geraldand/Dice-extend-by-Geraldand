// File: src/dice/Dice.tsx
import React from "react";
import { Die } from "../types/Die";
import { DieVisualOverride } from "../types/DiceRoll";
import { DiceMesh } from "../meshes/DiceMesh";
import { DiceMaterial } from "../materials/DiceMaterial";

type DiceProps = JSX.IntrinsicElements["group"] & {
  die: Die;
  visualOverride?: DieVisualOverride;
};

export const Dice = React.forwardRef<THREE.Group, DiceProps>(
  ({ die, visualOverride, children, ...props }, ref) => {
    return (
      <DiceMesh
        diceType={die.type}
        {...props}
        sharp={die.style === "WALNUT"}
        ref={ref}
      >
        <DiceMaterial diceStyle={die.style} visualOverride={visualOverride} />
        {children}
      </DiceMesh>
    );
  }
);