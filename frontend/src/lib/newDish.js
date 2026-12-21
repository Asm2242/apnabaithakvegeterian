const week = 7 * 24 * 60 * 60 * 1000;

export function isNewDish(publishedAt, now = Date.now()) {
  if (!publishedAt) return false;
  const age = now - Date.parse(publishedAt);
  return age >= 0 && age < week;
}
