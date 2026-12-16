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
import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";

import environment from "../environment.hdr";
import { PopoverTray } from "./PopoverTray";
import { PlayerDiceRoll } from "./PlayerDiceRoll";
import { AnimatedPlayerCamera } from "./AnimatedPlayerCamera";
import { usePlayerDice } from "./usePlayerDice";
import { AudioListenerProvider } from "../audio/AudioListenerProvider";
import { Tray } from "../tray/Tray";
import { TraySuspense } from "../tray/TraySuspense";
import { getPluginId } from "./getPluginId";
import { RoomRollHistory } from "../controls/history";
import { DiceRoll } from "../types/DiceRoll";
import { DiceThrow } from "../types/DiceThrow";
import { DiceTransform } from "../types/DiceTransform";
import {
  evaluateCriticalFromGroups,
  loadRoomRollsFromDb,
  saveRollsBatchToDb,
  saveRollToDb,
} from "../controls/historyDb";
import { usePreferencesStore } from "../controls/preferencesStore";
import { playCriticalSound } from "../controls/CriticalEffectOverlay";
import {
  SESSION_SUMMARY_STORAGE_KEY,
  SessionSummaryPayload,
} from "../controls/sessionSummary";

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

function SharedRemoteDiceStage({
  player,
  visible,
}: {
  player?: Player;
  visible: boolean;
}) {
  const trayVolume = usePreferencesStore((state) => state.trayVolume);
  const { finishedRolling, finishedRollTransforms } = usePlayerDice(player);

  return (
    <Box
      component="div"
      sx={{
        position: "absolute",
        top: "9px",
        left: "9px",
        width: "248px",
        height: "250px",
        borderTopLeftRadius: "31px",
        borderTopRightRadius: "31px",
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        overflow: "hidden",
        zIndex: 3,
        pointerEvents: "none",
        bgcolor: "transparent",
        opacity: visible ? 1 : 0,
        transition: "opacity 140ms ease-out",
      }}
    >
      <TraySuspense>
        <Canvas frameloop="demand">
          <AudioListenerProvider volume={trayVolume}>
            <Environment files={environment} />
            <Tray />
            {visible && player && <PlayerDiceRoll key={player.connectionId} player={player} />}
            <AnimatedPlayerCamera
              rollTransforms={
                visible && finishedRolling ? finishedRollTransforms : undefined
              }
            />
          </AudioListenerProvider>
        </Canvas>
      </TraySuspense>
    </Box>
  );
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
  const seenRollIdsByConnRef = useRef<Record<string, Set<string>>>({});
  const processedHistoryIdsRef = useRef<Set<string>>(new Set());

  const recordConnRollId = useCallback((connectionId: string, rollId: string) => {
    let seen = seenRollIdsByConnRef.current[connectionId];
    if (!seen) {
      seen = new Set<string>();
      seenRollIdsByConnRef.current[connectionId] = seen;
    }
    seen.add(rollId);
    if (seen.size > 24) {
      const oldest = seen.values().next().value;
      if (oldest) seen.delete(oldest);
    }
  }, []);

  const activatePlayerTray = useCallback(
    (connectionId: string, rollId: string) => {
      lastSeenRollIdRef.current[connectionId] = rollId;
      recordConnRollId(connectionId, rollId);
      setRollIds((prev) => ({
        ...prev,
        [connectionId]: rollId,
      }));
      setVisibleTrays((prev) => [
        ...prev.filter((id) => id !== connectionId),
        connectionId,
      ]);
      setActiveConnectionId(connectionId);
    },
    [recordConnRollId]
  );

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

      // Ignore older player.metadata snapshots that arrive after a newer popover-roll broadcast
      const seen = seenRollIdsByConnRef.current[player.connectionId];
      if (
        resolvedRollId &&
        seen?.has(resolvedRollId) &&
        lastSeenRollIdRef.current[player.connectionId] !== resolvedRollId
      ) {
        return;
      }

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

  // Always-on broadcast history collector, zero-metadata catch-up, and remote critical audio
  useEffect(() => {
    const historyKey = getPluginId("rollHistory");
    let isMounted = true;
    let role: "GM" | "PLAYER" = "PLAYER";
    let myPlayerId = "";
    let lastCatchupSentAt = 0;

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

      await saveRollToDb(OBR.room.id, normalizedEntry, true);

      const isRemoteRoll = Boolean(myPlayerId) && entry.playerId !== myPlayerId;
      if (triggerAudio && isRemoteRoll && resolvedCrit) {
        const prefs = usePreferencesStore.getState();
        if (prefs.effectIntensity !== "off") {
          playCriticalSound(resolvedCrit, prefs.critVolume, entry.critTheme || prefs.effectTheme, {
            isSpecial: Boolean(entry.isSpecialCrit),
          });
        }
      }
    };

    const initAlwaysOnSync = async () => {
      const [currentRole, playerId, roomMeta] = await Promise.all([
        OBR.player.getRole(),
        OBR.player.getId(),
        OBR.room.getMetadata(),
      ]);
      if (!isMounted) return;
      role = currentRole;
      myPlayerId = playerId;

      // Migrate any legacy room metadata history into IndexedDB and clear the key to free room quota
      const legacyBuffer = roomMeta[historyKey];
      if (Array.isArray(legacyBuffer) && legacyBuffer.length > 0) {
        const list = legacyBuffer as RoomRollHistory[];
        list.forEach((item) => {
          if (item?.id) trackProcessedId(item.id);
        });
        await saveRollsBatchToDb(OBR.room.id, list, true);
      }

      if (currentRole === "GM" && roomMeta[historyKey] !== undefined) {
        OBR.room.setMetadata({ [historyKey]: undefined }).catch(() => {});
      }

      // Ask GM for recent public rolls via broadcast without touching room metadata
      if (currentRole !== "GM") {
        OBR.broadcast
          .sendMessage(
            getPluginId("roll-history-request"),
            { requesterId: playerId },
            { destination: "REMOTE" }
          )
          .catch(() => {});
      }
    };

    initAlwaysOnSync();

    const unsubRole = OBR.player.onChange((player) => {
      role = player.role;
      myPlayerId = player.id;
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

    const unsubBatchSync = OBR.broadcast.onMessage(
      getPluginId("roll-history-sync-batch"),
      (event) => {
        const entries = event.data as RoomRollHistory[];
        if (!Array.isArray(entries) || entries.length === 0) return;
        entries.forEach((item) => {
          if (item?.id) trackProcessedId(item.id);
        });
        saveRollsBatchToDb(OBR.room.id, entries, true);
      }
    );

    // GM automatically replies to late joiners with UTF-8 byte-safe chunks (< 10KB each)
    const unsubHistoryReq = OBR.broadcast.onMessage(
      getPluginId("roll-history-request"),
      async () => {
        if (role !== "GM") return;
        const now = Date.now();
        if (now - lastCatchupSentAt < 1500) return;
        lastCatchupSentAt = now;

        const rows = await loadRoomRollsFromDb(OBR.room.id, 200);
        const recentPublic = rows.filter((item) => !item.hidden).slice(-45);
        if (recentPublic.length === 0) return;

        let batch: RoomRollHistory[] = [];
        let batchBytes = 2;
        for (const row of recentPublic) {
          const rowBytes = new Blob([JSON.stringify(row)]).size + 1;
          if (batch.length > 0 && (batchBytes + rowBytes > 10000 || batch.length >= 12)) {
            await OBR.broadcast
              .sendMessage(getPluginId("roll-history-sync-batch"), batch, {
                destination: "REMOTE",
              })
              .catch(() => {});
            batch = [];
            batchBytes = 2;
          }
          batch.push(row);
          batchBytes += rowBytes;
        }
        if (batch.length > 0) {
          await OBR.broadcast
            .sendMessage(getPluginId("roll-history-sync-batch"), batch, {
              destination: "REMOTE",
            })
            .catch(() => {});
        }
      }
    );

    const unsubSummary = OBR.broadcast.onMessage(
      getPluginId("session-summary-show"),
      (event) => {
        const payload = event.data as SessionSummaryPayload;
        if (!payload || !Array.isArray(payload.players)) return;
        try {
          localStorage.setItem(SESSION_SUMMARY_STORAGE_KEY, JSON.stringify(payload));
        } catch {
          // Ignore storage issues
        }
        OBR.modal.open({
          id: getPluginId("session-summary"),
          url: `/popover.html?mode=summary&t=${payload.generatedAt || Date.now()}`,
          width: 500,
          height: 560,
        });
      }
    );

    return () => {
      isMounted = false;
      unsubRole();
      unsubBroadcast();
      unsubBatchSync();
      unsubHistoryReq();
      unsubSummary();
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

  const activePlayer = useMemo(() => {
    if (!activeConnectionId || !visibleTrays.includes(activeConnectionId)) {
      return undefined;
    }
    return renderedPlayers.find((p) => p.connectionId === activeConnectionId);
  }, [renderedPlayers, activeConnectionId, visibleTrays]);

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
      {/* Single persistent warmed-up WebGL stage shared across all remote players */}
      <SharedRemoteDiceStage player={activePlayer} visible={!hidden && Boolean(activePlayer)} />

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