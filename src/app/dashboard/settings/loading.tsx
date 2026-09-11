export default function Loading() {
  return (
    <div className="animate-pulse space-y-4 p-1">
      <div className="h-8 w-48 rounded-full bg-mist" />
      <div className="h-4 w-72 max-w-full rounded-full bg-mist" />
      <div className="mt-6 space-y-3">
        <div className="h-28 rounded-[1.35rem] bg-mist" />
        <div className="h-28 rounded-[1.35rem] bg-mist" />
        <div className="h-28 rounded-[1.35rem] bg-mist" />
      </div>
    </div>
  );
}
