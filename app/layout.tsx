import {InterfaceLanguageProvider} from "../components/InterfaceLanguage";
import {OfflineNavigation} from "../components/OfflineNavigation";
import {NexusIntroVideo} from "../components/NexusIntroVideo";
import {Presence} from "../components/Presence";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./nexus-brand.css";
import "./nexus-mobile.css";
import "./nexus-tool-menu.css";
import "./nexus-chat.css";
import "./nexus-intro.css";
import "./nexus-workspace-motion.css";
import "./nexus-studio.css";

export const metadata: Metadata = {
  title: "NEXUS AI 7.0 RC.6",
  description: "Your private AI workspace with Gems, Canvas and Real-Time Streaming",
  applicationName: "NEXUS AI 7.0 RC.6",
  appleWebApp: { capable: true, title: "NEXUS 7.0 RC.6", statusBarStyle: "black-translucent" },
  manifest: "/manifest.webmanifest",
  icons: { icon: [{url:"/icon.svg",type:"image/svg+xml"},{url:"/nexus-app-192-v2.png",sizes:"192x192",type:"image/png"}], apple:[{url:"/nexus-apple-180-v2.png",sizes:"180x180",type:"image/png"}] },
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
      <body><InterfaceLanguageProvider><OfflineNavigation/><Presence/>{children}<NexusIntroVideo/></InterfaceLanguageProvider></body>
    </html>
  );
}
