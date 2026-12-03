import { randomInt } from "node:crypto";

const VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9]{1,31}$/;
const NAME_RE = /^[A-Za-z0-9 .&'-]{1,50}$/;

export const isValidVpa = (value: string) => VPA_RE.test(value);
export const isValidPayeeName = (value: string) => NAME_RE.test(value);

const enc = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
  `%${char.charCodeAt(0).toString(16).toUpperCase()}`
);

export function buildUpiUri(input: { vpa: string; payeeName: string; amountInr: number; note: string }): string {
  if (!isValidVpa(input.vpa) || !isValidPayeeName(input.payeeName)) throw new Error("bad upi settings");
  if (!Number.isInteger(input.amountInr) || input.amountInr < 1 || input.amountInr > 100000) throw new Error("bad amount");
  const note = input.note.replace(/[^A-Za-z0-9 -]/g, "").slice(0, 40);
  return "upi://pay?" + [
    `pa=${enc(input.vpa).replace(/%40/g, "@")}`,
    `pn=${enc(input.payeeName)}`,
    `am=${input.amountInr.toFixed(2)}`,
    "cu=INR",
    `tn=${enc(note)}`,
  ].join("&");
}

const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function createPaymentReference(): string {
  return `JK${Array.from({ length: 10 }, () => REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)]).join("")}`;
}
