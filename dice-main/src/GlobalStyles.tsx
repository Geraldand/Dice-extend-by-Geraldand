// File: src/GlobalStyles.tsx
import MuiGlobalStyles from "@mui/material/GlobalStyles";
import { useTheme } from "@mui/material/styles";
import { useMemo } from "react";

export function GlobalStyles() {
  const theme = useTheme();
  const mode = theme.palette.mode;
  const accentMain = theme.palette.primary.main;

  const styles = useMemo(() => {
    return {
      body: {
        overflow: "hidden",
      },
      "*": {
        scrollbarWidth: "thin" as const,
        scrollbarColor: `${accentMain}66 transparent`,
      },
      "*::-webkit-scrollbar": {
        width: "6px",
        height: "6px",
      },
      "*::-webkit-scrollbar-button": {
        display: "none",
        width: 0,
        height: 0,
      },
      "*::-webkit-scrollbar-track": {
        background: "transparent",
      },
      "*::-webkit-scrollbar-thumb": {
        backgroundColor:
          mode === "dark" ? "rgba(187, 153, 255, 0.38)" : "rgba(100, 116, 139, 0.42)",
        borderRadius: "9999px",
      },
      "*::-webkit-scrollbar-thumb:hover": {
        backgroundColor: accentMain,
      },
      ".simplebar-scrollbar:before": {
        background: accentMain,
        opacity: 0.55,
      },
      ".simplebar-track.simplebar-horizontal": {
        bottom: "4px",
      },
    };
  }, [mode, accentMain]);

  return <MuiGlobalStyles styles={styles} />;
}