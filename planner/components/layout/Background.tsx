export function Background() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-white/45 blur-3xl dark:bg-sky-400/5" />
      <div className="absolute right-[-6rem] top-10 h-80 w-80 rounded-full bg-violet-200/50 blur-3xl dark:bg-violet-500/10" />
      <div className="absolute left-1/3 top-[38rem] h-72 w-[34rem] rounded-full bg-cyan-100/40 blur-3xl dark:bg-cyan-500/5" />

      <div className="absolute left-[8%] top-[11%] h-16 w-48 rounded-full bg-white/50 blur-2xl animate-drift dark:bg-white/5" />
      <div className="absolute right-[12%] top-[22%] h-20 w-64 rounded-full bg-white/35 blur-3xl animate-drift [animation-delay:2s] dark:bg-white/5" />
      <div className="absolute left-[42%] top-[8%] h-12 w-32 rounded-full bg-white/40 blur-2xl animate-drift [animation-delay:4s] dark:bg-white/5" />
    </div>
  );
}
