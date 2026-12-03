import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { PageBody, PageHeader } from "@/components/Shell";
import { Button, Card, Field, Input, Pill, SectionHeading, Td, Th } from "@/components/ui";
import { addDays, d, iso, monthKey, num, parseISO, rupiah, TODAY, ymLabel } from "@/lib/format";
import { useApp } from "@/lib/store";

const COMPANY = "PT LOGAM BUMI SANTOSA — Site Golo Mori";

let appPeriod: { from: string; to: string } = { from: "", to: "" };

function buildSheet(
  title: string,
  headers: string[],
  rows: any[][],
  moneyCols: number[],
  dateCols: number[],
) {
  const wsData: any[][] = [
    [COMPANY],
    [title],
    [`Periode: ${d(parseISO(appPeriod.from))} s/d ${d(parseISO(appPeriod.to))}`],
    [],
    headers,
    ...rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const headerRow = 5;
  const firstDataRow = headerRow + 1;
  const lastRow = wsData.length;
  ws["!cols"] = headers.map((h) => ({ wch: Math.max(10, h.length + 4) }));
  ws["!cols"][0] = { wch: 16 };

  for (let c = 0; c < headers.length; c++) {
    const cell = ws[`${String.fromCharCode(65 + c)}${headerRow}`];
    if (cell) {
      cell.s = {
        font: { bold: true, color: { rgb: "FFFFFFFF" }, sz: 11 },
        fill: { fgColor: { rgb: "00274E" }, patternType: "solid" },
        alignment: { horizontal: "center", vertical: "center", wrapText: true },
        border: {
          top: { style: "thin", color: { rgb: "00274E" } },
          bottom: { style: "thin", color: { rgb: "00274E" } },
          left: { style: "thin", color: { rgb: "00274E" } },
          right: { style: "thin", color: { rgb: "00274E" } },
        },
      };
    }
  }

  for (let r = firstDataRow; r <= lastRow; r++) {
    for (let c = 0; c < headers.length; c++) {
      const cell = ws[`${String.fromCharCode(65 + c)}${r}`];
      if (!cell) continue;
      cell.s = {
        font: { sz: 10 },
        alignment: { vertical: "center", wrapText: true },
        border: {
          top: { style: "thin", color: { rgb: "BFBFBF" } },
          bottom: { style: "thin", color: { rgb: "BFBFBF" } },
          left: { style: "thin", color: { rgb: "BFBFBF" } },
          right: { style: "thin", color: { rgb: "BFBFBF" } },
        },
      };
      if (moneyCols.includes(c)) {
        cell.s!.alignment = { ...cell.s!.alignment, horizontal: "right" };
        if (cell.t === "n") {
          cell.z = '"Rp "#,##0';
        }
      }
      if (dateCols.includes(c)) {
        cell.s!.alignment = { ...cell.s!.alignment, horizontal: "center" };
      }
      if (c === 0) {
        cell.s!.alignment = { ...cell.s!.alignment, horizontal: "left" };
      }
    }
  }

  for (let r = 1; r <= 3; r++) {
    const cell = ws[`A${r}`];
    if (cell) {
      cell.s = {
        font: { bold: true, sz: r === 1 ? 14 : 11, color: { rgb: "00274E" } },
        alignment: { horizontal: "left", vertical: "center" },
      };
    }
  }
  ws["!freeze"] = `A${firstDataRow}`;
  return ws;
}

export default function LaporanExport() {
  const app = useApp();
  appPeriod = app.period;
  const { from, to } = app.period;

  /* Lookup master data dari store (sinkron dengan data transaksi), bukan array statis */
  const cName = (id: string) => app.customers.find((c) => c.id === id)?.name ?? "-";
  const cMod = (id: string) => app.commodities.find((c) => c.id === id)?.name ?? "-";
  const vPlate = (id: string) => app.vehicles.find((v) => v.id === id)?.plate ?? "-";
  const dName = (id: string) => app.drivers.find((d) => d.id === id)?.name ?? "-";

  const invNoOf = (r: { invoiceId?: string | null }) =>
    r.invoiceId ? app.invoices.find((i) => i.id === r.invoiceId)?.no ?? "-" : "-";
  const invStatusLabel = (i: { id: string }) => {
    const st = app.computedStatus(i as any);
    if (st === "Lunas") return "Dibayar (Lunas)";
    if (st === "Bayar Sebagian") return "Dibayar (Sebagian)";
    return st;
  };
  const sjStatusLabel = (r: { invoiceId?: string | null; receiptId?: string | null; status: string }) => {
    if (r.receiptId) return "Bayar Cash";
    if (r.invoiceId) {
      const inv = app.invoices.find((i) => i.id === r.invoiceId);
      return inv && app.computedStatus(inv) === "Lunas" ? "Diinvoice (Lunas)" : "Diinvoice";
    }
    return r.status;
  };


  const sjList = useMemo(
    () =>
      app.sj
        .filter((s) => s.date >= from && s.date <= to && s.status !== "Batal")
        .sort((a, b) => a.no.localeCompare(b.no)),
    [app.sj, from, to],
  );
  const invoiceList = useMemo(
    () =>
      app.invoices
        .filter((i) => i.date >= from && i.date <= to)
        .sort((a, b) => a.no.localeCompare(b.no)),
    [app.invoices, from, to],
  );
  const bankTxList = useMemo(
    () => app.bankTx.filter((t) => t.date >= from && t.date <= to),
    [app.bankTx, from, to],
  );

  const sjStats = useMemo(() => {
    const count = sjList.length;
    const value = sjList.reduce((s, r) => s + r.volume * r.trips * r.price, 0);
    const pending = sjList.filter((r) => !r.invoiceId && !r.receiptId).length;
    return { count, value, pending };
  }, [sjList]);

  const invStats = useMemo(() => {
    const count = invoiceList.length;
    const total = invoiceList.reduce((s, i) => s + i.total, 0);
    const dpp = invoiceList.reduce((s, i) => s + i.dpp, 0);
    const ppn = invoiceList.reduce((s, i) => s + i.ppn, 0);
    const lunas = invoiceList.filter((i) => i.status === "Lunas").length;
    return { count, total, dpp, ppn, lunas };
  }, [invoiceList]);

  const kasStats = useMemo(() => {
    const masuk = bankTxList.filter((t) => t.direction === "in").reduce((s, t) => s + t.amount, 0);
    const keluar = bankTxList.filter((t) => t.direction === "out").reduce((s, t) => s + t.amount, 0);
    return { masuk, keluar, saldo: masuk - keluar, count: bankTxList.length };
  }, [bankTxList]);

  const finStats = useMemo(() => {
    const omzet = sjList.reduce((s, r) => s + r.volume * r.trips * r.price, 0);
    const dibayar = app.payments
      .filter((p) => p.date >= from && p.date <= to)
      .reduce((s, p) => s + p.amount, 0);
    const piutang = invoiceList.reduce((s, i) => s + app.outstandingOf(i), 0);
    return { omzet, dibayar, piutang };
  }, [sjList, invoiceList, app, from, to]);

  /* ---------- Laporan Mingguan / Bulanan ---------- */
  const [reportMode, setReportMode] = useState<"mingguan" | "bulanan">("bulanan");

  const weekKey = (dateStr: string) => {
    const dt = parseISO(dateStr);
    const offset = (dt.getDay() + 6) % 7; // Senin = 0
    return iso(addDays(dt, -offset));
  };

  const reportBuckets = useMemo(() => {
    const keyOf = reportMode === "bulanan" ? (s: string) => monthKey(s) : (s: string) => weekKey(s);
    type Bucket = {
      key: string;
      label: string;
      omzet: number;
      terkirim: number;
      diinvoice: number;
      belumDiinvoice: number;
      belumLunas: number;
      lunas: number;
    };
    const map = new Map<string, Bucket>();
    const ensure = (k: string): Bucket => {
      if (!map.has(k)) {
        const label =
          reportMode === "bulanan"
            ? ymLabel(k)
            : `Minggu ${d(parseISO(k))}`;
        map.set(k, { key: k, label, omzet: 0, terkirim: 0, diinvoice: 0, belumDiinvoice: 0, belumLunas: 0, lunas: 0 });
      }
      return map.get(k)!;
    };
    for (const r of sjList) {
      const b = ensure(keyOf(r.date));
      b.omzet += r.volume * r.trips * r.price;
      if (r.status === "Terkirim") b.terkirim++;
      if (r.invoiceId) b.diinvoice++;
      else if (!r.receiptId) b.belumDiinvoice++;
    }
    for (const i of invoiceList) {
      const b = ensure(keyOf(i.date));
      if (app.outstandingOf(i) > 0) b.belumLunas++;
      else b.lunas++;
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sjList, invoiceList, reportMode, app]);

  const reportTotals = useMemo(() => {
    return reportBuckets.reduce(
      (acc, b) => ({
        omzet: acc.omzet + b.omzet,
        terkirim: acc.terkirim + b.terkirim,
        diinvoice: acc.diinvoice + b.diinvoice,
        belumDiinvoice: acc.belumDiinvoice + b.belumDiinvoice,
        belumLunas: acc.belumLunas + b.belumLunas,
        lunas: acc.lunas + b.lunas,
      }),
      { omzet: 0, terkirim: 0, diinvoice: 0, belumDiinvoice: 0, belumLunas: 0, lunas: 0 },
    );
  }, [reportBuckets]);

  const exportReport = () => {
    const rows = reportBuckets.map((b) => [
      b.label,
      b.omzet,
      b.terkirim,
      b.diinvoice,
      b.belumDiinvoice,
      b.belumLunas,
      b.lunas,
    ]);
    const ws = buildSheet(
      `LAPORAN ${reportMode.toUpperCase()}`,
      ["Periode", "Omzet (Rp)", "SJ Terkirim", "SJ Sudah Diinvoice", "SJ Belum Diinvoice", "SJ Belum Lunas", "SJ Sudah Lunas"],
      rows,
      [1],
      [],
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, reportMode === "bulanan" ? "Bulanan" : "Mingguan");
    XLSX.writeFile(wb, `Laporan_${reportMode}_${from}_s.d._${to}.xlsx`);
    app.toast("Laporan diekspor", `Mode ${reportMode}`, "success");
  };

  const sjPreview = sjList.map((r) => ({
    no: r.no,
    tanggal: d(parseISO(r.date)),
    pelanggan: cName(r.customerId),
    komoditas: cMod(r.commodityId),
    volume: num(r.volume * r.trips),
    nilai: rupiah(r.volume * r.trips * r.price),
    invoice: invNoOf(r),
    status: sjStatusLabel(r),
    kendaraan: vPlate(r.vehicleId),
    sopir: dName(r.driverId),
  }));
  const invPreview = invoiceList.map((i) => ({
    no: i.no,
    tanggal: d(parseISO(i.date)),
    jatuhTempo: d(parseISO(i.dueDate)),
    pelanggan: cName(i.customerId),
    dpp: rupiah(i.dpp),
    ppn: rupiah(i.ppn),
    total: rupiah(i.total),
    status: invStatusLabel(i),
  }));
  const kasPreview = bankTxList.map((t) => {
    const acc = app.accounts.find((a) => a.id === t.accountId);
    return {
      tanggal: d(parseISO(t.date)),
      rekening: acc ? `${acc.code} — ${acc.name}` : "-",
      deskripsi: t.desc,
      kategori: t.category,
      masuk: t.direction === "in" ? rupiah(t.amount) : "-",
      keluar: t.direction === "out" ? rupiah(t.amount) : "-",
    };
  });

  const formatStatus = (status: string) => {
    const map: Record<string, string> = {
      Draft: "default",
      Terkirim: "default",
      Diinvoice: "default",
      Batal: "danger",
      "Belum Jatuh Tempo": "default",
      "Jatuh Tempo": "warn",
      Terlambat: "danger",
      Sebagian: "warn",
      "Bayar Sebagian": "warn",
      "Bayar Cash": "success",
      "Diinvoice (Lunas)": "success",
      "Dibayar (Lunas)": "success",
      "Dibayar (Sebagian)": "warn",
      Lunas: "success",
    };
    return map[status] ?? "default";
  };

  const sjOverallSheet = () =>
    buildSheet(
      "LAPORAN SURAT JALAN",
      ["No SJ", "Tanggal", "Pelanggan", "Komoditas", "Volume (m³)", "Trips", "Kendaraan (Nopol)", "Sopir (Driver)", "Nilai (Rp)", "No Invoice", "Status"],
      sjList.map((r) => [
        r.no,
        r.date,
        cName(r.customerId),
        cMod(r.commodityId),
        r.volume * r.trips,
        r.trips,
        vPlate(r.vehicleId),
        dName(r.driverId),
        r.volume * r.trips * r.price,
        invNoOf(r),
        sjStatusLabel(r),
      ]),
      [8],
      [1],
    );

  const sjPerCustomerSheet = () => {
    const groups = new Map<string, typeof sjList>();
    for (const r of sjList) {
      const arr = groups.get(r.customerId) ?? [];
      arr.push(r);
      groups.set(r.customerId, arr);
    }
    const rows: any[][] = [];
    for (const [cid, list] of groups) {
      const label = (r: (typeof list)[number]) => sjStatusLabel(r);
      rows.push([
        cName(cid),
        list.length,
        list.reduce((s, r) => s + r.volume * r.trips, 0),
        list.reduce((s, r) => s + r.volume * r.trips * r.price, 0),
        list.filter((r) => label(r) === "Terkirim").length,
        list.filter((r) => label(r) === "Diinvoice").length,
        list.filter((r) => label(r) === "Bayar Cash").length,
        list.filter((r) => label(r) === "Bayar Sebagian").length,
        list.filter((r) => label(r) === "Diinvoice (Lunas)").length,
      ]);
    }
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    return buildSheet(
      `REKAP SURAT JALAN PER PELANGGAN (${from} s/d ${to})`,
      ["Pelanggan", "Total SJ", "Volume (m³)", "Nilai (Rp)", "Dikirim", "Diinvoice", "Dibayar (Cash)", "Bayar Sebagian", "Lunas"],
      rows,
      [3],
      [],
    );
  };

  const invOverallSheet = () =>
    buildSheet(
      "LAPORAN INVOICE",
      ["No Invoice", "Tanggal", "Jatuh Tempo", "Pelanggan", "DPP (Rp)", "PPN (Rp)", "Total (Rp)", "Status"],
      invoiceList.map((i) => [i.no, i.date, i.dueDate, cName(i.customerId), i.dpp, i.ppn, i.total, invStatusLabel(i)]),
      [4, 5, 6],
      [1, 2],
    );

  const invPerCustomerSheet = () => {
    const groups = new Map<string, typeof invoiceList>();
    for (const i of invoiceList) {
      const arr = groups.get(i.customerId) ?? [];
      arr.push(i);
      groups.set(i.customerId, arr);
    }
    const rows: any[][] = [];
    for (const [cid, list] of groups) {
      for (const i of list) {
        const sjNos = i.sjIds
          .map((id) => app.sj.find((r) => r.id === id))
          .filter((r): r is NonNullable<typeof r> => !!r && r.date >= from && r.date <= to && r.status !== "Batal")
          .map((r) => r.no)
          .join(", ");
        rows.push([cName(cid), i.no, sjNos || "-", i.total, invStatusLabel(i)]);
      }
    }
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));
    return buildSheet(
      `REKAP INVOICE PER PELANGGAN (${from} s/d ${to})`,
      ["Pelanggan", "No Invoice", "No Surat Jalan", "Total (Rp)", "Status"],
      rows,
      [3],
      [],
    );
  };

  const kasOverallSheet = () =>
    buildSheet(
      "LAPORAN KAS KEUANGAN",
      ["Tanggal", "Rekening", "Deskripsi", "Kategori", "Masuk (Rp)", "Keluar (Rp)"],
      bankTxList.map((t) => {
        const acc = app.accounts.find((a) => a.id === t.accountId);
        return [t.date, acc ? `${acc.code} — ${acc.name}` : "-", t.desc, t.category, t.direction === "in" ? t.amount : 0, t.direction === "out" ? t.amount : 0];
      }),
      [4, 5],
      [0],
    );

  const kasPerAccountSheets = () => {
    const result: { name: string; ws: any }[] = [];
    for (const acc of app.accounts) {
      const list = bankTxList.filter((t) => t.accountId === acc.id);
      if (list.length === 0) continue;
      const rows = list.map((t) => [t.date, t.desc, t.category, t.direction === "in" ? t.amount : 0, t.direction === "out" ? t.amount : 0]);
      const safe = `${acc.code}_${acc.name}`.replace(/[\\/?*\[\]:]/g, "_").slice(0, 28);
      result.push({ name: safe, ws: buildSheet(`REKAMEN ${acc.name}`, ["Tanggal", "Deskripsi", "Kategori", "Masuk (Rp)", "Keluar (Rp)"], rows, [3, 4], [0]) });
    }
    return result;
  };

  const kasOperationalSheet = () => {
    const ops = app.accounts.filter((a) => a.isOperational);
    const list = bankTxList.filter((t) => ops.some((a) => a.id === t.accountId));
    return buildSheet(
      "KAS OPERASIONAL",
      ["Tanggal", "Akun", "Deskripsi", "Kategori", "Masuk (Rp)", "Keluar (Rp)"],
      list.map((t) => {
        const acc = app.accounts.find((a) => a.id === t.accountId);
        return [t.date, acc ? `${acc.code} — ${acc.name}` : "-", t.desc, t.category, t.direction === "in" ? t.amount : 0, t.direction === "out" ? t.amount : 0];
      }),
      [4, 5],
      [0],
    );
  };

  const kasCategorySheet = () => {
    const groups = new Map<string, { total: number; count: number }>();
    for (const t of bankTxList) {
      if (t.direction !== "out") continue;
      const g = groups.get(t.category) ?? { total: 0, count: 0 };
      g.total += t.amount;
      g.count++;
      groups.set(t.category, g);
    }
    const rows = [...groups.entries()]
      .map(([cat, g]) => [cat, g.count, g.total])
      .sort((a, b) => Number(b[2]) - Number(a[2]));
    return buildSheet(
      "REKAP KATEGORI PENGELUARAN",
      ["Kategori", "Jumlah Transaksi", "Total Keluar (Rp)"],
      rows,
      [2],
      [],
    );
  };

  const exportSJ = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sjOverallSheet(), "Surat Jalan");
    XLSX.utils.book_append_sheet(wb, sjPerCustomerSheet(), "Per Pelanggan");
    XLSX.writeFile(wb, `Laporan_SuratJalan_${from}_s.d._${to}.xlsx`);
    app.toast("Surat jalan diekspor", `${sjList.length} baris + rekap pelanggan`, "success");
  };

  const exportInvoice = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, invOverallSheet(), "Invoice");
    XLSX.utils.book_append_sheet(wb, invPerCustomerSheet(), "Per Pelanggan");
    XLSX.writeFile(wb, `Laporan_Invoice_${from}_s.d._${to}.xlsx`);
    app.toast("Invoice diekspor", `${invoiceList.length} baris + rekap pelanggan`, "success");
  };

  const exportKas = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, kasOverallSheet(), "Kas Keuangan");
    for (const s of kasPerAccountSheets()) XLSX.utils.book_append_sheet(wb, s.ws, s.name);
    XLSX.utils.book_append_sheet(wb, kasOperationalSheet(), "Kas Operasional");
    XLSX.utils.book_append_sheet(wb, kasCategorySheet(), "Kategori Pengeluaran");
    XLSX.writeFile(wb, `Laporan_KasKeuangan_${from}_s.d._${to}.xlsx`);
    app.toast("Kas keuangan diekspor", "Ringkasan + per akun + operasional + kategori", "success");
  };

  const exportAll = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sjOverallSheet(), "Surat Jalan");
    XLSX.utils.book_append_sheet(wb, sjPerCustomerSheet(), "SJ Per Pelanggan");
    XLSX.utils.book_append_sheet(wb, invOverallSheet(), "Invoice");
    XLSX.utils.book_append_sheet(wb, invPerCustomerSheet(), "Inv Per Pelanggan");
    XLSX.utils.book_append_sheet(wb, kasOverallSheet(), "Kas Keuangan");
    for (const s of kasPerAccountSheets()) XLSX.utils.book_append_sheet(wb, s.ws, s.name);
    XLSX.utils.book_append_sheet(wb, kasOperationalSheet(), "Kas Operasional");
    XLSX.utils.book_append_sheet(wb, kasCategorySheet(), "Kategori Pengeluaran");
    XLSX.writeFile(wb, `Laporan_Lengkap_${from}_s.d._${to}.xlsx`);
    app.toast("Laporan lengkap diekspor", "SJ + Invoice + Kas (multi-sheet)", "success");
  };

  return (
    <PageBody>
      <PageHeader
        eyebrow="Laporan Manajemen"
        title="Laporan & Export Excel"
        description={`Unduh laporan operasional dan keuangan dalam format Excel (.xlsx) yang siap direview atasan. Semua data difilter sesuai periode ${d(parseISO(from))} s/d ${d(parseISO(to))}.`}
      />

      <Card className="flex flex-wrap items-end gap-space-sm p-space-md">
        <Field label="Bulan Laporan" className="min-w-[180px]">
          <Input
            type="month"
            value={from.slice(0, 7)}
            onChange={(e) => {
              const ym = e.target.value;
              if (!ym) return;
              const [y, m] = ym.split("-").map(Number);
              const last = new Date(y, m, 0).getDate();
              app.setPeriod({ from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` });
            }}
          />
        </Field>
        <Button
          variant="secondary"
          icon="calendar_month"
          onClick={() => {
            const ym = iso(TODAY()).slice(0, 7);
            const [y, m] = ym.split("-").map(Number);
            const last = new Date(y, m, 0).getDate();
            app.setPeriod({ from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` });
          }}
        >
          Bulan Ini
        </Button>
        <span className="font-body-sm text-body-sm text-on-surface-variant">
          Periode aktif: {d(parseISO(from))} s/d {d(parseISO(to))}
        </span>
      </Card>

      <Card className="flex flex-col gap-space-sm p-space-md">
        <SectionHeading
          icon="payments"
          title="Ringkasan Keuangan Periode"
          subtitle={`Omzet, dana diterima, dan piutang untuk periode ${d(parseISO(from))} s/d ${d(parseISO(to))}.`}
        />
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-3">
          <div className="rounded-xl bg-surface-container-low p-space-sm">
            <span className="font-label-sm text-[10px] uppercase tracking-wider text-on-surface-variant">Nominal Omzet</span>
            <p className="mt-1 font-numeric-metric tabular text-lg text-primary">{rupiah(finStats.omzet)}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-space-sm">
            <span className="font-label-sm text-[10px] uppercase tracking-wider text-on-surface-variant">Sudah Dibayar</span>
            <p className="mt-1 font-numeric-metric tabular text-lg text-success">{rupiah(finStats.dibayar)}</p>
          </div>
          <div className="rounded-xl bg-surface-container-low p-space-sm">
            <span className="font-label-sm text-[10px] uppercase tracking-wider text-on-surface-variant">Belum Dibayar (Piutang)</span>
            <p className="mt-1 font-numeric-metric tabular text-lg text-error">{rupiah(finStats.piutang)}</p>
          </div>
        </div>
      </Card>

      <Card className="flex flex-wrap gap-space-sm p-space-md">
        <div className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">Surat Jalan</span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline-md text-headline-md font-bold text-primary">{num(sjStats.count)}</span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">dokumen</span>
          </div>
          <span className="font-body-sm text-body-sm text-on-surface-variant">{rupiah(sjStats.value)} - {sjStats.pending} blm tagih</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">Invoice</span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline-md text-headline-md font-bold text-primary">{num(invStats.count)}</span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">dokumen</span>
          </div>
          <span className="font-body-sm text-body-sm text-on-surface-variant">{rupiah(invStats.total)} - {invStats.lunas} lunas</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">Kas Keuangan</span>
          <div className="flex items-baseline gap-1">
            <span className="font-headline-md text-headline-md font-bold text-primary">{rupiah(kasStats.masuk)}</span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">masuk</span>
          </div>
          <span className="font-body-sm text-body-sm text-on-surface-variant">{rupiah(kasStats.keluar)} keluar - saldo {rupiah(kasStats.saldo)}</span>
        </div>
      </Card>

      <Card className="flex flex-col gap-space-sm p-space-md sm:p-space-lg">
        <SectionHeading
          icon="local_shipping"
          title="Laporan Surat Jalan"
          subtitle={`Dokumen pengiriman dalam periode. Total ${rupiah(sjStats.value)} (${sjStats.count} dokumen, ${sjStats.pending} belum ditagih).`}
          right={
            <Button variant="primary" icon="table_view" onClick={exportSJ} className="px-4">
              Export Surat Jalan ke Excel
            </Button>
          }
        />
        <div className="overflow-x-auto overflow-y-auto" style={{ maxHeight: 420 }}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant">
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">No SJ</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Tanggal</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Pelanggan</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Komoditas</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">Volume (m³)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">Nilai (Rp)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Kendaraan (Nopol)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Sopir (Driver)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">No Invoice</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {sjPreview.map((r) => (
                <tr key={r.no} className="hover:bg-surface-container-low">
                  <Td className="font-mono text-label-md">{r.no}</Td>
                  <Td className="text-body-sm">{r.tanggal}</Td>
                  <Td className="text-body-sm">{r.pelanggan}</Td>
                  <Td className="text-body-sm">{r.komoditas}</Td>
                  <Td className="text-right font-mono text-label-md">{r.volume}</Td>
                  <Td className="text-right font-mono text-label-md">{r.nilai}</Td>
                  <Td className="text-body-sm">{r.kendaraan}</Td>
                  <Td className="text-body-sm">{r.sopir}</Td>
                  <Td className="font-mono text-label-md">{r.invoice}</Td>
                  <Td>
                    <Pill tone={formatStatus(r.status) as any}>{r.status}</Pill>
                  </Td>
                </tr>
              ))}
              {sjPreview.length === 0 && (
                <tr>
                  <Td colSpan={10} className="py-4 text-center text-on-surface-variant">
                    Tidak ada data surat jalan pada periode ini.
                  </Td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="flex flex-col gap-space-sm p-space-md sm:p-space-lg mt-space-xl">
        <SectionHeading
          icon="receipt_long"
          title="Laporan Invoice"
          subtitle={`Tagihan pelanggan dalam periode. Total ${rupiah(invStats.total)} (DPP ${rupiah(invStats.dpp)} + PPN ${rupiah(invStats.ppn)}), ${invStats.lunas} lunas.`}
          right={
            <Button variant="primary" icon="table_view" onClick={exportInvoice} className="px-4">
              Export Invoice ke Excel
            </Button>
          }
        />
        <div className="overflow-x-auto overflow-y-auto" style={{ maxHeight: 420 }}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant">
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">No Invoice</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Tanggal</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Jatuh Tempo</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Pelanggan</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">DPP (Rp)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">PPN (Rp)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">Total (Rp)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {invPreview.map((r) => {
                const st = formatStatus(r.status);
                return (
                  <tr key={r.no} className="hover:bg-surface-container-low">
                    <Td className="font-mono text-label-md">{r.no}</Td>
                    <Td className="text-body-sm">{r.tanggal}</Td>
                    <Td className="text-body-sm">{r.jatuhTempo}</Td>
                    <Td className="text-body-sm">{r.pelanggan}</Td>
                    <Td className="text-right font-mono text-label-md">{r.dpp}</Td>
                    <Td className="text-right font-mono text-label-md">{r.ppn}</Td>
                    <Td className="text-right font-mono text-label-md">{r.total}</Td>
                    <Td>
                      <Pill tone={st as any}>{r.status}</Pill>
                    </Td>
                  </tr>
                );
              })}
              {invPreview.length === 0 && (
                <tr>
                  <Td colSpan={8} className="py-4 text-center text-on-surface-variant">
                    Tidak ada invoice pada periode ini.
                  </Td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="flex flex-col gap-space-sm p-space-md sm:p-space-lg mt-space-xl">
        <SectionHeading
          icon="account_balance_wallet"
          title="Laporan Kas Keuangan"
          subtitle={`Mutasi kas & bank dalam periode. Masuk ${rupiah(kasStats.masuk)} - Keluar ${rupiah(kasStats.keluar)} - Saldo ${rupiah(kasStats.saldo)} (${kasStats.count} transaksi).`}
          right={
            <Button variant="primary" icon="table_view" onClick={exportKas} className="px-4">
              Export Kas ke Excel
            </Button>
          }
        />
        <div className="overflow-x-auto overflow-y-auto" style={{ maxHeight: 420 }}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant">
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Tanggal</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Rekening</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Deskripsi</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1">Kategori</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">Masuk (Rp)</Th>
                <Th className="font-label-sm text-label-sm text-on-surface-variant pb-1 text-right">Keluar (Rp)</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {kasPreview.map((r) => (
                <tr key={r.tanggal + r.deskripsi} className="hover:bg-surface-container-low">
                  <Td className="text-body-sm">{r.tanggal}</Td>
                  <Td className="text-body-sm">{r.rekening}</Td>
                  <Td className="text-body-sm">{r.deskripsi}</Td>
                  <Td className="text-body-sm">{r.kategori}</Td>
                  <Td className="text-right font-mono text-label-md">{r.masuk}</Td>
                  <Td className="text-right font-mono text-label-md">{r.keluar}</Td>
                </tr>
              ))}
              {kasPreview.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-4 text-center text-on-surface-variant">
                    Tidak ada transaksi kas/bank pada periode ini.
                  </Td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="flex flex-col gap-space-md p-space-md sm:p-space-lg mt-space-xl">
        <SectionHeading
          icon="insights"
          title="Laporan Mingguan & Bulanan"
          subtitle="Ringkasan omzet dan status surat jalan per periode, lengkap dengan grafik tren minggu-ke-minggu dan bulan-ke-bulan."
          right={
            <div className="flex items-center gap-space-sm">
              <div className="flex rounded-lg bg-surface-container-low p-1">
                {(["mingguan", "bulanan"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setReportMode(m)}
                    className={`rounded-md px-3 py-1 font-label-sm text-label-sm capitalize transition-colors ${
                      reportMode === m ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <Button variant="primary" icon="table_view" onClick={exportReport} className="px-4">
                Export {reportMode === "bulanan" ? "Bulanan" : "Mingguan"}
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-2 gap-space-sm sm:grid-cols-3 lg:grid-cols-6">
          <ReportStat label="Omzet" value={rupiah(reportTotals.omzet)} tone="primary" />
          <ReportStat label="SJ Terkirim" value={num(reportTotals.terkirim)} tone="primary" />
          <ReportStat label="Sudah Diinvoice" value={num(reportTotals.diinvoice)} tone="success" />
          <ReportStat label="Belum Diinvoice" value={num(reportTotals.belumDiinvoice)} tone="warn" />
          <ReportStat label="Belum Lunas" value={num(reportTotals.belumLunas)} tone="danger" />
          <ReportStat label="Sudah Lunas" value={num(reportTotals.lunas)} tone="success" />
        </div>

        <div className="grid grid-cols-1 gap-space-md lg:grid-cols-2">
          <div className="rounded-xl bg-surface-container-low p-space-md">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
              Grafik Omzet {reportMode === "bulanan" ? "Bulan ke Bulan" : "Minggu ke Minggu"}
            </span>
            <MiniBarChart
              data={reportBuckets.map((b) => ({ label: b.label, value: b.omzet }))}
              tone="bg-primary"
              formatValue={(v) => rupiah(v)}
            />
          </div>
          <div className="rounded-xl bg-surface-container-low p-space-md">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
              Grafik Status Surat Jalan {reportMode === "bulanan" ? "Bulan ke Bulan" : "Minggu ke Minggu"}
            </span>
            <MiniBarChart
              data={reportBuckets.map((b) => ({ label: b.label, value: b.diinvoice + b.belumDiinvoice }))}
              tone="bg-secondary-container"
              formatValue={(v) => `${num(v)} SJ`}
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg bg-surface-container-low">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <Th>Periode</Th>
                <Th align="right">Omzet</Th>
                <Th align="center">Terkirim</Th>
                <Th align="center">Diinvoice</Th>
                <Th align="center">Belum Diinvoice</Th>
                <Th align="center">Belum Lunas</Th>
                <Th align="center">Lunas</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container font-body-sm text-body-sm">
              {reportBuckets.map((b) => (
                <tr key={b.key} className="hover:bg-surface-container-lowest/60">
                  <Td className="font-label-md text-label-md font-semibold text-primary">{b.label}</Td>
                  <Td align="right" className="font-mono">{rupiah(b.omzet)}</Td>
                  <Td align="center" className="font-mono">{num(b.terkirim)}</Td>
                  <Td align="center" className="font-mono">{num(b.diinvoice)}</Td>
                  <Td align="center" className="font-mono">{num(b.belumDiinvoice)}</Td>
                  <Td align="center" className="font-mono text-error">{num(b.belumLunas)}</Td>
                  <Td align="center" className="font-mono text-success">{num(b.lunas)}</Td>
                </tr>
              ))}
              {reportBuckets.length === 0 && (
                <tr>
                  <Td colSpan={7} align="center" className="py-space-xl text-on-surface-variant">
                    Tidak ada data pada periode ini.
                  </Td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="flex flex-col gap-space-sm p-space-md sm:p-space-lg mt-space-xl">
        <SectionHeading
          icon="description"
          title="Export Semua ke Satu File Excel"
          subtitle="Satu file berisi tiga sheet: Surat Jalan, Invoice, dan Kas Keuangan. Cocok untuk laporan bulanan ke atasan."
        />
        <div className="flex items-center gap-space-sm">
          <Button variant="primary" icon="description" onClick={exportAll} className="px-5 py-3 font-label-lg">
            Unduh Laporan Lengkap (.xlsx)
          </Button>
          <span className="font-body-sm text-body-sm text-on-surface-variant">
            Format .xlsx dapat dibuka Excel, Google Sheets, atau WPS Office.
          </span>
        </div>
      </Card>
    </PageBody>
  );
}

function ReportStat({ label, value, tone }: { label: string; value: string; tone: "primary" | "success" | "warn" | "danger" }) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "warn"
        ? "text-secondary"
        : tone === "danger"
          ? "text-error"
          : "text-primary";
  return (
    <div className="rounded-xl bg-surface-container-low p-space-sm">
      <span className="font-label-sm text-[10px] uppercase tracking-wider text-on-surface-variant">{label}</span>
      <p className={`mt-1 font-numeric-metric tabular text-lg ${toneClass}`}>{value}</p>
    </div>
  );
}

function MiniBarChart({
  data,
  tone,
  formatValue,
}: {
  data: { label: string; value: number }[];
  tone: string;
  formatValue: (v: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) {
    return <p className="mt-space-md font-body-sm text-body-sm text-on-surface-variant">Tidak ada data.</p>;
  }
  return (
    <div className="mt-space-md flex items-end gap-1 overflow-x-auto pb-1" style={{ minHeight: 160 }}>
      {data.map((d) => {
        const h = Math.max(4, Math.round((d.value / max) * 140));
        return (
          <div key={d.label} className="flex min-w-[28px] flex-1 flex-col items-center gap-1">
            <span className="font-mono text-[9px] text-on-surface-variant">{formatValue(d.value)}</span>
            <div className={`w-full rounded-t ${tone}`} style={{ height: h }} />
            <span className="max-w-[64px] truncate text-center text-[9px] text-on-surface-variant">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}





