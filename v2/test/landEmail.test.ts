import test from "node:test";
import assert from "node:assert/strict";
import { isAuthentic } from "../lib/ingest";
import { addressQuality, listingFromUrl, mergeEvents, parseLandEmail, unwrapLink } from "../lib/landEmail";

const track = (url: string, host = "mandrillapp.com") =>
  `https://${host}/track/click/1/x?p=${Buffer.from(JSON.stringify({ p: JSON.stringify({ url }) })).toString("base64url")}`;
const saved = (over = {}) => ({
  id: "a", from: "Land.com <support@land.com>", subject: "Property saved on Land.com.", date: "2026-01-01T00:00:00Z",
  html: `<a href="${track("https://www.land.com/property/39.8-acres-in-test-county-idaho/123/?utm=x")}">View</a><p>$500,000 - 40 acres</p><p>Creek Rd, Testville, ID 83800</p><p>Continue your search for land in Test County</p>`, ...over });
const alert = (id: string, date: string) => ({
  id, from: "no-reply@land.com", subject: "Your Favorite Property Alert", date,
  html: `<a href="${track("https://www.land.com/property/1/123?utm=x")}">$450,000 &bull; 39.8 Acres</a><p>Creek Rd, Testville, ID 83800</p><p>Status changed from Available to Sold</p><p>Price reduced from $500,000 to $450,000</p>` });

test("saved email", () => {
  const [e] = parseLandEmail(saved());
  assert.deepEqual([e.listingId, e.price, e.acres, e.county, e.city, e.state, e.zip], ["123", 500000, 39.8, "Test", "Testville", "ID", "83800"]);
});
test("save + update + duplicate merge into one ranch, in any order", () => {
  const ev = [alert("b", "2026-02-01T00:00:00Z"), saved(), alert("b", "2026-02-01T00:00:00Z")].flatMap(parseLandEmail);
  const r = mergeEvents(ev);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].status, r[0].price, r[0].history.length], ["Sold", 450000, 3]);
  assert.match(r[0].url!, /39\.8-acres/);
});
test("other senders are ignored", () => {
  for (const from of ["x@evil.com", "support@land.com.evil.com", "support@notland.com"]) assert.equal(parseLandEmail(saved({ from })).length, 0);
});
test("links that leave land.com are dropped", () => {
  assert.equal(unwrapLink(track("https://land.com.evil.com/property/a/1")), null);
  assert.equal(unwrapLink("https://mandrillapp.com/track/click/1/x?p=garbage"), null);
  assert.ok(unwrapLink(track("https://www.land.com/property/a/1", "clicks.landsofamerica.com")));
});
test("address quality", () => {
  assert.equal(addressQuality("12 Example Rd."), "street");
  for (const a of ["NW 80 AC Sample Creek Rd", "80 acres Test Lake Rd", "Sample Creek Rd", "000-111-222-000 Sample Rock", null]) assert.equal(addressQuality(a), "vague");
});
test("what a link says about a property", () => {
  const l = listingFromUrl("https://www.land.com/property/120-acres-in-custer-county-idaho/999/?utm=x");
  assert.deepEqual(l, { listingId: "999", url: "https://www.land.com/property/120-acres-in-custer-county-idaho/999/", acres: 120, county: "Custer", state: "ID" });
  assert.equal(listingFromUrl("https://land.com.evil.com/property/a/1"), null);
});
test("only mail Gmail confirmed as signed by land.com counts", () => {
  assert.ok(isAuthentic("mx.google.com;\r\n dkim=pass header.i=@land.com header.s=a;"));
  for (const bad of ["mx.google.com; dkim=fail header.i=@land.com;", "evil.com; dkim=pass header.i=@land.com;", "mx.google.com; dkim=pass header.i=@land.com.evil.com;", undefined]) assert.equal(isAuthentic(bad), false);
});
