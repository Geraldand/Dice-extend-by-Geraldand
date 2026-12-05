// File: src/controls/sessionSummary.ts
import { DiceGroupHistory, RoomRollHistory } from "./history";
import { evaluateCriticalFromGroups } from "./historyDb";

export interface RollLabelStat {
  label: string;
  count: number;
}

export interface PlayerSessionStat {
  displayName: string;
  color: string;
  avatarUrl?: string;
  totalRolls: number;
  d20Count: number;
  d20Avg: number | null;
  highRollCount: number;
  critCount: number;
  fumbleCount: number;
  highestTotal: number;
  highestLabel?: string;
  topLabels: RollLabelStat[];
  momentumPercent: number;
}

export interface SessionHighlight {
  title: string;
  winner: string;
  color: string;
  avatarUrl?: string;
  detail: string;
  accent: "gold" | "emerald" | "primary" | "sky";
}

export interface SessionSummaryPayload {
  generatedAt: number;
  sinceTimestamp?: number;
  totalRolls: number;
  partyAvgD20: number | null;
  totalHighRolls: number;
  totalCrits: number;
  totalFumbles: number;
  highlights: SessionHighlight[];
  players: PlayerSessionStat[];
}

export interface AvatarLookup {
  byId: Record<string, string>;
  byName: Record<string, string>;
}

export const SESSION_SUMMARY_STORAGE_KEY = "obr-dice-session-summary-v2";

function normalizeGroups(log: RoomRollHistory): DiceGroupHistory[] {
  if (Array.isArray(log.groups) && log.groups.length > 0) return log.groups;
  if (Array.isArray(log.dice) && log.dice.length > 0) {
    let combination = log.combination;
    if (!combination && (log as any).advantage) {
      combination = (log as any).advantage === "ADVANTAGE" ? "HIGHEST" : "LOWEST";
    }
    return [{ combination: combination || "SUM", dice: log.dice }];
  }
  return [];
}

function resolveAvatar(
  entry: RoomRollHistory,
  ownerName: string,
  lookup?: AvatarLookup
): string | undefined {
  if (entry.avatarUrl && entry.avatarUrl.startsWith("http")) {
    return entry.avatarUrl;
  }
  if (!lookup) return undefined;
  if (entry.tokenId && lookup.byId[entry.tokenId]) {
    return lookup.byId[entry.tokenId];
  }
  const normalizedName = ownerName.trim().toLowerCase();
  if (normalizedName && lookup.byName[normalizedName]) {
    return lookup.byName[normalizedName];
  }
  return undefined;
}

export function buildSessionSummary(
  historyLog: RoomRollHistory[],
  options?: {
    includeHidden?: boolean;
    sinceTimestamp?: number;
    avatarLookup?: AvatarLookup;
  }
): SessionSummaryPayload {
  const includeHidden = Boolean(options?.includeHidden);
  const sinceTimestamp = options?.sinceTimestamp || 0;
  const avatarLookup = options?.avatarLookup;

  const source = historyLog.filter((item) => {
    if (!includeHidden && item.hidden) return false;
    if (sinceTimestamp > 0 && item.timestamp < sinceTimestamp) return false;
    return true;
  });

  let totalD20Count = 0;
  let totalD20Sum = 0;
  let totalHighRolls = 0;
  let totalCrits = 0;
  let totalFumbles = 0;

  const map = new Map<
    string,
    {
      displayName: string;
      color: string;
      avatarUrl?: string;
      totalRolls: number;
      d20Count: number;
      d20Sum: number;
      highRollCount: number;
      critCount: number;
      fumbleCount: number;
      highestTotal: number;
      highestLabel?: string;
      labelCounts: Map<string, number>;
    }
  >();

  let globalHighest: {
    total: number;
    owner: string;
    color: string;
    avatarUrl?: string;
    label?: string;
  } | null = null;

  for (const entry of source) {
    const ownerName = entry.characterName || entry.playerName || "冒險者";
    const ownerColor = entry.playerColor || "#bb99ff";
    const resolvedAvatar = resolveAvatar(entry, ownerName, avatarLookup);

    let rec = map.get(ownerName);
    if (!rec) {
      rec = {
        displayName: ownerName,
        color: ownerColor,
        avatarUrl: resolvedAvatar,
        totalRolls: 0,
        d20Count: 0,
        d20Sum: 0,
        highRollCount: 0,
        critCount: 0,
        fumbleCount: 0,
        highestTotal: entry.total,
        highestLabel: entry.label,
        labelCounts: new Map<string, number>(),
      };
      map.set(ownerName, rec);
    } else if (!rec.avatarUrl && resolvedAvatar) {
      rec.avatarUrl = resolvedAvatar;
    }

    rec.totalRolls += 1;

    if (entry.label && entry.label.trim()) {
      const cleanLabel = entry.label.trim();
      rec.labelCounts.set(cleanLabel, (rec.labelCounts.get(cleanLabel) || 0) + 1);
    }

    if (entry.total > rec.highestTotal) {
      rec.highestTotal = entry.total;
      rec.highestLabel = entry.label;
    }

    if (!globalHighest || entry.total > globalHighest.total) {
      globalHighest = {
        total: entry.total,
        owner: ownerName,
        color: ownerColor,
        avatarUrl: rec.avatarUrl,
        label: entry.label,
      };
    }

    const groups = normalizeGroups(entry);
    const crit =
      entry.criticalStatus !== undefined
        ? entry.criticalStatus
        : evaluateCriticalFromGroups(groups);

    if (crit === "SUCCESS") {
      totalCrits += 1;
      rec.critCount += 1;
    } else if (crit === "FAILURE") {
      totalFumbles += 1;
      rec.fumbleCount += 1;
    }

    for (const grp of groups) {
      const d20s = grp.dice.filter((d) => d.type === "D20");
      if (d20s.length === 0) continue;

      if (grp.combination === "HIGHEST" || grp.combination === "LOWEST") {
        const vals = d20s.map((d) => d.value || 0);
        const kept = grp.combination === "HIGHEST" ? Math.max(...vals) : Math.min(...vals);
        totalD20Count += 1;
        totalD20Sum += kept;
        rec.d20Count += 1;
        rec.d20Sum += kept;
        if (kept >= 15) {
          totalHighRolls += 1;
          rec.highRollCount += 1;
        }
      } else {
        for (const d of d20s) {
          const v = d.value || 0;
          totalD20Count += 1;
          totalD20Sum += v;
          rec.d20Count += 1;
          rec.d20Sum += v;
          if (v >= 15) {
            totalHighRolls += 1;
            rec.highRollCount += 1;
          }
        }
      }
    }
  }

  const maxRolls = Math.max(1, ...Array.from(map.values()).map((p) => p.totalRolls));

  const players: PlayerSessionStat[] = Array.from(map.values())
    .map((p) => {
      const avg = p.d20Count > 0 ? Number((p.d20Sum / p.d20Count).toFixed(1)) : null;
      const topLabels = Array.from(p.labelCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([label, count]) => ({ label, count }));

      // Positive visual momentum bar emphasizing successes, high rolls, and participation
      const avgFactor = avg !== null ? Math.min(1, avg / 20) : 0.65;
      const highFactor = p.d20Count > 0 ? Math.min(1, (p.highRollCount / p.d20Count) * 1.4) : 0.5;
      const activityFactor = Math.min(1, p.totalRolls / maxRolls);
      const rawPercent = Math.round((avgFactor * 0.45 + highFactor * 0.35 + activityFactor * 0.2) * 100);
      const momentumPercent = Math.max(28, Math.min(100, rawPercent));

      return {
        displayName: p.displayName,
        color: p.color,
        avatarUrl: p.avatarUrl,
        totalRolls: p.totalRolls,
        d20Count: p.d20Count,
        d20Avg: avg,
        highRollCount: p.highRollCount,
        critCount: p.critCount,
        fumbleCount: p.fumbleCount,
        highestTotal: p.highestTotal,
        highestLabel: p.highestLabel,
        topLabels,
        momentumPercent,
      };
    })
    .sort((a, b) => b.critCount - a.critCount || b.highRollCount - a.highRollCount || b.totalRolls - a.totalRolls);

  // Build purely encouraging, high-point highlights
  const highlights: SessionHighlight[] = [];

  const topCrit = [...players]
    .filter((p) => p.critCount > 0)
    .sort((a, b) => b.critCount - a.critCount)[0];
  if (topCrit) {
    highlights.push({
      title: "大成功！",
      winner: topCrit.displayName,
      color: topCrit.color,
      avatarUrl: topCrit.avatarUrl,
      detail: `${topCrit.critCount} 次自然 20`,
      accent: "gold",
    });
  }

  if (globalHighest) {
    highlights.push({
      title: "幸運好手氣",
      winner: globalHighest.owner,
      color: globalHighest.color,
      avatarUrl: globalHighest.avatarUrl,
      detail: globalHighest.label
        ? `${globalHighest.total}・${globalHighest.label}`
        : `${globalHighest.total}`,
      accent: "primary",
    });
  }

  const topHigh = [...players]
    .filter((p) => p.highRollCount > 0)
    .sort((a, b) => b.highRollCount - a.highRollCount)[0];
  if (topHigh) {
    highlights.push({
      title: "很多顆傷害骰",
      winner: topHigh.displayName,
      color: topHigh.color,
      avatarUrl: topHigh.avatarUrl,
      detail: `${topHigh.highRollCount} 次擲出 15 以上`,
      accent: "emerald",
    });
  }

  const d20Eligible = players.filter((p) => p.d20Count >= 2 && p.d20Avg !== null);
  if (d20Eligible.length > 0 && highlights.length < 4) {
    const luckiest = [...d20Eligible].sort((a, b) => (b.d20Avg || 0) - (a.d20Avg || 0))[0];
    highlights.push({
      title: "團隊支柱",
      winner: luckiest.displayName,
      color: luckiest.color,
      avatarUrl: luckiest.avatarUrl,
      detail: `d20 平均 ${luckiest.d20Avg}`,
      accent: "sky",
    });
  }

  if (players.length > 0 && highlights.length < 4) {
    const mostActive = [...players].sort((a, b) => b.totalRolls - a.totalRolls)[0];
    highlights.push({
      title: "積極行動",
      winner: mostActive.displayName,
      color: mostActive.color,
      avatarUrl: mostActive.avatarUrl,
      detail: `全場共擲 ${mostActive.totalRolls} 次`,
      accent: "sky",
    });
  }

  return {
    generatedAt: Date.now(),
    sinceTimestamp: sinceTimestamp || undefined,
    totalRolls: source.length,
    partyAvgD20: totalD20Count > 0 ? Number((totalD20Sum / totalD20Count).toFixed(1)) : null,
    totalHighRolls,
    totalCrits,
    totalFumbles,
    highlights: highlights.slice(0, 4),
    players,
  };
}