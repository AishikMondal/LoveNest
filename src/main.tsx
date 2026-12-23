import { ProfilePhoto } from "./ProfilePhoto";
import { Home } from "./Home";
import { Welcome, Modal } from "./onboarding";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Heart,
  StickyNote,
  Camera,
  CalendarDays,
  ListChecks,
  HeartHandshake,
  Settings,
  ChevronRight,
  Plus,
  Link2,
  Copy,
  ImagePlus,
  Pin,
  Trash2,
  Paperclip,
  Upload,
  Download,
  Menu,
  Send,
  Monitor,
} from "lucide-react";
import {
  api,
  photoURL,
  demo,
  file,
  fmt,
  nav,
  asLocal,
  colors,
  type Item,
  type Kind,
  type State,
} from "./model";
import { useSession } from "./session";
import { Widget, Heart3D } from "./widget";
import "@fontsource/nunito/latin-500.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/caveat/latin-600.css";
import "./style.css";
const icons = [
  House,
  Heart,
  StickyNote,
  Camera,
  CalendarDays,
  ListChecks,
  HeartHandshake,
  Settings,
];
const mark = <img className="logo" alt="" src="/mark.svg" />;
const act = window.nest?.action;
function App() {
  const session = useSession();
  if (session.s === undefined)
    return (
      <main className="welcome">{session.error || "Opening your nest…"}</main>
    );
  if (session.s === null) return <Welcome refresh={session.refresh} />;
  return <Dashboard {...session} s={session.s} />;
}
function Dashboard({
  s,
  refresh,
  online,
  live,
  error,
  fail,
  settings,
  pending,
  sendNote,
}: ReturnType<typeof useSession> & { s: State }) {
  const [tab, show] = useState(0),
    [open, toggle] = useState(false),
    [edit, setEdit] = useState<Partial<Item>>(),
    [photo, view] = useState<Item>(),
    [code, invite] = useState<{
      code: string;
      expires: number;
      kind: string;
    }>(),
    [serverUrl, setServerUrl] = useState<string>(),
    [busy, wait] = useState(false),
    [toast, tell] = useState(""),
    [theme, choose] = useState(localStorage.theme || "pink"),
    [reaction, pop] = useState<Item>();
  const [selection, choosePhoto] = useState<File | null>(null);
  const upload = useRef<HTMLInputElement>(null),
    previous = useRef<string[]>([]);
  const mine = s.people.find((p) => p.id === s.me)!,
    other = s.people.find((p) => p.id !== s.me);
  const by = (k: Kind) => s.items.filter((x) => x.kind === k),
    photos = by("photo"),
    notes = by("note"),
    goals = by("goal"),
    dates = by("date").sort((a, b) => a.eventTime! - b.eventTime!),
    next = dates.find((x) => x.eventTime! > Date.now()),
    hearts = by("heart");
  const who = (id: string) =>
    s.people.find((p) => p.id === id)?.name || "Former partner";
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => tell(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (code?.kind === "partner" && other) invite(undefined);
  }, [other, code]);
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(
      () => invite(undefined),
      Math.max(0, code.expires - Date.now()),
    );
    return () => clearTimeout(t);
  }, [code]);
  useEffect(() => {
    const latest = s.items[0];
    if (
      !act &&
      previous.current.length &&
      latest &&
      !previous.current.includes(latest.id) &&
      latest.author !== s.me
    ) {
      if (latest.kind === "heart") pop(latest);
      else tell(who(latest.author) + " shared a " + latest.kind + " ♡");
    }
    previous.current = ["start", ...s.items.map((x) => x.id)];
  }, [s]);
  useEffect(() => {
    const gs = window.nest?.getServer;
    if (gs) gs().then(setServerUrl).catch(() => {});
  }, []);
  function go(i: number) {
    choosePhoto(null);
    show(i);
    toggle(false);
    fail("");
  }
  async function job(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function makeCode(kind: string) {
    job(async () => {
      invite({ ...(await api("invites", "POST", { kind })), kind });
    });
  }
  function pin(it: Item) {
    act?.("pin", it.id);
  }
  const pinned = (it: Item) => settings?.pins.includes(it.id);
  const pinButton = (it: Item) =>
    act && (
      <button onClick={() => pin(it)}>
        <Pin />
        {pinned(it) ? "Unpin" : "Pin to desktop"}
      </button>
    );
  function erase(it: Item) {
    if (confirm("Delete this " + it.kind + " for both of you?"))
      job(async () => {
        await api("items/" + it.id + "?version=" + it.version, "DELETE");
        setEdit(undefined);
        view(undefined);
      });
  }
  function add(kind: Kind) {
    setEdit({ kind, color: colors[s.items.length % 4] });
    fail("");
  }
  function send() {
    job(async () => {
      const id = crypto.randomUUID();
      await api("items", "POST", {
        kind: "heart",
        body: "Thinking of you ♡",
        id,
      });
      tell(other ? "Heart sent to " + other.name + " ♡" : "Heart saved ♡");
      if (act) {
        await refresh();
        act("showHeart", id);
      } else pop({ id, author: s.me } as Item);
    });
  }
  function pick(images: boolean) {
    const el = upload.current!;
    el.accept = images ? "image/jpeg,image/png" : ".pdf,.txt,.png,.jpg,.jpeg";
    el.click();
  }
  const share = (
    <div className="actions">
      <button className="primary" disabled={busy} onClick={send}>
        <Heart />
        Send heart
      </button>
      <button onClick={() => add("note")}>
        <Plus />
        Note
      </button>
      <button onClick={() => pick(true)}>
        <ImagePlus />
        Photo
      </button>
      <button onClick={() => pick(false)}>
        <Paperclip />
        File
      </button>
    </div>
  );
  const people = (
    <section className="people">
      {[s.people[0], s.people[1]].map((p, i) => (
        <button
          className="person"
          key={i}
          onClick={() => go(p?.id === s.me ? 7 : 1)}
        >
          <span className="portrait">
            {p && photoURL(p) ? (
              <img alt={p.name + " profile"} src={photoURL(p)} />
            ) : (
              p?.name[0] || <Plus />
            )}
            <b>♥</b>
          </span>
          <span>
            <strong>
              {p?.name || "Partner"} <em>♡</em>
            </strong>
            <small>
              <i className={p && online.includes(p.id) ? "green" : ""} />
              {p ? (online.includes(p.id) ? "Online" : "Offline") : "Invite"}
            </small>
          </span>
        </button>
      ))}
      <div className="pair card">
        <b>
          <Link2 />
          {code
            ? code.kind === "partner"
              ? "Partner code"
              : "Device code"
            : other
              ? "Our devices"
              : "Our pairing code"}
        </b>
        {code ? (
          <button
            className="code"
            onClick={() =>
              navigator.clipboard
                .writeText(code.code)
                .then(() => tell("Code copied"))
                .catch(() => fail("Select and copy the code manually."))
            }
          >
            {code.code} <Copy />
          </button>
        ) : (
          <strong>{other ? "Paired ♡" : "Ready to pair"}</strong>
        )}
        {!other && (
          <button
            className="primary"
            onClick={() => makeCode("partner")}
          >
            <Monitor />
            Invite partner
          </button>
        )}
        <button
          className="primary"
          onClick={() => makeCode("device")}
        >
          <Monitor />
          Link my device
        </button>
        {code && (
          <small>
            {code.kind === "device" ? "Only for you" : "For your partner"} ·
            expires {new Date(code.expires).toLocaleTimeString()}
          </small>
        )}
      </div>
    </section>
  );
  const board = (list: Item[]) => (
    <div className="board">
      {list.map((x, i) => (
        <button
          key={x.id}
          className={"paper " + x.color}
          onClick={() => setEdit(x)}
        >
          <span>{x.body}</span>
          <small>
            {who(x.author)} {pinned(x) ? "📌" : ""}
          </small>
          <em>{["☕", "♡", "✧", "♡"][i % 4]}</em>
        </button>
      ))}
      {!list.length && (
        <button className="empty" onClick={() => add("note")}>
          <StickyNote />
          Leave your first little note
        </button>
      )}
    </div>
  );
  const today = (
    <p>
      {s.people.map((p) => (
        <span key={p.id}>
          {s.today.includes(p.id) ? " ✓ " : " ○ "}
          {p.name}　
        </span>
      ))}{" "}
      · Today in India
    </p>
  );
  const home = (
    <Home
      {...{
        people,
        share,
        board,
        notes,
        photos,
        goals,
        next,
        go,
        view,
        pick,
        add,
      }}
      greeting={other ? "you two" : mine.name}
      streak={s.streak}
    />
  );
  const list = (items: Item[]) => (
    <section className="list">
      {items.map((it) => (
        <div className="line" key={it.id}>
          {it.kind === "goal" && (
            <input
              aria-label="Completed"
              type="checkbox"
              checked={!!it.done}
              onChange={() =>
                job(() =>
                  api("items/" + it.id, "PATCH", { ...it, done: !it.done }),
                )
              }
            />
          )}
          <button
            className="detail"
            onClick={() =>
              it.kind === "file"
                ? view(it)
                : it.kind === "heart"
                  ? pop(it)
                  : setEdit(it)
            }
          >
            <b>{it.body}</b>
            <small>
              {who(it.author)} · {fmt(it.eventTime || it.created)}{" "}
              {it.size ? "· " + Math.ceil(it.size / 1024) + " KB" : ""}
            </small>
          </button>
          {it.kind === "heart" && pinButton(it)}
          <button aria-label="Delete" onClick={() => erase(it)}>
            <Trash2 />
          </button>
        </div>
      ))}
      {!items.length && <p>Nothing here yet. Start something together ♡</p>}
    </section>
  );
  const pages = [
    home,
    <>
      {people}
      {share}
      <h2>Shared files</h2>
      {list(by("file"))}
      <p>
        Photos appear in Photos. To connect a phone, open the same website and
        choose Link device. Keep the device code private.
      </p>
      {mine.role === "owner" && other && (
        <button
          onClick={() => {
            if (
              confirm(
                "Remove your partner and reset the streak? Shared content stays here and will be visible to a future partner.",
              )
            )
              job(() => api("partner", "DELETE"));
          }}
        >
          Remove partner
        </button>
      )}
    </>,
    <>
      <button className="primary" onClick={() => add("note")}>
        <Plus />
        Add note
      </button>
      {board(notes)}
    </>,
    <>
      <button className="primary" onClick={() => pick(true)}>
        <Upload />
        Add a photo
      </button>
      <div className="gallery">
        {photos.map((it) => (
          <button key={it.id} onClick={() => view(it)}>
            <img loading="lazy" alt={it.body} src={file(it.id)} />
          </button>
        ))}
      </div>
    </>,
    <>
      <button className="primary" onClick={() => add("date")}>
        <Plus />
        Plan a date
      </button>
      {list(dates)}
    </>,
    <>
      <button className="primary" onClick={() => add("goal")}>
        <Plus />
        New goal
      </button>
      {list(goals)}
    </>,
    <>
      <h2>🔥 {s.streak} days together</h2>
      {today}
      <p>
        Both of you can send a heart, add something, or edit a note, date or
        goal each day to keep your streak alive.
      </p>
      {share}
      <h2>Little hearts</h2>
      {list(hearts)}
    </>,
    <>
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get("name");
          job(async () => {
            if (selection) {
              await api("profile/photo", "PUT", selection);
              choosePhoto(null);
            }
            if (name !== mine.name) await api("profile", "PATCH", { name });
            tell("Profile saved");
          });
        }}
      >
        <ProfilePhoto
          busy={busy}
          current={photoURL(mine)}
          choice={selection}
          change={choosePhoto}
          remove={() =>
            job(async () => {
              await api("profile", "PATCH", { avatar: null });
              tell("Photo removed");
            })
          }
        />
        <label>
          Display name · {mine.role}
          <input name="name" defaultValue={mine.name} required maxLength={30} />
        </label>
        <button className="primary" disabled={busy}>
          Save profile
        </button>
        <small>
          Your partner can see your picture. It stays out of the shared album.
        </small>
      </form>
      <label>
        Theme
        <select
          value={theme}
          onChange={(e) => choose((localStorage.theme = e.target.value))}
        >
          <option value="pink">Strawberry milk</option>
          <option value="violet">Lavender</option>
        </select>
      </label>
      {serverUrl && (
        <label>
          Server
          <span
            title={serverUrl}
            style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              display: "inline-block",
              maxWidth: 200,
              fontSize: 12,
              color: "#666",
            }}
          >
            {serverUrl}
          </span>
        </label>
      )}
      {settings && (
        <>
          <h2>Desktop widgets</h2>
          {(
            [
              ["auto", "Pop up incoming notes, photos and hearts"],
              ["hidden", "Hide all widgets"],
              ["paused", "Pause animation"],
              ["top", "Always on top"],
              ["startup", "Start quietly with Windows"],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={settings[k]}
                onChange={() => act?.(k, !settings[k])}
              />
              {label}
            </label>
          ))}
          {s.items.filter(pinned).map((it) => (
            <div key={it.id} className="line">
              <span>{it.body.slice(0, 35)}</span>
              {pinButton(it)}
            </div>
          ))}
        </>
      )}
      <h2>My devices</h2>
      {s.devices.map((d) => (
        <div className="line" key={d.id}>
          {d.label} {d.id === s.device ? "(this device)" : ""}
          <button
            onClick={() => {
              if (
                confirm(
                  "Revoke device access? Keep another device linked to avoid losing access.",
                )
              )
                job(() => api("devices/" + d.id, "DELETE"));
            }}
          >
            Revoke
          </button>
        </div>
      ))}
      <button onClick={() => go(1)}>
        Link another device <ChevronRight />
      </button>
    </>,
  ];
  const warn = error && <p role="alert">{error}</p>;
  return (
    <div className={"shell " + theme}>
      <aside className={open ? "open" : ""}>
        <h2>{mark}LoveNest</h2>
        {nav.map((n, i) => {
          const Icon = icons[i];
          return (
            <button
              key={n}
              className={tab === i ? "active" : ""}
              onClick={() => go(i)}
            >
              <Icon />
              {n}
            </button>
          );
        })}
        <div className="cottage">
          <img src="/garden.svg" alt="" />
        </div>
      </aside>
      <main className="content">
        <header>
          <button
            className="burger"
            onClick={() => toggle(!open)}
            aria-label="Menu"
          >
            <Menu />
          </button>
          {mark}
          <div>
            <h1>LoveNest</h1>
            <span>Our cozy space, together ♡</span>
          </div>
          <img className="sky" src="/sky.svg" alt="" />
        </header>
        {demo && (
          <small className="badge">
            Sample space · changes reset on restart
          </small>
        )}
        {!live && (
          <p>Reconnecting… {pending ? pending + " pending notes" : ""}</p>
        )}
        {warn}
        {tab !== 0 && (
          <h1 className="title">
            {nav[tab]} <em>♡</em>
          </h1>
        )}
        {pages[tab]}
        <input
          hidden
          type="file"
          ref={upload}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            job(async () => {
              if (f.size > 5242880) throw Error("Choose a file under 5 MB.");
              const id = crypto.randomUUID();
              await api(
                "files/" + id + "?name=" + encodeURIComponent(f.name),
                "POST",
                f,
              );
              tell("Shared with your space ♡");
              go(f.type.startsWith("image/") ? 3 : 1);
            });
          }}
        />
      </main>
      {edit && (
        <Modal
          title={(edit.id ? "Edit " : "New ") + edit.kind}
          close={() => setEdit(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const values = new FormData(e.currentTarget);
              const body = String(values.get("body")),
                color = String(values.get("color") || "rose"),
                eventTime = values.get("time")
                  ? new Date(String(values.get("time"))).getTime()
                  : null;
              job(async () => {
                const id = edit.id || crypto.randomUUID();
                const data = {
                  id,
                  kind: edit.kind!,
                  body,
                  color,
                  eventTime,
                  done: !!edit.done,
                  version: edit.version,
                };
                if (edit.id) await api("items/" + id, "PATCH", data);
                else if (edit.kind === "note") await sendNote(data);
                else await api("items", "POST", data);
                setEdit(undefined);
              });
            }}
          >
            <textarea
              name="body"
              aria-label="Text"
              rows={4}
              autoFocus
              maxLength={800}
              defaultValue={edit.body}
              required
              placeholder="A little something for you…"
            />
            {edit.kind === "date" && (
              <label>
                Local date and time
                <input
                  name="time"
                  type="datetime-local"
                  required
                  defaultValue={asLocal(
                    edit.eventTime || Date.now() + 86400000,
                  )}
                />
              </label>
            )}
            {edit.kind === "note" && (
              <div className="actions">
                {colors.map((c) => (
                  <label className={"swatch " + c} key={c}>
                    <input
                      type="radio"
                      aria-label={c}
                      name="color"
                      value={c}
                      defaultChecked={edit.color === c}
                    />
                  </label>
                ))}
              </div>
            )}
            {edit.author && (
              <small>
                From {who(edit.author)} · edited by {who(edit.editor!)} ·{" "}
                {fmt(edit.updated!)}
              </small>
            )}
            <button className="primary" disabled={busy}>
              <Send /> {edit.id ? "Save changes" : "Share"}
            </button>
          </form>
          {edit.id && (
            <div className="actions">
              {edit.kind === "note" && pinButton(edit as Item)}
              <button onClick={() => erase(edit as Item)}>
                <Trash2 />
                Delete
              </button>
            </div>
          )}
          {warn}
        </Modal>
      )}
      {photo && (
        <Modal title={photo.body} close={() => view(undefined)}>
          {photo.kind === "photo" && (
            <>
              <img alt={photo.body} className="full" src={file(photo.id)} />
              {pinButton(photo)}
              <button
                onClick={() =>
                  job(async () => {
                    await api("profile", "PATCH", {
                      avatar: photo.id,
                    });
                    view(undefined);
                    tell("Avatar saved");
                  })
                }
              >
                Use as avatar
              </button>
            </>
          )}
          <p>
            {who(photo.author)} · {Math.ceil(photo.size / 1024)} KB
          </p>
          <div className="actions">
            <a href={file(photo.id) + "?save=1"} download={photo.body}>
              <Download />
              Save
            </a>
            <button onClick={() => erase(photo)}>
              <Trash2 />
              Delete
            </button>
          </div>
          {warn}
        </Modal>
      )}
      {reaction && (
        <Modal
          title={who(reaction.author) + " sent a heart"}
          close={() => pop(undefined)}
        >
          <div className="stage">
            <Heart3D paused={!!settings?.paused} />
          </div>
        </Modal>
      )}
      {(busy || toast) && (
        <div className="toast" role="status">
          {busy ? "Saving…" : toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  location.search === "?widget" && act ? <Widget /> : <App />,
);
