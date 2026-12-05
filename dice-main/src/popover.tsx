// File: src/popover.tsx
import React from "react";
import ReactDOM from "react-dom/client";

import CssBaseline from "@mui/material/CssBaseline";

import "./fonts/fonts.css";
import { GlobalStyles } from "./GlobalStyles";
import { PluginThemeProvider } from "./plugin/PluginThemeProvider";
import { PopoverTrays } from "./plugin/PopoverTrays";
import { PluginGate } from "./plugin/PluginGate";
import { SessionSummaryModal } from "./controls/SessionSummaryModal";

const isSummaryModal =
  new URLSearchParams(window.location.search).get("mode") === "summary";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginThemeProvider>
      <CssBaseline />
      <GlobalStyles />
      <PluginGate>
        {isSummaryModal ? <SessionSummaryModal /> : <PopoverTrays />}
      </PluginGate>
    </PluginThemeProvider>
  </React.StrictMode>
);