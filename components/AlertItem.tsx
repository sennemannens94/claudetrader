const TYPE_LABEL: Record<string, string> = {
  SWING_PICK: "Swing-pick",
  DAYTRADE_SETUP: "Daytrade-setup",
  SELL_TP1: "Verkoop TP1",
  SELL_TP2: "Verkoop TP2",
  SELL_STOP: "Stop geraakt",
  THESIS_BROKEN: "Thesis kapot",
  TEST: "Test",
};

const TYPE_COLOR: Record<string, string> = {
  SWING_PICK: "bg-accent/20 text-accent",
  DAYTRADE_SETUP: "bg-accent/20 text-accent",
  SELL_TP1: "bg-warn/20 text-warn",
  SELL_TP2: "bg-accent/20 text-accent",
  SELL_STOP: "bg-danger/20 text-danger",
  THESIS_BROKEN: "bg-danger/20 text-danger",
  TEST: "bg-base-700 text-slate-300",
};

export interface AlertDTO {
  id: string;
  type: string;
  refSymbol: string;
  message: string;
  price: number | null;
  sentTelegram: boolean;
  sentNtfy: boolean;
  createdAt: string;
}

export default function AlertItem({ alert }: { alert: AlertDTO }) {
  const firstLine = alert.message.split("\n")[1] ?? "";
  return (
    <div className="card flex items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <span className={`badge ${TYPE_COLOR[alert.type] ?? "bg-base-700 text-slate-300"}`}>
            {TYPE_LABEL[alert.type] ?? alert.type}
          </span>
          <span className="text-sm font-medium">{alert.refSymbol}</span>
        </div>
        <p className="mt-1 text-sm text-slate-400">{firstLine}</p>
        <div className="mt-1 flex gap-2 text-xs text-slate-600">
          {alert.sentTelegram && <span>✓ Telegram</span>}
          {alert.sentNtfy && <span>✓ ntfy</span>}
          {!alert.sentTelegram && !alert.sentNtfy && <span>niet verstuurd (geen kanaal ingesteld)</span>}
        </div>
      </div>
      <div className="whitespace-nowrap text-right text-xs text-slate-500">
        {new Date(alert.createdAt).toLocaleString("nl-NL")}
      </div>
    </div>
  );
}
