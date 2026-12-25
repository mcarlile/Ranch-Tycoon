import Link from "next/link";
import { acresText, gone, money, placeOf, type Ranch, titleOf } from "@/lib/ranch";
import { requireUser } from "@/lib/supabase";
import { Shell } from "./shell";

const Card = ({ r }: { r: Ranch }) => <li><Link href={`/ranches/${r.id}`} className={gone(r.status) ? "card gone" : "card"}>
  {r.image_url ? <img src={r.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <div className="noimg" />}
  <div className="body"><h3>{titleOf(r)}</h3><p>{placeOf(r) || "Location unknown"}</p>
    <p className="figures"><strong>{money(r.price)}</strong><span>{acresText(r.acres)}</span></p>
    {r.price != null && r.acres ? <p className="hint">{money(Math.round(r.price / r.acres))} an acre</p> : null}
    {r.status && <span className="status">{r.status}</span>}</div></Link></li>;

export default async function Home() {
  const { db } = await requireUser();
  const { data, error } = await db.rpc("list_ranches");
  if (error) throw new Error("Couldn't load your ranches.");
  const all = data as Ranch[], open = all.filter((r) => !gone(r.status)), closed = all.filter((r) => gone(r.status));
  return <Shell>
    <h1>Your ranches</h1>
    {!all.length && <div className="empty"><p>No ranches yet. Add one by hand, or connect your Land.com emails.</p><p><Link href="/ranches/new" className="button">Add ranch</Link> <Link href="/settings">Connect email</Link></p></div>}
    {open.length > 0 && <ul className="cards">{open.map((r) => <Card key={r.id} r={r} />)}</ul>}
    {closed.length > 0 && <><h2>Sold or off market</h2><ul className="cards">{closed.map((r) => <Card key={r.id} r={r} />)}</ul></>}
  </Shell>;
}
