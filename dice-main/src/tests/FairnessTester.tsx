// File: src/tests/FairnessTester.tsx
import CloseIcon from "@mui/icons-material/CloseRounded";
import DownloadRounded from "@mui/icons-material/DownloadRounded";
import ExpandLess from "@mui/icons-material/ExpandLessRounded";
import CampaignRounded from "@mui/icons-material/CampaignRounded";
import FlagRounded from "@mui/icons-material/FlagRounded";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Collapse from "@mui/material/Collapse";
import FormLabel from "@mui/material/FormLabel";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { getDiceToRoll, useDiceControlsStore } from "../controls/store";
import { useDiceRollStore } from "../dice/store";
import { Die } from "../types/Die";
import Backdrop from "@mui/material/Backdrop";
import Slide from "@mui/material/Slide";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { getPluginId } from "../plugin/getPluginId";
import { RoomRollHistory } from "../controls/history";
import {
  loadRoomRollsFromDb,
  subscribeLocalHistorySync,
} from "../controls/historyDb";
import {
  AvatarLookup,
  buildSessionSummary,
  SESSION_SUMMARY_STORAGE_KEY,
} from "../controls/sessionSummary";

const FairnessCharts = lazy(() => import("./FairnessCharts"));

const marks = [
  { value: 20 },
  { value: 100, label: "100" },
  { value: 500, label: "500" },
  { value: 1000, label: "1000" },
  { value: 2000, label: "2000" },
];

function getSessionStartStorageKey(roomId: string) {
  return `obr-dice-session-start-${roomId}`;
}

async function fetchSceneAvatarLookup(): Promise<AvatarLookup> {
  const byId: Record<string, string> = {};
  const byName: Record<string, string> = {};
  try {
    const ready = await OBR.scene.isReady();
    if (!ready) return { byId, byName };
    const items = await OBR.scene.items.getItems(
      (item) => item.layer === "CHARACTER" || item.layer === "MOUNT"
    );
    for (const item of items as any[]) {
      const imgUrl = item?.image?.url;
      if (typeof imgUrl !== "string" || !imgUrl.startsWith("http")) continue;
      byId[item.id] = imgUrl;
      const textName = (item?.text?.plainText || "").trim().toLowerCase();
      const rawName = (item?.name || "").trim().toLowerCase();
      if (textName && !byName[textName]) byName[textName] = imgUrl;
      if (rawName && !byName[rawName]) byName[rawName] = imgUrl;
    }
  } catch {
    // Ignore scene access errors when no map is loaded
  }
  return { byId, byName };
}

export function FairnessTester() {
  const open = useDiceControlsStore((state) => state.fairnessTesterOpen);
  const toggleOpen = useDiceControlsStore(
    (state) => state.toggleFairnessTester
  );

  const [panelTab, setPanelTab] = useState<"stats" | "fairness">("stats");
  const [historyLog, setHistoryLog] = useState<RoomRollHistory[]>([]);
  const [avatarLookup, setAvatarLookup] = useState<AvatarLookup>({ byId: {}, byName: {} });
  const [sessionStartTs, setSessionStartTs] = useState<number>(0);
  const [isGM, setIsGM] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const startRoll = useDiceRollStore((state) => state.startRoll);
  const clearRoll = useDiceRollStore((state) => state.clearRoll);
  const reroll = useDiceRollStore((state) => state.reroll);
  const diceById = useDiceControlsStore((state) => state.diceById);
  const counts = useDiceControlsStore((state) => state.diceCounts);
  const resetDiceCounts = useDiceControlsStore(
    (state) => state.resetDiceCounts
  );
  const setBonus = useDiceControlsStore((state) => state.setDiceBonus);
  const setAdvantage = useDiceControlsStore((state) => state.setDiceAdvantage);

  const singleDiceSelected = useMemo(() => {
    const totalCount = Object.values(counts).reduce(
      (prev, curr) => prev + curr,
      0
    );
    return totalCount === 1;
  }, [counts]);

  const [numberRolls, setNumberRolls] = useState(500);
  const [active, setActive] = useState(false);
  const [rolledValues, setRolledValues] = useState<number[]>([]);
  const [rolledDie, setRolledDie] = useState<Die | null>(null);
  const [showResults, setShowResults] = useState(false);

  const finished = Boolean(!active && rolledDie);
  const starting = Boolean(!active && !rolledDie);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2200);
  };

  useEffect(() => {
    if (!open) return;
    let isMounted = true;

    const refresh = async () => {
      if (!OBR.isReady) return;
      const roomId = OBR.room.id;
      try {
        const savedStart = Number(localStorage.getItem(getSessionStartStorageKey(roomId)) || "0");
        if (isMounted && !Number.isNaN(savedStart)) {
          setSessionStartTs(savedStart);
        }
      } catch {
        // Ignore storage errors
      }

      const [role, rows, avatars] = await Promise.all([
        OBR.player.getRole(),
        loadRoomRollsFromDb(roomId, 1000),
        fetchSceneAvatarLookup(),
      ]);
      if (!isMounted) return;
      setIsGM(role === "GM");
      setHistoryLog(rows);
      setAvatarLookup(avatars);
    };
    refresh();

    const unsubLocal = subscribeLocalHistorySync((msg) => {
      if (!isMounted || msg.roomId !== OBR.room.id) return;
      refresh();
    });

    return () => {
      isMounted = false;
      unsubLocal();
    };
  }, [open]);

  const summary = useMemo(
    () =>
      buildSessionSummary(historyLog, {
        includeHidden: false,
        sinceTimestamp: sessionStartTs,
        avatarLookup,
      }),
    [historyLog, sessionStartTs, avatarLookup]
  );

  function handleToggleSessionMarker() {
    if (!OBR.isReady) return;
    const key = getSessionStartStorageKey(OBR.room.id);
    if (sessionStartTs > 0) {
      localStorage.removeItem(key);
      setSessionStartTs(0);
      showNotice("已切換為統計全部紀錄");
    } else {
      const now = Date.now();
      localStorage.setItem(key, String(now));
      setSessionStartTs(now);
      showNotice("已標記新場次起點，歷史紀錄仍完整保留");
    }
  }

  async function handleBroadcastSummary() {
    const freshAvatars = await fetchSceneAvatarLookup();
    const freshSummary = buildSessionSummary(historyLog, {
      includeHidden: false,
      sinceTimestamp: sessionStartTs,
      avatarLookup: freshAvatars,
    });
    if (freshSummary.totalRolls === 0) {
      showNotice("目前尚無公開擲骰紀錄可結算");
      return;
    }
    try {
      localStorage.setItem(SESSION_SUMMARY_STORAGE_KEY, JSON.stringify(freshSummary));
    } catch {
      // Ignore storage issues
    }
    await OBR.broadcast.sendMessage(
      getPluginId("session-summary-show"),
      freshSummary,
      { destination: "ALL" }
    );
    showNotice("已向全體玩家廣播本場結算");
  }

  async function handleOpenLocalSummary() {
    const freshAvatars = await fetchSceneAvatarLookup();
    const freshSummary = buildSessionSummary(historyLog, {
      includeHidden: false,
      sinceTimestamp: sessionStartTs,
      avatarLookup: freshAvatars,
    });
    if (freshSummary.totalRolls === 0) {
      showNotice("目前尚無公開擲骰紀錄");
      return;
    }
    try {
      localStorage.setItem(SESSION_SUMMARY_STORAGE_KEY, JSON.stringify(freshSummary));
    } catch {
      // Ignore storage issues
    }
    OBR.modal.open({
      id: getPluginId("session-summary"),
      url: `/popover.html?mode=summary&t=${freshSummary.generatedAt}`,
      width: 500,
      height: 560,
    });
  }

  function handleStart() {
    setRolledValues([]);

    const rolling = Object.entries(counts).find(([_, value]) => value > 0);
    if (rolling && diceById[rolling[0]]) {
      const rollingDie = diceById[rolling[0]];
      if (rollingDie) {
        setRolledDie(rollingDie);
        const dice = getDiceToRoll(counts, null, diceById);
        startRoll({ dice, bonus: 0, hidden: true, isFairnessTest: true });
        setActive(true);
        handleCountsReset();
      }
    }
  }

  function handleStop() {
    setShowResults(true);
    setActive(false);
  }

  function handleRestart() {
    setActive(false);
    setRolledDie(null);
    setRolledValues([]);
    setShowResults(false);
  }

  function handleCountsReset() {
    resetDiceCounts();
    setBonus(0);
    setAdvantage(null);
  }

  useEffect(() => {
    if (active) {
      return useDiceRollStore.subscribe((state) => {
        const roll = state.roll;
        if (roll && Object.values(state.rollValues).every((v) => v !== null)) {
          const value = getCombinedDiceValue(
            roll,
            state.rollValues as Record<string, number>
          );
          if (value !== null) {
            setRolledValues((prev) => [...prev, value]);
          }
        }
      });
    }
  }, [active, numberRolls]);

  useEffect(() => {
    if (active && rolledValues.length > 0) {
      if (rolledValues.length >= numberRolls) {
        setActive(false);
        clearRoll();
        setShowResults(true);
      } else {
        reroll();
      }
    }
  }, [active, rolledValues, numberRolls, clearRoll, reroll]);

  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  // Dynamically build compact overview strip, omitting zero crits/fumbles
  const compactOverview: Array<{ label: string; value: string | number; color: string }> = [
    { label: "總次數", value: summary.totalRolls, color: "text.primary" },
  ];
  if (summary.partyAvgD20 !== null) {
    compactOverview.push({ label: "d20均", value: summary.partyAvgD20, color: "primary.main" });
  }
  if (summary.totalHighRolls > 0) {
    compactOverview.push({ label: "高分", value: summary.totalHighRolls, color: "#34d399" });
  }
  if (summary.totalCrits > 0) {
    compactOverview.push({ label: "大成功", value: summary.totalCrits, color: "#fbbf24" });
  }
  if (summary.totalFumbles > 0) {
    compactOverview.push({ label: "大失敗", value: summary.totalFumbles, color: "#f87171" });
  }

  return (
    <>
      <Backdrop open={open && active} invisible />
      <Slide in={open} direction="up" unmountOnExit>
        <Paper
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            p: 1.5,
            borderTopLeftRadius: "18px",
            borderTopRightRadius: "18px",
            zIndex: 30,
            backgroundColor: active
              ? isDark
                ? "rgba(30, 34, 49, 0.85)"
                : "rgba(241, 243, 249, 0.8)"
              : isDark
              ? "#222639"
              : "background.paper",
          }}
        >
          {/* Top switcher + close */}
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1}
            gap={0.5}
          >
            <Stack direction="row" gap={0.5}>
              <Button
                size="small"
                variant={panelTab === "stats" ? "contained" : "text"}
                disabled={active}
                onClick={() => setPanelTab("stats")}
                sx={{
                  minWidth: 0,
                  px: 1.25,
                  py: 0.25,
                  borderRadius: "9999px",
                  fontSize: "0.72rem",
                  fontWeight: 900,
                }}
              >
                統計
              </Button>
              <Button
                size="small"
                variant={panelTab === "fairness" ? "contained" : "text"}
                disabled={active}
                onClick={() => setPanelTab("fairness")}
                sx={{
                  minWidth: 0,
                  px: 1.25,
                  py: 0.25,
                  borderRadius: "9999px",
                  fontSize: "0.72rem",
                  fontWeight: 900,
                }}
              >
                公平性
              </Button>
            </Stack>

            <Stack direction="row" alignItems="center" gap={0.25}>
              {panelTab === "stats" && (
                <Tooltip
                  title={sessionStartTs > 0 ? "切換回查看全部紀錄" : "從現在起算新場次"}
                  disableInteractive
                >
                  <IconButton
                    size="small"
                    onClick={handleToggleSessionMarker}
                    sx={{
                      color: sessionStartTs > 0 ? "primary.main" : "text.secondary",
                    }}
                  >
                    <FlagRounded sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title="關閉" disableInteractive>
                <span>
                  <IconButton size="small" onClick={() => toggleOpen()} disabled={active}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          </Stack>

          {notice && (
            <Box
              component="div"
              sx={{
                mb: 1,
                py: 0.4,
                px: 1,
                borderRadius: "9999px",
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

          {/* TAB 1: Encouraging Session Stats & Broadcast */}
          {panelTab === "stats" && (
            <Stack gap={1.15} sx={{ overflowY: "auto" }}>
              <Box
                component="div"
                sx={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${compactOverview.length}, 1fr)`,
                  gap: 0.6,
                }}
              >
                {compactOverview.map((card) => (
                  <Box
                    key={card.label}
                    component="div"
                    sx={{
                      py: 0.75,
                      px: 0.35,
                      borderRadius: "10px",
                      bgcolor: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)",
                      textAlign: "center",
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.62rem", display: "block" }}>
                      {card.label}
                    </Typography>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900, color: card.color, lineHeight: 1.2 }}>
                      {card.value}
                    </Typography>
                  </Box>
                ))}
              </Box>

              {summary.players.length === 0 ? (
                <Typography variant="caption" color="text.secondary" textAlign="center" py={2}>
                  本場尚無公開擲骰紀錄
                </Typography>
              ) : (
                <Stack gap={0.65} sx={{ maxHeight: 225, overflowY: "auto" }}>
                  {summary.players.map((p) => (
                    <Stack
                      key={p.displayName}
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      gap={0.75}
                      sx={{
                        px: 1,
                        py: 0.7,
                        borderRadius: "12px",
                        bgcolor: isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.04)",
                      }}
                    >
                      <Stack direction="row" alignItems="center" gap={0.75} sx={{ minWidth: 0, flex: 1 }}>
                        <Avatar
                          src={p.avatarUrl}
                          alt={p.displayName}
                          sx={{
                            width: 24,
                            height: 24,
                            fontSize: "0.68rem",
                            fontWeight: 900,
                            bgcolor: p.color || "primary.main",
                            color: "#0f172a",
                            flexShrink: 0,
                          }}
                        >
                          {p.displayName.slice(0, 1).toUpperCase()}
                        </Avatar>
                        <Stack sx={{ minWidth: 0 }}>
                          <Typography variant="caption" fontWeight={800} sx={{ lineHeight: 1.2 }} noWrap>
                            {p.displayName}
                          </Typography>
                          {p.topLabels[0] && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.62rem", lineHeight: 1.15 }} noWrap>
                              常擲：{p.topLabels[0].label}
                            </Typography>
                          )}
                        </Stack>
                      </Stack>

                      <Stack direction="row" alignItems="center" gap={0.7} sx={{ flexShrink: 0 }}>
                        {p.highRollCount > 0 && (
                          <Typography variant="caption" sx={{ color: "#34d399", fontWeight: 800, fontSize: "0.68rem" }}>
                            高{p.highRollCount}
                          </Typography>
                        )}
                        {p.critCount > 0 && (
                          <Typography variant="caption" sx={{ color: "#fbbf24", fontWeight: 900, fontSize: "0.68rem" }}>
                            成{p.critCount}
                          </Typography>
                        )}
                        {p.fumbleCount > 0 && (
                          <Typography variant="caption" sx={{ color: "#f87171", fontWeight: 700, fontSize: "0.66rem" }}>
                            敗{p.fumbleCount}
                          </Typography>
                        )}
                        <Typography variant="caption" color="primary.main" fontWeight={800} sx={{ fontSize: "0.68rem" }}>
                          高{p.highestTotal}
                        </Typography>
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              )}

              {isGM ? (
                <Button
                  variant="contained"
                  fullWidth
                  size="small"
                  disabled={summary.totalRolls === 0}
                  startIcon={<CampaignRounded fontSize="small" />}
                  onClick={handleBroadcastSummary}
                  sx={{ borderRadius: "9999px", fontWeight: 900, py: 0.75 }}
                >
                  統計結果
                </Button>
              ) : (
                <Button
                  variant="outlined"
                  fullWidth
                  size="small"
                  disabled={summary.totalRolls === 0}
                  onClick={handleOpenLocalSummary}
                  sx={{ borderRadius: "9999px", fontWeight: 800, py: 0.65 }}
                >
                  檢視統計
                </Button>
              )}
            </Stack>
          )}

          {/* TAB 2: Original Dice Fairness Tester */}
          {panelTab === "fairness" && (
            <Stack gap={1}>
              <Alerts
                active={active}
                numberRolls={numberRolls}
                rolled={rolledDie !== null}
                singleDiceSelected={singleDiceSelected}
              />
              {rolledDie && (
                <Stack>
                  <Button
                    onClick={() => setShowResults(!showResults)}
                    size="small"
                    sx={{ pt: 1.5, px: 2 }}
                    fullWidth
                  >
                    <ExpandLess
                      sx={{
                        position: "absolute",
                        top: "0px",
                        transform: `rotate(${showResults ? "180deg" : "0deg"})`,
                        transition: theme.transitions.create("transform", {
                          duration: theme.transitions.duration.shortest,
                        }),
                      }}
                      fontSize="small"
                    />
                    <Typography variant="caption">統計圖表</Typography>
                  </Button>
                  <Collapse in={showResults} unmountOnExit>
                    <Stack
                      height={345}
                      width="100%"
                      justifyContent="center"
                      alignItems="center"
                    >
                      <Suspense fallback={<CircularProgress />}>
                        <FairnessCharts
                          die={rolledDie}
                          numberRolls={numberRolls}
                          rolledValues={rolledValues}
                        />
                      </Suspense>
                    </Stack>
                  </Collapse>
                </Stack>
              )}
              {starting && (
                <Stack px={1}>
                  <Typography variant="caption" fontWeight={800} id="rolls-label">
                    測試次數：{numberRolls}
                  </Typography>
                  <Slider
                    aria-labelledby="rolls-label"
                    value={numberRolls}
                    onChange={(_event: Event, v: number | number[]) =>
                      !Array.isArray(v) && setNumberRolls(v)
                    }
                    min={0}
                    max={2000}
                    defaultValue={500}
                    step={null}
                    valueLabelDisplay="auto"
                    marks={marks}
                    disabled={active}
                  />
                </Stack>
              )}
              {active && (
                <Stack gap={1}>
                  <LinearProgress
                    sx={{ my: 1, borderRadius: 2 }}
                    id="testing-progress"
                    variant="determinate"
                    value={((rolledValues.length + 1) / numberRolls) * 100}
                  />
                  <FormLabel htmlFor="testing-progress">
                    已完成 {rolledValues.length + 1} / {numberRolls} 次
                  </FormLabel>
                </Stack>
              )}
              {finished && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  textAlign="center"
                >
                  已完成 {rolledValues.length} / {numberRolls} 次公平性測試
                </Typography>
              )}
              {starting && (
                <Button
                  variant="contained"
                  disabled={!singleDiceSelected && numberRolls > 0}
                  fullWidth
                  onClick={() => handleStart()}
                  sx={{ borderRadius: "9999px", fontWeight: 800 }}
                >
                  開始測試
                </Button>
              )}
              {active && (
                <Button
                  variant="contained"
                  fullWidth
                  onClick={() => handleStop()}
                  sx={{ borderRadius: "9999px", fontWeight: 800 }}
                >
                  停止
                </Button>
              )}
              {finished && (
                <Stack direction="row" gap={1}>
                  {rolledDie && (
                    <ExportButton
                      rolledDie={rolledDie}
                      rolledValues={rolledValues}
                    />
                  )}
                  <Button
                    variant="contained"
                    fullWidth
                    size="small"
                    onClick={() => handleRestart()}
                    sx={{ borderRadius: "9999px", fontWeight: 800 }}
                  >
                    重新測試
                  </Button>
                </Stack>
              )}
            </Stack>
          )}
        </Paper>
      </Slide>
    </>
  );
}

function ExportButton({
  rolledValues,
  rolledDie,
}: {
  rolledValues: number[];
  rolledDie: Die;
}) {
  const [url, setUrl] = useState("#");

  useEffect(() => {
    const content = rolledValues.join("\n");
    const file = new Blob([content], { type: "text/plain" });
    const href = URL.createObjectURL(file);
    setUrl(href);
    return () => {
      URL.revokeObjectURL(href);
    };
  }, [rolledValues]);

  return (
    <Button
      variant="outlined"
      fullWidth
      endIcon={<DownloadRounded />}
      size="small"
      href={url}
      download={`${rolledDie.style}-${rolledDie.type}-rolls-${rolledValues.length}.txt`}
      sx={{ borderRadius: "9999px", fontWeight: 800 }}
    >
      匯出數據
    </Button>
  );
}

function Alerts({
  singleDiceSelected,
  numberRolls,
  active,
  rolled,
}: {
  singleDiceSelected: boolean;
  numberRolls: number;
  active: boolean;
  rolled: boolean;
}) {
  const bonus = useDiceControlsStore((state) => state.diceBonus);
  const advantage = useDiceControlsStore((state) => state.diceAdvantage);

  if (active || rolled) {
    return null;
  }

  return (
    <>
      {bonus > 0 && (
        <Alert severity="warning">公平性測試不計入加值</Alert>
      )}
      {advantage && (
        <Alert severity="warning">公平性測試不支援優劣勢</Alert>
      )}
      {!singleDiceSelected && (
        <Alert severity="warning">請先在左側選取單一顆骰子</Alert>
      )}
      {numberRolls < 500 && (
        <Alert severity="warning">次數低於 500 次可能造成統計偏差</Alert>
      )}
    </>
  );
}