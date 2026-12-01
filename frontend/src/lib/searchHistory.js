const KEY = "apna_recent_food_searches";
const LIMIT = 6;

export function readSearchHistory() {
  try {
    const entries = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(entries)
      ? entries.filter((entry) => typeof entry === "string" && entry.trim()).slice(0, LIMIT)
      : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(entries) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Searching still works when browser storage is unavailable.
  }
}

export function recordSearch(query) {
  const key = query.normalize("NFKC").toLowerCase();
  const recent = [query, ...readSearchHistory().filter((entry) => entry.normalize("NFKC").toLowerCase() !== key)].slice(0, LIMIT);
  saveSearchHistory(recent);
  return recent;
}
