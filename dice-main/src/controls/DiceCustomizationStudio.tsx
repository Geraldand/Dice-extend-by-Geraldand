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
import Divider from "@mui/material/Divider";
import ButtonBase from "@mui/material/ButtonBase";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import { useTheme } from "@mui/material/styles";

import AutoAwesomeIcon from "@mui/icons-material/AutoAwesomeRounded";
import CloseIcon from "@mui/icons-material/CloseRounded";
import VolumeUpIcon from "@mui/icons-material/VolumeUpRounded";

import {
  EffectIntensity,
  PAIRED_EFFECT_THEMES,
  SOUND_PACK_OPTIONS,
  SoundPackId,
  usePreferencesStore,
} from "./preferencesStore";
import { CriticalEffectTheme } from "../types/DiceRoll";

export function DiceCustomizationStudio() {
  const theme = useTheme();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const effectTheme = usePreferencesStore((s) => s.effectTheme);
  const setEffectTheme = usePreferencesStore((s) => s.setEffectTheme);
  const soundPack = usePreferencesStore((s) => s.soundPack);
  const setSoundPack = usePreferencesStore((s) => s.setSoundPack);
  const effectIntensity = usePreferencesStore((s) => s.effectIntensity);
  const setEffectIntensity = usePreferencesStore((s) => s.setEffectIntensity);
  const critVolume = usePreferencesStore((s) => s.critVolume);
  const setCritVolume = usePreferencesStore((s) => s.setCritVolume);

  const open = Boolean(anchorEl);

  const triggerPreview = (status: "SUCCESS" | "FAILURE", targetTheme?: CriticalEffectTheme) => {
    const id = targetTheme || effectTheme;
    window.dispatchEvent(
      new CustomEvent("obr-dice-preview-effect", {
        detail: { status, critTheme: id, soundPack },
      })
    );
  };

  return (
    <>
      <Tooltip title="特效設定" placement="top" disableInteractive>
        <IconButton
          aria-label="特效設定"
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => setAnchorEl(e.currentTarget)}
          sx={{ fontSize: "18px", color: "text.primary" }}
        >
          <AutoAwesomeIcon />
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
            width: 248,
            maxWidth: "calc(100vw - 72px)",
            borderRadius: 1,
            bgcolor: "background.paper",
            backgroundImage: "none",
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: theme.shadows[8],
          },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ px: 1.5, py: 0.9, borderBottom: `1px solid ${theme.palette.divider}` }}
        >
          <Typography variant="body2" fontWeight={700} color="text.primary">
            特效設定
          </Typography>
          <IconButton size="small" onClick={() => setAnchorEl(null)} sx={{ p: 0.35 }}>
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Stack>

        <Stack gap={1.2} sx={{ p: 1.5 }}>
          {/* 6 Paired Success/Failure Color Swatches */}
          <Box
            component="div"
            sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 0.75 }}
          >
            {PAIRED_EFFECT_THEMES.map((pair) => {
              const selected = effectTheme === pair.id;
              return (
                <ButtonBase
                  key={pair.id}
                  onClick={() => setEffectTheme(pair.id)}
                  sx={{
                    px: 1,
                    py: 0.65,
                    borderRadius: "8px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-start",
                    gap: 1,
                    bgcolor: selected ? "action.selected" : "action.hover",
                    border: selected
                      ? `1px solid ${theme.palette.primary.main}`
                      : "1px solid transparent",
                    transition: "background-color 150ms ease, border-color 150ms ease",
                  }}
                >
                  <Box
                    component="span"
                    sx={{
                      width: 14,
                      height: 14,
                      borderRadius: "50%",
                      background: `linear-gradient(135deg, ${pair.success.primary} 50%, ${pair.failure.primary} 50%)`,
                      flexShrink: 0,
                      boxShadow: "0 0 0 1px rgba(255,255,255,0.22)",
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: selected ? 700 : 500,
                      color: selected ? "text.primary" : "text.secondary",
                      fontSize: "0.75rem",
                    }}
                  >
                    {pair.label}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>

          {/* Local-only Preview Buttons */}
          <Stack direction="row" gap={0.75}>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              fullWidth
              onClick={() => triggerPreview("SUCCESS")}
              sx={{
                py: 0.35,
                borderRadius: "8px",
                fontSize: "0.72rem",
                fontWeight: 700,
                borderColor: "divider",
              }}
            >
              試播大成功
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              fullWidth
              onClick={() => triggerPreview("FAILURE")}
              sx={{
                py: 0.35,
                borderRadius: "8px",
                fontSize: "0.72rem",
                fontWeight: 700,
                borderColor: "divider",
              }}
            >
              試播大失敗
            </Button>
          </Stack>

          <Divider />

          {/* Sound Track Override */}
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ flexShrink: 0 }}>
              音效選擇
            </Typography>
            <Select
              size="small"
              value={soundPack}
              onChange={(e) => setSoundPack(e.target.value as SoundPackId)}
              sx={{
                flex: 1,
                height: 30,
                fontSize: "0.74rem",
                fontWeight: 700,
                borderRadius: "8px",
              }}
            >
              {SOUND_PACK_OPTIONS.map((opt) => (
                <MenuItem key={opt.id} value={opt.id} sx={{ fontSize: "0.75rem" }}>
                  {opt.label}
                </MenuItem>
              ))}
            </Select>
          </Stack>

          {/* Intensity */}
          <Stack direction="row" gap={0.5}>
            {[
              { id: "dramatic", label: "標準" },
              { id: "compact", label: "柔和" },
              { id: "off", label: "關閉" },
            ].map((opt) => (
              <Button
                key={opt.id}
                size="small"
                variant={effectIntensity === opt.id ? "contained" : "text"}
                color={effectIntensity === opt.id ? "primary" : "inherit"}
                onClick={() => setEffectIntensity(opt.id as EffectIntensity)}
                sx={{
                  flex: 1,
                  minWidth: 0,
                  py: 0.3,
                  borderRadius: "8px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                }}
              >
                {opt.label}
              </Button>
            ))}
          </Stack>

          {/* Sound Volume */}
          <Stack direction="row" alignItems="center" gap={1.1}>
            <VolumeUpIcon sx={{ fontSize: 16, color: "text.secondary", flexShrink: 0 }} />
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
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ width: 30, textAlign: "right", fontFamily: "monospace" }}
            >
              {Math.round(critVolume * 100)}%
            </Typography>
          </Stack>
        </Stack>
      </Popover>
    </>
  );
}