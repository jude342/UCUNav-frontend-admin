import { useEffect, useState, type FormEvent } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, Bell, Building2, CalendarDays, ChevronRight, ClipboardList, DoorOpen, LayoutDashboard, LogOut, Menu, Network, Route as RouteIcon, Settings, ShieldCheck } from "lucide-react";
import { api, AUTH_EVENT, clearAdminSession, getAdminToken } from "./api";
import { AnnouncementsPage, BuildingsPage, DashboardPage, FacilitiesPage, FaqPage, LogsPage, MapCalibrationPage, PathwaysPage, SettingsPage, WaypointsPage } from "./pages";
import { ToastProvider } from "./ui";
import logo from "./assets/rasma-removebg-preview.png";
import brandBackground from "./assets/loginucu.png";
import "./index.css";

type LoginProps = { onAuthenticated: (name: string) => void };
type LoginMode = "login" | "request" | "reset";

function LoginPage({ onAuthenticated }: LoginProps) {
  const [mode, setMode] = useState<LoginMode>("login");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const navigate = useNavigate();

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    clearAdminSession();
    try {
      const result = await api.login(identifier.trim(), password);
      if (result.role?.toLowerCase() !== "admin") {
        clearAdminSession();
        setError("This account does not have administrator access.");
        return;
      }
      onAuthenticated(result.fullName || result.identifier || "Administrator");
      navigate("/", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign in failed. Check your ID and password.");
    } finally { setBusy(false); }
  }

  async function requestCode(event: FormEvent) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      const result = await api.requestPasswordReset(email.trim());
      setNotice(result.message || "If that email is registered, a reset code has been sent.");
      setMode("reset");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not request a password reset.");
    } finally { setBusy(false); }
  }

  async function resetPassword(event: FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from your email."); return; }
    if (password.length < 8) { setError("Your new password must be at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await api.resetPassword(email.trim(), code, password);
      setMode("login");
      setPassword("");
      setConfirmPassword("");
      setCode("");
      setNotice(result.message || "Password updated successfully. You can now sign in.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reset the password.");
    } finally { setBusy(false); }
  }

  function returnToLogin() {
    setMode("login"); setError(""); setNotice(""); setCode(""); setPassword(""); setConfirmPassword("");
  }

  const heading = mode === "login"
    ? { label: "ADMINISTRATOR SIGN IN", title: "Welcome back", detail: "Sign in with your administrator account." }
    : mode === "request"
      ? { label: "ADMINISTRATOR ACCOUNT", title: "Forgot password?", detail: "Enter the email address registered to your admin account." }
      : { label: "ADMINISTRATOR ACCOUNT", title: "Enter your reset code", detail: "Check your email for the 6-digit UCUNav reset code." };

  return <main className="login-page">
    <aside className="login-brand" style={{ backgroundImage: "linear-gradient(145deg, rgba(13,71,161,.92), rgba(21,101,192,.86)), url(" + brandBackground + ")" }}>
      <div className="login-brand-mark"><img src={logo} alt="UCUNav" /><span>UCU<b>Nav</b></span></div>
      <div className="login-brand-copy"><p>UCUNAV ADMIN CONSOLE</p><h1>Campus information, in one place.</h1><span>Maintain buildings, route guidance, and student-facing campus details.</span></div>
      <div className="login-brand-meta"><span><Building2 size={17} /> Campus directory</span><span><ShieldCheck size={17} /> Protected access</span></div>
    </aside>
    <section className="login-form-panel">
      <div className="login-form-wrap">
        <div className="login-mobile-logo"><img src={logo} alt="" /><span>UCU<b>Nav</b></span></div>
        <div className="login-heading"><span className="login-lock"><ShieldCheck size={22} /></span><p>{heading.label}</p><h2>{heading.title}</h2><span>{heading.detail}</span></div>
        {notice && <div className="login-notice" role="status">{notice}</div>}
        {mode === "login" && <form className="login-form" onSubmit={(event) => void submit(event)}>
          <label className="field"><span>Admin identifier</span><input autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="Enter your admin ID" /></label>
          <label className="field"><span>Password</span><div className="password-input"><input autoComplete="current-password" required type={visible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" className="text-button" onClick={() => setVisible((value) => !value)}>{visible ? "Hide" : "Show"}</button></div></label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" disabled={busy} className="button button-primary login-submit">{busy ? "Signing in..." : "Sign in"}<ChevronRight size={17} /></button>
          <button type="button" className="login-link" onClick={() => { setMode("request"); setError(""); setNotice(""); }}>Forgot password?</button>
        </form>}
        {mode === "request" && <form className="login-form" onSubmit={(event) => void requestCode(event)}>
          <label className="field"><span>Admin account email</span><input autoComplete="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" disabled={busy} className="button button-primary login-submit">{busy ? "Sending code..." : "Send reset code"}<ChevronRight size={17} /></button>
          <button type="button" className="login-link" onClick={returnToLogin}>Back to sign in</button>
        </form>}
        {mode === "reset" && <form className="login-form" onSubmit={(event) => void resetPassword(event)}>
          <p className="login-email-hint">Reset code sent to <strong>{email}</strong></p>
          <label className="field"><span>6-digit reset code</span><input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></label>
          <label className="field"><span>New password</span><input autoComplete="new-password" minLength={8} required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></label>
          <label className="field"><span>Confirm new password</span><input autoComplete="new-password" minLength={8} required type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter new password" /></label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" disabled={busy} className="button button-primary login-submit">{busy ? "Updating password..." : "Reset password"}<ChevronRight size={17} /></button>
          <div className="login-link-row"><button type="button" className="login-link" onClick={() => { setMode("request"); setError(""); setNotice(""); setCode(""); }}>Send a new code</button><button type="button" className="login-link" onClick={returnToLogin}>Back to sign in</button></div>
        </form>}
        <p className="login-footer"><ShieldCheck size={14} /> Urdaneta City University · UCUNav Administration</p>
      </div>
    </section>
  </main>;
}
const navigation = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/buildings", label: "Buildings", icon: Building2 },
  { to: "/facilities", label: "Facilities", icon: DoorOpen },
  { to: "/waypoints", label: "Waypoints", icon: Network },
  { to: "/pathways", label: "Pathways", icon: RouteIcon },
  { to: "/map-calibration", label: "Map calibration", icon: Activity },
  { to: "/announcements", label: "Announcements", icon: Bell },
  { to: "/faq", label: "FAQs", icon: ClipboardList },
  { to: "/logs", label: "Activity logs", icon: CalendarDays },
  { to: "/settings", label: "System information", icon: Settings },
];

function Layout({ adminName, onLogout }: { adminName: string; onLogout: () => void }) {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const title = navigation.find((item) => item.to === location.pathname)?.label || "UCUNav Admin";
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    const closeMobileNavigation = () => {
      if (window.innerWidth > 900) setMenuOpen(false);
    };
    window.addEventListener("resize", closeMobileNavigation);
    return () => window.removeEventListener("resize", closeMobileNavigation);
  }, []);
  function toggleNavigation() {
    if (window.matchMedia("(max-width: 900px)").matches) setMenuOpen((open) => !open);
    else setSidebarCollapsed((collapsed) => !collapsed);
  }
  return <div className={"app-shell " + (sidebarCollapsed ? "sidebar-collapsed" : "")}>
    {menuOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside id="admin-navigation" className={"sidebar " + (menuOpen ? "sidebar-open" : "")}>
      <div className="sidebar-brand"><img src={logo} alt="" /><span>UCU<b>Nav</b><small>ADMIN CONSOLE</small></span></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="sidebar-nav">
        {navigation.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} title={label} aria-label={label} className={({ isActive }) => "nav-link " + (isActive ? "nav-link-active" : "")}><Icon size={18} /><span>{label}</span>{label === "Activity logs" && <span className="nav-live-dot" />}</NavLink>)}
      </nav>
      <div className="sidebar-footer"><div className="admin-profile"><span className="admin-avatar">{(adminName || "A").slice(0, 1).toUpperCase()}</span><div><strong>{adminName || "Administrator"}</strong><small>System administrator</small></div></div><button className="logout-button" aria-label="Sign out" onClick={onLogout}><LogOut size={16} /><span>Sign out</span></button></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="Toggle navigation" aria-controls="admin-navigation" onClick={toggleNavigation}><Menu size={19} /></button><div className="topbar-title"><span>UCUNav</span><ChevronRight size={14} /><strong>{title}</strong></div><div className="topbar-right"><span className="server-status"><i />Backend connected by API</span><span className="topbar-avatar">{(adminName || "A").slice(0, 1).toUpperCase()}</span></div></header>
      <main className="page-content"><Outlet /></main>
      <footer className="app-footer"><span>UCUNav Administration</span><span>Urdaneta City University</span></footer>
    </div>
  </div>;
}

function AuthenticatedRoutes() {
  const [token, setToken] = useState(() => getAdminToken());
  const [adminName, setAdminName] = useState(() => sessionStorage.getItem("ucunav_admin_name") || "Administrator");
  const navigate = useNavigate();
  useEffect(() => {
    const logout = () => { setToken(null); setAdminName("Administrator"); navigate("/login", { replace: true }); };
    window.addEventListener(AUTH_EVENT, logout);
    return () => window.removeEventListener(AUTH_EVENT, logout);
  }, [navigate]);
  function authenticated(name: string) { setAdminName(name); setToken(getAdminToken()); }
  function signOut() { clearAdminSession();  setToken(null); navigate("/login", { replace: true }); }
  return <Routes>
    <Route path="/login" element={token ? <Navigate to="/" replace /> : <LoginPage onAuthenticated={authenticated} />} />
    <Route element={token ? <Layout adminName={adminName} onLogout={signOut} /> : <Navigate to="/login" replace />}>
      <Route index element={<DashboardPage />} />
      <Route path="/buildings" element={<BuildingsPage />} />
      <Route path="/facilities" element={<FacilitiesPage />} />
      <Route path="/waypoints" element={<WaypointsPage />} />
      <Route path="/pathways" element={<PathwaysPage />} />
      <Route path="/map-calibration" element={<MapCalibrationPage />} />
      <Route path="/announcements" element={<AnnouncementsPage />} />
      <Route path="/faq" element={<FaqPage />} />
      <Route path="/logs" element={<LogsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Route>
    <Route path="*" element={<Navigate to={token ? "/" : "/login"} replace />} />
  </Routes>;
}

export default function App() {
  return <BrowserRouter><ToastProvider><AuthenticatedRoutes /></ToastProvider></BrowserRouter>;
}
