import type { Metadata } from "next";
import Link from "next/link";
import { safeNext } from "@/lib/supabase";
import { AuthForm } from "../forms";
export const metadata: Metadata = { title: "Log in" };
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams, next = safeNext(q.next), creating = q.new === "1", n = encodeURIComponent(next);
  return <main className="narrow"><p className="brand">Ranch Tycoon</p><h1>{creating ? "Create an account" : "Log in"}</h1>
    {q.confirmed && <p className="ok" role="status">Your email is confirmed. Log in to continue.</p>}
    <AuthForm key={String(creating)} next={next} creating={creating} />
    <p>{creating ? <Link href={`/login?next=${n}`}>I already have an account</Link> : <Link href={`/login?new=1&next=${n}`}>Create an account</Link>}</p></main>;
}
