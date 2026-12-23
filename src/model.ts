export type Kind = "note" | "date" | "goal" | "photo" | "file" | "heart";
export type Item = {
  id: string;
  body: string;
  kind: Kind;
  color: string;
  created: number;
  updated: number;
  author: string;
  editor: string;
  version: number;
  eventTime: number | null;
  done: number;
  size: number;
};
export type Person = {
  id: string;
  name: string;
  avatar: string | null;
  portrait?: string | null;
  role: string;
  space: string;
};
export type State = {
  device: string;
  me: string;
  people: Person[];
  items: Item[];
  streak: number;
  today: string[];
  devices: { id: string; label: string; expires: number }[];
};
export type Settings = {
  hidden: boolean;
  auto: boolean;
  paused: boolean;
  top: boolean;
  startup: boolean;
  pins: string[];
  item?: Item;
};
declare global {
  interface Window {
    nest?: {
      action: (key: string, value?: string | boolean) => void;
      sync: (items: Item[]) => void;
      listen: (fn: (msg: Settings) => void) => () => void;
      getServer: () => Promise<string>;
    };
  }
}
export const demo = location.port === "4311";
export const file = (id: string) => "/api/files/" + id;
export function photoURL(person: Person) {
  return person.portrait
    ? "/api/portraits/" + person.portrait
    : person.avatar
      ? file(person.avatar)
      : undefined;
}
export class Failure extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}
export async function api(path: string, method = "GET", data?: unknown) {
  const upload = data instanceof File;
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": upload ? "application/octet-stream" : "application/json",
      origin: location.origin,
    },
    body: upload ? data : JSON.stringify(data),
  });
  if (!res.ok)
    throw new Failure(
      res.status,
      (await res.json().catch(() => ({}))).error || "Connection failed",
    );
  return res.json();
}
export function asLocal(ms: number) {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export const fmt = (ms: number) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(ms);
export const colors = ["lemon", "rose", "lilac", "peach"];
export const nav = [
  "Home",
  "Our Space",
  "Notes",
  "Photos",
  "Calendar",
  "Lists",
  "Together",
  "Settings",
];
