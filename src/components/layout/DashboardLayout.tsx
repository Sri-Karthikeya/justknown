"use client";
import { useEffect, useLayoutEffect, useState, useMemo, useRef, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, BookOpen, Calendar, FileText,
  Trophy, User, Swords, LogOut, ChevronRight,
  Shield, Zap, Brain, Target, Flame, TrendingUp,
  BarChart3, Clock, Lock, Star, Crown, MessageCircleMore,
  Info, BookMarked,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ThemeToggle from "@/components/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { PLAN_LABELS } from "@/types";
import BranchSelectModal from "@/components/auth/BranchSelectModal";
import { onValue, ref } from "firebase/database";
import { db } from "@/lib/firebase";
import { supportChatMetaPath } from "@/lib/support-chat";

// ── Kodama avatar URL builder ─────────────────────────────────────────────
const KODAMA_SEEDS = [
  "quantum7", "nebula42", "phoenix8", "dragonX3", "cosmos99",
  "aurora11", "titanZ5", "apexW7", "nexus66", "cipherK2",
  "prism3X", "vortex18", "echo777", "fluxQ9", "nova555",
  "zenithM4", "orbitB6", "pulseN1", "delta404", "sigma2025",
];
const KODAMA_MOODS = [
  "happy", "cool", "cheeky", "surprised", "sleepy",
  "happy", "cool", "cheeky", "surprised", "sleepy",
  "happy", "cool", "cheeky", "surprised", "sleepy",
  "happy", "cool", "cheeky", "surprised", "sleepy",
];
const COLOR_GRADIENTS = [
  "7C3AED-4C1D95", "3B82F6-1E3A8A", "06B6D4-164E63", "10B981-064E3B",
  "84CC16-365314", "F59E0B-78350F", "F97316-7C2D12", "EF4444-7F1D1D",
  "F43F5E-881337", "EC4899-831843", "D946EF-701A75", "6366F1-312E81",
  "2DD4BF-134E4A", "64748B-1E293B", "F4C54A-92400E", "22D3EE-4F46E5",
];

function kodamaUrl(iconId = 0, colorId = 0, size = 40) {
  const seed = KODAMA_SEEDS[iconId % KODAMA_SEEDS.length];
  const mood = KODAMA_MOODS[iconId % KODAMA_MOODS.length];
  const grad = COLOR_GRADIENTS[colorId % COLOR_GRADIENTS.length];
  return `https://api.kodama.sh/kodama?name=${encodeURIComponent(seed)}&size=${size}&shape=circle&mood=${mood}&detailLevel=full&gradients=${grad}&animations=blink`;
}

// ── Nav items & types ─────────────────────────────────────────────────────
interface NavItem {
  href: string;
  icon: any;
  label: string;
  section: "core" | "study" | "compete" | "ai" | "support" | "warmode";
  accessPlans: string[];
  badge?: string;
}

const ALL_PLANS = ["free", "basic", "plus", "pro"];
const PRO_PLANS = ["pro"];
const LATE_PLANS = ["pro"];
const BATTLE_PLANS = ["pro"];
const CHALLENGE_PLANS = ["plus", "pro"];
const WEEKLY_PLANS = ["plus", "pro"];

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard",    icon: LayoutDashboard, label: "Dashboard",   section: "core",    accessPlans: [] },
  { href: "/tests",        icon: BookOpen,        label: "Tests",       section: "core",    accessPlans: [] },
  { href: "/daily-test",   icon: Calendar,        label: "Daily Test",  section: "core",    accessPlans: [] },
  { href: "/materials",    icon: FileText,        label: "Materials",   section: "core",    accessPlans: [] },
  { href: "/leaderboard",  icon: Trophy,          label: "Leaderboard", section: "compete", accessPlans: [] },
  { href: "/info",         icon: Info,            label: "Info",        section: "core",    accessPlans: [] },
  { href: "/syllabus",     icon: BookMarked,      label: "Syllabus",    section: "core",    accessPlans: [] },
  { href: "/weekly-test",  icon: Clock,           label: "Weekly Test", section: "study",   accessPlans: WEEKLY_PLANS },
  { href: "/fast-revision",icon: Zap,             label: "Fast Revision",section:"study",   accessPlans: LATE_PLANS },
  { href: "/final-battle", icon: Flame,           label: "Final Battle",section: "study",   accessPlans: BATTLE_PLANS, badge: "🔥" },
  { href: "/challenge",    icon: Swords,          label: "Challenge",   section: "compete", accessPlans: CHALLENGE_PLANS },
  { href: "/performance",  icon: BarChart3,       label: "Analytics",   section: "ai",      accessPlans: PRO_PLANS },
  { href: "/weak-subjects",icon: Target,          label: "Weak Subjects",section:"ai",      accessPlans: PRO_PLANS },
  { href: "/ai-doubt",     icon: Brain,           label: "AI Doubt",    section: "ai",      accessPlans: PRO_PLANS },
  { href: "/rank-predict", icon: TrendingUp,      label: "Rank Predict",section: "ai",      accessPlans: PRO_PLANS },
  { href: "/chat",         icon: MessageCircleMore,label:"Support Chat",section: "support", accessPlans: [] },
  { href: "/war-mode",     icon: Shield,          label: "WAR MODE",    section: "warmode", accessPlans: ["pro"], badge: "⚔️" },
];

const PLUS_NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", icon: LayoutDashboard, label: "Dashboard", section: "core", accessPlans: [] },
  { href: "/learning-paths", icon: BookMarked, label: "Learning Paths", section: "study", accessPlans: [] },
  { href: "/tests", icon: BookOpen, label: "Tests", section: "core", accessPlans: [] },
  { href: "/pyqs", icon: FileText, label: "PYQs", section: "study", accessPlans: [] },
  { href: "/materials", icon: FileText, label: "Notes", section: "core", accessPlans: [] },
  { href: "/info", icon: Info, label: "Info", section: "core", accessPlans: [] },
  { href: "/syllabus", icon: BookMarked, label: "Syllabus", section: "core", accessPlans: [] },
  { href: "/profile", icon: User, label: "Profile", section: "core", accessPlans: [] },
  { href: "/pricing", icon: Star, label: "Pricing", section: "core", accessPlans: [] },
  { href: "/chat", icon: MessageCircleMore, label: "Support Chat", section: "support", accessPlans: [] },
];

const BUILT_ROUTES = new Set([
  "/dashboard", "/learning-paths", "/tests", "/pyqs", "/materials", "/info",
  "/syllabus", "/profile", "/pricing", "/chat", "/daily-test", "/leaderboard",
  "/challenge", "/war-mode",
]);

const SECTION_LABELS: Record<string, string> = {
  core: "Core", study: "Study Tools", compete: "Compete",
  ai: "Smart Features", support: "Support", warmode: "War Mode",
};

const PLAN_CONFIG: Record<string, { color: string; bg: string; border: string; icon: any; glow: string }> = {
  "pro":   { color: "text-violet-300", bg: "bg-violet-900/50", border: "border-violet-700/50", icon: Crown,  glow: "shadow-[0_0_16px_rgba(139,92,246,0.2)]" },
  "plus":  { color: "text-blue-300",   bg: "bg-blue-900/50",   border: "border-blue-700/50",   icon: Star,   glow: "shadow-[0_0_16px_rgba(59,130,246,0.2)]" },
  "basic": { color: "text-slate-300",  bg: "bg-navy-700",      border: "border-navy-600",      icon: Target, glow: "" },
  "free":  { color: "text-slate-300",  bg: "bg-navy-700",      border: "border-navy-600",      icon: Target, glow: "" },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, userData, loading, logout, effectivePlan, storedPlanType, platformConfig } = useAuth();
  const router   = useRouter();
  const pathname = usePathname();
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Test-taking pages have their own fixed Prev/Next bar at the very bottom
  // of the screen on mobile. The floating dock nav used to render on top of
  // it (both are `fixed` near the bottom edge), covering the Prev/Next
  // buttons. The dock nav isn't useful mid-test anyway, so it's hidden for
  // the whole /test/:id route rather than trying to time-share the same
  // screen real estate.
  const hideMobileDockNav = /^\/test\/[^/]+/.test(pathname || "");

  // The material PDF reader (/materials/material/:id) renders its own
  // full-screen mobile layout with a floating glass toolbar that already
  // includes a theme toggle — the global fixed one would sit right on
  // top of it in the same corner, so it's suppressed for that route only.
  const hideMobileThemeToggle = /^\/materials\/material\//.test(pathname || "");

  // ── Mobile nav refs & state ───────────────────────────────────────────
  const mobileNavRef = useRef<HTMLDivElement>(null);
  const [showScrollArrow, setShowScrollArrow] = useState(true);
  const [navDotIdx, setNavDotIdx] = useState(0);

  // DashboardLayout is included by individual pages, so the dock component
  // remounts on navigation. Restore its horizontal position before paint.
  useLayoutEffect(() => {
    const nav = mobileNavRef.current;
    if (!nav) return;
    const savedScrollLeft = Number(sessionStorage.getItem("jk_mobile_nav_scroll") || 0);
    nav.scrollLeft = Number.isFinite(savedScrollLeft) ? savedScrollLeft : 0;
  }, []);

  // Scroll hint animation — once per session
  useEffect(() => {
    const nav = mobileNavRef.current;
    if (!nav) return;
    if (nav.scrollWidth <= nav.clientWidth) {
      // Nav doesn't overflow — no need for any scroll hints
      setShowScrollArrow(false);
      return;
    }

    // Dot + arrow scroll listener
    const handleScroll = () => {
      const max = nav.scrollWidth - nav.clientWidth;
      const pct = max > 0 ? nav.scrollLeft / max : 0;
      sessionStorage.setItem("jk_mobile_nav_scroll", String(nav.scrollLeft));
      // Hide arrow once user has scrolled at least a little
      if (nav.scrollLeft > 10) setShowScrollArrow(false);
      // Update dot index across 3 segments
      setNavDotIdx(pct < 0.33 ? 0 : pct < 0.66 ? 1 : 2);
    };
    nav.addEventListener("scroll", handleScroll, { passive: true });

    // Peek animation — only once per session
    if (!sessionStorage.getItem("jk_nav_hinted")) {
      const activeItem = nav.querySelector<HTMLElement>('[data-active="true"]');
      const navRect = nav.getBoundingClientRect();
      const activeItemRect = activeItem?.getBoundingClientRect();
      const activeItemVisible = activeItemRect &&
        activeItemRect.left >= navRect.left && activeItemRect.right <= navRect.right;
      // Don't let the first-use nudge pull a deep-linked active item back out
      // of view before the route-based auto-scroll gets a chance to run.
      if (!activeItemVisible) return () => nav.removeEventListener("scroll", handleScroll);

      const timer = setTimeout(() => {
        nav.scrollTo({ left: 52, behavior: "smooth" });
        setTimeout(() => nav.scrollTo({ left: 0, behavior: "smooth" }), 700);
        sessionStorage.setItem("jk_nav_hinted", "1");
      }, 2000);
      return () => {
        clearTimeout(timer);
        nav.removeEventListener("scroll", handleScroll);
      };
    }

    return () => {
      sessionStorage.setItem("jk_mobile_nav_scroll", String(nav.scrollLeft));
      nav.removeEventListener("scroll", handleScroll);
    };
  }, [pathname]);

  // Keep the current route's item visible after navigation, even when it lives
  // farther along the horizontally scrollable mobile dock.
  useEffect(() => {
    const nav = mobileNavRef.current;
    if (!nav) return;

    const frame = requestAnimationFrame(() => {
      const activeItem = nav.querySelector<HTMLElement>('[data-active="true"]');
      if (!activeItem) return;

      const navRect = nav.getBoundingClientRect();
      const activeItemRect = activeItem.getBoundingClientRect();
      const isVisible = activeItemRect.left >= navRect.left && activeItemRect.right <= navRect.right;
      if (isVisible) return;

      const itemLeft = activeItemRect.left - navRect.left + nav.scrollLeft;
      const targetLeft = itemLeft - (nav.clientWidth - activeItemRect.width) / 2;
      const maxLeft = nav.scrollWidth - nav.clientWidth;
      nav.scrollTo({
        left: Math.max(0, Math.min(targetLeft, maxLeft)),
        behavior: "smooth",
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    if (!loading && !user) router.push("/login");
    if (!loading && user && userData && !userData.profile?.branch) setShowBranchModal(true);
  }, [user, userData, loading, router]);

  // Keep the navigation indicator in sync with admin messages everywhere in
  // the authenticated app. The chat page itself clears this count when opened.
  useEffect(() => {
    if (!user?.uid) {
      setUnreadChatCount(0);
      return;
    }
    return onValue(ref(db, supportChatMetaPath(user.uid)), (snapshot) => {
      setUnreadChatCount(snapshot.val()?.unreadForUser || 0);
    });
  }, [user?.uid]);

  const canAccess = (item: NavItem) =>
    BUILT_ROUTES.has(item.href) && (item.accessPlans.length === 0 || item.accessPlans.includes(effectivePlan));

  const plusNavEnabled = effectivePlan === "plus" && platformConfig?.features?.learning_paths === true;

  const accessibleItems = useMemo(
    () => NAV_ITEMS.filter(canAccess),
    [effectivePlan]
  );

  const primaryNavItems = useMemo(
    () => ["/dashboard", "/chat"]
      .map(href => accessibleItems.find(item => item.href === href))
      .filter((item): item is NavItem => Boolean(item)),
    [accessibleItems]
  );

  const secondaryAccessibleItems = useMemo(
    () => accessibleItems.filter(item => !["/dashboard", "/chat"].includes(item.href)),
    [accessibleItems]
  );

  const lockedItems = useMemo(
    () => NAV_ITEMS.filter(item =>
      !canAccess(item) &&
      item.accessPlans.length > 0 &&
      item.section !== "warmode"
    ),
    [effectivePlan]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-electric/30 border-t-electric rounded-full animate-spin" />
          <p className="text-slate-500 text-sm">Loading JustKnown...</p>
        </div>
      </div>
    );
  }

  const pc = PLAN_CONFIG[effectivePlan] ?? PLAN_CONFIG["free"];
  const PlanIcon = pc.icon;
  const planLabel    = PLAN_LABELS[effectivePlan as keyof typeof PLAN_LABELS] || "Free";
  const isWarMode    = effectivePlan === "pro";
  const isPlanPending = storedPlanType !== effectivePlan;
  const isFreeOrPlus = effectivePlan === "free" || effectivePlan === "basic" || effectivePlan === "plus";
  const iconId  = userData?.profile?.iconId ?? 0;
  const colorId = (userData?.profile as any)?.colorId ?? 0;

  const isActive = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

  const sections = ["core", "study", "compete", "ai", "support", "warmode"] as const;

  function renderNavItem(item: NavItem, locked = false) {
    const active = isActive(item.href);
    const base = `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group relative`;
    if (locked) {
      return (
        <Link key={item.href} href="/pricing"
          className={`${base} text-slate-600 hover:text-slate-400 hover:bg-navy-800/50`}>
          <item.icon className="w-4 h-4 flex-shrink-0 opacity-40" />
          <span className="opacity-40">{item.label}</span>
          <Lock className="w-3 h-3 ml-auto opacity-40" />
        </Link>
      );
    }
    return (
      <Link key={item.href} href={item.href}
        className={`${base} ${active
          ? "bg-electric/15 text-white border border-electric/20"
          : "text-slate-400 hover:text-white hover:bg-navy-800"}`}>
        <item.icon className={`w-4 h-4 flex-shrink-0 ${active ? "text-electric" : ""}`} />
        <span>{item.label}</span>
        {item.href === "/chat" && unreadChatCount > 0 && (
          <span className="ml-auto min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadChatCount > 99 ? "99+" : unreadChatCount}
          </span>
        )}
        {item.badge && <span className="ml-auto text-xs">{item.badge}</span>}
        {item.href === "/war-mode" && (
          <span className="ml-auto text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded font-bold">LIVE</span>
        )}
      </Link>
    );
  }

  const mobileNavItems = [
    ...(plusNavEnabled
      ? PLUS_NAV_ITEMS.filter((item) => BUILT_ROUTES.has(item.href))
      : [
          ...primaryNavItems,
          ...secondaryAccessibleItems,
          { href: "/profile", icon: User, label: "Profile", section: "core" as const, accessPlans: [] },
        ]),
  ].filter((item, idx, arr) => arr.findIndex(i => i.href === item.href) === idx);

  // ── Theme-aware colour tokens (inline styles, not Tailwind classes)
  // These use CSS variables so they automatically flip when html.light is set.
  // Dark default  → blue accent on near-black surface
  // Light override → same blue accent on white surface (your CSS vars handle text/bg)
  // Active dot: uses --jk-dot-active token.
  // Dark default = blue-500, light = remapped to --light-electric by globals.css
  const dotActiveStyle: React.CSSProperties = isWarMode
    ? { backgroundColor: "#ef4444" }
    : { backgroundColor: "var(--jk-dot-active, #3b82f6)" };

  // Dark: white at 15% opacity. Light mode sets --jk-dot-inactive via globals.css (see below).
  const dotInactiveStyle: React.CSSProperties = {
    backgroundColor: "var(--jk-dot-inactive, rgba(255,255,255,0.15))",
  };

  // Arrow badge — border + bg + icon tinted to accent colour
  const arrowStyle: React.CSSProperties = isWarMode
    ? {
        backgroundColor: "rgba(239,68,68,0.18)",
        border: "1px solid rgba(239,68,68,0.35)",
        color: "#f87171",
      }
    : {
        backgroundColor: "rgba(var(--jk-arrow-rgb, 37,99,235), 0.12)",
        border: "1px solid rgba(var(--jk-arrow-rgb, 37,99,235), 0.30)",
        color: "var(--light-electric, #60a5fa)",
      };

  // Active pill inside the scrollable row
  const activePillStyle: React.CSSProperties = isWarMode
    ? {
        backgroundColor: "rgba(239,68,68,0.18)",
        border: "1px solid rgba(239,68,68,0.35)",
      }
    : {
        backgroundColor: "rgba(var(--jk-arrow-rgb, 37,99,235), 0.10)",
        border: "1px solid rgba(var(--jk-arrow-rgb, 37,99,235), 0.22)",
      };

  // Active icon colour
  const activeIconColor = isWarMode
    ? "text-red-400"
    : "text-blue-400"; // your CSS already remaps text-blue-400 to #1D4ED8 in light mode ✅

  return (
    <div className="min-h-screen bg-navy-950 bg-grid">

      {isWarMode && (
        <div className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-orange-500 to-red-600 z-50" />
      )}

      {/* ── DESKTOP SIDEBAR ──────────────────────────────────────── */}
      <aside data-lenis-prevent
        className="hidden lg:flex flex-col fixed left-0 top-0 bottom-0 w-64 glass border-r border-white/5 z-40">

        <div className="flex-shrink-0 p-5 border-b border-navy-800">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWarMode ? "bg-red-600/20 border border-red-600/40" : "bg-violet-500/10 border border-violet-500/20"}`}>
              <span className="font-bold text-violet-400 text-sm">jk</span>
            </div>
            <div>
              <span className="font-bold text-white text-base tracking-tight">JustKnown</span>
              <p className="text-slate-600 text-[10px]">ECET 2027 Platform</p>
            </div>
          </Link>
        </div>

        <div className={`flex-shrink-0 mx-3 mt-3 p-3 rounded-2xl border ${pc.border} ${pc.glow} bg-navy-800/50`}>
          <div className="flex items-center gap-3">
            {/* Plain <img>, not next/image: kodama.sh serves animated SVG,
                and next/image's optimizer 400s on SVGs unless
                dangerouslyAllowSVG is set (and would rasterize away the
                blink animation anyway). This is why the sidebar avatar
                wasn't rendering — matches the working pattern already
                used on the profile page for the same avatar. */}
            <img src={kodamaUrl(iconId, colorId, 40)} width={40} height={40} alt="avatar"
              loading="lazy"
              className="rounded-full flex-shrink-0 border border-white/10" />
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm truncate">
                {userData?.profile?.name || "Student"}
              </p>
              <p className="text-slate-500 text-xs truncate">
                {userData?.profile?.branch || "No branch"}
              </p>
            </div>
          </div>
          <div className={`mt-2.5 w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border ${pc.bg} ${pc.color} ${pc.border}`}>
            <PlanIcon className="w-3 h-3" />
            <span>{planLabel}</span>
            {isWarMode && <span className="ml-auto text-[10px] bg-red-600 text-white px-1.5 py-0.5 rounded">ACTIVE</span>}
          </div>
          {isPlanPending && (
            <div className="mt-2 px-2.5 py-2 rounded-xl bg-amber-900/20 border border-amber-700/25 flex items-start gap-2">
              <span className="text-amber-400 text-xs mt-0.5">🕐</span>
              <div>
                <p className="text-amber-300 text-[11px] font-bold leading-tight">
                  {PLAN_LABELS[storedPlanType as keyof typeof PLAN_LABELS]} pending
                </p>
                <p className="text-amber-700 text-[10px] mt-0.5 leading-tight">
                  Will activate automatically once admin enables the plan.
                </p>
              </div>
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-5 min-h-0 scrollbar-thin scrollbar-thumb-navy-700 scrollbar-track-transparent">
          {plusNavEnabled ? (
            <div className="space-y-0.5">
              {PLUS_NAV_ITEMS.filter((item) => BUILT_ROUTES.has(item.href)).map((item) => renderNavItem(item))}
            </div>
          ) : (
            <>
              <div className="space-y-0.5">
                {primaryNavItems.map(item => renderNavItem(item))}
              </div>

              {sections.map(section => {
                const sectionAccessible = secondaryAccessibleItems.filter(i => i.section === section);
                const sectionLocked     = lockedItems.filter(i => i.section === section);
                if (sectionAccessible.length === 0 && sectionLocked.length === 0) return null;
                return (
                  <div key={section}>
                    <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-1.5">
                      {SECTION_LABELS[section]}
                    </p>
                    <div className="space-y-0.5">
                      {sectionAccessible.map(item => renderNavItem(item))}
                      {sectionLocked.map(item => renderNavItem(item, true))}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {plusNavEnabled ? (
            <div className="px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 flex items-center justify-between">
              <span>Theme</span><ThemeToggle />
            </div>
          ) : (
            <div>
              <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-1.5">Account</p>
              <div className="space-y-0.5">
                <Link href="/profile"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive("/profile") ? "bg-electric/15 text-white border border-electric/20" : "text-slate-400 hover:text-white hover:bg-navy-800"}`}>
                  <User className={`w-4 h-4 ${isActive("/profile") ? "text-electric" : ""}`} />
                  Profile
                </Link>
                <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400">
                  <span>Theme</span>
                  <ThemeToggle />
                </div>
                {isFreeOrPlus && (
                  <Link href="/pricing"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-yellow-400 hover:bg-yellow-900/20 transition-colors">
                    <Star className="w-4 h-4" />
                    <span>Upgrade Plan</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-auto" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </nav>

        <div className="flex-shrink-0 p-3 border-t border-navy-800">
          <button onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-slate-500 hover:text-red-400 hover:bg-red-900/10 transition-colors">
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {!hideMobileThemeToggle && (
        <div className="fixed top-4 right-4 z-50 lg:hidden">
          <ThemeToggle />
        </div>
      )}

      {/* ── MAIN CONTENT ─────────────────────────────────────────── */}
      <main className="lg:ml-64 min-h-screen pb-24 lg:pb-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            className="p-4 lg:p-6 xl:p-8 max-w-7xl mx-auto"
          >
            {isPlanPending && (
              <div className="mb-4 flex items-center gap-3 px-4 py-3 rounded-xl bg-amber-900/15 border border-amber-700/25">
                <span className="text-lg">🕐</span>
                <div>
                  <p className="text-amber-300 text-sm font-bold">
                    {PLAN_LABELS[storedPlanType as keyof typeof PLAN_LABELS]} — Waiting for Admin
                  </p>
                  <p className="text-amber-700 text-xs mt-0.5">
                    Your plan is saved and will activate automatically the moment admin enables it. No action needed.
                  </p>
                </div>
              </div>
            )}
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* ── MOBILE BOTTOM NAV ────────────────────────────────────── */}
      {!hideMobileDockNav && (
      <div className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-[440px]">
        <motion.div
          animate={{ y: 0, opacity: 1 }}
          initial={false}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          className="relative"
        >
          {/* Glow halo */}
          <div
            className="absolute inset-x-8 bottom-0 h-6 rounded-full blur-xl opacity-60 pointer-events-none"
            style={{
              background: isWarMode
                ? "linear-gradient(90deg,rgba(239,68,68,0.5),rgba(249,115,22,0.3))"
                : "linear-gradient(90deg,rgba(59,130,246,0.5),rgba(6,182,212,0.3))"
            }}
          />

          {/* Island shell */}
          <div
            className="relative rounded-[22px] overflow-hidden"
            style={{
              // Dark: deep navy glass. Light: overridden by html.light [style*="rgba(4,12,26"] → var(--light-nav-bg)
              background: "rgba(4,12,26,0.88)",
              backdropFilter: "blur(30px)",
              WebkitBackdropFilter: "blur(30px)",
              border: isWarMode
                ? "1px solid rgba(239,68,68,0.14)"
                : "1px solid rgba(255,255,255,0.09)",
              boxShadow: "0 8px 32px rgba(0,0,0,0.55), 0 2px 0 inset rgba(255,255,255,0.04)",
              // Accent RGB token: dark = sky blue, light CSS overrides --light-electric so
              // we expose a raw RGB for rgba() usage in arrow + dots
              ["--jk-arrow-rgb" as any]: isWarMode ? "239,68,68" : "59,130,246",
            }}
          >
            {/* Top shimmer */}
            <div
              className="absolute top-0 left-6 right-6 h-[1px]"
              style={{
                background: isWarMode
                  ? "linear-gradient(90deg,transparent,rgba(239,68,68,0.4),transparent)"
                  : "linear-gradient(90deg,transparent,rgba(59,130,246,0.35),transparent)"
              }}
            />

            {/* ── LEFT fade edge ── */}
            <div
              className="dashboard-mobile-nav-edge pointer-events-none absolute left-0 top-0 bottom-0 w-8 z-10"
              style={{ background: "linear-gradient(to right, rgba(var(--jk-edge-rgb), 0.9), transparent)" }}
            />

            {/* ── RIGHT fade edge ── */}
            <div
              className="dashboard-mobile-nav-edge pointer-events-none absolute right-0 top-0 z-10"
              // Only cover the scrollable row, not the dots row below
              style={{
                bottom: "18px", // leave room for the dots row
                width: "2rem",
                background: "linear-gradient(to left, rgba(var(--jk-edge-rgb), 0.9), transparent)"
              }}
            />

            {/* ── SCROLL ARROW HINT ── */}
            {showScrollArrow && (
              <div
                className="pointer-events-none absolute right-2 z-20 w-5 h-5 rounded-full flex items-center justify-center transition-opacity duration-300"
                // Vertically centre within the nav row (~42px tall), above the dots row
                style={{ top: "50%", transform: "translateY(calc(-50% - 9px))", ...arrowStyle }}
                aria-hidden="true"
              >
                <ChevronRight className="w-3 h-3" style={{ color: "inherit" }} />
              </div>
            )}

            {/* Scrollable row */}
            <div
              ref={mobileNavRef}
              className="flex items-center gap-0.5 overflow-x-auto no-scrollbar px-4 py-2.5 snap-x snap-mandatory"
            >
              {mobileNavItems.map(item => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-active={active ? "true" : undefined}
                    className="relative flex-shrink-0 flex flex-col items-center gap-[3px] px-3 py-[5px] rounded-[16px] min-w-[54px] snap-center"
                  >
                    {active && (
                      <motion.div
                        layoutId="dash-mobile-pill"
                        className="absolute inset-0 rounded-[16px]"
                        style={activePillStyle}
                        transition={{ type: "spring", stiffness: 480, damping: 38 }}
                      />
                    )}
                    <motion.div
                      animate={active ? { scale: 1.1, y: -1 } : { scale: 1, y: 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 32 }}
                    >
                      <item.icon className={`relative w-[18px] h-[18px] ${active
                        ? activeIconColor
                        : "text-slate-500"}`} />
                      {item.href === "/chat" && unreadChatCount > 0 && (
                        <span className="absolute -right-2 -top-2 min-w-4 h-4 px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center border border-navy-950">
                          {unreadChatCount > 99 ? "99+" : unreadChatCount}
                        </span>
                      )}
                    </motion.div>
                    <span
                      className={`relative text-[9px] font-semibold leading-none tracking-wide whitespace-nowrap ${
                        active ? "" : "text-slate-600"}`}
                      style={active ? { color: "var(--jk-nav-active-label, #ffffff)" } : undefined}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}

              {/* Logout */}
              <button
                onClick={logout}
                className="flex-shrink-0 flex flex-col items-center gap-[3px] px-3 py-[5px] rounded-[16px] min-w-[54px] snap-center text-slate-600 hover:text-red-400 transition-colors"
              >
                <LogOut className="w-[18px] h-[18px]" />
                <span className="text-[9px] font-semibold leading-none">Out</span>
              </button>
            </div>

            {/* ── DOT INDICATOR ── */}
            <div className="flex justify-center items-center gap-1 pb-2 pt-0">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="h-[3px] rounded-full transition-all duration-[250ms]"
                  style={i === navDotIdx
                    ? { width: "14px", ...dotActiveStyle }
                    : { width: "6px",  ...dotInactiveStyle }
                  }
                />
              ))}
            </div>
          </div>
        </motion.div>
      </div>
      )}

      {showBranchModal && (
        <BranchSelectModal onComplete={() => setShowBranchModal(false)} />
      )}
    </div>
  );
}
