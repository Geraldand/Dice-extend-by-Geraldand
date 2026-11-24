// Path: src/plugin/PopoverTray.tsx
import { Environment } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Player } from "@owlbear-rodeo/sdk";
import { useEffect, useState, useRef } from "react";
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

const POPOVER_DURATION_MS = 40000;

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
  const hidden = !diceRoll || Boolean(diceRoll.hidden);
  // Start as timedOut until a rollId is triggered for this player
  const [timedOut, setTimedOut] = useState(true);

  const onToggleRef = useRef(onToggle);
  useEffect(() => {
    onToggleRef.current = onToggle;
  }, [onToggle]);

  // Open the tray whenever a new rollId arrives for this player
  useEffect(() => {
    if (rollId) {
      setTimedOut(false);
    }
  }, [rollId]);

  // Close all trays when the global close button is clicked
  useEffect(() => {
    if (dismissAllCount > 0) {
      setTimedOut(true);
    }
  }, [dismissAllCount]);

  // Start 40-second auto-hide timer once the roll finishes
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

  return (
    <Box
      component="div"
      sx={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "266px",
        height: "298px",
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
            width: "250px",
            minHeight: "282px",
            borderRadius: 2,
            overflow: "hidden",
            backgroundColor:
              theme.palette.mode === "dark"
                ? "rgba(34, 38, 57, 0.8)"
                : "rgba(255, 255, 255, 0.4)",
          }}
        >
          <Box component="div" height="250px" width="250px">
            <TraySuspense>
              <Canvas frameloop="demand">
                <AudioListenerProvider volume={0.15}>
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
          <Typography
            variant="subtitle1"
            color="text.secondary"
            textAlign="center"
            lineHeight="32px"
            sx={{
              bgcolor: "background.default",
            }}
            noWrap
          >
            {player?.name}
            {finishedRolling && <span> | {finalValue}</span>}
            {finishedRolling && criticalStatus === "SUCCESS" && (
              <span
                style={{
                  color: "#FFD700",
                  fontWeight: "bold",
                  marginLeft: "8px",
                }}
              >
                大成功 !
              </span>
            )}
            {finishedRolling && criticalStatus === "FAILURE" && (
              <span
                style={{
                  color: "#FF3333",
                  fontWeight: "bold",
                  marginLeft: "8px",
                }}
              >
                大失敗 !
              </span>
            )}
          </Typography>
        </Paper>
      </Slide>
    </Box>
  );
}