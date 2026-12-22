import React, { useState, useEffect, useRef } from "react";
import { Heart, X } from "lucide-react";
import { ProfilePhoto } from "./ProfilePhoto";
import { api } from "./model";
const act = window.nest?.action;
const mark = <img className="logo" alt="" src="/mark.svg" />;
export function Welcome({ refresh }: { refresh: () => Promise<void> }) {
  const [photo, pick] = useState<File | null>(null);
  const [join, mode] = useState("Create"),
    [locked, lock] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    api("health")
      .then((x) => lock(x.locked))
      .catch(() => fail("Server unavailable"));
  }, []);
  return (
    <main className="welcome">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail("");
          try {
            await api(
              "start",
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (photo && join !== "Link device") {
              try {
                await api("profile/photo", "PUT", photo);
              } catch {
                sessionStorage.setItem(
                  "photoWarning",
                  "You're connected. Your photo could not be saved. Try a smaller image in Settings.",
                );
              }
            }
            await refresh();
          } catch (err) {
            fail((err as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        {mark}
        <h1>LoveNest</h1>
        <p>A little corner of the world for two.</p>
        <div className="tabs">
          {["Create", "Join partner", "Link device"].map((t) => (
            <button
              key={t}
              type="button"
              className={t === join ? "active" : ""}
              onClick={() => {
                pick(null);
                mode(t);
                fail("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {join !== "Link device" && (
          <ProfilePhoto choice={photo} change={pick} busy={busy} />
        )}
        {join !== "Link device" && (
          <label key="display">
            Your display name
            <input
              name="display"
              maxLength={30}
              required
              placeholder="How should we call you?"
            />
          </label>
        )}
        <label key="label">
          Device name
          <input
            name="label"
            maxLength={30}
            required
            defaultValue={
              act ? "My desktop" : innerWidth < 650 ? "My phone" : "My browser"
            }
          />
        </label>
        {join === "Create" ? (
          locked && (
            <label>
              Server setup key
              <input type="password" name="password" required />
            </label>
          )
        ) : (
          <label>
            {join === "Link device"
              ? "Device code from your profile"
              : "Invite from your partner"}
            <input
              name="code"
              required
              placeholder="12-character code"
              maxLength={12}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {join === "Create"
            ? "Create our space"
            : join === "Join partner"
              ? "Join this space"
              : "Connect device"}{" "}
          <Heart />
        </button>
        <small>
          {join === "Create"
            ? "Invite your partner after setup. Keep this device signed in."
            : "In Our Space, generate a new code on the connected device."}
        </small>
      </form>
    </main>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
