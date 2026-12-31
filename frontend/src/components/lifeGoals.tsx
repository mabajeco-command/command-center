import { useState, type FormEvent } from "react";
import {
  useAddLifeStep,
  useCreateLifeArea,
  useCreateLifeGoal,
  useDeleteLifeArea,
  useDeleteLifeGoal,
  useDeleteLifeStep,
  useLifeAreas,
  useRenameLifeArea,
  useToggleLifeStep,
  useUpdateLifeGoal,
} from "../hooks/useLife";
import type { LifeArea, LifeGoal, LifeGoalStep } from "../services/api";
import { daysUntil, longDate, untilLabel } from "../lib/lifeDates";
import { Badge, Button, Card, Field, LinkButton, Modal, ProgressBar, Select, TextArea, TextInput } from "./ui";
import { Icon } from "./icons";

const ErrorText = ({ children }: { children: string }) => (
  <span role="alert" style={{ fontSize: 13, color: "var(--neg)" }}>{children}</span>
);

const iconButton: React.CSSProperties = {
  width: 40,
  height: 40,
  border: "none",
  background: "transparent",
  color: "var(--muted)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  flexShrink: 0,
};

/** A step with a checkbox. The whole row toggles it. */
function StepRow({ step, onDelete }: { step: LifeGoalStep; onDelete?: () => void }) {
  const toggle = useToggleLifeStep();
  const done = toggle.isPending ? !!toggle.variables?.done : step.done;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <button
        role="checkbox"
        aria-checked={done}
        disabled={toggle.isPending}
        onClick={() => toggle.mutate({ id: step.id, done: !step.done })}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 44,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: 0,
          border: "none",
          background: "transparent",
          color: done ? "var(--muted)" : "var(--text)",
          fontSize: 14,
          textAlign: "left",
          cursor: "pointer",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 22,
            height: 22,
            borderRadius: 7,
            border: `1.5px solid ${done ? "var(--accent)" : "var(--faint)"}`,
            background: done ? "var(--accent)" : "transparent",
            color: "var(--on-accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {done && <Icon name="check" size={14} strokeWidth={3} />}
        </span>
        <span style={{ overflowWrap: "anywhere", minWidth: 0, textDecoration: done ? "line-through" : "none" }}>{step.title}</span>
      </button>
      {toggle.isError && <ErrorText>Not saved</ErrorText>}
      {onDelete && (
        <button aria-label={`Remove step: ${step.title}`} onClick={onDelete} style={iconButton}>
          <Icon name="close" size={15} />
        </button>
      )}
    </div>
  );
}

/** Goal summary: progress plus the next step, which can be checked off in place. */
export function LifeGoalCard({ goal, areaName, onOpen }: { goal: LifeGoal; areaName?: string; onOpen: () => void }) {
  const total = goal.steps.length;
  const next = goal.steps.find((s) => !s.done);
  const overdue = goal.status === "active" && goal.target_date !== null && daysUntil(goal.target_date) < 0;
  const when =
    goal.status === "completed"
      ? goal.completed_on && `Completed ${longDate(goal.completed_on)}`
      : goal.target_date && `${longDate(goal.target_date)} · ${untilLabel(daysUntil(goal.target_date))}`;
  return (
    <Card>
      <button
        onClick={onOpen}
        style={{ display: "flex", flexDirection: "column", gap: 10, padding: 0, border: "none", background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer" }}
      >
        <span style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
          <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
            {areaName && <span style={{ fontSize: 12, color: "var(--muted)", overflowWrap: "anywhere" }}>{areaName}</span>}
            <span style={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{goal.title}</span>
            {when && <span style={{ fontSize: 12, color: overdue ? "var(--neg)" : "var(--muted)" }}>{when}</span>}
          </span>
          {goal.status === "completed" && <Badge tone="pos">Done</Badge>}
          {goal.status === "paused" && <Badge>Paused</Badge>}
        </span>
        {total > 0 ? (
          <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <ProgressBar value={goal.steps_done / total} tone={goal.status === "completed" ? "pos" : "accent"} />
            <span style={{ fontSize: 12, color: "var(--muted)" }}>
              {goal.steps_done} of {total} {total === 1 ? "step" : "steps"} done
            </span>
          </span>
        ) : (
          goal.status === "active" && <span style={{ fontSize: 12, color: "var(--muted)" }}>No steps yet. Open to add the first one.</span>
        )}
      </button>
      {goal.status === "active" && next && (
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Next step</span>
          <StepRow key={next.id} step={next} />
        </div>
      )}
    </Card>
  );
}

/** Create a goal, or edit an existing one's details. */
export function LifeGoalEditor({ goal, onClose }: { goal?: LifeGoal; onClose: () => void }) {
  const areas = useLifeAreas();
  const create = useCreateLifeGoal();
  const update = useUpdateLifeGoal();
  const [title, setTitle] = useState(goal?.title ?? "");
  // undefined = untouched, so a new goal can default to the first area once areas load
  const [area, setArea] = useState<string | undefined>(goal ? String(goal.area_id ?? "") : undefined);
  const [date, setDate] = useState(goal?.target_date ?? "");
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [steps, setSteps] = useState("");
  const areaValue = area ?? String(areas.data?.[0]?.id ?? "");
  const pending = create.isPending || update.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || pending) return;
    const data = { title: title.trim(), area_id: areaValue ? Number(areaValue) : null, target_date: date || null, notes: notes.trim() || null };
    if (goal) update.mutate({ id: goal.id, data }, { onSuccess: onClose });
    else create.mutate({ ...data, steps: steps.split("\n").map((s) => s.trim()).filter(Boolean) }, { onSuccess: onClose });
  };

  return (
    <Modal
      title={goal ? "Edit goal" : "New life goal"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="life-goal-form" disabled={!title.trim() || pending}>
            {pending ? "Saving…" : goal ? "Save" : "Add goal"}
          </Button>
        </>
      }
    >
      <form id="life-goal-form" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Goal">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="What do you want to achieve?" autoFocus />
        </Field>
        <Field label="Area">
          <Select value={areaValue} onChange={(e) => setArea(e.target.value)}>
            {areas.data?.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
            <option value="">No area</option>
          </Select>
        </Field>
        <Field label="Target date (optional)">
          <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {!goal && (
          <Field label="Steps (optional)" hint="One per line. You can add more later.">
            <TextArea value={steps} onChange={(e) => setSteps(e.target.value)} />
          </Field>
        )}
        <Field label="Notes (optional)">
          <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why it matters, or anything to remember" />
        </Field>
        {(create.isError || update.isError) && <ErrorText>Couldn&apos;t save the goal. Try again.</ErrorText>}
      </form>
    </Modal>
  );
}

/** Full goal: steps, notes and status. */
export function LifeGoalDetail({ goal, areaName, onClose }: { goal: LifeGoal; areaName?: string; onClose: () => void }) {
  const update = useUpdateLifeGoal();
  const remove = useDeleteLifeGoal();
  const addStep = useAddLifeStep();
  const deleteStep = useDeleteLifeStep();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [newStep, setNewStep] = useState("");
  const allDone = goal.steps.length > 0 && goal.steps_done === goal.steps.length;

  if (editing) return <LifeGoalEditor goal={goal} onClose={() => setEditing(false)} />;

  const submitStep = (e: FormEvent) => {
    e.preventDefault();
    const title = newStep.trim();
    if (title && !addStep.isPending) addStep.mutate({ goalId: goal.id, title }, { onSuccess: () => setNewStep("") });
  };
  const setStatus = (status: LifeGoal["status"]) => update.mutate({ id: goal.id, data: { status } });

  return (
    <Modal
      title={goal.title}
      onClose={onClose}
      footer={
        confirming ? (
          <>
            <span style={{ flex: 1, alignSelf: "center", fontSize: 13, minWidth: 160 }}>Delete this goal and its steps?</span>
            <Button onClick={() => setConfirming(false)}>Keep</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(goal.id, { onSuccess: onClose })}>Delete</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" icon="trash" aria-label="Delete goal" onClick={() => setConfirming(true)} style={{ marginRight: "auto", color: "var(--neg)" }} />
            {goal.status === "active" && <Button disabled={update.isPending} onClick={() => setStatus("paused")}>Pause</Button>}
            {goal.status === "active" ? (
              <Button variant="primary" icon="check" disabled={update.isPending} onClick={() => setStatus("completed")}>Mark complete</Button>
            ) : (
              <Button variant="primary" disabled={update.isPending} onClick={() => setStatus("active")}>{goal.status === "paused" ? "Resume" : "Reopen"}</Button>
            )}
          </>
        )
      }
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={{ fontSize: 13, color: "var(--muted)", overflowWrap: "anywhere", minWidth: 0 }}>
          {[
            areaName ?? "No area",
            goal.target_date ? `Target ${longDate(goal.target_date)}` : "No target date",
            goal.completed_on && `Completed ${longDate(goal.completed_on)}`,
          ].filter(Boolean).join(" · ")}
        </span>
        <LinkButton onClick={() => setEditing(true)}>Edit</LinkButton>
      </div>
      {goal.notes && <p style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{goal.notes}</p>}
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Steps{goal.steps.length > 0 && ` · ${goal.steps_done} of ${goal.steps.length}`}</span>
        {goal.steps.map((s) => (
          <StepRow key={s.id} step={s} onDelete={() => deleteStep.mutate(s.id)} />
        ))}
        <form onSubmit={submitStep} style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <TextInput aria-label="New step" value={newStep} maxLength={255} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a step" />
          <Button type="submit" disabled={!newStep.trim() || addStep.isPending}>Add</Button>
        </form>
      </div>
      {allDone && goal.status === "active" && (
        <span style={{ fontSize: 13, color: "var(--pos)" }}>Every step is done. Mark the goal complete when you&apos;re ready.</span>
      )}
      {(update.isError || remove.isError || addStep.isError || deleteStep.isError) && <ErrorText>That change didn&apos;t save. Try again.</ErrorText>}
    </Modal>
  );
}

export function ManageAreas({ goals, onClose }: { goals: LifeGoal[]; onClose: () => void }) {
  const areas = useLifeAreas();
  const create = useCreateLifeArea();
  const [name, setName] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !create.isPending) create.mutate(name.trim(), { onSuccess: () => setName("") });
  };
  return (
    <Modal title="Life areas" onClose={onClose}>
      {areas.data?.map((a) => (
        <AreaRow key={a.id} area={a} count={goals.filter((g) => g.area_id === a.id).length} />
      ))}
      <form onSubmit={submit} style={{ display: "flex", gap: 8 }}>
        <TextInput aria-label="New area" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Health, faith, family…" />
        <Button type="submit" variant="primary" disabled={!name.trim() || create.isPending}>Add</Button>
      </form>
      {create.isError && <ErrorText>Couldn&apos;t add the area. Try again.</ErrorText>}
    </Modal>
  );
}

function AreaRow({ area, count }: { area: LifeArea; count: number }) {
  const rename = useRenameLifeArea();
  const remove = useDeleteLifeArea();
  const [name, setName] = useState(area.name);
  const [confirming, setConfirming] = useState(false);
  const changed = name.trim() !== "" && name.trim() !== area.name;
  if (confirming)
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ flex: 1, minWidth: 180, fontSize: 13, overflowWrap: "anywhere" }}>
          Remove {area.name}?{count > 0 && ` Its ${count === 1 ? "goal stays" : `${count} goals stay`}, with no area.`}
        </span>
        <Button size="sm" onClick={() => setConfirming(false)}>Keep</Button>
        <Button size="sm" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(area.id)}>Remove</Button>
        {remove.isError && <ErrorText>Not removed</ErrorText>}
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (changed) rename.mutate({ id: area.id, name: name.trim() });
      }}
      style={{ display: "flex", alignItems: "center", gap: 8 }}
    >
      <TextInput aria-label={`Name of ${area.name}`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      {changed && <Button type="submit" disabled={rename.isPending}>Save</Button>}
      {rename.isError && <ErrorText>Not saved</ErrorText>}
      <button type="button" aria-label={`Remove ${area.name}`} onClick={() => setConfirming(true)} style={iconButton}>
        <Icon name="trash" size={16} />
      </button>
    </form>
  );
}
