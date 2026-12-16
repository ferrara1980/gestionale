import Link from "next/link";

export function Footer() {
  return (
    <footer className="site-footer no-print mt-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo-salbini.png" alt="Salbini" className="h-6 w-auto opacity-90" />
          <span>
            <span className="font-display font-semibold text-slate-200">Gestionale Deposito</span>
            <span className="ml-2 text-slate-500">· Registro spedizioni condiviso</span>
          </span>
        </div>
        <nav aria-label="Collegamenti a piè di pagina" className="flex items-center gap-4">
          <Link href="/" className="hover:text-white">
            Spedizioni
          </Link>
          <Link href="/info" className="hover:text-white">
            Info Utili
          </Link>
          <span className="text-slate-500">© {new Date().getFullYear()} Salbini</span>
        </nav>
      </div>
    </footer>
  );
}
