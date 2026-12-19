"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/steps", label: "Step by step" },
];

export default function Nav() {
  const path = usePathname().replace(/\/$/, "") || "/";
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${h > 0 ? window.scrollY / h : 0})`;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  return (
    <>
      <div ref={bar} className="progress" style={{ transform: "scaleX(0)" }} />
      <header className="nav">
        <div className="wrap nav-in">
          <Link href="/" className="brand" aria-label="Home">
            <span className="brand-mark">
              34<i>%</i>
            </span>
            <span className="brand-name">Unseen Attacks</span>
          </Link>
          <nav className="nav-links" aria-label="Main">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
}
