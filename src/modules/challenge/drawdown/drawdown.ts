/**
 * Pure drawdown maths + alert-level logic (no I/O, unit tested).
 * Drawdown % is measured against fixed reference balances:
 *   max   = (starting_balance - equity) / starting_balance
 *   daily = (day_start_equity - equity) / starting_balance   (prop-firm convention)
 */
export type AlertKind = "daily" | "max";
export type AlertLevel = number | "breach"; // warning % of limit used, or breach

export interface DrawdownInput {
  startingBalance: number;
  dayStartEquity: number;
  equity: number;
  dailyLimitPct: number; // e.g. 5
  maxLimitPct: number; // e.g. 10
}

export interface DrawdownState {
  dailyPct: number;
  maxPct: number;
  dailyUsedPct: number; // % of the daily limit consumed
  maxUsedPct: number;
}

export const computeDrawdown = (i: DrawdownInput): DrawdownState => {
  const pct = (loss: number) =>
    i.startingBalance > 0 ? Math.max(0, (loss / i.startingBalance) * 100) : 0;
  const dailyPct = pct(i.dayStartEquity - i.equity);
  const maxPct = pct(i.startingBalance - i.equity);
  return {
    dailyPct,
    maxPct,
    dailyUsedPct: i.dailyLimitPct > 0 ? (dailyPct / i.dailyLimitPct) * 100 : 0,
    maxUsedPct: i.maxLimitPct > 0 ? (maxPct / i.maxLimitPct) * 100 : 0,
  };
};

export const parseWarningLevels = (csv: string): number[] =>
  csv
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => n > 0 && n < 100)
    .sort((a, b) => a - b);

export interface PendingAlert {
  kind: AlertKind;
  level: AlertLevel;
  key: string; // dedupe key stored on the account
  usedPct: number;
  drawdownPct: number;
  limitPct: number;
}

/**
 * Returns alerts that should fire now, only the highest unsent level per kind
 * (so a sudden 85% jump sends one "80%" warning, not 50% + 80%), but marks
 * lower levels as sent too via `markKeys`.
 */
export const pendingAlerts = (
  state: DrawdownState,
  limits: { dailyLimitPct: number; maxLimitPct: number },
  sentKeys: string[],
  warningLevels: number[],
  dayKey: string,
): { fire: PendingAlert[]; markKeys: string[] } => {
  const sent = new Set(sentKeys);
  const fire: PendingAlert[] = [];
  const markKeys: string[] = [];

  const kinds: { kind: AlertKind; used: number; dd: number; limit: number }[] = [
    { kind: "daily", used: state.dailyUsedPct, dd: state.dailyPct, limit: limits.dailyLimitPct },
    { kind: "max", used: state.maxUsedPct, dd: state.maxPct, limit: limits.maxLimitPct },
  ];

  for (const k of kinds) {
    const scope = k.kind === "daily" ? `:${dayKey}` : "";
    const levels: AlertLevel[] = [...warningLevels, "breach"];
    const reached = levels.filter((l) =>
      l === "breach" ? k.used >= 100 : k.used >= l,
    );
    if (!reached.length) continue;
    const keys = reached.map((l) => `${k.kind}:${l}${scope}`);
    keys.forEach((key) => !sent.has(key) && markKeys.push(key));
    const top = reached[reached.length - 1];
    const topKey = keys[keys.length - 1];
    if (!sent.has(topKey)) {
      fire.push({
        kind: k.kind,
        level: top,
        key: topKey,
        usedPct: k.used,
        drawdownPct: k.dd,
        limitPct: k.limit,
      });
    }
  }
  return { fire, markKeys };
};
