import { useState, type CSSProperties } from "react";
import { useLifeAreas, useLifeDates, useLifeEvents, useLifeGoals } from "../../hooks/useLife";
import { useResponsive } from "../../hooks/useIsMobile";
import { parseLocalDate, toLocalYMD } from "../../lib/format";
import { occurrenceInYear, rangeLabel } from "../../lib/lifeDates";
import type { LifeDate, LifeEvent } from "../../services/api";
import { Button, Card, EmptyState, LinkButton, ListRow, Page, PageHeader, SectionHeader, Segmented, TextInput } from "../../components/ui";
import { Icon, type IconName } from "../../components/icons";
import { LifeGoalDetail } from "../../components/lifeGoals";
import { KIND_LABEL, LifeDateEditor, tint } from "../../components/lifeDates";
import { eventColor, LifeEventEditor, LifeEventRow } from "../../components/lifeEvents";

type Entry = { key: string; start: string; end: string; title: string; label: string; color: string; going?: boolean; open: () => void };
type Bar = { entry: Entry; col: number; span: number; lane: number };

const DATE_COLOR = "var(--accent)";
const GOAL_COLOR = "var(--pos)";

/** Solid when going; otherwise a tint with a solid leading edge. */
const barStyle = (color: string, going?: boolean): CSSProperties => ({
  border: "none",
  borderLeft: `4px solid ${color}`,
  borderRadius: 6,
  background: going ? color : tint(color, 28),
  color: going ? "var(--surface)" : "var(--text)",
  fontSize: 12,
  fontWeight: 600,
  textAlign: "left",
  cursor: "pointer",
});
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LANES = 5;
/** Events this long are shown above the calendar rather than across every week. */
const YEAR_ROUND_DAYS = 300;

const isYearRound = (e: LifeEvent) => (parseLocalDate(e.end_date).getTime() - parseLocalDate(e.start_date).getTime()) / 86_400_000 >= YEAR_ROUND_DAYS;

/** Whole weeks (Sunday first) covering the month, as calendar-day strings. */
function monthWeeks(year: number, month: number): string[][] {
  const lead = new Date(year, month, 1).getDay();
  const count = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7);
  return Array.from({ length: count }, (_, w) => Array.from({ length: 7 }, (_, d) => toLocalYMD(new Date(year, month, 1 - lead + w * 7 + d))));
}

/** Stack a week's entries into rows so multi-day bars never overlap. */
function layoutWeek(week: string[], entries: Entry[]): Bar[] {
  const laneEnds: number[] = [];
  return entries
    .filter((e) => e.start <= week[6] && e.end >= week[0])
    .map((entry) => {
      const col = entry.start <= week[0] ? 0 : week.indexOf(entry.start);
      const last = entry.end >= week[6] ? 6 : week.indexOf(entry.end);
      return { entry, col, span: last - col + 1 };
    })
    .sort((a, b) => a.col - b.col || b.span - a.span)
    .map((b) => {
      const free = laneEnds.findIndex((end) => end < b.col);
      const lane = free === -1 ? laneEnds.length : free;
      laneEnds[lane] = b.col + b.span - 1;
      return { ...b, lane };
    });
}

export default function LifeCalendar() {
  const { isMobile } = useResponsive();
  const areas = useLifeAreas();
  const goals = useLifeGoals();
  const dates = useLifeDates();
  const events = useLifeEvents();
  const today = toLocalYMD(new Date());
  const [view, setView] = useState<"month" | "list">("month");
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [openGoalId, setOpenGoalId] = useState<number | null>(null);
  const [editingDate, setEditingDate] = useState<LifeDate | null>(null);
  const [eventEditor, setEventEditor] = useState<{ event?: LifeEvent; defaultDate?: string } | null>(null);

  const weeks = monthWeeks(month.getFullYear(), month.getMonth());
  const years = [...new Set([...weeks.flat(), selected].map((d) => Number(d.slice(0, 4))))];
  const allEvents = events.data ?? [];
  const yearRound = allEvents.filter((e) => isYearRound(e) && e.start_date <= weeks[weeks.length - 1][6] && e.end_date >= weeks[0][0]);

  const entries: Entry[] = [
    ...(dates.data ?? []).flatMap((d) =>
      (d.repeats_yearly ? years.filter((y) => y >= Number(d.date.slice(0, 4))).map((y) => occurrenceInYear(d.date, y)) : [d.date]).map((ymd) => ({
        key: `d${d.id}-${ymd}`,
        start: ymd,
        end: ymd,
        title: d.title,
        label: KIND_LABEL[d.kind],
        color: DATE_COLOR,
        open: () => setEditingDate(d),
      })),
    ),
    ...[...allEvents]
      .filter((e) => !isYearRound(e))
      .sort((a, b) => Number(b.going) - Number(a.going))
      .map((e) => ({
        key: `e${e.id}`,
        start: e.start_date,
        end: e.end_date,
        title: e.title,
        label: [rangeLabel(e.start_date, e.end_date), e.location, e.going && "Going"].filter(Boolean).join(" · "),
        color: eventColor(e),
        going: e.going,
        open: () => setEventEditor({ event: e }),
      })),
    ...(goals.data ?? [])
      .filter((g) => g.target_date && g.status === "active")
      .map((g) => ({ key: `g${g.id}`, start: g.target_date!, end: g.target_date!, title: g.title, label: "Goal target", color: GOAL_COLOR, open: () => setOpenGoalId(g.id) })),
  ];
  const onDay = (ymd: string) => entries.filter((e) => e.start <= ymd && e.end >= ymd);

  const shift = (n: number) => {
    const m = new Date(month.getFullYear(), month.getMonth() + n, 1);
    setMonth(m);
    setSelected(today.startsWith(toLocalYMD(m).slice(0, 7)) ? today : toLocalYMD(m));
  };
  const goToday = () => {
    setSelected(today);
    setMonth(parseLocalDate(`${today.slice(0, 7)}-01`));
  };
  const arrow = (name: IconName, label: string, n: number) => (
    <button
      aria-label={label}
      onClick={() => shift(n)}
      style={{ width: 44, height: 44, border: "none", background: "transparent", color: "var(--text)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
    >
      <Icon name={name} size={18} />
    </button>
  );
  const dayNumber = (ymd: string) => (
    <span
      style={{ width: 26, height: 26, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: ymd === today ? 700 : 500, background: ymd === today ? "var(--accent)" : "transparent", color: ymd === today ? "var(--on-accent)" : "inherit" }}
    >
      {Number(ymd.slice(8))}
    </span>
  );
  const dayLabel = (ymd: string, n: number) =>
    `${parseLocalDate(ymd).toLocaleDateString("en-US", { month: "long", day: "numeric" })}${n ? `, ${n} ${n === 1 ? "item" : "items"}` : ""}`;
  const inMonth = (ymd: string) => Number(ymd.slice(5, 7)) === month.getMonth() + 1;

  const queries = [goals, dates, events];
  const loading = queries.some((q) => q.isLoading);
  const failed = queries.some((q) => q.isError);
  const dayEntries = onDay(selected);
  const openGoal = goals.data?.find((g) => g.id === openGoalId);

  const mobileWeek = (week: string[]) => (
    <div key={week[0]} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
      {week.map((ymd) => {
        const items = onDay(ymd);
        return (
          <button
            key={ymd}
            onClick={() => setSelected(ymd)}
            aria-pressed={ymd === selected}
            aria-label={dayLabel(ymd, items.length)}
            style={{ minHeight: 54, padding: "4px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, borderRadius: 10, border: `1px solid ${ymd === selected ? "var(--accent)" : "transparent"}`, background: "transparent", color: "var(--text)", cursor: "pointer", opacity: inMonth(ymd) ? 1 : 0.4 }}
          >
            {dayNumber(ymd)}
            <span style={{ display: "flex", gap: 3 }}>
              {items.slice(0, 4).map((e) => (
                <span key={e.key} style={{ width: e.going ? 12 : 6, height: 6, borderRadius: 999, background: e.color }} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );

  const desktopWeek = (week: string[]) => {
    const bars = layoutWeek(week, entries);
    return (
      <div key={week[0]} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridTemplateRows: `34px repeat(${LANES}, 24px) 20px`, rowGap: 2, borderTop: "1px solid var(--border)" }}>
        {week.map((ymd, i) => {
          const hidden = bars.filter((b) => b.lane >= LANES && b.col <= i && b.col + b.span > i).length;
          return (
            <button
              key={ymd}
              onClick={() => setSelected(ymd)}
              aria-pressed={ymd === selected}
              aria-label={dayLabel(ymd, onDay(ymd).length)}
              style={{ gridColumn: i + 1, gridRow: "1 / -1", minWidth: 0, padding: 4, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "flex-start", border: "none", borderLeft: i ? "1px solid var(--border)" : "none", boxShadow: ymd === selected ? "inset 0 0 0 1.5px var(--accent)" : "none", background: "transparent", color: inMonth(ymd) ? "var(--text)" : "var(--faint)", cursor: "pointer" }}
            >
              {dayNumber(ymd)}
              {hidden > 0 && <span style={{ fontSize: 11, color: "var(--muted)", paddingLeft: 4 }}>{hidden} more</span>}
            </button>
          );
        })}
        {bars
          .filter((b) => b.lane < LANES)
          .map(({ entry, col, span, lane }) => (
            <button
              key={entry.key}
              onClick={entry.open}
              title={`${entry.title} · ${entry.label}`}
              style={{ gridColumn: `${col + 1} / span ${span}`, gridRow: lane + 2, zIndex: 1, minWidth: 0, margin: "0 4px", padding: "0 8px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", ...barStyle(entry.color, entry.going) }}
            >
              {entry.going && "✓ "}
              {entry.title}
            </button>
          ))}
      </div>
    );
  };

  return (
    <Page maxWidth={1600}>
      <PageHeader
        title="Calendar"
        actions={
          <>
            <Segmented value={view} onChange={setView} options={[{ value: "month", label: "Month" }, { value: "list", label: "Event list" }]} />
            <Button variant="primary" icon="plus" onClick={() => setEventEditor({ defaultDate: view === "month" ? selected : undefined })}>Add event</Button>
          </>
        }
      />
      {loading || failed ? (
        <Card>
          <div style={{ padding: "20px 0", color: failed ? "var(--neg)" : "var(--muted)", fontSize: 13, textAlign: "center" }}>
            {failed ? "Couldn't load the calendar" : "Loading calendar…"}
          </div>
        </Card>
      ) : view === "list" ? (
        <EventList events={allEvents} today={today} onOpen={(event) => setEventEditor({ event })} />
      ) : (
        <>
          <Card padding={isMobile ? 10 : undefined}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <h2 aria-live="polite" style={{ margin: 0, flex: 1, fontSize: isMobile ? 16 : 20, fontWeight: 600, paddingLeft: 6 }}>
                {month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </h2>
              <LinkButton onClick={goToday}>Today</LinkButton>
              {arrow("back", "Previous month", -1)}
              {arrow("chevron", "Next month", 1)}
            </div>
            {yearRound.map((e) => (
              <button
                key={e.id}
                onClick={() => setEventEditor({ event: e })}
                style={{ padding: "8px 10px", ...barStyle(eventColor(e), e.going) }}
              >
                {e.going && "✓ "}All year · {e.title}
              </button>
            ))}
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                {WEEKDAYS.map((w) => (
                  <span key={w} style={{ fontSize: 12, color: "var(--muted)", textAlign: "center", paddingBottom: 6 }}>{isMobile ? w[0] : w}</span>
                ))}
              </div>
              {weeks.map(isMobile ? mobileWeek : desktopWeek)}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", paddingLeft: 6, fontSize: 12, color: "var(--muted)" }}>
              <span>{isMobile ? "Wide dot = going" : "Solid with ✓ = going"}</span>
              {[[DATE_COLOR, "Important date"], [GOAL_COLOR, "Goal target"]].map(([color, label]) => (
                <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: color }} />
                  {label}
                </span>
              ))}
              <span>Other colors are events</span>
            </div>
          </Card>

          <Card>
            <SectionHeader title={parseLocalDate(selected).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} />
            {dayEntries.length === 0 ? (
              <span style={{ fontSize: 13, color: "var(--muted)" }}>Nothing on this day.</span>
            ) : (
              <div>
                {dayEntries.map((e, i) => (
                  <ListRow
                    key={e.key}
                    leading={<span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: e.color, flexShrink: 0 }} />}
                    title={e.title}
                    subtitle={e.label}
                    onClick={e.open}
                    divider={i < dayEntries.length - 1}
                  />
                ))}
              </div>
            )}
          </Card>
        </>
      )}
      {eventEditor && <LifeEventEditor event={eventEditor.event} defaultDate={eventEditor.defaultDate} onClose={() => setEventEditor(null)} />}
      {editingDate && <LifeDateEditor item={editingDate} onClose={() => setEditingDate(null)} />}
      {openGoal && <LifeGoalDetail key={openGoal.id} goal={openGoal} areaName={areas.data?.find((a) => a.id === openGoal.area_id)?.name} onClose={() => setOpenGoalId(null)} />}
    </Page>
  );
}

/** Upcoming events by month, searchable. */
function EventList({ events, today, onOpen }: { events: LifeEvent[]; today: string; onOpen: (e: LifeEvent) => void }) {
  const { isMobile } = useResponsive();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "going">("all");
  const upcoming = events.filter((e) => e.end_date >= today);
  const q = query.trim().toLowerCase();
  const shown = upcoming.filter((e) => (filter === "all" || e.going) && [e.title, e.location, e.notes].some((t) => t?.toLowerCase().includes(q)));
  const groups = new Map<string, LifeEvent[]>();
  for (const e of shown) {
    const key = isYearRound(e) ? "All year" : parseLocalDate(e.start_date).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px" }}>
          <TextInput type="search" aria-label="Search events" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or city" />
        </div>
        <Segmented
          full={isMobile}
          value={filter}
          onChange={setFilter}
          options={[{ value: "all", label: `All ${upcoming.length}` }, { value: "going", label: `Going ${upcoming.filter((e) => e.going).length}` }]}
        />
      </div>
      {groups.size === 0 ? (
        <Card>
          <EmptyState
            icon="calendar"
            title={q ? "No matching events" : filter === "going" ? "Not going to anything yet" : "No upcoming events"}
            body={!q && filter === "going" ? "Open an event and turn on “I'm going”." : undefined}
          />
        </Card>
      ) : (
        [...groups].map(([name, items]) => (
          <Card key={name}>
            <SectionHeader title={name} />
            <div>
              {items.map((e, i) => (
                <LifeEventRow key={e.id} event={e} onOpen={() => onOpen(e)} divider={i < items.length - 1} />
              ))}
            </div>
          </Card>
        ))
      )}
    </>
  );
}
