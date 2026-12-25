import { notFound } from "next/navigation";
import { acresText, money, placeOf, type RanchDetail, titleOf } from "@/lib/ranch";
import { requireUser } from "@/lib/supabase";
import { removeRanch } from "../../actions";
import { RanchForm } from "../../forms";
import { Shell } from "../../shell";

const day = (s: string) => new Date(s).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ already?: string }> }) {
  const { id } = await params;
  if (!/^[\da-f-]{36}$/i.test(id)) notFound();
  const { db } = await requireUser(`/ranches/${id}`);
  const { data, error } = await db.rpc("get_ranch", { p_id: id });
  if (error) throw new Error("Couldn't load this ranch.");
  if (!data) notFound();
  const { ranch: r, facts, history } = data as RanchDetail;
  return <Shell>
    {(await searchParams).already && <p className="ok" role="status">You already had this one saved.</p>}
    <h1>{titleOf(r)}</h1><p>{placeOf(r)}</p>
    {r.image_url && <img className="hero" src={r.image_url} alt="" referrerPolicy="no-referrer" />}
    <dl className="facts">
      <div><dt>Price</dt><dd>{money(r.price)}</dd></div><div><dt>Size</dt><dd>{acresText(r.acres)}</dd></div>
      <div><dt>Status</dt><dd>{r.status ?? "Not reported yet"}</dd></div>
      <div><dt>Parcel number</dt><dd>{r.apn ?? "Unknown"}</dd></div>
    </dl>
    <p className="links">{r.url && <a href={r.url} target="_blank" rel="noreferrer">Open listing</a>}
      {r.lat != null && r.lng != null && <a href={`https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}`} target="_blank" rel="noreferrer">Open map</a>}</p>
    <h2>Land details</h2>
    {facts.length ? <dl className="table">{facts.map((f) => <div key={f.key}><dt>{f.key.replace(/_/g, " ")}</dt>
      <dd>{f.value.length > 400 ? `${f.value.slice(0, 400)}…` : f.value} {f.is_estimate && <span className="status">Estimate</span>}<span className="hint">{f.source}, {day(f.updated_at)}</span></dd></div>)}</dl>
      : <p className="hint">No wells, elevation or parcel data yet. You can send details or a map screenshot to Claude and ask it to record them here.</p>}
    {r.notes && <><h2>Notes</h2><p className="notes">{r.notes}</p></>}
    <h2>History</h2><ul className="history">{history.map((h) => <li key={h.at + h.note}><time>{day(h.at)}</time>{h.note}</li>)}</ul>
    <details><summary>Edit ranch</summary><RanchForm ranch={r} key={r.updated_at} /></details>
    <details><summary>Remove ranch</summary><form action={removeRanch} className="stack"><input type="hidden" name="id" value={r.id} /><p>This takes it off your list. Weekly emails won't bring it back.</p><button className="danger">Remove</button></form></details>
  </Shell>;
}
