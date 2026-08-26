import { NextResponse } from "next/server";
import { db } from "@/lib/db";

interface AlertRow {
  id: string;
  type: string;
  ref_symbol: string;
  message: string;
  price: number | null;
  sent_telegram: number;
  sent_ntfy: number;
  created_at: string;
}

export async function GET() {
  const rows = db
    .prepare(`SELECT * FROM alert ORDER BY created_at DESC LIMIT 200`)
    .all() as AlertRow[];

  return NextResponse.json({
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      refSymbol: r.ref_symbol,
      message: r.message,
      price: r.price,
      sentTelegram: !!r.sent_telegram,
      sentNtfy: !!r.sent_ntfy,
      createdAt: r.created_at,
    })),
  });
}
