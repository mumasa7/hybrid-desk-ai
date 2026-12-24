# HybridDesk AI — Hybrid AI Workforce (Tahap Awal / Mode Ringan Tanpa Docker)

Prototipe awal untuk ekosistem kecerdasan artifisial hibrida berbasis multi-agen sesuai artikel prosiding:
**"Pengembangan Ekosistem Kecerdasan Artifisial Hibrida untuk Otomatisasi Pelaporan Institusional dan Analitik Kinerja"**.

## Stack Ringan (Tanpa Docker)

Pada tahap pengembangan awal ini, seluruh aplikasi berjalan langsung di **Python lokal (*virtual environment*)**:

- **Backend & Orkestrator:** FastAPI + Uvicorn.
- **Database & Audit Trail:** SQLite (`data/hybriddesk.db`) — *zero setup*, tanpa perlu instalasi PostgreSQL/Redis.
- **Frontend (*HITL Workspace*):** Next.js (React + Tailwind CSS) di `http://localhost:3000`.
- **Anonimisasi Lokal (Lapis 1, Aktif):** Deterministik (*allowlist/denylist* kolom, regex Indonesia: NIK/NIP/NIM/email/HP/NPWP, pseudonimisasi HMAC-SHA256).
- **Analitik:** Komputasi statistik 100% deterministik dengan Pandas & grafik Matplotlib.
- **Ekstraksi PDF:** `pdfplumber` (teks lokal).
- **Cloud LLM:** Default mode `mock` (bisa langsung diuji tanpa API key), siap dihubungkan ke `openai` atau `gemini`.
- **Opsional Tahap Lanjut:** PostgreSQL, Microsoft Presidio NER (`ENABLE_PRESIDIO_NER=true`), dan Ollama SLM lokal (`ENABLE_LOCAL_SLM=true`).

## Cara Menjalankan

### Opsi Utama (1 Terminal via `make dev`)

Dari folder root (`HybriDesk AI/`):

```bash
make dev
```

Menjalankan backend FastAPI (`:8000`) dan frontend Next.js (`:3000`) secara paralel dalam satu terminal. Tekan `Ctrl+C` untuk menghentikan semua service.

### Opsi Manual (2 Terminal)

#### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
uvicorn app.main:app --reload
```

API aktif di `http://127.0.0.1:8000` (Swagger UI di `/docs`).

### 2. Frontend (Next.js + React + Tailwind CSS)

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

Buka **HybridDesk AI HITL Workspace** di `http://localhost:3000`:
1. **Dashboard (`/`):** Lihat status 4 agen, pilih `sample_skenario_a.csv`, lalu klik **Jalankan**.
2. **Review *Side-by-Side* (`/review/[jobId]`):** Bandingkan angka terverifikasi lokal dengan draf narasi, lalu klik **Approve & Perbarui DOCX**.
3. **Audit Privasi (`/audit`):** Lihat bukti PII yang disamarkan, mesin lokal, latensi, dan *payload preview*.
