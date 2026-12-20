import {useEffect, useRef, useState} from "react";
import {Capacitor} from "@capacitor/core";
import PropTypes from "prop-types";
import current from "../lib/androidRelease.json";
import {apkUrl, checkRelease} from "../lib/androidUpdate";
import "./AndroidUpdate.css";

const android = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export default function AndroidUpdate({manual = false}) {
  const [request, setRequest] = useState(manual ? 0 : 1);
  const [status, setStatus] = useState("");
  const [release, setRelease] = useState(null);
  const dialog = useRef(null);

  useEffect(() => {
    if (!android || !request) return;
    let mounted = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    setStatus("Checking for updates…");
    checkRelease(current, controller.signal).then(next => {
      if (!mounted) return;
      setStatus(next ? "" : "You’re up to date.");
      if (next) setRelease(next);
    }).catch(() => {
      if (mounted) setStatus("Can’t check right now. Please try again.");
    }).finally(() => clearTimeout(timeout));
    return () => {
      mounted = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [request]);

  useEffect(() => {
    if (release) dialog.current.showModal();
  }, [release]);

  if (!android) return null;
  const title = manual ? "profile-update-title" : "launch-update-title";
  return <>
    {manual && <section className="profile-panel">
      <h2>App updates</h2>
      <p>Apna Baithak · Version {current.versionName}</p>
      <button type="button" className="profile-primary" disabled={status === "Checking for updates…"}
        onClick={() => setRequest(n => n + 1)}>Check for updates</button>
      <p role="status">{status}</p>
    </section>}
    {release && <dialog ref={dialog} className="ab-update" aria-labelledby={title}
      onClose={() => setRelease(null)}>
      <div className="ab-update-banner">
        <img src="/apna-brand-192.png" alt="Apna Baithak" width="92" height="92" />
      </div>
      <div className="ab-update-content">
        <strong>Version {release.versionName}{release.size && " · " + release.size}</strong>
        <h2 id={title}>New version is here</h2>
        {release.notes && <p>{release.notes}</p>}
        <a href={apkUrl} onClick={() => dialog.current.close()}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>
          </svg>
          Update now
        </a>
        <small>Open the downloaded APK and tap Update in Android.</small>
        <button type="button" onClick={() => dialog.current.close()}>Later</button>
      </div>
    </dialog>}
  </>;
}
AndroidUpdate.propTypes = {manual:PropTypes.bool};
