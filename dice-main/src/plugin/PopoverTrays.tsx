// File: src/plugin/PopoverTrays.tsx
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
import {
  compactRollForRoomBuffer,
  evaluateCriticalFromGroups,
  saveRollsBatchToDb,
  saveRollToDb,
} from "../controls/historyDb";
import { usePreferencesStore } from "../controls/preferencesStore";
import { playCriticalSound } from "../controls/CriticalEffectOverlay";

const ROOM_BUFFER_LIMIT = 8;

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
  const processedHistoryIdsRef = useRef<Set<string>>(new Set());
  const gmRoomBufferRef = useRef<RoomRollHistory[]>([]);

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

  // Listen for live 3D popover snapshots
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

  useEffect(() => {
    const playerIds = players.map((p) => p.connectionId);
    setVisibleTrays((visible) =>
      visible.filter((id) => playerIds.includes(id))
    );
  }, [players]);

  useEffect(() => {
    if (visibleTrays.length === 0) {
      setActiveConnectionId(null);
    } else if (!activeConnectionId || !visibleTrays.includes(activeConnectionId)) {
      setActiveConnectionId(visibleTrays[visibleTrays.length - 1]);
    }
  }, [visibleTrays, activeConnectionId]);

  // Always-on history collector, GM catch-up buffer manager, and global critical audio engine
  useEffect(() => {
    const historyKey = getPluginId("rollHistory");
    let isMounted = true;
    let role: "GM" | "PLAYER" = "PLAYER";

    const trackProcessedId = (id: string) => {
      const set = processedHistoryIdsRef.current;
      if (set.has(id)) return false;
      set.add(id);
      if (set.size > 300) {
        const first = set.values().next().value;
        if (first) set.delete(first);
      }
      return true;
    };

    const handleIncomingRollEntry = async (entry: RoomRollHistory, triggerAudio: boolean) => {
      if (!entry || !entry.id) return;
      const isNew = trackProcessedId(entry.id);
      if (!isNew) return;

      const resolvedCrit =
        entry.criticalStatus !== undefined
          ? entry.criticalStatus
          : evaluateCriticalFromGroups(entry.groups, entry.dice, entry.combination);

      const normalizedEntry: RoomRollHistory = {
        ...entry,
        criticalStatus: resolvedCrit,
      };

      // Always store in local IndexedDB regardless of whether sidebar is open
      await saveRollToDb(OBR.room.id, normalizedEntry, true);

      // Play global critical stinger for everyone on public rolls
      if (triggerAudio && resolvedCrit) {
        const prefs = usePreferencesStore.getState();
        if (prefs.effectIntensity !== "off") {
          playCriticalSound(resolvedCrit, prefs.critVolume);
        }
      }

      // GM maintains a tiny catch-up buffer in room metadata for late joiners
      if (role === "GM" && !normalizedEntry.hidden) {
        const alreadyInBuffer = gmRoomBufferRef.current.some(
          (item) => item.id === normalizedEntry.id
        );
        if (!alreadyInBuffer) {
          const compact = compactRollForRoomBuffer(normalizedEntry);
          const nextBuffer = [...gmRoomBufferRef.current, compact].slice(-ROOM_BUFFER_LIMIT);
          gmRoomBufferRef.current = nextBuffer;
          OBR.room.setMetadata({ [historyKey]: nextBuffer }).catch(() => {});
        }
      }
    };

    const initAlwaysOnSync = async () => {
      const [currentRole, roomMeta] = await Promise.all([
        OBR.player.getRole(),
        OBR.room.getMetadata(),
      ]);
      if (!isMounted) return;
      role = currentRole;

      const initialBuffer = roomMeta[historyKey];
      if (Array.isArray(initialBuffer) && initialBuffer.length > 0) {
        const list = initialBuffer as RoomRollHistory[];
        gmRoomBufferRef.current = list;
        list.forEach((item) => {
          if (item?.id) processedHistoryIdsRef.current.add(item.id);
        });
        await saveRollsBatchToDb(OBR.room.id, list, true);
      }
    };

    initAlwaysOnSync();

    const unsubRole = OBR.player.onChange((player) => {
      role = player.role;
    });

    const unsubRoom = OBR.room.onMetadataChange((metadata) => {
      const buffer = metadata[historyKey];
      if (!Array.isArray(buffer) || buffer.length === 0) return;
      const list = buffer as RoomRollHistory[];
      gmRoomBufferRef.current = list;
      const unseen = list.filter((item) => item?.id && !processedHistoryIdsRef.current.has(item.id));
      if (unseen.length > 0) {
        unseen.forEach((item) => trackProcessedId(item.id));
        saveRollsBatchToDb(OBR.room.id, unseen, true);
      }
    });

    const unsubBroadcast = OBR.broadcast.onMessage(
      getPluginId("roll-history-add"),
      (event) => {
        const entry = event.data as RoomRollHistory;
        if (entry) {
          handleIncomingRollEntry(entry, true);
        }
      }
    );

    // Receive bulk history resync batches pushed by GM
    const unsubBatchSync = OBR.broadcast.onMessage(
      getPluginId("roll-history-sync-batch"),
      (event) => {
        const entries = event.data as RoomRollHistory[];
        if (!Array.isArray(entries) || entries.length === 0) return;
        entries.forEach((item) => {
          if (item?.id) processedHistoryIdsRef.current.add(item.id);
        });
        saveRollsBatchToDb(OBR.room.id, entries, true);
      }
    );

    return () => {
      isMounted = false;
      unsubRole();
      unsubRoom();
      unsubBroadcast();
      unsubBatchSync();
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

  const renderedPlayers = useMemo(() => {
    return players.map((p) => cachedPlayers[p.connectionId] || p);
  }, [players, cachedPlayers]);

  const hidden = visibleTrays.length === 0;

  useEffect(() => {
    if (hidden) {
      OBR.popover.setHeight(getPluginId("popover"), 0);
      OBR.popover.setWidth(getPluginId("popover"), 0);
    } else {
      OBR.popover.setHeight(getPluginId("popover"), 314);
      OBR.popover.setWidth(getPluginId("popover"), 266);
    }
  }, [hidden]);

  const controlBg =
    theme.palette.mode === "dark"
      ? "rgba(30, 34, 49, 0.78)"
      : "rgba(255, 255, 255, 0.88)";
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
                zIndex: 35,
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
                    zIndex: 35,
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
                    zIndex: 35,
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