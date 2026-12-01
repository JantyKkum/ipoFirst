"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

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
    { href: "/", label: "新股雷达", shortLabel: "雷达", active: pathname === "/" },
    {
      href: "/ipo",
      label: "个股决策台",
      shortLabel: "决策台",
      active: pathname.startsWith("/ipo"),
    },
    {
      href: "/methodology",
      label: "量化标准与复盘",
      shortLabel: "标准复盘",
      active: pathname.startsWith("/methodology"),
    },
    {
      href: "/admin",
      label: "数据工作台",
      shortLabel: "工作台",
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
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Brand Wordmark */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
          <div
            className="w-8 h-8 rounded flex items-center justify-center font-serif-display font-bold text-sm tracking-tight transition-colors"
            style={{
              backgroundColor: "var(--primary)",
              color: "var(--primary-fg)",
            }}
          >
            iF
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className="font-serif-display font-bold text-[17px] tracking-tight"
              style={{ color: "var(--fg)" }}
            >
              ipoFirst
            </span>
            <span
              className="hidden md:inline-block h-3.5 w-px"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
            <span
              className="hidden md:inline-block text-xs tracking-wide"
              style={{ color: "var(--muted)" }}
            >
              港股新股独立研究台
            </span>
          </div>
        </Link>

        {/* Desktop Underline Navigation */}
        <nav className="hidden sm:flex items-center gap-2 h-full">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative h-full px-3.5 inline-flex items-center text-[13px] whitespace-nowrap transition-colors"
              style={{
                color: item.active ? "var(--fg)" : "var(--muted)",
                fontWeight: item.active ? 600 : 500,
              }}
            >
              <span>{item.label}</span>
              {item.active && (
                <span
                  className="absolute bottom-0 left-2 right-2 h-[2px]"
                  style={{ backgroundColor: "var(--primary)" }}
                />
              )}
            </Link>
          ))}
        </nav>

        {/* Quiet Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-mono-num px-2 py-1 rounded border"
            style={{
              borderColor: "var(--border)",
              color: "var(--muted)",
              backgroundColor: "var(--subtle)",
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: "var(--success)" }}
            />
            HKEX 实盘源
          </span>
          <button
            onClick={toggleTheme}
            title={dark ? "切换至日间纸张模式" : "切换至深海夜间模式"}
            aria-label="切换明暗主题"
            className="w-8 h-8 rounded border flex items-center justify-center cursor-pointer transition-colors hover:opacity-80"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--fg-secondary)",
            }}
          >
            {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Mobile Clean 4-Column Navigation Bar (zero horizontal scrollbar) */}
      <nav
        className="sm:hidden grid grid-cols-4 border-t"
        style={{ borderColor: "var(--border)" }}
      >
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="relative py-2.5 text-center text-xs transition-colors"
            style={{
              color: item.active ? "var(--primary)" : "var(--muted)",
              fontWeight: item.active ? 600 : 500,
            }}
          >
            <span>{item.shortLabel}</span>
            {item.active && (
              <span
                className="absolute bottom-0 left-3 right-3 h-[2px]"
                style={{ backgroundColor: "var(--primary)" }}
              />
            )}
          </Link>
        ))}
      </nav>
    </header>
  );
}
