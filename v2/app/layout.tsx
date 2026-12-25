import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: { default: "Ranch Tycoon", template: "%s | Ranch Tycoon" }, robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light dark" };
export default ({ children }: { children: React.ReactNode }) => <html lang="en"><body>{children}</body></html>;
