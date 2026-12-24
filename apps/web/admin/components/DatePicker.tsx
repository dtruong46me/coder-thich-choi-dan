"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@ctcd/ui/Icon";
import { Popover } from "./blocks/Popover";

// Days are "YYYY-MM-DD" and handled in UTC, so no time zone can shift them.
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const text = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" });
  return (day: string) => format.format(utc(day));
};
const short = text({ day: "numeric", month: "short", year: "numeric" });
const long = text({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const monthName = text({ month: "long", year: "numeric" });

const addDays = (day: string, n: number) => {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + n);
  return iso(date);
};
/** Same day of another month, or that month's last day. */
const addMonths = (day: string, n: number) => {
  const date = utc(day);
  const wanted = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + n);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(wanted, last));
  return iso(date);
};
const today = () => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
};

const KEYS: Record<string, (day: string) => string> = {
  ArrowLeft: (d) => addDays(d, -1),
  ArrowRight: (d) => addDays(d, 1),
  ArrowUp: (d) => addDays(d, -7),
  ArrowDown: (d) => addDays(d, 7),
  PageUp: (d) => addMonths(d, -1),
  PageDown: (d) => addMonths(d, 1),
};

/** Date field in English and in the site's look: the browser's own calendar follows the language of the computer. */
export function DatePicker({ value, onValue }: { value: string; onValue: (day: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pick = (day: string) => {
    onValue(day);
    setOpen(false);
    button.current?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className="date-button" aria-label={`Date: ${value ? short(value) : "not set"}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        {value ? short(value) : "Not set"} <Icon name="calendar" size={14} />
      </button>
      {open && (
        <Popover className="calendar" role="dialog" aria-label="Choose a date" anchor={() => button.current!.getBoundingClientRect()} onClose={() => setOpen(false)}>
          <Calendar value={value} onPick={pick} />
        </Popover>
      )}
    </>
  );
}

function Calendar({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const [now] = useState(today);
  const [day, setDay] = useState(value || now); // the day the keyboard is on; its month is shown
  const grid = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    // The popover is still hidden, and cannot take focus, until it has been placed.
    const frame = requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [day]);

  const first = `${day.slice(0, 7)}-01`;
  const start = addDays(first, -utc(first).getUTCDay());
  const weeks = Math.ceil((utc(first).getUTCDay() + utc(addDays(addMonths(first, 1), -1)).getUTCDate()) / 7);

  return (
    <>
      <div className="calendar__head">
        <button type="button" aria-label="Previous month" onClick={() => setDay(addMonths(day, -1))}><Icon name="chevronLeft" size={16} /></button>
        <b aria-live="polite">{monthName(day)}</b>
        <button type="button" aria-label="Next month" onClick={() => setDay(addMonths(day, 1))}><Icon name="chevronRight" size={16} /></button>
      </div>
      <div ref={grid} className="calendar__days" onKeyDown={(e) => {
        const move = KEYS[e.key];
        if (!move) return;
        e.preventDefault();
        follow.current = true;
        setDay(move(day));
      }}>
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((name) => <span key={name} aria-hidden="true">{name}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map((d) => (
          <button key={d} type="button" aria-label={long(d)} aria-pressed={d === value} aria-current={d === now ? "date" : undefined} tabIndex={d === day ? 0 : -1}
            data-outside={d.slice(0, 7) !== day.slice(0, 7) || undefined} onClick={() => onPick(d)}>{Number(d.slice(8))}</button>
        ))}
      </div>
      <div className="calendar__foot">
        <button type="button" disabled={!value} onClick={() => onPick("")}>Clear</button>
        <button type="button" onClick={() => onPick(now)}>Today</button>
      </div>
    </>
  );
}
