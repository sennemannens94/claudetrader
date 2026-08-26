// Next.js instrumentation hook: draait eenmalig bij het opstarten van de server.
// Hier starten we de achtergrond-cronjobs (swing/daytrade/exit-scans), zodat je
// niet handmatig een los proces hoeft te starten.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startBackgroundJobs } = await import("./jobs/index");
    startBackgroundJobs();
  }
}
