"use client";

import { Moon, Sun } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private mode: the choice just won't persist.
    }
  }
  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark theme" className={buttonClass({ variant: "ghost", size: "icon" })}>
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </button>
  );
}
