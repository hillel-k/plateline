import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { askPermission, notify, remindersSupported } from '@/lib/reminders';
import { ArrowLeft, Moon, RefreshCw, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Stepper } from '@/components/Onboarding';
import { Switch } from '@/components/Bits';
import type { SyncApi } from '@/lib/sync';
import { getProfile, resetProfile, updateProfile, type Profile } from '@/lib/profile';
import { useTheme } from '@/lib/theme';
import { summaryLine } from '@/lib/gym';
import type { Experience } from '@plateline/engine';

const EXPERIENCE: [Experience, string][] = [['new', 'Just starting'], ['under_1y', 'Under a year'], ['1_3y', '1 to 3 years'], ['over_3y', '3+ years']];
const SCALE: [string, string][] = [
  ['10', 'All out. Nothing left.'], ['9', 'One more rep, barely.'], ['8', 'Two more reps possible.'], ['7', 'Three more reps.'], ['6', 'Four more reps.'], ['0 to 5', 'Easy. Five or more reps left.'],
];

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div><div className="font-medium">{label}</div>{hint && <div className="text-sm text-muted-foreground">{hint}</div>}</div>
      {children}
    </div>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-sm text-muted-foreground">{children}</h2>;
const T = ({ on, children }: { on: boolean; children?: React.ReactNode }) => (on ? <>{children}</> : null);
const TABS = [['training', 'Training'], ['workout', 'Workout'], ['reminders', 'Reminders'], ['app', 'App']] as const;
type Tab = (typeof TABS)[number][0];

const ADJECTIVES = ['Amber', 'Cobalt', 'Crimson', 'Emerald', 'Indigo', 'Jade', 'Ochre', 'Silver', 'Teal', 'Violet', 'Coral', 'Slate', 'Gold', 'Cyan', 'Ruby', 'Mint'];
const ANIMALS = ['Fox', 'Hawk', 'Lynx', 'Wolf', 'Bear', 'Owl', 'Puma', 'Stag', 'Wren', 'Seal', 'Hare', 'Crow', 'Kite', 'Orca', 'Ibex', 'Swan'];
const RELEASE_COLORS = [
  'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'border-blue-500/40 bg-blue-500/15 text-blue-700 dark:text-blue-300',
  'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  'border-teal-500/40 bg-teal-500/15 text-teal-700 dark:text-teal-300',
  'border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300',
  'border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  'border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-300',
  'border-lime-500/40 bg-lime-500/15 text-lime-700 dark:text-lime-300',
  'border-pink-500/40 bg-pink-500/15 text-pink-700 dark:text-pink-300',
  'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300',
];
function releaseTag(build: string) {
  const sha = build.split('·')[0]?.trim() ?? build;
  let h = 2166136261;
  for (let i = 0; i < sha.length; i++) { h ^= sha.charCodeAt(i); h = Math.imul(h, 16777619); }
  const u = h >>> 0;
  return {
    name: `${ADJECTIVES[u % ADJECTIVES.length]} ${ANIMALS[(u >>> 4) % ANIMALS.length]}`,
    cls: RELEASE_COLORS[(u >>> 8) % RELEASE_COLORS.length]!,
  };
}

export function Settings({ profile, onBack, onEditGym, sync }: { profile: Profile; onBack: () => void; onEditGym: () => void; sync: SyncApi }) {
  const [dark, toggle] = useTheme();
  const [confirm, setConfirm] = useState(false);
  const [newDays, setNewDays] = useState<number | null>(null);
  const [pk, setPk] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('training');

  const forceRefresh = async () => {
    setRefreshing(true);
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch { /* ignore */ }
    window.location.reload();
  };
  const [perm, setPerm] = useState<string>(remindersSupported() ? Notification.permission : 'unsupported');
  const rem = profile.reminders;
  const st = profile.settings;
  const set = (patch: Partial<Profile['settings']>) => updateProfile({ settings: { ...st, ...patch } });

  const exportData = () => {
    const blob = new Blob([JSON.stringify(getProfile(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'plateline-data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = (f: File | undefined) => {
    if (!f) return;
    f.text().then((t) => {
      const d = JSON.parse(t) as Partial<Profile>;
      if (typeof d !== 'object' || !d || !d.sel || typeof d.days !== 'number') throw new Error('bad');
      updateProfile({ ...d, onboarded: true });
    }).catch(() => window.alert('That file is not a Plateline backup.'));
  };

  return (
    <div className="flex h-full flex-col">
      <main className="flex-1 overflow-y-auto px-5 pb-6 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button onClick={onBack} className="-ml-2 flex items-center gap-1 p-2 text-sm text-muted-foreground"><ArrowLeft className="size-4" />Back</button>
        <h1 className="mt-2 text-[2rem] font-bold leading-tight tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Units are kilograms. {sync.user ? 'Saved to your account on your own server.' : 'Data stays on this device.'}</p>

        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="mt-5">
          <TabsList className="grid w-full grid-cols-4">
            {TABS.map(([id, label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
          </TabsList>
        </Tabs>

        <T on={tab === 'training'}><H>Training</H>
        <div className="divide-y border-y">
          <Row label="Workouts per week">
            <div className="flex gap-1.5" role="radiogroup" aria-label="Workouts per week">
              {[2, 3, 4, 5, 6].map((d) => (
                <button key={d} role="radio" aria-checked={profile.days === d} onClick={() => {
                  if (d === profile.days) setNewDays(null);
                  else if (profile.completed.length > 0) setNewDays(d);
                  else updateProfile({ days: d });
                }} className={cn('size-10 rounded-lg border font-semibold tabular-nums', profile.days === d && 'border-foreground bg-foreground text-background')}>{d}</button>
              ))}
            </div>
          </Row>
          {newDays !== null && (
            <div className="flex items-center justify-between gap-3 py-3 text-sm">
              <span>Switch to {newDays} a week? This program week starts over. Logged workouts are kept.</span>
              <span className="flex shrink-0 gap-3">
                <button onClick={() => setNewDays(null)} className="text-muted-foreground underline underline-offset-4">Cancel</button>
                <button onClick={() => { updateProfile({ days: newDays, completed: [], doneOn: {} }); setNewDays(null); }} className="font-semibold underline underline-offset-4">Switch</button>
              </span>
            </div>
          )}
          <Row label="Body weight"><Stepper value={profile.bodyweight} min={30} unit="kg" label="Body weight" onChange={(n) => updateProfile({ bodyweight: n })} /></Row>
          <Row label="Training history">
            <Select value={profile.exp ?? undefined} onValueChange={(v) => updateProfile({ exp: v as Experience })}>
              <SelectTrigger aria-label="Training history"><SelectValue placeholder="Not set" /></SelectTrigger>
              <SelectContent>{EXPERIENCE.map(([id, l]) => <SelectItem key={id} value={id}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </Row>
          <Row label="Equipment" hint={summaryLine(profile.sel)}>
            <Button variant="link" size="sm" onClick={onEditGym}>Edit</Button>
          </Row>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Changing workouts per week or equipment rebuilds this week's program.</p>

        </T><T on={tab === 'training'}><H>Focus</H>
        <div className="divide-y border-y">
          <Row label="Posture focus (kyphosis, shoulders, APT)" hint="Prioritizes upper-back/lower-trap/rotator-cuff pulling, glutes and anti-extension core, and keeps pull >= push."><Switch on={profile.posture} onChange={(v) => updateProfile({ posture: v })} label="Posture focus" /></Row>
          <Row label="Include 5-min warm-up" hint="Starts regular workouts with neck, upper-body, hip and core moves that rotate between training days (1-tap skip anytime)."><Switch on={profile.mobility} onChange={(v) => updateProfile({ mobility: v })} label="Include 5-min warm-up" /></Row>
          <Row label="Monthly posture check reminder" hint="A reminder on the Program screen every 4 weeks, never during a workout."><Switch on={profile.postureWeekly} onChange={(v) => updateProfile({ postureWeekly: v })} label="Monthly posture check reminder" /></Row>
          <Row label="Form cues" hint="One short line under each exercise name."><Switch on={profile.cues} onChange={(v) => updateProfile({ cues: v })} label="Form cues" /></Row>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">This builds the muscles that hold your shoulders back. Studies show exercise can change the curve a little, and stretching alone does not. See a physiotherapist if you have pain or a rigid curve.</p>

        </T><T on={tab === 'workout'}><H>During a workout</H>
        <div className="divide-y border-y">
          <Row label="Rest timer"><Stepper value={st.restSeconds} step={15} min={15} unit="s" label="Rest" onChange={(n) => set({ restSeconds: n })} /></Row>
          <Row label="Alert when rest ends" hint="Beep and vibration where supported"><Switch on={st.alerts} onChange={(v) => set({ alerts: v })} label="Alert when rest ends" /></Row>
        </div>

        </T><T on={tab === 'training'}><H>Weekly volume target</H>
        <div className="divide-y border-y">
          <Row label="At least" hint="Hard sets per muscle per week"><Stepper value={st.targetMin} min={2} unit="sets" label="Minimum" onChange={(n) => set({ targetMin: Math.min(n, st.targetMax) })} /></Row>
          <Row label="No more than"><Stepper value={st.targetMax} min={st.targetMin} unit="sets" label="Maximum" onChange={(n) => set({ targetMax: n })} /></Row>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">A starting convention, not a rule. Change it to what works for you.</p>

        </T><T on={tab === 'workout'}><H>Effort scale</H>
        <div className="divide-y border-y">
          {SCALE.map(([n, t]) => (
            <div key={n} className="flex items-baseline gap-4 py-2.5"><span className="w-12 font-semibold tabular-nums">{n}</span><span className="text-muted-foreground">{t}</span></div>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Effort tells the app how much you had left. It uses that to set your next targets, so be honest rather than tough.</p>

        </T><T on={tab === 'reminders'}>
          <H>Workout reminder</H>
          <div className="divide-y border-y">
            <Row label="Remind me" hint="A notification on the days a workout is planned, with the short version as an option.">
              <Switch on={rem.on && perm === 'granted'} label="Workout reminder" onChange={async (v) => {
                if (!v) return updateProfile({ reminders: { ...rem, on: false } });
                const p = await askPermission();
                setPerm(p);
                updateProfile({ reminders: { ...rem, on: p === 'granted' } });
              }} />
            </Row>
            <Row label="Time">
              <Input type="time" value={rem.time} onChange={(e) => e.target.value && updateProfile({ reminders: { ...rem, time: e.target.value } })} className="w-auto tabular-nums" aria-label="Reminder time" />
            </Row>
            <Row label="Send a test">
              <Button variant="outline" size="sm" disabled={perm !== 'granted'} onClick={() => void notify('Plateline', 'Reminders work on this device.')}>Send</Button>
            </Row>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {perm === 'unsupported' ? 'This browser cannot show notifications.' : perm === 'denied' ? 'Notifications are blocked. Allow them for this app in your phone or browser settings.' : 'Install the app to your home screen first. Reminders are sent by the app itself, so there is no server push: they arrive while the app is running or kept in the background.'}
          </p>
        </T><T on={tab === 'app'}><H>Appearance</H>
        <div className="border-y">
          <Row label="Theme">
            <button onClick={toggle} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">{dark ? <Moon className="size-4" /> : <Sun className="size-4" />}{dark ? 'Dark' : 'Light'}</button>
          </Row>
        </div>

        <H>Data</H>
        <div className="divide-y border-y">
          <Row label="Export" hint="Everything as a JSON file"><Button variant="link" size="sm" onClick={exportData}>Download</Button></Row>
          <Row label="Account" hint={sync.user ? `${sync.user} · ${sync.status}` : 'Not signed in. Data is only on this device.'}>
            {sync.user ? <Button variant="link" size="sm" onClick={sync.signOut}>Sign out</Button> : <Button variant="link" size="sm" onClick={sync.openLogin}>Sign in</Button>}
          </Row>
          {sync.user && (
            <Row label="Passkey" hint={pk ?? (sync.passkeySupported ? 'Sign in with your fingerprint or screen lock' : 'Needs the https address')}>
              {sync.passkeySupported && <Button variant="link" size="sm" onClick={() => void sync.addPasskey().then(setPk)}>Add</Button>}
            </Row>
          )}
          <Row label="Import" hint="Restore from a downloaded backup"><label className="cursor-pointer py-2 pl-3 text-sm underline underline-offset-4">Choose file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { importData(e.target.files?.[0]); e.target.value = ''; }} /></label></Row>
          <Row label="Version" hint={__BUILD__}>
            {(() => {
              const r = releaseTag(__BUILD__);
              return (
                <button
                  type="button"
                  onClick={() => void forceRefresh()}
                  disabled={refreshing}
                  aria-label="Refresh app"
                  title="Tap to refresh app and check for updates"
                  className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-opacity active:opacity-70', r.cls)}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {r.name}
                  <RefreshCw className={cn('ml-0.5 size-3 opacity-75', refreshing && 'animate-spin')} />
                </button>
              );
            })()}
          </Row>
          <Row label="Reset" hint={confirm ? 'Deletes your program, history and settings.' : 'Start again from the beginning'}>
            {confirm ? (
              <span className="flex gap-4 text-sm"><button className="py-2 font-semibold underline underline-offset-4" onClick={() => { resetProfile(); setConfirm(false); }}>Delete all</button><button className="py-2 text-muted-foreground" onClick={() => setConfirm(false)}>Cancel</button></span>
            ) : <Button variant="link" size="sm" onClick={() => setConfirm(true)}>Reset</Button>}
          </Row>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Plateline prototype. Strength estimates are the app's own model, not a published formula.</p>
        <p className="mt-2 text-xs text-muted-foreground">
          3D figure: <a className="underline" href="./models/ATTRIBUTION.md" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Muscles from Écorché, BodyParts3D (© DBCLS) and Z-Anatomy (Gauthier Kervyn), on a MakeHuman body.
        </p>
      </T>
      </main>
    </div>
  );
}
