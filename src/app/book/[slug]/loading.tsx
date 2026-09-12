export default function BookLoading() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-lg px-4 pb-24 pt-[calc(4.5rem+env(safe-area-inset-top))]">
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-40 rounded-full bg-mist" />
        <div className="h-12 w-3/4 rounded-2xl bg-mist" />
        <div className="h-4 w-full rounded-full bg-mist" />
        <div className="h-4 w-5/6 rounded-full bg-mist" />
        <div className="mt-8 space-y-3">
          <div className="h-24 rounded-[1.5rem] bg-mist" />
          <div className="h-24 rounded-[1.5rem] bg-mist" />
          <div className="h-24 rounded-[1.5rem] bg-mist" />
        </div>
      </div>
    </main>
  );
}
