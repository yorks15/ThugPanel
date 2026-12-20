"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { APIError, apiRequest } from "../lib/api";

type Page<T> = { items: T[]; page: number; per_page: number; total: number };
type Overview = { clients: { total: number; active: number; suspended: number }; services: { pending: number; provisioning: number; active: number; suspended: number; terminated: number }; revenue: { total: number; this_month: number }; unpaid_invoices: number; failed_provisioning_24h: number };
type User = { id: number; name: string; email: string; phone: string | null; role: string; status: string; services_count: number; active_services: number; created_at: string };
type ClientService = { id: number; type: string; product: string; domain: string; status: string; created_at: string };
type Capacity = { ram_total_bytes: number; ram_available_bytes: number; storage_pool: string; storage_total_bytes: number; storage_free_bytes: number; measured_at: string };
type Server = { id: number; name: string; ip_address: string; os_type: string; web_server: string; agent_endpoint: string; max_vps_slots: number; max_hosting_slots: number; used_vps_slots: number; used_hosting_slots: number; vps_ram_reserve_mb: number; vps_storage_reserve_gb: number; capacity_status: string; capacity?: Capacity; is_active: boolean };
type Product = { id: number; server_id: number; server_name: string; type: string; name: string; cpu_cores: number; ram_mb: number; disk_gb: number; bandwidth_gb: number; max_databases: number; max_domains: number; shell_access: boolean; price_monthly: number; is_active: boolean; active_services: number; updated_at: string };
type Invoice = { id: number; invoice_number: string; user_id: number; user_name: string; user_email: string; service_id: number; domain: string; total_amount: number; status: string; due_date: string; paid_at: string | null; payment_method: string | null; created_at: string };
type ProvisioningLog = { id: number; service_id: number; domain: string; action: string; command_executed: string | null; output_log: string | null; is_success: boolean; created_at: string };
type WebhookLog = { id: number; gateway: string; event_type: string | null; reference_id: string | null; signature_valid: boolean; is_processed: boolean; ip_address: string; created_at: string };

const money = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const date = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(value)) : "—";
const gib = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
const statusText: Record<string, string> = { active: "Aktif", suspended: "Ditangguhkan", pending: "Menunggu", provisioning: "Diproses", terminating: "Mengakhiri layanan", terminated: "Dihentikan", paid: "Lunas", unpaid: "Belum dibayar", overdue: "Terlambat", cancelled: "Dibatalkan" };

export default function AdminWorkspace({ active, onNavigate }: { active: string; onNavigate: (active: string) => void }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<Page<User> | null>(null);
  const [servers, setServers] = useState<Server[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Page<Invoice> | null>(null);
  const [logs, setLogs] = useState<Page<ProvisioningLog | WebhookLog> | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyID, setBusyID] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [invoiceStatus, setInvoiceStatus] = useState("");
  const [logType, setLogType] = useState<"provisioning" | "webhook">("provisioning");
  const [failedOnly, setFailedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Product | null>(null);
  const [expandedUser, setExpandedUser] = useState<number | null>(null);
  const [clientServices, setClientServices] = useState<ClientService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (active === "Overview") setOverview(await apiRequest<Overview>("/api/admin/overview"));
      else if (active === "Users") {
        const params = new URLSearchParams({ page: String(page), per_page: "20" });
        if (query.trim()) params.set("q", query.trim());
        if (roleFilter) params.set("role", roleFilter);
        if (userStatus) params.set("status", userStatus);
        setUsers(await apiRequest<Page<User>>(`/api/admin/users?${params}`));
      } else if (active === "Servers") setServers(await apiRequest<Server[]>("/api/admin/servers"));
      else if (active === "Products") setProducts(await apiRequest<Product[]>("/api/admin/products"));
      else if (active === "Invoices") {
        const params = new URLSearchParams({ page: String(page), per_page: "20" });
        if (invoiceStatus) params.set("status", invoiceStatus);
        setInvoices(await apiRequest<Page<Invoice>>(`/api/admin/invoices?${params}`));
      } else if (active === "Logs") {
        const params = new URLSearchParams({ type: logType, page: String(page), per_page: "20" });
        if (failedOnly) params.set("failed", "1");
        setLogs(await apiRequest<Page<ProvisioningLog | WebhookLog>>(`/api/admin/logs?${params}`));
      }
      setNotice("");
    } catch (cause) {
      setError(cause instanceof APIError && cause.status === 403 ? "Akses ditolak oleh API. Pastikan akun yang masuk memiliki role admin." : cause instanceof Error ? cause.message : "Data admin tidak dapat dimuat.");
    } finally { setLoading(false); }
  }, [active, failedOnly, invoiceStatus, logType, page, query, roleFilter, userStatus]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function setAccountStatus(user: User) {
    const status = user.status === "active" ? "suspended" : "active";
    if (!window.confirm(`${status === "suspended" ? "Tangguhkan" : "Aktifkan kembali"} akun ${user.email}?`)) return;
    setBusyID(user.id); setError("");
    try { await apiRequest<User>(`/api/admin/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); setNotice(`Status akun ${user.email} diperbarui.`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Status akun gagal diperbarui."); }
    finally { setBusyID(null); }
  }

  async function toggleClientServices(userID: number) {
    if (expandedUser === userID) { setExpandedUser(null); return; }
    setExpandedUser(userID); setServicesLoading(true); setError("");
    try { setClientServices(await apiRequest<ClientService[]>(`/api/admin/users/${userID}/services`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Layanan klien gagal dimuat."); }
    finally { setServicesLoading(false); }
  }

  async function terminateClientService(service: ClientService) {
    if (!window.confirm(`Akhiri layanan ${service.product} (${service.domain})? Resource layanan akan dibersihkan oleh agent. Akun klien dan riwayat invoice tetap ada.`)) return;
    setBusyID(service.id); setError("");
    try {
      await apiRequest(`/api/admin/services/${service.id}/terminate`, { method: "POST" });
      setNotice(`Terminasi layanan ${service.domain} diminta. Slot tetap terpakai sampai cleanup agent berhasil.`);
      if (expandedUser !== null) setClientServices(await apiRequest<ClientService[]>(`/api/admin/users/${expandedUser}/services`));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Permintaan terminasi gagal."); }
    finally { setBusyID(null); }
  }

  async function retryProvisioning(log: ProvisioningLog) {
    if (!window.confirm(`Ulangi provisioning layanan #${log.service_id} (${log.domain})? Log kegagalan lama tetap disimpan. Agent akan mencoba membuat resource layanan di server.`)) return;
    setBusyID(log.service_id); setError("");
    try {
      await apiRequest(`/api/admin/services/${log.service_id}/provisioning-retry`, { method: "POST" });
      await load();
      setNotice(`Retry provisioning layanan #${log.service_id} masuk antrean. Log percobaan lama tetap tersimpan.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Retry provisioning gagal diminta."); }
    finally { setBusyID(null); }
  }

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    setBusyID(editing.id); setError("");
    const body = { name: editing.name, cpu_cores: editing.cpu_cores, ram_mb: editing.ram_mb, disk_gb: editing.disk_gb, bandwidth_gb: editing.bandwidth_gb, max_databases: editing.max_databases, max_domains: editing.max_domains, shell_access: editing.shell_access, price_monthly: editing.price_monthly, is_active: editing.is_active };
    try { await apiRequest<Product>(`/api/admin/products/${editing.id}`, { method: "PUT", body: JSON.stringify(body) }); setEditing(null); setNotice("Paket berhasil diperbarui."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Paket gagal diperbarui."); }
    finally { setBusyID(null); }
  }

  const pages = active === "Users" ? users : active === "Invoices" ? invoices : logs;
  const retryableLogIDs = new Set<number>();
  if (active === "Logs" && logType === "provisioning" && !failedOnly && page === 1) {
    const seenServices = new Set<number>();
    for (const row of (logs?.items as ProvisioningLog[] | undefined) ?? []) {
      if (seenServices.has(row.service_id)) continue;
      seenServices.add(row.service_id);
      if (!row.is_success && (row.action === "create_vps" || row.action === "create_hosting")) retryableLogIDs.add(row.id);
    }
  }
  const heading = active === "Overview" ? "Ringkasan platform" : active === "Users" ? "Pengguna" : active === "Servers" ? "Server" : active === "Products" ? "Produk & paket" : active === "Invoices" ? "Invoice" : "Log operasional";

  return <div className="admin-workspace">
    <header className="admin-heading"><div><div className="eyebrow">ADMINISTRATOR · DATA API</div><h1>{heading}</h1><p>Data dan perubahan dibaca atau diproses melalui endpoint admin yang dilindungi API.</p></div><button className="button button-light" onClick={() => void load()} disabled={loading}>{loading ? "Memuat…" : "Muat ulang"}</button></header>
    {error && <div className="workspace-error" role="alert">{error}</div>}{notice && <div className="workspace-notice" role="status">{notice}</div>}

    {active === "Overview" && <>{!overview && loading ? <div className="workspace-state">Memuat ringkasan…</div> : overview && <>
      <section className="admin-metrics" aria-label="Metrik utama">
        <article><span>Klien terdaftar</span><strong>{overview.clients.total}</strong><small>{overview.clients.active} aktif · {overview.clients.suspended} ditangguhkan</small></article>
        <article><span>Layanan aktif</span><strong>{overview.services.active}</strong><small>{overview.services.pending} menunggu · {overview.services.provisioning} diproses</small></article>
        <article><span>Pendapatan bulan ini</span><strong>{money.format(overview.revenue.this_month)}</strong><small>Total lunas: {money.format(overview.revenue.total)}</small></article>
        <article><span>Invoice belum lunas</span><strong>{overview.unpaid_invoices}</strong><small>Termasuk yang melewati jatuh tempo</small></article>
        <article><span>Provisioning gagal</span><strong>{overview.failed_provisioning_24h}</strong><small>Dalam 24 jam terakhir</small></article>
        <article><span>Layanan ditangguhkan</span><strong>{overview.services.suspended}</strong><small>{overview.services.terminated} dihentikan</small></article>
      </section>
      <section className="admin-attention panel"><div className="admin-attention-heading"><div><span className="eyebrow">TINDAKAN OPERASIONAL</span><h2>Yang perlu diperiksa</h2><p>Gunakan pintasan ini untuk meninjau antrean kerja.</p></div></div><div className="admin-attention-grid">
        <button className={`admin-attention-item ${overview.failed_provisioning_24h ? "attention" : "clear"}`} onClick={() => onNavigate("Logs")}><span className="attention-count">{overview.failed_provisioning_24h}</span><span><strong>Provisioning gagal</strong><small>{overview.failed_provisioning_24h ? "Tinjau log dan retry yang tersedia" : "Tidak ada kegagalan 24 jam terakhir"}</small></span><span className="next-step-arrow">→</span></button>
        <button className={`admin-attention-item ${overview.unpaid_invoices ? "attention" : "clear"}`} onClick={() => onNavigate("Invoices")}><span className="attention-count">{overview.unpaid_invoices}</span><span><strong>Invoice menunggu</strong><small>{overview.unpaid_invoices ? "Periksa status pembayaran pelanggan" : "Tidak ada invoice tertunggak"}</small></span><span className="next-step-arrow">→</span></button>
        <button className="admin-attention-item clear" onClick={() => onNavigate("Servers")}><span className="attention-icon">↗</span><span><strong>Kapasitas server</strong><small>Lihat slot dan hasil pengukuran host</small></span><span className="next-step-arrow">→</span></button>
      </div></section>
      <section className="panel admin-panel"><h2>Status layanan</h2><p>Ringkasan dari database API</p><div className="admin-inline-stats"><span>Menunggu <b>{overview.services.pending}</b></span><span>Diproses <b>{overview.services.provisioning}</b></span><span>Aktif <b>{overview.services.active}</b></span><span>Ditangguhkan <b>{overview.services.suspended}</b></span></div></section>
    </>}</>}

    {active === "Users" && <section className="panel admin-panel"><div className="admin-filters"><input aria-label="Cari pengguna" placeholder="Cari nama atau email" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} /><select aria-label="Filter role" value={roleFilter} onChange={e => { setRoleFilter(e.target.value); setPage(1); }}><option value="">Semua role</option><option value="client">Klien</option><option value="admin">Admin</option></select><select aria-label="Filter status pengguna" value={userStatus} onChange={e => { setUserStatus(e.target.value); setPage(1); }}><option value="">Semua status</option><option value="active">Aktif</option><option value="suspended">Ditangguhkan</option></select></div>
      <div className="table-scroll"><table><thead><tr><th>PENGGUNA</th><th>ROLE</th><th>LAYANAN</th><th>STATUS</th><th>TERDAFTAR</th><th>AKSI</th></tr></thead><tbody>{users?.items.map(u => <Fragment key={u.id}><tr><td><strong>{u.name}</strong><small className="admin-cell-sub">{u.email}{u.phone ? ` · ${u.phone}` : ""}</small></td><td>{u.role === "client" ? "Klien" : "Admin"}</td><td>{u.active_services} aktif / {u.services_count}</td><td><span className={`workspace-badge ${u.status}`}>{statusText[u.status] || u.status}</span></td><td>{date(u.created_at)}</td><td><button className="admin-action" disabled={u.role !== "client"} onClick={() => void toggleClientServices(u.id)}>{expandedUser === u.id ? "Tutup layanan" : "Lihat layanan"}</button> <button className="admin-action" disabled={busyID === u.id || u.role === "admin"} onClick={() => void setAccountStatus(u)}>{busyID === u.id ? "Menyimpan…" : u.status === "active" ? "Tangguhkan" : "Aktifkan"}</button></td></tr>{expandedUser === u.id && <tr><td colSpan={6}><div className="admin-client-services">{servicesLoading ? "Memuat layanan…" : clientServices.length ? clientServices.map(service => <div className="admin-client-service" key={service.id}><div><strong>{service.product}</strong><small>{service.domain} · ID {service.id} · {service.type === "shared_hosting" ? "Shared hosting" : "VPS"}</small>{service.status === "terminating" && <small role="status">Agent sedang membersihkan resource. Slot tersedia setelah status menjadi Dihentikan.</small>}</div><span className={`workspace-badge ${service.status}`}>{statusText[service.status] || service.status}</span>{service.status === "active" || service.status === "suspended" ? <button className="admin-action admin-danger-action" disabled={busyID === service.id} onClick={() => void terminateClientService(service)}>{busyID === service.id ? "Memproses…" : "Akhiri layanan"}</button> : null}</div>) : <span>Klien ini belum memiliki layanan.</span>}</div></td></tr>}</Fragment>)}</tbody></table>{users?.items.length === 0 && <div className="workspace-empty">Tidak ada pengguna yang cocok.</div>}</div>
      <Pager data={pages} page={page} setPage={setPage} /></section>}

    {active === "Servers" && <section className="panel admin-panel"><div className="table-scroll"><table><thead><tr><th>SERVER</th><th>OS / WEB</th><th>SLOT VPS</th><th>SLOT HOSTING</th><th>KAPASITAS VPS</th><th>STATUS</th><th>AGENT</th></tr></thead><tbody>{servers.map(s => <tr key={s.id}><td><strong>{s.name}</strong><small className="admin-cell-sub">{s.ip_address}</small></td><td>{s.os_type} / {s.web_server}</td><td>{s.used_vps_slots} / {s.max_vps_slots}</td><td>{s.used_hosting_slots} / {s.max_hosting_slots}</td><td>{s.capacity_status === "measured" && s.capacity ? <><strong>RAM bebas {gib(s.capacity.ram_available_bytes)} / {gib(s.capacity.ram_total_bytes)}</strong><small className="admin-cell-sub">Pool {s.capacity.storage_pool}: {gib(s.capacity.storage_free_bytes)} bebas / {gib(s.capacity.storage_total_bytes)}</small><small className="admin-cell-sub">Cadangan VPS: {s.vps_ram_reserve_mb} MB RAM + {s.vps_storage_reserve_gb} GiB</small><small className="admin-cell-sub">Diukur {new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(s.capacity.measured_at))}</small></> : <span>Tidak diketahui — VPS tidak tersedia</span>}</td><td><span className={`workspace-badge ${s.is_active ? "active" : "suspended"}`}>{s.is_active ? "Aktif" : "Nonaktif"}</span></td><td>{s.agent_endpoint ? "Dikonfigurasi" : "Belum dikonfigurasi"}</td></tr>)}</tbody></table>{servers.length === 0 && !loading && <div className="workspace-empty">Belum ada server.</div>}</div><p className="admin-footnote">Kapasitas dibaca langsung dari agent dan storage pool Incus saat halaman dimuat. Data tidak tersedia atau agent/pool tidak merespons berarti VPS tidak tersedia. Cadangan untuk host ini: 2 GiB RAM dan 50 GiB storage.</p></section>}

    {active === "Products" && <section className="panel admin-panel"><div className="table-scroll"><table><thead><tr><th>PAKET</th><th>SERVER</th><th>HARGA / BULAN</th><th>SPESIFIKASI</th><th>LAYANAN</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small className="admin-cell-sub">{p.type === "shared_hosting" ? "Shared hosting" : "VPS"}</small></td><td>{p.server_name}</td><td>{money.format(p.price_monthly)}</td><td>{p.cpu_cores} vCPU · {p.ram_mb} MB · {p.disk_gb} GB{p.type === "shared_hosting" ? ` · ${p.max_databases} DB · ${p.max_domains} domain` : ""}</td><td>{p.active_services}</td><td><span className={`workspace-badge ${p.is_active ? "active" : "suspended"}`}>{p.is_active ? "Aktif" : "Nonaktif"}</span></td><td><button className="admin-action" onClick={() => setEditing({ ...p })}>Ubah</button></td></tr>)}</tbody></table>{products.length === 0 && !loading && <div className="workspace-empty">Belum ada produk.</div>}</div><p className="admin-footnote">Type dan server produk tidak dapat diubah karena menjadi acuan layanan yang sudah dibuat.</p></section>}

    {active === "Invoices" && <section className="panel admin-panel"><div className="admin-filters"><select aria-label="Filter status invoice" value={invoiceStatus} onChange={e => { setInvoiceStatus(e.target.value); setPage(1); }}><option value="">Semua status</option><option value="unpaid">Belum dibayar</option><option value="paid">Lunas</option><option value="overdue">Terlambat</option><option value="cancelled">Dibatalkan</option></select></div><div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>PELANGGAN</th><th>LAYANAN</th><th>TOTAL</th><th>STATUS</th><th>JATUH TEMPO</th><th>DIBAYAR</th></tr></thead><tbody>{invoices?.items.map(i => <tr key={i.id}><td><strong>{i.invoice_number}</strong></td><td>{i.user_name}<small className="admin-cell-sub">{i.user_email}</small></td><td>{i.domain}</td><td>{money.format(i.total_amount)}</td><td><span className={`workspace-badge ${i.status}`}>{statusText[i.status] || i.status}</span></td><td>{date(i.due_date)}</td><td>{date(i.paid_at)}</td></tr>)}</tbody></table>{invoices?.items.length === 0 && <div className="workspace-empty">Tidak ada invoice.</div>}</div><Pager data={pages} page={page} setPage={setPage} /></section>}

    {active === "Logs" && <section className="panel admin-panel"><div className="admin-filters"><select aria-label="Jenis log" value={logType} onChange={e => { setLogType(e.target.value as "provisioning" | "webhook"); setPage(1); }}><option value="provisioning">Provisioning</option><option value="webhook">Webhook</option></select><label className="admin-checkbox"><input type="checkbox" checked={failedOnly} onChange={e => { setFailedOnly(e.target.checked); setPage(1); }} /> Hanya gagal / bermasalah</label></div>
      {logType === "provisioning" ? <div className="table-scroll"><table><thead><tr><th>WAKTU</th><th>LAYANAN</th><th>AKSI</th><th>HASIL</th><th>OUTPUT</th><th>AKSI ADMIN</th></tr></thead><tbody>{(logs?.items as ProvisioningLog[] | undefined)?.map(l => <tr key={l.id}><td>{date(l.created_at)}</td><td>{l.domain} · #{l.service_id}</td><td>{l.action}</td><td><span className={`workspace-badge ${l.is_success ? "active" : "suspended"}`}>{l.is_success ? "Berhasil" : "Gagal"}</span></td><td className="admin-log-output">{l.output_log || "—"}</td><td>{retryableLogIDs.has(l.id) ? <button className="admin-action" disabled={busyID === l.service_id} onClick={() => void retryProvisioning(l)}>{busyID === l.service_id ? "Mengantrekan…" : "Coba provisioning lagi"}</button> : "—"}</td></tr>)}</tbody></table></div> : <div className="table-scroll"><table><thead><tr><th>WAKTU</th><th>GATEWAY / EVENT</th><th>REFERENSI</th><th>SIGNATURE</th><th>DIPROSES</th><th>IP</th></tr></thead><tbody>{(logs?.items as WebhookLog[] | undefined)?.map(l => <tr key={l.id}><td>{date(l.created_at)}</td><td>{l.gateway} / {l.event_type || "—"}</td><td>{l.reference_id || "—"}</td><td><span className={`workspace-badge ${l.signature_valid ? "active" : "suspended"}`}>{l.signature_valid ? "Valid" : "Invalid"}</span></td><td><span className={`workspace-badge ${l.is_processed ? "active" : "suspended"}`}>{l.is_processed ? "Ya" : "Belum"}</span></td><td>{l.ip_address}</td></tr>)}</tbody></table></div>}
      {logs?.items.length === 0 && !loading && <div className="workspace-empty">Belum ada log untuk filter ini.</div>}<Pager data={pages} page={page} setPage={setPage} /></section>}

    {editing && <div className="admin-modal-backdrop" role="presentation"><form className="admin-product-form" onSubmit={saveProduct}><div className="admin-modal-head"><div><span className="eyebrow">EDIT PRODUK</span><h2>{editing.name}</h2></div><button type="button" aria-label="Tutup" onClick={() => setEditing(null)}>×</button></div>
      <label>Nama produk<input required minLength={3} maxLength={100} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })}/></label><div className="admin-form-grid"><label>Harga bulanan (Rp)<input type="number" min="1000" max="100000000" step="1" value={editing.price_monthly} onChange={e => setEditing({ ...editing, price_monthly: Number(e.target.value) })}/></label><label>vCPU<input type="number" min="1" max="255" value={editing.cpu_cores} onChange={e => setEditing({ ...editing, cpu_cores: Number(e.target.value) })}/></label><label>RAM (MB)<input type="number" min="128" value={editing.ram_mb} onChange={e => setEditing({ ...editing, ram_mb: Number(e.target.value) })}/></label><label>Disk (GB)<input type="number" min="1" value={editing.disk_gb} onChange={e => setEditing({ ...editing, disk_gb: Number(e.target.value) })}/></label><label>Bandwidth (GB)<input type="number" min="1" value={editing.bandwidth_gb} onChange={e => setEditing({ ...editing, bandwidth_gb: Number(e.target.value) })}/></label><label>Kuota database<input type="number" min="0" max="255" value={editing.max_databases} onChange={e => setEditing({ ...editing, max_databases: Number(e.target.value) })}/></label><label>Kuota domain<input type="number" min="0" max="255" value={editing.max_domains} onChange={e => setEditing({ ...editing, max_domains: Number(e.target.value) })}/></label></div>
      <label className="admin-checkbox"><input type="checkbox" checked={editing.is_active} onChange={e => setEditing({ ...editing, is_active: e.target.checked })}/> Produk tersedia untuk checkout</label><div className="admin-modal-actions"><button className="button button-light" type="button" onClick={() => setEditing(null)}>Batal</button><button className="button button-primary" type="submit" disabled={busyID === editing.id}>{busyID === editing.id ? "Menyimpan…" : "Simpan perubahan"}</button></div></form></div>}
  </div>;
}

function Pager({ data, page, setPage }: { data: Page<unknown> | null; page: number; setPage: (n: number) => void }) {
  if (!data) return null;
  const count = Math.max(1, Math.ceil(data.total / data.per_page));
  return <footer className="admin-pager"><span>{data.total} data · Halaman {data.page} dari {count}</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button><button disabled={page >= count} onClick={() => setPage(page + 1)}>Berikutnya</button></div></footer>;
}
