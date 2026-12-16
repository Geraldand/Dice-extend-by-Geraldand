// background.ts
import OBR from "@owlbear-rodeo/sdk";
import { getPluginId } from "./plugin/getPluginId";
import {
  EXTERNAL_COMMAND_META_KEY,
  EXTERNAL_ROLL_CHANNEL,
  enqueuePendingExternalRoll,
  normalizeExternalCommand,
} from "./plugin/externalRollBridge";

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

  const handledCommandIds = new Set<string>();
  const dispatchIncomingCommand = (raw: unknown) => {
    const cmd = normalizeExternalCommand(raw);
    if (!cmd) return;
    if (handledCommandIds.has(cmd.id)) return;
    handledCommandIds.add(cmd.id);
    if (handledCommandIds.size > 60) {
      const first = handledCommandIds.values().next().value;
      if (first) handledCommandIds.delete(first);
    }
    enqueuePendingExternalRoll(cmd);
    OBR.action.open().catch(() => {});
  };

  // Always-on zero-metadata local broadcast listener for Character Sheet / Initiative rolls
  OBR.broadcast.onMessage(EXTERNAL_ROLL_CHANNEL, (event) => {
    dispatchIncomingCommand(event.data);
  });

  // Backward-compatible always-on player.metadata listener so closed popover never drops external rolls
  let clearingMeta = false;
  const checkPlayerMeta = (meta: Record<string, unknown> | undefined) => {
    if (!meta || clearingMeta) return;
    const raw = meta[EXTERNAL_COMMAND_META_KEY];
    if (!raw) return;
    clearingMeta = true;
    dispatchIncomingCommand(raw);
    OBR.player
      .setMetadata({ [EXTERNAL_COMMAND_META_KEY]: undefined })
      .catch(() => {})
      .finally(() => {
        clearingMeta = false;
      });
  };

  OBR.player.getMetadata().then(checkPlayerMeta).catch(() => {});
  OBR.player.onChange((player) => {
    checkPlayerMeta(player.metadata);
  });
});
