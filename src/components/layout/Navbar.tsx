"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, BookOpen, Calendar, Trophy,
  User, LogIn, UserPlus, LogOut, Home,
  ChevronRight, Zap, FlaskConical, Menu, X, BookMarked,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS } from "@/types";

// ── Kodama avatar (same helper as DashboardLayout) ────────────────────────
const KODAMA_SEEDS = ["quantum7","nebula42","phoenix8","dragonX3","cosmos99","aurora11","titanZ5","apexW7","nexus66","cipherK2","prism3X","vortex18","echo777","fluxQ9","nova555","zenithM4","orbitB6","pulseN1","delta404","sigma2025"];
const KODAMA_MOODS = ["happy","cool","cheeky","surprised","sleepy","happy","cool","cheeky","surprised","sleepy","happy","cool","cheeky","surprised","sleepy","happy","cool","cheeky","surprised","sleepy"];
const COLOR_GRADIENTS = ["7C3AED-4C1D95","3B82F6-1E3A8A","06B6D4-164E63","10B981-064E3B","84CC16-365314","F59E0B-78350F","F97316-7C2D12","EF4444-7F1D1D","F43F5E-881337","EC4899-831843","D946EF-701A75","6366F1-312E81","2DD4BF-134E4A","64748B-1E293B","F4C54A-92400E","22D3EE-4F46E5"];
function kodamaUrl(iconId = 0, colorId = 0, size = 36) {
  const seed = KODAMA_SEEDS[iconId % KODAMA_SEEDS.length];
  const mood = KODAMA_MOODS[iconId % KODAMA_MOODS.length];
  const grad = COLOR_GRADIENTS[colorId % COLOR_GRADIENTS.length];
  return `https://api.kodama.sh/kodama?name=${encodeURIComponent(seed)}&size=${size}&shape=circle&mood=${mood}&detailLevel=full&gradients=${grad}&animations=blink`;
}

// ── Nav definitions ───────────────────────────────────────────────────────
const AUTH_DESKTOP = [
  { href: "/dashboard",   label: "Dashboard"   },
  { href: "/tests",       label: "Tests"       },
  { href: "/daily-test",  label: "Daily"       },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/materials",   label: "Materials"   },
  { href: "/info",        label: "Info"        },
  { href: "/syllabus",    label: "Syllabus"    },
];

// Public desktop — NO duplicate Login (it's in right-side buttons).
// "/syllabus" intentionally excluded — that page requires login now.
const PUBLIC_NAV_DESKTOP = [
  { href: "/",           label: "Home"       },
  { href: "/info",       label: "Info"       },
  { href: "/free-tests", label: "Free Tests" },
  { href: "/pricing",    label: "Pricing"    },
];

// Mobile public — 4 items max. "/syllabus" intentionally excluded — that
// page requires login now.
const PUBLIC_NAV_MOBILE = [
  { href: "/",           icon: Home,     label: "Home"   },
  { href: "/info",       icon: BookOpen, label: "Info"   },
  { href: "/free-tests", icon: BookOpen, label: "Tests"  },
  { href: "/login",      icon: LogIn,    label: "Login"  },
  { href: "/register",   icon: UserPlus, label: "Join"   },
];

// Mobile auth — 6 core items (dashboard layout handles the rest via sidebar)
const AUTH_MOBILE = [
  { href: "/dashboard",   icon: LayoutDashboard, label: "Home"     },
  { href: "/tests",       icon: BookOpen,        label: "Tests"    },
  { href: "/daily-test",  icon: Calendar,        label: "Daily"    },
  { href: "/leaderboard", icon: Trophy,          label: "Rank"     },
  { href: "/info",        icon: BookOpen,        label: "Info"     },
  { href: "/syllabus",    icon: BookMarked,      label: "Syllabus" },
  { href: "/profile",     icon: User,            label: "Me"       },
];

// NOTE: "/info" and "/syllabus" are intentionally NOT in DASHBOARD_ROUTES.
// Unlike every other route below, they never render <DashboardLayout> —
// this Navbar (top pill on desktop, bottom island on mobile) is their only
// nav. If they were listed here, this Navbar would hide itself for
// logged-in users on those pages (assuming DashboardLayout's sidebar/dock
// would take over), but since DashboardLayout never mounts there, that
// would leave logged-in users with no nav at all. Keeping them out of this
// list means logged-in users keep seeing this same Navbar (with the right
// item correctly highlighted via isActive) on those pages, exactly like
// they do on any other non-dashboard route.
//   "/syllabus" now requires login (see SyllabusClient's own redirect) —
//   it's just excluded from the *guest* nav lists above (PUBLIC_NAV_*),
//   not from DASHBOARD_ROUTES.
//   "/info" IS listed below (unlike the routes above): it now renders
//   DashboardLayout for logged-in users (sidebar + mobile dock), so this
//   Navbar correctly hides itself for them there. Guests still see this
//   Navbar on /info as normal, since isDashboardPage requires `user` to
//   be set — the page itself stays public/SEO-crawlable either way.
const DASHBOARD_ROUTES = [
  "/dashboard","/tests","/daily-test","/materials","/info",
  "/leaderboard","/challenge","/war-mode","/profile","/pricing","/settings",
  "/performance","/weak-subjects","/ai-doubt","/rank-predict","/fast-revision","/final-battle","/weekly-test","/chat","/syllabus",
];
const HIDDEN_ROUTES = ["/test/"];

export default function Navbar() {
  const { user, userData, effectivePlan, logout, loading } = useAuth();
  const pathname = usePathname();
  const router   = useRouter();
  const [scrolled, setScrolled] = useState(false);

  // Scroll detection for desktop navbar
  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  const isHidden = HIDDEN_ROUTES.some(r => pathname.startsWith(r));
  if (isHidden || loading) return null;

  const isWarMode    = effectivePlan === "pro";
  const isPro        = effectivePlan === "pro";
  const isFree       = effectivePlan === "free" || effectivePlan === "basic";
  const planLabel    = PLAN_LABELS[effectivePlan as keyof typeof PLAN_LABELS] || "Free";
  const iconId       = userData?.profile?.iconId  ?? 0;
  const colorId      = (userData?.profile as any)?.colorId ?? 0;

  const isDashboardPage = !!user && DASHBOARD_ROUTES.some(
    r => pathname === r || (r !== "/dashboard" && pathname.startsWith(r))
  );

  const isActive = (href: string) => {
    if (href === "/" || href === "/dashboard") return pathname === href;
    return pathname.startsWith(href);
  };

  // Theme colors
  const accent = isWarMode ? {
    primary: "rgba(239,68,68,0.6)", secondary: "rgba(249,115,22,0.3)",
    border: "rgba(239,68,68,0.18)", shimmer: "rgba(239,68,68,0.5)",
    pill: "bg-red-900/50 border-red-600/40 text-red-200",
    glow: "shadow-[0_0_32px_rgba(239,68,68,0.3)]",
    icon: "text-red-400",
  } : {
    primary: "rgba(59,130,246,0.5)", secondary: "rgba(6,182,212,0.25)",
    border: "rgba(59,130,246,0.16)", shimmer: "rgba(59,130,246,0.45)",
    pill: "bg-blue-600/20 border-blue-500/30 text-white",
    glow: "shadow-[0_0_32px_rgba(59,130,246,0.25)]",
    icon: "text-blue-400",
  };

  return (
    <>
      {/* ══════════════════════════════════════════════════
          DESKTOP NAVBAR — floating pill, hidden on dashboard
      ══════════════════════════════════════════════════ */}
      {!isDashboardPage && (
        <header className="hidden md:flex justify-center fixed top-0 left-0 right-0 z-50 pt-4 px-6 pointer-events-none">
          <motion.div
            initial={{ y: -32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 30, delay: 0.05 }}
            className="pointer-events-auto w-full max-w-4xl"
          >
            {/* Outer halo */}
            <div
              className="absolute inset-x-16 top-1/2 -translate-y-1/2 h-8 blur-2xl rounded-full opacity-50 pointer-events-none transition-opacity duration-500"
              style={{ background: `linear-gradient(90deg, ${accent.primary}, ${accent.secondary}, ${accent.primary})`, opacity: scrolled ? 0.7 : 0.4 }}
            />

            {/* Shell */}
            <motion.div
              animate={{ backdropFilter: scrolled ? "blur(32px)" : "blur(20px)" }}
              className={`site-nav-shell relative flex items-center gap-2 h-[54px] px-3 rounded-2xl ${accent.glow} transition-all duration-500`}
              style={{
                background: scrolled ? "rgba(4,12,26,0.92)" : "rgba(4,12,26,0.75)",
                border: `1px solid ${accent.border}`,
              }}
            >
              {/* Top shimmer */}
              <div className="absolute top-0 left-10 right-10 h-[1px] rounded-full"
                style={{ background: `linear-gradient(90deg, transparent, ${accent.shimmer}, transparent)` }} />

              {/* Logo */}
              <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2.5 group shrink-0 px-1.5">
                <motion.div
                  whileHover={{ scale: 1.1, rotate: -6 }}
                  transition={{ type: "spring", stiffness: 500, damping: 20 }}
                  className={`nav-logo-mark w-8 h-8 rounded-xl flex items-center justify-center relative overflow-hidden ${
                    isWarMode
                      ? "bg-gradient-to-br from-red-600 to-orange-600 shadow-[0_0_20px_rgba(239,68,68,0.5)]"
                      : "bg-gradient-to-br from-violet-600/30 to-blue-600/20 border border-violet-500/30 shadow-[0_0_16px_rgba(139,92,246,0.3)]"
                  }`}
                >
                  <span className="font-black text-white text-sm tracking-tight relative z-10">jk</span>
                  {/* Shine sweep */}
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                </motion.div>
                <div className="flex flex-col leading-none">
                  <span className="font-black text-white text-[15px] tracking-tight">JustKnown</span>
                  <span className="text-[9px] text-slate-500 font-medium tracking-widest uppercase">ECET 2027</span>
                </div>
              </Link>

              <div className="w-px h-5 bg-white/8 mx-1 shrink-0" />

              {/* Nav links */}
              <nav className="flex items-center gap-0.5 flex-1">
                {(user ? AUTH_DESKTOP : PUBLIC_NAV_DESKTOP).map(item => {
                  const active = isActive(item.href);
                  return (
                    <Link key={item.href} href={item.href}
                      className={`relative px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-colors duration-150 ${
                        active ? "site-nav-active-link text-white" : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {active && (
                        <motion.div layoutId="desktop-active-pill"
                          className={`site-nav-active-pill absolute inset-0 rounded-xl border ${isWarMode ? "site-nav-active-pill-war" : ""} ${accent.pill}`}
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              {/* Right side */}
              {user ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <ThemeToggle />

                  {/* Plan badge */}
                  <span className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    isWarMode ? "bg-red-900/40 border-red-700/40 text-red-300"
                    : isPro    ? "bg-cyan-900/40 border-cyan-700/40 text-cyan-300"
                    : "bg-navy-800 border-navy-700 text-slate-400"
                  }`}>
                    {isWarMode ? "⚔️" : isPro ? "⚡" : "🎓"} {planLabel}
                  </span>

                  {/* Upgrade nudge */}
                  {isFree && (
                    <Link href="/pricing"
                      className="hidden xl:flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-yellow-400 bg-yellow-900/20 border border-yellow-700/25 hover:bg-yellow-900/40 transition-colors"
                    >
                      ✦ Upgrade
                    </Link>
                  )}

                  {/* Kodama avatar */}
                  <motion.button
                    onClick={() => router.push("/profile")}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.93 }}
                    className="rounded-full border-2 border-white/10 hover:border-electric/50 transition-colors overflow-hidden w-9 h-9"
                  >
                    {/* Plain <img>, not next/image: kodama.sh serves animated
                        SVG, and next/image's optimizer 400s on SVGs unless
                        dangerouslyAllowSVG is set (and would rasterize away
                        the blink animation anyway). This matches the pattern
                        the profile page already uses for the same avatar. */}
                    <img
                      src={kodamaUrl(iconId, colorId, 36)}
                      width={36} height={36} alt="avatar"
                      className="rounded-full"
                      loading="lazy"
                    />
                  </motion.button>

                  {/* Logout */}
                  <motion.button
                    onClick={logout}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.93 }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 hover:text-red-400 hover:bg-red-900/15 transition-all"
                    title="Logout"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </motion.button>
                </div>
              ) : (
                /* NOT logged in — Login + Sign Up. NO duplicate Login in nav items */
                <div className="flex items-center gap-2 shrink-0">
                  <ThemeToggle />
                  <Link href="/login"
                    className="px-4 py-2 rounded-xl text-[13px] font-semibold text-slate-400 hover:text-white hover:bg-white/5 transition-all"
                  >
                    Login
                  </Link>
                  <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                    <Link href="/register"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-bold bg-electric text-white hover:bg-electric/90 transition-all shadow-[0_0_20px_rgba(59,130,246,0.4)]"
                    >
                      Start Free <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </motion.div>
                </div>
              )}
            </motion.div>
          </motion.div>
        </header>
      )}

      {!isDashboardPage && (
        <div className="fixed top-4 right-4 z-50 md:hidden">
          <ThemeToggle />
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          MOBILE — Floating island (hidden on dashboard pages)
      ══════════════════════════════════════════════════ */}
      {!isDashboardPage && (
        <nav className="md:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-[380px]">
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 28, delay: 0.15 }}
            className="relative"
          >
            {/* Glow halo */}
            <div className="absolute inset-x-8 bottom-0 h-8 rounded-full blur-xl opacity-60 pointer-events-none"
              style={{ background: `linear-gradient(90deg, ${accent.primary}, ${accent.secondary})` }}
            />

            {/* Island */}
            <div className="site-nav-island relative rounded-[24px] overflow-hidden"
              style={{
                background: "rgba(4,12,26,0.92)",
                backdropFilter: "blur(32px)",
                WebkitBackdropFilter: "blur(32px)",
                border: `1px solid ${accent.border}`,
                boxShadow: "0 12px 40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05)",
              }}
            >
              {/* Top shimmer line */}
              <div className="absolute top-0 left-8 right-8 h-[1px]"
                style={{ background: `linear-gradient(90deg, transparent, ${accent.shimmer}, transparent)` }}
              />

              <div className="flex items-center justify-around px-3 py-3">
                {(user ? AUTH_MOBILE : PUBLIC_NAV_MOBILE).map(item => {
                  const active = isActive(item.href);
                  return (
                    <Link key={item.href} href={item.href}
                      className={`site-nav-mobile-link relative flex flex-col items-center gap-[3px] px-2.5 py-1 rounded-[18px] min-w-[52px] group ${active ? "site-nav-active-link" : ""} ${active && isWarMode ? "site-nav-active-link-war" : ""}`}
                    >
                      <AnimatePresence>
                        {active && (
                          <motion.div
                            layoutId="mob-active"
                            className={`site-nav-active-pill absolute inset-0 rounded-[18px] border ${isWarMode ? "site-nav-active-pill-war" : ""} ${accent.pill}`}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            transition={{ type: "spring", stiffness: 500, damping: 38 }}
                          />
                        )}
                      </AnimatePresence>

                      <motion.div
                        animate={active ? { scale: 1.15, y: -2 } : { scale: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 32 }}
                        className="relative z-10"
                      >
                        <item.icon className={`w-[19px] h-[19px] transition-colors duration-200 ${
                          active ? accent.icon : "text-slate-500 group-hover:text-slate-300"
                        }`} />
                      </motion.div>

                      <span className={`relative z-10 text-[9px] font-bold leading-none tracking-wide transition-colors duration-200 ${
                        active ? "text-white" : "text-slate-600 group-hover:text-slate-400"
                      }`}>
                        {item.label}
                      </span>
                    </Link>
                  );
                })}

                {/* Logout for logged-in mobile */}
                {user && (
                  <button
                    onClick={logout}
                    className="flex flex-col items-center gap-[3px] px-2.5 py-1 rounded-[18px] min-w-[52px] text-slate-600 hover:text-red-400 transition-colors"
                  >
                    <LogOut className="w-[19px] h-[19px]" />
                    <span className="text-[9px] font-bold leading-none tracking-wide">Out</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </nav>
      )}
    </>
  );
}
