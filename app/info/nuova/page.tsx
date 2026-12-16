import { Suspense } from "react";
import type { Metadata } from "next";
import { InfoCreate } from "@/components/info/InfoEditor";
import { isInfoKind } from "@/lib/info";

export const metadata: Metadata = {
  title: "Nuova scheda",
};

export default async function NuovaInfoPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const { tipo } = await searchParams;
  const kind = tipo && isInfoKind(tipo) ? tipo : null;
  return (
    <Suspense fallback={null}>
      {kind ? <InfoCreate kind={kind} /> : <ChooseRedirect />}
    </Suspense>
  );
}

function ChooseRedirect() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <p className="font-display text-lg text-white">Scegli il tipo di scheda da Info Utili.</p>
      <a href="/info" className="mt-3 inline-block text-sm text-blue-300">
        Torna a Info Utili
      </a>
    </div>
  );
}
