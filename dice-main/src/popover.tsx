// File: src/popover.tsx
import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";

import CssBaseline from "@mui/material/CssBaseline";

import "./fonts/fonts.css";
import { GlobalStyles } from "./GlobalStyles";
import { PluginThemeProvider } from "./plugin/PluginThemeProvider";
import { PluginGate } from "./plugin/PluginGate";

const isSummaryModal =
  new URLSearchParams(window.location.search).get("mode") === "summary";

const loadPopoverTrays = () =>
  import("./plugin/PopoverTrays").then((m) => ({ default: m.PopoverTrays }));
const loadSessionSummary = () =>
  import("./controls/SessionSummaryModal").then((m) => ({
    default: m.SessionSummaryModal,
  }));

// Kick off active chunk download in parallel with OBR.onReady()
if (isSummaryModal) loadSessionSummary();
else loadPopoverTrays();

const PopoverTrays = lazy(loadPopoverTrays);
const SessionSummaryModal = lazy(loadSessionSummary);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <PluginThemeProvider>
      <CssBaseline />
      <GlobalStyles />
      <PluginGate>
        <Suspense fallback={null}>
          {isSummaryModal ? <SessionSummaryModal /> : <PopoverTrays />}
        </Suspense>
      </PluginGate>
    </PluginThemeProvider>
  </React.StrictMode>
);
