import { FormEvent, useMemo, useState } from "react";
import { BookOpen, CircleAlert, MapPin, Pencil, Plus, Trash2, UserRoundPlus, UsersRound, X } from "lucide-react";
import { AttendSyncFrame } from "@/components/AttendSyncFrame";
import { LoginModal } from "@/components/LoginModal";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ClassSeries, Participant, makeId, readParticipants, readSeries, saveParticipants, saveSeries } from "@/lib/attendsync-local";

export default function ClassesPage() {
  const { isAuthenticated } = useServerAuth();
  const [series, setSeries] = useState<ClassSeries[]>(() => readSeries());
  const [participants, setParticipants] = useState<Participant[]>(() => readParticipants());
  const [selectedId, setSelectedId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [personName, setPersonName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [showSeriesForm, setShowSeriesForm] = useState(false);
  const [showRosterForm, setShowRosterForm] = useState(false);
  const [error, setError] = useState("");
  const selected = useMemo(() => series.find(item => item.id === selectedId) || series[0], [series, selectedId]);
  const roster = useMemo(() => selected ? participants.filter(person => person.classId === selected.id && person.active) : [], [participants, selected]);

  const persistSeries = (next: ClassSeries[]) => { saveSeries(next); setSeries(next); };
  const persistPeople = (next: Participant[]) => { saveParticipants(next); setParticipants(next); };

  const resetSeriesForm = () => { setName(""); setDescription(""); setLocation(""); setEditingId(""); setShowSeriesForm(false); };
  const saveClass = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      if (editingId) {
        persistSeries(series.map(item => item.id === editingId ? { ...item, name: name.trim(), description: description.trim(), location: location.trim() } : item));
      } else {
        const item: ClassSeries = { id: makeId(), name: name.trim(), description: description.trim(), location: location.trim(), createdAt: new Date().toISOString() };
        persistSeries([item, ...series]);
        setSelectedId(item.id);
      }
      setError("");
      resetSeriesForm();
    } catch {
      setError("This browser could not save the class list. Check available storage and try again.");
    }
  };
  const beginEdit = (item: ClassSeries) => {
    setEditingId(item.id); setName(item.name); setDescription(item.description); setLocation(item.location); setShowSeriesForm(true);
  };
  const removeClass = (item: ClassSeries) => {
    if (!window.confirm(`Remove “${item.name}” and its browser-only roster?`)) return;
    const next = series.filter(row => row.id !== item.id);
    persistSeries(next);
    persistPeople(participants.filter(person => person.classId !== item.id));
    if (selectedId === item.id) setSelectedId(next[0]?.id || "");
  };
  const addPerson = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !personName.trim()) return;
    const person: Participant = { id: makeId(), classId: selected.id, name: personName.trim(), identifier: identifier.trim(), email: email.trim() || undefined, active: true };
    try {
      persistPeople([person, ...participants]);
      setPersonName(""); setIdentifier(""); setEmail(""); setShowRosterForm(false); setError("");
    } catch {
      setError("This browser could not save the roster. Check available storage and try again.");
    }
  };
  const removePerson = (person: Participant) => {
    if (!window.confirm(`Remove ${person.name} from this browser-only roster?`)) return;
    persistPeople(participants.filter(row => row.id !== person.id));
  };

  if (!isAuthenticated) return <LoginModal />;

  return (
    <AttendSyncFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-7 sm:px-7 sm:py-10">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="font-data text-[10px] uppercase tracking-[.17em] text-primary">Continuing groups</p><h1 className="mt-2 font-display text-4xl font-extrabold tracking-[-.06em] sm:text-5xl">Classes & events</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">A class or event series holds the continuing roster. Each session is a separate meeting. This setup and roster are stored in this browser only.</p></div>
          <Button onClick={() => { resetSeriesForm(); setShowSeriesForm(true); }} className="min-h-11 gap-2 self-start sm:self-auto" data-testid="button-add-class"><Plus className="h-4 w-4" /> Add a class</Button>
        </div>
        {error && <div role="alert" data-testid="status-classes-error" className="mb-5 flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><CircleAlert className="h-4 w-4 shrink-0" />{error}<button className="ml-auto underline" onClick={() => setError("")} data-testid="button-dismiss-error">Dismiss</button></div>}
        {showSeriesForm && <form onSubmit={saveClass} className="mb-5 rounded-2xl border border-primary/25 bg-card p-5 sm:p-6" data-testid="form-class">
          <div className="mb-4 flex items-start justify-between"><div><h2 className="font-display text-xl font-extrabold">{editingId ? "Edit class or event" : "New class or event"}</h2><p className="mt-1 text-xs text-muted-foreground">Create the continuing group first. You will set up a meeting separately.</p></div><Button type="button" variant="ghost" size="icon" onClick={resetSeriesForm} aria-label="Close class form" data-testid="button-close-class-form"><X className="h-4 w-4" /></Button></div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="class-name">Class or event name</Label><Input id="class-name" value={name} onChange={e => setName(e.target.value)} required placeholder="e.g. Community ceramics" data-testid="input-class-name" /></div>
            <div className="space-y-2"><Label htmlFor="class-location">Location <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="class-location" value={location} onChange={e => setLocation(e.target.value)} placeholder="Studio 2" data-testid="input-class-location" /></div>
            <div className="space-y-2 md:col-span-1"><Label htmlFor="class-description">What is this group?</Label><Textarea id="class-description" value={description} onChange={e => setDescription(e.target.value)} placeholder="A short note for the host." rows={2} data-testid="input-class-description" /></div>
          </div>
          <div className="mt-4 flex justify-end gap-2"><Button type="button" variant="outline" onClick={resetSeriesForm} data-testid="button-cancel-class">Cancel</Button><Button type="submit" data-testid="button-save-class">{editingId ? "Save changes" : "Create class"}</Button></div>
        </form>}

        {series.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center" data-testid="empty-classes">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><BookOpen className="h-6 w-6" /></span>
            <h2 className="mt-4 font-display text-xl font-extrabold">Start with a continuing group</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Add a class or event series, then keep its participant roster together across meetings. This data stays in this browser for now.</p>
            <Button onClick={() => setShowSeriesForm(true)} className="mt-5 gap-2" data-testid="button-create-first-class"><Plus className="h-4 w-4" /> Create a class</Button>
          </section>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(250px,.72fr)_minmax(0,1.28fr)]">
            <aside className="rounded-2xl border border-border bg-card p-3">
              <div className="flex items-center justify-between px-2 pb-3 pt-1"><div><p className="font-data text-[10px] uppercase tracking-[.14em] text-muted-foreground">Your groups</p><p className="mt-1 text-xs text-muted-foreground">{series.length} saved in this browser</p></div><span className="font-data text-xs text-primary">{String(series.length).padStart(2, "0")}</span></div>
              <div className="space-y-1">
                {series.map(item => <button key={item.id} onClick={() => setSelectedId(item.id)} className={`w-full rounded-xl border px-3 py-3 text-left transition ${selected?.id === item.id ? "border-primary/30 bg-primary/5" : "border-transparent hover:bg-muted/60"}`} data-testid={`button-select-class-${item.id}`}>
                  <span className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="block truncate text-sm font-bold">{item.name}</span><span className="mt-1 block text-xs text-muted-foreground">{participants.filter(person => person.classId === item.id && person.active).length} participants</span></span><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${selected?.id === item.id ? "bg-primary" : "bg-border"}`} /></span>
                </button>)}
              </div>
            </aside>
            {selected && <section className="overflow-hidden rounded-2xl border border-border bg-card" data-testid={`panel-class-${selected.id}`}>
              <div className="flex flex-col gap-4 border-b border-border bg-secondary/35 px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
                <div className="min-w-0"><p className="font-data text-[10px] uppercase tracking-[.16em] text-primary">Class / event series</p><h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight">{selected.name}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{selected.description || "No description added."}</p>{selected.location && <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{selected.location}</p>}</div>
                <div className="flex shrink-0 gap-2"><Button variant="outline" size="sm" onClick={() => beginEdit(selected)} className="gap-1.5" data-testid="button-edit-class"><Pencil className="h-3.5 w-3.5" /> Edit</Button><Button variant="outline" size="sm" onClick={() => removeClass(selected)} className="gap-1.5 text-destructive hover:text-destructive" data-testid="button-delete-class"><Trash2 className="h-3.5 w-3.5" /><span className="sr-only sm:not-sr-only">Remove</span></Button></div>
              </div>
              <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div><h3 className="font-display text-lg font-extrabold">Participant roster</h3><p className="mt-0.5 text-xs text-muted-foreground">Expected people are useful for tracking who is not checked in.</p></div><Button size="sm" onClick={() => setShowRosterForm(value => !value)} className="gap-2 self-start" data-testid="button-add-participant"><UserRoundPlus className="h-4 w-4" /> Add participant</Button></div>
              {showRosterForm && <form onSubmit={addPerson} className="grid gap-3 border-b border-border bg-primary/[.035] px-5 py-4 sm:grid-cols-4 sm:px-6" data-testid="form-participant">
                <div className="space-y-1.5"><Label htmlFor="participant-name">Name</Label><Input id="participant-name" value={personName} onChange={e => setPersonName(e.target.value)} required placeholder="Full name" data-testid="input-participant-name" /></div>
                <div className="space-y-1.5"><Label htmlFor="participant-id">Identifier <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="participant-id" value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="Student or member ID" data-testid="input-participant-id" /></div>
                <div className="space-y-1.5"><Label htmlFor="participant-email">Email <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="participant-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.org" data-testid="input-participant-email" /></div>
                <div className="flex items-end gap-2"><Button type="submit" className="flex-1" data-testid="button-save-participant">Add to roster</Button><Button type="button" variant="outline" onClick={() => setShowRosterForm(false)} data-testid="button-cancel-participant">Cancel</Button></div>
              </form>}
              {roster.length === 0 ? <div className="px-6 py-12 text-center" data-testid="empty-roster"><span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary"><UsersRound className="h-5 w-5" /></span><h3 className="mt-3 font-display font-extrabold">No participants yet</h3><p className="mt-1 text-xs text-muted-foreground">Build a local roster to make not-checked-in status understandable.</p></div> : <div className="divide-y divide-border/70">
                {roster.map((person, index) => <div key={person.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6" data-testid={`row-participant-${person.id}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary font-data text-[10px] font-medium text-foreground">{person.name.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("")}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{person.name}</span><span className="block truncate text-xs text-muted-foreground">{person.identifier || person.email || "Roster participant"}</span></span>
                  <span className="hidden rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground sm:inline-flex">Roster entry</span>
                  <Button variant="ghost" size="icon" onClick={() => removePerson(person)} aria-label={`Remove ${person.name}`} data-testid={`button-remove-participant-${index}`}><Trash2 className="h-4 w-4 text-muted-foreground" /></Button>
                </div>)}
              </div>}
              <p className="border-t border-border bg-muted/30 px-5 py-3 text-[11px] leading-5 text-muted-foreground sm:px-6"><CircleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />This roster is browser-local. It is not sent to session attendees or synchronized across devices.</p>
            </section>}
          </div>
        )}
      </main>
    </AttendSyncFrame>
  );
}
