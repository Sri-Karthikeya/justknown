

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  Check,
  CheckCheck,
  ChevronLeft,
  Send,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  limitToLast,
  onValue,
  push,
  query,
  ref,
  runTransaction,
  set,
  update,
} from "firebase/database";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { db } from "@/lib/firebase";
import {
  supportChatMessagesPath,
  supportChatMetaPath,
  type SupportChatMessage,
  type SupportChatThreadMeta,
  trimSupportMessage,
} from "@/lib/support-chat";
import { PLAN_LABELS, type Branch, type PlanType } from "@/types";

// ── Avatar config — update these arrays to match your profile picker ──────────
const KODAMA_AVATARS = [
  { seed: "quantum7",  mood: "happy"     },
  { seed: "nebula42",  mood: "cool"      },
  { seed: "phoenix8",  mood: "cheeky"    },
  { seed: "dragonX3",  mood: "surprised" },
  { seed: "cosmos99",  mood: "sleepy"    },
  { seed: "aurora11",  mood: "happy"     },
  { seed: "titanZ5",   mood: "cool"      },
  { seed: "apexW7",    mood: "cheeky"    },
  { seed: "nexus66",   mood: "surprised" },
  { seed: "cipherK2",  mood: "sleepy"    },
  { seed: "prism3X",   mood: "happy"     },
  { seed: "vortex18",  mood: "cool"      },
  { seed: "echo777",   mood: "cheeky"    },
  { seed: "fluxQ9",    mood: "surprised" },
  { seed: "nova555",   mood: "sleepy"    },
  { seed: "zenithM4",  mood: "happy"     },
  { seed: "orbitB6",   mood: "cool"      },
  { seed: "pulseN1",   mood: "cheeky"    },
  { seed: "delta404",  mood: "surprised" },
  { seed: "sigma2025", mood: "sleepy"    },
];

const COLOR_PALETTE = [
  "7C3AED-4C1D95", "3B82F6-1E3A8A", "06B6D4-164E63", "10B981-064E3B",
  "84CC16-365314", "F59E0B-78350F", "F97316-7C2D12", "EF4444-7F1D1D",
  "F43F5E-881337", "EC4899-831843", "D946EF-701A75", "6366F1-312E81",
  "2DD4BF-134E4A", "64748B-1E293B", "F4C54A-92400E", "22D3EE-4F46E5",
];


const QUICK_STARTERS = [
  "I need help choosing the right plan.",
  "My payment is stuck. Please check it.",
  "I found an issue in a test question.",
  "Please help me with dashboard access.",
];

// ── Helper functions ─────────────────────────────────────────────────────────
function formatChatDay(ts: number) {
  if (isToday(ts)) return "Today";
  if (isYesterday(ts)) return "Yesterday";
  return format(ts, "dd MMM yyyy");
}
function formatMessageTime(ts: number) {
  return format(ts, "hh:mm a");
}

// ── UserAvatar component ─────────────────────────────────────────────────────
function UserAvatar({ iconId, colorId, size = 36, name }: {
  iconId: number; colorId: number; size?: number; name: string;
}) {
  const av = KODAMA_AVATARS[iconId % KODAMA_AVATARS.length];
  const gradient = COLOR_PALETTE[colorId % COLOR_PALETTE.length];
  const url = `https://api.kodama.sh/kodama?name=${encodeURIComponent(av.seed)}&size=${size}&shape=circle&mood=${av.mood}&detailLevel=full&gradients=${gradient}`;
  return (
    <img
      src={url}
      width={size}
      height={size}
      alt={`${name}'s avatar`}
      style={{ borderRadius: "50%", flexShrink: 0 }}
      loading="lazy"
    />
  );
}

// ── AdminAvatar ───────────────────────────────────────────────────────────────
function AdminAvatar({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: size * 0.35,
        background: "linear-gradient(135deg, #1E3A5F, #0E7490)",
        border: "1.5px solid rgba(6,182,212,0.35)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.34,
        fontWeight: 800,
        color: "#7DD3FC",
        letterSpacing: "-0.03em",
        boxShadow: "0 4px 12px rgba(6,182,212,0.25)",
      }}
    >
      JK
    </div>
  );
}

// ── buildMetaPayload (unchanged logic) ───────────────────────────────────────
function buildMetaPayload(args: {
  uid: string;
  name: string;
  email: string;
  branch: Branch | null;
  effectivePlan: string;
  iconId: number;
  colorId: number;
  now: number;
  current?: Partial<SupportChatThreadMeta> | null;
  lastMessageText?: string;
  lastMessageSender?: "user" | "admin";
}) {
  const {
    uid, name, email, branch, effectivePlan, iconId,
    colorId, now, current, lastMessageText, lastMessageSender,
  } = args;
  return {
    userUid: uid,
    userName: name,
    userEmail: email,
    userBranch: branch,
    userPlan: effectivePlan as PlanType,
    userIconId: iconId,
    userColorId: colorId,
    createdAt: current?.createdAt || now,
    updatedAt: now,
    lastMessageText: lastMessageText ?? current?.lastMessageText ?? "",
    lastMessageAt: lastMessageText ? now : (current?.lastMessageAt || now),
    lastMessageSender: lastMessageSender ?? current?.lastMessageSender ?? "admin",
    unreadForAdmin: current?.unreadForAdmin || 0,
    unreadForUser: current?.unreadForUser || 0,
    adminLastReadAt: current?.adminLastReadAt || 0,
    userLastReadAt: current?.userLastReadAt || 0,
  } satisfies SupportChatThreadMeta;
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ChatPage() {
  const { user, userData, effectivePlan } = useAuth();
  const [threadMeta, setThreadMeta] = useState<SupportChatThreadMeta | null>(null);
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const uid = user?.uid;
  const name = userData?.profile?.name || user?.displayName || "Student";
  const email = userData?.profile?.email || user?.email || "";
  const branch = userData?.profile?.branch || null;
  const iconId = userData?.profile?.iconId ?? 0;
  const colorId = (userData?.profile as { colorId?: number } | undefined)?.colorId ?? 0;

  // ── Firebase: init meta ───────────────────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    runTransaction(ref(db, supportChatMetaPath(uid)), (current) =>
      buildMetaPayload({ uid, name, email, branch, effectivePlan, iconId, colorId, now: Date.now(), current })
    ).catch(() => {});
  }, [branch, colorId, effectivePlan, email, iconId, name, uid]);

  // ── Firebase: thread meta listener ───────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    return onValue(ref(db, supportChatMetaPath(uid)), (snap) => {
      setThreadMeta(snap.exists() ? (snap.val() as SupportChatThreadMeta) : null);
    });
  }, [uid]);

  // ── Firebase: messages listener ──────────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    return onValue(
      query(ref(db, supportChatMessagesPath(uid)), limitToLast(150)),
      (snap) => {
        const next = snap.exists()
          ? Object.values(snap.val() as Record<string, SupportChatMessage>).sort(
              (a, b) => a.createdAt - b.createdAt
            )
          : [];
        setMessages(next);
        setTimeout(() => setInitialLoad(false), 400);
      }
    );
  }, [uid]);

  // ── Auto scroll ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (atBottom) {
      endRef.current?.scrollIntoView({ behavior: initialLoad ? "instant" : "smooth", block: "end" });
    }
  }, [messages, atBottom, initialLoad]);

  // ── Mark user messages as read ────────────────────────────────────────────
  useEffect(() => {
    if (!uid || !threadMeta?.unreadForUser) return;
    update(ref(db, supportChatMetaPath(uid)), {
      unreadForUser: 0,
      userLastReadAt: Date.now(),
    }).catch(() => {});
  }, [threadMeta?.unreadForUser, uid]);

  // ── Scroll tracking ───────────────────────────────────────────────────────
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  }, []);

  const scrollToBottom = () => {
    setAtBottom(true);
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  };

  // ── Derived state ─────────────────────────────────────────────────────────
  const canSend = !!uid && !sending && trimSupportMessage(draft).length > 0;

  const lastUserMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender === "user") return messages[i].id;
    }
    return null;
  }, [messages]);

  const unreadCount = threadMeta?.unreadForUser ?? 0;

  // ── Send message (unchanged logic) ───────────────────────────────────────
  const sendMessage = async () => {
    if (!uid) { toast.error("Please log in first."); return; }
    const text = trimSupportMessage(draft);
    if (!text) return;
    setSending(true);
    const now = Date.now();
    try {
      const messageRef = push(ref(db, supportChatMessagesPath(uid)));
      if (!messageRef.key) throw new Error("message_key_missing");
      await set(messageRef, {
        id: messageRef.key,
        sender: "user",
        text,
        createdAt: now,
        senderUid: uid,
        senderName: name,
      } satisfies SupportChatMessage);
      await runTransaction(ref(db, supportChatMetaPath(uid)), (current) => ({
        ...buildMetaPayload({ uid, name, email, branch, effectivePlan, iconId, colorId, now, current, lastMessageText: text, lastMessageSender: "user" }),
        unreadForAdmin: (current?.unreadForAdmin || 0) + 1,
        unreadForUser: 0,
        userLastReadAt: now,
      }));
      setDraft("");
      setAtBottom(true);
      textareaRef.current?.focus();
    } catch (err) {
      console.error(err);
      toast.error("Message failed to send. Please try again.");
    } finally {
      setSending(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <DashboardLayout>
      {/* Outer shell */}
      <div className="flex flex-col pb-24 md:pb-5" style={{ height: "calc(100vh - 80px)", minHeight: 560 }}>

        {/* ── Top bar ── */}
        <div
          className="flex items-center gap-3 px-4 py-3 border-b"
          style={{
            background: "var(--chat-topbar)",
            borderColor: "var(--chat-line)",
            backdropFilter: "blur(16px)",
            flexShrink: 0,
          }}
        >
          <AdminAvatar size={40} />

          <div className="flex-1 min-w-0">
            <p className="text-white font-semibold text-sm leading-tight">JustKnown Support</p>
        
          </div>

          {/* Unread badge */}
          <AnimatePresence>
            {unreadCount > 0 && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                className="flex items-center gap-1.5 rounded-full px-3 py-1"
                style={{
                  background: "rgba(59,130,246,0.18)",
                  border: "1px solid rgba(59,130,246,0.35)",
                  fontSize: 12,
                  color: "var(--chat-accent)",
                  fontWeight: 700,
                }}
              >
                <Sparkles size={11} />
                {unreadCount} new
              </motion.div>
            )}
          </AnimatePresence>

          {/* Info toggle */}
          <button
            onClick={() => setShowInfo((v) => !v)}
            className="rounded-xl p-2 transition"
            style={{
              background: showInfo ? "rgba(59,130,246,0.15)" : "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              color: showInfo ? "var(--chat-accent)" : "var(--chat-muted)",
            }}
          >
            {showInfo ? <X size={16} /> : <Zap size={16} />}
          </button>
        </div>

        {/* ── Info drawer (collapsible) ── */}
        <AnimatePresence>
          {showInfo && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              style={{ overflow: "hidden", flexShrink: 0 }}
            >
              <div
                className="px-4 py-3 grid gap-2"
                style={{
                  background: "var(--chat-panel)",
                  borderBottom: "1px solid var(--chat-line)",
                }}
              >
                {/* User context row */}
                <div className="flex items-center gap-3">
                  <UserAvatar iconId={iconId} colorId={colorId} size={44} name={name} />
                  <div className="min-w-0">
                    <p className="text-white font-semibold text-sm truncate">{name}</p>
                    <p className="text-slate-400 text-xs truncate">{email}</p>
                  </div>
                  <div className="ml-auto flex gap-2">
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-semibold"
                      style={{ background: "rgba(140,135,245,0.14)", color: "var(--chat-accent)" }}
                    >
                      {PLAN_LABELS[effectivePlan as PlanType] || effectivePlan}
                    </span>
                    {branch && (
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{ background: "var(--chat-incoming)", color: "var(--chat-copy)" }}
                      >
                        {branch}
                      </span>
                    )}
                  </div>
                </div>

                {/* Admin seen status */}
                <div
                  className="flex items-center gap-2 rounded-2xl px-3 py-2"
                  style={{ background: "var(--chat-incoming)", border: "1px solid var(--chat-line)" }}
                >
                  <CheckCheck size={14} style={{ color: "var(--chat-accent)" }} className="shrink-0" />
                  <p className="text-xs text-slate-400">
                    {threadMeta?.adminLastReadAt
                      ? `Admin last read ${formatDistanceToNowStrict(threadMeta.adminLastReadAt, { addSuffix: true })}`
                      : "Your messages are visible to admin in real time"}
                  </p>
                </div>

                {/* Quick starters */}
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-slate-600 font-semibold mb-2">Quick start</p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_STARTERS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { setDraft(s); setShowInfo(false); textareaRef.current?.focus(); }}
                        className="rounded-2xl px-3 py-1.5 text-xs text-left transition"
                        style={{
                          background: "rgba(140,135,245,0.09)",
                          border: "1px solid rgba(140,135,245,0.22)",
                          color: "var(--chat-muted)",
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Message area ── */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-3 py-4 sm:px-5"
          style={{
            background:
              "radial-gradient(ellipse at top left, rgba(140,135,245,0.08) 0%, transparent 50%), radial-gradient(ellipse at bottom right, rgba(242,153,74,0.05) 0%, transparent 50%), var(--chat-message-area)",
          }}
        >
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="flex flex-col items-center justify-center h-full min-h-[300px] text-center px-4"
            >
              <div
                className="w-20 h-20 rounded-3xl flex items-center justify-center mb-5"
                style={{ background: "linear-gradient(135deg, rgba(59,130,246,0.15), rgba(6,182,212,0.1))", border: "1px solid rgba(59,130,246,0.2)" }}
              >
                <span style={{ fontSize: 36 }}>💬</span>
              </div>
              <h2 className="text-white font-bold text-xl mb-2">Your private thread</h2>
              <p className="text-slate-400 text-sm leading-7 max-w-sm">
                Messages land instantly in the admin panel. Ask about plans, payments, tests — anything blocking your prep.
              </p>
              {/* Inline quick starters when empty */}
              <div className="mt-6 flex flex-col gap-2 w-full max-w-sm">
                {QUICK_STARTERS.map((s, i) => (
                  <motion.button
                    key={s}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 + i * 0.07 }}
                    type="button"
                    onClick={() => { setDraft(s); textareaRef.current?.focus(); }}
                    className="w-full rounded-2xl px-4 py-3 text-left text-sm transition"
                    style={{
                      background: "var(--chat-incoming)",
                      border: "1px solid var(--chat-line)",
                      color: "var(--chat-muted)",
                    }}
                  >
                    {s}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-1 pb-2">
              <AnimatePresence initial={false}>
                {messages.map((message, index) => {
                  const isMine = message.sender === "user";
                  const isLastOwn = lastUserMessageId === message.id;
                  const isSeen =
                    isLastOwn &&
                    !!threadMeta?.adminLastReadAt &&
                    message.createdAt <= threadMeta.adminLastReadAt;

                  // Day divider
                  const showDay =
                    index === 0 ||
                    formatChatDay(messages[index - 1].createdAt) !== formatChatDay(message.createdAt);

                  // Group: hide avatar if same sender as previous within 60s
                  const prevMsg = messages[index - 1];
                  const isGrouped =
                    !showDay &&
                    prevMsg?.sender === message.sender &&
                    message.createdAt - prevMsg.createdAt < 60_000;

                  return (
                    <div key={message.id}>
                      {/* Day divider */}
                      {showDay && (
                        <div className="flex justify-center my-4">
                          <span
                            className="text-xs font-medium px-3 py-1 rounded-full"
                            style={{
                              background: "var(--chat-incoming)",
                              border: "1px solid var(--chat-line)",
                              color: "var(--chat-muted)",
                            }}
                          >
                            {formatChatDay(message.createdAt)}
                          </span>
                        </div>
                      )}

                      <motion.div
                        layout
                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: "spring", stiffness: 400, damping: 32 }}
                        className={`flex items-end gap-2 ${isMine ? "flex-row-reverse" : "flex-row"} ${isGrouped ? "mt-0.5" : "mt-3"}`}
                      >
                        {/* Avatar — show only for last in a group */}
                        <div style={{ width: 34, flexShrink: 0 }}>
                          {!isGrouped && (
                            isMine
                              ? <UserAvatar iconId={iconId} colorId={colorId} size={34} name={name} />
                              : <AdminAvatar size={34} />
                          )}
                        </div>

                        {/* Bubble */}
                        <div
                          className="max-w-[75%] sm:max-w-[65%]"
                          style={{
                            padding: "10px 14px",
                            borderRadius: isMine
                              ? "20px 20px 6px 20px"
                              : "20px 20px 20px 6px",
                            background: isMine
                              ? "linear-gradient(135deg, #5B54D6, #8C87F5)"
                              : "var(--chat-incoming)",
                            border: isMine ? "none" : "1px solid var(--chat-line)",
                            boxShadow: isMine
                              ? "0 8px 24px rgba(37,99,235,0.3)"
                              : "0 4px 16px rgba(0,0,0,0.2)",
                          }}
                        >
                          {/* Admin label */}
                          {!isMine && (
                            <p
                              className="mb-1 font-bold uppercase tracking-widest"
                              style={{ fontSize: 9, color: "var(--chat-accent)", letterSpacing: "0.18em" }}
                            >
                              JustKnown Admin
                            </p>
                          )}

                          <p
                            className="whitespace-pre-wrap leading-6"
                            style={{
                              fontSize: 14,
                              color: isMine ? "#fff" : "var(--chat-copy)",
                            }}
                          >
                            {message.text}
                          </p>

                          {/* Timestamp + tick row */}
                          <div
                            className={`flex items-center gap-1 mt-1.5 ${isMine ? "justify-end" : "justify-start"}`}
                            style={{ fontSize: 11, color: isMine ? "rgba(255,255,255,0.62)" : "var(--chat-muted)" }}
                          >
                            <span>{formatMessageTime(message.createdAt)}</span>
                            {isMine && isLastOwn && (
                              <motion.span
                                key={isSeen ? "seen" : "sent"}
                                initial={{ scale: 0.6, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                              >
                                {isSeen
                                  ? <CheckCheck size={13} style={{ color: "var(--chat-accent)" }} />
                                  : <Check size={13} />
                                }
                              </motion.span>
                            )}
                          </div>

                          {/* Seen label */}
                          {isMine && isLastOwn && (
                            <motion.p
                              key={isSeen ? "seen-lbl" : "delivered-lbl"}
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              className="text-right mt-0.5"
                              style={{ fontSize: 10, color: isSeen ? "#B0ACFF" : "rgba(255,255,255,0.58)" }}
                            >
                              {isSeen ? "Seen" : "Delivered"}
                            </motion.p>
                          )}
                        </div>
                      </motion.div>
                    </div>
                  );
                })}
              </AnimatePresence>
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* ── Scroll to bottom button ── */}
        <AnimatePresence>
          {!atBottom && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: 8 }}
              onClick={scrollToBottom}
              className="absolute right-4 bottom-24 sm:bottom-28 rounded-full p-2.5 shadow-lg z-10"
              style={{
                background: "var(--chat-panel)",
                border: "1px solid var(--chat-line)",
                color: "var(--indigo)",
                boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
              }}
            >
              <ArrowDown size={16} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* ── Composer ── */}
        <div
          style={{
            flexShrink: 0,
            background: "var(--chat-composer)",
            borderTop: "1px solid var(--chat-line)",
            backdropFilter: "blur(20px)",
            padding: "12px 16px",
          }}
        >
          <div
            style={{
              borderRadius: 24,
              border: `1px solid ${draft.length > 0 ? "rgba(140,135,245,0.45)" : "var(--chat-line)"}`,
              background: "var(--chat-input)",
              transition: "border-color 0.2s",
              padding: "10px 12px 10px 14px",
              display: "flex",
              alignItems: "flex-end",
              gap: 10,
            }}
          >
            {/* User avatar in composer */}
            <div className="pb-0.5 shrink-0">
              <UserAvatar iconId={iconId} colorId={colorId} size={32} name={name} />
            </div>

            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                // Auto resize
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) void sendMessage();
                }
              }}
              placeholder="Message support…"
              rows={1}
              style={{
                flex: 1,
                resize: "none",
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--chat-copy)",
                fontSize: 14,
                lineHeight: "22px",
                minHeight: 22,
                maxHeight: 140,
                overflow: "auto",
                caretColor: "var(--indigo)",
              }}
              className="placeholder:text-slate-600"
            />

            {/* Send button */}
            <motion.button
              type="button"
              disabled={!canSend}
              onClick={() => void sendMessage()}
              whileHover={canSend ? { scale: 1.08 } : {}}
              whileTap={canSend ? { scale: 0.93 } : {}}
              animate={canSend ? { opacity: 1 } : { opacity: 0.35 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 14,
                background: canSend
                  ? "linear-gradient(135deg, #5B54D6, #8C87F5)"
                  : "var(--chat-incoming)",
                border: canSend ? "none" : "1px solid var(--chat-line)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: canSend ? "white" : "var(--chat-muted)",
                cursor: canSend ? "pointer" : "not-allowed",
                flexShrink: 0,
                boxShadow: canSend ? "0 4px 14px rgba(37,99,235,0.4)" : "none",
                transition: "background 0.2s, box-shadow 0.2s",
              }}
            >
              <motion.div
                animate={sending ? { rotate: 360 } : { rotate: 0 }}
                transition={sending ? { duration: 0.6, repeat: Infinity, ease: "linear" } : {}}
              >
                <Send size={16} />
              </motion.div>
            </motion.button>
          </div>

          <p
            className="text-center mt-2"
            style={{ fontSize: 10, color: "var(--chat-muted)", letterSpacing: "0.02em" }}
          >
            Enter to send · Shift+Enter for new line
          </p>
        </div>

      </div>
    </DashboardLayout>
  );
}
