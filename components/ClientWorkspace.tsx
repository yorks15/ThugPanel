"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { APIError, apiRequest } from "../lib/api";

type Service = {
  id: number;
  service_type: "vps" | "shared_hosting";
  domain: string;
  status: string;
  ssl_status: string;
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
  const [databaseServiceId, setDatabaseServiceId] = useState("");
  const [domainServiceId, setDomainServiceId] = useState("");
  const [suffix, setSuffix] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [createdDatabase, setCreatedDatabase] = useState<CreatedDatabase | null>(null);
  const [challenge, setChallenge] = useState<DomainChallenge | null>(null);
  const [rootPassword, setRootPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const hosting = useMemo(() => services.filter((service) => service.service_type === "shared_hosting"), [services]);

  const loadWorkspace = useCallback(async () => {
    try {
      const [serviceRows, invoiceRows] = await Promise.all([
        apiRequest<Service[]>("/api/services"),
        apiRequest<Invoice[]>("/api/invoices"),
      ]);
      setServices(serviceRows);
      setInvoices(invoiceRows);
      setError("");
      setDatabaseServiceId((current) => current || String(serviceRows.find((s) => s.service_type === "shared_hosting")?.id || ""));
      setDomainServiceId((current) => current || String(serviceRows.find((s) => s.service_type === "shared_hosting")?.id || ""));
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
        setDatabaseServiceId((value) => value || String(serviceRows.find((service) => service.service_type === "shared_hosting")?.id || ""));
        setDomainServiceId((value) => value || String(serviceRows.find((service) => service.service_type === "shared_hosting")?.id || ""));
      })
      .catch((err: unknown) => { if (current) setError(err instanceof Error ? err.message : "Tidak dapat memuat data akun."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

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
    try {
      const rows = await apiRequest<HostingDatabase[]>(`/api/services/${serviceId}/databases`);
      setDatabases(rows);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Daftar database gagal dimuat.");
    }
  }, []);

  const loadDomains = useCallback(async (serviceId: string) => {
    if (!serviceId) return;
    try {
      const rows = await apiRequest<CustomDomain[]>(`/api/services/${serviceId}/domains`);
      setDomains(rows);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Daftar domain gagal dimuat.");
    }
  }, []);

  useEffect(() => {
    if (active !== "Databases" || !databaseServiceId) return;
    let current = true;
    apiRequest<HostingDatabase[]>(`/api/services/${databaseServiceId}/databases`)
      .then((rows) => { if (current) { setDatabases(rows); setError(""); } })
      .catch((err: unknown) => { if (current) setError(err instanceof Error ? err.message : "Daftar database gagal dimuat."); });
    return () => { current = false; };
  }, [active, databaseServiceId]);
  useEffect(() => {
    if (active !== "Domains" || !domainServiceId) return;
    let current = true;
    apiRequest<CustomDomain[]>(`/api/services/${domainServiceId}/domains`)
      .then((rows) => { if (current) { setDomains(rows); setError(""); } })
      .catch((err: unknown) => { if (current) setError(err instanceof Error ? err.message : "Daftar domain gagal dimuat."); });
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
      <div><div className="eyebrow"><span className="live-dot"/> DATA AKUN TERHUBUNG</div><h1>{active === "Overview" ? "Layanan hosting kamu" : active}</h1><p>Data dan tindakan di halaman ini berasal dari API untuk akun yang sedang login.</p></div>
      <button className="button button-light" onClick={() => { setLoading(true); void loadWorkspace(); }} disabled={busy || loading}><span aria-hidden="true">↻</span> Muat ulang</button>
    </div>

    {error && <div className="workspace-error" role="alert">{error}</div>}
    {notice && <div className="workspace-notice" role="status">{notice}</div>}

    {active === "Invoices" ? <>
      <div className="workspace-summary-grid">
        <article className="workspace-stat"><span>Total invoice</span><strong>{invoices.length}</strong><small>Invoice akun ini</small></article>
        <article className="workspace-stat"><span>Belum dibayar</span><strong>{invoices.filter((invoice) => invoice.status === "unpaid").length}</strong><small>Status dari backend</small></article>
        <article className="workspace-stat"><span>Total lunas</span><strong>{money.format(invoices.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.total_amount, 0))}</strong><small>Akumulasi invoice lunas</small></article>
      </div>
      <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Riwayat invoice</h2><p>Invoice yang dimiliki akun ini</p></div></div>
        {invoices.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>INVOICE</th><th>LAYANAN</th><th>TOTAL</th><th>STATUS</th><th>JATUH TEMPO</th><th>DIBAYAR</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id}><td><strong className="module-primary-cell">{invoice.invoice_number}</strong></td><td>{invoice.domain}</td><td>{money.format(invoice.total_amount)}</td><td><span className={`workspace-badge ${invoice.status}`}>{statusLabel[invoice.status] || invoice.status}</span></td><td>{date(invoice.due_date)}</td><td>{date(invoice.paid_at)}</td></tr>)}</tbody></table></div> : <Empty title="Belum ada invoice" copy="Invoice dari pesanan akun ini akan tampil di sini."/>}
      </div>
    </> : active === "Databases" ? <>
      <ServiceSelect services={hosting} value={databaseServiceId} onChange={(value) => { setSelectedHostingDetail(null); setDatabaseServiceId(value); }} label="Pilih shared hosting"/>
      {databaseServiceId ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Database hosting</h2><p>Suffix hanya memakai huruf kecil dan angka, 1–16 karakter.</p></div><span className="workspace-capacity">{databases.length} / {selectedHostingDetail?.id === Number(databaseServiceId) ? selectedHostingDetail.specs.max_databases : "…"} database</span></div>
        <form className="workspace-inline-form" onSubmit={createDatabase}><label>Suffix nama database<input value={suffix} onChange={(event) => setSuffix(event.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16))} placeholder="misalnya website" required maxLength={16} pattern="[a-z0-9]{1,16}" disabled={busy}/></label><button className="button button-primary" disabled={busy || selectedHostingDetail?.id !== Number(databaseServiceId) || databases.length >= (selectedHostingDetail?.specs.max_databases ?? 0)}>Buat database</button></form>
        {createdDatabase && <div className="workspace-secret"><strong>Kredensial database — password hanya tampil saat dibuat</strong><code>{createdDatabase.db_name} · {createdDatabase.db_user} · host {createdDatabase.host}</code><code>Password: {createdDatabase.password}</code><button className="button button-light" onClick={() => void copy(createdDatabase.password)}>Salin password</button><button className="text-link" onClick={() => setCreatedDatabase(null)}>Tutup</button></div>}
        {databases.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>NAMA DATABASE</th><th>USER DATABASE</th><th>DIBUAT</th><th>AKSI</th></tr></thead><tbody>{databases.map((db) => <tr key={db.id}><td><strong className="module-primary-cell">{db.db_name}</strong></td><td>{db.db_user}</td><td>{date(db.created_at)}</td><td><button className="workspace-danger-link" onClick={() => void deleteDatabase(db)} disabled={busy}>Hapus</button></td></tr>)}</tbody></table></div> : <Empty title="Belum ada database" copy="Buat database pertama untuk layanan shared hosting ini."/>}
      </div> : <Empty title="Belum ada layanan shared hosting" copy="Database hanya tersedia untuk layanan shared hosting aktif."/>}
    </> : active === "Domains" ? <>
      <ServiceSelect services={hosting} value={domainServiceId} onChange={(value) => { setSelectedHostingDetail(null); setDomainServiceId(value); }} label="Pilih shared hosting"/>
      {domainServiceId ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Domain kustom</h2><p>Tambahkan domain yang Anda miliki dan verifikasi kontrol DNS-nya.</p></div><span className="workspace-capacity">{domains.length} / {selectedHostingDetail?.id === Number(domainServiceId) ? selectedHostingDetail.specs.max_domains : "…"} domain</span></div>
        <div className="workspace-info">Verifikasi TXT membuktikan kepemilikan domain. Pengaturan virtual host agar domain menampilkan website akan tersedia setelah integrasi provisioning.</div>
        <form className="workspace-inline-form" onSubmit={createDomain}><label>Domain<input type="text" value={domainInput} onChange={(event) => setDomainInput(event.target.value)} placeholder="contoh.com" required disabled={busy}/></label><button className="button button-primary" disabled={busy || selectedHostingDetail?.id !== Number(domainServiceId) || domains.length >= (selectedHostingDetail?.specs.max_domains ?? 0)}>Buat kode verifikasi</button></form>
        {challenge && <div className="workspace-secret"><strong>Tambahkan TXT record ini di pengelola DNS. Token hanya ditampilkan saat dibuat.</strong><code>Nama / Host: {challenge.txt_name}</code><code>Nilai: {challenge.txt_value}</code><code>Berlaku sampai: {date(challenge.expires_at)}</code><button className="button button-light" onClick={() => void copy(challenge.txt_value)}>Salin token</button></div>}
        {domains.length ? <div className="table-scroll"><table className="module-table"><thead><tr><th>DOMAIN</th><th>STATUS</th><th>DIBUAT</th><th>AKSI</th></tr></thead><tbody>{domains.map((domain) => <tr key={domain.id}><td><strong className="module-primary-cell">{domain.domain}</strong></td><td><span className={`workspace-badge ${domain.status}`}>{statusLabel[domain.status] || domain.status}</span></td><td>{date(domain.created_at)}</td><td className="workspace-row-actions">{domain.status === "pending_verification" && <button className="row-action" onClick={() => void verifyDomain(domain)} disabled={busy}>Periksa TXT</button>}<button className="workspace-danger-link" onClick={() => void deleteDomain(domain)} disabled={busy}>Hapus</button></td></tr>)}</tbody></table></div> : <Empty title="Belum ada domain kustom" copy="Subdomain platform tetap tersedia sebagai alamat awal layanan."/>}
      </div> : <Empty title="Belum ada shared hosting" copy="Domain kustom hanya didukung untuk layanan shared hosting."/>}
    </> : active === "Services" ? selected ? <>
      <button className="text-link workspace-back" onClick={() => setSelected(null)}>‹ Kembali ke layanan</button>
      {busy && !selected && <div className="workspace-state">Memuat detail layanan…</div>}
      <ServiceDetails service={selected} onPower={(action) => void powerAction(selected, action)} onRevealPassword={() => void revealRootPassword(selected)} rootPassword={rootPassword} onCopy={copy} />
      {selected.service_type === "shared_hosting" && <button className="button button-light" onClick={() => onNavigate("Databases")}>Kelola database</button>}
    </> : <ServiceList services={services} onOpen={(id) => { setRootPassword(""); void loadServiceDetail(id); }} loading={busy}/>
      : active === "Usage & billing" ? <>
        <div className="workspace-summary-grid">{services.map((service) => <article className="workspace-stat" key={service.id}><span>{service.product_name}</span><strong>{statusLabel[service.status] || service.status}</strong><small>{service.domain}</small><p>CPU {service.service_type === "vps" ? "tersedia" : "—"} · invoice berikutnya {date(service.next_due_date)}</p></article>)}</div>
      </> : active === "My account" ? <div className="workspace-panel panel"><div className="panel-heading"><div><h2>Informasi akun</h2><p>Profil akun dari API autentikasi</p></div></div><div className="workspace-detail-grid"><div><span>Nama</span><strong>{user.name}</strong></div><div><span>Email</span><strong>{user.email}</strong></div><div><span>Telepon</span><strong>{user.phone || "Belum diisi"}</strong></div><div><span>Status akun</span><strong>{statusLabel[user.status] || user.status}</strong></div></div></div>
        : <ClientOverview services={services} invoices={invoices} onOpenService={(id) => { void loadServiceDetail(id); onNavigate("Services"); }} onShowInvoices={() => onNavigate("Invoices")} />}
  </section>;
}

function ServiceSelect({ services, value, onChange, label }: { services: Service[]; value: string; onChange: (value: string) => void; label: string }) {
  return <label className="workspace-select">{label}<select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Pilih layanan</option>{services.map((service) => <option key={service.id} value={service.id}>{service.product_name} · {service.domain}</option>)}</select></label>;
}

function ServiceList({ services, onOpen, loading }: { services: Service[]; onOpen: (id: number) => void; loading: boolean }) {
  if (!services.length) return <Empty title="Belum ada layanan" copy="Layanan dari pesanan yang sudah dibuat akan muncul di sini."/>;
  return <div className="workspace-service-list">{services.map((service) => <article className="workspace-service-card panel" key={service.id}><div className="workspace-service-icon">{service.service_type === "vps" ? "VPS" : "SH"}</div><div className="workspace-service-main"><div className="workspace-service-title"><div><span className="eyebrow">{service.service_type === "vps" ? "VIRTUAL PRIVATE SERVER" : "SHARED HOSTING"}</span><h2>{service.product_name}</h2></div><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></div><p>{service.domain}</p><div className="workspace-meta"><span>ID layanan {service.id}</span><span>Aktif sejak {date(service.created_at)}</span><span>Jatuh tempo {date(service.next_due_date)}</span></div></div><button className="button button-light" onClick={() => onOpen(service.id)} disabled={loading}>Detail layanan</button></article>)}</div>;
}

function ServiceDetails({ service, onPower, onRevealPassword, rootPassword, onCopy }: { service: ServiceDetail; onPower: (action: "start" | "stop" | "restart") => void; onRevealPassword: () => void; rootPassword: string; onCopy: (value: string) => void }) {
  return <div className="workspace-panel panel"><div className="panel-heading"><div><div className="eyebrow">ID LAYANAN {service.id}</div><h2>{service.product_name}</h2><p>{service.domain}</p></div><span className={`workspace-badge ${service.status}`}>{statusLabel[service.status] || service.status}</span></div>
    <div className="workspace-summary-grid"><article className="workspace-stat"><span>CPU</span><strong>{service.specs.cpu_cores} vCPU</strong><small>RAM {service.specs.ram_mb >= 1024 ? `${(service.specs.ram_mb / 1024).toLocaleString("id-ID")} GB` : `${service.specs.ram_mb} MB`}</small></article><article className="workspace-stat"><span>Penyimpanan</span><strong>{service.specs.disk_gb} GB</strong><small>Bandwidth {service.specs.bandwidth_gb} GB</small></article><article className="workspace-stat"><span>Jatuh tempo</span><strong>{date(service.next_due_date)}</strong><small>SSL: {service.ssl_status || "Belum tersedia"}</small></article></div>
    <div className="workspace-detail-grid"><div><span>Alamat layanan</span><strong>{service.domain}</strong></div><div><span>Server</span><strong>{service.server_ip}</strong></div><div><span>Username sistem</span><strong>{service.system_username || "Belum tersedia"}</strong></div><div><span>Direktori home</span><strong>{service.home_directory || "Belum tersedia"}</strong></div></div>
    {service.service_type === "shared_hosting" && <div className="workspace-info">Kuota paket: {service.specs.max_databases} database dan {service.specs.max_domains} domain kustom. Database terpakai: {service.databases_used}.</div>}
    {service.vps && <div className="workspace-vps-controls"><div><strong>VPS {service.vps.vm_name}</strong><span>Status daya: {service.vps.power_state || "belum diketahui"} · {service.vps.os_image}</span><span>IP internal: {service.vps.internal_ip || "Belum tersedia"}</span></div><div className="workspace-button-row"><button className="button button-light" onClick={() => onPower("start")}>Start</button><button className="button button-light" onClick={() => onPower("restart")}>Restart</button><button className="button button-light" onClick={() => onPower("stop")}>Stop</button><button className="button button-primary" onClick={onRevealPassword}>Tampilkan password root</button></div>{rootPassword && <div className="workspace-secret"><strong>Root password</strong><code>{rootPassword}</code><button className="button button-light" onClick={() => onCopy(rootPassword)}>Salin</button><small>Password ditampilkan dari API. Simpan secara aman dan jangan bagikan.</small></div>}</div>}
  </div>;
}

function ClientOverview({ services, invoices, onOpenService, onShowInvoices }: { services: Service[]; invoices: Invoice[]; onOpenService: (id: number) => void; onShowInvoices: () => void }) {
  return <>
    <div className="workspace-summary-grid"><article className="workspace-stat"><span>Total layanan</span><strong>{services.length}</strong><small>Data dari API</small></article><article className="workspace-stat"><span>Layanan aktif</span><strong>{services.filter((service) => service.status === "active").length}</strong><small>Status saat ini</small></article><article className="workspace-stat"><span>Invoice belum lunas</span><strong>{invoices.filter((invoice) => invoice.status === "unpaid" || invoice.status === "overdue").length}</strong><small>Invoice akun</small></article></div>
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
