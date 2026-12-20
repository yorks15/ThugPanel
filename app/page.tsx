"use client";

import { useEffect, useState } from "react";
import { APIError, apiRequest, getLocalDevRole, setLocalDevRole, type LocalDevRole } from "../lib/api";
import ClientWorkspace from "../components/ClientWorkspace";
import AdminWorkspace from "../components/AdminWorkspace";

type Role = "admin" | "user";
type APIUser = { id: number; name: string; email: string; phone: string | null; role: string; status: string };
type IconName =
  | "grid" | "globe" | "server" | "database" | "shield" | "chart"
  | "settings" | "help" | "search" | "bell" | "chevron" | "plus"
  | "arrow" | "more" | "folder" | "mail" | "terminal" | "refresh"
  | "external" | "check" | "clock" | "menu" | "close" | "users" | "package" | "receipt" | "activity";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<IconName, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></>,
    server: <><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/></>,
    database: <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
    chart: <><path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 6-7"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6L6.3 16l1.4-1.1a7 7 0 0 1 0-1.8L6.3 12l1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8H14l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z" transform="translate(-1 -1) scale(1.08)"/></>,
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.3 1.8c-1.2 1.1-1.9 1.4-1.9 3M12 17h.01"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>, plus: <path d="M12 5v14M5 12h14"/>,
    arrow: <><path d="M7 17 17 7M7 7h10v10"/></>,
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
    folder: <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></>,
    terminal: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 17 6l3 6M4 12l3 6a7 7 0 0 0 11.4-3"/></>,
    external: <><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></>,
    check: <path d="m5 12 4 4L19 6"/>, clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>, close: <path d="m18 6-12 12M6 6l12 12"/>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    package: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></>,
    receipt: <><path d="M4 3h16v18l-4-2-4 2-4-2-4 2V3Z"/><path d="M8 8h8M8 12h8M8 16h3"/></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

const adminNavigation: { title: string; items: { label: string; icon: IconName; badge?: string }[] }[] = [
  { title: "ADMINISTRASI", items: [{ label: "Overview", icon: "grid" }, { label: "Users", icon: "users" }, { label: "Servers", icon: "server" }, { label: "Products", icon: "package" }, { label: "Invoices", icon: "receipt" }, { label: "Logs", icon: "activity" }] },
];

const userNavigation: { title: string; items: { label: string; icon: IconName; badge?: string }[] }[] = [
  { title: "LAYANAN", items: [{ label: "Overview", icon: "grid" }, { label: "Services", icon: "server" }, { label: "Domains", icon: "globe" }, { label: "Databases", icon: "database" }, { label: "Invoices", icon: "chart" }, { label: "Usage & billing", icon: "chart" }] },
  { title: "AKUN", items: [{ label: "My account", icon: "settings" }] },
];

const navigationLabels: Record<string, string> = {
  Overview: "Ringkasan", Users: "Pengguna", Servers: "Server", Products: "Produk",
  Invoices: "Tagihan", Logs: "Log aktivitas", Services: "Layanan", Domains: "Domain",
  Databases: "Database", "Usage & billing": "Penggunaan & tagihan", "My account": "Akun saya",
};

function LoginScreen({ onLogin, error, loading }: { onLogin: (email: string, password: string) => Promise<boolean>; error: string; loading: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await onLogin(email, password)) setPassword("");
  }

  return <main className="login-screen"><div className="login-aside"><a className="brand login-brand" href="#login"><span className="brand-mark"><span/><span/><span/><span/></span><span className="brand-name">thug<span>panel</span></span></a><div className="login-hero"><span className="login-kicker"><i/> HOSTING CONTROL CENTER</span><h1>Layanan Anda.<br/>Dalam satu panel.</h1><p>Pantau layanan, domain, tagihan, dan akses akun dari satu ruang kerja.</p><div className="login-illustration"><div className="illustration-glow"/><div className="illustration-window"><div className="window-top"><i/><i/><i/><span>thugpanel · workspace</span></div><div className="window-body"><div className="window-side"><i/><i/><i/><i/></div><div className="window-content"><div/><div/><div/><div/></div></div></div><div className="float-chip chip-status"><i/> Data dimuat dari API</div><div className="float-chip chip-uptime"><strong>Akses akun</strong><small>hak akses mengikuti role</small></div></div></div><div className="login-aside-foot">ThugPanel · Panel hosting dan VPS</div></div><div className="login-main"><div className="login-form-wrap"><div className="mobile-login-brand"><span className="brand-mark"><span/><span/><span/><span/></span><span className="brand-name">thug<span>panel</span></span></div><span className="login-step">SELAMAT DATANG KEMBALI</span><h2>Masuk ke akun Anda</h2><p className="login-subtitle">Gunakan email dan password akun ThugPanel.</p><form className="login-form" onSubmit={submit} aria-busy={loading}><label>Email<input type="email" autoComplete="username" placeholder="nama@email.com" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading}/></label><label>Password<input type="password" autoComplete="current-password" placeholder="Masukkan password" required value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading}/></label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="button button-primary login-submit" type="submit" disabled={loading}>{loading ? "Memeriksa akun…" : "Masuk"}<Icon name="chevron" size={16}/></button></form><p className="login-note">Menu dan akses panel mengikuti hak akses yang ditetapkan pada akun Anda.</p></div></div></main>;
}

function LocalRolePicker({ onSelect, error, loading }: { onSelect: (role: LocalDevRole) => void; error: string; loading: boolean }) {
  return <main className="role-picker-screen"><section className="role-picker-card"><a className="brand role-picker-brand" href="#role"><span className="brand-mark"><span/><span/><span/><span/></span><span className="brand-name">thug<span>panel</span></span></a><span className="role-picker-kicker">MODE PENGEMBANGAN LOKAL</span><h1>Pilih area kerja</h1><p>Pilih tampilan Admin atau Pelanggan untuk melanjutkan. Tidak ada email atau password yang diminta; data tetap dimuat lewat API lokal.</p>{error && <div className="auth-error" role="alert">{error}</div>}<div className="role-picker-options"><button type="button" onClick={() => onSelect("admin")} disabled={loading}><span className="role-option-icon">A</span><span><strong>Admin</strong><small>Pengguna, server, produk, tagihan, dan log</small></span><span className="role-option-arrow">→</span></button><button type="button" onClick={() => onSelect("client")} disabled={loading}><span className="role-option-icon">P</span><span><strong>Pelanggan</strong><small>Layanan, domain, database, dan tagihan akun</small></span><span className="role-option-arrow">→</span></button></div>{loading && <p className="role-picker-loading" role="status">Membuka area kerja…</p>}<small className="role-picker-footnote">Hanya untuk pengembangan lokal. API harus mengaktifkan pemilih role loopback.</small></section></main>;
}

export default function Home() {
  const [role, setRole] = useState<Role | null>(null);
  const [authUser, setAuthUser] = useState<APIUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [active, setActive] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const localRoleSwitch = process.env.NEXT_PUBLIC_LOCAL_ROLE_SWITCH === "true";
  const navigation = role === "admin" ? adminNavigation : userNavigation;
  const displayName = authUser?.name || "Pengguna";
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  useEffect(() => {
    let active = true;
    if (localRoleSwitch) {
      const localRole = getLocalDevRole();
      if (!localRole) {
        const timer = window.setTimeout(() => { if (active) setAuthLoading(false); }, 0);
        return () => { active = false; window.clearTimeout(timer); };
      }
    }
    apiRequest<APIUser>("/api/me")
      .then((user) => {
        if (!active) return;
        if (user.role !== "admin" && user.role !== "client") throw new Error("Role akun tidak dikenali oleh panel.");
        setAuthUser(user);
        setRole(user.role === "admin" ? "admin" : "user");
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof APIError && error.status === 401) return;
        setAuthError(error instanceof Error ? error.message : "Tidak dapat memeriksa sesi akun.");
      })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, [localRoleSwitch]);

  async function chooseLocalRole(localRole: LocalDevRole) {
    setLocalDevRole(localRole);
    setLoginLoading(true);
    setAuthError("");
    try {
      const user = await apiRequest<APIUser>("/api/me");
      if (user.role !== localRole) throw new Error("API mengembalikan role yang berbeda dari pilihan.");
      setAuthUser(user);
      setRole(localRole === "admin" ? "admin" : "user");
      setActive("Overview");
    } catch (error) {
      setLocalDevRole(null);
      setAuthError(error instanceof APIError ? `${error.message}. Aktifkan ALLOW_LOCAL_ROLE_SWITCH pada API lokal lalu restart API.` : error instanceof Error ? error.message : "Area kerja lokal tidak dapat dibuka.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function login(email: string, password: string): Promise<boolean> {
    setLoginLoading(true);
    setAuthError("");
    try {
      const result = await apiRequest<{ user: APIUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (result.user.role !== "admin" && result.user.role !== "client") {
        throw new Error("Role akun tidak dikenali oleh panel.");
      }
      setAuthUser(result.user);
      setRole(result.user.role === "admin" ? "admin" : "user");
      setActive("Overview");
      return true;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Login gagal. Periksa koneksi API dan coba lagi.");
      return false;
    } finally {
      setLoginLoading(false);
    }
  }

  async function logout() {
    if (localRoleSwitch) {
      setLocalDevRole(null);
      setAuthUser(null);
      setRole(null);
      setActive("Overview");
      setAuthError("");
      return;
    }
    setLogoutLoading(true);
    try {
      await apiRequest<void>("/api/auth/logout", { method: "POST" });
      setAuthUser(null);
      setRole(null);
      setActive("Overview");
      setAuthError("");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Logout gagal. Coba lagi.");
    } finally {
      setLogoutLoading(false);
    }
  }

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2600);
  }

  if (authLoading) return <main className="auth-loading" aria-live="polite">Memeriksa sesi akun…</main>;
  if (!role) return localRoleSwitch ? <LocalRolePicker onSelect={chooseLocalRole} error={authError} loading={loginLoading} /> : <LoginScreen onLogin={login} error={authError} loading={loginLoading} />;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#overview" onClick={() => setActive("Overview")}>
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span className="brand-name">thug<span>panel</span></span>
          <button className="sidebar-close icon-button" aria-label="Tutup menu" onClick={(event) => { event.preventDefault(); setSidebarOpen(false); }}><Icon name="close" /></button>
        </a>
        <div className="workspace-switcher"><span className="workspace-avatar">{initials.slice(0, 2)}</span><span className="workspace-copy"><strong>{displayName}</strong><small>{role === "admin" ? "Administrator" : "Akun pelanggan"}</small></span></div>
        <nav className="side-nav" aria-label="Navigasi utama">
          {navigation.map((group) => <div className="nav-group" key={group.title}><p className="nav-heading">{role === "admin" ? "MANAJEMEN" : group.title}</p>{group.items.map((item) => <button key={item.label} className={`nav-item ${active === item.label ? "active" : ""}`} aria-current={active === item.label ? "page" : undefined} onClick={() => { setActive(item.label); setSidebarOpen(false); }}><Icon name={item.icon} size={18} /><span>{navigationLabels[item.label] || item.label}</span>{item.badge && <span className="nav-badge">{item.badge}</span>}</button>)}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="sidebar-note"><span className="sidebar-note-icon"><Icon name={role === "admin" ? "shield" : "check"} size={15} /></span><span><strong>{localRoleSwitch ? "Mode lokal tanpa login" : role === "admin" ? "Panel administrasi" : "Akun terhubung"}</strong><small>{localRoleSwitch ? "Peran dipilih hanya untuk pengembangan." : role === "admin" ? "Aksi operasional dicatat melalui API." : "Data layanan dimuat dari akun Anda."}</small></span></div><button className="profile-row" onClick={() => role === "admin" ? setActive("Overview") : setActive("My account")}><span className="avatar-photo">{initials}</span><span className="profile-copy"><strong>{displayName}</strong><small>{role === "admin" ? "Administrator" : "Klien"}</small></span><Icon name="chevron" size={16} /></button><button className="logout-link" onClick={logout} disabled={logoutLoading}>{localRoleSwitch ? "Ganti peran" : logoutLoading ? "Keluar…" : "Keluar dari akun"}</button></div>
      </aside>

      {sidebarOpen && <button className="mobile-scrim" aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} />}
      <main className="main-area" id="overview">
        <header className="topbar"><button className="mobile-menu icon-button" aria-label="Buka menu" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button><div className="breadcrumbs"><span>{role === "admin" ? "Administrasi" : "Area pelanggan"}</span><Icon name="chevron" size={14} /><strong>{navigationLabels[active] || active}</strong></div><div className="topbar-actions"><span className="top-context">{role === "admin" ? "ThugPanel · Admin" : "ThugPanel · Layanan Anda"}</span><span className="top-divider" /><button className="top-user" onClick={() => role === "admin" ? setActive("Overview") : setActive("My account")}><span className="avatar-photo">{initials}</span><span className="top-user-copy"><strong>{displayName}</strong><small>{role === "admin" ? "Administrator" : "Pelanggan"}</small></span><Icon name="chevron" size={15} /></button></div></header>

        <div className="page-content">
          {role === "user" ? <ClientWorkspace active={active} user={authUser!} onNavigate={setActive} /> : <AdminWorkspace active={active} onNavigate={setActive} />}

        </div>
      </main>
      {notice && <div className="toast"><span><Icon name="check" size={16}/></span>{notice}</div>}
    </div>
  );
}
