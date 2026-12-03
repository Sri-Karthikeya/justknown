import { NextRequest } from "next/server";
import { apiError } from "@/lib/api-errors";

export async function POST(_req: NextRequest) {
  return apiError(410, "invalid_input", "This payment flow has been replaced. Create a payment session instead.");
}
