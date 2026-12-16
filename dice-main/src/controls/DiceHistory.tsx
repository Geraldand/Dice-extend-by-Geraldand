// File: src/controls/DiceHistory.tsx
import React, { useState, useEffect, useMemo } from "react";
import OBR from "@owlbear-rodeo/sdk";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Popover from "@mui/material/Popover";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import Button from "@mui/material/Button";

import HistoryIcon from "@mui/icons-material/SavedSearchRounded";
import NoHistoryIcon from "@mui/icons-material/ManageSearchRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import ReplayIcon from "@mui/icons-material/ReplayRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineRounded";
import DownloadIcon from "@mui/icons-material/DownloadRounded";
import SyncIcon from "@mui/icons-material/SyncRounded";
import SearchIcon from "@mui/icons-material/SearchRounded";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOffRounded";

import { useTheme } from "@mui/material/styles";
import { getPluginId } from "../plugin/getPluginId";
import { RoomRollHistory, DiceGroupHistory } from "./history";
import { DicePreview } from "../previews/DicePreview";
import {
  clearRoomRollsInDb,
  evaluateCriticalFromGroups,
  loadRoomRollsFromDb,
  subscribeLocalHistorySync,
} from "./historyDb";
import { Advantage, useDiceControlsStore } from "./store";
import { useDiceRollStore } from "../dice/store";

type FilterMode = "all" | "crit" | "fumble" | "hidden";

function formatShortTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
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

function CompactDiceRow({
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
    if (combination === "HIGHEST") sortedDice.sort((a, b) => b.value - a.value);
    else sortedDice.sort((a, b) => a.value - b.value);
    if (sortedDice.length >= 2) discardedId = sortedDice[sortedDice.length - 1].id;
  }

  const groupPrefix = group.sign === -1 ? "-" : groupIdx > 0 ? "+" : "";

  return (
    <React.Fragment>
      {groupPrefix && (
        <Typography
          variant="caption"
          sx={{
            color: group.sign === -1 ? "#fb7185" : "text.secondary",
            mx: 0.15,
            fontWeight: 700,
          }}
        >
          {groupPrefix}
        </Typography>
      )}
      {sortedDice.map((d, i) => {
        const isDiscarded = d.id === discardedId;
        const isAdvantagePair =
          (combination === "HIGHEST" || combination === "LOWEST") &&
          sortedDice.length >= 2 &&
          i < sortedDice.length - 1;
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
            gap={0.25}
            alignItems="center"
            sx={{ opacity: isDiscarded ? 0.38 : 1 }}
          >
            <DicePreview diceStyle={d.style} diceType={d.type} size="small" />
            <Typography
              variant="caption"
              sx={{
                color: isNat20 ? "#fbbf24" : isNat1 ? "#f87171" : "text.primary",
                textDecoration: isDiscarded ? "line-through" : "none",
                fontWeight: isNat20 || isNat1 ? 900 : 700,
                fontSize: "0.78rem",
              }}
            >
              {displayValue}
            </Typography>
            {i < sortedDice.length - 1 && (
              <Typography variant="caption" sx={{ color: "text.secondary", mx: 0.1 }}>
                {separator}
              </Typography>
            )}
          </Stack>
        );
      })}
    </React.Fragment>
  );
}

function CompactHistoryRow({
  log,
  onReroll,
}: {
  log: RoomRollHistory;
  onReroll: (log: RoomRollHistory) => void;
}) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const groups = normalizeGroups(log);
  if (groups.length === 0) return null;

  const critStatus =
    log.criticalStatus !== undefined
      ? log.criticalStatus
      : evaluateCriticalFromGroups(groups);

  const hasAdv = groups.some((g) => g.combination === "HIGHEST");
  const hasDis = groups.some((g) => g.combination === "LOWEST");

  return (
    <Box
      component="div"
      sx={{
        px: 1.1,
        py: 0.85,
        borderRadius: "12px",
        bgcolor: isDark ? "rgba(255, 255, 255, 0.035)" : "rgba(15, 23, 42, 0.035)",
        borderLeft:
          critStatus === "SUCCESS"
            ? "3px solid #fbbf24"
            : critStatus === "FAILURE"
            ? "3px solid #f87171"
            : "3px solid transparent",
        display: "flex",
        flexDirection: "column",
        gap: 0.45,
      }}
    >
      {/* Line 1: Name + Label + Mode + Time */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.5}>
        <Stack direction="row" alignItems="center" gap={0.5} sx={{ minWidth: 0, flex: 1 }}>
          <Box
            component="span"
            sx={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              bgcolor: log.playerColor || "primary.main",
              flexShrink: 0,
            }}
          />
          <Typography variant="caption" fontWeight={800} sx={{ fontSize: "0.75rem" }} noWrap>
            {log.characterName || log.playerName}
          </Typography>
          {log.label && (
            <Typography
              variant="caption"
              sx={{
                px: 0.7,
                py: 0.05,
                borderRadius: "9999px",
                fontSize: "0.65rem",
                fontWeight: 700,
                bgcolor: isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.07)",
                color: "text.secondary",
                flexShrink: 0,
              }}
            >
              {log.label}
            </Typography>
          )}
          {hasAdv && (
            <Typography variant="caption" sx={{ fontSize: "0.65rem", fontWeight: 900, color: "#34d399", flexShrink: 0 }}>
              優
            </Typography>
          )}
          {hasDis && (
            <Typography variant="caption" sx={{ fontSize: "0.65rem", fontWeight: 900, color: "#fb7185", flexShrink: 0 }}>
              劣
            </Typography>
          )}
          {log.hidden && (
            <VisibilityOffIcon sx={{ fontSize: 12, color: "text.secondary", flexShrink: 0 }} />
          )}
        </Stack>

        <Typography
          variant="caption"
          sx={{ color: "text.secondary", fontFamily: "monospace", fontSize: "0.66rem", flexShrink: 0 }}
        >
          {formatShortTime(log.timestamp)}
        </Typography>
      </Stack>

      {/* Line 2: Compact Dice Values + Total + Reroll */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={0.5}>
        <Stack direction="row" flexWrap="wrap" gap={0.35} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
          {groups.map((group, groupIdx) => (
            <CompactDiceRow key={groupIdx} group={group} groupIdx={groupIdx} />
          ))}
          {log.bonus !== 0 && (
            <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 700, fontSize: "0.75rem", ml: 0.2 }}>
              {log.bonus > 0 ? `+${log.bonus}` : log.bonus}
            </Typography>
          )}
          {Array.isArray(log.modifiers) && log.modifiers.length > 0 && (
            <Typography
              variant="caption"
              sx={{
                px: 0.55,
                py: 0.05,
                borderRadius: "9999px",
                fontSize: "0.62rem",
                fontWeight: 700,
                bgcolor: "rgba(156,129,216,0.22)",
                color: "#d8b4fe",
                ml: 0.25,
              }}
              noWrap
            >
              {log.modifiers.map((m) => m.source).slice(0, 2).join("・")}
              {log.modifiers.length > 2 ? ` +${log.modifiers.length - 2}` : ""}
            </Typography>
          )}
        </Stack>

        <Stack direction="row" alignItems="center" gap={0.5} sx={{ flexShrink: 0 }}>
          {critStatus === "SUCCESS" && (
            <Typography variant="caption" sx={{ color: "#fbbf24", fontWeight: 900, fontSize: "0.68rem" }}>
              大成功
            </Typography>
          )}
          {critStatus === "FAILURE" && (
            <Typography variant="caption" sx={{ color: "#f87171", fontWeight: 900, fontSize: "0.68rem" }}>
              大失敗
            </Typography>
          )}
          <Typography
            variant="body2"
            sx={{
              fontWeight: 900,
              fontSize: "0.92rem",
              color:
                critStatus === "SUCCESS"
                  ? "#fbbf24"
                  : critStatus === "FAILURE"
                  ? "#f87171"
                  : "text.primary",
            }}
          >
            ={log.total}
          </Typography>
          <Tooltip title="原公式重擲" disableInteractive>
            <IconButton
              size="small"
              onClick={() => onReroll(log)}
              sx={{ p: 0.3, color: "text.secondary", "&:hover": { color: "primary.main" } }}
            >
              <ReplayIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>
    </Box>
  );
}

export function DiceHistory() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const [historyLog, setHistoryLog] = useState<RoomRollHistory[]>([]);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isGM, setIsGM] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2000);
  };

  useEffect(() => {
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
      const [role, dbRows] = await Promise.all([
        OBR.player.getRole(),
        loadRoomRollsFromDb(OBR.room.id, 1000),
      ]);
      if (!isMounted) return;
      setIsGM(role === "GM");
      setHistoryLog(dbRows);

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

      unsubscribeBroadcast = OBR.broadcast.onMessage(
        getPluginId("roll-history-add"),
        (event) => {
          const entry = event.data as RoomRollHistory;
          if (entry && entry.id && isMounted) {
            // PopoverTrays persists incoming broadcast rolls; only update UI state here to avoid concurrent IDB writes
            setHistoryLog((prev) => mergeList(prev, [entry]));
          }
        }
      );

      unsubscribeBatch = OBR.broadcast.onMessage(
        getPluginId("roll-history-sync-batch"),
        (event) => {
          const entries = event.data as RoomRollHistory[];
          if (Array.isArray(entries) && entries.length > 0 && isMounted) {
            setHistoryLog((prev) => mergeList(prev, entries));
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

  function handleRerollFromHistory(log: RoomRollHistory) {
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
        if (grp.dice.length > 0) addDieType(grp.dice[0].type);
      } else {
        for (const d of grp.dice) addDieType(d.type);
      }
    }

    useDiceRollStore.getState().clearRoll();
    useDiceControlsStore.setState({
      diceCounts: newCounts,
      diceBonus: log.bonus || 0,
      diceAdvantage: detectedAdv,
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
    showNotice(`已匯出 ${historyLog.length} 筆`);
  }

  async function handleGmBroadcastResync() {
    const publicEntries = historyLog.filter((item) => !item.hidden).slice(-80);
    if (publicEntries.length === 0) {
      showNotice("無公開紀錄可同步");
      return;
    }
    const chunkSize = 15;
    for (let i = 0; i < publicEntries.length; i += chunkSize) {
      await OBR.broadcast.sendMessage(
        getPluginId("roll-history-sync-batch"),
        publicEntries.slice(i, i + chunkSize),
        { destination: "REMOTE" }
      );
    }
    showNotice(`已補同步 ${publicEntries.length} 筆`);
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
    showNotice("已清空紀錄");
  }

  return (
    <>
      <Tooltip title="擲骰紀錄" placement="top" disableInteractive>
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
            width: 280,
            maxWidth: "calc(100vw - 72px)",
            maxHeight: "84vh",
            display: "flex",
            flexDirection: "column",
            borderRadius: "16px",
            bgcolor: isDark ? "#222639" : "background.paper",
            backgroundImage: "none",
            border: isDark
              ? "1px solid rgba(255, 255, 255, 0.1)"
              : "1px solid rgba(15, 23, 42, 0.1)",
            overflow: "hidden",
          },
        }}
      >
        {/* Compact Header */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            px: 1.5,
            py: 0.9,
            borderBottom: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(15,23,42,0.08)",
          }}
        >
          <Typography variant="subtitle2" fontWeight={900}>
            擲骰紀錄 ({historyLog.length})
          </Typography>

          <Stack direction="row" alignItems="center" gap={0.25}>
            <IconButton
              size="small"
              onClick={() => {
                setSearchOpen((p) => !p);
                if (searchOpen) setSearchQuery("");
              }}
              sx={{
                p: 0.4,
                color: searchOpen ? "primary.main" : "text.secondary",
              }}
            >
              <SearchIcon sx={{ fontSize: 16 }} />
            </IconButton>
            <IconButton size="small" onClick={() => setAnchorEl(null)} sx={{ p: 0.4 }}>
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Stack>
        </Stack>

        {notice && (
          <Box
            component="div"
            sx={{
              py: 0.4,
              bgcolor: "primary.main",
              color: "primary.contrastText",
              textAlign: "center",
              fontSize: "0.7rem",
              fontWeight: 800,
            }}
          >
            {notice}
          </Box>
        )}

        {/* Compact Filter Bar */}
        <Stack
          gap={0.6}
          sx={{
            px: 1.25,
            py: 0.75,
            borderBottom: isDark
              ? "1px solid rgba(255,255,255,0.06)"
              : "1px solid rgba(15,23,42,0.06)",
          }}
        >
          {searchOpen && (
            <Box
              component="div"
              sx={{
                px: 1.1,
                py: 0.25,
                borderRadius: "9999px",
                bgcolor: isDark ? "rgba(0,0,0,0.28)" : "rgba(15,23,42,0.06)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <InputBase
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋名字或檢定..."
                sx={{ fontSize: "0.74rem", flex: 1, fontWeight: 600 }}
              />
            </Box>
          )}

          <Stack direction="row" gap={0.5}>
            {[
              { id: "all", label: "全部" },
              { id: "crit", label: "大成功" },
              { id: "fumble", label: "大失敗" },
              { id: "hidden", label: "暗骰" },
            ].map((item) => {
              const active = filterMode === item.id;
              return (
                <Button
                  key={item.id}
                  size="small"
                  variant={active ? "contained" : "text"}
                  onClick={() => setFilterMode(item.id as FilterMode)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    py: 0.2,
                    px: 0.5,
                    borderRadius: "9999px",
                    fontSize: "0.68rem",
                    fontWeight: 800,
                  }}
                >
                  {item.label}
                </Button>
              );
            })}
          </Stack>
        </Stack>

        {/* Scrollable List (Scrollbar Hidden) */}
        <Box
          component="div"
          sx={{
            flex: 1,
            minHeight: 160,
            maxHeight: 380,
            overflowY: "auto",
            p: 1,
          }}
        >
          {filteredLog.length === 0 ? (
            <EmptyMessage />
          ) : (
            <Stack gap={0.65}>
              {filteredLog.map((log) => (
                <CompactHistoryRow
                  key={log.id}
                  log={log}
                  onReroll={handleRerollFromHistory}
                />
              ))}
            </Stack>
          )}
        </Box>

        {/* Compact Footer */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            px: 1.1,
            py: 0.7,
            borderTop: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(15,23,42,0.08)",
          }}
        >
          <Stack direction="row" gap={0.25}>
            <Tooltip title="匯出 JSON" disableInteractive>
              <span>
                <IconButton size="small" disabled={historyLog.length === 0} onClick={handleExportJson} sx={{ p: 0.45 }}>
                  <DownloadIcon sx={{ fontSize: 15 }} />
                </IconButton>
              </span>
            </Tooltip>
            {isGM && (
              <Tooltip title="補同步公開紀錄" disableInteractive>
                <span>
                  <IconButton size="small" disabled={historyLog.length === 0} onClick={handleGmBroadcastResync} sx={{ p: 0.45 }}>
                    <SyncIcon sx={{ fontSize: 15 }} />
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </Stack>

          <Button
            size="small"
            color={confirmClear ? "error" : "inherit"}
            variant={confirmClear ? "contained" : "text"}
            disabled={historyLog.length === 0}
            startIcon={<DeleteOutlineIcon sx={{ fontSize: "14px !important" }} />}
            onClick={handleClearHistory}
            sx={{
              borderRadius: "9999px",
              fontSize: "0.7rem",
              fontWeight: 800,
              px: 1.1,
              py: 0.25,
            }}
          >
            {confirmClear ? "確認清空" : "清空"}
          </Button>
        </Stack>
      </Popover>
    </>
  );
}

function EmptyMessage() {
  const theme = useTheme();
  return (
    <Stack sx={{ alignItems: "center", justifyContent: "center", gap: 0.5, py: 4 }}>
      <Box
        component="div"
        sx={{
          fontSize: "1.8rem",
          color:
            theme.palette.mode === "dark"
              ? "rgba(255, 255, 255, 0.4)"
              : "rgba(0, 0, 0, 0.4)",
          display: "flex",
        }}
      >
        <NoHistoryIcon />
      </Box>
      <Typography variant="caption" color="text.secondary" fontWeight={700}>
        尚無擲骰紀錄
      </Typography>
    </Stack>
  );
}