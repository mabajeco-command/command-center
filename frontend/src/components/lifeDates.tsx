import { useState, type FormEvent } from "react";
import { useCreateLifeDate, useDeleteLifeDate, useUpdateLifeDate } from "../hooks/useLife";
import type { LifeDate, LifeDateKind } from "../services/api";
import { longDate, untilLabel } from "../lib/lifeDates";
import { parseLocalDate } from "../lib/format";
import { Button, Field, ListRow, Modal, Select, Switch, TextArea, TextInput } from "./ui";

export const KIND_LABEL: Record<LifeDateKind, string> = {
  birthday: "Birthday",
  anniversary: "Anniversary",
  trip: "Trip",
  deadline: "Deadline",
  other: "Other",
};
const YEARLY: LifeDateKind[] = ["birthday", "anniversary"];

/** A theme color at the given strength over whatever is behind it. */
export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** Small calendar tile used at the start of a date row. */
export function DateTile({ ymd, color = "var(--accent)" }: { ymd: string; color?: string }) {
  const d = parseLocalDate(ymd);
  return (
    <span
      aria-hidden="true"
      style={{ width: 44, height: 44, borderRadius: 13, background: tint(color, 16), color, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1.15 }}
    >
      <span style={{ fontSize: 11, fontWeight: 600 }}>{d.toLocaleDateString("en-US", { month: "short" })}</span>
      <span style={{ fontSize: 16, fontWeight: 700 }}>{d.getDate()}</span>
    </span>
  );
}

export function LifeDateRow({ item, onOpen, divider }: { item: LifeDate; onOpen: () => void; divider?: boolean }) {
  return (
    <ListRow
      leading={<DateTile ymd={item.next_date} />}
      title={item.title}
      subtitle={`${KIND_LABEL[item.kind]} · ${longDate(item.next_date)}${item.repeats_yearly && !YEARLY.includes(item.kind) ? " · every year" : ""}`}
      value={untilLabel(item.days_until)}
      onClick={onOpen}
      divider={divider}
    />
  );
}

export function LifeDateEditor({ item, onClose }: { item?: LifeDate; onClose: () => void }) {
  const create = useCreateLifeDate();
  const update = useUpdateLifeDate();
  const remove = useDeleteLifeDate();
  const [title, setTitle] = useState(item?.title ?? "");
  const [kind, setKind] = useState<LifeDateKind>(item?.kind ?? "birthday");
  const [date, setDate] = useState(item?.date ?? "");
  const [yearly, setYearly] = useState(item?.repeats_yearly ?? true);
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [confirming, setConfirming] = useState(false);
  const pending = create.isPending || update.isPending;
  const ready = title.trim() !== "" && date !== "" && !pending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const data = { title: title.trim(), kind, date, repeats_yearly: yearly, notes: notes.trim() || null };
    if (item) update.mutate({ id: item.id, data }, { onSuccess: onClose });
    else create.mutate(data, { onSuccess: onClose });
  };

  return (
    <Modal
      title={item ? "Edit date" : "New important date"}
      onClose={onClose}
      footer={
        item && confirming ? (
          <>
            <span style={{ flex: 1, alignSelf: "center", fontSize: 13 }}>Delete this date?</span>
            <Button onClick={() => setConfirming(false)}>Keep</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(item.id, { onSuccess: onClose })}>Delete</Button>
          </>
        ) : (
          <>
            {item && <Button variant="ghost" icon="trash" aria-label="Delete date" onClick={() => setConfirming(true)} style={{ marginRight: "auto", color: "var(--neg)" }} />}
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form="life-date-form" disabled={!ready}>{pending ? "Saving…" : item ? "Save" : "Add date"}</Button>
          </>
        )
      }
    >
      <form id="life-date-form" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Type">
          <Select
            value={kind}
            onChange={(e) => {
              const k = e.target.value as LifeDateKind;
              setKind(k);
              setYearly(YEARLY.includes(k));
            }}
          >
            {(Object.keys(KIND_LABEL) as LifeDateKind[]).map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Name">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder={kind === "birthday" ? "Whose birthday?" : "What is it?"} />
        </Field>
        <Field label="Date" hint={yearly ? "Any year works. It counts down to the next one." : undefined}>
          <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Repeats every year</span>
          <Switch checked={yearly} onChange={setYearly} label="Repeats every year" />
        </div>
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
