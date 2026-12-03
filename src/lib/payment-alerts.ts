import "server-only";
import { Resend } from "resend";

export async function sendPaymentOwnerAlert(subject: string, text: string): Promise<void> {
  const to = process.env.OWNER_ALERT_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;
  if (!to || !apiKey) return;
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({ from: process.env.RESEND_FROM_EMAIL || "noreply@justknown.in", to, subject, text });
  if (error) throw new Error("owner alert failed");
}
