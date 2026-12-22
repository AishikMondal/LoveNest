import { useState, useEffect, useRef } from "react";
import { X, Pause, Play, Plus, Minus } from "lucide-react";
import { file, type Settings } from "./model";
export function Widget() {
  const [s, set] = useState<Settings>();
  useEffect(() => {
    document.documentElement.className = "floating";
    return window.nest!.listen(set);
  }, []);
  const it = s?.item;
  if (!it) return null;
  const a = window.nest!.action;
  return (
    <div className={"widget " + it.kind + " " + it.color}>
      {it.kind === "heart" ? (
        <Heart3D paused={s.paused} />
      ) : it.kind === "photo" ? (
        <img alt={it.body} src={file(it.id)} />
      ) : (
        <div>{it.body}</div>
      )}
      <nav>
        <button aria-label="Smaller" onClick={() => a("smaller")}>
          <Minus />
        </button>
        <button aria-label="Larger" onClick={() => a("larger")}>
          <Plus />
        </button>
        {it.kind === "heart" && (
          <button
            aria-label="Toggle motion"
            onClick={() => a("paused", !s.paused)}
          >
            {s.paused ? <Play /> : <Pause />}
          </button>
        )}
        <button aria-label="Dismiss" onClick={() => a("dismiss")}>
          <X />
        </button>
      </nav>
    </div>
  );
}
export function Heart3D({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      stop = () => {};
    import("./scene")
      .then(({ mount }) => {
        if (!disposed) stop = mount(ref.current!, paused);
      })
      .catch(() => {
        if (ref.current) ref.current.textContent = "💗";
      });
    return () => {
      disposed = true;
      stop();
    };
  }, [paused]);
  return <div ref={ref} className="heartScene" />;
}
