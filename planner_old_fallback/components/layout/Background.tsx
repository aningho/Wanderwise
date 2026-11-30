export function Background() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-[#BFD8FF]/60 blur-3xl" />
      <div className="absolute right-[-6rem] top-10 h-80 w-80 rounded-full bg-[#D9CCFF]/55 blur-3xl" />
      <div className="absolute left-1/3 top-[38rem] h-72 w-[34rem] rounded-full bg-white/45 blur-3xl" />

      <div className="absolute left-[8%] top-[11%] h-16 w-48 rounded-full bg-white/60 blur-2xl animate-drift" />
      <div className="absolute right-[12%] top-[22%] h-20 w-64 rounded-full bg-[#E9E4FF]/70 blur-3xl animate-drift [animation-delay:2s]" />
      <div className="absolute left-[42%] top-[8%] h-12 w-32 rounded-full bg-[#DCEBFF]/80 blur-2xl animate-drift [animation-delay:4s]" />
    </div>
  );
}
