import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";

interface DaytradeRow {
  id: string;
  pair: string;
  entry_low: number;
  stop_loss: number;
  take_profit_1: number;
  take_profit_2: number;
  status: string;
}

export async function POST(request: Request) {
  const body = (await request.json()) as { setupId?: string };
  if (!body.setupId) {
    return NextResponse.json({ error: "setupId is verplicht" }, { status: 400 });
  }

  const setup = db.prepare(`SELECT * FROM daytrade_setup WHERE id = ?`).get(body.setupId) as
    | DaytradeRow
    | undefined;

  if (!setup) {
    return NextResponse.json({ error: "Setup niet gevonden" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const positionId = newId("pos");

  db.prepare(
    `INSERT INTO active_position
      (id, pair, kind, setup_id, entry, stop_loss, take_profit_1, take_profit_2, invalidation_price, status, taken_at)
     VALUES (@id, @pair, 'daytrade', @setupId, @entry, @stopLoss, @tp1, @tp2, NULL, 'actief', @takenAt)`
  ).run({
    id: positionId,
    pair: setup.pair,
    setupId: setup.id,
    entry: setup.entry_low,
    stopLoss: setup.stop_loss,
    tp1: setup.take_profit_1,
    tp2: setup.take_profit_2,
    takenAt: now,
  });

  db.prepare(`UPDATE daytrade_setup SET status = 'actief', updated_at = @now WHERE id = @id`).run({
    now,
    id: setup.id,
  });

  return NextResponse.json({ positionId });
}
