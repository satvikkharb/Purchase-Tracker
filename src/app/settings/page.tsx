import { asc } from "drizzle-orm";
import { deleteCategory, deleteOccasion, saveCategory, saveOccasion } from "@/app/actions";
import { db } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { categories, occasions } from "@/lib/schema";

export default async function Settings() {
  await ensureSeed();
  const [cats, occs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db.select().from(occasions).orderBy(asc(occasions.id)),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <section>
        <h1 className="text-xl font-semibold tracking-tight">Categories</h1>
        <p className="mb-4 text-sm text-muted">
          Sort products any way you like. Each category sets the default alert behaviour for its products; any product can override it.
        </p>
        <div className="space-y-2">
          {cats.map((c) => (
            <form key={c.id} action={saveCategory} className="card grid items-end gap-2 p-3 sm:grid-cols-[56px_1fr_150px_150px_auto]">
              <input type="hidden" name="id" value={c.id} />
              <div><label className="label">Emoji</label><input name="emoji" defaultValue={c.emoji} className="input text-center" /></div>
              <div><label className="label">Name</label><input name="name" defaultValue={c.name} required className="input" /></div>
              <div><label className="label">Notify on drop of (%)</label><input name="dropPct" defaultValue={c.dropPct ?? ""} inputMode="decimal" placeholder="Off" className="input" /></div>
              <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="notifyLows" defaultChecked={c.notifyLows} /> Milestone lows</label>
              <div className="flex gap-2 pb-0.5">
                <button className="btn btn-primary">Save</button>
                <button formAction={deleteCategory} formNoValidate className="btn btn-danger" aria-label={`Delete ${c.name}`}>✕</button>
              </div>
            </form>
          ))}
          <form action={saveCategory} className="card grid items-end gap-2 border-dashed p-3 sm:grid-cols-[56px_1fr_150px_150px_auto]">
            <div><label className="label">Emoji</label><input name="emoji" placeholder="🎁" className="input text-center" /></div>
            <div><label className="label">New category</label><input name="name" required placeholder="e.g. Mom, Dad, Home" className="input" /></div>
            <div><label className="label">Notify on drop of (%)</label><input name="dropPct" inputMode="decimal" placeholder="Off" className="input" /></div>
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="notifyLows" defaultChecked /> Milestone lows</label>
            <button className="btn btn-primary mb-0.5">Add</button>
          </form>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold tracking-tight">Occasions</h2>
        <p className="mb-4 text-sm text-muted">
          Give one a date and every product tagged with it is due by then, every year. As the date nears I send countdown reminders and relax your target by 10%.
        </p>
        <div className="space-y-2">
          {occs.map((o) => (
            <form key={o.id} action={saveOccasion} className="card grid items-end gap-2 p-3 sm:grid-cols-[56px_1fr_180px_auto]">
              <input type="hidden" name="id" value={o.id} />
              <div><label className="label">Emoji</label><input name="emoji" defaultValue={o.emoji} className="input text-center" /></div>
              <div><label className="label">Name</label><input name="name" defaultValue={o.name} required className="input" /></div>
              <div>
                <label className="label">Date (repeats yearly)</label>
                <input type="date" name="date" defaultValue={o.month && o.day ? `2024-${String(o.month).padStart(2, "0")}-${String(o.day).padStart(2, "0")}` : ""} className="input" />
              </div>
              <div className="flex gap-2 pb-0.5">
                <button className="btn btn-primary">Save</button>
                <button formAction={deleteOccasion} formNoValidate className="btn btn-danger" aria-label={`Delete ${o.name}`}>✕</button>
              </div>
            </form>
          ))}
          <form action={saveOccasion} className="card grid items-end gap-2 border-dashed p-3 sm:grid-cols-[56px_1fr_180px_auto]">
            <div><label className="label">Emoji</label><input name="emoji" placeholder="🎁" className="input text-center" /></div>
            <div><label className="label">New occasion</label><input name="name" required placeholder="e.g. Mom's birthday" className="input" /></div>
            <div><label className="label">Date (repeats yearly)</label><input type="date" name="date" className="input" /></div>
            <button className="btn btn-primary mb-0.5">Add</button>
          </form>
        </div>
      </section>
    </div>
  );
}
