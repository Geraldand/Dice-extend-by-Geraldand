// File: src/controls/DiceHistory.tsx
import React, { useState, useEffect, useMemo } from "react";
import OBR from "@owlbear-rodeo/sdk";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Popover from "@mui/material/Popover";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";

import HistoryIcon from "@mui/icons-material/SavedSearchRounded";
import NoHistoryIcon from "@mui/icons-material/ManageSearchRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import ReplayIcon from "@mui/icons-material/ReplayRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineRounded";
import DownloadIcon from "@mui/icons-material/DownloadRounded";
import SyncIcon from "@mui/icons-material/SyncRounded";
import EqualizerIcon from "@mui/icons-material/EqualizerRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOffRounded";
import KeyboardDoubleArrowUpIcon from "@mui/icons-material/KeyboardDoubleArrowUpRounded";
import KeyboardDoubleArrowDownIcon from "@mui/icons-material/KeyboardDoubleArrowDownRounded";

import { useTheme } from "@mui/material/styles";
import { getPluginId } from "../plugin/getPluginId";
import { RoomRollHistory, DiceGroupHistory } from "./history";
import { DicePreview } from "../previews/DicePreview";
import {
  clearRoomRollsInDb,
  evaluateCriticalFromGroups,
  loadRoomRollsFromDb,
  saveRollsBatchToDb,
  saveRollToDb,
  subscribeLocalHistorySync,
} from "./historyDb";
import { Advantage, useDiceControlsStore } from "./store";
import { useDiceRollStore } from "../dice/store";
import {
  getCritFailureMeta,
  getCritSuccessMeta,
} from "./preferencesStore";

type FilterMode = "all" | "crit" | "fumble" | "hidden";
type HistoryTab = "log" | "stats";

function formatClockTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  } catch {
    return "";
  }
}

function normalizeGroups(log: RoomRollHistory): DiceGroupHistory[] {
  if (Array.isArray(log.groups) && log.groups.length > 0) return log.groups;
  if (Array.isArray(log.dice) && log.dice.length > 0) {
    let combination = log.combination;
    if (!combination && (log as any).advantage) {
      combination = (log as any).advantage === "ADVANTAGE" ? "HIGHEST" : "LOWEST";
    }
    return [{ combination: combination || "SUM", dice: log.dice }];
  }
  return [];
}

function DiceGroupRow({
  group,
  groupIdx,
}: {
  group: DiceGroupHistory;
  groupIdx: number;
}) {
  const combination = group.combination || "SUM";
  let discardedId: string | null = null;
  let sortedDice = [...group.dice];

  if (combination === "HIGHEST" || combination === "LOWEST") {
    const d20s = sortedDice.filter((d) => d.type === "D20");
    const others = sortedDice.filter((d) => d.type !== "D20");

    if (combination === "HIGHEST") {
      d20s.sort((a, b) => b.value - a.value);
    } else {
      d20s.sort((a, b) => a.value - b.value);
    }

    if (d20s.length >= 2) {
      discardedId = d20s[d20s.length - 1].id;
    }
    sortedDice = [...d20s, ...others];
  }

  return (
    <React.Fragment>
      {groupIdx > 0 && (
        <Typography
          variant="caption"
          sx={{ color: "text.secondary", mx: 0.25, fontWeight: "bold" }}
        >
          +
        </Typography>
      )}
      {sortedDice.map((d, i) => {
        const isDiscarded = d.id === discardedId;
        const isAdvantagePair =
          (combination === "HIGHEST" || combination === "LOWEST") &&
          d.type === "D20" &&
          sortedDice[i + 1]?.type === "D20";
        const separator = isAdvantagePair
          ? combination === "HIGHEST"
            ? ">"
            : "<"
          : "+";

        let displayValue = d.value;
        if (d.value === 0 && d.type === "D10") displayValue = 10;
        if (d.value === 0 && d.type === "D100") displayValue = 0;

        const isNat20 = d.type === "D20" && d.value === 20 && !isDiscarded;
        const isNat1 = d.type === "D20" && d.value === 1 && !isDiscarded;

        return (
          <Stack
            direction="row"
            key={`${d.id}-${i}`}
            gap={0.4}
            alignItems="center"
            sx={{ opacity: isDiscarded ? 0.42 : 1 }}
          >
            <Box
              component="div"
              sx={{
                display: "flex",
                alignItems: "center",
                borderRadius: "6px",
                p: "1px",
                border: d.tintColor ? `1px solid ${d.tintColor}` : "1px solid transparent",
              }}
            >
              <DicePreview diceStyle={d.style} diceType={d.type} size="small" />
            </Box>
            <Typography
              variant="body2"
              sx={{
                color: isNat20
                  ? "#fbbf24"
                  : isNat1
                  ? "#f87171"
                  : "text.primary",
                textDecoration: isDiscarded ? "line-through" : "none",
                fontWeight: isNat20 || isNat1 ? 900 : 700,
                fontSize: "0.85rem",
              }}
            >
              {displayValue}
            </Typography>
            {i < sortedDice.length - 1 && (
              <Typography
                variant="caption"
                sx={{ color: "text.secondary", mx: 0.15, fontWeight: "bold" }}
              >
                {separator}
              </Typography>
            )}
          </Stack>
        );
      })}
    </React.Fragment>
  );
}

function HistoryLogItem({
  log,
  onReroll,
}: {
  log: RoomRollHistory;
  onReroll: (log: RoomRollHistory, overrideAdv?: Advantage) => void;
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const groups = normalizeGroups(log);
  if (groups.length === 0) return null;

  const critStatus =
    log.criticalStatus !== undefined
      ? log.criticalStatus
      : evaluateCriticalFromGroups(groups);

  const critAccent =
    critStatus === "SUCCESS"
      ? getCritSuccessMeta(log.critTheme).primary
      : critStatus === "FAILURE"
      ? getCritFailureMeta(log.fumbleTheme).primary
      : undefined;

  const hasD20 = groups.some((g) => g.dice.some((d) => d.type === "D20"));
  const hasAdv = groups.some((g) => g.combination === "HIGHEST");
  const hasDis = groups.some((g) => g.combination === "LOWEST");

  return (
    <Box
      component="div"
      sx={{
        p: 1.25,
        borderRadius: "14px",
        bgcolor: isDark ? "rgba(255, 255, 255, 0.04)" : "rgba(15, 23, 42, 0.04)",
        border: critAccent
          ? `1.5px solid ${critAccent}`
          : isDark
          ? "1px solid rgba(255, 255, 255, 0.08)"
          : "1px solid rgba(15, 23, 42, 0.08)",
        boxShadow: critAccent ? `0 0 12px ${critAccent}33` : "none",
        display: "flex",
        flexDirection: "column",
        gap: 0.75,
      }}
    >
      {/* Header row: owner, label, hidden badge, clock */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.75}>
        <Stack direction="row" alignItems="center" gap={0.6} sx={{ minWidth: 0, flex: 1 }}>
          <Box
            component="span"
            sx={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              bgcolor: log.playerColor || "primary.main",
              flexShrink: 0,
            }}
          />
          <Typography
            variant="caption"
            sx={{
              color: log.characterName ? "text.primary" : log.playerColor || "text.primary",
              fontWeight: 800,
              fontSize: "0.78rem",
            }}
            noWrap
          >
            {log.characterName || log.playerName}
          </Typography>
          {log.characterName && log.playerName && log.characterName !== log.playerName && (
            <Typography
              variant="caption"
              sx={{ color: "text.secondary", fontSize: "0.68rem" }}
              noWrap
            >
              {log.playerName}
            </Typography>
          )}
          {log.hidden && (
            <Tooltip title="私密暗骰，僅自己可見" disableInteractive>
              <VisibilityOffIcon sx={{ fontSize: 13, color: "text.secondary", flexShrink: 0 }} />
            </Tooltip>
          )}
        </Stack>

        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontFamily: "monospace",
            fontSize: "0.68rem",
            flexShrink: 0,
          }}
        >
          {formatClockTime(log.timestamp)}
        </Typography>
      </Stack>

      {/* Optional check label & advantage/disadvantage tags */}
      {(log.label || hasAdv || hasDis) && (
        <Stack direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
          {log.label && (
            <Box
              component="span"
              sx={{
                px: 0.9,
                py: 0.15,
                borderRadius: "9999px",
                fontSize: "0.68rem",
                fontWeight: 800,
                bgcolor: isDark ? "rgba(187, 153, 255, 0.16)" : "rgba(99, 102, 241, 0.12)",
                color: "primary.main",
              }}
            >
              {log.label}
            </Box>
          )}
          {hasAdv && (
            <Box
              component="span"
              sx={{
                px: 0.8,
                py: 0.1,
                borderRadius: "9999px",
                fontSize: "0.65rem",
                fontWeight: 800,
                bgcolor: "rgba(16, 185, 129, 0.18)",
                color: "#34d399",
              }}
            >
              優勢
            </Box>
          )}
          {hasDis && (
            <Box
              component="span"
              sx={{
                px: 0.8,
                py: 0.1,
                borderRadius: "9999px",
                fontSize: "0.65rem",
                fontWeight: 800,
                bgcolor: "rgba(244, 63, 94, 0.18)",
                color: "#fb7185",
              }}
            >
              劣勢
            </Box>
          )}
        </Stack>
      )}

      {/* Rolled dice breakdown */}
      <Stack direction="row" flexWrap="wrap" gap={0.5} alignItems="center">
        {groups.map((group, groupIdx) => (
          <DiceGroupRow key={groupIdx} group={group} groupIdx={groupIdx} />
        ))}

        {log.bonus !== 0 && (
          <Stack direction="row" alignItems="center" gap={0.4} sx={{ height: "24px" }}>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.2, my: 0.4 }} />
            <Typography variant="body2" sx={{ color: "text.secondary", fontWeight: 700 }}>
              {log.bonus > 0 ? `+${log.bonus}` : log.bonus}
            </Typography>
          </Stack>
        )}
      </Stack>

      {/* Bottom row: total, critical badge, and quick reroll actions */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Stack direction="row" alignItems="center" gap={0.75}>
          <Typography
            variant="h6"
            sx={{
              fontWeight: 900,
              lineHeight: 1.15,
              color: critAccent || "text.primary",
            }}
          >
            = {log.total}
          </Typography>
          {critStatus === "SUCCESS" && (
            <Box
              component="span"
              sx={{
                px: 0.9,
                py: 0.15,
                borderRadius: "9999px",
                fontSize: "0.68rem",
                fontWeight: 900,
                bgcolor: `${critAccent}26`,
                color: critAccent,
                border: `1px solid ${critAccent}`,
              }}
            >
              大成功
            </Box>
          )}
          {critStatus === "FAILURE" && (
            <Box
              component="span"
              sx={{
                px: 0.9,
                py: 0.15,
                borderRadius: "9999px",
                fontSize: "0.68rem",
                fontWeight: 900,
                bgcolor: `${critAccent}26`,
                color: critAccent,
                border: `1px solid ${critAccent}`,
              }}
            >
              大失敗
            </Box>
          )}
        </Stack>

        <Stack direction="row" alignItems="center" gap={0.25}>
          <Tooltip title="帶入原公式重擲" disableInteractive>
            <IconButton
              size="small"
              onClick={() => onReroll(log)}
              sx={{ p: 0.45, color: "text.secondary", "&:hover": { color: "primary.main" } }}
            >
              <ReplayIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
          {hasD20 && (
            <>
              <Tooltip title="以優勢重擲" disableInteractive>
                <IconButton
                  size="small"
                  onClick={() => onReroll(log, "ADVANTAGE")}
                  sx={{ p: 0.45, color: "text.secondary", "&:hover": { color: "#34d399" } }}
                >
                  <KeyboardDoubleArrowUpIcon sx={{ fontSize: 15 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="以劣勢重擲" disableInteractive>
                <IconButton
                  size="small"
                  onClick={() => onReroll(log, "DISADVANTAGE")}
                  sx={{ p: 0.45, color: "text.secondary", "&:hover": { color: "#fb7185" } }}
                >
                  <KeyboardDoubleArrowDownIcon sx={{ fontSize: 15 }} />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}

interface PlayerStatRow {
  key: string;
  displayName: string;
  color: string;
  totalRolls: number;
  d20Count: number;
  d20Sum: number;
  critCount: number;
  fumbleCount: number;
  highestTotal: number;
}

function StatsOverview({ historyLog }: { historyLog: RoomRollHistory[] }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const { summary, players } = useMemo(() => {
    let totalD20Count = 0;
    let totalD20Sum = 0;
    let totalCrits = 0;
    let totalFumbles = 0;
    const map = new Map<string, PlayerStatRow>();

    for (const entry of historyLog) {
      const ownerName = entry.characterName || entry.playerName || "未知玩家";
      const rowKey = ownerName;
      let row = map.get(rowKey);
      if (!row) {
        row = {
          key: rowKey,
          displayName: ownerName,
          color: entry.playerColor || "#bb99ff",
          totalRolls: 0,
          d20Count: 0,
          d20Sum: 0,
          critCount: 0,
          fumbleCount: 0,
          highestTotal: entry.total,
        };
        map.set(rowKey, row);
      }

      row.totalRolls += 1;
      if (entry.total > row.highestTotal) row.highestTotal = entry.total;

      const groups = normalizeGroups(entry);
      const crit =
        entry.criticalStatus !== undefined
          ? entry.criticalStatus
          : evaluateCriticalFromGroups(groups);
      if (crit === "SUCCESS") {
        totalCrits += 1;
        row.critCount += 1;
      } else if (crit === "FAILURE") {
        totalFumbles += 1;
        row.fumbleCount += 1;
      }

      // Track effective D20 values for fair luck average
      for (const grp of groups) {
        const d20s = grp.dice.filter((d) => d.type === "D20");
        if (d20s.length === 0) continue;
        if (grp.combination === "HIGHEST" || grp.combination === "LOWEST") {
          const vals = d20s.map((d) => d.value || 0);
          const kept = grp.combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
          totalD20Count += 1;
          totalD20Sum += kept;
          row.d20Count += 1;
          row.d20Sum += kept;
        } else {
          for (const d of d20s) {
            totalD20Count += 1;
            totalD20Sum += d.value || 0;
            row.d20Count += 1;
            row.d20Sum += d.value || 0;
          }
        }
      }
    }

    const sortedPlayers = Array.from(map.values()).sort(
      (a, b) => b.totalRolls - a.totalRolls
    );

    return {
      summary: {
        totalRolls: historyLog.length,
        avgD20: totalD20Count > 0 ? (totalD20Sum / totalD20Count).toFixed(1) : "-",
        totalCrits,
        totalFumbles,
      },
      players: sortedPlayers,
    };
  }, [historyLog]);

  if (historyLog.length === 0) {
    return <EmptyMessage />;
  }

  return (
    <Stack gap={1.25}>
      <Box
        component="div"
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 0.75,
        }}
      >
        {[
          { label: "總擲骰", value: summary.totalRolls, color: "text.primary" },
          { label: "d20 均", value: summary.avgD20, color: "primary.main" },
          { label: "大成功", value: summary.totalCrits, color: "#fbbf24" },
          { label: "大失敗", value: summary.totalFumbles, color: "#f87171" },
        ].map((card) => (
          <Box
            key={card.label}
            component="div"
            sx={{
              p: 1,
              borderRadius: "12px",
              bgcolor: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)",
              textAlign: "center",
            }}
          >
            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.68rem", display: "block" }}>
              {card.label}
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 900, color: card.color, lineHeight: 1.2 }}>
              {card.value}
            </Typography>
          </Box>
        ))}
      </Box>

      <Stack gap={0.75}>
        {players.map((p) => {
          const avg = p.d20Count > 0 ? (p.d20Sum / p.d20Count).toFixed(1) : "-";
          return (
            <Box
              key={p.key}
              component="div"
              sx={{
                p: 1.1,
                borderRadius: "12px",
                bgcolor: isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)",
                border: isDark
                  ? "1px solid rgba(255,255,255,0.08)"
                  : "1px solid rgba(15,23,42,0.08)",
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.5}>
                <Stack direction="row" alignItems="center" gap={0.6} sx={{ minWidth: 0 }}>
                  <Box
                    component="span"
                    sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: p.color, flexShrink: 0 }}
                  />
                  <Typography variant="caption" sx={{ fontWeight: 800, fontSize: "0.8rem" }} noWrap>
                    {p.displayName}
                  </Typography>
                </Stack>
                <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 700 }}>
                  {p.totalRolls} 次
                </Typography>
              </Stack>

              <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem" }}>
                  d20 均 <strong style={{ color: "inherit" }}>{avg}</strong>
                </Typography>
                <Typography variant="caption" sx={{ color: "#fbbf24", fontWeight: 800, fontSize: "0.7rem" }}>
                  大成 {p.critCount}
                </Typography>
                <Typography variant="caption" sx={{ color: "#f87171", fontWeight: 800, fontSize: "0.7rem" }}>
                  大敗 {p.fumbleCount}
                </Typography>
                <Typography variant="caption" sx={{ color: "primary.main", fontWeight: 800, fontSize: "0.7rem" }}>
                  最高 {p.highestTotal}
                </Typography>
              </Stack>
            </Box>
          );
        })}
      </Stack>
    </Stack>
  );
}

export function DiceHistory() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const [historyLog, setHistoryLog] = useState<RoomRollHistory[]>([]);
  const [activeTab, setActiveTab] = useState<HistoryTab>("log");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isGM, setIsGM] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2200);
  };

  useEffect(() => {
    const historyKey = getPluginId("rollHistory");
    let unsubscribeRoom: (() => void) | undefined;
    let unsubscribeBroadcast: (() => void) | undefined;
    let unsubscribeBatch: (() => void) | undefined;
    let unsubscribeLocal: (() => void) | undefined;
    let isMounted = true;

    const mergeList = (
      prev: RoomRollHistory[],
      incoming: RoomRollHistory[]
    ): RoomRollHistory[] => {
      const map = new Map<string, RoomRollHistory>();
      for (const item of prev) {
        if (item && item.id) map.set(item.id, item);
      }
      for (const item of incoming) {
        if (item && item.id) map.set(item.id, item);
      }
      return Array.from(map.values())
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(-1000);
    };

    const initHistory = async () => {
      const [role, metadata, dbRows] = await Promise.all([
        OBR.player.getRole(),
        OBR.room.getMetadata(),
        loadRoomRollsFromDb(OBR.room.id, 1000),
      ]);
      if (!isMounted) return;
      setIsGM(role === "GM");

      const roomBuffer = Array.isArray(metadata[historyKey])
        ? (metadata[historyKey] as RoomRollHistory[])
        : [];
      const mergedInitial = mergeList(dbRows, roomBuffer);
      setHistoryLog(mergedInitial);

      if (roomBuffer.length > 0) {
        saveRollsBatchToDb(OBR.room.id, roomBuffer, false).catch(() => {});
      }

      unsubscribeLocal = subscribeLocalHistorySync((msg) => {
        if (!isMounted || msg.roomId !== OBR.room.id) return;
        if (msg.type === "ADD") {
          setHistoryLog((prev) => mergeList(prev, [msg.entry]));
        } else if (msg.type === "BATCH") {
          setHistoryLog((prev) => mergeList(prev, msg.entries));
        } else if (msg.type === "CLEAR") {
          setHistoryLog([]);
        }
      });

      unsubscribeRoom = OBR.room.onMetadataChange((newMeta) => {
        if (!isMounted) return;
        if (Array.isArray(newMeta[historyKey])) {
          const roomList = newMeta[historyKey] as RoomRollHistory[];
          setHistoryLog((prev) => mergeList(prev, roomList));
          saveRollsBatchToDb(OBR.room.id, roomList, false).catch(() => {});
        }
      });

      unsubscribeBroadcast = OBR.broadcast.onMessage(
        getPluginId("roll-history-add"),
        (event) => {
          const entry = event.data as RoomRollHistory;
          if (entry && entry.id && isMounted) {
            setHistoryLog((prev) => mergeList(prev, [entry]));
            saveRollToDb(OBR.room.id, entry, false).catch(() => {});
          }
        }
      );

      unsubscribeBatch = OBR.broadcast.onMessage(
        getPluginId("roll-history-sync-batch"),
        (event) => {
          const entries = event.data as RoomRollHistory[];
          if (Array.isArray(entries) && entries.length > 0 && isMounted) {
            setHistoryLog((prev) => mergeList(prev, entries));
            saveRollsBatchToDb(OBR.room.id, entries, false).catch(() => {});
          }
        }
      );
    };

    if (OBR.isReady) {
      initHistory();
    } else {
      OBR.onReady(initHistory);
    }

    return () => {
      isMounted = false;
      if (unsubscribeRoom) unsubscribeRoom();
      if (unsubscribeBroadcast) unsubscribeBroadcast();
      if (unsubscribeBatch) unsubscribeBatch();
      if (unsubscribeLocal) unsubscribeLocal();
    };
  }, []);

  const filteredLog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...historyLog]
      .reverse()
      .filter((entry) => {
        const groups = normalizeGroups(entry);
        const crit =
          entry.criticalStatus !== undefined
            ? entry.criticalStatus
            : evaluateCriticalFromGroups(groups);

        if (filterMode === "crit" && crit !== "SUCCESS") return false;
        if (filterMode === "fumble" && crit !== "FAILURE") return false;
        if (filterMode === "hidden" && !entry.hidden) return false;

        if (!q) return true;
        const haystack = `${entry.characterName || ""} ${entry.playerName || ""} ${
          entry.label || ""
        }`.toLowerCase();
        return haystack.includes(q);
      });
  }, [historyLog, filterMode, searchQuery]);

  // Load any historical formula back into the 3D dice tray ready to throw
  function handleRerollFromHistory(log: RoomRollHistory, overrideAdv?: Advantage) {
    const groups = normalizeGroups(log);
    const controls = useDiceControlsStore.getState();
    const newCounts = { ...controls.defaultDiceCounts };

    let detectedAdv: Advantage = null;

    const addDieType = (typeStr: string) => {
      const targetType = typeStr.toUpperCase();
      const matchedId = Object.keys(controls.diceById).find(
        (id) => controls.diceById[id].type.toUpperCase() === targetType
      );
      if (matchedId) {
        newCounts[matchedId] = (newCounts[matchedId] || 0) + 1;
      }
    };

    for (const grp of groups) {
      const hasD100 = grp.dice.some((d) => d.type === "D100");
      if (grp.combination === "HIGHEST") detectedAdv = "ADVANTAGE";
      else if (grp.combination === "LOWEST") detectedAdv = "DISADVANTAGE";

      if (hasD100) {
        const d100Count = grp.dice.filter((d) => d.type === "D100").length;
        const logicalCount =
          grp.combination === "HIGHEST" || grp.combination === "LOWEST"
            ? Math.max(1, Math.floor(d100Count / 2))
            : d100Count;
        for (let i = 0; i < logicalCount; i++) addDieType("D100");
      } else if (grp.combination === "HIGHEST" || grp.combination === "LOWEST") {
        if (grp.dice.length > 0) {
          addDieType(grp.dice[0].type);
        }
      } else {
        for (const d of grp.dice) {
          addDieType(d.type);
        }
      }
    }

    useDiceRollStore.getState().clearRoll();
    useDiceControlsStore.setState({
      diceCounts: newCounts,
      diceBonus: log.bonus || 0,
      diceAdvantage: overrideAdv !== undefined ? overrideAdv : detectedAdv,
      diceLabel: log.label || "",
      diceCharacterName: log.characterName || "",
    });
    setAnchorEl(null);
  }

  function handleExportJson() {
    if (historyLog.length === 0) return;
    const blob = new Blob([JSON.stringify(historyLog, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Dice_History_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`已匯出 ${historyLog.length} 筆紀錄`);
  }

  // GM broadcasts recent public history in chunks to catch up late joiners without touching room metadata
  async function handleGmBroadcastResync() {
    const publicEntries = historyLog.filter((item) => !item.hidden).slice(-80);
    if (publicEntries.length === 0) {
      showNotice("目前沒有公開紀錄可同步");
      return;
    }
    const chunkSize = 15;
    for (let i = 0; i < publicEntries.length; i += chunkSize) {
      const slice = publicEntries.slice(i, i + chunkSize);
      await OBR.broadcast.sendMessage(
        getPluginId("roll-history-sync-batch"),
        slice,
        { destination: "REMOTE" }
      );
    }
    showNotice(`已向全體補同步最近 ${publicEntries.length} 筆公開紀錄`);
  }

  async function handleClearHistory() {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    await clearRoomRollsInDb(OBR.room.id);
    setHistoryLog([]);
    if (isGM) {
      OBR.room.setMetadata({ [getPluginId("rollHistory")]: [] }).catch(() => {});
    }
    showNotice("已清空本房擲骰紀錄");
  }

  return (
    <>
      <Tooltip title="擲骰紀錄與統計" placement="top" disableInteractive>
        <IconButton
          aria-label="擲骰紀錄"
          id="history-button"
          aria-controls={open ? "history-popover" : undefined}
          aria-haspopup="true"
          aria-expanded={open ? "true" : undefined}
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => setAnchorEl(e.currentTarget)}
          sx={{ fontSize: "18px", color: "text.primary" }}
        >
          <HistoryIcon />
        </IconButton>
      </Tooltip>

      <Popover
        id="history-popover"
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{
          vertical: "center",
          horizontal: "right",
        }}
        transformOrigin={{
          vertical: "center",
          horizontal: "left",
        }}
        PaperProps={{
          sx: {
            ml: 1,
            width: 320,
            maxWidth: "calc(100vw - 76px)",
            maxHeight: "86vh",
            display: "flex",
            flexDirection: "column",
            borderRadius: "18px",
            bgcolor: isDark ? "#222639" : "background.paper",
            backgroundImage: "none",
            border: isDark
              ? "1px solid rgba(255, 255, 255, 0.12)"
              : "1px solid rgba(15, 23, 42, 0.12)",
            overflow: "hidden",
          },
        }}
      >
        {/* Top bar */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            px: 1.5,
            py: 1.1,
            borderBottom: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(15,23,42,0.08)",
          }}
        >
          <Stack direction="row" alignItems="center" gap={0.75}>
            <Button
              size="small"
              variant={activeTab === "log" ? "contained" : "text"}
              onClick={() => setActiveTab("log")}
              sx={{
                minWidth: 0,
                px: 1.4,
                py: 0.35,
                borderRadius: "9999px",
                fontSize: "0.75rem",
                fontWeight: 800,
              }}
            >
              紀錄 {historyLog.length}
            </Button>
            <Button
              size="small"
              variant={activeTab === "stats" ? "contained" : "text"}
              startIcon={<EqualizerIcon sx={{ fontSize: "14px !important" }} />}
              onClick={() => setActiveTab("stats")}
              sx={{
                minWidth: 0,
                px: 1.4,
                py: 0.35,
                borderRadius: "9999px",
                fontSize: "0.75rem",
                fontWeight: 800,
              }}
            >
              手氣統計
            </Button>
          </Stack>

          <IconButton size="small" onClick={() => setAnchorEl(null)}>
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Stack>

        {notice && (
          <Box
            component="div"
            sx={{
              px: 1.5,
              py: 0.5,
              bgcolor: "primary.main",
              color: "primary.contrastText",
              textAlign: "center",
              fontSize: "0.72rem",
              fontWeight: 800,
            }}
          >
            {notice}
          </Box>
        )}

        {/* Filter bar for Log tab */}
        {activeTab === "log" && (
          <Stack
            gap={0.75}
            sx={{
              px: 1.5,
              pt: 1,
              pb: 0.75,
              borderBottom: isDark
                ? "1px solid rgba(255,255,255,0.06)"
                : "1px solid rgba(15,23,42,0.06)",
            }}
          >
            <Stack
              direction="row"
              alignItems="center"
              gap={0.75}
              sx={{
                px: 1.25,
                py: 0.35,
                borderRadius: "9999px",
                bgcolor: isDark ? "rgba(0,0,0,0.28)" : "rgba(15,23,42,0.06)",
              }}
            >
              <SearchIcon sx={{ fontSize: 15, color: "text.secondary" }} />
              <InputBase
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋角色、玩家或檢定項目..."
                sx={{ fontSize: "0.76rem", flex: 1, fontWeight: 600 }}
              />
              {searchQuery && (
                <IconButton size="small" onClick={() => setSearchQuery("")} sx={{ p: 0.2 }}>
                  <CloseIcon sx={{ fontSize: 13 }} />
                </IconButton>
              )}
            </Stack>

            <Stack direction="row" gap={0.6} flexWrap="wrap">
              {[
                { id: "all", label: "全部" },
                { id: "crit", label: "大成功" },
                { id: "fumble", label: "大失敗" },
                { id: "hidden", label: "暗骰" },
              ].map((chip) => (
                <Chip
                  key={chip.id}
                  label={chip.label}
                  size="small"
                  onClick={() => setFilterMode(chip.id as FilterMode)}
                  color={filterMode === chip.id ? "primary" : "default"}
                  variant={filterMode === chip.id ? "filled" : "outlined"}
                  sx={{
                    height: 22,
                    fontSize: "0.7rem",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                />
              ))}
            </Stack>
          </Stack>
        )}

        {/* Scrollable content area */}
        <Box
          component="div"
          sx={{
            flex: 1,
            minHeight: 160,
            maxHeight: 360,
            overflowY: "auto",
            p: 1.25,
          }}
        >
          {activeTab === "log" ? (
            filteredLog.length === 0 ? (
              <EmptyMessage />
            ) : (
              <Stack gap={1}>
                {filteredLog.map((log) => (
                  <HistoryLogItem
                    key={log.id}
                    log={log}
                    onReroll={handleRerollFromHistory}
                  />
                ))}
              </Stack>
            )
          ) : (
            <StatsOverview historyLog={historyLog} />
          )}
        </Box>

        {/* Footer actions */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={0.5}
          sx={{
            px: 1.25,
            py: 0.85,
            borderTop: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(15,23,42,0.08)",
          }}
        >
          <Stack direction="row" gap={0.5}>
            <Tooltip title="匯出全部紀錄為 JSON" disableInteractive>
              <IconButton
                size="small"
                disabled={historyLog.length === 0}
                onClick={handleExportJson}
              >
                <DownloadIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
            {isGM && (
              <Tooltip title="將近期公開紀錄補同步給剛進房的玩家" disableInteractive>
                <IconButton
                  size="small"
                  disabled={historyLog.length === 0}
                  onClick={handleGmBroadcastResync}
                >
                  <SyncIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            )}
          </Stack>

          <Button
            size="small"
            color={confirmClear ? "error" : "inherit"}
            variant={confirmClear ? "contained" : "text"}
            disabled={historyLog.length === 0}
            startIcon={<DeleteOutlineIcon sx={{ fontSize: "15px !important" }} />}
            onClick={handleClearHistory}
            sx={{
              borderRadius: "9999px",
              fontSize: "0.72rem",
              fontWeight: 800,
              px: 1.25,
            }}
          >
            {confirmClear ? "再點確認清空" : "清空紀錄"}
          </Button>
        </Stack>
      </Popover>
    </>
  );
}

function EmptyMessage() {
  const theme = useTheme();

  return (
    <Stack
      sx={{
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 0.5,
        py: 4,
      }}
    >
      <Box
        component="div"
        sx={{
          fontSize: "2rem",
          color:
            theme.palette.mode === "dark"
              ? "rgba(255, 255, 255, 0.42)"
              : "rgba(0, 0, 0, 0.42)",
          display: "flex",
          p: 0.5,
        }}
      >
        <NoHistoryIcon />
      </Box>
      <Typography variant="body2" color="text.secondary" fontWeight={700}>
        尚無符合的擲骰紀錄
      </Typography>
    </Stack>
  );
}