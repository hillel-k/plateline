import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { ComponentProps } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { hasPose } from '@/components/poseData';
export { hasPose };

// three.js (~600 kB) is only needed once a 3D pose is actually shown, so keep it out of the first-load bundle.
const PoseImpl = lazy(() => import('@/components/Pose').then((m) => ({ default: m.Pose })));
const StageImpl = lazy(() => import('@/components/Pose').then((m) => ({ default: m.ExerciseAnimationStage })));

const Placeholder = ({ text }: { text?: string }) =>
  text ? (
    <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-muted/40 text-xs text-muted-foreground">{text}</div>
  ) : (
    <Skeleton className="aspect-square w-full rounded-xl" />
  );

/** If the 3D chunk can't load (offline before it was ever cached), show a note instead of crashing the screen. */
class ChunkBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Placeholder text="3D view unavailable offline" /> : this.props.children; }
}



export function Pose(props: ComponentProps<typeof PoseImpl>) {
  return <ChunkBoundary><Suspense fallback={<Placeholder />}><PoseImpl {...props} /></Suspense></ChunkBoundary>;
}
export function ExerciseAnimationStage(props: ComponentProps<typeof StageImpl>) {
  return <ChunkBoundary><Suspense fallback={<Placeholder />}><StageImpl {...props} /></Suspense></ChunkBoundary>;
}
