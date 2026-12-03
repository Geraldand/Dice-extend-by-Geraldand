import React, { useState, useRef } from "react";
import Badge from "@mui/material/Badge";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";

import { DicePreview } from "../previews/DicePreview";
import { useDiceControlsStore } from "./store";
import { useDiceRollStore } from "../dice/store";
import { DiceStyle } from "../types/DiceStyle";
import { usePreferencesStore } from "./preferencesStore";
const ALL_STYLES: DiceStyle[] = [
  "GALAXY",
  "GEMSTONE",
  "GLASS",
  "IRON",
  "NEBULA",
  "SUNRISE",
  "SUNSET",
  "WALNUT",
];

export function DicePicker() {
  const globalTint = usePreferencesStore((state) => state.globalTint);
const customTints = usePreferencesStore((state) => state.customTints);
  const counts = useDiceControlsStore((state) => state.diceCounts);
  const diceById = useDiceControlsStore((state) => state.diceById);
  const customStyles = useDiceControlsStore((state) => state.customStyles);
  
  const handleDiceCountIncrease = useDiceControlsStore((state) => state.incrementDieCount);
  const handleDiceCountDecrease = useDiceControlsStore((state) => state.decrementDieCount);
  const setCustomStyle = useDiceControlsStore((state) => state.setCustomStyle);
  
  const clearRoll = useDiceRollStore((state) => state.clearRoll);
  const roll = useDiceRollStore((state) => state.roll);
  const theme = useTheme();
  
  function clearRollIfNeeded() {
    if (roll) {
      clearRoll();
    }
  }

  // Separate anchor element and active die ID to prevent content from disappearing during the exit animation
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [activeDieId, setActiveDieId] = useState<string | null>(null);
  
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preventClick = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, dieId: string) => {
    if (e.button !== 0) return;
    
    preventClick.current = false;
    const currentTarget = e.currentTarget;

    pressTimer.current = setTimeout(() => {
      preventClick.current = true;
      setActiveDieId(dieId);
      setAnchorEl(currentTarget);
    }, 400); 
  };

  const handlePointerUp = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const handlePointerLeave = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const handlePopoverClose = () => {
    setAnchorEl(null);
    setTimeout(() => {
      preventClick.current = false;
    }, 100);
  };

  return (
    <>
      {Object.entries(counts).map(([id, count]) => {
        const die = diceById[id];
        if (!die) return null;

        const activeStyle = customStyles[id] || die.style;
        const activeTint = customTints[die.type] || globalTint || "";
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
                onPointerDown={(e: React.PointerEvent<HTMLButtonElement>) => handlePointerDown(e, id)}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerLeave}
                onClick={() => {
                  if (preventClick.current) return;
                  handleDiceCountIncrease(id);
                  clearRollIfNeeded();
                }}
                onContextMenu={(e: React.MouseEvent<HTMLButtonElement>) => {
                  e.preventDefault();
                  handleDiceCountDecrease(id);
                  clearRollIfNeeded();
                }}
                sx={{
  p: "2px",
  border: activeTint ? `1.5px solid ${activeTint}` : "1.5px solid transparent",
}}
              >
                <DicePreview diceStyle={activeStyle} diceType={die.type} size="medium" />
              </IconButton>
            </Badge>
          </Tooltip>
        );
      })}

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={handlePopoverClose}
        anchorOrigin={{
          vertical: 'center',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'center',
          horizontal: 'left',
        }}
        PaperProps={{
          sx: { 
            ml: 1.5, 
            p: 1,
            width: 172, 
            bgcolor: theme.palette.mode === 'dark' ? '#3d4051' : 'background.paper', // 精準套用你提供的色碼
            borderRadius: '8px', // 改為絕對數值，讓它呈現與原版相同的微圓角
            backgroundImage: "none",
            boxShadow: theme.shadows[8],
          }
        }}
      >
        <Stack direction="row" flexWrap="wrap" gap={0.5} justifyContent="center">
          {activeDieId && ALL_STYLES.map((style) => {
            const targetDieType = diceById[activeDieId]?.type || "D20";
            const isActive = customStyles[activeDieId] === style || (!customStyles[activeDieId] && diceById[activeDieId]?.style === style);
            
            return (
              <IconButton
                key={style}
                onClick={() => {
                  setCustomStyle(activeDieId, style);
                  handlePopoverClose();
                }}
                sx={{ 
                  p: 0.5,
                  width: 36,
                  height: 36,
                  bgcolor: isActive ? (theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)') : 'transparent',
                  borderRadius: '6px', // 內部選項的框也配合外框做微圓角處理
                  transition: 'background-color 0.2s',
                  '&:hover': {
                    bgcolor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.15)',
                  }
                }}
              >
                <DicePreview diceStyle={style} diceType={targetDieType} size="small" />
              </IconButton>
            );
          })}
        </Stack>
      </Popover>
    </>
  );
}