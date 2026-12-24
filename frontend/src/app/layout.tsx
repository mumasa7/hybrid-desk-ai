import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, LayoutDashboard, FileSearch } from "lucide-react";
import "./globals.css";

export const metadata: Metadata = {
  title: "HybridDesk AI — HITL Workspace",
  description:
    "Ekosistem Kecerdasan Artifisial Hibrida untuk Otomatisasi Pelaporan Institusional & Analitik Kinerja",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
            <Link href="/" className="flex items-center gap-2.5 font-semibold text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold leading-tight">HybridDesk AI</div>
                <div className="text-[11px] font-normal text-slate-500">
                  HITL Workspace • Mode Ringan Lokal
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-2 text-sm font-medium">
              <Link
                href="/"
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <Link
                href="/audit"
                className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-slate-700 hover:bg-slate-100"
              >
                <FileSearch className="h-4 w-4" />
                Audit Privasi
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</main>

        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          HybridDesk AI — Arsitektur Multi-Agen Hibrida (Zona Lokal Deterministik + Sintesis Cloud Anonim)
        </footer>
      </body>
    </html>
  );
}
