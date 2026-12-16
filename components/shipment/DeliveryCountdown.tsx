"use client";

import { useEffect, useState } from "react";
import { autoDeliveryRemaining, autoDeliveryText } from "@/lib/auto-delivery";
import type { Shipment } from "@/lib/types";

/** Piccolo countdown dei giorni che mancano al passaggio automatico in Consegnato. */
export function DeliveryCountdown({ shipment }: { shipment: Shipment }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = autoDeliveryRemaining(shipment, now);
  if (remaining == null) return null;

  return (
    <span
      data-badge
      className="inline-flex items-center rounded-full bg-violet-400/15 px-2 py-0.5 text-[11px] font-medium text-violet-100 ring-1 ring-inset ring-violet-300/40"
      title="Dopo 45 giorni da Spedito la scheda passa da sola a Consegnato"
    >
      {autoDeliveryText(remaining)}
    </span>
  );
}
