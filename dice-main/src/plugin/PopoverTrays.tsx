import OBR, { Player } from "@owlbear-rodeo/sdk";
import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import { PopoverTray } from "./PopoverTray";
import { getPluginId } from "./getPluginId";
import { RoomRollHistory } from "../controls/history";

export function PopoverTrays() {
  const [players, setPlayers] = useState<Player[]>([]);

  useEffect(() => {
    OBR.party.getPlayers().then(setPlayers);
  }, []);
  useEffect(() => OBR.party.onChange(setPlayers), []);

  const [visibleTrays, setVisibleTrays] = useState<string[]>([]);

  useEffect(() => {
    const playerIds = players.map((p) => p.connectionId);
    setVisibleTrays((visible) =>
      visible.filter((id) => playerIds.includes(id))
    );
  }, [players]);

  // Global audio listener moved from background.ts
  useEffect(() => {
    let lastProcessedHistoryId: string | null = null;

    OBR.room.getMetadata().then((metadata) => {
      const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
      if (history && history.length > 0) {
        lastProcessedHistoryId = history[history.length - 1].id;
      }
    });

    const playGlobalTone = (type: "SUCCESS" | "FAILURE") => {
      try {
        const audioSrc = type === "SUCCESS" ? "/success.mp3" : "/failure.mp3";
        const audio = new Audio(audioSrc);
        audio.volume = 0.10;
        audio.play().catch((e) => {
          console.warn("Audio play blocked by browser", e);
        });
      } catch (e) {
        console.warn("Audio error", e);
      }
    };

    return OBR.room.onMetadataChange((metadata) => {
      const history = metadata[getPluginId("rollHistory")] as RoomRollHistory[];
      if (!history || history.length === 0) return;

      const latestRoll = history[history.length - 1];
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
            diceList.forEach((d) => {
              if (d.type === "D20") {
                if (d.value === 20) has20 = true;
                if (d.value === 1) has1 = true;
              }
            });
          }
        };

        if (latestRoll.groups && latestRoll.groups.length > 0) {
          latestRoll.groups.forEach((group) => {
            processDiceGroup(group.combination || "SUM", group.dice);
          });
        } else if ((latestRoll as any).dice) {
          processDiceGroup(latestRoll.combination || "SUM", (latestRoll as any).dice);
        }

        if (has20) {
          playGlobalTone("SUCCESS");
        } else if (has1) {
          playGlobalTone("FAILURE");
        }
      }
    });
  }, []);

  function handleTrayToggle(connectionId: string, shown: boolean) {
    if (shown) {
      setVisibleTrays((visible) =>
        visible.includes(connectionId) ? visible : [...visible, connectionId]
      );
    } else {
      setVisibleTrays((visible) => visible.filter((id) => id !== connectionId));
    }
  }

  function handleTrayOpen(connectionId: string) {
    if (window.BroadcastChannel) {
      OBR.action.open();
      const channel = new BroadcastChannel(getPluginId("focused-tray"));
      channel.postMessage(connectionId);
      channel.close();
    }
  }

  // Hide popover when no trays are visible
  const hidden = visibleTrays.length === 0;
  useEffect(() => {
    if (hidden) {
      OBR.popover.setHeight(getPluginId("popover"), 0);
      OBR.popover.setWidth(getPluginId("popover"), 0);
    } else {
      // Height = Tray + Name + Bottom
      OBR.popover.setHeight(getPluginId("popover"), 298);
      // Width = Tray + Right
      OBR.popover.setWidth(getPluginId("popover"), 266);
    }
  }, [hidden]);

  return (
    <Box
      component="div"
      position="absolute"
      bottom="0"
      left="0"
      right="0"
      top="0"
      overflow="hidden"
    >
      {players.map((player) => (
        <PopoverTray
          key={player.connectionId}
          player={player}
          onToggle={handleTrayToggle}
          onOpen={handleTrayOpen}
        />
      ))}
    </Box>
  );
}
