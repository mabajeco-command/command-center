import { useState } from "react";
import { useLifeAreas, useLifeGoals } from "../../hooks/useLife";
import { useResponsive } from "../../hooks/useIsMobile";
import type { LifeGoalStatus } from "../../services/api";
import { Button, Card, EmptyState, Page, PageHeader, SectionHeader, Segmented } from "../../components/ui";
import { LifeGoalCard, LifeGoalDetail, LifeGoalEditor, ManageAreas } from "../../components/lifeGoals";

export default function LifeGoals() {
  const { isMobile } = useResponsive();
  const areas = useLifeAreas();
  const goals = useLifeGoals();
  const [status, setStatus] = useState<LifeGoalStatus>("active");
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const all = goals.data ?? [];
  const shown = all.filter((g) => g.status === status);
  const groups = [...(areas.data ?? []), { id: null, name: "No area" }]
    .map((a) => ({ ...a, goals: shown.filter((g) => g.area_id === a.id) }))
    .filter((a) => a.goals.length > 0);
  const open = all.find((g) => g.id === openId);
  const count = (s: LifeGoalStatus) => all.filter((g) => g.status === s).length;
  const loading = goals.isLoading || areas.isLoading;
  const failed = goals.isError || areas.isError;

  return (
    <Page>
      <PageHeader
        title="Life goals"
        actions={
          <>
            <Button onClick={() => setManaging(true)}>Areas</Button>
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add goal</Button>
          </>
        }
      />
      <div>
        <Segmented
          full={isMobile}
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: `Active ${count("active")}` },
            { value: "paused", label: `Paused ${count("paused")}` },
            { value: "completed", label: `Completed ${count("completed")}` },
          ]}
        />
      </div>

      {loading || failed ? (
        <Card>
          <div style={{ padding: "20px 0", color: failed ? "var(--neg)" : "var(--muted)", fontSize: 13, textAlign: "center" }}>
            {failed ? "Couldn't load goals" : "Loading goals…"}
          </div>
        </Card>
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState
            icon="target"
            title={status === "active" ? "No active goals" : status === "paused" ? "Nothing paused" : "Nothing completed yet"}
            body={status === "active" ? "Add a goal, give it a target date, and break it into steps." : undefined}
            action={status === "active" && <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add goal</Button>}
          />
        </Card>
      ) : (
        groups.map((a) => (
          <div key={a.id ?? "none"} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <SectionHeader title={<span style={{ overflowWrap: "anywhere" }}>{a.name}</span>} />
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(auto-fill, minmax(300px, 1fr))", gap: 12, alignItems: "start" }}>
              {a.goals.map((g) => (
                <LifeGoalCard key={g.id} goal={g} onOpen={() => setOpenId(g.id)} />
              ))}
            </div>
          </div>
        ))
      )}

      {adding && <LifeGoalEditor onClose={() => setAdding(false)} />}
      {managing && <ManageAreas goals={all} onClose={() => setManaging(false)} />}
      {open && <LifeGoalDetail key={open.id} goal={open} areaName={areas.data?.find((a) => a.id === open.area_id)?.name} onClose={() => setOpenId(null)} />}
    </Page>
  );
}
