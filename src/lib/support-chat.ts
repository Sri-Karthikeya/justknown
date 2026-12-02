import type { Branch, PlanType } from "@/types";

export type SupportChatSender = "user" | "admin";

export interface SupportChatMessage {
  id: string;
  sender: SupportChatSender;
  text: string;
  createdAt: number;
  senderUid?: string;
  senderName?: string;
}

export interface SupportChatThreadMeta {
  userUid: string;
  userName: string;
  userEmail: string;
  userBranch: Branch | null;
  userPlan: PlanType;
  userIconId: number;
  userColorId: number;
  createdAt: number;
  updatedAt: number;
  lastMessageText: string;
  lastMessageAt: number;
  lastMessageSender: SupportChatSender;
  unreadForAdmin: number;
  unreadForUser: number;
  adminLastReadAt?: number;
  userLastReadAt?: number;
}

export const SUPPORT_CHAT_ROOT = "support_chats/threads";

export function supportChatThreadPath(uid: string) {
  return `${SUPPORT_CHAT_ROOT}/${uid}`;
}

export function supportChatMetaPath(uid: string) {
  return `${supportChatThreadPath(uid)}/meta`;
}

export function supportChatMessagesPath(uid: string) {
  return `${supportChatThreadPath(uid)}/messages`;
}

export function trimSupportMessage(text: string) {
  return text.replace(/\s+/g, " ").trim();
}
