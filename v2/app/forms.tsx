"use client";
import { useActionState } from "react";
import { newEmailKey, saveRanch, signIn, signUp, type State } from "./actions";
import type { Ranch } from "@/lib/ranch";

const Note = ({ state }: { state: State }) => state?.error ? <p className="error" role="alert">{state.error}</p> : state?.message ? <p className="ok" role="status">{state.message}</p> : null;

export function AuthForm({ next, creating }: { next: string; creating: boolean }) {
  const [state, action, busy] = useActionState(creating ? signUp : signIn, null);
  return <form action={action} className="stack">
    <input type="hidden" name="next" value={next} />
    <label>Email<input name="email" type="email" autoComplete="email" required /></label>
    <label>Password<input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} minLength={creating ? 12 : undefined} required /></label>
    {creating && <p className="hint">At least 12 characters.</p>}
    <Note state={state} />
    <button disabled={busy}>{creating ? "Create account" : "Log in"}</button>
  </form>;
}

export function RanchForm({ ranch }: { ranch?: Ranch }) {
  const [state, action, busy] = useActionState(saveRanch, null);
  const F = ({ k, label, wide, mode }: { k: keyof Ranch; label: string; wide?: boolean; mode?: "decimal" | "url" }) =>
    <label className={wide ? "wide" : ""}>{label}<input name={k} defaultValue={ranch?.[k] ?? ""} inputMode={mode} /></label>;
  return <form action={action} className="grid">
    {ranch && <input type="hidden" name="id" value={ranch.id} />}
    {F({ k: "url", label: "Listing link", wide: true, mode: "url" })}
    {F({ k: "name", label: "Name", wide: true })}
    {F({ k: "address", label: "Address", wide: true })}
    {F({ k: "city", label: "City" })}{F({ k: "county", label: "County" })}{F({ k: "state", label: "State" })}{F({ k: "zip", label: "ZIP" })}
    {F({ k: "price", label: "Price", mode: "decimal" })}{F({ k: "acres", label: "Acres", mode: "decimal" })}
    {F({ k: "lat", label: "Latitude" })}{F({ k: "lng", label: "Longitude" })}
    {F({ k: "status", label: "Status" })}{F({ k: "apn", label: "Parcel number" })}
    <label className="wide">Notes<textarea name="notes" rows={4} defaultValue={ranch?.notes ?? ""} /></label>
    <div className="wide stack"><Note state={state} /><button disabled={busy}>{ranch ? "Save changes" : "Add ranch"}</button></div>
  </form>;
}

export function EmailKey({ has }: { has: boolean }) {
  const [state, action, busy] = useActionState(newEmailKey, null);
  return <form action={action} className="stack">
    {state?.token && <><p className="ok" role="status">Copy this key now. It won't be shown again.</p><code className="key">{state.token}</code></>}
    <Note state={state?.error ? state : null} />
    <button disabled={busy} className="quiet">{has || state?.token ? "Replace key" : "Create key"}</button>
    {(has || state?.token) && <p className="hint">Replacing the key stops the old one.</p>}
  </form>;
}
