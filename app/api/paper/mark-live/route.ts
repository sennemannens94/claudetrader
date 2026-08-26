import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** Zet/wist de "dit heb ik live wél genomen"-vlag. Telt niet mee in de paper-statistieken, puur label. */
export async function POST(request: Request) {
  const body = (await request.json()) as { id?: string; takenLive?: boolean };
  if (!body.id) {
    return NextResponse.json({ error: "id is verplicht" }, { status: 400 });
  }
  db.prepare(`UPDATE paper_trade SET taken_live = @takenLive, updated_at = @now WHERE id = @id`).run({
    takenLive: body.takenLive === false ? 0 : 1,
    now: new Date().toISOString(),
    id: body.id,
  });
  return NextResponse.json({ ok: true });
}
