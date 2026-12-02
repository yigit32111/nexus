import {Presence} from "../components/Presence";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./nexus-brand.css";
import "./nexus-mobile.css";
import "./nexus-tool-menu.css";

export const metadata: Metadata = {
  title: "NEXUS AI 6.5",
  description: "Your private AI workspace with Gems, Canvas and Real-Time Streaming",
  applicationName: "NEXUS AI 6.5",
  appleWebApp: { capable: true, title: "NEXUS 6.5", statusBarStyle: "black-translucent" },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#080808",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body><Presence/>{children}</body>
    </html>
  );
}