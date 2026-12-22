import {
  CalendarDays,
  Camera,
  Heart,
  Target,
  ChevronRight,
  ImagePlus,
  StickyNote,
  Plus,
} from "lucide-react";
import { type Item, type Kind, file, fmt } from "./model";
type Props = {
  people: React.ReactNode;
  share: React.ReactNode;
  board: (notes: Item[]) => React.ReactNode;
  notes: Item[];
  photos: Item[];
  goals: Item[];
  next?: Item;
  greeting: string;
  streak: number;
  go: (tab: number) => void;
  view: (it: Item) => void;
  pick: (images: boolean) => void;
  add: (kind: Kind) => void;
};
export function Home({
  people,
  share,
  board,
  notes,
  photos,
  goals,
  next,
  greeting,
  streak,
  go,
  view,
  pick,
  add,
}: Props) {
  return (
    <>
      <div className="greeting">
        <h1>
          Good{" "}
          {new Date().getHours() < 12
            ? "morning"
            : new Date().getHours() < 17
              ? "afternoon"
              : "evening"}
          , {greeting} <em>♡</em>
        </h1>
        <p>
          A little corner for your love, memories, plans, and everyday moments.
        </p>
      </div>
      {people}
      <div className="panels">
        <section className="card">
          <div className="row">
            <button onClick={() => go(2)}>
              <h2>
                <StickyNote /> Our Notes <em>♡</em>
              </h2>
            </button>
            <button onClick={() => add("note")}>
              <Plus /> Add Note
            </button>
          </div>
          {board(notes.slice(0, 4))}
        </section>
        <section className="card">
          <div className="row">
            <h2>
              <Camera /> Our Latest Photo
            </h2>
            <button onClick={() => go(3)}>
              View All <ChevronRight />
            </button>
          </div>
          {photos.length ? (
            <button className="picture" onClick={() => view(photos[0])}>
              <img src={file(photos[0].id)} alt={photos[0].body} />
              <em>♡</em>
            </button>
          ) : (
            <button className="empty" onClick={() => pick(true)}>
              <ImagePlus />
              Add a favorite memory
            </button>
          )}
        </section>
      </div>
      <div className="stats">
        <button className="card" onClick={() => go(4)}>
          <b>
            <CalendarDays />
            Our Next Date
          </b>
          <strong>{next?.body || "Plan a date"}</strong>
          <small>{next ? fmt(next.eventTime!) : "Pick a day together"}</small>
          <ChevronRight />
        </button>
        <button className="card" onClick={() => go(6)}>
          <b>
            <Heart />
            Together Streak
          </b>
          <strong>
            🔥 {streak} <small>{streak === 1 ? "day" : "days"}</small>
          </strong>
          <ChevronRight />
        </button>
        <button className="card" onClick={() => go(5)}>
          <b>
            <Target />
            Our Goals
          </b>
          <strong>
            {goals.filter((x) => x.done).length} / {goals.length}
          </strong>
          <progress
            value={goals.filter((x) => x.done).length}
            max={goals.length || 1}
          />
          <ChevronRight />
        </button>
      </div>
      {share}
    </>
  );
}
