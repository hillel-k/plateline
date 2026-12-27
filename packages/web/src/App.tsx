import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChartNoAxesColumn, Dumbbell } from 'lucide-react';
import { StretchIcon } from '@/components/StretchIcon';
import { Program } from '@/components/Program';
import { Exercises } from '@/components/Exercises';
import { Progress } from '@/components/Progress';
import { Settings } from '@/components/Settings';
import { Workout } from '@/components/Workout';
import { Mobility } from '@/components/Mobility';
import { FasciaPage } from '@/components/FasciaPage';
import { buildDailyStretch, buildRibFlare, buildRoll, buildCustom, mobilityMinutes } from '@plateline/engine';
// the posture check pulls in the pose model loader: keep it out of the first-load bundle
const PostureCheck = lazy(() => import('@/components/PostureCheck').then((m) => ({ default: m.PostureCheck })));
import { PosturePage } from '@/components/PosturePage';
import { Skeleton } from '@/components/ui/skeleton';
import { Login } from '@/components/Login';
import { useSync } from '@/lib/sync';
import { Onboarding } from '@/components/Onboarding';
import { addDays } from '@/lib/dates';
import { useToday } from '@/lib/useToday';
import { currentRound } from '@/lib/round';
import { haptic } from '@/lib/haptics';
import { useReminders } from '@/lib/reminders';
import { buildPlan } from '@/lib/plan';
import { daysSincePostureCheck, POSTURE_INTERVAL_DAYS, updateProfile, useProfile } from '@/lib/profile';
import { clearActiveWorkout, loadText, type Run } from '@/lib/useWorkout';
import type { SwapApi } from '@/lib/swap';
import { cn } from '@/lib/utils';

type View = 'gym' | 'program' | 'exercises' | 'progress' | 'settings' | 'workout' | 'posture' | 'posture-page' | 'stretch' | 'ribs' | 'fascia' | 'roll' | 'custom';

const ACTIVE_KEY = 'plateline.activeWorkout.v1';
function loadActiveWorkout(): { current: string; short: boolean; startedAt: number } | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && typeof d.current === 'string') return { current: d.current, short: !!d.short, startedAt: Number(d.startedAt) || Date.now() };
  } catch { /* ignore */ }
  return null;
}
function saveActiveWorkout(v: { current: string; short: boolean; startedAt: number } | null) {
  try {
    if (v) localStorage.setItem(ACTIVE_KEY, JSON.stringify(v));
    else localStorage.removeItem(ACTIVE_KEY);
  } catch { /* ignore */ }
}

function TabBar({ view, go }: { view: View; go: (v: View) => void }) {
  const tabs: [View, string, typeof Dumbbell][] = [
    ['program', 'Train', Dumbbell],
    ['fascia', 'Stretch', StretchIcon],
    ['progress', 'Progress', ChartNoAxesColumn],
    ['exercises', 'Exercises', BookOpen],
  ];
  return (
    <nav className="relative z-10 grid shrink-0 grid-cols-4 border-t bg-background pb-[max(0.25rem,env(safe-area-inset-bottom))] text-center text-sm">
      {tabs.map(([v, label, Icon]) => (
        <button key={v} onClick={() => { haptic(10); go(v); }} aria-current={view === v ? 'page' : undefined} className={cn('flex flex-col items-center gap-1 py-2.5 text-xs transition-colors', view === v ? 'font-semibold' : 'text-muted-foreground')}>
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
  const todayIso = useToday();
  const plan = useMemo(() => buildPlan(profile, todayIso), [profile, todayIso]);
  const initialActive = useMemo(() => {
    const a = loadActiveWorkout();
    return a && plan.workouts.some((w) => w.id === a.current) ? a : null;
  }, []);
  const [view, setView] = useState<View>(() => (initialActive ? 'workout' : 'program'));
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  // posture opens from Train or Progress and goes back to where it came from
  const [postureFrom, setPostureFrom] = useState<'program' | 'progress'>('program');
  const openPosture = (from: 'program' | 'progress') => { setPostureFrom(from); setView('posture-page'); };
  const startedAt = useRef(initialActive?.startedAt ?? 0);
  const [current, setCurrent] = useState<string | null>(() => initialActive?.current ?? null);
  const [short, setShort] = useState(() => initialActive?.short ?? false);
  useReminders(profile, plan);

  const ribSteps = useMemo(buildRibFlare, []);
  // the daily stretch and rib flare open from Train or from Stretch & fascia, and go back there
  const [routineFrom, setRoutineFrom] = useState<'program' | 'fascia'>('program');
  const rollSteps = useMemo(buildRoll, []);
  const [routineId, setRoutineId] = useState('');
  const customRoutine = profile.routines.find((r) => r.id === routineId);
  const customSteps = useMemo(() => (customRoutine ? buildCustom(customRoutine) : []), [customRoutine]);

  // daily stretch: same set all day, reshuffled on request
  const [shuffle, setShuffle] = useState(0);
  const stretchSteps = useMemo(
    () => buildDailyStretch(Number(todayIso.replace(/-/g, '')) * 31 + shuffle, 5),
    [todayIso, shuffle],
  );
  const stretchDone = profile.stretchDays.includes(todayIso);
  const stretchStreak = useMemo(() => {
    const days = new Set(profile.stretchDays);
    let d = days.has(todayIso) ? todayIso : addDays(todayIso, -1);
    let n = 0;
    while (days.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }, [profile.stretchDays, todayIso]);
  const AREA = { apt: 'Hips', rounded: 'Shoulders', neck: 'Neck' } as const;
  const stretchCard = {
    minutes: Math.max(1, Math.round(stretchSteps.reduce((n, s) => n + s.seconds, 0) / 60)),
    moves: [...new Set(stretchSteps.map((s) => AREA[s.item.targets[0]!]))],
    doneToday: stretchDone,
    streak: stretchStreak,
    onStart: () => { setRoutineFrom('program'); setView('stretch'); },
    onShuffle: () => { haptic(10); setShuffle((n) => n + 1); },
  };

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
    nextOf: plan.nextOf,
  }), [plan]);

  const savedSession = useRef(false);
  const saveProgress = (runs: Run[] | null) => {
    if (savedSession.current) return;
    const done = runs ? runs.filter((r) => r.logged.length > 0) : [];
    if (runs && current && done.length > 0) {
      savedSession.current = true;
      const day = todayIso;
      updateProfile((saved) => {
        const p = currentRound(saved, plan.workouts.map((w) => w.id), day);
        return {
          week: p.week,
          completed: [...p.completed, current],
          doneOn: { ...p.doneOn, [current]: day },
          history: { ...p.history, ...Object.fromEntries(done.map((r) => [r.def.id, [...(p.history[r.def.id] ?? []), { d: day, s: r.logged.map((l) => ({ r: l.reps, l: loadText(r.def.kind, l.label, l.ext), e: 10 - l.rir })) }].slice(-40)])) },
          states: { ...p.states, ...Object.fromEntries(done.map((r) => [r.def.id, r.st])) },
          strength: {
            ...p.strength,
            ...Object.fromEntries(done.filter((r) => r.def.trackLoad !== false).map((r) => [r.def.id, [...(p.strength[r.def.id] ?? []), r.st.e]])),
          },
          recent: [{ date: day, name: plan.workouts.find((w) => w.id === current)?.name ?? 'Workout', sets: done.reduce((n, r) => n + r.logged.length, 0), minutes: Math.max(1, Math.round((Date.now() - startedAt.current) / 60000)) }, ...p.recent].slice(0, 60),
        };
      });
    }
  };

  const finish = (runs: Run[] | null) => {
    saveProgress(runs);
    saveActiveWorkout(null);
    clearActiveWorkout();
    setCurrent(null);
    setView('program');
  };

  // Android back-button / edge-swipe navigation for sub-views & detail pages
  const isPushed = profile.onboarded && !sync.gate && (
    view === 'gym' || view === 'workout' || view === 'posture' || view === 'stretch' || view === 'ribs' || view === 'roll' || view === 'custom' || view === 'settings' || view === 'posture-page' ||
    (view === 'exercises' && selectedExercise !== null)
  );
  const pushedRef = useRef(false);
  const workoutBack = useRef<(() => boolean) | null>(null);
  const fromPopRef = useRef(false);
  useEffect(() => {
    if (isPushed && !pushedRef.current) {
      window.history.pushState({ platelineSub: true }, '');
      pushedRef.current = true;
    } else if (!isPushed && pushedRef.current) {
      pushedRef.current = false;
      if (!fromPopRef.current && window.history.state?.platelineSub) {
        window.history.back();
      }
    }
    fromPopRef.current = false;
  }, [isPushed]);

  useEffect(() => {
    const onPop = () => {
      if (!pushedRef.current) return;
      fromPopRef.current = true;
      pushedRef.current = false;
      if (view === 'exercises' && selectedExercise !== null) setSelectedExercise(null);
      else if (view === 'posture') {
        setView('posture-page');
        window.history.pushState({ platelineSub: true }, ''); // the posture page is itself one step in
        pushedRef.current = true;
        fromPopRef.current = false;
      }
      else if (view === 'posture-page') setView(postureFrom);
      else if (view === 'roll' || view === 'custom' || ((view === 'stretch' || view === 'ribs') && routineFrom === 'fascia')) {
        setView('fascia');
      }
      else if (view === 'stretch' || view === 'ribs') setView('program');
      else if (view === 'workout') {
        if (workoutBack.current?.()) { // still training: stay, and catch the next back press too
          window.history.pushState({ platelineSub: true }, '');
          pushedRef.current = true;
          fromPopRef.current = false;
        } else if (!workoutBack.current) finish(null); // warm-up: nothing logged yet
      }
      else if (view === 'gym') { setView('settings'); window.history.pushState({ platelineSub: true }, ''); pushedRef.current = true; fromPopRef.current = false; }
      else setView('program');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });

  const activeWorkoutDef = view === 'workout' && current ? plan.workouts.find((x) => x.id === current) : undefined;
  const effectiveView: View = view === 'workout' && !activeWorkoutDef ? 'program' : view;
  const showTabs = profile.onboarded && !sync.gate && (effectiveView === 'program' || effectiveView === 'exercises' || effectiveView === 'progress' || effectiveView === 'fascia');
  const goTab = (v: View) => {
    if (v === 'exercises') setSelectedExercise(null);
    setView(v);
  };

  const openRoutine = (v: 'stretch' | 'ribs') => { setRoutineFrom('fascia'); setView(v); };

  if (sync.gate) {
    return (
      <div className="mx-auto flex h-full max-w-[430px] flex-col overflow-hidden bg-background md:border-x">
        <div className="animate-view flex min-h-0 flex-1 flex-col overflow-hidden"><Login sync={sync} /></div>
      </div>
    );
  }
  if (!profile.onboarded) {
    return (
      <div className="mx-auto flex h-full max-w-[430px] flex-col overflow-hidden bg-background md:border-x">
        <div className="animate-view flex min-h-0 flex-1 flex-col overflow-hidden">
          <Onboarding key="onb" mode="onboarding" profile={profile} onDone={() => updateProfile({ onboarded: true })} />
        </div>
      </div>
    );
  }

  let subView: React.ReactNode = null;
  if (effectiveView === 'gym') subView = <Onboarding key="gym" mode="edit" profile={profile} onDone={() => setView('settings')} />;
  else if (effectiveView === 'settings') subView = <Settings profile={profile} onBack={() => setView('program')} onEditGym={() => setView('gym')} sync={sync} />;
  else if (effectiveView === 'posture-page') subView = <PosturePage profile={profile} onBack={() => setView(postureFrom)} onNewCheck={() => setView('posture')} />;
  else if (effectiveView === 'workout' && activeWorkoutDef && current) {
    const sessionKey = current + (short ? '-short' : '');
    subView = <Workout key={sessionKey} sessionKey={sessionKey} name={short ? `${activeWorkoutDef.name} (short)` : activeWorkoutDef.name} defs={plan.exercisesFor(current, short)} warmUp={profile.mobility && !short} onSave={saveProgress} onExit={finish} swap={swap} startedAt={startedAt.current} backRef={workoutBack} />;
  } else if (effectiveView === 'stretch') {
    subView = (
      <Mobility
        key={`stretch-${shuffle}`}
        steps={stretchSteps}
        label="Daily stretch"
        finishScreen
        finishLabel="Done"
        onFinish={() => {
          updateProfile((p) => ({ stretchDays: p.stretchDays.includes(todayIso) ? p.stretchDays : [...p.stretchDays, todayIso].slice(-60) }));
          setView(routineFrom);
        }}
        onExit={() => setView(routineFrom)}
      />
    );
  } else if (effectiveView === 'ribs') {
    subView = <Mobility steps={ribSteps} label="Rib flare" finishScreen finishLabel="Done" onFinish={() => setView(routineFrom)} onExit={() => setView(routineFrom)} />;
  } else if (effectiveView === 'roll') {
    subView = <Mobility steps={rollSteps} label="Rolling" finishScreen finishLabel="Done" onFinish={() => setView('fascia')} onExit={() => setView('fascia')} />;
  } else if (effectiveView === 'custom' && customSteps.length) {
    subView = <Mobility steps={customSteps} label="Routine" finishScreen finishLabel="Done" onFinish={() => setView('fascia')} onExit={() => setView('fascia')} />;
  } else if (effectiveView === 'posture') subView = <Suspense fallback={<div className="p-5"><Skeleton className="h-8 w-1/2" /><Skeleton className="mt-4 h-40" /></div>}><PostureCheck onExit={() => setView('posture-page')} /></Suspense>;

  return (
    <div className="mx-auto flex h-full max-w-[430px] flex-col overflow-hidden bg-background md:border-x">
      {subView ? (
        <div key={effectiveView} className="animate-view flex min-h-0 flex-1 flex-col overflow-hidden">{subView}</div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', effectiveView !== 'program' && 'hidden')}>
            <Program
              plan={plan} profile={profile} days={profile.days}
              onStart={(id, s) => {
                const t = Date.now();
                savedSession.current = false;
                startedAt.current = t;
                setShort(!!s);
                setCurrent(id);
                saveActiveWorkout({ current: id, short: !!s, startedAt: t });
                setView('workout');
              }}
              onProgress={() => setView('progress')}
              onPosture={() => openPosture('program')}
              onSettings={() => setView('settings')}
              swap={swap}
              sync={sync}
              stretch={stretchCard}
              onRibFlare={() => { setRoutineFrom('program'); setView('ribs'); }}
              posture={profile.postureWeekly ? { due: (() => { const d = daysSincePostureCheck(profile); return d === null || d >= POSTURE_INTERVAL_DAYS; })(), days: daysSincePostureCheck(profile), onStart: () => openPosture('program') } : undefined}
            />
          </div>
          <div className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', effectiveView !== 'exercises' && 'hidden')}>
            <Exercises profile={profile} selectedId={selectedExercise} onSelect={setSelectedExercise} />
          </div>
          <div className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', effectiveView !== 'progress' && 'hidden')}>
            <Progress plan={plan} profile={profile} onPosture={() => openPosture('progress')} />
          </div>
          {/* mounted only while shown, so an open 3D guide doesn't keep running behind another tab */}
          {effectiveView === 'fascia' && (
            <FasciaPage stretch={stretchCard} rollMinutes={mobilityMinutes(rollSteps)} onStretch={() => openRoutine('stretch')} onRoll={() => setView('roll')} onRibFlare={() => openRoutine('ribs')} routines={profile.routines} onRoutine={(id) => { setRoutineId(id); setView('custom'); }} />
          )}
        </div>
      )}
      {showTabs && <TabBar view={effectiveView} go={goTab} />}
    </div>
  );
}
