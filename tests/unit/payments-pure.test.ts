import { describe, expect, it } from "vitest";
import { buildUpiUri, createPaymentReference, isValidPayeeName, isValidVpa } from "@/lib/upi";
import { parseAmountWords, type AmountWord } from "@/lib/ocr/parse-amount";

const word = (text: string, height = 20, confidence = 90): AmountWord => ({ text, confidence, bbox: { y0: 0, y1: height } });

describe("UPI helpers", () => {
  it("validates VPA and payee names and builds the server-side payment URI", () => {
    expect(isValidVpa("justknown@upi")).toBe(true);
    expect(isValidVpa("bad @upi")).toBe(false);
    expect(isValidPayeeName("JustKnown Payments")).toBe(true);
    expect(isValidPayeeName("Bad<script>")).toBe(false);
    expect(buildUpiUri({ vpa: "justknown@upi", payeeName: "JustKnown", amountInr: 149, note: "JK PLUS ABC123" }))
      .toBe("upi://pay?pa=justknown@upi&pn=JustKnown&am=149.00&cu=INR&tn=JK%20PLUS%20ABC123");
  });

  it("generates references with the expected fixed alphabet and length", () => {
    const reference = createPaymentReference();
    expect(reference).toMatch(/^JK[A-HJ-NP-Z2-9]{10}$/);
  });
});

describe("OCR amount parsing", () => {
  it("matches bare and rupee-prefixed amounts", () => {
    expect(parseAmountWords([word("149")], 149).status).toBe("matched");
    expect(parseAmountWords([word("₹149")], 149).status).toBe("matched");
  });

  it("handles rupee glyph misreads, commas, noise, and candidate ambiguity", () => {
    expect(parseAmountWords([word("2149")], 149).amountPaise).toBe(14900);
    expect(parseAmountWords([word("1,499")], 1499).status).toBe("matched");
    expect(parseAmountWords([word("12:30"), word("20261203"), word("TXN123456789")], 149).status).toBe("unreadable");
    expect(parseAmountWords([word("99", 40), word("149", 20)], 149).status).toBe("uncertain");
    expect(parseAmountWords([], 149).status).toBe("unreadable");
  });
});
