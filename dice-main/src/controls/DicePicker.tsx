import React from "react";
import Badge from "@mui/material/Badge";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";

import { DicePreview } from "../previews/DicePreview";

import { useDiceControlsStore } from "./store";
import { useDiceRollStore } from "../dice/store";

export function DicePicker() {
  const counts = useDiceControlsStore((state) => state.diceCounts);

  const diceById = useDiceControlsStore((state) => state.diceById);
  const handleDiceCountIncrease = useDiceControlsStore(
    (state) => state.incrementDieCount
  );
  // Get decrement function from store
  const handleDiceCountDecrease = useDiceControlsStore(
    (state) => state.decrementDieCount
  );
  
  const clearRoll = useDiceRollStore((state) => state.clearRoll);
  const roll = useDiceRollStore((state) => state.roll);
  
  function clearRollIfNeeded() {
    if (roll) {
      clearRoll();
    }
  }

  return (
    <>
      {Object.entries(counts).map(([id, count]) => {
        const die = diceById[id];
        if (!die) {
          return null;
        }
        return (
          <Tooltip 
            title={die.type} 
            placement="top" 
            key={id} 
            disableInteractive
          >
            <Badge
              badgeContent={count}
              sx={{
                ".MuiBadge-badge": {
                  bgcolor: "background.default",
                  backgroundImage:
                    "linear-gradient(rgba(255, 255, 255, 0.30), rgba(255, 255, 255, 0.30))",
                  pointerEvents: "none",
                },
              }}
              overlap="circular"
            >
              <IconButton
                onClick={() => {
                  handleDiceCountIncrease(id);
                  clearRollIfNeeded();
                }}
                onContextMenu={(e: React.MouseEvent<HTMLButtonElement>) => {
                  // Prevent default browser context menu and decrease count
                  e.preventDefault();
                  handleDiceCountDecrease(id);
                  clearRollIfNeeded();
                }}
                sx={{ p: 0 }}
              >
                <DicePreview diceStyle={die.style} diceType={die.type} size="medium" />
              </IconButton>
            </Badge>
          </Tooltip>
        );
      })}
    </>
  );
}