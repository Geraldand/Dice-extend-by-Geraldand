// File: src/plugin/PluginThemeProvider.tsx
import { Theme as MuiTheme, createTheme } from "@mui/material/styles";
import ThemeProvider from "@mui/material/styles/ThemeProvider";
import OBR, { Theme } from "@owlbear-rodeo/sdk";
import { useEffect, useMemo, useState } from "react";
import {
  getUiAccentTheme,
  UiAccentThemeId,
  usePreferencesStore,
} from "../controls/preferencesStore";

// File: src/plugin/PluginThemeProvider.tsx
function buildTheme(obrTheme: Theme | undefined, accentId: UiAccentThemeId): MuiTheme {
  const accent = getUiAccentTheme(accentId);
  const isLight = obrTheme?.mode === "LIGHT";

  return createTheme({
    palette: {
      mode: isLight ? "light" : "dark",
      ...(obrTheme?.text ? { text: obrTheme.text } : {}),
      primary: {
        main: isLight ? accent.dark : accent.main,
        light: accent.light,
        dark: accent.dark,
        contrastText: isLight ? "#ffffff" : "#0f172a",
      },
      secondary: obrTheme?.secondary || {
        main: accent.light,
      },
      background: obrTheme?.background || {
        paper: isLight ? "#f4f6fb" : "#222639",
        default: isLight ? "#ffffff" : "#1e2231",
      },
    },
    shape: {
      borderRadius: 16,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: OBR.isAvailable ? "transparent" : undefined,
          },
        },
      },
      MuiButtonBase: {
        defaultProps: {
          disableRipple: true,
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundImage: isLight
              ? "linear-gradient(rgba(0, 0, 0, 0.04), rgba(0, 0, 0, 0.04))"
              : "linear-gradient(rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.06))",
          },
        },
      },
    },
  });
}

export function PluginThemeProvider({
  children,
}: {
  children?: React.ReactNode;
}) {
  const uiAccent = usePreferencesStore((state) => state.uiAccent);
  const [obrTheme, setObrTheme] = useState<Theme | undefined>(undefined);
  const [ready, setReady] = useState(() => OBR.isReady);

  useEffect(() => {
    if (OBR.isAvailable) {
      OBR.onReady(() => setReady(true));
    }
  }, []);

  useEffect(() => {
    if (ready) {
      OBR.theme.getTheme().then(setObrTheme);
      return OBR.theme.onChange(setObrTheme);
    }
  }, [ready]);

  const theme = useMemo(() => buildTheme(obrTheme, uiAccent), [obrTheme, uiAccent]);

  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}