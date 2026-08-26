import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: Request) {
  const body = (await request.json()) as { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "id is verplicht" }, { status: 400 });
  }

  db.prepare(
    `UPDATE active_position SET status = 'handmatig gesloten', closed_at = @closedAt WHERE id = @id`
  ).run({ closedAt: new Date().toISOString(), id: body.id });

  return NextResponse.json({ ok: true });
}
