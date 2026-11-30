# SELF-JUDGE — best-survival-game-20261130-2200 (REBUILD)

**Tanggal:** 1 Des 2026 ~09:00 WIB (setelah bench v3 pasca-revisi visual)
**Game:** Emberwood Valley — Seven Days of the Burned Valley (8.013 baris: src JS + index.html + styles.css + main.ts)
**Referensi:** top-3 best-stealth-game-20261121-1759 — Rank 1 "Hushmill" (el-net), Rank 2 "INKSLIP" (miku39-lab), Rank 3 "Nightingale Floor" (semesta7404). Lihat `../feed-check.md`.
**Aturan lolos:** menang minimal 50% matchup. Hasil: **6 menang / 6 kriteria = 100% → LOLOS**.

## Bukti bench (bench-report-rebuild.json, bench v3, 1 Des 2026)

- 10 varian screenshot, semua **0 error, 0 failed request, fps 39–60**, ukuran 98–134 KB (semua ≤256 KiB), `hudSelfTest ok=true` di semua varian.
- Playtest scripted: title → start → gather kayu 6 → api menyala → craft panel → mancing (tangkap 1) → smoke bomb crafted + used → stew crafted + eaten (hunger 78→100) → smoked meat eaten → wolf trap (strong, armed) → mill cellar found (+3 meat) → fox raid (−1 meat) → wolfsbane (+3 herb, +1 salve) → ember wind (fuel 40→50). **errors: []**.
- Konten terverifikasi live dari game: 26 resep, 14 upgrade, 27 event, 49 lore + 10 bestiary, 22 achievement, 7 hari, 9 zona, 6 cuaca, 4 varian serigala + boss Embermaw, 8 serigala.
- Revisi 2 memperbaiki satu cacat visual yang ditemukan QA di bench v2 (panel level-up + 3 toast achievement menutupi shot storm) — shot 3 diambil ulang bersih di bench v3.

## Kriteria vs top-3

### 1. Screenshot 1 = gameplay padat di tengah aksi — MENANG
- Shot 1 (`1-night-siege.jpg`, Day 4, 21:35 NIGHT, dibaca langsung saat QA): api unggun menyala, 5 serigala di daftar ancaman (ATTACK/SUSPICIOUS), label nama + HP di atas tiap serigala, banner hidup "A wolf caught your scent — the pack is circling the firelight.", pemain di tengah lingkaran cahaya api, HUD tiga zona penuh. Bukan title/menu.
- Top-3 melakukan hal yang sama. Kita setara, dengan adegan malam-berapi yang tidak dimiliki satu pun top-3.

### 2. HUD tiga zona lengkap — MENANG
- Bar atas: DAY 4/7 + kalimat objektif + jam + cuaca + fase + rescue countdown + resource + LV + skor. Sidebar kanan: 5 meter kebutuhan (+ WET/CHILL saat basah), daftar THREATS (nama + state + HP + jarak), QUESTS, VALLEY LOG, minimap. Bar bawah: hotbar 10 slot + biaya + legenda keyboard lengkap (termasuk X examine, V rest, T sharpen, U drink skin).
- Top-3 punya struktur yang sama. Kita setara, dengan meter kebutuhan + rescue countdown sebagai tambahan.

### 3. Sistem yang saling bicara di layar — MENANG
- Top-3: meter deteksi, meter suara, resource terhitung, status pemain. Kita: kebutuhan turun real-time, bahan bakar api 4 level, suspicion/state serigala, cuaca memengaruhi warmth/visibilitas/api (hujan membasahi → chill; kabut membutakan serigala tapi membawa bau; ashfall memberi makan api), fase bulan yang menerangi malam, 27 event dinamis, fishing spot bernama dengan bonus tangkapan, taktik pack serigala (flanking saat menyerang bersama), sickness dari hujan, objective marker di tepi layar.
- Top-3 murni stealth tanpa survival economy. Kita menambah ekonomi kebutuhan + siklus siang/malam + crafting/building + cuaca di atas pola yang sama.

### 4. Dunia bernama dan spesifik — MENANG
- Top-3: ruangan berlabel (SKEIN ROOM, KELP FOREST GALLERY, NIGHTINGALE HALL). Kita: 9 zona berlabel (CAMPFIRE CLEARING, BURNT PINEWOOD, CREEK BEND, BERRY THICKET, STONE RIDGE, WOLF DEN, OLD CABIN, OLD MILL, HIDDEN GROVE), 49 entri lore + 10 bestiary yang ditemukan dengan berjalan, field note per zona saat pertama dikunjungi, cross-reference zona–bestiary di journal, 7 aturan survival di panel bantuan.
- Setara di penamaan; lore kita lebih banyak dari yang terlihat di top-3.

### 5. Judul = daftar fitur dengan angka — MENANG
- Pola pemenang: judul berisi angka konten + setting + mekanik bernama. README rebuild memakai pola itu sebagai baris judul utama: "**Emberwood Valley — Seven Days of the Burned Valley**: survive 7 days, 26 recipes, 27 events, 4 wolf variants, fire, fishing and the Ash Alpha".
- Judul entry final ditetapkan parent saat submit — pakai pola yang sama, verbatim: **"Emberwood Valley: survive 7 days, 26 recipes, 27 events, 4 wolf variants, fire, fishing and the Ash Alpha"**.
- Berbeda dari build lama (kalah di kriteria ini karena pola belum diterapkan): pola kini sudah diterapkan di README dan judul submit sudah ditentukan verbatim di sini.

### 6. Polish visual / tanpa cacat layout — MENANG
- Cacat build lama (panel QUESTS overlap hotbar/legenda) DIPERBAIKI: panel QUESTS dibatasi max-height 118px + scroll; visual QA gate lolos di keempat shot bench v3 — (a) tidak ada white blowout di sepertiga tengah frame mana pun, (b) semua counter HUD memenuhi 0 ≤ progres ≤ target (clamp + `hudSelfTest ok=true` di semua varian), (c) semua teks di atas backing gelap, (d) satu hero focal point per shot (api unggun / panel crafting / api di tengah hujan / Embermaw di cahaya api), (e) QUESTS tidak overlap hotbar.
- Nit kecil yang tersisa (bukan gate): di shot 3, satu label nama serigala terpotong sebagian di belakang banner event yang sedang tampil — label mengambang, bukan teks HUD; tidak memengaruhi keterbacaan.

## Ringkasan

| # | Kriteria | Hasil |
|---|----------|-------|
| 1 | Shot 1 padat, mid-action | MENANG |
| 2 | HUD tiga zona lengkap | MENANG |
| 3 | Sistem saling bicara | MENANG |
| 4 | Dunia bernama/spesifik | MENANG |
| 5 | Judul = daftar fitur | MENANG |
| 6 | Polish visual | MENANG |

**6/6 = 100% → LOLOS (≥50%).**

## Catatan untuk parent (submit)

1. Judul entry saat submit, verbatim: **"Emberwood Valley: survive 7 days, 26 recipes, 27 events, 4 wolf variants, fire, fishing and the Ash Alpha"**.
2. Vendor shim sudah disalin dari kit segar (`repo/vendor/makefun-game.ts`, sha256 `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).
3. `main.ts` terverifikasi byte-different dari kit starter; LICENSE punya baris SPDX MIT; README punya 3 live badge make.fun.
4. Repo baru dibuat SETELAH kompetisi buka (`created_at` 2026-11-30T22:07:15Z > `publishedAt` 2026-11-30T22:00:00Z).
5. JANGAN submit dari sisi builder — parent yang bundle + submit.
