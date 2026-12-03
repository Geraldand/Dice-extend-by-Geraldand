// File: src/controls/DiceCustomizationStudio.tsx
import React, { useState } from "react";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Tooltip from "@mui/material/Tooltip";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Slider from "@mui/material/Slider";
import Chip from "@mui/material/Chip";
import InputBase from "@mui/material/InputBase";
import Divider from "@mui/material/Divider";
import { useTheme } from "@mui/material/styles";

import PaletteIcon from "@mui/icons-material/PaletteRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesomeRounded";
import PlayArrowIcon from "@mui/icons-material/PlayArrowRounded";
import RestartAltIcon from "@mui/icons-material/RestartAltRounded";
import BookmarkAddIcon from "@mui/icons-material/BookmarkAddRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineRounded";
import BoltIcon from "@mui/icons-material/BoltRounded";

import {
  CRIT_FAILURE_THEMES,
  CRIT_SUCCESS_THEMES,
  DICE_TINT_SWATCHES,
  EffectIntensity,
  QuickRollMacro,
  SavedDicePreset,
  UI_ACCENT_THEMES,
  usePreferencesStore,
} from "./preferencesStore";
import { useDiceControlsStore } from "./store";
import { useDiceRollStore } from "../dice/store";
import { diceSets } from "../sets/diceSets";
import { DiceType } from "../types/DiceType";

type StudioTab = "theme" | "effects" | "dice" | "macros";

const DIE_TYPES: DiceType[] = ["D4", "D6", "D8", "D10", "D12", "D20", "D100"];

export function DiceCustomizationStudio() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [tab, setTab] = useState<StudioTab>("effects");
  const [selectedDieType, setSelectedDieType] = useState<string>("ALL");
  const [presetName, setPresetName] = useState("");
  const [macroName, setMacroName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const uiAccent = usePreferencesStore((s) => s.uiAccent);
  const setUiAccent = usePreferencesStore((s) => s.setUiAccent);
  const critTheme = usePreferencesStore((s) => s.critTheme);
  const setCritTheme = usePreferencesStore((s) => s.setCritTheme);
  const fumbleTheme = usePreferencesStore((s) => s.fumbleTheme);
  const setFumbleTheme = usePreferencesStore((s) => s.setFumbleTheme);
  const effectIntensity = usePreferencesStore((s) => s.effectIntensity);
  const setEffectIntensity = usePreferencesStore((s) => s.setEffectIntensity);
  const critVolume = usePreferencesStore((s) => s.critVolume);
  const setCritVolume = usePreferencesStore((s) => s.setCritVolume);
  const trayVolume = usePreferencesStore((s) => s.trayVolume);
  const setTrayVolume = usePreferencesStore((s) => s.setTrayVolume);

  const globalTint = usePreferencesStore((s) => s.globalTint);
  const setGlobalTint = usePreferencesStore((s) => s.setGlobalTint);
  const customTints = usePreferencesStore((s) => s.customTints);
  const setDieTint = usePreferencesStore((s) => s.setDieTint);
  const roughnessOffset = usePreferencesStore((s) => s.roughnessOffset);
  const metalnessOffset = usePreferencesStore((s) => s.metalnessOffset);
  const setFinishOffsets = usePreferencesStore((s) => s.setFinishOffsets);
  const resetVisualOverrides = usePreferencesStore((s) => s.resetVisualOverrides);

  const savedPresets = usePreferencesStore((s) => s.savedPresets);
  const saveDicePreset = usePreferencesStore((s) => s.saveDicePreset);
  const deleteDicePreset = usePreferencesStore((s) => s.deleteDicePreset);
  const applyDicePreset = usePreferencesStore((s) => s.applyDicePreset);

  const quickMacros = usePreferencesStore((s) => s.quickMacros);
  const addQuickMacro = usePreferencesStore((s) => s.addQuickMacro);
  const removeQuickMacro = usePreferencesStore((s) => s.removeQuickMacro);

  const open = Boolean(anchorEl);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2000);
  };

  const triggerPreviewEffect = (status: "SUCCESS" | "FAILURE") => {
    window.dispatchEvent(
      new CustomEvent("obr-dice-preview-effect", {
        detail: { status, critTheme, fumbleTheme },
      })
    );
  };

  const activeTintColor =
    selectedDieType === "ALL" ? globalTint : customTints[selectedDieType] || "";

  const handleSelectTint = (hex: string) => {
    if (selectedDieType === "ALL") {
      setGlobalTint(hex);
    } else {
      setDieTint(selectedDieType, hex);
    }
  };

  const handleSaveCurrentPreset = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    const ctrl = useDiceControlsStore.getState();
    const preset: SavedDicePreset = {
      id: `preset_${Date.now().toString(36)}`,
      name: trimmed,
      baseSetId: ctrl.diceSet.id,
      customStyles: { ...ctrl.customStyles },
      globalTint,
      customTints: { ...customTints },
      roughnessOffset,
      metalnessOffset,
    };
    saveDicePreset(preset);
    setPresetName("");
    flashNotice(`已儲存骰組「${trimmed}」`);
  };

  const handleApplyPreset = (preset: SavedDicePreset) => {
    const ctrl = useDiceControlsStore.getState();
    const matchedSet = diceSets.find((s) => s.id === preset.baseSetId);
    if (matchedSet) {
      ctrl.changeDiceSet(matchedSet);
    }
    ctrl.setCustomStylesBatch(preset.customStyles || {});
    applyDicePreset(preset);
    flashNotice(`已套用骰組「${preset.name}」`);
  };

  const handleSaveCurrentMacro = () => {
    const trimmed = macroName.trim();
    const ctrl = useDiceControlsStore.getState();
    const hasAnyDice = Object.values(ctrl.diceCounts).some((c) => c > 0);
    if (!trimmed) {
      flashNotice("請先輸入公式名稱");
      return;
    }
    if (!hasAnyDice) {
      flashNotice("請先在左側挑選至少一顆骰子再儲存");
      return;
    }

    const macro: QuickRollMacro = {
      id: `macro_${Date.now().toString(36)}`,
      name: trimmed,
      counts: { ...ctrl.diceCounts },
      bonus: ctrl.diceBonus,
      advantage: ctrl.diceAdvantage,
    };
    addQuickMacro(macro);
    setMacroName("");
    flashNotice(`已新增快捷公式「${trimmed}」`);
  };

  const handleLoadMacro = (macro: QuickRollMacro) => {
    const ctrl = useDiceControlsStore.getState();
    const mappedCounts = { ...ctrl.defaultDiceCounts };

    // Match saved counts by exact id or fallback by die type suffix
    for (const [savedId, qty] of Object.entries(macro.counts)) {
      if (!qty || qty <= 0) continue;
      if (savedId in mappedCounts) {
        mappedCounts[savedId] = qty;
      } else {
        const typeSuffix = savedId.split("_").pop()?.toUpperCase();
        const fallbackId = Object.keys(ctrl.diceById).find(
          (id) => ctrl.diceById[id].type.toUpperCase() === typeSuffix
        );
        if (fallbackId) {
          mappedCounts[fallbackId] = (mappedCounts[fallbackId] || 0) + qty;
        }
      }
    }

    useDiceRollStore.getState().clearRoll();
    useDiceControlsStore.setState({
      diceCounts: mappedCounts,
      diceBonus: macro.bonus || 0,
      diceAdvantage: macro.advantage || null,
      diceLabel: macro.name,
      diceCharacterName: "",
    });
    setAnchorEl(null);
  };

  const formatMacroFormula = (macro: QuickRollMacro) => {
    const parts: string[] = [];
    for (const [id, qty] of Object.entries(macro.counts)) {
      if (!qty || qty <= 0) continue;
      const typeName = id.split("_").pop()?.toLowerCase() || id;
      parts.push(`${qty}${typeName}`);
    }
    let formula = parts.join("+") || "空公式";
    if (macro.bonus > 0) formula += `+${macro.bonus}`;
    else if (macro.bonus < 0) formula += `${macro.bonus}`;
    if (macro.advantage === "ADVANTAGE") formula += "・優勢";
    if (macro.advantage === "DISADVANTAGE") formula += "・劣勢";
    return formula;
  };

  return (
    <>
      <Tooltip title="外觀、特效與公式工坊" placement="top" disableInteractive>
        <IconButton
          aria-label="外觀與特效工坊"
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => setAnchorEl(e.currentTarget)}
          sx={{ fontSize: "18px", color: "primary.main" }}
        >
          <PaletteIcon />
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "center", horizontal: "right" }}
        transformOrigin={{ vertical: "center", horizontal: "left" }}
        PaperProps={{
          sx: {
            ml: 1,
            width: 330,
            maxWidth: "calc(100vw - 76px)",
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            borderRadius: "18px",
            bgcolor: isDark ? "#222639" : "background.paper",
            backgroundImage: "none",
            border: isDark
              ? "1px solid rgba(255,255,255,0.12)"
              : "1px solid rgba(15,23,42,0.12)",
            overflow: "hidden",
          },
        }}
      >
        {/* Header */}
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
            <AutoAwesomeIcon sx={{ fontSize: 17, color: "primary.main" }} />
            <Typography variant="subtitle2" fontWeight={900}>
              個人風格與骰子工坊
            </Typography>
          </Stack>
          <IconButton size="small" onClick={() => setAnchorEl(null)}>
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Stack>

        {/* 4-Tab Bar */}
        <Stack
          direction="row"
          gap={0.5}
          sx={{
            px: 1.25,
            py: 0.9,
            borderBottom: isDark
              ? "1px solid rgba(255,255,255,0.06)"
              : "1px solid rgba(15,23,42,0.06)",
          }}
        >
          {[
            { id: "effects", label: "爆擊演出" },
            { id: "dice", label: "骰子染色" },
            { id: "theme", label: "介面音效" },
            { id: "macros", label: "常用公式" },
          ].map((item) => (
            <Button
              key={item.id}
              size="small"
              variant={tab === item.id ? "contained" : "text"}
              onClick={() => setTab(item.id as StudioTab)}
              sx={{
                flex: 1,
                minWidth: 0,
                px: 0.5,
                py: 0.35,
                borderRadius: "9999px",
                fontSize: "0.72rem",
                fontWeight: 800,
              }}
            >
              {item.label}
            </Button>
          ))}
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

        {/* Scrollable Body */}
        <Box
          component="div"
          sx={{
            flex: 1,
            overflowY: "auto",
            p: 1.5,
            maxHeight: 410,
          }}
        >
          {/* TAB 1: Critical Success & Failure Themes + Instant Preview */}
          {tab === "effects" && (
            <Stack gap={1.5}>
              <Stack gap={0.75}>
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={900} color="text.secondary">
                    大成功全場特效
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<PlayArrowIcon sx={{ fontSize: "14px !important" }} />}
                    onClick={() => triggerPreviewEffect("SUCCESS")}
                    sx={{
                      borderRadius: "9999px",
                      py: 0.15,
                      px: 1.1,
                      fontSize: "0.7rem",
                      fontWeight: 800,
                    }}
                  >
                    試播大成功
                  </Button>
                </Stack>
                <Box
                  component="div"
                  sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.75 }}
                >
                  {CRIT_SUCCESS_THEMES.map((item) => {
                    const selected = critTheme === item.id;
                    return (
                      <Button
                        key={item.id}
                        size="small"
                        variant={selected ? "contained" : "outlined"}
                        onClick={() => setCritTheme(item.id)}
                        sx={{
                          justifyContent: "flex-start",
                          gap: 0.75,
                          px: 1.1,
                          py: 0.65,
                          borderRadius: "12px",
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          borderColor: selected ? item.primary : undefined,
                          bgcolor: selected ? `${item.primary}28` : undefined,
                          color: selected ? item.primary : "text.primary",
                          "&:hover": {
                            bgcolor: `${item.primary}38`,
                            borderColor: item.primary,
                          },
                        }}
                      >
                        <Box
                          component="span"
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            bgcolor: item.primary,
                            boxShadow: `0 0 8px ${item.glow}`,
                            flexShrink: 0,
                          }}
                        />
                        <span>{item.label}</span>
                      </Button>
                    );
                  })}
                </Box>
              </Stack>

              <Divider />

              <Stack gap={0.75}>
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={900} color="text.secondary">
                    大失敗全場特效
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<PlayArrowIcon sx={{ fontSize: "14px !important" }} />}
                    onClick={() => triggerPreviewEffect("FAILURE")}
                    sx={{
                      borderRadius: "9999px",
                      py: 0.15,
                      px: 1.1,
                      fontSize: "0.7rem",
                      fontWeight: 800,
                    }}
                  >
                    試播大失敗
                  </Button>
                </Stack>
                <Box
                  component="div"
                  sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.75 }}
                >
                  {CRIT_FAILURE_THEMES.map((item) => {
                    const selected = fumbleTheme === item.id;
                    return (
                      <Button
                        key={item.id}
                        size="small"
                        variant={selected ? "contained" : "outlined"}
                        onClick={() => setFumbleTheme(item.id)}
                        sx={{
                          justifyContent: "flex-start",
                          gap: 0.75,
                          px: 1.1,
                          py: 0.65,
                          borderRadius: "12px",
                          fontSize: "0.74rem",
                          fontWeight: 800,
                          borderColor: selected ? item.primary : undefined,
                          bgcolor: selected ? `${item.primary}28` : undefined,
                          color: selected ? item.primary : "text.primary",
                          "&:hover": {
                            bgcolor: `${item.primary}38`,
                            borderColor: item.primary,
                          },
                        }}
                      >
                        <Box
                          component="span"
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            bgcolor: item.primary,
                            boxShadow: `0 0 8px ${item.glow}`,
                            flexShrink: 0,
                          }}
                        />
                        <span>{item.label}</span>
                      </Button>
                    );
                  })}
                </Box>
              </Stack>
            </Stack>
          )}

          {/* TAB 2: 3D Dice Real-time Tinting, Finish Tuning & Presets */}
          {tab === "dice" && (
            <Stack gap={1.5}>
              <Stack gap={0.75}>
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={900} color="text.secondary">
                    選擇染色目標
                  </Typography>
                  <Button
                    size="small"
                    color="inherit"
                    startIcon={<RestartAltIcon sx={{ fontSize: "14px !important" }} />}
                    onClick={() => {
                      resetVisualOverrides();
                      flashNotice("已還原骰子原色與質感");
                    }}
                    sx={{ fontSize: "0.7rem", fontWeight: 700, py: 0.1 }}
                  >
                    還原預設
                  </Button>
                </Stack>

                <Stack direction="row" gap={0.5} flexWrap="wrap">
                  <Chip
                    label="整組染色"
                    size="small"
                    onClick={() => setSelectedDieType("ALL")}
                    color={selectedDieType === "ALL" ? "primary" : "default"}
                    variant={selectedDieType === "ALL" ? "filled" : "outlined"}
                    sx={{ height: 24, fontSize: "0.7rem", fontWeight: 800 }}
                  />
                  {DIE_TYPES.map((dt) => {
                    const hasCustom = Boolean(customTints[dt]);
                    return (
                      <Chip
                        key={dt}
                        label={dt}
                        size="small"
                        onClick={() => setSelectedDieType(dt)}
                        color={selectedDieType === dt ? "primary" : "default"}
                        variant={selectedDieType === dt ? "filled" : "outlined"}
                        sx={{
                          height: 24,
                          fontSize: "0.7rem",
                          fontWeight: 800,
                          borderColor: hasCustom ? customTints[dt] : undefined,
                        }}
                      />
                    );
                  })}
                </Stack>

                {/* Color Swatch Grid */}
                <Box
                  component="div"
                  sx={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 0.65, mt: 0.5 }}
                >
                  {DICE_TINT_SWATCHES.map((sw) => {
                    const selected = activeTintColor === sw.color;
                    return (
                      <Button
                        key={sw.label}
                        size="small"
                        variant={selected ? "contained" : "outlined"}
                        onClick={() => handleSelectTint(sw.color)}
                        sx={{
                          minWidth: 0,
                          px: 0.6,
                          py: 0.45,
                          borderRadius: "10px",
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          gap: 0.5,
                        }}
                      >
                        <Box
                          component="span"
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            bgcolor: sw.color || "transparent",
                            border: sw.color
                              ? "1px solid rgba(255,255,255,0.4)"
                              : "1px dashed currentColor",
                            flexShrink: 0,
                          }}
                        />
                        <span>{sw.label}</span>
                      </Button>
                    );
                  })}
                </Box>

                {/* Custom Hex Picker */}
                <Stack direction="row" alignItems="center" justifyContent="space-between" mt={0.25}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    自訂專屬色票
                  </Typography>
                  <Box component="div" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <input
                      type="color"
                      value={activeTintColor || "#bb99ff"}
                      onChange={(e) => handleSelectTint(e.target.value)}
                      style={{
                        width: 28,
                        height: 24,
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                      }}
                    />
                    <Typography variant="caption" sx={{ fontFamily: "monospace", fontWeight: 700 }}>
                      {activeTintColor || "原色"}
                    </Typography>
                  </Box>
                </Stack>
              </Stack>

              <Divider />

              {/* Surface Roughness & Metalness Sliders */}
              <Stack gap={0.75}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={800} color="text.secondary">
                    表面霧面程度
                  </Typography>
                  <Typography variant="caption" fontFamily="monospace" fontWeight={800}>
                    {roughnessOffset > 0 ? `+${roughnessOffset.toFixed(2)}` : roughnessOffset.toFixed(2)}
                  </Typography>
                </Stack>
                <Slider
                  size="small"
                  min={-0.5}
                  max={0.5}
                  step={0.05}
                  value={roughnessOffset}
                  onChange={(_: Event, val: number | number[]) =>
                    setFinishOffsets(Array.isArray(val) ? val[0] : val, metalnessOffset)
                  }
                />

                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={800} color="text.secondary">
                    金屬反光質感
                  </Typography>
                  <Typography variant="caption" fontFamily="monospace" fontWeight={800}>
                    {metalnessOffset > 0 ? `+${metalnessOffset.toFixed(2)}` : metalnessOffset.toFixed(2)}
                  </Typography>
                </Stack>
                <Slider
                  size="small"
                  min={-0.5}
                  max={0.5}
                  step={0.05}
                  value={metalnessOffset}
                  onChange={(_: Event, val: number | number[]) =>
                    setFinishOffsets(roughnessOffset, Array.isArray(val) ? val[0] : val)
                  }
                />
              </Stack>

              <Divider />

              {/* Saved Personal Dice Presets */}
              <Stack gap={0.75}>
                <Typography variant="caption" fontWeight={900} color="text.secondary">
                  個人骰組預設
                </Typography>
                <Stack direction="row" gap={0.75}>
                  <Box
                    component="div"
                    sx={{
                      flex: 1,
                      px: 1.25,
                      py: 0.35,
                      borderRadius: "9999px",
                      bgcolor: isDark ? "rgba(0,0,0,0.28)" : "rgba(15,23,42,0.06)",
                    }}
                  >
                    <InputBase
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="輸入預設名稱，如聖騎士金"
                      sx={{ fontSize: "0.75rem", width: "100%", fontWeight: 600 }}
                    />
                  </Box>
                  <Button
                    size="small"
                    variant="contained"
                    disabled={!presetName.trim()}
                    onClick={handleSaveCurrentPreset}
                    startIcon={<BookmarkAddIcon sx={{ fontSize: "14px !important" }} />}
                    sx={{ borderRadius: "9999px", fontSize: "0.72rem", fontWeight: 800, px: 1.4 }}
                  >
                    儲存
                  </Button>
                </Stack>

                {savedPresets.length > 0 && (
                  <Stack gap={0.5}>
                    {savedPresets.map((preset) => (
                      <Stack
                        key={preset.id}
                        direction="row"
                        alignItems="center"
                        justifyContent="space-between"
                        sx={{
                          px: 1.25,
                          py: 0.55,
                          borderRadius: "12px",
                          bgcolor: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)",
                        }}
                      >
                        <Button
                          size="small"
                          onClick={() => handleApplyPreset(preset)}
                          sx={{
                            justifyContent: "flex-start",
                            flex: 1,
                            fontSize: "0.75rem",
                            fontWeight: 800,
                            gap: 0.75,
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              width: 10,
                              height: 10,
                              borderRadius: "50%",
                              bgcolor: preset.globalTint || "primary.main",
                            }}
                          />
                          <span>{preset.name}</span>
                        </Button>
                        <IconButton size="small" onClick={() => deleteDicePreset(preset.id)}>
                          <DeleteOutlineIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Stack>
          )}

          {/* TAB 3: UI Accent Theme, Effect Intensity & Volumes */}
          {tab === "theme" && (
            <Stack gap={1.5}>
              <Stack gap={0.75}>
                <Typography variant="caption" fontWeight={900} color="text.secondary">
                  介面主題強調色
                </Typography>
                <Box
                  component="div"
                  sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.75 }}
                >
                  {UI_ACCENT_THEMES.map((item) => {
                    const selected = uiAccent === item.id;
                    return (
                      <Button
                        key={item.id}
                        size="small"
                        variant={selected ? "contained" : "outlined"}
                        onClick={() => setUiAccent(item.id)}
                        sx={{
                          justifyContent: "flex-start",
                          gap: 0.75,
                          px: 1.1,
                          py: 0.65,
                          borderRadius: "12px",
                          fontSize: "0.74rem",
                          fontWeight: 800,
                        }}
                      >
                        <Box
                          component="span"
                          sx={{
                            width: 11,
                            height: 11,
                            borderRadius: "50%",
                            bgcolor: item.main,
                            boxShadow: `0 0 8px ${item.glow}`,
                          }}
                        />
                        <span>{item.label}</span>
                      </Button>
                    );
                  })}
                </Box>
              </Stack>

              <Divider />

              <Stack gap={0.75}>
                <Typography variant="caption" fontWeight={900} color="text.secondary">
                  大成功與大失敗演出強度
                </Typography>
                <Stack direction="row" gap={0.65}>
                  {[
                    { id: "dramatic", label: "震撼演出" },
                    { id: "compact", label: "精簡柔光" },
                    { id: "off", label: "關閉特效" },
                  ].map((opt) => (
                    <Button
                      key={opt.id}
                      size="small"
                      variant={effectIntensity === opt.id ? "contained" : "outlined"}
                      onClick={() => setEffectIntensity(opt.id as EffectIntensity)}
                      sx={{
                        flex: 1,
                        borderRadius: "9999px",
                        fontSize: "0.72rem",
                        fontWeight: 800,
                      }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </Stack>
              </Stack>

              <Divider />

              <Stack gap={0.75}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={800} color="text.secondary">
                    大成功與大失敗音效音量
                  </Typography>
                  <Typography variant="caption" fontFamily="monospace" fontWeight={800}>
                    {Math.round(critVolume * 100)}%
                  </Typography>
                </Stack>
                <Slider
                  size="small"
                  min={0}
                  max={1}
                  step={0.05}
                  value={critVolume}
                  onChange={(_: Event, val: number | number[]) =>
                    setCritVolume(Array.isArray(val) ? val[0] : val)
                  }
                />

                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="caption" fontWeight={800} color="text.secondary">
                    3D 骰子碰撞音效音量
                  </Typography>
                  <Typography variant="caption" fontFamily="monospace" fontWeight={800}>
                    {Math.round(trayVolume * 100)}%
                  </Typography>
                </Stack>
                <Slider
                  size="small"
                  min={0}
                  max={1}
                  step={0.05}
                  value={trayVolume}
                  onChange={(_: Event, val: number | number[]) =>
                    setTrayVolume(Array.isArray(val) ? val[0] : val)
                  }
                />
              </Stack>
            </Stack>
          )}

          {/* TAB 4: Personal Quick Roll Macros */}
          {tab === "macros" && (
            <Stack gap={1.25}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                先在左側選好骰子、加值與優劣勢，輸入名稱即可存成一鍵快捷公式。
              </Typography>

              <Stack direction="row" gap={0.75}>
                <Box
                  component="div"
                  sx={{
                    flex: 1,
                    px: 1.25,
                    py: 0.35,
                    borderRadius: "9999px",
                    bgcolor: isDark ? "rgba(0,0,0,0.28)" : "rgba(15,23,42,0.06)",
                  }}
                >
                  <InputBase
                    value={macroName}
                    onChange={(e) => setMacroName(e.target.value)}
                    placeholder="如 火球術、偷襲傷害"
                    sx={{ fontSize: "0.75rem", width: "100%", fontWeight: 600 }}
                  />
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  onClick={handleSaveCurrentMacro}
                  startIcon={<BoltIcon sx={{ fontSize: "14px !important" }} />}
                  sx={{ borderRadius: "9999px", fontSize: "0.72rem", fontWeight: 800, px: 1.4 }}
                >
                  存目前骰面
                </Button>
              </Stack>

              {quickMacros.length === 0 ? (
                <Box
                  component="div"
                  sx={{
                    py: 4,
                    textAlign: "center",
                    borderRadius: "14px",
                    border: "1px dashed rgba(148,163,184,0.35)",
                  }}
                >
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>
                    尚未儲存任何快捷公式
                  </Typography>
                </Box>
              ) : (
                <Stack gap={0.75}>
                  {quickMacros.map((macro) => (
                    <Stack
                      key={macro.id}
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      sx={{
                        px: 1.25,
                        py: 0.75,
                        borderRadius: "12px",
                        bgcolor: isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.05)",
                      }}
                    >
                      <Button
                        size="small"
                        onClick={() => handleLoadMacro(macro)}
                        sx={{
                          flex: 1,
                          justifyContent: "flex-start",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          textTransform: "none",
                          py: 0.2,
                        }}
                      >
                        <Typography variant="body2" fontWeight={800} fontSize="0.8rem">
                          {macro.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" fontFamily="monospace">
                          {formatMacroFormula(macro)}
                        </Typography>
                      </Button>
                      <IconButton size="small" onClick={() => removeQuickMacro(macro.id)}>
                        <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Stack>
          )}
        </Box>
      </Popover>
    </>
  );
}