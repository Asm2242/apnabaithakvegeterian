import { Capacitor } from "@capacitor/core";

export const isCustomerApp = Capacitor.isNativePlatform();
const MENU_CACHE = "ab_customer_app_menu";
const MAX_MENU_AGE = 24 * 60 * 60 * 1000;

export function loadSavedMenu() {
  if (!isCustomerApp) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(MENU_CACHE));
    return Array.isArray(saved?.items) && Date.now() - saved.savedAt < MAX_MENU_AGE ? saved.items : null;
  } catch {
    return null;
  }
}

export function saveMenu(items) {
  if (!isCustomerApp) return;
  try { localStorage.setItem(MENU_CACHE, JSON.stringify({ items, savedAt: Date.now() })); }
  catch { /* Cached browsing is optional when storage is full. */ }
}

export function cartTap() {
  if (isCustomerApp) import("@capacitor/haptics").then(({ Haptics, ImpactStyle }) =>
    Haptics.impact({ style: ImpactStyle.Light })).catch(() => {});
}

export async function shareRestaurant() {
  const { Share } = await import("@capacitor/share");
  await Share.share({ title: "Apna Baithak", text: "Explore the Apna Baithak menu", url: "https://apnabaithak.com/menu" });
}
