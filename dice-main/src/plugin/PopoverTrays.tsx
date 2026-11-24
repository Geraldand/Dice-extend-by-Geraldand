// Path: src/plugin/PopoverTrays.tsx
import OBR, { Player } from "@owlbear-rodeo/sdk";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { useTheme } from "@mui/material/styles";
import CloseRounded from "@mui/icons-material/CloseRounded";
import ChevronLeftRounded from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRounded from "@mui/icons-material/ChevronRightRounded";

import { PopoverTray } from "./PopoverTray";
import { getPluginId } from "./getPluginId";
import { RoomRollHistory } from "../controls/history";
import { DiceRoll } from "../types/DiceRoll";
import { DiceThrow } from "../types/DiceThrow";
import { DiceTransform } from "../types/DiceTransform";

interface BroadcastRollPayload {
  rollId: string;
  connectionId: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  roll: DiceRoll;
  rollThrows?: Record<string, DiceThrow>;
  rollValues?: Record<string, number | null>;
  rollTransforms?: Record<string, DiceTransform | null>;
}

export function PopoverTrays() {
  const theme = useTheme();
  const [players, setPlayers] = useState<Player[]>([]);
  const [cachedPlayers, setCachedPlayers] = useState<Record<string, Player>>({});
  const [rollIds, setRollIds] = useState<Record<string, string>>({});
  const [dismissAllCount, setDismissAllCount] = useState<number>(0);
  const [visibleTrays, setVisibleTrays] = useState<string[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);

  const lastSeenRollIdRef = useRef<Record<string, string>>({});

  // Activate a player's tray and immediately bring it to the front
  const activatePlayerTray = useCallback((connectionId: string, rollId: string) => {
    lastSeenRollIdRef.current[connectionId] = rollId;
    setRollIds((prev) => ({
      ...prev,
      [connectionId]: rollId,
    }));
    setVisibleTrays((prev) => [
      ...prev.filter((id) => id !== connectionId),
      connectionId,
    ]);
    setActiveConnectionId(connectionId);
  }, []);

  const processIncomingPlayer = useCallback(
    (player: Player, incomingRollId?: string) => {
      const roll = player.metadata?.[getPluginId("roll")] as DiceRoll | undefined;
      if (!roll || roll.hidden) {
        return;
      }

      const throws = player.metadata?.[getPluginId("rollThrows")];
      const resolvedRollId =
        incomingRollId ||
        (player.metadata?.[getPluginId("rollId")] as string | undefined) ||
        JSON.stringify(throws || roll);

      setCachedPlayers((prev) => ({
        ...prev,
        [player.connectionId]: player,
      }));

      if (
        resolvedRollId &&
        lastSeenRollIdRef.current[player.connectionId] !== resolvedRollId
      ) {
        activatePlayerTray(player.connectionId, resolvedRollId);
      }
    },
    [activatePlayerTray]
  );

  useEffect(() => {
    OBR.party.getPlayers().then((initialPlayers) => {
      setPlayers(initialPlayers);
      initialPlayers.forEach((p) => {
        const roll = p.metadata?.[getPluginId("roll")] as DiceRoll | undefined;
        const throws = p.metadata?.[getPluginId("rollThrows")];
        const existingRollId =
          (p.metadata?.[getPluginId("rollId")] as string | undefined) ||
          (roll ? JSON.stringify(throws || roll) : undefined);
        if (existingRollId) {
          lastSeenRollIdRef.current[p.connectionId] = existingRollId;
        }
        setCachedPlayers((prev) => ({ ...prev, [p.connectionId]: p }));
      });
    });
  }, []);

  useEffect(() => {
    return OBR.party.onChange((updatedPlayers) => {
      setPlayers(updatedPlayers);
      updatedPlayers.forEach((p) => processIncomingPlayer(p));
    });
  }, [processIncomingPlayer]);

  // Listen for broadcast roll snapshots
  useEffect(() => {
    return OBR.broadcast.onMessage(getPluginId("popover-roll"), (event) => {
      const data = event.data as BroadcastRollPayload;
      if (!data || !data.connectionId || !data.roll || data.roll.hidden) {
        return;
      }

      setCachedPlayers((prev) => {
        const existing = prev[data.connectionId];
        const syntheticPlayer: Player = existing
          ? {
              ...existing,
              name: data.playerName || existing.name,
              color: data.playerColor || existing.color,
              metadata: {
                ...existing.metadata,
                [getPluginId("roll")]: data.roll,
                [getPluginId("rollThrows")]: data.rollThrows,
                [getPluginId("rollValues")]: data.rollValues,
                [getPluginId("rollTransforms")]: data.rollTransforms,
                [getPluginId("rollId")]: data.rollId,
              },
            }
          : ({
              id: data.playerId,
              connectionId: data.connectionId,
              name: data.playerName,
              color: data.playerColor,
              role: "PLAYER",
              syncView: false,
              metadata: {
                [getPluginId("roll")]: data.roll,
                [getPluginId("rollThrows")]: data.rollThrows,
                [getPluginId("rollValues")]: data.rollValues,
                [getPluginId("rollTransforms")]: data.rollTransforms,
                [getPluginId("rollId")]: data.rollId,
              },
            } as Player);

        return {
          ...prev,
          [data.connectionId]: syntheticPlayer,
        };
      });

      if (
        data.rollId &&
        lastSeenRollIdRef.current[data.connectionId] !== data.rollId
      ) {
        activatePlayerTray(data.connectionId, data.rollId);
      }
    });
  }, [activatePlayerTray]);

  // Remove disconnected players from visible trays
  useEffect(() => {
    const playerIds = players.map((p) => p.connectionId);
    setVisibleTrays((visible) =>
      visible.filter((id) => playerIds.includes(id))
    );
  }, [players]);

  // Keep activeConnectionId valid when trays close or expire
  useEffect(() => {
    if (visibleTrays.length === 0) {
      setActiveConnectionId(null);
    } else if (!activeConnectionId || !visibleTrays.includes(activeConnectionId)) {
      setActiveConnectionId(visibleTrays[visibleTrays.length - 1]);
    }
  }, [visibleTrays, activeConnectionId]);

  // Global audio listener for critical rolls
  useEffect(() => {
    let lastProcessedHistoryId: string | null = null;

    const playGlobalTone = (type: "SUCCESS" | "FAILURE") => {
      try {
        const audioSrc = type === "SUCCESS" ? "/success.mp3" : "/failure.mp3";
        const audio = new Audio(audioSrc);
        audio.volume = 0.1;
        audio.play().catch((e) => {
          console.warn("Audio play blocked by browser", e);
        });
      } catch (e) {
        console.warn("Audio error", e);
      }
    };

    const evaluateRollAudio = (latestRoll: RoomRollHistory) => {
      if (!latestRoll || latestRoll.id === lastProcessedHistoryId) return;
      lastProcessedHistoryId = latestRoll.id;

      let has20 = false;
      let has1 = false;

      const processDiceGroup = (combination: string, diceList: any[]) => {
        if (combination === "HIGHEST" || combination === "LOWEST") {
          const d20s = diceList.filter((d) => d.type === "D20");
          if (d20s.length > 0) {
            const vals = d20s.map((d) => d.value || 0);
            const finalVal =
              combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
            if (finalVal === 20) has20 = true;
            if (finalVal === 1) has1 = true;
          }
        } else {
          diceList.forEach((d) => {
            if (d.type === "D20") {
              if (d.value === 20) has20 = true;
              if (d.value === 1) has1 = true;
            }
          });
        }
      };

      if (latestRoll.groups && latestRoll.groups.length > 0) {
        latestRoll.groups.forEach((group) => {
          processDiceGroup(group.combination || "SUM", group.dice);
        });
      } else if ((latestRoll as any).dice) {
        processDiceGroup(
          latestRoll.combination || "SUM",
          (latestRoll as any).dice
        );
      }

      if (has20) {
        playGlobalTone("SUCCESS");
      } else if (has1) {
        playGlobalTone("FAILURE");
      }
    };

    OBR.room.getMetadata().then((metadata) => {
      const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
      if (history && history.length > 0) {
        lastProcessedHistoryId = history[history.length - 1].id;
      }
    });

    const unsubRoom = OBR.room.onMetadataChange((metadata) => {
      const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
      if (!history || history.length === 0) return;
      evaluateRollAudio(history[history.length - 1]);
    });

    const unsubBroadcast = OBR.broadcast.onMessage(
      getPluginId("roll-history-add"),
      (event) => {
        const entry = event.data as RoomRollHistory;
        if (entry) {
          evaluateRollAudio(entry);
        }
      }
    );

    return () => {
      unsubRoom();
      unsubBroadcast();
    };
  }, []);

  const handleTrayToggle = useCallback((connectionId: string, shown: boolean) => {
    if (shown) {
      setVisibleTrays((visible) =>
        visible.includes(connectionId) ? visible : [...visible, connectionId]
      );
    } else {
      setVisibleTrays((visible) => visible.filter((id) => id !== connectionId));
    }
  }, []);

  function handleTrayOpen(connectionId: string) {
    if (window.BroadcastChannel) {
      OBR.action.open();
      const channel = new BroadcastChannel(getPluginId("focused-tray"));
      channel.postMessage(connectionId);
      channel.close();
    }
  }

  // Close all active trays at once when clicking the close button
  function handleCloseAllTrays() {
    setDismissAllCount((prev) => prev + 1);
    setVisibleTrays([]);
    setActiveConnectionId(null);
  }

  function handlePrevPlayer() {
    if (visibleTrays.length <= 1 || !activeConnectionId) return;
    const currentIndex = visibleTrays.indexOf(activeConnectionId);
    const prevIndex =
      (currentIndex - 1 + visibleTrays.length) % visibleTrays.length;
    setActiveConnectionId(visibleTrays[prevIndex]);
  }

  function handleNextPlayer() {
    if (visibleTrays.length <= 1 || !activeConnectionId) return;
    const currentIndex = visibleTrays.indexOf(activeConnectionId);
    const nextIndex = (currentIndex + 1) % visibleTrays.length;
    setActiveConnectionId(visibleTrays[nextIndex]);
  }

  // Merge party players with any cached roll data
  const renderedPlayers = useMemo(() => {
    return players.map((p) => cachedPlayers[p.connectionId] || p);
  }, [players, cachedPlayers]);

  const hidden = visibleTrays.length === 0;

  useEffect(() => {
    if (hidden) {
      OBR.popover.setHeight(getPluginId("popover"), 0);
      OBR.popover.setWidth(getPluginId("popover"), 0);
    } else {
      OBR.popover.setHeight(getPluginId("popover"), 298);
      OBR.popover.setWidth(getPluginId("popover"), 266);
    }
  }, [hidden]);

  const controlBg =
    theme.palette.mode === "dark"
      ? "rgba(30, 34, 49, 0.75)"
      : "rgba(255, 255, 255, 0.85)";
  const controlHoverBg =
    theme.palette.mode === "dark"
      ? "rgba(30, 34, 49, 0.95)"
      : "rgba(255, 255, 255, 1)";

  return (
    <Box
      component="div"
      position="absolute"
      bottom="0"
      left="0"
      right="0"
      top="0"
      overflow="hidden"
    >
      {renderedPlayers.map((player) => (
        <PopoverTray
          key={player.connectionId}
          player={player}
          rollId={rollIds[player.connectionId]}
          dismissAllCount={dismissAllCount}
          isActive={
            activeConnectionId === player.connectionId &&
            visibleTrays.includes(player.connectionId)
          }
          onToggle={handleTrayToggle}
          onOpen={handleTrayOpen}
        />
      ))}

      {!hidden && (
        <>
          <Tooltip title="關閉全部" placement="left" disableInteractive>
            <IconButton
              size="small"
              onClick={handleCloseAllTrays}
              sx={{
                position: "absolute",
                top: 14,
                right: 14,
                zIndex: 10,
                width: 28,
                height: 28,
                bgcolor: controlBg,
                color: "text.primary",
                "&:hover": {
                  bgcolor: controlHoverBg,
                },
              }}
            >
              <CloseRounded fontSize="small" />
            </IconButton>
          </Tooltip>

          {visibleTrays.length > 1 && (
            <>
              <Tooltip title="上一位玩家" placement="right" disableInteractive>
                <IconButton
                  size="small"
                  onClick={handlePrevPlayer}
                  sx={{
                    position: "absolute",
                    left: 14,
                    top: "125px",
                    transform: "translateY(-50%)",
                    zIndex: 10,
                    width: 28,
                    height: 28,
                    bgcolor: controlBg,
                    color: "text.primary",
                    "&:hover": {
                      bgcolor: controlHoverBg,
                    },
                  }}
                >
                  <ChevronLeftRounded fontSize="small" />
                </IconButton>
              </Tooltip>

              <Tooltip title="下一位玩家" placement="left" disableInteractive>
                <IconButton
                  size="small"
                  onClick={handleNextPlayer}
                  sx={{
                    position: "absolute",
                    right: 14,
                    top: "125px",
                    transform: "translateY(-50%)",
                    zIndex: 10,
                    width: 28,
                    height: 28,
                    bgcolor: controlBg,
                    color: "text.primary",
                    "&:hover": {
                      bgcolor: controlHoverBg,
                    },
                  }}
                >
                  <ChevronRightRounded fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </>
      )}
    </Box>
  );
}