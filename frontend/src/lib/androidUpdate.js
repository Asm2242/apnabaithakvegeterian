// Only the restaurant's HTTPS site may supply an installer. Never follow a
// download URL supplied by the version response.
const site = "https://apnabaithak.com/downloads/";
export const apkUrl = site + "Apna-Baithak.apk";

export function newerRelease(current, release) {
  if (release?.packageId !== current.packageId ||
      !Number.isSafeInteger(release.versionCode) || release.versionCode < 1 ||
      typeof release.versionName !== "string" || !/^\d+(\.\d+){1,3}$/.test(release.versionName) ||
      release.versionName.length > 24) throw new Error("Invalid release");
  if (release.versionCode <= current.versionCode) return null;
  return {
    versionName: release.versionName,
    notes: typeof release.notes === "string" ? release.notes.trim().slice(0,180) : "",
    size: Number.isSafeInteger(release.bytes) && release.bytes > 0 ?
      (release.bytes / 1000000).toFixed(1) + " MB" : "",
  };
}

export async function checkRelease(current, signal) {
  const response = await fetch(site + "update.json", {
    cache:"no-store", credentials:"omit", redirect:"error", signal
  });
  if (!response.ok) throw new Error("Update service unavailable");
  return newerRelease(current, await response.json());
}
