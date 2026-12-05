// File: src/controls/SessionSummaryModal.tsx
import { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Avatar from "@mui/material/Avatar";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/CloseRounded";
import { getPluginId } from "../plugin/getPluginId";
import {
  SESSION_SUMMARY_STORAGE_KEY,
  SessionSummaryPayload,
} from "./sessionSummary";

function PlayerBadgeAvatar({
  name,
  color,
  avatarUrl,
  size = 38,
}: {
  name: string;
  color: string;
  avatarUrl?: string;
  size?: number;
}) {
  const initial = (name || "?").trim().slice(0, 1).toUpperCase();
  return (
    <Avatar
      src={avatarUrl}
      alt={name}
      sx={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
        fontWeight: 900,
        bgcolor: color || "primary.main",
        color: "#0f172a",
        border: `2px solid ${color || "rgba(255,255,255,0.25)"}`,
        flexShrink: 0,
      }}
    >
      {initial}
    </Avatar>
  );
}

export function SessionSummaryModal() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const [summary, setSummary] = useState<SessionSummaryPayload | null>(null);

  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(SESSION_SUMMARY_STORAGE_KEY);
        if (raw) {
          setSummary(JSON.parse(raw) as SessionSummaryPayload);
        }
      } catch {
        setSummary(null);
      }
    };
    load();

    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_SUMMARY_STORAGE_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const handleClose = () => {
    OBR.modal.close(getPluginId("session-summary"));
  };

  if (!summary) {
    return (
      <Box
        component="div"
        sx={{
          width: "100vw",
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "background.paper",
          color: "text.secondary",
        }}
      >
        <Typography variant="body2" fontWeight={700}>
          尚無本場結算資料
        </Typography>
      </Box>
    );
  }

  // Only show metrics that actually occurred so zero counts never waste space
  const overviewCards: Array<{ label: string; value: string | number; color: string }> = [
    { label: "總擲骰", value: summary.totalRolls, color: "text.primary" },
  ];
  if (summary.partyAvgD20 !== null) {
    overviewCards.push({ label: "d20 均", value: summary.partyAvgD20, color: "primary.main" });
  }
  if (summary.totalHighRolls > 0) {
    overviewCards.push({ label: "高分表現", value: summary.totalHighRolls, color: "#34d399" });
  }
  if (summary.totalCrits > 0) {
    overviewCards.push({ label: "大成功", value: summary.totalCrits, color: "#fbbf24" });
  }
  if (summary.totalFumbles > 0) {
    overviewCards.push({ label: "大失敗", value: summary.totalFumbles, color: "#f87171" });
  }

  const getAccentColor = (accent: "gold" | "emerald" | "primary" | "sky") => {
    switch (accent) {
      case "gold":
        return "#fbbf24";
      case "emerald":
        return "#34d399";
      case "sky":
        return "#38bdf8";
      default:
        return theme.palette.primary.main;
    }
  };

  return (
    <Box
      component="div"
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: isDark ? "#1e2235" : "background.paper",
        color: "text.primary",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          px: 2.5,
          py: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Stack>
          <Typography variant="subtitle1" fontWeight={900}>
            冒險紀錄
          </Typography>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            共記錄 {summary.totalRolls} 次擲骰
          </Typography>
        </Stack>
        <IconButton size="small" onClick={handleClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Scrollable Body */}
      <Box
        component="div"
        sx={{
          flex: 1,
          overflowY: "auto",
          px: 2.5,
          py: 2,
        }}
      >
        <Stack gap={2.25}>
          {/* Dynamic positive overview strip */}
          <Box
            component="div"
            sx={{
              display: "grid",
              gridTemplateColumns: `repeat(${overviewCards.length}, 1fr)`,
              gap: 1,
            }}
          >
            {overviewCards.map((item) => (
              <Box
                key={item.label}
                component="div"
                sx={{
                  py: 1.1,
                  px: 0.75,
                  borderRadius: "14px",
                  bgcolor: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.045)",
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontSize: "0.68rem", display: "block", fontWeight: 700 }}
                >
                  {item.label}
                </Typography>
                <Typography
                  variant="h6"
                  sx={{ fontWeight: 900, color: item.color, lineHeight: 1.25 }}
                >
                  {item.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* Celebratory Spotlight Highlights */}
          {summary.highlights.length > 0 && (
            <Stack gap={0.85}>
              <Typography variant="caption" fontWeight={900} color="text.secondary">
                亮點！
              </Typography>
              <Box
                component="div"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: 1,
                }}
              >
                {summary.highlights.map((hl) => {
                  const accentColor = getAccentColor(hl.accent);
                  return (
                    <Stack
                      key={hl.title}
                      direction="row"
                      alignItems="center"
                      gap={1.1}
                      sx={{
                        p: 1.15,
                        borderRadius: "14px",
                        bgcolor: isDark
                          ? "rgba(255,255,255,0.045)"
                          : "rgba(15,23,42,0.04)",
                        border: `1px solid ${accentColor}44`,
                        boxShadow: `inset 0 0 16px ${accentColor}14`,
                        minWidth: 0,
                      }}
                    >
                      <PlayerBadgeAvatar
                        name={hl.winner}
                        color={hl.color}
                        avatarUrl={hl.avatarUrl}
                        size={36}
                      />
                      <Stack sx={{ minWidth: 0, flex: 1 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            color: accentColor,
                            fontWeight: 900,
                            fontSize: "0.66rem",
                            lineHeight: 1.2,
                          }}
                          noWrap
                        >
                          {hl.title}
                        </Typography>
                        <Typography
                          variant="body2"
                          fontWeight={900}
                          sx={{ lineHeight: 1.25, mt: 0.15 }}
                          noWrap
                        >
                          {hl.winner}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          fontWeight={700}
                          sx={{ fontSize: "0.68rem", lineHeight: 1.2 }}
                          noWrap
                        >
                          {hl.detail}
                        </Typography>
                      </Stack>
                    </Stack>
                  );
                })}
              </Box>
            </Stack>
          )}

          {/* Individual Player Encouraging Performance Cards */}
          <Stack gap={0.9}>
            <Typography variant="caption" fontWeight={900} color="text.secondary">
              冒險者紀錄
            </Typography>
            <Stack gap={1}>
              {summary.players.map((p) => {
                const barGradient =
                  p.critCount > 0
                    ? "linear-gradient(90deg, #34d399 0%, #fbbf24 100%)"
                    : `linear-gradient(90deg, ${theme.palette.primary.main} 0%, #34d399 100%)`;

                return (
                  <Box
                    key={p.displayName}
                    component="div"
                    sx={{
                      p: 1.35,
                      borderRadius: "16px",
                      bgcolor: isDark
                        ? "rgba(255,255,255,0.04)"
                        : "rgba(15,23,42,0.035)",
                      border:
                        p.critCount > 0
                          ? "1px solid rgba(251, 191, 36, 0.35)"
                          : `1px solid ${theme.palette.divider}`,
                      display: "flex",
                      flexDirection: "column",
                      gap: 1,
                    }}
                  >
                    {/* Top row: Avatar, Name, Positive Pills, Peak Roll */}
                    <Stack direction="row" alignItems="center" gap={1.25}>
                      <PlayerBadgeAvatar
                        name={p.displayName}
                        color={p.color}
                        avatarUrl={p.avatarUrl}
                        size={40}
                      />

                      <Stack sx={{ minWidth: 0, flex: 1 }} gap={0.35}>
                        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                          <Typography variant="body2" fontWeight={900} noWrap>
                            {p.displayName}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: "primary.main",
                              fontWeight: 900,
                              fontSize: "0.74rem",
                              flexShrink: 0,
                            }}
                          >
                            最高 {p.highestTotal}
                            {p.highestLabel ? `・${p.highestLabel}` : ""}
                          </Typography>
                        </Stack>

                        {/* Positive momentum visual bar */}
                        <Box
                          component="div"
                          sx={{
                            width: "100%",
                            height: 6,
                            borderRadius: "9999px",
                            bgcolor: isDark
                              ? "rgba(255,255,255,0.08)"
                              : "rgba(15,23,42,0.08)",
                            overflow: "hidden",
                          }}
                        >
                          <Box
                            component="div"
                            sx={{
                              width: `${p.momentumPercent}%`,
                              height: "100%",
                              borderRadius: "9999px",
                              background: barGradient,
                              transition: "width 400ms ease",
                            }}
                          />
                        </Box>
                      </Stack>
                    </Stack>

                    {/* Bottom row: Favorite Checks/Attacks + Dynamic Non-Zero Badges */}
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      flexWrap="wrap"
                      gap={0.65}
                    >
                      <Stack direction="row" flexWrap="wrap" gap={0.5} alignItems="center">
                        {p.topLabels.length > 0 ? (
                          p.topLabels.map((item) => (
                            <Box
                              key={item.label}
                              component="span"
                              sx={{
                                px: 0.9,
                                py: 0.18,
                                borderRadius: "9999px",
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                bgcolor: isDark
                                  ? "rgba(255,255,255,0.07)"
                                  : "rgba(15,23,42,0.06)",
                                color: "text.secondary",
                              }}
                            >
                              {item.label} ×{item.count}
                            </Box>
                          ))
                        ) : (
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.68rem" }}>
                            共擲 {p.totalRolls} 次
                          </Typography>
                        )}
                      </Stack>

                      <Stack direction="row" alignItems="center" gap={0.6} flexWrap="wrap">
                        {p.d20Avg !== null && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            fontWeight={700}
                            sx={{ fontSize: "0.7rem" }}
                          >
                            d20 均 {p.d20Avg}
                          </Typography>
                        )}
                        {p.highRollCount > 0 && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.85,
                              py: 0.12,
                              borderRadius: "9999px",
                              fontSize: "0.68rem",
                              fontWeight: 800,
                              bgcolor: "rgba(52, 211, 153, 0.16)",
                              color: "#34d399",
                            }}
                          >
                            高分 {p.highRollCount}
                          </Box>
                        )}
                        {p.critCount > 0 && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.85,
                              py: 0.12,
                              borderRadius: "9999px",
                              fontSize: "0.68rem",
                              fontWeight: 900,
                              bgcolor: "rgba(251, 191, 36, 0.18)",
                              color: "#fbbf24",
                            }}
                          >
                            大成功 {p.critCount}
                          </Box>
                        )}
                        {p.fumbleCount > 0 && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.75,
                              py: 0.1,
                              borderRadius: "9999px",
                              fontSize: "0.66rem",
                              fontWeight: 700,
                              bgcolor: "rgba(248, 113, 113, 0.12)",
                              color: "#f87171",
                            }}
                          >
                            大失敗 {p.fumbleCount}
                          </Box>
                        )}
                      </Stack>
                    </Stack>
                  </Box>
                );
              })}
            </Stack>
          </Stack>
        </Stack>
      </Box>

      {/* Footer */}
      <Stack
        direction="row"
        justifyContent="flex-end"
        sx={{
          px: 2.5,
          py: 1.25,
          borderTop: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Button
          variant="contained"
          size="small"
          onClick={handleClose}
          sx={{ borderRadius: "9999px", px: 3, fontWeight: 800 }}
        >
          關閉
        </Button>
      </Stack>
    </Box>
  );
}