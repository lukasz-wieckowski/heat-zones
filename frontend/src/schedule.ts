// The weekly schedule as the editor sees it: blocks per day, back to the service format, and day bars.
import type { Block, Day, DayBlock, Schedule } from "./types";

export const DAYS: Day[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function valueOf(block: { preset_mode?: string; temperature?: number }): string {
  return block.preset_mode !== undefined ? block.preset_mode : `t:${block.temperature}`;
}

export function blockValue(value: string): { preset_mode?: string; temperature?: number } {
  return value.startsWith("t:") ? { temperature: Number(value.slice(2)) } : { preset_mode: value };
}

export function byDay(weekly: Block[]): Record<Day, DayBlock[]> {
  const result = Object.fromEntries(DAYS.map((d) => [d, [] as DayBlock[]])) as Record<Day, DayBlock[]>;
  for (const block of weekly) {
    for (const d of block.days) result[d].push({ time: block.time, value: valueOf(block) });
  }
  for (const d of DAYS) result[d].sort((a, b) => a.time.localeCompare(b.time));
  return result;
}

export function toWeekly(days: Record<Day, DayBlock[]>): Block[] {
  const groups = new Map<string, Day[]>();
  for (const d of DAYS) {
    for (const b of days[d]) {
      const key = `${b.time}|${b.value}`;
      const list = groups.get(key) ?? [];
      if (!list.includes(d)) list.push(d);
      groups.set(key, list);
    }
  }
  const blocks: Block[] = [];
  for (const [key, list] of groups) {
    const [time, value] = [key.slice(0, 5), key.slice(6)];
    blocks.push({ days: list, time, ...blockValue(value) });
  }
  blocks.sort((a, b) => DAYS.indexOf(a.days[0]) - DAYS.indexOf(b.days[0]) || a.time.localeCompare(b.time));
  return blocks;
}

export function minutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export interface Bar {
  from: number; // minutes since midnight
  to: number;
  value: string;
}

// What a day looks like: the block carried over from earlier days, then the day's own blocks.
export function dayBars(days: Record<Day, DayBlock[]>, day: Day): Bar[] {
  const index = DAYS.indexOf(day);
  let carry: string | null = null;
  for (let back = 1; back <= 7 && carry === null; back++) {
    const list = days[DAYS[(index - back + 7) % 7]];
    if (list.length) carry = list[list.length - 1].value;
  }
  const own = days[day];
  if (carry === null && !own.length) return [];
  const bars: Bar[] = [];
  let from = 0;
  let value = carry ?? own[0].value;
  for (const b of own) {
    const at = minutes(b.time);
    if (at > from) bars.push({ from, to: at, value });
    from = at;
    value = b.value;
  }
  bars.push({ from, to: 24 * 60, value });
  return bars;
}

// Today as the zone will run it: the day's schedule (when it is on) with today's overrides painted over it.
export function todayBars(schedule: Schedule, now: Date): Bar[] {
  const day = DAYS[(now.getDay() + 6) % 7];
  let bars = schedule.enabled && schedule.weekly.length ? dayBars(byDay(schedule.weekly), day) : [];
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  for (const o of schedule.overrides) {
    const from = Math.max(0, (new Date(o.start).getTime() - midnight.getTime()) / 60000);
    const end = new Date(o.end).getTime();
    const to = o.open_end && end > now.getTime() ? 24 * 60 : Math.min(24 * 60, (end - midnight.getTime()) / 60000);
    if (to > from) bars = paint(bars, from, to, valueOf(o));
  }
  return bars;
}

function paint(bars: Bar[], from: number, to: number, value: string): Bar[] {
  const out: Bar[] = [];
  for (const b of bars) {
    if (b.to <= from || b.from >= to) {
      out.push(b);
      continue;
    }
    if (b.from < from) out.push({ ...b, to: from });
    if (b.to > to) out.push({ ...b, from: to });
  }
  out.push({ from, to, value });
  return out.sort((a, b) => a.from - b.from);
}

export function temperatureOf(value: string, presets: Record<string, number>): number | null {
  if (value.startsWith("t:")) return Number(value.slice(2));
  return presets[value] ?? null;
}

// Where a target sits on the schedule's cool–warm scale: the side of the middle (19.75 °C, where cool turns warm)
// and how strongly the bar is tinted, 0.35 next to the middle to 1 at 16 °C and below or 23 °C and above. The colours
// themselves come from the theme (`--heat-zones-cold-color`, `--heat-zones-warm-color`, …).
const MIDDLE = 19.75;
const SPAN = 3.25;

export interface Tone {
  side: "cold" | "warm" | "unknown";
  share: number;
}

export function tone(temperature: number | null): Tone {
  if (temperature === null || Number.isNaN(temperature)) return { side: "unknown", share: 1 };
  const position = Math.max(-1, Math.min(1, (temperature - MIDDLE) / SPAN));
  return { side: position < 0 ? "cold" : "warm", share: Math.round((0.35 + 0.65 * Math.abs(position)) * 100) / 100 };
}

export function localInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
