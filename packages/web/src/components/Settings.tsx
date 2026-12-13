import { useState } from 'react';
import { askPermission, notify, remindersSupported } from '@/lib/reminders';
import { Moon, Sun } from 'lucide-react';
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

export function Settings({ profile, onEditGym, sync }: { profile: Profile; onEditGym: () => void; sync: SyncApi }) {
  const [dark, toggle] = useTheme();
  const [confirm, setConfirm] = useState(false);
  const [pk, setPk] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('training');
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
        <h1 className="mt-8 text-[2rem] font-bold leading-tight tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Units are kilograms. {sync.user ? 'Saved to your account on your own server.' : 'Data stays on this device.'}</p>

        <div role="tablist" className="mt-5 grid grid-cols-4 rounded-lg border p-1 text-sm">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('rounded-md py-2 transition-colors', tab === id ? 'bg-foreground font-semibold text-background' : 'text-muted-foreground')}>{label}</button>
          ))}
        </div>

        <T on={tab === 'training'}><H>Training</H>
        <div className="divide-y border-y">
          <Row label="Workouts per week">
            <div className="flex gap-1.5" role="radiogroup" aria-label="Workouts per week">
              {[2, 3, 4, 5, 6].map((d) => (
                <button key={d} role="radio" aria-checked={profile.days === d} onClick={() => updateProfile({ days: d, completed: [] })} className={cn('size-10 rounded-lg border font-semibold tabular-nums', profile.days === d && 'border-foreground bg-foreground text-background')}>{d}</button>
              ))}
            </div>
          </Row>
          <Row label="Body weight"><Stepper value={profile.bodyweight} min={30} unit="kg" label="Body weight" onChange={(n) => updateProfile({ bodyweight: n })} /></Row>
          <Row label="Training history">
            <select value={profile.exp ?? ''} onChange={(e) => updateProfile({ exp: e.target.value as Experience })} className="rounded-lg border bg-background px-3 py-2 text-base" aria-label="Training history">
              <option value="" disabled>Not set</option>
              {EXPERIENCE.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select>
          </Row>
          <Row label="Equipment" hint={summaryLine(profile.sel)}>
            <button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={onEditGym}>Edit</button>
          </Row>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Changing workouts per week or equipment rebuilds this week's program.</p>

        </T><T on={tab === 'training'}><H>Focus</H>
        <div className="divide-y border-y">
          <Row label="Rounded shoulders focus" hint="Adds work for the mid back, shoulder blades and rear shoulders, and plans more pulling than pushing."><Switch on={profile.posture} onChange={(v) => updateProfile({ posture: v })} label="Rounded shoulders focus" /></Row>
          <Row label="Mobility routine" hint="Optional, about 5 minutes: chest, neck and upper back."><Switch on={profile.mobility} onChange={(v) => updateProfile({ mobility: v })} label="Mobility routine" /></Row>
          <Row label="Weekly posture check" hint="A reminder on the Program screen once a week, never during a workout."><Switch on={profile.postureWeekly} onChange={(v) => updateProfile({ postureWeekly: v })} label="Weekly posture check" /></Row>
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
              <input type="time" value={rem.time} onChange={(e) => e.target.value && updateProfile({ reminders: { ...rem, time: e.target.value } })} className="rounded-lg border bg-background px-3 py-2 text-base tabular-nums" aria-label="Reminder time" />
            </Row>
            <Row label="Send a test">
              <button disabled={perm !== 'granted'} onClick={() => void notify('Plateline', 'Reminders work on this device.')} className="py-2 pl-3 text-sm underline underline-offset-4 disabled:opacity-40">Send</button>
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
          <Row label="Export" hint="Everything as a JSON file"><button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={exportData}>Download</button></Row>
          <Row label="Account" hint={sync.user ? `${sync.user} · ${sync.status}` : 'Not signed in. Data is only on this device.'}>
            {sync.user ? <button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={sync.signOut}>Sign out</button> : <button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={sync.openLogin}>Sign in</button>}
          </Row>
          {sync.user && (
            <Row label="Passkey" hint={pk ?? (sync.passkeySupported ? 'Sign in with your fingerprint or screen lock' : 'Needs the https address')}>
              {sync.passkeySupported && <button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={() => void sync.addPasskey().then(setPk)}>Add</button>}
            </Row>
          )}
          <Row label="Import" hint="Restore from a downloaded backup"><label className="cursor-pointer py-2 pl-3 text-sm underline underline-offset-4">Choose file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { importData(e.target.files?.[0]); e.target.value = ''; }} /></label></Row>
          <Row label="Version" hint="Compare with the latest build on GitHub"><span className="py-2 pl-3 text-sm tabular-nums text-muted-foreground">{__BUILD__}</span></Row>
          <Row label="Reset" hint={confirm ? 'Deletes your program, history and settings.' : 'Start again from the beginning'}>
            {confirm ? (
              <span className="flex gap-4 text-sm"><button className="py-2 font-semibold underline underline-offset-4" onClick={() => { resetProfile(); setConfirm(false); }}>Delete all</button><button className="py-2 text-muted-foreground" onClick={() => setConfirm(false)}>Cancel</button></span>
            ) : <button className="py-2 pl-3 text-sm underline underline-offset-4" onClick={() => setConfirm(true)}>Reset</button>}
          </Row>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Plateline prototype. Strength estimates are the app's own model, not a published formula.</p>
      </T>
      </main>
    </div>
  );
}
