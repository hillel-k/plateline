import { useState } from 'react';
import { Program } from '@/components/Program';
import { Progress } from '@/components/Progress';
import { Workout } from '@/components/Workout';
import { cn } from '@/lib/utils';

type View = 'program' | 'progress' | 'workout';

function TabBar({ view, go }: { view: View; go: (v: View) => void }) {
  const tabs: [View, string][] = [['program', 'Program'], ['progress', 'Progress']];
  return (
    <nav className="grid shrink-0 grid-cols-2 border-t bg-background pb-[max(0.25rem,env(safe-area-inset-bottom))] text-center text-sm">
      {tabs.map(([v, label]) => (
        <button key={v} onClick={() => go(v)} aria-current={view === v ? 'page' : undefined} className={cn('py-3', view === v ? 'font-semibold' : 'text-muted-foreground')}>
          <div className={cn('mx-auto mb-1.5 h-0.5 w-8 rounded-full', view === v ? 'bg-foreground' : 'bg-transparent')} />
          {label}
        </button>
      ))}
    </nav>
  );
}

export default function App() {
  const [view, setView] = useState<View>('program');
  return (
    <div className="mx-auto flex h-dvh max-w-[430px] flex-col bg-background md:border-x">
      <div className="min-h-0 flex-1">
        {view === 'workout' ? <Workout onExit={() => setView('program')} /> : view === 'program' ? <Program onStart={() => setView('workout')} /> : <Progress />}
      </div>
      {view !== 'workout' && <TabBar view={view} go={setView} />}
    </div>
  );
}
