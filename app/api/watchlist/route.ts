import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";

interface WatchRow {
  id: string;
  symbol: string;
  coingecko_id: string | null;
  name: string;
  note: string | null;
  source: string;
  created_at: string;
}

export async function GET() {
  const rows = db.prepare(`SELECT * FROM watch_item ORDER BY created_at DESC`).all() as WatchRow[];
  return NextResponse.json({
    items: rows.map((r) => ({
      id: r.id,
      symbol: r.symbol,
      coingeckoId: r.coingecko_id,
      name: r.name,
      note: r.note,
      source: r.source,
      createdAt: r.created_at,
    })),
  });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    symbol?: string;
    name?: string;
    coingeckoId?: string;
    note?: string;
    source?: string;
  };

  if (!body.symbol) {
    return NextResponse.json({ error: "symbol is verplicht" }, { status: 400 });
  }

  const id = newId("watch");
  db.prepare(
    `INSERT INTO watch_item (id, symbol, coingecko_id, name, note, source, created_at)
     VALUES (@id, @symbol, @coingeckoId, @name, @note, @source, @createdAt)`
  ).run({
    id,
    symbol: body.symbol.toUpperCase(),
    coingeckoId: body.coingeckoId ?? null,
    name: body.name || body.symbol.toUpperCase(),
    note: body.note ?? null,
    source: body.source ?? "manual",
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ id });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is verplicht" }, { status: 400 });
  db.prepare(`DELETE FROM watch_item WHERE id = ?`).run(id);
  return NextResponse.json({ ok: true });
}
