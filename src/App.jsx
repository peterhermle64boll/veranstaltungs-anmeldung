import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { CalendarDays, Users, Settings, LogOut, Plus, Trash2, Copy, Download, ExternalLink, CheckCircle2, AlertCircle, ArrowLeft, Save, Mail, Link2, Pencil, RefreshCw } from "lucide-react";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const blankEvent = { title: "", description: "", event_date: "", is_open: true, fields: [
  { id: crypto.randomUUID(), label: "Anzahl Personen", type: "number", required: true, min: 1, max: 20 }
] };

function Notice({ kind="info", children }) {
  return <div className={`notice ${kind}`}><span>{kind === "success" ? <CheckCircle2 size={18}/> : <AlertCircle size={18}/>}</span>{children}</div>;
}
function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
function slugify(s) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48) || "veranstaltung";
}
function downloadCsv(rows, filename) {
  const csv = rows.map(r => r.map(v => `"${String(v ?? "").replaceAll('"','""')}"`).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff"+csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); URL.revokeObjectURL(a.href);
}
function getBaseUrl() { return `${window.location.origin}${window.location.pathname}`; }

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const eventSlug = params.get("event");
  const editToken = params.get("edit");
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState((eventSlug || editToken) ? "public" : "admin");
  const configured = Boolean(supabase);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (!configured) return <main className="center-page"><section className="panel narrow"><div className="brand-mark"><CalendarDays/></div><h1>Einrichtung erforderlich</h1><p>Bitte lege eine <code>.env</code>-Datei mit deiner Supabase-Projekt-URL und dem öffentlichen Anon-Key an. Die Anleitung steht in <code>README.md</code>.</p></section></main>;
  if (loading) return <main className="center-page"><div className="spinner"/></main>;
  if (mode === "public") return <PublicSignup slug={eventSlug} token={editToken} onBack={() => { window.location.href = getBaseUrl(); }} />;
  if (!session) return <Login />;
  return <Admin session={session} onSignOut={() => supabase.auth.signOut()} />;
}

function Login() {
  const [email,setEmail] = useState(""); const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false); const [error,setError] = useState("");
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }
  return <main className="center-page"><section className="panel narrow">
    <div className="brand-mark"><CalendarDays/></div><p className="eyebrow">ADMINISTRATION</p><h1>Veranstaltungsmanager</h1><p className="muted">Melde dich mit deinem Administratorkonto an.</p>
    <form onSubmit={submit} className="stack">
      <Field label="E-Mail-Adresse"><input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required /></Field>
      <Field label="Passwort"><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required /></Field>
      {error && <Notice kind="error">{error}</Notice>}
      <button className="primary" disabled={busy}>{busy ? "Anmeldung …" : "Anmelden"}</button>
    </form>
  </section></main>;
}

function Admin({ session, onSignOut }) {
  const [events,setEvents] = useState([]); const [selected,setSelected] = useState(null);
  const [participants,setParticipants] = useState([]); const [editing,setEditing] = useState(false);
  const [draft,setDraft] = useState(blankEvent); const [busy,setBusy] = useState(false); const [error,setError] = useState("");
  const [tab,setTab] = useState("events");
  async function loadEvents() {
    const { data,error } = await supabase.from("events").select("*").order("created_at",{ascending:false});
    if (error) setError(error.message); else setEvents(data || []);
  }
  useEffect(()=>{ loadEvents(); },[]);
  async function loadParticipants(event) {
    const { data,error } = await supabase.from("participants").select("id,name,quantity,answers,created_at,updated_at").eq("event_id",event.id).order("created_at",{ascending:true});
    if (error) setError(error.message); else setParticipants(data || []);
  }
  function newEvent() { setSelected(null); setDraft({...blankEvent,fields:blankEvent.fields.map(f=>({...f,id:crypto.randomUUID()}))}); setEditing(true); setError(""); }
  function editEvent(ev) { setSelected(ev); setDraft({...ev,fields:ev.fields || []}); setEditing(true); setError(""); }
  async function saveEvent(e) {
    e.preventDefault(); setBusy(true); setError("");
    const payload = {...draft, slug: draft.slug || `${slugify(draft.title)}-${Math.random().toString(36).slice(2,7)}`, admin_id: session.user.id};
    const result = selected
      ? await supabase.from("events").update(payload).eq("id",selected.id).select().single()
      : await supabase.from("events").insert(payload).select().single();
    if (result.error) setError(result.error.message);
    else { setEditing(false); setSelected(null); await loadEvents(); }
    setBusy(false);
  }
  async function removeEvent(ev) {
    if (!confirm(`Veranstaltung „${ev.title}“ und alle Anmeldungen wirklich löschen?`)) return;
    const {error} = await supabase.from("events").delete().eq("id",ev.id);
    if (error) setError(error.message); else { if(selected?.id===ev.id) setSelected(null); await loadEvents(); }
  }
  async function toggleOpen(ev) {
    const {error} = await supabase.from("events").update({is_open:!ev.is_open}).eq("id",ev.id);
    if (error) setError(error.message); else await loadEvents();
  }
  function shareUrl(ev) { return `${getBaseUrl()}?event=${encodeURIComponent(ev.slug)}`; }
  async function copy(text) { await navigator.clipboard.writeText(text); setError(""); alert("Link wurde kopiert."); }
  function exportParticipants(ev) {
    const fields = ev.fields || [];
    const header = ["Name","Anzahl",...fields.map(f=>f.label),"Erstellt am"];
    const rows = participants.map(p=>[p.name,p.quantity,...fields.map(f=>p.answers?.[f.id] ?? ""),new Date(p.created_at).toLocaleString("de-DE")]);
    downloadCsv([header,...rows],`${slugify(ev.title)}-teilnehmer.csv`);
  }
  const total = participants.reduce((s,p)=>s+(Number(p.quantity)||1),0);

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark small"><CalendarDays/></div><span>Veranstaltungsmanager</span></div><div className="top-actions"><span className="user-email">{session.user.email}</span><button className="icon-btn" onClick={onSignOut} title="Abmelden"><LogOut size={18}/></button></div></header>
    <main className="dashboard">
      <div className="page-heading"><div><p className="eyebrow">ADMINISTRATION</p><h1>Deine Veranstaltungen</h1><p className="muted">Veranstaltungen konfigurieren und Anmeldungen verwalten.</p></div><button className="primary" onClick={newEvent}><Plus size={18}/> Neue Veranstaltung</button></div>
      {error && <Notice kind="error">{error}</Notice>}
      {editing ? <section className="panel">
        <div className="section-heading"><div><p className="eyebrow">{selected ? "VERANSTALTUNG BEARBEITEN" : "NEU ANLEGEN"}</p><h2>{selected ? selected.title : "Neue Veranstaltung"}</h2></div><button className="secondary" onClick={()=>setEditing(false)}><ArrowLeft size={16}/> Zurück</button></div>
        <form onSubmit={saveEvent} className="stack">
          <div className="two-col">
            <Field label="Veranstaltungstitel"><input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} required placeholder="z. B. Sommerfest 2027"/></Field>
            <Field label="Datum"><input type="date" value={draft.event_date || ""} onChange={e=>setDraft({...draft,event_date:e.target.value})}/></Field>
          </div>
          <Field label="Beschreibung"><textarea rows="3" value={draft.description || ""} onChange={e=>setDraft({...draft,description:e.target.value})} placeholder="Zusätzliche Informationen für Eingeladene"/></Field>
          <label className="check"><input type="checkbox" checked={draft.is_open} onChange={e=>setDraft({...draft,is_open:e.target.checked})}/> Anmeldung ist geöffnet</label>
          <div className="section-heading compact"><div><h3>Eingabefelder</h3><p className="muted">Name wird immer erfasst. Anzahl und Zusatzfelder sind konfigurierbar.</p></div><button type="button" className="secondary" onClick={()=>setDraft({...draft,fields:[...(draft.fields||[]),{id:crypto.randomUUID(),label:"",type:"text",required:false,options:[]}]})}><Plus size={16}/> Feld hinzufügen</button></div>
          {(draft.fields || []).map((field,index)=><FieldEditor key={field.id} field={field} onChange={next=>setDraft({...draft,fields:draft.fields.map((f,i)=>i===index?next:f)})} onDelete={()=>setDraft({...draft,fields:draft.fields.filter((_,i)=>i!==index)})}/>)}
          <div className="form-actions"><button type="button" className="secondary" onClick={()=>setEditing(false)}>Abbrechen</button><button className="primary" disabled={busy}><Save size={17}/>{busy?"Speichern …":"Speichern"}</button></div>
        </form>
      </section> : selected ? <section className="panel">
        <div className="section-heading"><div><p className="eyebrow">ERGEBNISÜBERSICHT</p><h2>{selected.title}</h2><p className="muted">{selected.event_date ? new Date(selected.event_date+"T12:00:00").toLocaleDateString("de-DE") : "Kein Datum festgelegt"}</p></div><div className="inline-actions"><button className="secondary" onClick={()=>editEvent(selected)}><Pencil size={16}/> Bearbeiten</button><button className="secondary" onClick={()=>setSelected(null)}>Alle Veranstaltungen</button></div></div>
        <div className="share-box"><div><strong>Einladungslink</strong><p className="muted small-text">Diesen Link an alle Eingeladenen verschicken.</p><code>{shareUrl(selected)}</code></div><button className="secondary" onClick={()=>copy(shareUrl(selected))}><Copy size={16}/> Kopieren</button></div>
        <div className="stats"><div className="stat"><Users/><strong>{participants.length}</strong><span>Anmeldungen</span></div><div className="stat"><Users/><strong>{total}</strong><span>Personen insgesamt</span></div><div className="stat"><CalendarDays/><strong>{selected.is_open?"Offen":"Geschlossen"}</strong><span>Anmeldestatus</span></div></div>
        <div className="section-heading compact"><div><h3>Teilnehmer</h3><p className="muted">E-Mail-Adressen werden nicht in der Teilnehmerliste gespeichert.</p></div><div className="inline-actions"><button className="secondary" onClick={()=>loadParticipants(selected)}><RefreshCw size={16}/> Aktualisieren</button><button className="secondary" onClick={()=>exportParticipants(selected)}><Download size={16}/> CSV exportieren</button></div></div>
        {participants.length===0 ? <div className="empty"><Users size={28}/><strong>Noch keine Anmeldungen</strong><span>Teile den Einladungslink, um Anmeldungen zu erhalten.</span></div> : <div className="table-wrap"><table><thead><tr><th>Name</th><th>Anzahl</th>{(selected.fields||[]).map(f=><th key={f.id}>{f.label}</th>)}<th>Eingetragen</th></tr></thead><tbody>{participants.map(p=><tr key={p.id}><td><strong>{p.name}</strong></td><td>{p.quantity}</td>{(selected.fields||[]).map(f=><td key={f.id}>{String(p.answers?.[f.id] ?? "–")}</td>)}<td>{new Date(p.created_at).toLocaleDateString("de-DE")}</td></tr>)}</tbody></table></div>}
      </section> : <div className="event-grid">
        {events.length===0 ? <div className="panel empty"><CalendarDays size={32}/><strong>Noch keine Veranstaltungen</strong><span>Lege deine erste Veranstaltung an.</span><button className="primary" onClick={newEvent}><Plus size={17}/> Veranstaltung anlegen</button></div> : events.map(ev=><article className="event-card" key={ev.id}>
          <div className="event-card-top"><span className={`status ${ev.is_open?"open":"closed"}`}>{ev.is_open?"Anmeldung offen":"Geschlossen"}</span><button className="icon-btn danger" title="Löschen" onClick={()=>removeEvent(ev)}><Trash2 size={17}/></button></div>
          <h3>{ev.title}</h3><p className="muted">{ev.event_date ? new Date(ev.event_date+"T12:00:00").toLocaleDateString("de-DE") : "Kein Datum"}</p>
          <p className="card-description">{ev.description || "Keine Beschreibung hinterlegt."}</p>
          <div className="event-meta"><span><Users size={16}/>{ev.fields?.length || 0} Zusatzfelder</span><span><Link2 size={16}/> Einladungslink verfügbar</span></div>
          <div className="card-actions"><button className="primary" onClick={()=>{setSelected(ev);loadParticipants(ev);}}><Users size={16}/> Ergebnisse</button><button className="secondary" onClick={()=>editEvent(ev)}><Settings size={16}/> Konfigurieren</button></div>
          <div className="card-footer"><button className="text-button" onClick={()=>toggleOpen(ev)}>{ev.is_open?"Anmeldung schließen":"Anmeldung öffnen"}</button><button className="text-button" onClick={()=>copy(shareUrl(ev))}><Copy size={14}/> Link kopieren</button></div>
        </article>)}
      </div>}
      <footer className="footer-note">Veranstaltungs-Anmeldung · Datenhaltung über Supabase</footer>
    </main>
  </div>;
}

function FieldEditor({field,onChange,onDelete}) {
  const update = patch => onChange({...field,...patch});
  return <div className="field-editor">
    <div className="field-editor-grid">
      <Field label="Bezeichnung"><input value={field.label} onChange={e=>update({label:e.target.value})} required placeholder="z. B. Essenswunsch"/></Field>
      <Field label="Feldtyp"><select value={field.type} onChange={e=>update({type:e.target.value,options:e.target.value==="select"?(field.options?.length?field.options:["Option 1","Option 2"]):[]})}><option value="text">Freitext</option><option value="number">Zahl</option><option value="select">Auswahlliste</option></select></Field>
      <label className="check required-check"><input type="checkbox" checked={!!field.required} onChange={e=>update({required:e.target.checked})}/> Pflichtfeld</label>
      <button type="button" className="icon-btn danger delete-field" onClick={onDelete} title="Feld entfernen"><Trash2 size={17}/></button>
    </div>
    {field.type==="select" && <Field label="Auswahlmöglichkeiten (eine pro Zeile)"><textarea rows="3" value={(field.options||[]).join("\n")} onChange={e=>update({options:e.target.value.split("\n").map(x=>x.trim()).filter(Boolean)})} placeholder={"Ja\nNein\nVielleicht"}/></Field>}
    {field.type==="number" && <div className="two-col"><Field label="Minimum"><input type="number" value={field.min ?? 0} onChange={e=>update({min:Number(e.target.value)})}/></Field><Field label="Maximum"><input type="number" value={field.max ?? 99} onChange={e=>update({max:Number(e.target.value)})}/></Field></div>}
  </div>;
}

function PublicSignup({slug,token,onBack}) {
  const [event,setEvent] = useState(null); const [values,setValues] = useState({name:"",quantity:1,email:"",answers:{}});
  const [busy,setBusy] = useState(true); const [sending,setSending] = useState(false); const [error,setError] = useState(""); const [result,setResult] = useState(null);
  useEffect(()=>{ (async()=>{
    try {
      if(token) {
        const {data,error} = await supabase.functions.invoke("participant",{body:{action:"load",token}});
        if(error) throw error; if(data.error) throw new Error(data.error);
        setEvent(data.event); setValues({...data.participant,email:"",answers:data.participant.answers||{}});
      } else {
        const {data,error} = await supabase.functions.invoke("participant",{body:{action:"event",slug}});
        if(error) throw error; if(data.error) throw new Error(data.error); setEvent(data.event);
      }
    } catch(e) { setError(e.message || "Die Veranstaltung konnte nicht geladen werden."); }
    setBusy(false);
  })(); },[slug,token]);
  function setAnswer(id,value) { setValues(v=>({...v,answers:{...v.answers,[id]:value}})); }
  async function submit(e) {
    e.preventDefault(); setSending(true); setError("");
    try {
      const body = token ? {action:"update",token,name:values.name,quantity:Number(values.quantity),answers:values.answers} :
        {action:"create",slug,name:values.name,quantity:Number(values.quantity),answers:values.answers,email:values.email.trim()||null};
      const {data,error} = await supabase.functions.invoke("participant",{body});
      if(error) throw error; if(data.error) throw new Error(data.error);
      setResult(data); if(data.token) window.history.replaceState({}, "", `${window.location.pathname}?edit=${encodeURIComponent(data.token)}`);
    } catch(e) { setError(e.message || "Die Anmeldung ist fehlgeschlagen."); }
    setSending(false);
  }
  if(busy) return <main className="center-page"><div className="spinner"/></main>;
  if(error && !event) return <main className="center-page"><section className="panel narrow"><Notice kind="error">{error}</Notice><button className="secondary" onClick={onBack}>Zur Startseite</button></section></main>;
  if(result) return <main className="center-page"><section className="panel narrow success-panel"><div className="success-icon"><CheckCircle2/></div><p className="eyebrow">{token?"ÄNDERUNG GESPEICHERT":"ANMELDUNG ERFOLGREICH"}</p><h1>{token?"Deine Angaben wurden aktualisiert.":"Vielen Dank für deine Anmeldung!"}</h1>
    {result.emailSent ? <p className="muted">Du erhältst eine E-Mail mit deinen Angaben und deinem persönlichen Änderungslink.</p> : <><p className="muted">{result.emailProvided ? "Der E-Mail-Versand war nicht erfolgreich. Bitte kopiere deinen Änderungslink und bewahre ihn auf." : "Bewahre diesen persönlichen Änderungslink auf, um deine Angaben später zu korrigieren."}</p><div className="token-link"><code>{result.editUrl || (window.location.href)}</code><button className="secondary" onClick={()=>navigator.clipboard.writeText(result.editUrl || window.location.href)}><Copy size={16}/> Kopieren</button></div></>}
    <button className="secondary full" onClick={()=>window.location.href=getBaseUrl()}>Fertig</button>
  </section></main>;
  return <main className="public-page"><section className="public-card">
    <div className="public-brand"><div className="brand-mark"><CalendarDays/></div><p className="eyebrow">VERANSTALTUNGS-ANMELDUNG</p></div>
    <h1>{event.title}</h1>{event.event_date && <p className="event-date"><CalendarDays size={16}/>{new Date(event.event_date+"T12:00:00").toLocaleDateString("de-DE",{dateStyle:"long"})}</p>}
    {event.description && <p className="public-description">{event.description}</p>}
    {!event.is_open && !token ? <Notice kind="info">Die Anmeldung für diese Veranstaltung ist geschlossen.</Notice> : <form onSubmit={submit} className="stack">
      <Field label="Vor- und Nachname"><input value={values.name||""} onChange={e=>setValues(v=>({...v,name:e.target.value}))} required maxLength="160" placeholder="Dein Name"/></Field>
      <Field label="Anzahl Personen"><input type="number" min="1" max="99" value={values.quantity??1} onChange={e=>setValues(v=>({...v,quantity:e.target.value}))} required/></Field>
      {(event.fields||[]).map(f=><Field key={f.id} label={`${f.label}${f.required?" *":""}`}>
        {f.type==="select" ? <select required={!!f.required} value={values.answers?.[f.id]||""} onChange={e=>setAnswer(f.id,e.target.value)}><option value="">Bitte auswählen …</option>{(f.options||[]).map(o=><option key={o} value={o}>{o}</option>)}</select> :
        f.type==="number" ? <input type="number" min={f.min??0} max={f.max??999} required={!!f.required} value={values.answers?.[f.id]??""} onChange={e=>setAnswer(f.id,e.target.value)}/> :
        <input type="text" maxLength="500" required={!!f.required} value={values.answers?.[f.id]??""} onChange={e=>setAnswer(f.id,e.target.value)}/>}
      </Field>)}
      {!token && <Field label="E-Mail-Adresse (optional)" hint="Nur für die Bestätigung und den Änderungslink. Wird nicht in der Teilnehmerdatenbank gespeichert."><input type="email" autoComplete="email" value={values.email||""} onChange={e=>setValues(v=>({...v,email:e.target.value}))} placeholder="name@beispiel.de"/></Field>}
      {error && <Notice kind="error">{error}</Notice>}
      <button className="primary full" disabled={sending}>{sending?"Wird gespeichert …":token?"Änderungen speichern":"Verbindlich anmelden"}</button>
      <p className="privacy-note">Keine Registrierung erforderlich. Deine Angaben werden nur für diese Veranstaltung verwendet.</p>
    </form>}
  </section><p className="powered">Veranstaltungs-Anmeldung</p></main>;
}
