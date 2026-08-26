import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  const body = (await request.json()) as { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "id is verplicht" }, { status: 400 });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE active_position SET status = 'handmatig gesloten', closed_at = @closedAt WHERE id = @id`
  ).run({ closedAt: now, id: body.id });

  // Zelfde synchronisatie als bij een automatische exit: de daytrade_setup-rij mag weer een
  // verse "nieuw"-suggestie krijgen zodra de gebruiker deze positie zelf sluit.
  const position = db.prepare(`SELECT kind, setup_id FROM active_position WHERE id = ?`).get(body.id) as
    | { kind: string; setup_id: string | null }
    | undefined;
  if (position?.kind === "daytrade" && position.setup_id) {
    db.prepare(`UPDATE daytrade_setup SET status = 'verlopen', updated_at = @now WHERE id = @id`).run({
      now,
      id: position.setup_id,
    });
  }

  return NextResponse.json({ ok: true });
}
