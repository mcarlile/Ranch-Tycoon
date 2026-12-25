import Link from "next/link";
import { signOut } from "./actions";
export const Shell = ({ children }: { children: React.ReactNode }) => <>
  <header><Link href="/" className="brand">Ranch Tycoon</Link><nav><Link href="/ranches/new">Add ranch</Link><Link href="/settings">Settings</Link><form action={signOut}><button className="link">Log out</button></form></nav></header>
  <main>{children}</main>
</>;
