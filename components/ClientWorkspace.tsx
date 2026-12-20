"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { APIError, apiRequest } from "../lib/api";

type Service = {
  id: number;
  service_type: "vps" | "shared_hosting";
  domain: string;
  status: string;
  ssl_status: string;
  php_version?: string;
  php_runtime_status?: "not_configured" | "active" | "failed";
  next_due_date: string | null;
  product_id: number;
  product_name: string;
  created_at: string;
};

type ServiceDetail = Service & {
  system_username: string;
  home_directory: string | null;
  server_ip: string;
  specs: { cpu_cores: number; ram_mb: number; disk_gb: number; bandwidth_gb: number; max_databases: number; max_domains: number; shell_access: boolean };
  databases_used: number;
  vps: null | { vm_name: string; os_image: string; internal_ip: string; power_state: string; ssh_host: string; ssh_port: number | null };
};

type Invoice = {
  id: number;
  invoice_number: string;
  service_id: number;
  domain: string;
  subtotal: number;
  tax: number;
  total_amount: number;
  status: string;
  due_date: string;
  paid_at: string | null;
  created_at: string;
};

type HostingDatabase = { id: number; db_name: string; db_user: string; created_at: string };
type CreatedDatabase = HostingDatabase & { password: string; host: string };
type CustomDomain = { id: number; domain: string; status: string; created_at: string; verified_at: string | null };
type DomainChallenge = CustomDomain & { txt_name: string; txt_value: string; expires_at: string };

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const date = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "—";
const statusLabel: Record<string, string> = {
  pending: "Menunggu pembayaran", provisioning: "Sedang disiapkan", active: "Aktif", suspended: "Ditangguhkan", terminated: "Dihentikan",
  unpaid: "Belum dibayar", paid: "Lunas", overdue: "Terlambat", cancelled: "Dibatalkan", pending_verification: "Menunggu verifikasi DNS", verified: "Terverifikasi", deleting: "Menghapus domain",
};
const sectionCopy: Record<string, { title: string; description: string }> = {
  Overview: { title: "Ringkasan akun", description: "Pantau layanan dan tagihan Anda, lalu lanjutkan ke tindakan berikutnya." },
  Services: { title: "Layanan Anda", description: "Buka detail layanan untuk melihat status, spesifikasi, dan kontrol yang tersedia." },
  Domains: { title: "Domain", description: "Tambahkan domain yang Anda miliki, pasang record TXT, lalu verifikasi koneksi." },
  Databases: { title: "Database", description: "Kelola database pada layanan shared hosting dan pantau kuota paket." },
  Invoices: { title: "Tagihan", description: "Periksa status pembayaran, jumlah tagihan, dan tanggal jatuh tempo." },
  "Usage & billing": { title: "Penggunaan & tagihan", description: "Lihat status layanan dan jadwal tagihan berikutnya." },
  "My account": { title: "Akun saya", description: "Periksa informasi profil yang terdaftar pada akun ThugPanel." },
};

type AccountUser = { id: number; name: string; email: string; phone: string | null; role: string; status: string };

export default function ClientWorkspace({ active, user, onNavigate }: { active: string; user: AccountUser; onNavigate: (active: string) => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<ServiceDetail | null>(null);
  const [selectedHostingDetail, setSelectedHostingDetail] = useState<ServiceDetail | null>(null);
  const [databases, setDatabases] = useState<HostingDatabase[]>([]);
  const [domains, setDomains] = useState<CustomDomain[]>([]);
  const [loadingDatabases, setLoadingDatabases] = useState(false);
  const [loadingDomains, setLoadingDomains] = useState(false);
  const [databaseServiceId, setDatabaseServiceId] = useState("");
  const [domainServiceId, setDomainServiceId] = useState("");
  const [suffix, setSuffix] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [createdDatabase, setCreatedDatabase] = useState<CreatedDatabase | null>(null);
  const [challenge, setChallenge] = useState<DomainChallenge | null>(null);
  const [rootPassword, setRootPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const hosting = useMemo(() => services.filter((service) => service.service_type === "shared_hosting" && service.status === "active"), [services]);

  const loadWorkspace = useCallback(async () => {
    try {
      const [serviceRows, invoiceRows] = await Promise.all([
        apiRequest<Service[]>("/api/services"),
        apiRequest<Invoice[]>("/api/invoices"),
      ]);
      setServices(serviceRows);
      setInvoices(invoiceRows);
      setError("");
      setDatabaseServiceId((current) => current || String(serviceRows.find((s) => s.service_type === "shared_hosting" && s.status === "active")?.id || ""));
      setDomainServiceId((current) => current || String(serviceRows.find((s) => s.service_type === "shared_hosting" && s.status === "active")?.id || ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tidak dapat memuat data akun.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let current = true;
    Promise.all([apiRequest<Service[]>("/api/services"), apiRequest<Invoice[]>("/api/invoices")])
      .then(([serviceRows, invoiceRows]) => {
        if (!current) return;
        setServices(serviceRows);
        setInvoices(invoiceRows);
        setError("");
        setDatabaseServiceId((value) => value || String(serviceRows.find((service) => service.service_type === "shared_hosting" && service.status === "active")?.id || ""));
        setDomainServiceId((value) => value || String(serviceRows.find((service) => service.service_type === "shared_hosting" && service.status === "active")?.id || ""));
      })
      .catch((err: unknown) => { if (current) setError(err instanceof Error ? err.message : "Tidak dapat memuat data akun."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    const hasTransitioningService = services.some((service) => ["pending", "provisioning", "terminating"].includes(service.status));
    if (!hasTransitioningService) return;
    const timer = window.setInterval(() => { void loadWorkspace(); }, 5000);
    return () => window.clearInterval(timer);
  }, [services, loadWorkspace]);

  const loadServiceDetail = useCallback(async (id: number) => {
    setBusy(true);
    setError("");
    try {
      const detail = await apiRequest<ServiceDetail>(`/api/services/${id}`);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Detail layanan gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }, []);

  const loadDatabases = useCallback(async (serviceId: string) => {
    if (!serviceId) return;
    setLoadingDatabases(true);
    try {
      const rows = await apiRequest<HostingDatabase[]>(`/api/services/${serviceId}/databases`);
      setDatabases(rows);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Daftar database gagal dimuat.");
    } finally { setLoadingDatabases(false); }
  }, []);

  const loadDomains = useCallback(async (serviceId: string) => {
    if (!serviceId) return;
    setLoadingDomains(true);
    try {
      const rows = await apiRequest<CustomDomain[]>(`/api/services/${serviceId}/domains`);
      setDomains(rows);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Daftar domain gagal dimuat.");
    } finally { setLoadingDomains(false); }
  }, []);

  useEffect(() => {
    if (active !== "Databases" || !databaseServiceId) return;
    let current = true;
    const load = async () => {
      setLoadingDatabases(true);
      try {
        const rows = await apiRequest<HostingDatabase[]>(`/api/services/${databaseServiceId}/databases`);
        if (current) { setDatabases(rows); setError(""); }
      } catch (err) {
        if (current) setError(err instanceof Error ? err.message : "Daftar database gagal dimuat.");
      } finally { if (current) setLoadingDatabases(false); }
    };
    void load();
    return () => { current = false; };
  }, [active, databaseServiceId]);
  useEffect(() => {
    if (active !== "Domains" || !domainServiceId) return;
    let current = true;
    const load = async () => {
      setLoadingDomains(true);
      try {
        const rows = await apiRequest<CustomDomain[]>(`/api/services/${domainServiceId}/domains`);
        if (current) { setDomains(rows); setError(""); }
      } catch (err) {
        if (current) setError(err instanceof Error ? err.message : "Daftar domain gagal dimuat.");
      } finally { if (current) setLoadingDomains(false); }
    };
    void load();
    return () => { current = false; };
  }, [active, domainServiceId]);
  useEffect(() => {
    const serviceId = active === "Databases" ? databaseServiceId : active === "Domains" ? domainServiceId : "";
    if (!serviceId) return;
    let current = true;
    apiRequest<ServiceDetail>(`/api/services/${serviceId}`)
      .then((detail) => { if (current) setSelectedHostingDetail(detail); })
      .catch((err: unknown) => { if (current) setError(err instanceof Error ? err.message : "Informasi kuota layanan gagal dimuat."); });
    return () => { current = false; };
  }, [active, databaseServiceId, domainServiceId]);

  async function perform<T>(work: () => Promise<T>, successMessage: string, after?: (result: T) => void) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await work();
      after?.(result);
      setNotice(successMessage);
      return result;
    } catch (err) {
      setError(err instanceof APIError ? err.message : err instanceof Error ? err.message : "Permintaan gagal.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createDatabase(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!databaseServiceId) return;
    const result = await perform(
      () => apiRequest<CreatedDatabase>(`/api/services/${databaseServiceId}/databases`, { method: "POST", body: JSON.stringify({ name: suffix }) }),
      "Database berhasil dibuat.",
      (created) => { setCreatedDatabase(created); setSuffix(""); },
    );
    if (result) await loadDatabases(databaseServiceId);
  }

  async function deleteDatabase(database: HostingDatabase) {
    if (!window.confirm(`Hapus database ${database.db_name}? Data di dalamnya ikut terhapus.`)) return;
    const result = await perform(
      () => apiRequest<{ deleted: boolean }>(`/api/services/${databaseServiceId}/databases/${database.id}`, { method: "DELETE" }),
      "Database dihapus.",
    );
    if (result) await loadDatabases(databaseServiceId);
  }

  async function createDomain(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!domainServiceId) return;
    const result = await perform(
      () => apiRequest<DomainChallenge>(`/api/services/${domainServiceId}/domains`, { method: "POST", body: JSON.stringify({ domain: domainInput }) }),
      "Kode TXT dibuat. Pasang record di pengelola DNS domain Anda.",
      (created) => { setChallenge(created); setDomainInput(""); },
    );
    if (result) await loadDomains(domainServiceId);
  }

  async function verifyDomain(domain: CustomDomain) {
    const result = await perform(
      () => apiRequest<CustomDomain>(`/api/services/${domainServiceId}/domains/${domain.id}/verify`, { method: "POST" }),
      "Kepemilikan domain berhasil diverifikasi.",
    );
    if (result) await loadDomains(domainServiceId);
  }

  async function deleteDomain(domain: CustomDomain) {
    if (!window.confirm(`Hapus domain ${domain.domain} dari daftar layanan?`)) return;
    const result = await perform(
      () => apiRequest<{ deleted: boolean }>(`/api/services/${domainServiceId}/domains/${domain.id}`, { method: "DELETE" }),
      "Domain dihapus dari layanan.",
    );
    if (result) {
      if (challenge?.id === domain.id) setChallenge(null);
      await loadDomains(domainServiceId);
    }
  }

  async function powerAction(service: Service, action: "start" | "stop" | "restart") {
    if (action !== "start" && !window.confirm(`${action === "stop" ? "Matikan" : "Restart"} VPS ${service.domain}?`)) return;
    await perform(
      () => apiRequest<{ power_state: string }>(`/api/services/${service.id}/power`, { method: "POST", body: JSON.stringify({ action }) }),
      `Perintah ${action} dikirim ke server.`,
      async () => loadServiceDetail(service.id),
    );
  }

  async function changePHPVersion(service: Service, version: string) {
    const result = await perform(
      () => apiRequest<{ php_version: string }>(`/api/services/${service.id}/php-version`, { method: "PUT", body: JSON.stringify({ version }) }),
      `Runtime PHP ${version} berhasil diterapkan.`,
    );
    if (result) await loadServiceDetail(service.id);
  }

  async function revealRootPassword(service: Service) {
    const result = await perform(
      () => apiRequest<{ username: string; root_password: string }>(`/api/services/${service.id}/vps/root-password`),
      "Password root ditampilkan. Simpan dengan aman.",
    );
    if (result) setRootPassword(result.root_password);
  }

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Disalin ke clipboard."); }
    catch { setNotice("Clipboard tidak tersedia; pilih lalu salin teks secara manual."); }
  }

  if (loading) return <section className="workspace-state panel" aria-live="polite">Memuat layanan dan invoice akun…</section>;

  return <section className="client-workspace">
    <div className="workspace-heading">
      <div><div className="eyebrow"><span className="live-dot"/> AREA PELANGGAN</div><h1>{sectionCopy[active]?.title || active}</h1><p>{sectionCopy[active]?.description || "Informasi layanan dan akun Anda."}</p></div>
      <button className="button button-light" onClick={() => { setLoading(true); void loadWorkspace(); }} disabled={busy || loading}><span aria-hidden="true">↻</span> Muat ulang</button>
    </div>

    {error && <div className="workspace-error" role="alert">{error}</div>}
    {notice && <div className="workspace-notice" role="status">{notice}</div>}

    {active === "Invoices" ? <>
      <div className="workspace-summary-grid">
        <article className="workspace-stat"><span>Total invoice</span><strong>{invoices.length}</strong><small>Invoice akun ini</small></article>
        <article className="workspace-stat"><span>Perlu diselesaikan</span><strong>{invoices.filter((invoice) => invoice.status === "unpaid" || invoice.status === "overdue").length}</strong><small>{invoices.filter((invoice) => invoice.status === "unpaid").length} belum dibayar · {invoices.filter((invoice) => invoice.status === "overdue").length} terlambat</small></article>
        <article className="workspace-stat"><span>Total lunas</span><strong>{money.format(invoices.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.total_amount, 0))}</strong><small>Akumulasi invoice lunas</small></article>
      </div>
      <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Riwayat invoice</h2><p>Invoice yang dimiliki akun ini</p></div></div>
        {invoices.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>INVOICE</th><th>LAYANAN</th><th>TOTAL</th><th>STATUS</th><th>JATUH TEMPO</th><th>DIBAYAR</th><th>AKSI</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td><strong className="module-primary-cell">{invoice.invoice_number}</strong></td><td>{invoice.domain}</td><td>{money.format(invoice.total_amount)}</td><td><span className={`workspace-badge ${invoice.status}`}>{statusLabel[invoice.status] || invoice.status}</span></td><td>{date(invoice.due_date)}</td><td>{date(invoice.paid_at)}</td><td>{invoice.status === "unpaid" ? <a className="row-action" href={`http://localhost:3000/?invoice=${encodeURIComponent(invoice.invoice_number)}`}>Lanjut bayar →</a> : invoice.status === "overdue" ? <span className="workspace-muted-action">Lewat jatuh tempo</span> : "—"}</td></tr>)}</tbody></table></div> : <Empty title="Belum ada invoice" copy="Invoice dari pesanan akun ini akan tampil di sini."/>}
      </div>
    </> : active === "Databases" ? <>
      <ServiceSelect services={hosting} value={databaseServiceId} onChange={(value) => { setSelectedHostingDetail(null); setCreatedDatabase(null); setSuffix(""); setDatabaseServiceId(value); }} label="Pilih shared hosting"/>
      {databaseServiceId ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Database hosting</h2><p>Database baru terikat pada layanan yang dipilih. Password hanya ditampilkan saat berhasil dibuat.</p></div></div>
        <ResourceQuota label="Kuota database" used={databases.length} limit={selectedHostingDetail?.id === Number(databaseServiceId) ? selectedHostingDetail.specs.max_databases : null} />
        <div className="resource-steps"><div className="resource-step"><span>1</span><div><strong>Pilih layanan</strong><small>Pilih shared hosting aktif yang akan memakai database.</small></div></div><div className="resource-step"><span>2</span><div><strong>Beri nama database</strong><small>Masukkan suffix 1–16 karakter, hanya huruf kecil dan angka.</small></div></div><div className="resource-step"><span>3</span><div><strong>Simpan kredensial</strong><small>Salin password setelah database dibuat. Password tidak dapat dilihat lagi setelah panel ditutup.</small></div></div></div>
        <div className="resource-form-wrap"><form className="workspace-inline-form" onSubmit={createDatabase}><label>Suffix nama database<input value={suffix} onChange={(event) => setSuffix(event.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16))} placeholder="misalnya website" required maxLength={16} pattern="[a-z0-9]{1,16}" disabled={busy}/><small>Nama lengkap dibuat oleh sistem setelah Anda mengirim formulir.</small></label><button className="button button-primary" disabled={busy || selectedHostingDetail?.id !== Number(databaseServiceId) || databases.length >= (selectedHostingDetail?.specs.max_databases ?? 0)}>{busy ? "Membuat database…" : "Buat database"}</button></form></div>
        {createdDatabase && <div className="workspace-secret" role="status"><strong>Database berhasil dibuat · simpan kredensial sekarang</strong><code>Database: {createdDatabase.db_name}</code><code>User: {createdDatabase.db_user}</code><code>Host: {createdDatabase.host}</code><code>Password: {createdDatabase.password}</code><button className="button button-light" onClick={() => void copy(createdDatabase.password)}>Salin password</button><button className="text-link" onClick={() => setCreatedDatabase(null)}>Saya sudah menyimpannya</button></div>}
        {loadingDatabases ? <div className="workspace-state" role="status">Memuat daftar database…</div> : databases.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>NAMA DATABASE</th><th>USER DATABASE</th><th>DIBUAT</th><th>AKSI</th></tr></thead><tbody>{databases.map((db) => <tr key={db.id}><td><strong className="module-primary-cell">{db.db_name}</strong></td><td>{db.db_user}</td><td>{date(db.created_at)}</td><td><button className="workspace-danger-link" onClick={() => void deleteDatabase(db)} disabled={busy}>Hapus</button></td></tr>)}</tbody></table></div> : <Empty title="Belum ada database" copy="Buat database pertama untuk layanan shared hosting ini."/>}
      </div> : <Empty title="Belum ada layanan shared hosting" copy="Database hanya tersedia untuk layanan shared hosting aktif."/>}
    </> : active === "Domains" ? <>
      <ServiceSelect services={hosting} value={domainServiceId} onChange={(value) => { setSelectedHostingDetail(null); setChallenge(null); setDomainInput(""); setDomainServiceId(value); }} label="Pilih shared hosting"/>
      {domainServiceId ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Domain kustom</h2><p>Hubungkan domain milik Anda ke shared hosting yang dipilih.</p></div></div>
        <ResourceQuota label="Kuota domain kustom" used={domains.length} limit={selectedHostingDetail?.id === Number(domainServiceId) ? selectedHostingDetail.specs.max_domains : null} />
        <div className="resource-steps domain-resource-steps"><div className="resource-step"><span>1</span><div><strong>Daftarkan domain</strong><small>Masukkan domain yang sudah Anda miliki.</small></div></div><div className="resource-step"><span>2</span><div><strong>Tambahkan TXT record</strong><small>Salin nama dan nilai TXT ke pengelola DNS domain Anda.</small></div></div><div className="resource-step"><span>3</span><div><strong>Verifikasi koneksi</strong><small>Setelah DNS diperbarui, periksa record. Sistem memasang vhost setelah domain terverifikasi.</small></div></div></div>
        <div className="resource-form-wrap"><form className="workspace-inline-form" onSubmit={createDomain}><label>Domain yang ingin dihubungkan<input type="text" value={domainInput} onChange={(event) => setDomainInput(event.target.value.trim().toLowerCase())} placeholder="contoh.com" required disabled={busy}/><small>Tanpa awalan http:// atau https://.</small></label><button className="button button-primary" disabled={busy || selectedHostingDetail?.id !== Number(domainServiceId) || domains.length >= (selectedHostingDetail?.specs.max_domains ?? 0)}>{busy ? "Membuat kode…" : "Buat kode verifikasi"}</button></form></div>
        {challenge && <div className="workspace-secret" role="status"><strong>Langkah 2 · tambahkan record ini di pengelola DNS Anda</strong><code>Jenis: TXT</code><code>Nama / Host: {challenge.txt_name}</code><code>Nilai: {challenge.txt_value}</code><code>Berlaku sampai: {date(challenge.expires_at)}</code><button className="button button-light" onClick={() => void copy(challenge.txt_value)}>Salin nilai TXT</button></div>}
        {loadingDomains ? <div className="workspace-state" role="status">Memuat domain kustom…</div> : domains.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>DOMAIN</th><th>STATUS</th><th>DIBUAT</th><th>AKSI</th></tr></thead><tbody>{domains.map((domain) => <tr key={domain.id}><td><strong className="module-primary-cell">{domain.domain}</strong></td><td><span className={`workspace-badge ${domain.status}`}>{statusLabel[domain.status] || domain.status}</span></td><td>{date(domain.created_at)}</td><td className="workspace-row-actions">{domain.status === "pending_verification" && <button className="row-action" onClick={() => void verifyDomain(domain)} disabled={busy}>Periksa TXT</button>}<button className="workspace-danger-link" onClick={() => void deleteDomain(domain)} disabled={busy}>Hapus</button></td></tr>)}</tbody></table></div> : <Empty title="Belum ada domain kustom" copy="Subdomain platform tetap tersedia sebagai alamat awal layanan."/>}
      </div> : <Empty title="Belum ada shared hosting" copy="Domain kustom hanya didukung untuk layanan shared hosting."/>}
    </> : active === "Services" ? selected ? <>
      <button className="text-link workspace-back" onClick={() => { setRootPassword(""); setSelected(null); }}>‹ Kembali ke layanan</button>
      {busy && !selected && <div className="workspace-state">Memuat detail layanan…</div>}
      <ServiceDetails key={`${selected.id}-${selected.php_version || ""}`} service={selected} busy={busy} onPower={(action) => void powerAction(selected, action)} onPHPVersion={(version) => void changePHPVersion(selected, version)} onRevealPassword={() => void revealRootPassword(selected)} rootPassword={rootPassword} onCopy={copy} />
      {selected.service_type === "shared_hosting" && <button className="button button-light" onClick={() => onNavigate("Databases")}>Kelola database</button>}
    </> : <ServiceList services={services} onOpen={(id) => { setRootPassword(""); void loadServiceDetail(id); }} loading={busy}/>
      : active === "Usage & billing" ? <>
        <div className="workspace-info" role="note">Pengukuran pemakaian CPU, RAM, dan penyimpanan belum tersedia. Informasi di bawah menunjukkan status layanan dan jadwal tagihan dari API.</div>
        {services.length ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Status layanan & jadwal tagihan</h2><p>Ringkasan layanan yang terdaftar pada akun Anda</p></div><button className="text-link" onClick={() => onNavigate("Invoices")}>Lihat semua tagihan →</button></div><div className="table-scroll"><table className="module-table"><thead><tr><th>LAYANAN</th><th>ALAMAT</th><th>STATUS</th><th>TAGIHAN BERIKUTNYA</th><th>AKSI</th></tr></thead><tbody>{services.map((service) => <tr key={service.id}><td><strong className="module-primary-cell">{service.product_name}</strong></td><td>{service.domain}</td><td><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></td><td>{date(service.next_due_date)}</td><td><button className="row-action" onClick={() => { void loadServiceDetail(service.id); onNavigate("Services"); }}>Detail layanan</button></td></tr>)}</tbody></table></div></div> : <Empty title="Belum ada layanan" copy="Status layanan dan jadwal tagihan akan tampil setelah Anda memesan layanan."/>}
      </> : active === "My account" ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Informasi akun</h2><p>Profil akun dari API autentikasi</p></div></div><div className="workspace-detail-grid"><div><span>Nama</span><strong>{user.name}</strong></div><div><span>Email</span><strong>{user.email}</strong></div><div><span>Telepon</span><strong>{user.phone || "Belum diisi"}</strong></div><div><span>Status akun</span><strong>{statusLabel[user.status] || user.status}</strong></div></div></div>
        : <ClientOverview services={services} invoices={invoices} onOpenService={(id) => { void loadServiceDetail(id); onNavigate("Services"); }} onShowInvoices={() => onNavigate("Invoices")} onNavigate={onNavigate} />}
  </section>;
}

function ServiceSelect({ services, value, onChange, label }: { services: Service[]; value: string; onChange: (value: string) => void; label: string }) {
  return <label className="workspace-select">{label}<select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Pilih layanan</option>{services.map((service) => <option key={service.id} value={service.id}>{service.product_name} · {service.domain}</option>)}</select></label>;
}

function ResourceQuota({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const max = limit ?? 1;
  return <div className="resource-quota"><div><span>{label}</span><strong>{limit === null ? "Memuat kuota…" : `${used} dari ${limit} digunakan`}</strong></div><progress max={max || 1} value={Math.min(used, max || 1)} aria-label={label} /><small>{limit === null ? "Mengambil batas paket dari API." : limit === used ? "Kuota penuh. Hapus resource yang tidak dipakai untuk membuat ruang." : `${Math.max(limit - used, 0)} slot masih tersedia.`}</small></div>;
}

function ServiceList({ services, onOpen, loading }: { services: Service[]; onOpen: (id: number) => void; loading: boolean }) {
  if (!services.length) return <div className="workspace-empty panel"><strong>Belum ada layanan</strong><p>Layanan dari pesanan yang sudah dibuat akan muncul di sini.</p><a className="button button-primary" href="http://localhost:3000/#paket">Lihat paket layanan</a></div>;
  return <div className="workspace-service-list">{services.map((service) => <article className="workspace-service-card panel" key={service.id}><div className="workspace-service-icon">{service.service_type === "vps" ? "VPS" : "SH"}</div><div className="workspace-service-main"><div className="workspace-service-title"><div><span className="eyebrow">{service.service_type === "vps" ? "VIRTUAL PRIVATE SERVER" : "SHARED HOSTING"}</span><h2>{service.product_name}</h2></div><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></div><p>{service.domain}</p>{service.status === "provisioning" && <p className="service-status-hint" role="status">Pembayaran diterima. Layanan sedang disiapkan; status diperbarui otomatis.</p>}{service.status === "pending" && <p className="service-status-hint" role="status">Selesaikan pembayaran invoice untuk memulai provisioning.</p>}{service.status === "terminating" && <p className="service-status-hint" role="status">Permintaan penghentian sedang diproses.</p>}<div className="workspace-meta"><span>ID layanan {service.id}</span><span>{service.status === "active" ? "Aktif sejak" : "Dibuat"} {date(service.created_at)}</span><span>Jatuh tempo {date(service.next_due_date)}</span></div></div><button className="button button-light" onClick={() => onOpen(service.id)} disabled={loading}>Detail layanan</button></article>)}</div>;
}

function ServiceDetails({ service, busy, onPower, onPHPVersion, onRevealPassword, rootPassword, onCopy }: { service: ServiceDetail; busy: boolean; onPower: (action: "start" | "stop" | "restart") => void; onPHPVersion: (version: string) => void; onRevealPassword: () => void; rootPassword: string; onCopy: (value: string) => void }) {
  const [phpVersion, setPHPVersion] = useState(service.php_version || "8.2");
  return <div className="workspace-panel panel"><div className="panel-heading"><div><div className="eyebrow">ID LAYANAN {service.id}</div><h2>{service.product_name}</h2><p>{service.domain}</p></div><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></div>
    <div className="workspace-summary-grid"><article className="workspace-stat"><span>CPU</span><strong>{service.specs.cpu_cores} vCPU</strong><small>RAM {service.specs.ram_mb >= 1024 ? `${(service.specs.ram_mb / 1024).toLocaleString("id-ID")} GB` : `${service.specs.ram_mb} MB`}</small></article><article className="workspace-stat"><span>Penyimpanan</span><strong>{service.specs.disk_gb} GB</strong><small>Bandwidth {service.specs.bandwidth_gb} GB</small></article><article className="workspace-stat"><span>Jatuh tempo</span><strong>{date(service.next_due_date)}</strong><small>SSL: {service.ssl_status || "Belum tersedia"}</small></article></div>
    <div className="workspace-detail-grid"><div><span>Alamat layanan</span><strong>{service.domain}</strong><button className="text-link" onClick={() => void onCopy(service.domain)}>Salin alamat</button></div><div><span>Alamat server</span><strong>{service.server_ip || "Belum tersedia"}</strong>{service.server_ip && <button className="text-link" onClick={() => void onCopy(service.server_ip)}>Salin alamat server</button>}</div><div><span>Username sistem</span><strong>{service.system_username || "Belum tersedia"}</strong></div><div><span>Direktori home</span><strong>{service.home_directory || "Belum tersedia"}</strong></div></div>
    {service.service_type === "shared_hosting" && <div className="workspace-info">Termasuk dalam paket: {service.specs.max_databases} database dan {service.specs.max_domains} domain kustom. Database terpakai: {service.databases_used}.</div>}
    {service.service_type === "shared_hosting" && <div className="workspace-vps-controls"><div><strong>Runtime PHP</strong><span>Status runtime: {service.php_runtime_status === "active" ? "Aktif" : service.php_runtime_status === "failed" ? "Perlu diperiksa" : "Belum diterapkan"}</span><span>Paket isolasi per akun dengan batas proses dan memori.</span></div><div className="workspace-button-row"><label className="workspace-select">Versi PHP<select value={phpVersion} onChange={(event) => setPHPVersion(event.target.value)} disabled={busy || service.status !== "active"}><option value="8.2">PHP 8.2</option><option value="8.3">PHP 8.3</option><option value="8.4">PHP 8.4</option><option value="8.5">PHP 8.5</option></select></label><button className="button button-primary" onClick={() => onPHPVersion(phpVersion)} disabled={busy || service.status !== "active"}>{busy ? "Menerapkan…" : "Terapkan versi PHP"}</button></div><small className="workspace-action-hint">Pergantian dapat memulai ulang pool PHP akun ini. Jika host belum menyediakan versi yang dipilih, versi aktif tidak berubah dan kegagalan tercatat.</small></div>}
    {service.vps && <div className="workspace-vps-controls"><div><strong>Kontrol VPS</strong><span>Nama instance: {service.vps.vm_name}</span><span>Status daya: {service.vps.power_state || "belum diketahui"} · {service.vps.os_image}</span><span>IP internal: {service.vps.internal_ip || "Belum tersedia"}</span></div><div className="workspace-button-row"><button className="button button-light" onClick={() => onPower("start")} disabled={busy || service.status !== "active"}>Nyalakan</button><button className="button button-light" onClick={() => onPower("restart")} disabled={busy || service.status !== "active"}>Restart</button><button className="button button-light" onClick={() => onPower("stop")} disabled={busy || service.status !== "active"}>Matikan</button><button className="button button-primary" onClick={onRevealPassword} disabled={busy || service.status !== "active"}>Tampilkan password root</button></div>{service.status !== "active" && <small className="workspace-action-hint">Kontrol daya dan password root hanya tersedia saat status layanan aktif.</small>}{rootPassword && <div className="workspace-secret"><strong>Password root · simpan dengan aman</strong><code>{rootPassword}</code><button className="button button-light" onClick={() => void onCopy(rootPassword)}>Salin password</button><small>Password ditampilkan dari API. Jangan bagikan dan tutup tampilan ini setelah disimpan.</small></div>}</div>}
  </div>;
}

function ClientOverview({ services, invoices, onOpenService, onShowInvoices, onNavigate }: { services: Service[]; invoices: Invoice[]; onOpenService: (id: number) => void; onShowInvoices: () => void; onNavigate: (active: string) => void }) {
  const outstanding = invoices.filter((invoice) => invoice.status === "unpaid" || invoice.status === "overdue").length;
  const firstHosting = services.find((service) => service.service_type === "shared_hosting" && service.status === "active");
  return <>
    <div className="workspace-summary-grid"><article className="workspace-stat"><span>Total layanan</span><strong>{services.length}</strong><small>Terdaftar pada akun Anda</small></article><article className="workspace-stat"><span>Layanan aktif</span><strong>{services.filter((service) => service.status === "active").length}</strong><small>Status terbaru dari server</small></article><article className={`workspace-stat ${outstanding ? "needs-attention" : ""}`}><span>Perlu pembayaran</span><strong>{outstanding}</strong><small>{outstanding ? "Periksa invoice yang belum lunas" : "Tidak ada invoice tertunggak"}</small></article></div>
    <section className="client-next-steps"><div className="next-steps-heading"><div><span className="eyebrow">LANGKAH BERIKUTNYA</span><h2>Kelola layanan Anda</h2></div><span className="next-steps-caption">Akses cepat ke pekerjaan yang sering dilakukan</span></div><div className="next-step-grid">
      <button className="next-step-card" onClick={() => services[0] && onOpenService(services[0].id)} disabled={!services.length}><span className="next-step-number">01</span><span className="next-step-copy"><strong>Lihat layanan</strong><small>{services.length ? `${services.length} layanan terdaftar` : "Belum ada layanan pada akun"}</small></span><span className="next-step-arrow">→</span></button>
      <button className="next-step-card" onClick={() => onNavigate("Domains")} disabled={!firstHosting}><span className="next-step-number">02</span><span className="next-step-copy"><strong>Hubungkan domain</strong><small>{firstHosting ? "Verifikasi domain kustom via DNS TXT" : "Tersedia pada shared hosting"}</small></span><span className="next-step-arrow">→</span></button>
      <button className="next-step-card" onClick={onShowInvoices}><span className="next-step-number">03</span><span className="next-step-copy"><strong>Periksa tagihan</strong><small>{outstanding ? `${outstanding} invoice menunggu pembayaran` : "Riwayat pembayaran dan jatuh tempo"}</small></span><span className="next-step-arrow">→</span></button>
    </div></section>
    <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Layanan terbaru</h2><p>Daftar layanan milik akun Anda</p></div></div>
      {services.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>PAKET</th><th>ALAMAT</th><th>STATUS</th><th>JATUH TEMPO</th><th>AKSI</th></tr></thead><tbody>{services.slice(0, 5).map((service) => <tr key={service.id}><td>{service.product_name}</td><td>{service.domain}</td><td><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></td><td>{date(service.next_due_date)}</td><td><button className="row-action" onClick={() => onOpenService(service.id)}>Detail</button></td></tr>)}</tbody></table></div> : <Empty title="Belum ada layanan" copy="Setelah layanan dibuat, statusnya akan tampil di sini."/>}
    </div>
    <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Invoice terbaru</h2><p>Status pembayaran resmi dari API</p></div><button className="text-link" onClick={onShowInvoices}>Semua invoice →</button></div>
      {invoices.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>INVOICE</th><th>LAYANAN</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{invoices.slice(0, 5).map((invoice) => <tr key={invoice.id}><td>{invoice.invoice_number}</td><td>{invoice.domain}</td><td>{money.format(invoice.total_amount)}</td><td><span className={`workspace-badge ${invoice.status}`}>{statusLabel[invoice.status] || invoice.status}</span></td></tr>)}</tbody></table></div> : <Empty title="Belum ada invoice" copy="Invoice pesanan akun Anda akan tampil di sini."/>}
    </div>
  </>;
}

function Empty({ title, copy }: { title: string; copy: string }) {
  return <div className="workspace-empty"><strong>{title}</strong><p>{copy}</p></div>;
}
