import React, { useState, useEffect } from "react";
import OBR from "@owlbear-rodeo/sdk";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Menu from "@mui/material/Menu";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";

import HistoryIcon from "@mui/icons-material/SavedSearchRounded";
import NoHistoryIcon from "@mui/icons-material/ManageSearchRounded";

import { useTheme } from "@mui/material/styles";
import { getPluginId } from "../plugin/getPluginId";
import { RoomRollHistory, DiceGroupHistory } from "./history";
import { DicePreview } from "../previews/DicePreview";

// 1. 最內層元件：負責渲染單一群組的骰子與優劣勢比對，減輕 TypeScript 運算負擔
function DiceGroupRow({ group, groupIdx }: { group: DiceGroupHistory; groupIdx: number }) {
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
        <Typography lineHeight="28px" sx={{ color: "text.secondary", mx: 0.25 }}>
          +
        </Typography>
      )}
      {sortedDice.map((d, i) => {
        const isDiscarded = d.id === discardedId;

        const isAdvantagePair =
          (combination === "HIGHEST" || combination === "LOWEST") &&
          d.type === "D20" &&
          sortedDice[i + 1]?.type === "D20";

        const separator = isAdvantagePair ? (combination === "HIGHEST" ? ">" : "<") : "+";

        let displayValue = d.value;
        if (d.value === 0 && d.type === "D10") displayValue = 10;
        if (d.value === 0 && d.type === "D100") displayValue = 0;

        return (
          <Stack
            direction="row"
            key={d.id}
            gap={0.5}
            alignItems="center"
            sx={{ opacity: isDiscarded ? 0.4 : 1 }}
          >
            <DicePreview diceStyle={d.style} diceType={d.type} size="small" />
            <Typography
              lineHeight="28px"
              sx={{
                color: "text.primary",
                textDecoration: isDiscarded ? "line-through" : "none",
                fontWeight: "medium",
              }}
            >
              {displayValue}
            </Typography>
            {i < sortedDice.length - 1 && (
              <Typography lineHeight="28px" sx={{ color: "text.secondary", mx: 0.25 }}>
                {separator}
              </Typography>
            )}
          </Stack>
        );
      })}
    </React.Fragment>
  );
}

// 2. 中間層元件：負責處理單筆玩家擲骰歷史紀錄
function HistoryLogItem({ log }: { log: RoomRollHistory }) {
  if (!log) return null;

  let groups: DiceGroupHistory[] = log.groups || [];
  if (groups.length === 0 && Array.isArray(log.dice)) {
    let combination = log.combination;
    if (!combination && (log as any).advantage) {
      combination = (log as any).advantage === "ADVANTAGE" ? "HIGHEST" : "LOWEST";
    }
    groups = [
      {
        combination: combination || "SUM",
        dice: log.dice,
      },
    ];
  }

  if (groups.length === 0) return null;

  return (
    <Box
      sx={{
        borderBottom: "1px solid rgba(150, 150, 150, 0.2)",
        pb: 1,
        pt: 0.5,
      } as any}
    >
      <Typography
        variant="caption"
        sx={{
          color: log.playerColor,
          fontWeight: "bold",
          mb: 0.5,
          display: "block",
        }}
      >
        {log.playerName}
      </Typography>

      <Stack direction="row" flexWrap="wrap" gap={0.5} alignItems="center">
        {/* 這裡呼叫剛剛抽出來的最內層元件 */}
        {groups.map((group, groupIdx) => (
          <DiceGroupRow key={groupIdx} group={group} groupIdx={groupIdx} />
        ))}

        {log.bonus !== 0 && (
          <Stack direction="row" alignItems="center" gap={0.5} sx={{ height: "28px" }}>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.25, my: 0.5 }} />
            <Typography lineHeight="28px" sx={{ color: "text.primary", fontWeight: "medium" }}>
              {log.bonus > 0 ? `+${log.bonus}` : log.bonus}
            </Typography>
          </Stack>
        )}
      </Stack>

      <Stack direction="row" justifyContent="flex-start" mt={0.5}>
        <Typography variant="h6" lineHeight="28px" sx={{ color: "text.primary", fontWeight: "bold" }}>
          = {log.total}
        </Typography>
      </Stack>
    </Box>
  );
}

// 3. Top-level component: handles menu button and history data synchronization
export function DiceHistory() {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const [historyLog, setHistoryLog] = useState<RoomRollHistory[]>([]);

  useEffect(() => {
    const historyKey = getPluginId("rollHistory");
    let unsubscribeRoom: (() => void) | undefined;
    let unsubscribeBroadcast: (() => void) | undefined;

    const mergeHistory = (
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
        .slice(-3);
    };

    const initHistory = async () => {
      const metadata = await OBR.room.getMetadata();
      if (Array.isArray(metadata[historyKey])) {
        setHistoryLog(metadata[historyKey] as RoomRollHistory[]);
      }

      unsubscribeRoom = OBR.room.onMetadataChange((newMeta) => {
        if (Array.isArray(newMeta[historyKey])) {
          const roomList = newMeta[historyKey] as RoomRollHistory[];
          setHistoryLog((prev) => mergeHistory(prev, roomList));
        }
      });

      unsubscribeBroadcast = OBR.broadcast.onMessage(
        getPluginId("roll-history-add"),
        (event) => {
          const entry = event.data as RoomRollHistory;
          if (entry && entry.id) {
            setHistoryLog((prev) => mergeHistory(prev, [entry]));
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
      if (unsubscribeRoom) unsubscribeRoom();
      if (unsubscribeBroadcast) unsubscribeBroadcast();
    };
  }, []);

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    setAnchorEl(event.currentTarget);
  }

  function handleClose() {
    setAnchorEl(null);
  }

  return (
    <>
      <Tooltip title="擲骰紀錄" placement="top" disableInteractive>
        <IconButton
          aria-label="history"
          id="history-button"
          aria-controls={open ? "history-menu" : undefined}
          aria-haspopup="true"
          aria-expanded={open ? "true" : undefined}
          onClick={handleClick}
          sx={{ fontSize: "18px", color: "white" }}
        >
          <HistoryIcon />
        </IconButton>
      </Tooltip>
      <Menu
        id="history-menu"
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        MenuListProps={{
          "aria-labelledby": "history-button",
        }}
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
            maxHeight: "400px",
            width: "220px",
          },
        }}
      >
        <Stack sx={{ p: 1 }} gap={1}>
          {historyLog.length === 0 ? (
            <EmptyMessage />
          ) : (
            [...historyLog].reverse().map((log) => (
              <HistoryLogItem key={log.id} log={log} />
            ))
          )}
        </Stack>
      </Menu>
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
        pb: 1,
      }}
    >
      <Box
        component="div"
        sx={{
          fontSize: "2rem",
          color: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.46)" : "rgba(0, 0, 0, 0.46)",
          display: "flex",
          p: 1,
        }}
      >
        <NoHistoryIcon />
      </Box>
      <Typography variant="body2" color="text.secondary">
        尚無擲骰紀錄
      </Typography>
    </Stack>
  );
}