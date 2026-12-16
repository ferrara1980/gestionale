"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useShipments } from "@/components/providers/ShipmentsProvider";
import { ShipmentForm } from "@/components/shipment/ShipmentForm";
import { useToast } from "@/components/ui/ToastProvider";
import { blankShipment } from "@/lib/factory";

export function ShipmentCreate() {
  const { ready, corrupt } = useShipments();

  if (!ready) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-800" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-800/80" />
      </div>
    );
  }

  if (corrupt) {
    return (
      <p className="mx-auto max-w-4xl px-4 py-16 text-sm text-slate-300">
        Il registro non è leggibile. Ripristina i dati di esempio prima di creare una spedizione.
      </p>
    );
  }

  return <CreateBody />;
}

function CreateBody() {
  const { create } = useShipments();
  const router = useRouter();
  const toast = useToast();
  const [initial] = useState(() => blankShipment());

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      <ShipmentForm
        mode="create"
        initial={initial}
        onCancel={() => router.push("/")}
        onSubmit={async (draft) => {
          const saved = await create(draft);
          toast.success(`Spedizione «${saved.projectName}» creata.`);
          router.push(`/spedizioni/${saved.id}`);
        }}
      />
    </div>
  );
}
