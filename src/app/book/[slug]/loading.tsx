export default function BookLoading() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-5xl px-4 pb-24 pt-[calc(4.5rem+env(safe-area-inset-top))] sm:px-6">
      <div className="animate-pulse space-y-6">
        <div className="flex flex-col items-center gap-4 lg:flex-row lg:items-end">
          <div className="h-28 w-28 rounded-[1.75rem] bg-mist sm:h-32 sm:w-32" />
          <div className="w-full max-w-md space-y-3 lg:max-w-lg">
            <div className="mx-auto h-3 w-28 rounded-full bg-mist lg:mx-0" />
            <div className="mx-auto h-10 w-3/4 rounded-2xl bg-mist lg:mx-0" />
            <div className="mx-auto h-4 w-full rounded-full bg-mist lg:mx-0" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-3">
            <div className="h-10 rounded-xl bg-mist" />
            <div className="h-32 rounded-2xl bg-mist" />
          </div>
          <div className="h-80 rounded-[1.75rem] bg-mist" />
        </div>
      </div>
    </main>
  );
}
