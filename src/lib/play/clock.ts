export type PlayClockSnapshot = {
  elapsedSeconds: number;
  remainingSeconds: number;
  overtimeSeconds: number;
  expired: boolean;
  label: string;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Relógio de partida: `H:MM:SS` ou `M:SS`. Depois de zero, `+` e o tempo extra. */
export function formatPlayClock(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "+" : "";
  const absolute = Math.abs(Math.trunc(totalSeconds));
  const hours = Math.floor(absolute / 3600);
  const minutes = Math.floor((absolute % 3600) / 60);
  const seconds = absolute % 60;
  if (hours > 0) {
    return `${sign}${hours}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${sign}${minutes}:${pad2(seconds)}`;
}

export function snapshotPlayClock(
  startedAt: number,
  timeLimitSeconds: number,
  now: number,
): PlayClockSnapshot {
  const elapsedSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  if (timeLimitSeconds <= 0) {
    return {
      elapsedSeconds,
      remainingSeconds: 0,
      overtimeSeconds: 0,
      expired: false,
      label: "",
    };
  }
  const remainingSeconds = timeLimitSeconds - elapsedSeconds;
  const expired = remainingSeconds <= 0;
  const overtimeSeconds = expired ? elapsedSeconds - timeLimitSeconds : 0;
  return {
    elapsedSeconds,
    remainingSeconds,
    overtimeSeconds,
    expired,
    label: expired
      ? formatPlayClock(-overtimeSeconds)
      : formatPlayClock(remainingSeconds),
  };
}

export function clampTimeLimitSeconds(value: number): number {
  if (!Number.isFinite(value)) {
    return 60 * 60;
  }
  const rounded = Math.round(value);
  if (rounded === 0) {
    return 0;
  }
  return Math.min(3 * 60 * 60, Math.max(5 * 60, rounded));
}
