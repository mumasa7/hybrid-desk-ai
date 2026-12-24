import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "HybridDesk — Pelaporan Kinerja",
  description: "Sistem pelaporan kinerja dan analitik operasional berbasis privasi lokal.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-6 py-3">
            <Link href="/" className="group flex items-center gap-3 text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-slate-900 to-blue-700 text-[11px] font-bold tracking-tight text-white shadow-sm shadow-blue-900/20 transition group-hover:scale-[1.03]">
                HD
              </span>
              <div className="leading-tight">
                <div className="text-[13.5px] font-semibold tracking-tight text-slate-900">
                  HybridDesk
                </div>
                <div className="text-[11px] text-slate-500">Pelaporan Kinerja</div>
              </div>
            </Link>

            <nav className="flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50/90 p-1 text-[12.5px] font-medium">
              <Link
                href="/"
                className="rounded-md px-3 py-1 text-slate-700 transition hover:bg-white hover:text-slate-950 hover:shadow-sm"
              >
                Ringkasan
              </Link>
              <Link
                href="/audit"
                className="rounded-md px-3 py-1 text-slate-700 transition hover:bg-white hover:text-slate-950 hover:shadow-sm"
              >
                Log Audit
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>

        <footer className="border-t border-slate-200/70 bg-white/70 py-4 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 text-[11px] text-slate-400">
            <span className="font-medium text-slate-500">HybridDesk</span>
            <span>Pengolahan numerik lokal • Pengiriman agregat anonim</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
