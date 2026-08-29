import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./plugin/getPluginId";
import { RoomRollHistory } from "./controls/history";

// Play global critical audio with 15% volume
function playGlobalTone(type: "SUCCESS" | "FAILURE") {
  try {
    const audioSrc = type === "SUCCESS" ? "/success.mp3" : "/failure.mp3";
    const audio = new Audio(audioSrc);
    audio.volume = 0.10;
    audio.play().catch((e) => {
      console.warn("Audio play blocked by browser:", e);
    });
  } catch (e) {
    console.warn("Audio error", e);
  }
}

OBR.onReady(() => {
  OBR.popover.open({
    id: getPluginId("popover"),
    url: "/popover.html",
    width: 0,
    height: 0,
    anchorOrigin: { horizontal: "RIGHT", vertical: "BOTTOM" },
    transformOrigin: { horizontal: "RIGHT", vertical: "BOTTOM" },
    disableClickAway: true,
    hidePaper: true,
    marginThreshold: 0,
  });

  let lastProcessedHistoryId: string | null = null;

  // Fetch initial history to avoid playing sounds for old rolls upon entering the room
  OBR.room.getMetadata().then((metadata) => {
    const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
    if (history && history.length > 0) {
      lastProcessedHistoryId = history[history.length - 1].id;
    }
  });

  // Global listener for all dice rolls in the room
  OBR.room.onMetadataChange((metadata) => {
    const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
    if (!history || history.length === 0) return;

    const latestRoll = history[history.length - 1];

    // Process only if it is a genuinely new roll
    if (latestRoll.id !== lastProcessedHistoryId) {
      lastProcessedHistoryId = latestRoll.id;

      let has20 = false;
      let has1 = false;

      const processDiceGroup = (combination: string, diceList: any[]) => {
        if (combination === "HIGHEST" || combination === "LOWEST") {
          const d20s = diceList.filter((d) => d.type === "D20");
          if (d20s.length > 0) {
            const vals = d20s.map((d) => d.value || 0);
            const finalVal = combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
            if (finalVal === 20) has20 = true;
            if (finalVal === 1) has1 = true;
          }
        } else {
          // Standard sum evaluation
          diceList.forEach((d) => {
            if (d.type === "D20") {
              if (d.value === 20) has20 = true;
              if (d.value === 1) has1 = true;
            }
          });
        }
      };

      // Extract details based on standard or grouped formatting
      if (latestRoll.groups && latestRoll.groups.length > 0) {
        latestRoll.groups.forEach((group) => {
          processDiceGroup(group.combination || "SUM", group.dice);
        });
      } else if (latestRoll.dice) {
        processDiceGroup(latestRoll.combination || "SUM", latestRoll.dice);
      }

      // Trigger the local sound for whoever is receiving this update
      if (has20) {
        playGlobalTone("SUCCESS");
      } else if (has1) {
        playGlobalTone("FAILURE");
      }
    }
  });
});