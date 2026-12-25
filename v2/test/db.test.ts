import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export async function makeDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;`);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261225000000_init.sql", import.meta.url), "utf8"));
  return db;
}
const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";
const as = (db: PGlite, role: string, claims: object, sql: string, args: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<any>(sql, args)).rows;
  });
const save = (db: PGlite, u: string, id: string | null, p: object) => as(db, "authenticated", { sub: u }, "select save_ranch($1, $2, 'form') r", [id, JSON.stringify(p)]).then((r) => r[0].r);
const get = (db: PGlite, u: string, id: string) => as(db, "authenticated", { sub: u }, "select get_ranch($1) r", [id]).then((r) => r[0].r);
const list = (db: PGlite, u: string) => as(db, "authenticated", { sub: u }, "select list_ranches() r").then((r) => r[0].r);
const ev = (o: object) => ({ emailId: "e", kind: "update", listingId: "9", url: "https://www.land.com/property/1/9", address: "Creek Rd", city: "X", state: "ID", zip: "83800", county: null, price: 100, acres: 40, imageUrl: null, changes: [], status: null, ...o });

test("database", async (t) => {
  const db = await makeDb();
  await db.query("insert into auth.users values ($1), ($2)", [A, B]);
  await as(db, "authenticated", { sub: A }, "insert into ingest_tokens (token_hash) values (encode(sha256('key'::bytea), 'hex'))");
  const ingest = (events: object[], key = "key") => as(db, "anon", {}, "select ingest_events($1, $2) n", [key, JSON.stringify(events)]);

  await t.test("people only see and change their own ranches", async () => {
    const { id } = await save(db, A, null, { name: "Mine", price: 5 });
    assert.equal(await get(db, B, id), null);
    assert.equal(await save(db, B, id, { name: "Stolen" }), null);
    assert.deepEqual(await list(db, B), []);
    assert.equal((await as(db, "authenticated", { sub: B }, "select delete_ranch($1) d", [id]))[0].d, false);
    assert.equal((await as(db, "authenticated", { sub: B }, "select set_facts($1, '[{\"key\":\"a\",\"value\":\"b\",\"source\":\"c\",\"is_estimate\":true}]') d", [id]))[0].d, false);
    assert.equal((await get(db, A, id)).ranch.name, "Mine");
    await assert.rejects(as(db, "anon", {}, "select * from ranches"), /permission denied/);
    await assert.rejects(as(db, "anon", {}, "select list_ranches()"), /permission denied/);
  });
  await t.test("connected apps cannot reach the email key", async () => {
    assert.equal((await as(db, "authenticated", { sub: A, client_id: "x" }, "select * from ingest_tokens")).length, 0);
    assert.equal((await as(db, "authenticated", { sub: A }, "select * from ingest_tokens")).length, 1);
  });
  await t.test("a wrong key is refused", () => assert.rejects(ingest([ev({ date: "2026-01-01" })], "nope"), /bad key/));
  await t.test("emails replay safely, in any order", async () => {
    const saved = ev({ kind: "saved", date: "2026-01-01T00:00:00Z", url: "https://www.land.com/property/40-acres/9", price: 120, county: "Test" });
    const sold = ev({ date: "2026-03-01T00:00:00Z", status: "Sold", changes: ["Status changed from Available to Sold"] });
    await ingest([sold]); await ingest([saved]); await ingest([saved, sold]);
    const r = (await list(db, A)).filter((x: any) => x.listing_id === "9");
    assert.equal(r.length, 1);
    assert.deepEqual([r[0].status, r[0].price, r[0].county, r[0].url], ["Sold", 100, "Test", "https://www.land.com/property/40-acres/9"]);
    assert.equal((await get(db, A, r[0].id)).history.length, 2);
  });
  await t.test("a hand edit survives older email, and a removed ranch stays removed", async () => {
    const r = (await list(db, A)).find((x: any) => x.listing_id === "9");
    await save(db, A, r.id, { price: 90, address: "Better address" });
    await ingest([ev({ date: "2026-04-01T00:00:00Z", price: 200 })]);
    const after = (await get(db, A, r.id)).ranch;
    assert.deepEqual([after.price, after.address], [90, "Better address"]);
    await as(db, "authenticated", { sub: A }, "select delete_ranch($1)", [r.id]);
    await ingest([ev({ date: "2026-05-01T00:00:00Z" })]);
    assert.equal(await get(db, A, r.id), null);
    assert.deepEqual(await save(db, A, null, { listing_id: "9", url: null }), { id: r.id, existed: false });
    assert.equal((await get(db, A, r.id)).ranch.address, "Better address");
    assert.equal((await save(db, A, null, { listing_id: "9" })).existed, true);
  });
});
