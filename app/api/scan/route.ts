import { NextResponse } from "next/server";
import { runSwingScan } from "@/jobs/scan-swing";
import { runDaytradeScan } from "@/jobs/scan-daytrade";
import { runExitScan } from "@/jobs/scan-exits";

/** Handmatige triggerknop: draait swing-scan, daytrade-scan en exit-check direct achter elkaar. */
export async function POST() {
  const [swing, daytrade, exits] = await Promise.all([
    runSwingScan(),
    runDaytradeScan(),
    runExitScan(),
  ]);

  return NextResponse.json({ swing, daytrade, exits });
}
