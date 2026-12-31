import { useState, type FormEvent } from "react";
import { useCreateLifeEvent, useDeleteLifeEvent, useUpdateLifeEvent } from "../hooks/useLife";
import type { LifeEvent } from "../services/api";
import { rangeLabel } from "../lib/lifeDates";
import { DateTile } from "./lifeDates";
import { Icon } from "./icons";
import { Badge, Button, Field, ListRow, Modal, Switch, TextArea, TextInput } from "./ui";

// Blue and green are left out: they mean important dates and goals on the calendar.
const EVENT_COLORS = ["var(--violet)", "var(--warn)", "var(--info)", "var(--pink)", "var(--neg)"];

/** Each event keeps one color everywhere, just to tell neighbors apart. */
export const eventColor = (e: LifeEvent) => EVENT_COLORS[e.id % EVENT_COLORS.length];

export function LifeEventRow({ event, onOpen, divider }: { event: LifeEvent; onOpen: () => void; divider?: boolean }) {
  return (
    <ListRow
      leading={<DateTile ymd={event.start_date} color={eventColor(event)} />}
      title={event.title}
      subtitle={[rangeLabel(event.start_date, event.end_date), event.location].filter(Boolean).join(" · ")}
      trailing={event.going ? <Badge tone="violet">Going</Badge> : undefined}
      onClick={onOpen}
      divider={divider}
    />
  );
}

/** Web links written in the notes. "Sign up: https://…" becomes a link labeled "Sign up". */
export function noteLinks(notes: string) {
  return [...notes.matchAll(/([^\n]*?)(https?:\/\/[^\s<>"]+)/gi)].flatMap(([, before, raw]) => {
    const url = raw.replace(/[.,;:!?)\]]+$/, "");
    if (!URL.canParse(url)) return [];
    const label = before.trim().replace(/:$/, "").trim();
    return [{ url, label: label && label.length <= 60 ? label : "Open link", site: new URL(url).hostname.replace(/^www\./, "") }];
  });
}

function EventLinks({ notes }: { notes: string }) {
  const links = noteLinks(notes);
  if (links.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {links.map((l, i) => (
        <a
          key={i}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ minHeight: 48, padding: "8px 14px", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 12, borderRadius: "var(--radius-md)", border: "1px solid var(--border)", background: "var(--surface)", color: "var(--accent)", textDecoration: "none" }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{l.label}</span>
            <span style={{ display: "block", fontSize: 12, color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.site}</span>
          </span>
          <Icon name="external" size={17} />
        </a>
      ))}
    </div>
  );
}

export function LifeEventEditor({ event, defaultDate, onClose }: { event?: LifeEvent; defaultDate?: string; onClose: () => void }) {
  const create = useCreateLifeEvent();
  const update = useUpdateLifeEvent();
  const remove = useDeleteLifeEvent();
  const [title, setTitle] = useState(event?.title ?? "");
  const [start, setStart] = useState(event?.start_date ?? defaultDate ?? "");
  const [end, setEnd] = useState(event?.end_date ?? defaultDate ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [going, setGoing] = useState(event?.going ?? true);
  const [confirming, setConfirming] = useState(false);
  const pending = create.isPending || update.isPending;
  const backwards = start !== "" && end !== "" && end < start;
  const ready = title.trim() !== "" && start !== "" && !backwards && !pending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const data = { title: title.trim(), start_date: start, end_date: end || start, location: location.trim() || null, notes: notes.trim() || null, going };
    if (event) update.mutate({ id: event.id, data }, { onSuccess: onClose });
    else create.mutate(data, { onSuccess: onClose });
  };

  return (
    <Modal
      title={event ? "Event" : "New event"}
      onClose={onClose}
      footer={
        event && confirming ? (
          <>
            <span style={{ flex: 1, alignSelf: "center", fontSize: 13 }}>Delete this event?</span>
            <Button onClick={() => setConfirming(false)}>Keep</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(event.id, { onSuccess: onClose })}>Delete</Button>
          </>
        ) : (
          <>
            {event && <Button variant="ghost" icon="trash" aria-label="Delete event" onClick={() => setConfirming(true)} style={{ marginRight: "auto", color: "var(--neg)" }} />}
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="life-event-form" disabled={!ready}>{pending ? "Saving…" : event ? "Save" : "Add event"}</Button>
          </>
        )
      }
    >
      <form id="life-event-form" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <EventLinks notes={notes} />
        <Field label="Event">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="What is it?" />
        </Field>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>I&apos;m going</span>
          <Switch checked={going} onChange={setGoing} label="I'm going" />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
          <Field label="Starts">
            <TextInput
              type="date"
              value={start}
              onChange={(e) => {
                const v = e.target.value;
                if (!end || end === start || end < v) setEnd(v);
                setStart(v);
              }}
            />
          </Field>
          <Field label="Ends">
            <TextInput type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        {backwards && <span role="alert" style={{ fontSize: 13, color: "var(--neg)" }}>The end date is before the start date.</span>}
        <Field label="Location (optional)">
          <TextInput value={location} onChange={(e) => setLocation(e.target.value)} maxLength={255} />
        </Field>
        <Field label="Notes (optional)">
          <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {(create.isError || update.isError || remove.isError) && (
          <span role="alert" style={{ fontSize: 13, color: "var(--neg)" }}>That didn&apos;t save. Try again.</span>
        )}
      </form>
    </Modal>
  );
}
