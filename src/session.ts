import { useState, useEffect, useRef, useCallback } from "react";
import { api, Failure, type State, type Settings } from "./model";
export function useSession() {
  const [s, set] = useState<State | null>(),
    [online, presence] = useState<string[]>([]),
    [live, status] = useState(false),
    [error, fail] = useState(""),
    [settings, prefs] = useState<Settings>(),
    [pending, count] = useState(0);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++request.current;
    try {
      const state: State = await api("state");
      if (seq !== request.current) return;
      set(state);
      const warning = sessionStorage.getItem("photoWarning");
      if (warning) {
        sessionStorage.removeItem("photoWarning");
        fail(warning);
      }
      window.nest?.sync(
        state.items
          .filter((x) => ["note", "photo", "heart"].includes(x.kind))
          .map((x) => ({ ...x, incoming: x.author !== state.me })),
      );
    } catch (e) {
      if (seq !== request.current) return;
      if (e instanceof Failure && e.status === 401) {
        set(null);
        window.nest?.action("reset");
      } else fail("Server unavailable. Reconnecting…");
    }
  }, []);
  useEffect(() => window.nest?.listen(prefs), []);
  const key = s ? "drafts-" + s.device : "";
  function queue() {
    return JSON.parse(localStorage.getItem(key) || "[]") as {
      body: string;
      id: string;
      color: string;
      kind: string;
    }[];
  }
  async function sendNote(note: ReturnType<typeof queue>[number]) {
    try {
      await api("items", "POST", note);
    } catch (e) {
      if (!(e instanceof TypeError)) throw e;
      const items = [...queue(), note];
      localStorage.setItem(key, JSON.stringify(items));
      count(items.length);
      fail("Saved locally. Will retry when connected.");
    }
  }
  useEffect(() => {
    if (!key) {
      refresh();
      const retry = setInterval(() => {
        if (s === undefined) refresh();
      }, 4000);
      return () => clearInterval(retry);
    }
    let closed = false,
      ws: WebSocket,
      delay = 600,
      retry: number,
      flushing = false;
    async function flush() {
      if (flushing) return;
      flushing = true;
      try {
        count(queue().length);
        for (const note of queue()) {
          if (closed) return;
          await api("items", "POST", note);
          const left = queue().filter((it) => it.id !== note.id);
          localStorage.setItem(key, JSON.stringify(left));
          count(left.length);
        }
      } catch {
        fail("A note is pending. Check the server and available space.");
      } finally {
        flushing = false;
      }
    }
    function connect() {
      if (closed) return;
      ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/live");
      ws.onopen = () => {
        delay = 600;
        status(true);
        fail((last) => (last.startsWith("Server unavailable") ? "" : last));
        flush();
      };
      ws.onmessage = (e) => {
        presence(JSON.parse(e.data).online);
        refresh();
      };
      ws.onclose = () => {
        if (closed) return;
        status(false);
        presence([]);
        refresh();
        retry = window.setTimeout(connect, delay);
        delay = Math.min(15000, delay * 2);
      };
    }
    function awake() {
      if (!document.hidden) {
        refresh();
        flush();
      }
    }
    connect();
    document.addEventListener("visibilitychange", awake);
    const tick = setInterval(() => {
      if (queue().length) flush();
      refresh();
    }, 60000);
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(tick);
      ws.close();
      document.removeEventListener("visibilitychange", awake);
    };
  }, [key, s === undefined, refresh]);
  return { s, refresh, live, online, error, fail, settings, pending, sendNote };
}
