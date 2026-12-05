// File: src/GlobalStyles.tsx
import MuiGlobalStyles, { GlobalStylesProps } from "@mui/material/GlobalStyles";
import { useMemo } from "react";

export function GlobalStyles() {
  const styles = useMemo(
    () =>
      ({
        html: {
          scrollbarWidth: "none !important",
          msOverflowStyle: "none",
        },
        body: {
          overflow: "hidden",
          scrollbarWidth: "none !important",
          msOverflowStyle: "none",
        },
        "*": {
          scrollbarWidth: "none !important",
          msOverflowStyle: "none",
        },
        "*::-webkit-scrollbar": {
          display: "none !important",
          width: "0 !important",
          height: "0 !important",
        },
        ".simplebar-scrollbar, .simplebar-track": {
          display: "none !important",
          visibility: "hidden !important",
        },
      }) as unknown as GlobalStylesProps["styles"],
    []
  );

  // Apply global styles to hide all scrollbars
  return <MuiGlobalStyles styles={styles} />;
}