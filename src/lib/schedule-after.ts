import { after } from "next/server";

export function scheduleAfter(task: () => Promise<void>) {
  try { after(task); } catch { void task(); }
}
