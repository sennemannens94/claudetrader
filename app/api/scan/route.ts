import { NextResponse } from "next/server";
import { runSwingScan } from "@/jobs/scan-swing";
import { runDaytradeScan } from "@/jobs/scan-daytrade";
import { runExitScan } from "@/jobs/scan-exits";
import { runPaperScan } from "@/jobs/scan-paper";

/** Handmatige triggerknop: draait swing-scan, daytrade-scan, exit-check en de paper-engine achter elkaar. */
export async function POST() {
  const [swing, daytrade, exits] = await Promise.all([
    runSwingScan(),
    runDaytradeScan(),
    runExitScan(),
  ]);
  const paper = await runPaperScan();

  return NextResponse.json({ swing, daytrade, exits, paper });
}
