export default function Disclaimer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-xs text-slate-500">
        Geen financieel advies. Crypto en daytraden zijn hoog risico — je kunt (meer dan) je inleg
        verliezen. Links openen alleen Binance; de app plaatst geen orders.
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
      <strong className="font-semibold">Geen financieel advies.</strong> Crypto en daytraden zijn
      hoog risico — je kunt (meer dan) je inleg verliezen. Deze app plaatst nooit zelf orders; links
      openen alleen Binance zodat jij zelf de beslissing neemt.
    </div>
  );
}
