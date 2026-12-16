import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center">
      <p className="font-display text-7xl font-bold tracking-tight text-gradient">404</p>
      <h1 className="mt-3 font-display text-2xl font-semibold text-white">Pagina non trovata</h1>
      <p className="mt-2 text-sm text-slate-300">
        Questo indirizzo non corrisponde a una schermata dell&apos;applicazione.
      </p>
      <Link href="/" className={`${buttonClass("primary")} mt-6`}>
        Torna all&apos;elenco
      </Link>
    </div>
  );
}
