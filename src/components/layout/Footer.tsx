"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  BookOpen, Trophy, Calendar, Zap, Shield,
  MessageCircle, Mail, ExternalLink, ChevronRight,
  Brain, Target, Flame,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

// Hide footer on test pages and dashboard pages, plus /syllabus — that page
// now requires login (see SyllabusClient's redirect), so it's never seen by
// a guest and should behave like any other logged-in-only page.
const HIDDEN_ROUTES = ["/test/", "/dashboard", "/tests", "/daily-test", "/materials",
  "/leaderboard", "/challenge", "/war-mode", "/profile", "/pricing", "/settings",
  "/performance", "/weak-subjects", "/ai-doubt", "/rank-predict", "/fast-revision",
  "/final-battle", "/weekly-test", "/chat", "/syllabus",
];

// /info and /info/[slug] are public pages (no DashboardLayout, so they're
// not in HIDDEN_ROUTES above — guests need the footer there like any other
// public page). But once a user is logged in, Info is part of the app,
// same as Dashboard/Tests/etc, so the footer shouldn't follow them there
// either. Checked separately (with auth state) below.
const HIDDEN_WHEN_LOGGED_IN_ROUTES = ["/info"];

const BRANCHES = ["CME", "ECE", "EEE", "MECH", "CIVIL"];

const QUICK_LINKS = [
  { label: "Free Tests", href: "/free-tests" },
  { label: "Pricing", href: "/pricing" },
  { label: "Register", href: "/register" },
  { label: "Login", href: "/login" },
  { label: "Leaderboard", href: "/leaderboard" },
];

const FEATURES = [
  { icon: Calendar, label: "Daily Tests", href: "/free-tests" },
  { icon: Trophy, label: "Leaderboard", href: "/leaderboard" },
  { icon: Zap, label: "Challenge Mode", href: "/challenge" },
  { icon: Brain, label: "AI Doubt Solving", href: "/pricing" },
  { icon: Shield, label: "WAR MODE", href: "/pricing" },
  { icon: Target, label: "Mock Tests", href: "/free-tests" },
];

function YoutubeLogo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
    </svg>
  );
}

function InstagramLogo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="18" x="3" y="3" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Footer() {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  const isHidden =
    HIDDEN_ROUTES.some(r => pathname === r || pathname.startsWith(r)) ||
    (!!user && HIDDEN_WHEN_LOGGED_IN_ROUTES.some(r => pathname === r || pathname.startsWith(r)));
  // While auth is still resolving, hold off rendering the footer on those
  // routes too — otherwise a logged-in user briefly sees it flash in before
  // `user` loads, then have it disappear.
  if (isHidden || (loading && HIDDEN_WHEN_LOGGED_IN_ROUTES.some(r => pathname === r || pathname.startsWith(r)))) return null;

  const year = new Date().getFullYear();

  return (
    <footer className="relative border-t border-navy-800/80 bg-navy-950 overflow-hidden">

      {/* Ambient glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[1px] bg-gradient-to-r from-transparent via-electric/40 to-transparent" />
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-electric/3 rounded-full blur-[80px] pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto px-4 pt-14 pb-24">

        {/* Top section */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">

          {/* Brand column */}
          <div className="lg:col-span-1">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2.5 group mb-4 w-fit">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600/30 to-blue-600/20 border border-violet-500/25 flex items-center justify-center shadow-[0_0_20px_rgba(139,92,246,0.2)] group-hover:shadow-[0_0_30px_rgba(139,92,246,0.35)] transition-all">
                <span className="font-black text-white text-base tracking-tight">jk</span>
              </div>
              <div>
                <div className="font-black text-white text-lg tracking-tight leading-none">JustKnown</div>
                <div className="text-[10px] text-slate-500 font-semibold tracking-widest uppercase leading-tight">ECET 2027</div>
              </div>
            </Link>

            <p className="text-slate-500 text-sm leading-relaxed mb-5">
              Built for AP diploma students by someone who gets it. Branch-specific prep, AI tools, and daily practice.
            </p>

            {/* Social / contact */}
            <div className="flex gap-2">
              {/* <a
                href="https://wa.me/yourwhatsapp"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-900/20 border border-green-700/25 text-green-400 text-xs font-semibold hover:bg-green-900/40 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a> */}
              <div className="flex items-center gap-2">
                <a
                  href="mailto:justforknowingjk@gmail.com"
                  className="footer-social-link flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </a>

                <a
                  href="https://youtube.com/@justknown-2027"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-link flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                >
                  <YoutubeLogo className="w-3.5 h-3.5" />
                  YouTube
                </a>

                <a
                  href="https://www.instagram.com/justknown_2027"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-link flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors"
                >
                  <InstagramLogo className="w-3.5 h-3.5" />
                  Instagram
                </a>
              </div>
            </div>
          </div>

          {/* Quick links */}
          <div>
            <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
              <ChevronRight className="w-4 h-4 text-electric" />
              Quick Links
            </h3>
            <ul className="space-y-2.5">
              {QUICK_LINKS.map(link => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-slate-500 hover:text-electric text-sm transition-colors flex items-center gap-2 group"
                  >
                    <span className="w-1 h-1 rounded-full bg-slate-700 group-hover:bg-electric transition-colors" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Features */}
          <div>
            <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-electric" />
              Features
            </h3>
            <ul className="space-y-2.5">
              {FEATURES.map(f => (
                <li key={f.label}>
                  <a
                    className="text-slate-500 hover:text-electric text-sm transition-colors flex items-center gap-2 group"
                  >
                    <f.icon className="w-3.5 h-3.5 text-slate-600 group-hover:text-electric transition-colors shrink-0" />
                    {f.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Branches + CTA */}
          <div>
            <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-electric" />
              Branches
            </h3>
            <div className="flex flex-wrap gap-1.5 mb-6">
              {BRANCHES.map(b => (
                <div
                  key={b}
                  className="px-2.5 py-1 rounded-lg bg-navy-800 border border-navy-700 text-slate-400 text-xs font-semibold"
                >
                  {b}
                </div>
              ))}
            </div>

            {/* Mini CTA */}
            <div className="glass rounded-2xl p-4 border border-electric/15 bg-gradient-to-br from-electric/5 to-transparent">
              <p className="text-white text-sm font-bold mb-1">Start preparing free</p>
              <p className="text-slate-500 text-xs mb-3">No signup needed for first 10 tests</p>
              <Link
                href="/register"
                className="flex items-center gap-1.5 text-xs font-bold text-electric hover:text-white transition-colors"
              >
                Create account free <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-3 gap-3 mb-10">
          {[
            { value: "1,200+", label: "Students", color: "text-electric" },
            { value: "1,500+", label: "Tests Taken", color: "text-green-400" },
            { value: "5", label: "Branches", color: "text-yellow-400" },
          ].map(s => (
            <div key={s.label} className="glass rounded-2xl p-3 text-center border border-navy-700/50">
              <div className={`font-black text-xl ${s.color}`}>{s.value}</div>
              <div className="text-slate-600 text-xs mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div className="h-px bg-gradient-to-r from-transparent via-navy-700 to-transparent mb-6" />

        {/* Bottom row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-slate-600 text-xs">
            <span>© {year} Just For Knowing. All rights reserved.</span>
            <span className="hidden sm:block w-1 h-1 rounded-full bg-slate-700" />
            <span className="flex items-center gap-1">
              <Flame className="w-3 h-3 text-orange-400" />
              Built for AP ECET diploma students
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600">
            <Link href="/privacy" className="hover:text-slate-400 transition-colors">Privacy</Link>
            <Link href="/terms" className="hover:text-slate-400 transition-colors">Terms</Link>
            <a
              href="https://justknown.vercel.app"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 hover:text-electric transition-colors"
            >
              justknown.vercel.app <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
}
