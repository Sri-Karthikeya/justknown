"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useAuth } from "@/hooks/useAuth";
import { compressScreenshot } from "@/lib/compress-image";

type Session = { paymentId: number; reference: string; amount: number; payeeName: string; upiId: string; upiUri: string; expiresAt: string };
type Props = { onClose: () => void };
const REVIEW_MESSAGE = "Automatic review of your payment could not be completed. Our team will reach you through Support Chat if any further verification is needed. Meanwhile, you have full access to the Plus plan.";

export default function PaymentModal({ onClose }: Props) {
  const { user, refreshUserData } = useAuth();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [step, setStep] = useState<"creating" | "qr" | "upload" | "submitting" | "review">("creating");
  const [proof, setProof] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [qrData, setQrData] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let disposed = false;
    (async () => {
      try {
        const token = await user!.getIdToken();
        const mine = await fetch("/api/payments/mine", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((res) => res.json());
        if (mine.payment?.status === "active") { router.push("/dashboard"); return; }
        const response = await fetch("/api/payments/sessions", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ plan: "plus" }) });
        const data = await response.json();
        if (!response.ok) {
          if (data.code === "email_not_verified") { router.push("/verify-email?intent=plus_pay&next=/pricing"); return; }
          if (data.code === "already_plus") { router.push("/dashboard"); return; }
          throw new Error(data.code === "payments_unavailable" ? "Payments are not available right now." : data.code === "rate_limited" ? "Please wait a little before trying again." : data.error || "Unable to start payment.");
        }
        if (!disposed) { setSession(data); setStep("qr"); }
      } catch (err) { if (!disposed) setError(err instanceof Error ? err.message : "Unable to start payment."); }
    })();
    return () => { disposed = true; };
  }, [router, user]);

  useEffect(() => {
    if (!session) return;
    QRCode.toDataURL(session.upiUri, { errorCorrectionLevel: "M", margin: 2, width: 288 }).then(setQrData).catch(() => setError("Could not generate the UPI QR. Please retry."));
    const update = () => setRemaining(Math.max(0, Math.ceil((new Date(session.expiresAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [session]);

  useEffect(() => {
    if (!proof) { setPreview(null); return; }
    const url = URL.createObjectURL(proof);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  const countdown = useMemo(() => `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`, [remaining]);
  const goToPlus = async () => {
    try { await refreshUserData(); }
    finally { router.push("/dashboard"); }
  };

  const chooseProof = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError("");
    try { setProof(await compressScreenshot(file)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not compress screenshot."); }
    finally { setBusy(false); }
  };

  const submit = async () => {
    if (!session || !proof || busy) return;
    setStep("submitting"); setError("");
    try {
      const token = await user!.getIdToken();
      const form = new FormData();
      form.append("screenshot", proof, "payment-proof.webp");
      const response = await fetch(`/api/payments/${session.paymentId}/submit`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const data = await response.json();
      if (!response.ok) throw new Error("Something went wrong. Please try again.");
      if (data.review) setStep("review");
      else await goToPlus();
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong. Please try again."); setStep("upload"); }
  };

  return <div className="fixed inset-0 z-[200] flex items-center justify-center bg-navy-950/95 backdrop-blur-md p-4" role="dialog" aria-modal="true" aria-label="Pay for Plus">
    <div className="glass rounded-3xl p-6 w-full max-w-sm relative">
      <button onClick={onClose} className="absolute top-4 right-4 text-slate-500 hover:text-white" aria-label="Close">×</button>
      {error && <p role="alert" className="bg-amber-900/20 border border-amber-700/30 rounded-xl p-3 text-amber-300 text-sm mb-4">{error}</p>}
      {step === "creating" && <div className="py-8 text-center text-slate-300">Preparing secure payment…</div>}
      {step === "qr" && session && <div className="text-center">
        <h2 className="font-heading font-bold text-xl text-white mb-1">Pay ₹{session.amount}</h2>
        <p className="text-slate-400 text-sm mb-1">{session.payeeName}</p>
        <div className="flex items-center justify-center gap-2 mb-4"><p className="text-electric font-mono text-sm">{session.upiId}</p><button onClick={() => void navigator.clipboard.writeText(session.upiId)} className="btn-ghost px-2 py-1 text-xs">Copy</button></div>
        {qrData && <div className="bg-white rounded-2xl p-3 w-fit mx-auto mb-3"><img src={qrData} alt={`UPI QR for ₹${session.amount}`} width={288} height={288} /></div>}
        <p className="text-slate-400 text-xs mb-2">Session time remaining: {countdown}</p>
        <p className="text-slate-500 text-xs mb-4">Reference: {session.reference}</p>
        <a href={session.upiUri} className="btn-primary w-full py-3 text-center block font-semibold mb-3 md:hidden">Open UPI app</a>
        <button onClick={() => setStep("upload")} className="btn-ghost w-full py-3">I have paid</button>
      </div>}
      {step === "upload" && <div>
        <h2 className="font-heading font-bold text-xl text-white mb-2">Upload payment screenshot</h2>
        <p className="text-slate-400 text-sm mb-4">Plus access starts after the screenshot is safely uploaded.</p>
        {preview ? <div className="mb-4"><img src={preview} alt="Compressed payment screenshot preview" className="max-h-48 mx-auto object-contain" /><p className="text-slate-500 text-xs text-center mt-1">{Math.round((proof?.size ?? 0) / 1024)} KB</p></div> : null}
        <input type="file" accept="image/*" onChange={(event) => void chooseProof(event.target.files?.[0])} className="block w-full text-slate-300 text-sm mb-4" />
        <button disabled={!proof || busy} onClick={() => void submit()} className="btn-primary w-full py-3 disabled:opacity-50">{busy ? "Preparing screenshot…" : "Submit screenshot"}</button>
      </div>}
      {step === "submitting" && <div className="py-8 text-center text-slate-300">Checking your payment…</div>}
      {step === "review" && <div className="text-center py-4">
        <p className="text-slate-300 text-sm leading-relaxed mb-5">{REVIEW_MESSAGE}</p>
        <button onClick={() => void goToPlus()} className="btn-primary w-full py-3">Go to Plus</button>
      </div>}
    </div>
  </div>;
}
