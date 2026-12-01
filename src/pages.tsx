import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Activity, ArrowUpRight, Building2, CalendarDays, Edit3, Plus, RefreshCw, Search, Trash2, Users } from "lucide-react";
import { api, ApiError, type ActivityLog, type AdminLogs, type AdminStats, type Announcement, type Building, type DailyActivity, type Facility, type FaqEntry, type MapCalibration, type Pathway, type SystemSetting, type Waypoint } from "./api";
import { Card, EmptyState, ErrorState, Field, ImageUrlField, LoadingState, MapPinEditor, Modal, PageHeading, useToast } from "./ui";

function usePageData<T>(loader: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const retry = () => setReloadKey((value) => value + 1);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    loader().then((value) => { if (active) setData(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load data."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [key, reloadKey]);
  return { data, setData, loading, error, retry };
}

function StatCard({ label, value, icon, tone }: { label: string; value: number; icon: ReactNode; tone: string }) {
  return <Card className="stat-card"><span className={"stat-icon " + tone}>{icon}</span><div><p>{label}</p><strong>{value.toLocaleString()}</strong></div><span className="stat-trend"><ArrowUpRight size={15} /> Live data</span></Card>;
}

function ActivityChart({ days }: { days: DailyActivity[] }) {
  const max = Math.max(1, ...days.flatMap((day) => [day.logins, day.searches]));
  const width = 700; const height = 210; const plotTop = 20; const plotBottom = 190;
  const plotLeft = 42; const plotRight = width - 12; const plotHeight = plotBottom - plotTop;
  const plotWidth = plotRight - plotLeft; const group = plotWidth / Math.max(1, days.length);
  return <div className="chart-wrap">
    <div className="chart-legend"><span><i className="legend-dot login-dot" />Logins</span><span><i className="legend-dot search-dot" />Searches</span></div>
    <svg className="activity-chart" viewBox={"0 0 " + width + " " + (height + 42)} role="img" aria-label="Daily logins and searches for the last seven days">
      {[0, 1, 2, 3].map((line) => { const y = plotTop + plotHeight * line / 3; return <g key={line}><line x1={plotLeft} x2={plotRight} y1={y} y2={y} className="chart-grid" /><text x={plotLeft - 8} y={y + 4} textAnchor="end" className="chart-axis">{Math.round(max * (1 - line / 3))}</text></g>; })}
      {days.map((day, index) => {
        const bw = Math.min(22, group * .24); const gap = 6; const pairWidth = bw * 2 + gap;
        const x = plotLeft + index * group + (group - pairWidth) / 2;
        const lh = (day.logins / max) * plotHeight; const sh = (day.searches / max) * plotHeight;
        const label = new Date(day.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
        const labelX = plotLeft + group * (index + .5);
        return <g key={day.date}><rect x={x} y={plotBottom - lh} width={bw} height={lh} rx="5" className="bar-login" /><rect x={x + bw + gap} y={plotBottom - sh} width={bw} height={sh} rx="5" className="bar-search" /><text x={labelX} y={height + 22} textAnchor="middle" className="chart-label">{label}</text></g>;
      })}
    </svg>
  </div>;
}

export function DashboardPage() {
  const { data: stats, loading, error, retry } = usePageData(() => api.get<AdminStats>("/api/admin/stats"), "stats");
  const users = Object.values(stats?.usersByRole || {}).reduce((sum, count) => sum + count, 0);
  return <>
    <PageHeading eyebrow="OVERVIEW" title="Dashboard" description="A live summary of campus records and app activity." action={<button className="button button-secondary" onClick={retry}><RefreshCw size={16} />Refresh</button>} />
    {loading && <LoadingState message="Loading dashboard statistics..." />}
    {error && <ErrorState message={error} onRetry={retry} />}
    {stats && <>
      <div className="stats-grid">
        <StatCard label="Registered users" value={users} icon={<Users size={19} />} tone="tone-blue" />
        <StatCard label="Buildings" value={stats.buildings} icon={<Building2 size={19} />} tone="tone-indigo" />
        <StatCard label="Facilities" value={stats.facilities} icon={<Activity size={19} />} tone="tone-teal" />
        <StatCard label="Waypoints" value={stats.waypoints} icon={<span className="pin-glyph">●</span>} tone="tone-amber" />
      </div>
      <div className="stats-grid stats-grid-small">{[
        ["Pathways", stats.pathways], ["Announcements", stats.announcements], ["FAQs", stats.faqs],
        ...Object.entries(stats.usersByRole || {}).map(([role, count]) => [role + " accounts", count] as [string, number]),
      ].map(([label, value]) => <div className="mini-stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <Card className="chart-card"><div className="card-heading"><div><h2>Activity</h2><p>Daily logins and recent searches · last 7 days</p></div><span className="subtle-pill"><CalendarDays size={14} />7 days</span></div>
        {stats.dailyActivity?.length ? <ActivityChart days={stats.dailyActivity} /> : <EmptyState message="Activity will appear here as students use the app." />}
      </Card>
    </>}
  </>;
}

type Value = string | number | boolean | null;
type Draft = Record<string, Value>;
type SelectOption = { label: string; value: string | number };
type FieldSpec = { key: string; label: string; kind?: "text" | "textarea" | "number" | "select" | "checkbox" | "image" | "pin"; required?: boolean; min?: number; max?: number; step?: number | "any"; options?: SelectOption[]; hint?: string };
type ColumnSpec<T> = { key: string; label: string; render?: (item: T) => ReactNode };
type CrudSpec<T extends { id: number }> = {
  title: string; description: string; endpoint: string; writeEndpoint?: string; fields: FieldSpec[]; columns: ColumnSpec<T>[];
  empty: Draft; fromItem: (item: T) => Draft; payload: (draft: Draft) => unknown;
  searchText: (item: T) => string; validate?: (draft: Draft) => string;
};

function CrudPage<T extends { id: number }>({ spec }: { spec: CrudSpec<T> }) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(spec.empty);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { showToast } = useToast();
  const retry = () => setReloadKey((value) => value + 1);
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try { setItems(await api.get<T[]>(spec.endpoint)); }
    catch (reason) { setLoadError(reason instanceof Error ? reason.message : "Could not load " + spec.title.toLowerCase() + "."); }
    finally { setLoading(false); }
  }, [spec.endpoint, spec.title]);
  useEffect(() => { void load(); }, [load, reloadKey]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? items.filter((item) => spec.searchText(item).toLowerCase().includes(query)) : items;
  }, [items, search, spec]);

  function startCreate() { setEditingId(null); setDraft({ ...spec.empty }); setFormError(""); setEditorOpen(true); }
  function startEdit(item: T) { setEditingId(item.id); setDraft(spec.fromItem(item)); setFormError(""); setEditorOpen(true); }
  function update(key: string, value: Value) { setDraft((current) => ({ ...current, [key]: value })); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const validation = spec.validate?.(draft);
    if (validation) { setFormError(validation); return; }
    setSaving(true); setFormError("");
    try {
      const body = spec.payload(draft);
      const writeEndpoint = spec.writeEndpoint || spec.endpoint;
      const saved = editingId == null ? await api.post<T>(writeEndpoint, body) : await api.put<T>(writeEndpoint + "/" + editingId, body);
      if (editingId == null) setItems((current) => [saved, ...current]);
      else setItems((current) => current.map((item) => item.id === editingId ? saved : item));
      setEditorOpen(false); showToast(editingId == null ? spec.title.slice(0, -1) + " created." : spec.title.slice(0, -1) + " updated.");
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Save failed."); }
    finally { setSaving(false); }
  }
  async function remove(item: T) {
    if (!window.confirm("Delete this item? This action cannot be undone.")) return;
    try { await api.delete((spec.writeEndpoint || spec.endpoint) + "/" + item.id); setItems((current) => current.filter((row) => row.id !== item.id)); showToast(spec.title.slice(0, -1) + " deleted."); }
    catch (reason) { showToast(reason instanceof Error ? reason.message : "Delete failed.", "error"); }
  }
  function renderField(field: FieldSpec) {
    const value = draft[field.key];
    if (field.kind === "checkbox") return <Field key={field.key} label={field.label}><label className="switch-field"><input type="checkbox" checked={Boolean(value)} onChange={(event) => update(field.key, event.target.checked)} /><span>{Boolean(value) ? "Yes" : "No"}</span></label></Field>;
    if (field.kind === "image") return <Field key={field.key} label={field.label}><ImageUrlField value={String(value ?? "")} onChange={(next) => update(field.key, next || null)} /></Field>;
    if (field.kind === "pin") return <Field key={field.key} label={field.label} hint={field.hint}><MapPinEditor mapX={numberOrNull(draft.mapX)} mapY={numberOrNull(draft.mapY)} onChange={(x, y) => setDraft((current) => ({ ...current, mapX: x, mapY: y }))} /></Field>;
    if (field.kind === "select") return <Field key={field.key} label={field.label}><select required={field.required} value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)}><option value="">Select {field.label.toLowerCase()}</option>{(field.options || []).map((option) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}</select></Field>;
    if (field.kind === "textarea") return <Field key={field.key} label={field.label}><textarea required={field.required} value={String(value ?? "")} rows={4} onChange={(event) => update(field.key, event.target.value)} /></Field>;
    return <Field key={field.key} label={field.label} hint={field.hint}><input required={field.required} type={field.kind === "number" ? "number" : "text"} min={field.min} max={field.max} step={field.step} value={value == null ? "" : String(value)} onChange={(event) => update(field.key, event.target.value)} /></Field>;
  }
  return <>
    <PageHeading eyebrow="CAMPUS DIRECTORY" title={spec.title} description={spec.description} action={<button className="button button-primary" onClick={startCreate}><Plus size={16} />Add {spec.title === "Facilities" ? "Facility" : spec.title.slice(0, -1)}</button>} />
    <Card className="table-card"><div className="table-toolbar"><div className="search-control"><Search size={17} /><input placeholder={"Search " + spec.title.toLowerCase() + "..."} value={search} onChange={(event) => setSearch(event.target.value)} /></div><span className="result-count">{filtered.length} records</span></div>
      {loading ? <LoadingState message={"Loading " + spec.title.toLowerCase() + "..."} /> : loadError ? <ErrorState message={loadError} onRetry={() => void load()} /> : !filtered.length ? <EmptyState title={search ? "No matches" : "No " + spec.title.toLowerCase()} message={search ? "Try another search term." : "Create the first record to get started."} /> :
      <div className="table-scroll"><table><thead><tr>{spec.columns.map((column) => <th key={column.key}>{column.label}</th>)}<th className="actions-column">Actions</th></tr></thead><tbody>
        {filtered.map((item) => <tr key={item.id}>{spec.columns.map((column) => <td key={column.key}>{column.render ? column.render(item) : <span className="table-primary">{String((item as Record<string, unknown>)[column.key] ?? "—")}</span>}</td>)}<td><div className="row-actions"><button className="icon-button" aria-label="Edit" onClick={() => startEdit(item)}><Edit3 size={16} /></button><button className="icon-button icon-danger" aria-label="Delete" onClick={() => void remove(item)}><Trash2 size={16} /></button></div></td></tr>)}
      </tbody></table></div>}
    </Card>
    {editorOpen && <Modal title={(editingId == null ? "Add " : "Edit ") + spec.title.slice(0, -1)} onClose={() => setEditorOpen(false)} wide><form className="editor-form" onSubmit={(event) => void submit(event)}>
      <div className="form-grid">{spec.fields.map(renderField)}</div>{formError && <div className="form-error" role="alert">{formError}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setEditorOpen(false)}>Cancel</button><button disabled={saving} className="button button-primary" type="submit">{saving ? "Saving..." : "Save changes"}</button></div>
    </form></Modal>}
  </>;
}

const categoryOptions: SelectOption[] = [{ label: "Office", value: "office" }, { label: "Laboratory", value: "laboratory" }, { label: "Facility", value: "facility" }, { label: "Other", value: "other" }];

export function BuildingsPage() {
  const [items, setItems] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [search, setSearch] = useState(""); const [editing, setEditing] = useState<Building | null>(null);
  const [draft, setDraft] = useState<Partial<Building>>({}); const [formError, setFormError] = useState(""); const [saving, setSaving] = useState(false); const [deletingId, setDeletingId] = useState<number | null>(null); const [reloadKey, setReloadKey] = useState(0); const [editorOpen, setEditorOpen] = useState(false); const [creating, setCreating] = useState(false);
  const { showToast } = useToast();
  const load = useCallback(async () => { setLoading(true); setError(""); try { setItems(await api.get<Building[]>("/api/buildings")); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load buildings."); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);
  const filtered = items.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()));
  function edit(item: Building) { setCreating(false); setEditing(item); setDraft({ ...item }); setFormError(""); setEditorOpen(true); }
  function add() {
    setCreating(true); setEditing(null); setFormError("");
    setDraft({ name: "", category: "", description: "", latitude: null, longitude: null, mapX: null, mapY: null, accessible: false, accessibilityNotes: "", imageUrl: "" });
    setEditorOpen(true);
  }
  function closeEditor() { setEditorOpen(false); setEditing(null); setCreating(false); }
  function update(key: keyof Building, value: string | number | boolean | null) { setDraft((current) => ({ ...current, [key]: value })); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const lat = draft.latitude == null ? null : Number(draft.latitude);
    const lon = draft.longitude == null ? null : Number(draft.longitude);
    if (!draft.name?.trim()) { setFormError("Building name is required."); return; }
    if ((lat == null) !== (lon == null)) { setFormError("Enter both latitude and longitude, or leave both empty."); return; }
    if (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) { setFormError("Latitude must be between -90 and 90."); return; }
    if (lon != null && (!Number.isFinite(lon) || lon < -180 || lon > 180)) { setFormError("Longitude must be between -180 and 180."); return; }
    if ((draft.mapX == null) !== (draft.mapY == null)) { setFormError("Set both map pin coordinates, or leave both empty."); return; }
    for (const [label, value] of [["Map X", draft.mapX], ["Map Y", draft.mapY]] as const) if (value != null && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) { setFormError(label + " must be between 0 and 100."); return; }
    if (creating && (lat == null || lon == null || draft.mapX == null || draft.mapY == null)) { setFormError("Enter the building GPS coordinates and place its pin on the map before adding it."); return; }
    setSaving(true); setFormError("");
    try {
      const payload = { ...draft, latitude: lat, longitude: lon, name: draft.name.trim() };
      const saved = creating
        ? await api.post<Building>("/api/admin/buildings", payload)
        : await api.put<Building>("/api/admin/buildings/" + editing?.id, payload);
      setItems((current) => creating
        ? [...current, saved].sort((a, b) => a.name.localeCompare(b.name))
        : current.map((item) => item.id === saved.id ? saved : item));
      closeEditor(); showToast(creating ? "Building added." : "Building updated.");
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Could not save building."); } finally { setSaving(false); }
  }
  async function remove(item: Building) {
    if (!window.confirm(`Delete ${item.name}? This cannot be undone.`)) return;
    setDeletingId(item.id);
    try { await api.delete("/api/admin/buildings/" + item.id); setItems((current) => current.filter((row) => row.id !== item.id)); showToast("Building deleted."); }
    catch (reason) { showToast(reason instanceof Error ? reason.message : "Could not delete building.", "error"); }
    finally { setDeletingId(null); }
  }
  const setField = (key: keyof Building, value: string | number | boolean | null) => update(key, value);
  return <>
    <PageHeading eyebrow="CAMPUS DIRECTORY" title="Buildings" description="Add, edit, and position buildings on the campus map." action={<button className="button button-primary" onClick={add}><Plus size={16} />Add building</button>} />
    <Card className="table-card"><div className="table-toolbar"><div className="search-control"><Search size={17} /><input placeholder="Search buildings..." value={search} onChange={(event) => setSearch(event.target.value)} /></div><span className="result-count">{filtered.length} buildings</span></div>
      {loading ? <LoadingState message="Loading buildings..." /> : error ? <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} /> : !filtered.length ? <EmptyState title="No buildings found" message={search ? "Try a different name." : "Building records will appear here."} /> :
      <div className="table-scroll"><table><thead><tr><th>Building</th><th>Category</th><th>Coordinates</th><th>Map pin</th><th>Accessible</th><th>Action</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}>
        <td><div className="table-with-image">{item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className="table-avatar"><Building2 size={16} /></span>}<div><strong>{item.name}</strong><small>Building #{item.id}</small></div></div></td>
        <td>{item.category || "—"}</td><td>{item.latitude != null && item.longitude != null ? Number(item.latitude).toFixed(5) + ", " + Number(item.longitude).toFixed(5) : "Not set"}</td><td>{item.mapX != null && item.mapY != null ? Number(item.mapX).toFixed(1) + "%, " + Number(item.mapY).toFixed(1) + "%" : "Not pinned"}</td>
        <td><span className={"status-pill " + (item.accessible ? "status-open" : "status-neutral")}>{item.accessible ? "Accessible" : "Unmarked"}</span></td><td><div className="table-actions"><button className="button button-small button-secondary" onClick={() => edit(item)}><Edit3 size={14} />Edit</button><button className="button button-small button-danger" disabled={deletingId === item.id} onClick={() => void remove(item)} aria-label={"Delete " + item.name}><Trash2 size={14} />{deletingId === item.id ? "Deleting..." : "Delete"}</button></div></td>
      </tr>)}</tbody></table></div>}
    </Card>
    {editorOpen && <Modal title={creating ? "Add building" : "Edit building"} onClose={closeEditor} wide><form className="editor-form" onSubmit={(event) => void submit(event)}>
      <div className="form-grid">
        <Field label="Building name"><input required value={draft.name || ""} onChange={(event) => setField("name", event.target.value)} /></Field>
        <Field label="Category"><input value={draft.category || ""} onChange={(event) => setField("category", event.target.value || null)} placeholder="e.g. Academic" /></Field>
        <Field label="Latitude"><input type="number" step="any" min="-90" max="90" required={creating} value={draft.latitude ?? ""} onChange={(event) => setField("latitude", event.target.value === "" ? null : Number(event.target.value))} /></Field>
        <Field label="Longitude"><input type="number" step="any" min="-180" max="180" required={creating} value={draft.longitude ?? ""} onChange={(event) => setField("longitude", event.target.value === "" ? null : Number(event.target.value))} /></Field>
        <Field label="Map X (%)"><input type="number" step="any" min="0" max="100" value={draft.mapX ?? ""} onChange={(event) => setField("mapX", event.target.value === "" ? null : Number(event.target.value))} /></Field>
        <Field label="Map Y (%)"><input type="number" step="any" min="0" max="100" value={draft.mapY ?? ""} onChange={(event) => setField("mapY", event.target.value === "" ? null : Number(event.target.value))} /></Field>
        <Field label="Description"><textarea rows={3} value={draft.description || ""} onChange={(event) => setField("description", event.target.value || null)} /></Field>
        <Field label="Accessibility notes"><textarea rows={3} value={draft.accessibilityNotes || ""} onChange={(event) => setField("accessibilityNotes", event.target.value || null)} /></Field>
        <Field label="Image"><ImageUrlField value={draft.imageUrl || ""} onChange={(value) => setField("imageUrl", value || null)} /></Field>
        <Field label="Accessibility"><label className="switch-field"><input type="checkbox" checked={Boolean(draft.accessible)} onChange={(event) => setField("accessible", event.target.checked)} /><span>Marked accessible</span></label></Field>
        <div className="form-field-span"><Field label="Pin editor" hint="Click the map to set mapX and mapY as percentages."><MapPinEditor mapX={draft.mapX ?? null} mapY={draft.mapY ?? null} onChange={(x, y) => { setField("mapX", x); setField("mapY", y); }} /></Field></div>
      </div>
      {formError && <div className="form-error" role="alert">{formError}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={closeEditor}>Cancel</button><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving..." : creating ? "Add building" : "Save building"}</button></div>
    </form></Modal>}
  </>;
}

function numberOrNull(value: Value): number | null { return value == null || value === "" ? null : Number(value); }

export function FacilitiesPage() {
  const { data, loading, error, retry } = usePageData(() => api.get<Building[]>("/api/buildings"), "facility-buildings");
  if (loading) return <><PageHeading title="Facilities" description="Manage campus offices, labs, and services." /><LoadingState message="Loading building options..." /></>;
  if (error) return <><PageHeading title="Facilities" description="Manage campus offices, labs, and services." /><ErrorState message={error} onRetry={retry} /></>;
  const buildings = data || [];
  const spec: CrudSpec<Facility> = {
    title: "Facilities", description: "Create and manage offices, laboratories, and campus services.", endpoint: "/api/facilities", writeEndpoint: "/api/admin/facilities",
    fields: [
      { key: "name", label: "Facility name", required: true },
      { key: "category", label: "Category", kind: "select", required: true, options: categoryOptions },
      { key: "buildingId", label: "Building", kind: "select", options: [{ label: "Standalone / none", value: "" }, ...buildings.map((item) => ({ label: item.name, value: item.id }))] },
      { key: "locationNote", label: "Location note" }, { key: "description", label: "Description", kind: "textarea" },
      { key: "accessible", label: "Accessible", kind: "checkbox" }, { key: "accessibilityNotes", label: "Accessibility notes", kind: "textarea" },
      { key: "imageUrl", label: "Image", kind: "image" },
    ],
    columns: [
      { key: "name", label: "Facility", render: (item) => <div><strong>{item.name}</strong><small>{buildings.find((b) => b.id === item.buildingId)?.name || item.locationNote || "Campus location"}</small></div> },
      { key: "category", label: "Category" },
      { key: "accessible", label: "Accessibility", render: (item) => <span className={"status-pill " + (item.accessible ? "status-open" : "status-neutral")}>{item.accessible ? "Accessible" : "Unmarked"}</span> },
    ],
    empty: { name: "", category: "office", buildingId: "", locationNote: "", description: "", accessible: false, accessibilityNotes: "", imageUrl: "" },
    fromItem: (item) => ({ ...item, buildingId: item.buildingId ?? "", locationNote: item.locationNote ?? "", description: item.description ?? "", accessibilityNotes: item.accessibilityNotes ?? "", imageUrl: item.imageUrl ?? "" }),
    payload: (draft) => ({ ...draft, buildingId: numberOrNull(draft.buildingId), accessible: Boolean(draft.accessible), imageUrl: draft.imageUrl || null, locationNote: draft.locationNote || null, description: draft.description || null, accessibilityNotes: draft.accessibilityNotes || null }),
    searchText: (item) => item.name + " " + (item.locationNote || "") + " " + item.category,
  };
  return <CrudPage spec={spec} />;
}

export function WaypointsPage() {
  const spec: CrudSpec<Waypoint> = {
    title: "Waypoints", description: "Create GPS reference points and place them on the campus map.", endpoint: "/api/waypoints", writeEndpoint: "/api/admin/waypoints",
    fields: [
      { key: "name", label: "Waypoint name", required: true },
      { key: "latitude", label: "Latitude", kind: "number", required: true, min: -90, max: 90, step: "any" },
      { key: "longitude", label: "Longitude", kind: "number", required: true, min: -180, max: 180, step: "any" },
      { key: "pin", label: "Map pin", kind: "pin", hint: "Click to set mapX and mapY." },
    ],
    columns: [
      { key: "name", label: "Waypoint", render: (item) => <strong>{item.name}</strong> },
      { key: "latitude", label: "Latitude" }, { key: "longitude", label: "Longitude" },
      { key: "mapX", label: "Map pin", render: (item) => Number(item.mapX).toFixed(1) + "%, " + Number(item.mapY).toFixed(1) + "%" },
    ],
    empty: { name: "", latitude: "", longitude: "", mapX: null, mapY: null },
    fromItem: (item) => ({ ...item, latitude: String(item.latitude), longitude: String(item.longitude) }),
    payload: (draft) => ({ name: String(draft.name).trim(), latitude: Number(draft.latitude), longitude: Number(draft.longitude), mapX: numberOrNull(draft.mapX), mapY: numberOrNull(draft.mapY) }),
    validate: (draft) => {
      const lat = Number(draft.latitude); const lon = Number(draft.longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) return "Latitude must be between -90 and 90.";
      if (!Number.isFinite(lon) || lon < -180 || lon > 180) return "Longitude must be between -180 and 180.";
      if (draft.mapX == null || draft.mapY == null) return "Place a pin on the map before saving.";
      return "";
    },
    searchText: (item) => item.name,
  };
  return <CrudPage spec={spec} />;
}

export function AnnouncementsPage() {
  const spec: CrudSpec<Announcement> = {
    title: "Announcements", description: "Publish campus notices and event dates.", endpoint: "/api/announcements", writeEndpoint: "/api/admin/announcements",
    fields: [
      { key: "title", label: "Title", required: true }, { key: "description", label: "Description", kind: "textarea", required: true },
      { key: "eventDate", label: "Event date", hint: "Optional date in YYYY-MM-DD format." }, { key: "important", label: "Important announcement", kind: "checkbox" },
    ],
    columns: [
      { key: "title", label: "Announcement", render: (item) => <div><strong>{item.title}</strong><small>{item.eventDate || "No event date"}</small></div> },
      { key: "important", label: "Priority", render: (item) => <span className={"status-pill " + (item.important ? "status-important" : "status-neutral")}>{item.important ? "Important" : "Regular"}</span> },
    ],
    empty: { title: "", description: "", eventDate: "", important: false },
    fromItem: (item) => ({ ...item, eventDate: item.eventDate || "" }),
    payload: (draft) => ({ title: String(draft.title).trim(), description: String(draft.description).trim(), eventDate: draft.eventDate || null, important: Boolean(draft.important) }),
    validate: (draft) => draft.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(draft.eventDate)) ? "Use YYYY-MM-DD for the event date." : "",
    searchText: (item) => item.title + " " + item.description,
  };
  return <CrudPage spec={spec} />;
}

export function FaqPage() {
  const spec: CrudSpec<FaqEntry> = {
    title: "FAQs", description: "Maintain answers used in the student help experience.", endpoint: "/api/faq", writeEndpoint: "/api/admin/faq",
    fields: [{ key: "question", label: "Question", required: true }, { key: "answer", label: "Answer", kind: "textarea", required: true }],
    columns: [{ key: "question", label: "Question", render: (item) => <strong>{item.question}</strong> }, { key: "answer", label: "Answer", render: (item) => <span className="truncate-cell">{item.answer}</span> }],
    empty: { question: "", answer: "" }, fromItem: (item) => ({ ...item }),
    payload: (draft) => ({ question: String(draft.question).trim(), answer: String(draft.answer).trim() }),
    searchText: (item) => item.question + " " + item.answer,
  };
  return <CrudPage spec={spec} />;
}

const placeTypes = ["building", "facility", "waypoint"] as const;
type PlaceType = typeof placeTypes[number];
type PlaceRef = { id: number; name: string };
type PlaceLists = Record<PlaceType, PlaceRef[]>;

export function PathwaysPage() {
  const [pathways, setPathways] = useState<Pathway[]>([]);
  const [places, setPlaces] = useState<PlaceLists>({ building: [], facility: [], waypoint: [] });
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState(""); const [editingId, setEditingId] = useState<number | null>(null);
  const [open, setOpen] = useState(false); const [saving, setSaving] = useState(false); const [formError, setFormError] = useState("");
  const [draft, setDraft] = useState({ fromType: "waypoint" as PlaceType, fromId: "", toType: "building" as PlaceType, toId: "", description: "", accessible: false, status: "open" as Pathway["status"] });
  const { showToast } = useToast(); const retry = () => setReloadKey((value) => value + 1);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [rows, buildings, facilities, waypoints] = await Promise.all([
        api.get<Pathway[]>("/api/admin/pathways"), api.get<Building[]>("/api/buildings"),
        api.get<Facility[]>("/api/facilities"), api.get<Waypoint[]>("/api/waypoints"),
      ]);
      setPathways(rows); setPlaces({ building: buildings.map(({ id, name }) => ({ id, name })), facility: facilities.map(({ id, name }) => ({ id, name })), waypoint: waypoints.map(({ id, name }) => ({ id, name })) });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load pathways and locations."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);
  function begin(item?: Pathway) {
    if (item) { setEditingId(item.id); setDraft({ fromType: item.fromType, fromId: String(item.fromId), toType: item.toType, toId: String(item.toId), description: item.description, accessible: item.accessible, status: item.status }); }
    else { setEditingId(null); setDraft({ fromType: "waypoint", fromId: "", toType: "building", toId: "", description: "", accessible: false, status: "open" }); }
    setFormError(""); setOpen(true);
  }
  const names = (type: PlaceType, id: number) => places[type].find((place) => place.id === id)?.name || "Deleted " + type;
  const filtered = pathways.filter((row) => (names(row.fromType, row.fromId) + " " + names(row.toType, row.toId) + " " + row.description).toLowerCase().includes(search.toLowerCase()));
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.fromId || !draft.toId) { setFormError("Choose both route endpoints."); return; }
    if (draft.fromType === draft.toType && draft.fromId === draft.toId) { setFormError("A pathway must connect two different locations."); return; }
    setSaving(true); setFormError("");
    try {
      const body = { ...draft, fromId: Number(draft.fromId), toId: Number(draft.toId) };
      const saved = editingId == null ? await api.post<Pathway>("/api/admin/pathways", body) : await api.put<Pathway>("/api/admin/pathways/" + editingId, body);
      if (editingId == null) setPathways((current) => [saved, ...current]); else setPathways((current) => current.map((row) => row.id === saved.id ? saved : row));
      setOpen(false); showToast(editingId == null ? "Pathway created." : "Pathway updated.");
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Could not save pathway."); }
    finally { setSaving(false); }
  }
  async function remove(item: Pathway) {
    if (!window.confirm("Delete this pathway? This action cannot be undone.")) return;
    try { await api.delete("/api/admin/pathways/" + item.id); setPathways((current) => current.filter((row) => row.id !== item.id)); showToast("Pathway deleted."); }
    catch (reason) { showToast(reason instanceof Error ? reason.message : "Delete failed.", "error"); }
  }
  function placeField(which: "from" | "to") {
    const isFrom = which === "from"; const type = isFrom ? draft.fromType : draft.toType; const value = isFrom ? draft.fromId : draft.toId;
    return <div className="endpoint-selects">
      <Field label={isFrom ? "From type" : "To type"}><select value={type} onChange={(event) => {
        const next = event.target.value as PlaceType;
        setDraft((current) => isFrom ? { ...current, fromType: next, fromId: "" } : { ...current, toType: next, toId: "" });
      }}>{placeTypes.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></Field>
      <Field label={isFrom ? "From location" : "To location"} hint={places[type].length ? undefined : "No " + type + " locations are available. Add one first, or choose a different type."}><select required disabled={!places[type].length} value={value} onChange={(event) => setDraft((current) => isFrom ? { ...current, fromId: event.target.value } : { ...current, toId: event.target.value })}><option value="">{places[type].length ? "Choose location" : "No " + type + " locations available"}</option>{places[type].map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}</select></Field>
    </div>;
  }
  return <>
    <PageHeading eyebrow="ROUTE GUIDANCE" title="Pathways" description="Write directions between campus locations." action={<button className="button button-primary" onClick={() => begin()}><Plus size={16} />Add pathway</button>} />
    <Card className="table-card"><div className="table-toolbar"><div className="search-control"><Search size={17} /><input placeholder="Search pathways..." value={search} onChange={(event) => setSearch(event.target.value)} /></div><span className="result-count">{filtered.length} pathways</span></div>
      {loading ? <LoadingState message="Loading pathways..." /> : error ? <ErrorState message={error} onRetry={retry} /> : !filtered.length ? <EmptyState title={search ? "No matching pathways" : "No pathways yet"} message={search ? "Try another search." : "Add a pathway to create route instructions."} /> :
      <div className="table-scroll"><table><thead><tr><th>From</th><th>To</th><th>Description</th><th>Accessibility</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><strong>{names(item.fromType, item.fromId)}</strong><small>{item.fromType}</small></td><td><strong>{names(item.toType, item.toId)}</strong><small>{item.toType}</small></td><td><span className="truncate-cell">{item.description}</span></td><td>{item.accessible ? "Accessible" : "Standard"}</td><td><span className={"status-pill status-" + item.status}>{item.status}</span></td><td><div className="row-actions"><button className="icon-button" aria-label="Edit pathway" onClick={() => begin(item)}><Edit3 size={16} /></button><button className="icon-button icon-danger" aria-label="Delete pathway" onClick={() => void remove(item)}><Trash2 size={16} /></button></div></td></tr>)}</tbody></table></div>}
    </Card>
    {open && <Modal title={editingId == null ? "Add pathway" : "Edit pathway"} onClose={() => setOpen(false)} wide><form className="editor-form" onSubmit={(event) => void submit(event)}>
      <div className="form-grid">{placeField("from")}{placeField("to")}
        <Field label="Directions"><textarea required rows={5} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></Field>
        <Field label="Status"><select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as Pathway["status"] }))}><option value="open">Open</option><option value="restricted">Restricted</option><option value="closed">Closed</option></select></Field>
        <Field label="Accessibility"><label className="switch-field"><input type="checkbox" checked={draft.accessible} onChange={(event) => setDraft((current) => ({ ...current, accessible: event.target.checked }))} /><span>Accessible route</span></label></Field>
      </div>
      {formError && <div className="form-error">{formError}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setOpen(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving..." : "Save pathway"}</button></div>
    </form></Modal>}
  </>;
}

type CalibrationSlot = { buildingId: string; lat: string; lon: string; mapX: string; mapY: string };
const blankSlot = (): CalibrationSlot => ({ buildingId: "", lat: "", lon: "", mapX: "", mapY: "" });
function triangleAreaRatio(points: Array<{ x: number; y: number }>) {
  const cross = Math.abs((points[1].x - points[0].x) * (points[2].y - points[0].y) - (points[1].y - points[0].y) * (points[2].x - points[0].x));
  const edgeSquared = [
    (points[1].x - points[0].x) ** 2 + (points[1].y - points[0].y) ** 2,
    (points[2].x - points[0].x) ** 2 + (points[2].y - points[0].y) ** 2,
    (points[2].x - points[1].x) ** 2 + (points[2].y - points[1].y) ** 2,
  ];
  const longestEdgeSquared = Math.max(...edgeSquared);
  return longestEdgeSquared === 0 ? 0 : cross / longestEdgeSquared;
}
function gpsTriangleArea(points: Array<{ lat: number; lon: number }>) {
  const origin = points[0]; const cosine = Math.cos(origin.lat * Math.PI / 180);
  return points.map((point) => ({ x: (point.lon - origin.lon) * 111320 * cosine, y: (point.lat - origin.lat) * 110540 }));
}

export function MapCalibrationPage() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [calibration, setCalibration] = useState<MapCalibration | null>(null);
  const [slots, setSlots] = useState<CalibrationSlot[]>([blankSlot(), blankSlot(), blankSlot()]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false); const [reloadKey, setReloadKey] = useState(0); const { showToast } = useToast();
  const retry = () => setReloadKey((value) => value + 1);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [items, saved] = await Promise.all([
        api.get<Building[]>("/api/buildings"),
        api.get<MapCalibration>("/api/map-calibration").catch((reason) => { if (reason instanceof ApiError && reason.status === 404) return null; throw reason; }),
      ]);
      setBuildings(items); setCalibration(saved);
      if (saved) setSlots([
        { buildingId: "", lat: String(saved.ref1Lat), lon: String(saved.ref1Lon), mapX: String(saved.ref1MapX), mapY: String(saved.ref1MapY) },
        { buildingId: "", lat: String(saved.ref2Lat), lon: String(saved.ref2Lon), mapX: String(saved.ref2MapX), mapY: String(saved.ref2MapY) },
        { buildingId: "", lat: String(saved.ref3Lat), lon: String(saved.ref3Lon), mapX: String(saved.ref3MapX), mapY: String(saved.ref3MapY) },
      ]);
      else setSlots([blankSlot(), blankSlot(), blankSlot()]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load calibration."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, reloadKey]);
  function updateSlot(index: number, key: keyof CalibrationSlot, value: string) { setSlots((current) => current.map((slot, i) => i === index ? { ...slot, [key]: value } : slot)); }
  function pickBuilding(index: number, id: string) {
    const building = buildings.find((item) => String(item.id) === id);
    setSlots((current) => current.map((slot, i) => i === index ? { ...slot, buildingId: id, mapX: building?.mapX == null ? "" : String(building.mapX), mapY: building?.mapY == null ? "" : String(building.mapY) } : slot));
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setFormError("");
    const points = slots.map((slot) => ({ lat: Number(slot.lat), lon: Number(slot.lon), x: Number(slot.mapX), y: Number(slot.mapY) }));
    if (points.some((point) => !Number.isFinite(point.lat) || point.lat < -90 || point.lat > 90 || !Number.isFinite(point.lon) || point.lon < -180 || point.lon > 180 || !Number.isFinite(point.x) || point.x < 0 || point.x > 100 || !Number.isFinite(point.y) || point.y < 0 || point.y > 100)) {
      setFormError("Enter valid GPS coordinates and map percentages for all three points."); return;
    }
    if (new Set(slots.map((slot) => slot.buildingId)).size !== 3 || slots.some((slot) => !slot.buildingId)) { setFormError("Choose three different buildings for the reference points."); return; }
    if (triangleAreaRatio(gpsTriangleArea(points)) < 0.005 || triangleAreaRatio(points.map((point) => ({ x: point.x, y: point.y }))) < 0.005) { setFormError("The reference points are collinear or too close together. Choose three points spread across campus."); return; }
    const payload = {
      id: 1,
      ref1Lat: points[0].lat, ref1Lon: points[0].lon, ref1MapX: points[0].x, ref1MapY: points[0].y,
      ref2Lat: points[1].lat, ref2Lon: points[1].lon, ref2MapX: points[1].x, ref2MapY: points[1].y,
      ref3Lat: points[2].lat, ref3Lon: points[2].lon, ref3MapX: points[2].x, ref3MapY: points[2].y,
    };
    setSaving(true);
    try { const saved = await api.put<MapCalibration>("/api/admin/map-calibration", payload); setCalibration(saved); showToast("Map calibration saved."); }
    catch (reason) { setFormError(reason instanceof Error ? reason.message : "Could not save calibration."); }
    finally { setSaving(false); }
  }
  return <>
    <PageHeading eyebrow="MAP TOOLS" title="Map calibration" description="Pair three spread-out campus pins with matching real GPS coordinates." action={<button className="button button-secondary" onClick={retry}><RefreshCw size={16} />Reload</button>} />
    {loading ? <LoadingState message="Loading buildings and saved calibration..." /> : error ? <ErrorState message={error} onRetry={retry} /> : <>
      {!calibration && <div className="inline-notice"><strong>No calibration saved yet.</strong><span>Set three reference points to enable the live GPS-to-map transform.</span></div>}
      {calibration && <Card className="saved-calibration"><h2>Saved calibration</h2><p>Updated {calibration.updatedAt ? new Date(calibration.updatedAt).toLocaleString() : "date unavailable"}</p><div className="saved-points">{[1, 2, 3].map((number) => <div key={number}><strong>Point {number}</strong><span>{String(calibration[("ref" + number + "Lat") as keyof MapCalibration])}, {String(calibration[("ref" + number + "Lon") as keyof MapCalibration])}</span><small>Map {String(calibration[("ref" + number + "MapX") as keyof MapCalibration])}%, {String(calibration[("ref" + number + "MapY") as keyof MapCalibration])}%</small></div>)}</div></Card>}
      {!buildings.some((item) => item.mapX != null && item.mapY != null) && <EmptyState title="Building map pins are missing" message="Set mapX and mapY for at least three buildings before calibrating." />}
      <form className="calibration-form" onSubmit={(event) => void save(event)}>{slots.map((slot, index) => <Card className="calibration-card" key={index}>
        <div className="card-heading"><div><h2>Reference point {index + 1}</h2><p>Select a building pin and enter its actual GPS coordinates.</p></div><span className="reference-number">0{index + 1}</span></div>
        <Field label="Building"><select required value={slot.buildingId} onChange={(event) => pickBuilding(index, event.target.value)}><option value="">Choose building</option>{buildings.filter((item) => item.mapX != null && item.mapY != null).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <div className="form-grid calibration-coordinates"><Field label="Latitude"><input type="number" min="-90" max="90" step="any" required value={slot.lat} onChange={(event) => updateSlot(index, "lat", event.target.value)} /></Field><Field label="Longitude"><input type="number" min="-180" max="180" step="any" required value={slot.lon} onChange={(event) => updateSlot(index, "lon", event.target.value)} /></Field></div>
        <div className="map-value-row"><span>Map X <b>{slot.mapX ? Number(slot.mapX).toFixed(2) + "%" : "—"}</b></span><span>Map Y <b>{slot.mapY ? Number(slot.mapY).toFixed(2) + "%" : "—"}</b></span></div>
      </Card>)}
      {formError && <div className="form-error" role="alert">{formError}</div>}
      <div className="calibration-submit"><button className="button button-primary" disabled={saving || buildings.length < 3}>{saving ? "Saving calibration..." : "Save calibration"}</button></div></form>
    </>}
  </>;
}

const settingDefinitions = [
  { key: "app_version", label: "App version", hint: "Public version string for the student app." },
  { key: "system_purpose", label: "System purpose", hint: "Short description shown in About UCUNav." },
  { key: "campus_coverage", label: "Campus coverage", hint: "Campus area or coverage note." },
  { key: "support_contact", label: "Support contact", hint: "Support email or contact link." },
  { key: "gps_accuracy_threshold_meters", label: "GPS accuracy threshold (meters)", hint: "Numeric threshold used by location guidance." },
];

export function SettingsPage() {
  const { data, loading, error, retry } = usePageData(() => api.get<SystemSetting[]>("/api/settings"), "settings");
  const [values, setValues] = useState<Record<string, string>>({}); const [saving, setSaving] = useState(false); const { showToast } = useToast();
  useEffect(() => { if (data) setValues(Object.fromEntries(settingDefinitions.map((item) => [item.key, data.find((row) => row.settingKey === item.key)?.settingValue || ""]))); }, [data]);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    const threshold = Number(values.gps_accuracy_threshold_meters);
    if (!Number.isFinite(threshold) || threshold <= 0) { showToast("GPS accuracy threshold must be a positive number.", "error"); return; }
    setSaving(true);
    try {
      await Promise.all(settingDefinitions.map((item) => api.put<SystemSetting>("/api/admin/settings/" + encodeURIComponent(item.key), { value: values[item.key] || "" })));
      showToast("System settings saved."); retry();
    } catch (reason) { showToast(reason instanceof Error ? reason.message : "Could not save settings.", "error"); }
    finally { setSaving(false); }
  }
  return <>
    <PageHeading eyebrow="CONFIGURATION" title="System information" description="Edit public app details and location settings." />
    {loading ? <LoadingState message="Loading system settings..." /> : error ? <ErrorState message={error} onRetry={retry} /> : <>
      {!data?.length && <EmptyState title="No settings saved yet" message="Enter values below. Saving will create these settings." />}
      <Card className="settings-card"><form className="editor-form" onSubmit={(event) => void save(event)}>
        {settingDefinitions.map((item) => <Field key={item.key} label={item.label} hint={item.hint}>{item.key === "system_purpose" || item.key === "campus_coverage" ? <textarea rows={3} value={values[item.key] || ""} onChange={(event) => setValues((current) => ({ ...current, [item.key]: event.target.value }))} /> : <input type={item.key === "gps_accuracy_threshold_meters" ? "number" : "text"} step={item.key === "gps_accuracy_threshold_meters" ? "any" : undefined} min={item.key === "gps_accuracy_threshold_meters" ? "0" : undefined} required value={values[item.key] || ""} onChange={(event) => setValues((current) => ({ ...current, [item.key]: event.target.value }))} />}</Field>)}
        <div className="settings-submit"><button className="button button-primary" disabled={saving}>{saving ? "Saving..." : "Save settings"}</button></div>
      </form></Card>
    </>}
  </>;
}

export function LogsPage() {
  const [filters, setFilters] = useState({ action: "", role: "", from: "", to: "" });
  const [page, setPage] = useState(0); const [data, setData] = useState<AdminLogs | null>(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [reloadKey, setReloadKey] = useState(0);
  const retry = () => setReloadKey((value) => value + 1);
  const query = new URLSearchParams({ page: String(page), size: "25" });
  if (filters.action) query.set("action", filters.action);
  if (filters.role) query.set("role", filters.role);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  const queryString = query.toString();
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    api.get<AdminLogs>("/api/admin/logs?" + queryString).then((result) => { if (active) setData(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load logs."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [queryString, reloadKey]);
  function changeFilter(key: keyof typeof filters, value: string) { setFilters((current) => ({ ...current, [key]: value })); setPage(0); }
  const logs = data?.items || [];
  return <>
    <PageHeading eyebrow="AUDIT TRAIL" title="Activity logs" description="Review recent user and administrative activity." action={<button className="button button-secondary" onClick={retry}><RefreshCw size={16} />Refresh</button>} />
    <Card className="logs-card"><div className="filter-bar">
      <Field label="Action"><input placeholder="e.g. login" value={filters.action} onChange={(event) => changeFilter("action", event.target.value)} /></Field>
      <Field label="Role"><select value={filters.role} onChange={(event) => changeFilter("role", event.target.value)}><option value="">All roles</option><option value="student">Student</option><option value="visitor">Visitor</option><option value="admin">Admin</option></select></Field>
      <Field label="From"><input type="date" value={filters.from} onChange={(event) => changeFilter("from", event.target.value)} /></Field>
      <Field label="To"><input type="date" value={filters.to} onChange={(event) => changeFilter("to", event.target.value)} /></Field>
      <button className="button button-secondary clear-filter" onClick={() => { setFilters({ action: "", role: "", from: "", to: "" }); setPage(0); }}>Clear</button>
    </div>
    {loading ? <LoadingState message="Loading activity logs..." /> : error ? <ErrorState message={error} onRetry={retry} /> : !logs.length ? <EmptyState title="No activity found" message="Change or clear filters to see activity." /> : <>
      <div className="table-scroll"><table><thead><tr><th>Activity</th><th>User name</th><th>User identifier</th><th>Role</th><th>Target</th><th>Details</th><th>Date</th></tr></thead><tbody>{logs.map((item: ActivityLog) => <tr key={item.id}><td><span className="action-code">{item.action}</span></td><td>{item.userName || "Unavailable user"}</td><td>{item.userIdentifier || "—"}</td><td>{item.roleAtTime}</td><td>{item.targetType ? item.targetType + (item.targetId ? " #" + item.targetId : "") : "—"}</td><td>{item.details || "—"}</td><td>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}</td></tr>)}</tbody></table></div>
      <div className="pagination"><span>{data?.totalItems.toLocaleString()} records · Page {(data?.page || 0) + 1} of {Math.max(1, data?.totalPages || 0)}</span><div><button className="button button-secondary button-small" disabled={page <= 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button><button className="button button-secondary button-small" disabled={!data || page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>
    </>}
    </Card>
  </>;
}
