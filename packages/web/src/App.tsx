import { useMemo, useRef, useState } from 'react';
import { BookOpen, ChartNoAxesColumn, Dumbbell, Settings as SettingsIcon } from 'lucide-react';
import { Program } from '@/components/Program';
import { Exercises } from '@/components/Exercises';
import { Progress } from '@/components/Progress';
import { Settings } from '@/components/Settings';
import { Workout } from '@/components/Workout';
import { PostureCheck } from '@/components/PostureCheck';
import { Mobility } from '@/components/Mobility';
import { Login } from '@/components/Login';
import { useSync } from '@/lib/sync';
import { Onboarding } from '@/components/Onboarding';
import { isoDate } from '@/lib/dates';
import { useReminders } from '@/lib/reminders';
import { buildPlan } from '@/lib/plan';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, useProfile } from '@/lib/profile';
import { loadText, type Run } from '@/lib/useWorkout';
import type { SwapApi } from '@/lib/swap';
import { cn } from '@/lib/utils';

type View = 'gym' | 'program' | 'exercises' | 'progress' | 'settings' | 'workout' | 'mobility' | 'posture';

function TabBar({ view, go }: { view: View; go: (v: View) => void }) {
  const tabs: [View, string, typeof Dumbbell][] = [['program', 'Program', Dumbbell], ['exercises', 'Exercises', BookOpen], ['progress', 'Progress', ChartNoAxesColumn], ['settings', 'Settings', SettingsIcon]];
  return (
    <nav className="relative z-10 grid shrink-0 grid-cols-4 border-t bg-background pb-[max(0.25rem,env(safe-area-inset-bottom))] text-center text-sm">
      {tabs.map(([v, label, Icon]) => (
        <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined} className={cn('flex flex-col items-center gap-1 py-2.5 text-xs transition-colors', view === v ? 'font-semibold' : 'text-muted-foreground')}>
          <Icon className={cn('size-5 transition-transform', view === v && 'scale-110')} strokeWidth={view === v ? 2.25 : 1.75} />
          {label}
        </button>
      ))}
    </nav>
  );
}

export default function App() {
  const profile = useProfile();
  const sync = useSync();
  const [view, setView] = useState<View>('program');
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const startedAt = useRef(0);
  const [current, setCurrent] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const plan = useMemo(() => buildPlan(profile), [profile]);
  useReminders(profile, plan);

  const swap: SwapApi = useMemo(() => ({
    detail: plan.detailOf,
    alternatives: plan.alternativesFor,
    original: plan.originalOf,
    make: plan.swapDef,
    always: (oldId, newId) => updateProfile((p) => {
      // keep one hop: if oldId is itself a replacement, point its original at the new choice
      const from = Object.keys(p.swaps).find((k) => p.swaps[k] === oldId) ?? oldId;
      const swaps = { ...p.swaps };
      if (from === newId) delete swaps[from]; else swaps[from] = newId;
      return { swaps };
    }),
    restore: (originalId) => updateProfile((p) => { const swaps = { ...p.swaps }; delete swaps[originalId]; return { swaps }; }),
  }), [plan]);

  const finish = (runs: Run[] | null) => {
    const done = runs ? runs.filter((r) => r.logged.length > 0) : [];
    if (runs && current && done.length > 0) {
      updateProfile((p) => ({
        completed: [...p.completed, current],
        doneOn: { ...p.doneOn, [current]: isoDate() },
        history: { ...p.history, ...Object.fromEntries(done.map((r) => [r.def.id, [...(p.history[r.def.id] ?? []), { d: isoDate(), s: r.logged.map((l) => ({ r: l.reps, l: loadText(r.def.kind, l.label, l.ext), e: 10 - l.rir })) }].slice(-40)])) },
        weekStart: p.weekStart ?? isoDate(),
        states: { ...p.states, ...Object.fromEntries(done.map((r) => [r.def.id, r.st])) },
        strength: { ...p.strength, ...Object.fromEntries(done.map((r) => [r.def.id, [...(p.strength[r.def.id] ?? []), r.st.e]])) },
        recent: [{ name: plan.workouts.find((w) => w.id === current)?.name ?? 'Workout', sets: done.reduce((n, r) => n + r.logged.length, 0), minutes: Math.max(1, Math.round((Date.now() - startedAt.current) / 60000)) }, ...p.recent].slice(0, 10),
      }));
    }
    setCurrent(null);
    setView('program');
  };

  let body: React.ReactNode;
  if (sync.gate) body = <Login sync={sync} />;
  else if (!profile.onboarded) body = <Onboarding key="onb" mode="onboarding" profile={profile} onDone={() => updateProfile({ onboarded: true })} />;
  else if (view === 'gym') body = <Onboarding key="gym" mode="edit" profile={profile} onDone={() => setView('program')} />;
  else if (view === 'workout' && current) {
    const w = plan.workouts.find((x) => x.id === current)!;
    body = <Workout key={current + (short ? '-short' : '')} name={short ? `${w.name} (short)` : w.name} defs={plan.exercisesFor(current, short)} onExit={finish} swap={swap} />;
  } else if (view === 'mobility') body = <Mobility onExit={() => setView('program')} />;
  else if (view === 'posture') body = <PostureCheck onExit={() => setView('progress')} />;
  else if (view === 'exercises') body = <Exercises profile={profile} selectedId={selectedExercise} onSelect={setSelectedExercise} />;
  else if (view === 'progress') body = <Progress plan={plan} profile={profile} onPosture={() => setView('posture')} />;
  else if (view === 'settings') body = <Settings profile={profile} onEditGym={() => setView('gym')} sync={sync} />;
  else body = (
    <Program
      plan={plan} days={profile.days}
      onStart={(id, s) => { startedAt.current = Date.now(); setShort(!!s); setCurrent(id); setView('workout'); }}
      onNextWeek={() => updateProfile((p) => ({ completed: [], doneOn: {}, weekStart: isoDate(), week: p.week + 1 }))}
      onProgress={() => setView('progress')}
      onMobility={profile.mobility ? () => setView('mobility') : undefined}
      swap={swap}
      posture={profile.postureWeekly ? { due: (() => { const d = daysSincePostureCheck(profile); return d === null || d >= POSTURE_INTERVAL_DAYS; })(), days: daysSincePostureCheck(profile), onStart: () => setView('posture') } : undefined}
    />
  );

  const showTabs = profile.onboarded && !sync.gate && (view === 'program' || view === 'exercises' || view === 'progress' || view === 'settings');
  const goTab = (v: View) => {
    if (v === 'exercises') setSelectedExercise(null);
    setView(v);
  };
  return (
    <div className="mx-auto flex h-full max-w-[430px] flex-col overflow-hidden bg-background md:border-x">
      <div key={profile.onboarded ? view : 'onb'} className="animate-view flex min-h-0 flex-1 flex-col overflow-hidden">{body}</div>
      {showTabs && <TabBar view={view} go={goTab} />}
    </div>
  );
}
