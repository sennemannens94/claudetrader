// Handmatig te draaien met `npm run db:init`. Importeren van db.ts maakt (indien nodig) het
// sqlite-bestand en alle tabellen aan — handig om te controleren of alles goed staat vóór de
// eerste `npm run dev`.
import { db } from "./db";

const tables = db
  .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
  .all() as { name: string }[];

console.log("Database geïnitialiseerd. Tabellen:");
for (const t of tables) console.log(` - ${t.name}`);
