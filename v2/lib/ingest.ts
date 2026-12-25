import { type LandEmail, parseLandEmail } from "./landEmail";

/** Gmail records who really sent a message. Accept only mail it confirmed as signed by land.com. */
export const isAuthentic = (authResults: unknown) =>
  typeof authResults === "string" && /^\s*mx\.google\.com;/.test(authResults) && /\bdkim=pass\s+header\.i=@land\.com[\s;]/i.test(authResults);

export function toEvents(emails: (LandEmail & { authResults?: string })[]) {
  return emails.filter((m) => isAuthentic(m.authResults)).flatMap(parseLandEmail).filter((e) => e.listingId).map((e) => ({
    ...e, status: e.changes.map((c) => c.match(/^Status changed from .+ to (.+)$/i)?.[1]).filter(Boolean).pop() ?? null,
  }));
}
