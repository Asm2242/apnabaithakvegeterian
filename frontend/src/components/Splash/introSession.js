// Keep the original once-per-tab-session behavior without gating route rendering.
export function shouldShowIntro(pathname, browser = globalThis.window) {
  if (pathname !== "/" || !browser) return false;
  if (browser.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  try { return browser.sessionStorage.getItem("ab_intro") !== "1"; }
  catch { return true; }
}
export function rememberIntro(browser = globalThis.window) {
  try { browser?.sessionStorage.setItem("ab_intro", "1"); }
  catch { /* Browsers that block storage should never block the homepage. */ }
}
