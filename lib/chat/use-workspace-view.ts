"use client";
import type {SearchTarget} from "./use-conversation-scroll";
import {normalizeAppearance} from "../core/appearance";
import {useEffect, useState} from "react";
import {Gem, Prefs} from "../../types/nexus";

export function useWorkspaceView(loading: boolean, prefs: Prefs) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 821px)");
    const closeDrawer = () => { if (desktop.matches) setMobileMenu(false); };
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
  }, []);
  const [search, setSearch] = useState("");
  const [findOpen,setFindOpen]=useState(false);
  const [searchTarget,setSearchTarget]=useState<SearchTarget>();
  const [archiveView, setArchiveView] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "general" | "gems" | "memory" | "analytics" | "account" | "system" | "connections"
  >("general");

  const [isDragging, setIsDragging] = useState(false);
  const [modelPickerOpen,setModelPickerOpen]=useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [gemModalState, setGemModalState] = useState<{ open: boolean; gem?: Gem }>({
    open: false,
  });
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);
  const appearance = normalizeAppearance(prefs.appearance);
  useEffect(() => {
    if (!loading && appearance.motion === "reduced") {
      window.dispatchEvent(new Event("nexus:motion"));
    }
  }, [loading, appearance.motion]);

  return {
    sidebarOpen, setSidebarOpen, mobileMenu, setMobileMenu, search, setSearch, findOpen, setFindOpen,
    searchTarget, setSearchTarget, archiveView, setArchiveView, showSettings, setShowSettings,
    settingsTab, setSettingsTab, isDragging, setIsDragging, modelPickerOpen, setModelPickerOpen,
    liveVoiceOpen, setLiveVoiceOpen, gemModalState, setGemModalState, appearance,
  };
}
