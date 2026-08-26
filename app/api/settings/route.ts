import { NextResponse } from "next/server";
import { getSettings, updateSettings, type Settings } from "@/lib/settings";

export async function GET() {
  const settings = getSettings();
  // Toon nooit het volledige token terug in de client zonder dat de gebruiker het zelf invoerde;
  // hier is het een lokale single-user app, dus we geven het gewoon terug voor het instellingenformulier.
  return NextResponse.json(settings);
}

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<Settings>;
  const updated = updateSettings(body);
  return NextResponse.json(updated);
}
