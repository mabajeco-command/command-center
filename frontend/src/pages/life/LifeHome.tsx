import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLifeAreas, useLifeDates, useLifeEvents, useLifeGoals } from "../../hooks/useLife";
import { useGoals } from "../../hooks/useGoals";
import { useMinWidth, useResponsive } from "../../hooks/useIsMobile";
import { daysUntil, longDate, untilLabel } from "../../lib/lifeDates";
import { fmtCurrency } from "../../lib/format";
import type { LifeDate, LifeEvent } from "../../services/api";
import { Button, Card, EmptyState, LinkButton, ListRow, Page, PageHeader, ProgressBar, SectionHeader, Stat } from "../../components/ui";
import { LifeGoalCard, LifeGoalDetail, LifeGoalEditor } from "../../components/lifeGoals";
import { LifeEventEditor, LifeEventRow } from "../../components/lifeEvents";
import { DateTile, LifeDateEditor, LifeDateRow } from "../../components/lifeDates";

const HORIZON_DAYS = 90;
const MAX_GOALS = 6;

/** Goals with a target date first, soonest first; undated ones after. */
const bySoonest = (a: { target_date: string | null }, b: { target_date: string | null }) =>
  (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999");

export default function LifeHome() {
  const navigate = useNavigate();
  const { isMobile } = useResponsive();
  const wide = useMinWidth(1100);
  const areas = useLifeAreas();
  const goals = useLifeGoals();
  const dates = useLifeDates();
  const events = useLifeEvents();
  const money = useGoals({ status: "active" });
  const [addingGoal, setAddingGoal] = useState(false);
  const [openGoalId, setOpenGoalId] = useState<number | null>(null);
  const [openEvent, setOpenEvent] = useState<LifeEvent | null>(null);
  const [dateEditor, setDateEditor] = useState<{ item?: LifeDate } | null>(null);

  const areaName = (id: number | null) => areas.data?.find((a) => a.id === id)?.name;
  const all = goals.data ?? [];
  const active = all.filter((g) => g.status === "active").sort(bySoonest);
  const year = String(new Date().getFullYear());
  const doneThisYear = all.filter((g) => g.completed_on?.startsWith(year)).length;
  const moneyGoals = [...(money.data ?? [])].sort(bySoonest);
  const openGoal = all.find((g) => g.id === openGoalId);

  const futureDates = (dates.data ?? []).filter((d) => d.days_until >= 0);
  const nextDate = futureDates[0];
  const comingUp = [
    ...futureDates.map((d) => ({ days: d.days_until, key: `d${d.id}`, date: d, goal: null, event: null })),
    ...active
      .filter((g) => g.target_date && daysUntil(g.target_date) >= 0)
      .map((g) => ({ days: daysUntil(g.target_date!), key: `g${g.id}`, date: null, goal: g, event: null })),
    // Only events marked as going; the rest are options and stay on the calendar
    ...(events.data ?? [])
      .filter((e) => e.going && daysUntil(e.end_date) >= 0)
      .map((e) => ({ days: daysUntil(e.start_date), key: `e${e.id}`, date: null, goal: null, event: e })),
  ]
    .filter((x) => x.days <= HORIZON_DAYS)
    .sort((a, b) => a.days - b.days);

  const loading = goals.isLoading || dates.isLoading || events.isLoading;
  const failed = goals.isError || dates.isError || events.isError;

  return (
    <Page>
      <PageHeader
        title="Life"
        subtitle={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        actions={
          <>
            <Button icon="calendar" onClick={() => setDateEditor({})}>Add date</Button>
            <Button variant="primary" icon="plus" onClick={() => setAddingGoal(true)}>Add goal</Button>
          </>
        }
      />

      {loading || failed ? (
        <Card>
          <div style={{ padding: "20px 0", color: failed ? "var(--neg)" : "var(--muted)", fontSize: 13, textAlign: "center" }}>
            {failed ? "Couldn't load your life dashboard" : "Loading…"}
          </div>
        </Card>
      ) : (
        <>
          <Card>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 2 : 3}, minmax(0, 1fr))`, gap: isMobile ? 16 : 20 }}>
              <Stat label="Active goals" value={active.length} />
              <Stat label={`Completed in ${year}`} value={doneThisYear} />
              <div style={{ gridColumn: isMobile ? "1 / -1" : undefined, minWidth: 0 }}>
                <Stat
                  label="Next date"
                  value={nextDate ? untilLabel(nextDate.days_until).replace(/^./, (c) => c.toUpperCase()) : "—"}
                  sub={nextDate && <span style={{ overflowWrap: "anywhere" }}>{nextDate.title}</span>}
                />
              </div>
            </div>
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0, 1.7fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap: 18, alignItems: "start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              <SectionHeader title="Goals in progress" action={<LinkButton onClick={() => navigate("/life/goals")}>{active.length > MAX_GOALS ? `See all ${active.length}` : "See all"}</LinkButton>} />
              {active.length === 0 ? (
                <Card>
                  <EmptyState
                    icon="target"
                    title={all.length === 0 ? "Set your first life goal" : "No goals in progress"}
                    body="Pick something you want to achieve, break it into steps, and check them off here."
                    action={<Button variant="primary" icon="plus" onClick={() => setAddingGoal(true)}>Add goal</Button>}
                  />
                </Card>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: 12, alignItems: "start" }}>
                  {active.slice(0, MAX_GOALS).map((g) => (
                    <LifeGoalCard key={g.id} goal={g} areaName={areaName(g.area_id)} onOpen={() => setOpenGoalId(g.id)} />
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
              <Card>
                <SectionHeader title="Coming up" subtitle={`Next ${HORIZON_DAYS} days`} action={<LinkButton onClick={() => navigate("/life/calendar")}>Calendar</LinkButton>} />
                {comingUp.length === 0 ? (
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>Nothing coming up. Add important dates, or mark events as going, to see them here.</span>
                ) : (
                  <div>
                    {comingUp.slice(0, 6).map((x, i, shown) =>
                      x.event ? (
                        <LifeEventRow key={x.key} event={x.event} onOpen={() => setOpenEvent(x.event)} divider={i < shown.length - 1} />
                      ) : x.date ? (
                        <LifeDateRow key={x.key} item={x.date} onOpen={() => setDateEditor({ item: x.date })} divider={i < shown.length - 1} />
                      ) : (
                        <ListRow
                          key={x.key}
                          leading={<DateTile ymd={x.goal.target_date!} />}
                          title={x.goal.title}
                          subtitle={`Goal target · ${longDate(x.goal.target_date!)}`}
                          value={untilLabel(x.days)}
                          onClick={() => setOpenGoalId(x.goal.id)}
                          divider={i < shown.length - 1}
                        />
                      ),
                    )}
                  </div>
                )}
              </Card>

              <Card>
                <SectionHeader title="Money goals" subtitle="From Finances" action={<LinkButton onClick={() => navigate("/goals")}>Open</LinkButton>} />
                {money.isLoading ? (
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>Loading…</span>
                ) : money.isError ? (
                  <span style={{ fontSize: 13, color: "var(--neg)" }}>Couldn&apos;t load money goals</span>
                ) : moneyGoals.length === 0 ? (
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>No active money goals. Add them on the Goals page in Finances.</span>
                ) : (
                  moneyGoals.map((g) => (
                    <div key={g.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                        <span style={{ fontWeight: 500, overflowWrap: "anywhere", minWidth: 0 }}>{g.name}</span>
                        <span style={{ fontWeight: 600 }}>{Math.round(g.progress_pct)}%</span>
                      </div>
                      <ProgressBar value={g.progress_pct / 100} />
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>
                        {fmtCurrency(g.current_amount, { decimals: 0 })} of {fmtCurrency(g.target_amount, { decimals: 0 })}
                        {g.target_date && ` · by ${longDate(g.target_date)}`}
                      </span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        </>
      )}

      {addingGoal && <LifeGoalEditor onClose={() => setAddingGoal(false)} />}
      {openGoal && <LifeGoalDetail key={openGoal.id} goal={openGoal} areaName={areaName(openGoal.area_id)} onClose={() => setOpenGoalId(null)} />}
      {openEvent && <LifeEventEditor event={openEvent} onClose={() => setOpenEvent(null)} />}
      {dateEditor && <LifeDateEditor item={dateEditor.item} onClose={() => setDateEditor(null)} />}
    </Page>
  );
}
