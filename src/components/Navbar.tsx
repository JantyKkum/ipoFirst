"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Compass,
  Moon,
  Settings2,
  ShieldCheck,
  Sun,
} from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("ipofirst-theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
  }

  const navItems = [
    { href: "/", label: "新股雷达", icon: Compass, active: pathname === "/" },
    {
      href: "/ipo/02688",
      label: "个股决策台",
      icon: BarChart3,
      active: pathname.startsWith("/ipo/"),
    },
    {
      href: "/methodology",
      label: "AI标准与回测",
      icon: ShieldCheck,
      active: pathname.startsWith("/methodology"),
    },
    {
      href: "/admin",
      label: "数据与AI工作台",
      icon: Settings2,
      active: pathname.startsWith("/admin"),
    },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--sidebar) 92%, transparent)",
        borderColor: "var(--border)",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm"
            style={{
              backgroundColor: "var(--primary)",
              color: "var(--primary-fg)",
            }}
          >
            iF
          </div>
          <div className="leading-tight">
            <div className="font-bold text-sm tracking-tight flex items-center gap-1.5">
              <span>ipoFirst</span>
              <span className="text-xs px-1.5 py-0.5 rounded border tone-primary font-medium hidden sm:inline">
                HKEX
              </span>
            </div>
            <div
              className="text-xs hidden md:block"
              style={{ color: "var(--muted)" }}
            >
              港股打新多维观点与量化决策台
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition border ${
                  item.active
                    ? "border-transparent"
                    : "border-transparent hover:opacity-85"
                }`}
                style={
                  item.active
                    ? {
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-fg)",
                      }
                    : { color: "var(--muted)" }
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggleTheme}
            title="切换浅色/深色主题"
            className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition hover:opacity-80"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--fg)",
            }}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
