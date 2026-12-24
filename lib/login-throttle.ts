/** Bremst das Durchprobieren von Passwörtern. Der Zähler liegt im Arbeitsspeicher und reicht für eine Instanz. */
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 10_000;

const failures = new Map<string, { count: number; resetAt: number }>();

export function isLoginBlocked(key: string, now = Date.now()): boolean {
  const entry = failures.get(key);
  return Boolean(entry && entry.resetAt > now && entry.count >= MAX_FAILURES);
}

export function recordFailedLogin(key: string, now = Date.now()): void {
  const entry = failures.get(key);
  if (entry && entry.resetAt > now) {
    entry.count += 1;
    return;
  }
  if (failures.size >= MAX_KEYS) {
    for (const [oldKey, old] of failures) if (old.resetAt <= now) failures.delete(oldKey);
    if (failures.size >= MAX_KEYS) failures.delete(failures.keys().next().value!);
  }
  failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
}

export function clearLoginAttempts(key: string): void {
  failures.delete(key);
}
