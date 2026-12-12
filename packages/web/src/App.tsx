import { Workout } from '@/components/Workout';

export default function App() {
  return (
    <div className="mx-auto min-h-dvh max-w-[430px] border-x bg-background shadow-xl">
      <div className="bg-warning/15 px-3 py-1 text-center text-[11px] text-warning-foreground dark:text-warning">Prototype · uses the real engine · nothing is saved</div>
      <Workout />
    </div>
  );
}
