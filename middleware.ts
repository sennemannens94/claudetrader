import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Simpele HTTP Basic Auth-poort voor als de app een publieke URL heeft (bv. op Railway).
// Alleen actief als beide env-vars gezet zijn — lokaal (leeg) blijft de app dus gewoon open.
const USER = process.env.APP_BASIC_AUTH_USER;
const PASSWORD = process.env.APP_BASIC_AUTH_PASSWORD;

export function middleware(request: NextRequest) {
  if (!USER || !PASSWORD) return NextResponse.next();

  const header = request.headers.get("authorization");
  if (header?.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf-8");
    const separatorIndex = decoded.indexOf(":");
    const user = decoded.slice(0, separatorIndex);
    const pass = decoded.slice(separatorIndex + 1);
    if (user === USER && pass === PASSWORD) {
      return NextResponse.next();
    }
  }

  return new NextResponse("Authenticatie vereist.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Crypto Radar"' },
  });
}

export const config = {
  // Geldt voor alles behalve Next.js' eigen interne assets, zodat CSS/JS wel laadt vóór login.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
