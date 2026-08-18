import { Environment } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Player } from "@owlbear-rodeo/sdk";
import { useEffect, useState, useRef } from "react";

import Box from "@mui/material/Box";
import Slide from "@mui/material/Slide";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Paper from "@mui/material/Paper";
import ButtonBase from "@mui/material/ButtonBase";

import environment from "../environment.hdr";
import { usePlayerDice } from "./usePlayerDice";
import { PlayerDiceRoll } from "./PlayerDiceRoll";
import { AudioListenerProvider } from "../audio/AudioListenerProvider";
import { Tray } from "../tray/Tray";
import { TraySuspense } from "../tray/TraySuspense";
import { AnimatedPlayerCamera } from "./AnimatedPlayerCamera";

export function PopoverTray({
  player,
  onToggle,
  onOpen,
}: {
  player: Player;
  onToggle: (connectionId: string, show: boolean) => void;
  onOpen: (connectionId: string) => void;
}) {
  const { 
    diceRoll, 
    finalValue, 
    finishedRolling, 
    finishedRollTransforms, 
    criticalStatus 
  } = usePlayerDice(player);

  const theme = useTheme();
  const hidden = !diceRoll || diceRoll.hidden;

  const [timedOut, setTimedOut] = useState(finishedRolling);

  // Store onToggle in a ref to prevent infinite loops in useEffect
  const onToggleRef = useRef(onToggle);
  
  useEffect(() => {
    onToggleRef.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    if (finishedRolling) {
      const timeout = setTimeout(() => {
        setTimedOut(true);
      }, 5000);
      return () => clearTimeout(timeout);
    } else {
      setTimedOut(false);
    }
  }, [finishedRolling]);

  useEffect(() => {
    onToggleRef.current(player.connectionId, !hidden && !timedOut);
  }, [hidden, timedOut, player.connectionId]);

  return (
    // Fix Padding to fit within OBR's 266x298 popup dimensions perfectly
    <Box component="div" sx={{ padding: "8px" }}>
      <Slide
        direction="up"
        in={!hidden && !timedOut}
      >
        <ButtonBase
          onClick={() => {
            setTimedOut(true);
          }}
          disableRipple
          sx={{ borderRadius: 2 }}
        >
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
                <span style={{ color: "#FFD700", fontWeight: "bold", marginLeft: "8px" }}>大成功!</span>
              )}
              {finishedRolling && criticalStatus === "FAILURE" && (
                <span style={{ color: "#FF3333", fontWeight: "bold", marginLeft: "8px" }}>大失敗!</span>
              )}
            </Typography>
          </Paper>
        </ButtonBase>
      </Slide>
    </Box>
  );
}