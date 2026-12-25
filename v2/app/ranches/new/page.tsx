import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase";
import { RanchForm } from "../../forms";
import { Shell } from "../../shell";
export const metadata: Metadata = { title: "Add ranch" };
export default async function New() {
  await requireUser("/ranches/new");
  return <Shell><h1>Add a ranch</h1><p>Paste a listing link, or fill in what you know. You only need one of a link, a name, an address or a map point.</p><RanchForm /></Shell>;
}
