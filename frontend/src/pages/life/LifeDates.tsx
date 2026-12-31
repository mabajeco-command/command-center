import { useState } from "react";
import { useLifeDates } from "../../hooks/useLife";
import type { LifeDate } from "../../services/api";
import { Button, Card, EmptyState, Page, PageHeader, SectionHeader } from "../../components/ui";
import { LifeDateEditor, LifeDateRow } from "../../components/lifeDates";

export default function LifeDates() {
  const dates = useLifeDates();
  const [editor, setEditor] = useState<{ item?: LifeDate } | null>(null);
  const items = dates.data ?? [];
  const upcoming = items.filter((d) => d.days_until >= 0);
  const past = items.filter((d) => d.days_until < 0).reverse();
  const addButton = <Button variant="primary" icon="plus" onClick={() => setEditor({})}>Add date</Button>;

  const section = (title: string, rows: LifeDate[]) =>
    rows.length > 0 && (
      <Card>
        <SectionHeader title={title} />
        <div>
          {rows.map((d, i) => (
            <LifeDateRow key={d.id} item={d} onOpen={() => setEditor({ item: d })} divider={i < rows.length - 1} />
          ))}
        </div>
      </Card>
    );

  return (
    <Page maxWidth={860}>
      <PageHeader title="Important dates" actions={addButton} />
      {dates.isLoading || dates.isError ? (
        <Card>
          <div style={{ padding: "20px 0", color: dates.isError ? "var(--neg)" : "var(--muted)", fontSize: 13, textAlign: "center" }}>
            {dates.isError ? "Couldn't load dates" : "Loading dates…"}
          </div>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="No dates yet" body="Add birthdays, anniversaries, trips and deadlines to get a countdown to each one." action={addButton} />
        </Card>
      ) : (
        <>
          {section("Upcoming", upcoming)}
          {section("Past", past)}
        </>
      )}
      {editor && <LifeDateEditor item={editor.item} onClose={() => setEditor(null)} />}
    </Page>
  );
}
