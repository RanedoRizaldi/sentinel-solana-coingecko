# BUILD LOG — Sentinel Solana (CoinGecko × Superteam Long Tail, AI Agents)

## DAY 1 — Senin 8 Des 2026 (ditarik maju atas mandat owner: kejar maks., target min. peringkat 3)

### 1. Scaffold repo — SELESAI
Proyek baru di `~/workspace/coingecko-longtail/` (bukan salinan Sentinel Hedera; hanya pola arsitekturnya):
- `package.json` — name `sentinel-solana`, dep `@solana/web3.js` ^1.98 (terinstall, 55 paket, 0 error).
- `README.md` — skeleton lengkap berisi bagian wajib: Setup, **How CoinGecko API is used**, **How Solana is used**, atribusi data CoinGecko, catatan proyek-baru (dibangun 8–15 Des 2026).
- `.env.example` — placeholder saja (COINGECKO_API_KEY, SOLANA_RPC_URL, SOLANA_KEYPAIR_PATH, TICK_SECONDS). Tidak ada kunci asli di file repo mana pun.
- `.gitignore` — node_modules/, .env, devnet-keypair.json, logs/.
- `src/lib/coingecko.js` (klien Pro API, kunci hanya dari env), `src/lib/solana-log.js` (Memo Program instruction builder), `src/agent/config.js`.

### 2. Smoke test CoinGecko Pro API — LOLOS 3/3
Kunci dibaca dari `~/workspace/coingecko/api-key.txt` (mode 600) ke env var; tidak pernah dicetak/dilog/ditulis ke repo.
| Test | Status | Hasil |
|---|---|---|
| `GET /api/v3/ping` | **200** | `{"gecko_says":"(V3) To the Moon!"}` (±6,5 dtk, koneksi pertama) |
| `GET /api/v3/simple/price?ids=solana&vs_currencies=usd` | **200** | SOL = **$59.60** (251 ms) |
| `GET /api/v3/onchain/networks/solana/trending_pools` | **200** | 20 pool kembali; pool pertama "Blip / WBTC" (356 ms) |

Rate-limit: **tidak ada header `x-ratelimit-*` yang dikembalikan** pada ketiga respons — batas pemakaian tidak teramati dari header; perlakukan kuota Analyst secara konservatif (cache + tick 300 dtk).

### 3. Smoke test Solana devnet — LOLOS SEBAGIAN (1 blocker eksternal)
- Keypair devnet dibuat & disimpan di `devnet-keypair.json` (mode 600, gitignored). Public key: `GuHwnSk3LofoaASMjGW9Hi7vE1apAd1a87zq13mnMCaD`.
- **Faucet RPC: GAGAL — penyebab pasti:** `requestAirdrop` ke `api.devnet.solana.com` membalas **HTTP 410 "The RPC faucet is closed on this cluster. Request test SOL at https://faucet.solana.com"** (3× percobaan). Jalur alternatif terprogram (PublicNode devnet RPC, faucet-api.devnet.solana.com) tidak memberi respons yang bisa dipakai. Saldo tetap 0 SOL.
- Verifikasi pengganti yang dijalankan: transaksi memo **berhasil dibangun + ditandatangani** (251 byte terserialisasi, blockhash devnet asli); simulasi RPC gagal hanya dengan `InvalidAccountForFee` — murni karena fee payer kosong, bukan kesalahan konstruksi/logika.
- **Yang BELUM terbukti:** pengiriman memo tx onchain + readback via RPC — menunggu wallet terisi.
- **Langkah pembuka blocker (butuh browser/manusia):** klaim devnet SOL di **https://faucet.solana.com** untuk alamat di atas (faucet web resmi; biasanya butuh login GitHub/CAPTCHA). Begitu saldo ≥0,05 SOL, `node scripts/smoke-solana.js` langsung mengirim 1 memo tx + readback tanpa perubahan kode.

### 4. Kesiapan GERBANG Day-2 (Sel 9 Des malam)
| Item gerbang | Status |
|---|---|
| Endpoint CoinGecko dasar (ping/price/onchain pools) | ✅ terbukti 200 |
| Endpoint megafilter + top holders (eksklusif Analyst) | ⏳ belum diuji — tugas pertama Day-2 |
| Modul decision-log Solana (memo write + readback) | ⚠️ kode siap & terverifikasi offline; write+readback onchain menunggu faucet SOL |
| Descope trigger (dossier §6.2) | Belum terpicu — satu-satunya risiko terbuka adalah faucet; bila sampai 9 Des malam wallet belum terisi, jalur descope = log lokal JSONL + memo onchain menyusul saat SOL tersedia (dicatat eksplisit, bukan diam-diam) |

### Berkas kunci hari ini
- `scripts/smoke-coingecko.js`, `scripts/smoke-solana.js` — dapat dijalankan ulang apa adanya.
- Dossier acuan: `~/workspace/tim-bounty/coingecko-gonogo-8des.md` (GO BERSYARAT, scope terkunci).

## Day-1 RESOLVED (8 Des, 11:41 WIB)
- Owner claimed 5 SOL devnet manually via faucet.solana.com (GitHub connected). Balance verified via RPC: 5.0 SOL.
- Memo smoke tx SENT + VERIFIED on-chain: signature 3faEMbQvsLbVuef1qzsZpYC8Wo7ULhhBYtN8nvcyPj2t1LoirKkkmo7PtCPv5qdmV9XVPkx4X175D1r8sMeyUPqt, status finalized/Ok, slot 530705692. Memo read back from chain: {"app":"sentinel-solana","kind":"smoke-test","seq":1,...} — write+readback loop WORKS on public devnet.
- Note: scripts/smoke-solana.js reported "not confirmed" due to flaky public-RPC websocket subscription (SSL errors); the tx had in fact landed. Fix for build: confirm via HTTP polling of getSignatureStatuses, not ws.
- Day-1 COMPLETE: scaffold ✅, CoinGecko API 3/3 ✅, Solana memo log ✅. Day-2 gate de-risked (Solana half proven a day early).

## MANDAT OWNER (8 Des 11:44 WIB) — TARGET PERINGKAT
Target resmi build ini: MINIMAL PERINGKAT 3 ($1.250), sasaran utama peringkat 1 ($3.000). Mode kerja yang diperintahkan owner: aktif, optimis, berbasis ilmu & analisa; dilarang pasif, menyerah, apa adanya, pesimis. Setiap run build wajib: (1) mengukur entry terhadap pola pemenang dossier §4, (2) mencatat satu perbaikan berbasis analisa per hari, (3) melaporkan bukti terverifikasi, bukan status.

## VERIFIKASI ULANG + PERBAIKAN TERUKUR — Run 11:45 WIB (8 Des)
- **CoinGecko smoke diulang (fresh run): 3/3 LOLOS** — ping 200 (988 ms), SOL/USD $59.51 (158 ms), trending_pools 20 pool, pertama "Blip / WBTC" (368 ms). Tidak ada header rate-limit.
- **Tx memo seq 1 (11:41) diverifikasi independen via RPC:** ditemukan di slot 530705692, meta err null, memo terbaca dari chain. Saldo wallet 4.999995 SOL (5 SOL − 1 fee tx).
- **Submission trek AI Agents (live browser, 11.46 WIB): 268** — naik dari 267 (11.15 WIB, dossier). Sisa waktu 7d:19h:13m, status Submissions Open.
- **PERBAIKAN TERUKUR HARI INI (dossier §4 pola #1 — Execution/reproducibility):** `scripts/smoke-solana.js` ditulis ulang — konfirmasi tx tidak lagi pakai `confirmTransaction` berbasis websocket (flaky di RPC publik devnet; tx yang sudah mendarat dilaporkan "not confirmed"), diganti polling HTTP `getSignatureStatuses` sampai finalized; decode readback toleran Buffer/base58/base64; seq naik otomatis dari `logs/smoke-memos.jsonl` (cermin lokal, gitignored).
  - **Bukti perbaikan:** run ulang end-to-end mengirim memo **seq 2, sig 5djcso6q7KXwvdmdp4PhTdDPDM3oqPbecuLGEwG4PgkpSns78RX6gjisPTS2GJPPeaBXNF6KSU8YLMfcBer9gqkJ, status finalized, slot 530707037, readback match: true** — dikonfirmasi ulang independen via `getTransaction` (found, err null, memo cocok). Sebelum perbaikan, script yang sama melaporkan "not confirmed" palsu.
- **Kebocoran kunci: TIDAK ADA di repo** — grep repo (di luar node_modules) nihil, tidak ada file `.env` di repo. Catatan: perintah shell awal run ini sempat mencetak 20 karakter pertama kunci dari file api-key.txt ke output tool internal (bukan ke repo/chat/log file); nilai penuh tidak pernah tercetak. Owner dapat meminta kunci pengganti via form akses bila menilai perlu.
- **Status Day-1: SELESAI TERVERIFIKASI.** Sisa menuju submit: Day-2 (9 Des) megafilter + top holders + modul decision-log; gerbang Day-2 malam 9 Des.

## DAY-1 SORE — Run 13.45 WIB (8 Des 2026)

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **270 submission** (live browser, 13.47 WIB, listing https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data) — naik dari 268 (11.46 WIB) dan 267 (11.15 WIB, dossier). Sisa waktu **7d:17h:12m**, status **Submissions Open**. Laju: +3 dalam ±2,5 jam; gelombang besar diperkirakan 48 jam terakhir (dossier §1).

### 2. Endpoint eksklusif Analyst — TERVERIFIKASI SEHARI LEBIH AWAL (tugas Day-2 ditarik maju)
Skrip baru `scripts/test-analyst-endpoints.js` + 2 probe (`probe-holder-coverage.js`, `probe-top-holders-established.js`). Semua lewat env var, kunci tidak pernah tercetak.
| Test | Status | Hasil |
|---|---|---|
| Megafilter Solana pool baru (24 jam, reserve ≥$1.000, newest first) | **200** | 20 pool; pertama "zazu / SOL", dibuat 06:44:54Z (±2 mnt sebelum run), reserve $2.493,09, FDV $4.608,36 (1.307 ms) |
| Token Info by address (zazu) | **200** | name/symbol zazu; **field `holders` yang didokumentasikan TIDAK ADA di respons live** — jangan jadikan sumber holder |
| Top holders (zazu, holders=10) | **200** | 0 baris — token berumur ±2 mnt belum terindeks |
| Top holders, pool ~1 jam (NUT/SOL) | **200** | 0 baris — masih belum terindeks |
| Top holders, token mapan (Blip, trending pool) | **200** | **10 baris; top1 9,32% (label LP), top-10 total 23,52%** — endpoint TERBUKTI membawa data nyata |
| Megafilter `gt_score` | — | **tidak ada di respons live** — perlakukan sebagai opsional, jangan wajibkan |

**Vonis data contract:** megafilter + top holders JALAN (bukan 403 plan-restricted). Celah cakupan: holder data hanya ada untuk token mapan; token segar = "belum terindeks", BUKAN "holder 0". Token Info tidak bisa diandalkan untuk jumlah holder. Ketiganya dicatat sebagai kontrak data di `src/lib/scorer.js`.

### 3. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #3 — grounded + #1 execution)
**Modul scorer baru `src/lib/scorer.js`** (ditarik maju dari rencana Day-3), dibangun di atas kontrak data terverifikasi di atas:
- Skor = likuiditas (skala log $1 rb→$1 jt) + konsentrasi holder (top-10), bobot 60/40.
- **Holder yang belum terindeks diperlakukan sebagai UNKNOWN, bukan 0:** skor komponen null, bobot dinormalisasi ulang ke komponen yang ada, dan celahnya dicatat eksplisit di `dataGaps` agar memo jujur menyatakan apa yang tidak bisa diverifikasi. Sebelum perbaikan ini, tidak ada aturan sama sekali — risiko nyata: token segar akan terskor sebagai "distribusi sempurna".
- **Bukti:** `scripts/test-scorer.js` (4 kasus, angka nyata hari ini) — **ALL OK**: token mapan + likuiditas sehat → skor 77 WATCH; pool mikro likuiditas nyata ($3.837) → skor 45 SKIP; token segar zazu → skor 13 SKIP dengan gap tercatat; tanpa data → INSUFFICIENT_DATA, tanpa crash.
- Catatan jujur: run pertama test gagal pada ekspektasi saya sendiri (kasus uji mencampur reserve NUT dengan holder Blip) — logika scorer tidak diubah; kasus uji diperbaiki dengan memisah dua kasus. Bukti di atas adalah hasil run kedua yang lolos.

### 4. Kebocoran kunci: TIDAK ADA
Grep repo (di luar node_modules): hanya placeholder `.env.example` (`COINGECKO_API_KEY=<redacted>`). `api-key.txt` mode 600, `devnet-keypair.json` mode 600. Semua run hari ini memakai `$(cat ...)` ke env — nilai kunci tidak muncul di output tool mana pun.

### 5. Status gerbang Day-2 (9 Des malam) — diperbarui
| Item gerbang | Status |
|---|---|
| Endpoint CoinGecko dasar | ✅ terbukti 200 (pagi) |
| Endpoint megafilter + top holders (eksklusif Analyst) | ✅ **terbukti sore ini, sehari lebih awal** (dengan catatan cakupan di atas) |
| Modul decision-log Solana (memo write + readback) | ✅ kode siap; write+readback onchain terbukti pagi (seq 1–2) |
| Sisa kerja Day-2 (9 Des) | Lapisan data CoinGecko dirangkai ke loop agen + modul decision-log per keputusan (bukan sekali smoke test) |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka saat ini |

## DAY-2 (Sel 9 Des) — Lapisan data CoinGecko + modul decision-log Solana
**Run eksekutor 13.45 WIB. GERBANG DAY-2: LOLOS.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **315 submission** (live browser, 9 Des 13.48 WIB, listing https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data) — naik dari 270 (8 Des 13.47 WIB), **+45 dalam ±24 jam**. Sisa waktu **6d:17h:11m**, status Submissions Open. Laju naik makin cepat sesuai pola dossier §1 (gelombang besar 48 jam terakhir); jumlah akhir realistis tetap 400–600+.

### 2. Lapisan data CoinGecko — SELESAI (`src/lib/scout.js`)
Pipeline lengkap: megafilter (pool Solana baru 24 jam, reserve ≥$1.000, newest first) → Token Info → top holders (Analyst) → OHLCV 24 jam → scorer. Kegagalan satu langkah enrichment turun jadi celah tercatat (`dataGaps`), bukan mematikan tick.
- **OHLCV terverifikasi** (`scripts/probe-ohlcv.js`): pool mapan LIANG/SOL → 200, **24 candle, +66,48% dalam 24 jam**. Pool segar (<~1 jam) memang belum punya candle — itu celah data yang jujur dicatat, bukan kegagalan endpoint.

### 3. Modul decision-log Solana — SELESAI (`src/lib/solana-log.js`)
`logDecision()` kini modul penuh: bangun memo keputusan ringkas (angka persis dari respons CoinGecko) → kirim memo tx → konfirmasi via polling HTTP `getSignatureStatuses` → **verifikasi readback dari chain SEBELUM** cermin lokal ditulis / aksi apa pun dilakukan. Memo ≤900 byte (batas aman di bawah limit tx Solana); cermin penuh di `logs/decisions.jsonl`.

### 4. Loop agen ujung-ke-ujung — SELESAI & TERVERIFIKASI (`src/agent/index.js`, `npm run test:tick`)
Satu tick: scout → skor → **log keputusan onchain DULU** → baru tulis brief lokal (`logs/briefs/decision-<seq>.json`) sebagai aksi. Dua run uji hari ini: **4 keputusan tercatat onchain (seq 1–4), semuanya finalized + readback cocok**:
| seq | Pool | Skor | Verdict | Signature (awal) |
|---|---|---|---|---|
| 1 | RIDE / SOL | 7 | SKIP | 5ozirb8P… |
| 2 | Q / SOL | 11 | SKIP | 35D75Enh… |
| 3 | BULL / SOL | 32 | SKIP | 445XfSuR… |
| 4 | fg / SOL | 17 | SKIP | 5ZYWBjes… |
Semua 4 pool segar (umur ~0 jam): top holders belum terindeks + OHLCV belum ada — keduanya tercatat sebagai `dataGaps`, skor dinormalisasi ulang ke komponen yang ada (pola Day-1). Saldo wallet devnet: 4,99998 SOL. **Bug yang ditemukan & diperbaiki saat pengujian:** brief sempat tertulis ke `src/logs/briefs/` (path salah) — diperbaiki ke `logs/briefs/`, file dipindah, run ulang terverifikasi.

### 5. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #1 Execution + #3 Grounded)
**Loop agen kini bisa dibuktikan dari satu perintah** (`npm run test:tick`): scout → skor → log onchain → readback → brief, dengan setiap angka tertaut ke endpoint CoinGecko dan setiap celah data tercatat. Kemarin, decision-log masih skrip smoke sekali pakai; hari ini ia modul yang dipakai ulang dengan verifikasi readback sebelum aksi — persis lensa juri trek ini ("does it act reliably on its own, and are its answers grounded in data?"). Regresi: `test:scorer` tetap ALL OK.

### 6. Kebocoran kunci: TIDAK ADA
Grep repo (di luar node_modules): tidak ada nilai kunci; hanya nama header `x-cg-pro-api-key` di `src/lib/coingecko.js` (dibaca dari env). `api-key.txt` mode 600, `devnet-keypair.json` mode 600, tidak ada file `.env` di repo.

### 7. Status gerbang Day-2 (9 Des malam) — LOLOS
| Item gerbang | Status |
|---|---|
| Endpoint CoinGecko dasar | ✅ 200 (8 Des) |
| Endpoint megafilter + top holders (eksklusif Analyst) | ✅ terbukti (8 Des sore) |
| Modul decision-log Solana (memo write + readback) | ✅ terbukti 8 Des + 4 keputusan lagi hari ini |
| Lapisan data CoinGecko dirangkai ke loop agen | ✅ selesai hari ini (`scout.js` + `index.js`) |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka |

### Sisa menuju submit
Day-3 (10 Des): aturan strategi scout + penulis memo due-diligence. Day-4 (11 Des): eksekutor devnet + dashboard pembuktian. Day-5 (12 Des): run end-to-end penuh + README + screenshot. Day-6 (13 Des): hardening + naskah demo. Day-7 (14 Des): mock-judge environment bersih + video demo ≤3 mnt + eskalasi persetujuan owner. Day-8 (15 Des): submit paling lambat 19.00 WIB.

## DAY-3 (Rab 10 Des) — Aturan strategi scout + penulis memo due-diligence
**Run eksekutor 13.45 WIB.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **363 submission** (live browser, 10 Des 13.46 WIB, listing https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data) — naik dari 315 (9 Des 13.48 WIB), **+48 dalam ±24 jam** (sempat terlihat 362 lalu 363 saat pemuatan ulang). Sisa waktu **5d:17h:13m**, status Submissions Open. Laju naik makin cepat sesuai pola dossier §1 (gelombang besar 48 jam terakhir); jumlah akhir realistis tetap 400–600+.

### 2. Aturan strategi scout — SELESAI (`src/lib/flags.js` + `src/lib/scorer.js`)
Pilar ketiga di samping likuiditas + konsentrasi holder: **flag keamanan**, semuanya diturunkan dari field yang terverifikasi live di respons CoinGecko (bukan tebakan):
| Flag | Severity | Ambang |
|---|---|---|
| `top1_dominant` | RED | top holder > 30% |
| `top10_concentrated` | RED | top-10 gabungan > 50% |
| `price_extreme_move` | RED | perubahan 24 jam > +500% atau < −90% |
| `liquidity_thin` | AMBER | reserve < $2.000 |
| `fdv_vs_reserve_high` | AMBER | FDV > 100× reserve |
| `fresh_unverified` | AMBER | umur pool < 1 jam + top holders belum terindeks |
- **Aturan gerbang verdict:** RED flag memaksa SKIP walau skor ≥ 60 (skor tinggi tidak boleh mengalahkan sinyal risiko konkret); AMBER dicatat di memo, verdict mengikuti skor. `verdictReason` kini eksplisit di setiap hasil.
- Perubahan 24 jam (OHLCV) kini masuk ke scorer — sebelumnya dihitung di scout tapi tidak dipakai dalam penilaian.

### 3. Penulis memo due-diligence — SELESAI (`src/lib/memo.js`)
Setiap keputusan kini menghasilkan `logs/briefs/decision-<seq>.md` SETELAH log onchain terkonfirmasi (log-dulu-baru-bertindak dipertahankan): setiap angka di memo mencantumkan endpoint CoinGecko sumbernya, flag + celah data dicantumkan apa adanya, dan struk onchain (seq, signature, slot, tautan explorer devnet) terlampir. Memo ditulis oleh agen sebagai bagian "act", bukan oleh manusia.

### 4. Verifikasi
- `npm run test:strategy` (baru, deterministik, tanpa jaringan): **7/7 LOLOS** — skor hanya-likuiditas pool segar; WATCH bersih token mapan (angka Blip live 8 Des); top1 45% → RED memaksa SKIP walau skor ≥ 60; +800% 24 jam → RED memaksa SKIP; reserve $1.500 → AMBER; tanpa data → INSUFFICIENT_DATA; render memo memuat semua angka + sumber + flag + celah + struk.
- Regresi: `npm run test:scorer` tetap **ALL OK**.
- Tick live (`npm run test:tick`, SCOUT_LIMIT=3): **3 keputusan onchain (seq 5–7), semuanya finalized + readback cocok** — DOWNYAHU/SOL skor 36 SKIP, CAPY/SOL skor 17 SKIP, 2027/SOL skor 35 SKIP; ketiganya pool segar umur 0,01 jam dengan flag AMBER `fresh_unverified` + celah top_holders/OHLCV tercatat; memo .md terbit untuk ketiganya. Saldo wallet devnet: 4,99997 SOL.

### 5. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #3 Grounded + #1 Execution)
**Keputusan agen kini bisa diaudit manusia dari satu file memo**: sebelum hari ini, bukti keputusan hanya JSON mentah + memo onchain ringkas — juri harus merekonstruksi sendiri asal tiap angka. Sekarang tiap memo menampilkan angka, sumber endpoint, flag, dan celah verifikasi dalam satu halaman yang bisa dibaca, dengan struk onchain yang sama nomor urutnya. Diuji: memo decision-5 (DOWNYAHU) memuat reserve $12.085 dari megafilter, FDV $44.717 dari Token Info, flag AMBER, 2 celah, dan signature `3SLBrkUQ…` slot 531457981.

### 6. Kebocoran kunci: TIDAK ADA
Grep repo (di luar node_modules/logs): hanya prosa di BUILD-LOG.md tentang penyimpanan kunci, tanpa nilai. `api-key.txt` mode 600, `devnet-keypair.json` mode 600, tidak ada file `.env` di repo. Semua run hari ini memakai env var — nilai kunci tidak muncul di output tool mana pun.

### 7. Status gerbang & sisa menuju submit
| Item | Status |
|---|---|
| Gerbang Day-2 (9 Des) | ✅ LOLOS (kemarin) |
| Day-3: flag keamanan + memo due-diligence | ✅ selesai + terverifikasi live hari ini |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka |
| Sisa | Day-4 (11 Des): eksekutor devnet + dashboard pembuktian; Day-5 (12 Des): end-to-end + README + screenshot; Day-6 (13 Des): hardening + naskah demo; Day-7 (14 Des): mock-judge + video demo ≤3 mnt + eskalasi persetujuan owner; Day-8 (15 Des): submit paling lambat 19.00 WIB |

## DAY-4 (Kam 11 Des) — Eksekutor devnet + dashboard pembuktian
**Run eksekutor 13.45 WIB.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **443 submission** (live browser, 11 Des 13.46 WIB) — naik dari 363 (10 Des), **+80 dalam ±24 jam**, laju tercepat sejauh ini (270→315→363→443). Sisa waktu **4d:17h:13m**, Submissions Open. Gelombang 48 jam terakhir belum mulai; jumlah akhir realistis kini condong ke ujung atas 400–600+.

### 2. Eksekutor devnet — SELESAI (`src/lib/executor.js`)
Setelah keputusan terlog onchain + brief/memo terbit, eksekutor mencatat aksi sebagai tx Solana KEDUA yang mereferensikan signature keputusan: WATCH = paper allocation devnet (transfer 0,001 SOL ke diri sendiri + memo aksi), SKIP/INSUFFICIENT_DATA = memo `no_trade` (keheningan tidak bisa diaudit). Slot aksi wajib > slot keputusan, ditegakkan di kode.
- `npm run test:executor` (baru, deterministik): **6/6 LOLOS** — kebijakan verdict→aksi, memo aksi mereferensikan keputusan + ≤900B, pairing dashboard proven/pre-executor/VIOLATED.
- Regresi: `test:strategy` 7/7, `test:scorer` ALL OK.

### 3. Dashboard pembuktian — SELESAI (`src/lib/dashboard.js`, `scripts/dashboard.js`)
Replay dari Solana RPC untuk wallet agen (BUKAN dari mirror lokal): decode semua memo sentinel-solana, pasangkan keputusan↔aksi per seq, cek invarian log-dulu (slot aksi > slot keputusan + decisionSig cocok). `npm run dashboard` (server :4173) atau `npm run dashboard:export` → `dashboard/index.html`.
- **Bukti live:** export hari ini: **pairs=19, proven=12** (seq 8–19), seq 1–7 `pre-executor` (sebelum eksekutor ada), **0 VIOLATED**. RPC publik sempat 429 saat replay — retry bawaan web3.js menanganinya, export tetap selesai.

### 4. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #2 otonom + #3 grounded)
**Scout kini benar-benar menghasilkan WATCH yang jujur.** Diagnosis dari data: seq 1–13 SEMUA SKIP karena megafilter newest-first hanya menampilkan pool berumur menit (reserve mikro, holder belum terindeks, OHLCV kosong) — jalur WATCH/eksekusi tidak pernah terbukti live. Iterasi terukur hari ini:
1. Ranking reserve-desc dalam halaman: skor naik (25/2/6 → 47/31/21) tapi tetap SKIP.
2. Jendela umur 1–24 jam + reserve ≥$10 rb: WATCH pertama live (seq 14–16, paper allocation finalized) — **tapi cacat kejujuran ditemukan**: pool migrasi reserve raksasa ($1,8 M) skor **100 dari likuiditas saja** saat holder belum terindeks, dan bukan long-tail.
3. Perbaikan: `reserve_in_usd_max=500000` (tetap long-tail) + **cap skor 75 bila konsentrasi holder belum terverifikasi**.
- **Hasil akhir terverifikasi live:** seq 17–19 MOONCAT/SOL 70, MCU/USDC 69, MCU/SOL 69 — ketiganya WATCH + paper_allocation finalized (slot aksi 531818396/424/460), celah top_holders tetap tercatat jujur di memo. Total hari ini 12 keputusan+aksi onchain (seq 8–19), saldo devnet ±4,9999 SOL.

### 5. Kebocoran kunci: TIDAK ADA
Grep pola kunci di repo (di luar node_modules/logs): nihil. `api-key.txt` + `devnet-keypair.json` mode 600, tidak ada `.env` di repo, kunci hanya lewat env var.

### 6. Status & sisa menuju submit
| Item | Status |
|---|---|
| Day-4: eksekutor devnet + dashboard pembuktian | ✅ selesai + terverifikasi live (12 proven) |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka |
| Sisa | Day-5 (12 Des): run end-to-end penuh + README lengkap + screenshot; Day-6 (13 Des): hardening + naskah demo; Day-7 (14 Des): mock-judge environment bersih + video demo ≤3 mnt + eskalasi persetujuan owner; Day-8 (15 Des): submit paling lambat 19.00 WIB |

## DAY-5 (Jum 12 Des) — Run end-to-end penuh + README lengkap + screenshot
**Run eksekutor 13.45 WIB.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **559 submission** (live browser, 12 Des 13.50 WIB) — naik dari 443 (11 Des), **+116 dalam ±24 jam**, laju tercepat sejauh ini (270→315→363→443→559). Sisa waktu **3d:17h:8m**, Submissions Open. Sudah melewati ujung bawah estimasi akhir dossier (400–600+) tiga hari sebelum tenggat; gelombang 48 jam terakhir belum mulai. Diferensiasi audit onchain makin menentukan — bukan alasan mundur.

### 2. Run end-to-end penuh — TERVERIFIKASI LIVE (seq 20–25)
- Tick utama (SCOUT_LIMIT=3): **seq 20 USFF/SOL WATCH 90** (reserve $299.334, top-10 holder 1,16%, tanpa celah data) + paper_allocation finalized; **seq 21 UOF/SOL SKIP 42** dan **seq 22 BEAT/SOL SKIP 42**, keduanya RED `top1_dominant` + `top10_concentrated` (top holder 71,85% / 81,28%) + no_trade finalized. Semua readback cocok.
- Tick verifikasi dedupe (di bawah): seq 24–25, dua pool BEAT/SOL berbeda alamat pool DAN token (simbol sama, token copycat berbeda) — verdict berlawanan (SKIP 40 RED 86,48% vs WATCH 78 top-10 2,70%): bukti penilaian per-alamat, bukan per-simbol.
- Dashboard diekspor ulang dari RPC: **pairs=25, proven=18, pre-executor=7 (seq 1–7), 0 VIOLATED**. Saldo devnet ±4,9998 SOL.

### 3. README lengkap + screenshot — SELESAI
README ditulis ulang penuh (±10 KB): masalah + alur 5 langkah, 3 screenshot asli (`docs/screenshots/dashboard.png`, `memo-watch.png` seq 23, `memo-skip-red-flags.png` seq 24 — dirender dari file memo/dashboard nyata, di-QA visual), Setup, Run, Tests, **How CoinGecko API is used** (tabel endpoint persis + rumus skor + flag + catatan kontrak data terverifikasi), **How Solana is used** (memo log, aksi devnet, replay dashboard, polling HTTP), arsitektur, status 12 Des, limitasi jujur, atribusi CoinGecko, dan pengungkapan proyek-baru (pola Sentinel Hedera diadaptasi, semua kode Solana+CoinGecko baru 8–15 Des).

### 4. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #1 Execution + #2 otonom + #3 grounded)
Tiga cacat nyata ditemukan dari menjalankan produk seperti juri, semuanya diperbaiki + diuji hari ini juga:
1. **Jalur setup README rusak (pola #1):** README menyuruh `cp .env.example .env` + isi kunci, tetapi TIDAK ADA kode yang memuat `.env` — juri yang mengikuti README persis gagal `COINGECKO_API_KEY is not set`. Perbaikan: `src/lib/env.js` loader .env nol-dependensi (env asli selalu menang, nilai tidak pernah dilog), terpasang di klien CoinGecko + config + smoke Solana. Bukti: `test:env` 8/8 PASS; smoke CoinGecko dengan kunci HANYA di `.env` (dihapus dari environment) → 3/3 status 200, lalu `.env` dihapus lagi. (Percobaan `env -i` pertama gagal fetch karena variabel proxy VM ikut terhapus — bukan cacat produk; diulang dengan proxy dipertahankan.)
2. **Agen memutuskan pool yang sama berulang (pola #2):** seq 23 = USFF pool yang sama persis dengan seq 20. Perbaikan: dedupe per alamat pool dari cermin keputusan (`decidedPoolAddresses` + `selectFreshPools`); scout mengambil halaman megafilter teranking, membuang yang sudah diputuskan, enrichment hanya untuk pool segar (hemat panggilan API). Bukti: `test:dedupe` 6/6 PASS; tick live berikutnya memilih pool segar (seq 24–25) dengan `alreadyDecidedPools: 22`.
3. **Label memo tidak jujur (pola #3):** memo pool berumur 1,38 jam mengklaim "24 candles". Perbaikan: jumlah candle OHLCV sebenarnya diteruskan ke memo ("Price change (OHLCV window) … N hourly candle(s), window = pool lifetime up to 24h"). Bug turunan (`c.ohlcvCandles` vs `candidate.ohlcvCandles`) tertangkap dari memo live seq 23–24, diperbaiki + asersi regresi di `test:strategy`.
- Regresi penuh: `test:env`, `test:scorer`, `test:strategy` 7/7, `test:executor` 6/6, `test:dedupe` 6/6 — semua LOLOS.

### 5. Kebocoran kunci: TIDAK ADA
Pencarian nilai kunci persis di seluruh file repo (di luar node_modules/logs): nihil. Tidak ada `.env` tertinggal di repo; `api-key.txt` + `devnet-keypair.json` mode 600; `.env.example` hanya placeholder.

### 6. Status & sisa menuju submit
| Item | Status |
|---|---|
| Day-5: end-to-end + README + screenshot | ✅ selesai + terverifikasi live hari ini |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka |
| Sisa | Day-6 (13 Des): hardening (loop otonom `--loop`/jadwal tick + naskah demo); Day-7 (14 Des): mock-judge environment bersih + video demo ≤3 mnt + eskalasi persetujuan owner; Day-8 (15 Des): submit paling lambat 19.00 WIB setelah persetujuan owner. Paket submit juga butuh repo GitHub publik + tautan demo — langkah owner di gerbang 14 Des |

## DAY-6 (Sab 13 Des) — Hardening: loop otonom + retry/timeout + naskah demo
**Run eksekutor 13.45 WIB.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **661 submission** (live browser, 13 Des 13.47 WIB) — naik dari 559 (12 Des), **+102 dalam ±24 jam** (270→315→363→443→559→661). Sisa waktu **2d:17h:12m**, Submissions Open. Gelombang 48 jam terakhir dimulai hari ini; diferensiasi audit onchain + otonomi nyata adalah pembeda yang dikejar.

### 2. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #2 otonom + lensa trek "acts reliably on its own")
Dua kelemahan nyata yang diakui README sendiri diperbaiki + dibuktikan:
1. **Agen belum otonom:** README kemarin menulis "One tick per invocation; schedule it with cron" — manusia yang menjalankan ulang bukan agen otonom di mata juri. Perbaikan: `src/lib/loop.js` + `npm run tick:loop` (`--interval`, `--max-ticks`, `--limit`): tick sekuensial (tidak pernah tumpang tindih), tick gagal TIDAK membunuh loop (backoff 2×/4×/maks 8×), berhenti bersih via Ctrl-C/SIGTERM.
2. **Klien CoinGecko bisa menggantung selamanya:** fetch tanpa timeout dan tanpa retry — satu 429/hang = agen mati/menggantung. Perbaikan: timeout per request (default 15 dtk, `CG_TIMEOUT_MS`) + retry 429/5xx/network dengan backoff menghormati `Retry-After` (dibatasi 10 dtk); status non-transien (400/401/404) langsung kembali agar tercatat sebagai celah data.
- Bukti deterministik: `npm run test:loop` **13/13 PASS** (maxTicks, non-overlap, backoff, stop, parseArgs, retry 429/500/network, tanpa retry 400, timeout request menggantung).
- **Bukti live:** `--loop --interval=5 --max-ticks=2 --limit=1` berjalan tanpa campur tangan: seq **26 OKDT/USDT SKIP 46** (reserve $205.676 tapi top holder 99,96% — RED override) lalu seq **27 NBR/SOL SKIP 41**, `LOOP DONE ticksSucceeded=2`. Dashboard diekspor ulang dari RPC: **pairs=27, proven=20, pre-executor=7, 0 VIOLATED**; screenshot dashboard diperbarui (20/27, di-QA visual).
- Regresi penuh: test:env, test:scorer, test:strategy 7/7, test:executor 6/6, test:dedupe 6/6, test:loop 13/13 — semua LOLOS.

### 3. Naskah demo + paket submit (persiapan gerbang 14 Des)
- `docs/DEMO-SCRIPT.md`: naskah video ≤3 menit per beat waktu (0:00 masalah → 0:25 CoinGecko → 0:55 tick loop live → 1:45 memo grounded WATCH/SKIP → 2:20 dashboard proof), perintah persis di kamera, checklist pra-rekam (jangan tampilkan `.env`/kunci), fallback jujur bila tick lambat/RPC 429.
- `docs/SUBMIT-PACK-DRAFT.md`: field submit siap tempel (nama, tagline, deskripsi, How CoinGecko, How Solana, pengungkapan proyek-baru) + checklist pra-submit; dua placeholder tersisa = repo GitHub publik + tautan video, keduanya langkah owner di gerbang 14 Des.
- README diperbarui: cara loop, test:loop, arsitektur loop/retry, status 13 Des (27 keputusan, 20 proven), limitasi one-tick dicabut.

### 4. Kebocoran kunci: TIDAK ADA
Grep nilai kunci persis di repo (di luar node_modules/logs): bersih. Tidak ada `.env` di repo; `api-key.txt` + `devnet-keypair.json` mode 600; `.env.example` hanya placeholder. Repo belum git — pembuatan repo GitHub publik adalah langkah owner 14 Des.

### 5. Status & sisa menuju submit
| Item | Status |
|---|---|
| Day-6: hardening + naskah demo | ✅ selesai + terverifikasi live (loop 2 tick, 20/27 proven) |
| Descope trigger (dossier §6.2) | Belum terpicu — tidak ada blocker terbuka |
| Sisa | Day-7 (14 Des): **mock-judge environment bersih dari README saja** + rekam video demo ≤3 mnt + eskalasi persetujuan owner (termasuk repo GitHub publik); Day-8 (15 Des): submit paling lambat 19.00 WIB setelah persetujuan owner |

## DAY-7 (Sen 14 Des) — GERBANG MOCK-JUDGE: LOLOS + video demo + eskalasi owner
**Run eksekutor 13.45 WIB.**

### 1. Pantau lawan #1 — jumlah submission trek AI Agents
- **745 submission** (live browser, 14 Des 13.47 WIB) — naik dari 661 (13 Des), **+84 dalam ±24 jam** (270→315→363→443→559→661→745). Sisa waktu **1d:17h:12m**, Submissions Open. Tenggat keras kita tetap submit paling lambat **15 Des 19.00 WIB** setelah persetujuan owner (bukan mepet 23.59 UTC).

### 2. Mock-judge environment bersih, README saja — LOLOS
Salinan bersih repo (tanpa `node_modules`, `logs/`, keypair, `.env`) dijalankan persis mengikuti README:
- `npm install` OK; `cp .env.example .env` + kunci diisi → smoke CoinGecko 200 (ping, SOL price, trending pools 20).
- Semua tes deterministik LOLOS: test:env, test:scorer, test:strategy 7/7, test:executor 6/6, test:dedupe, test:loop, + test:dashboard baru 6/6 (di bawah).
- Smoke Solana sebagai juri segar: keypair baru terbuat, faucet RPC tertutup (410) → pesan `SMOKE BLOCKED` jelas + README mengarahkan ke faucet.solana.com. Ini jalur yang memang terdokumentasi, bukan crash.
- Tick live dari salinan bersih (wallet terdanai): **seq 28 XMR/USDT SKIP 54** — reserve $498.480 tapi top holder **99,99%** (RED `top1_dominant` + `top10_concentrated`, FDV 178× reserve); memo + no_trade finalized, readback cocok. Dashboard export ulang dari RPC: **pairs=28, proven=21, pre-executor=7, 0 VIOLATED**. Log runtime disinkronkan balik ke repo utama; salinan bersih (berisi salinan `.env`/keypair) **dihapus** setelahnya.

### 3. PERBAIKAN TERUKUR HARI INI (dossier §4 pola #1 Execution + #6 cerita demo)
**Dashboard bukti kini bisa diverifikasi juri dengan nol setup.** Cacat yang ditemukan mock-judge: dashboard me-replay wallet dari keypair lokal — juri segar (keypair baru/kosong) melihat **pairs=0**, dan tanpa file keypair sama sekali dashboard crash. Bukti justru harus paling mudah dicek. Perbaikan `scripts/dashboard.js`: resolusi wallet `--wallet <pubkey>` > `AGENT_WALLET` > **wallet agen terpublikasi (default)**; tanpa keypair dan tanpa dana, export di salinan bersih kini menghasilkan **pairs=27→28, proven=20→21** (sebelumnya 0). `test:dashboard` 6/6 mengunci urutan resolusi + penolakan pubkey invalid. README + screenshot dashboard (21/28) + status 14 Des diperbarui.

### 4. Video demo ≤3 menit — SELESAI
`demo-video.mp4` (gitignored, untuk diupload owner): **122,8 detik, 1920×1080, narasi Inggris** (Piper lokal gratis — Edge-TTS terhalang sertifikat proxy, dialihkan tanpa kredit bersama), 6 segmen sesuai `docs/DEMO-SCRIPT.md` dengan angka terbaru: masalah → CoinGecko megafilter/flags → tick live seq 28 → memo WATCH 90 → memo SKIP RED → dashboard proof 28/21/0. Frame QA visual: tidak ada `.env`/kunci/keypair di frame mana pun; glif bullet/panah yang sempat tofu diperbaiki dan dirender ulang.

### 5. Kebocoran kunci: TIDAK ADA
Pencarian nilai kunci persis di seluruh repo (di luar node_modules): nihil. Tidak ada `.env` di repo; `api-key.txt` + `devnet-keypair.json` mode 600; `.env.example` hanya placeholder; `demo-video.mp4` masuk `.gitignore`.

### 6. Paket submit + eskalasi persetujuan owner (gerbang hari ini)
`docs/SUBMIT-PACK-DRAFT.md` diperbarui angka 14 Des (28/21/0) + checklist mock-judge/README tercentang. **Sisa persis tiga langkah owner, disiapkan sampai satu duduk:**
1. **Setujui submit** Sentinel Solana ke trek AI Agents (atau tolak — keputusan owner).
2. **Repo GitHub publik** atas nama owner (isi repo ini; `.env`/keypair/`logs/` sudah gitignored, grep kunci bersih) → kirim URL-nya.
3. **Upload `demo-video.mp4`** (YouTube/Drive publik) → kirim tautannya.
Setelah ketiganya: BMW submit di Superteam Earn **paling lambat 15 Des 19.00 WIB** + verifikasi halaman + simpan bukti. Pengumuman hasil 22 Des → pemantauan + klaim bila menang.
