"use client";

import { Button } from "@/components/ui/Button";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <h1 className="font-display text-2xl font-semibold text-white">Qualcosa è andato storto</h1>
      <p className="mt-2 text-sm text-slate-300">
        La schermata non si è caricata. I dati già salvati nel registro restano dov&apos;erano.
      </p>
      <Button className="mt-6" variant="primary" onClick={reset}>
        Riprova
      </Button>
    </div>
  );
}
