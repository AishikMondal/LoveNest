import { z } from "zod";
export const name = z.string().trim().min(1).max(30);
export const fields = z.object({
  body: z.string().trim().min(1).max(800),
  color: z.enum(["lemon", "rose", "lilac", "peach"]).default("rose"),
  eventTime: z
    .number()
    .int()
    .positive()
    .max(8640000000000000)
    .nullable()
    .default(null),
  done: z.boolean().default(false),
});
export const entry = fields.extend({
  id: z.uuid(),
  kind: z.enum(["note", "date", "goal", "heart"]),
});
export function day(now = Date.now()) {
  return new Date(now + 19800000).toISOString().slice(0, 10);
}
export function streak(days, now = Date.now()) {
  let n = 0,
    d = days.has(day(now)) ? now : now - 86400000;
  while (days.has(day(d))) {
    n++;
    d -= 86400000;
  }
  return n;
}
export function fileType(bytes, filename) {
  if (!bytes?.length || !Buffer.isBuffer(bytes)) return;
  const ext = filename.toLowerCase().split(".").pop();
  const header = bytes.subarray(0, 8).toString("hex");
  if (ext === "png" && header === "89504e470d0a1a0a") return "image/png";
  if (["jpg", "jpeg"].includes(ext) && header.startsWith("ffd8ff"))
    return "image/jpeg";
  if (ext === "pdf" && header.startsWith("255044462d"))
    return "application/pdf";
  if (ext === "txt" && !bytes.includes(0) && !bytes.toString().includes("�"))
    return "text/plain";
}
