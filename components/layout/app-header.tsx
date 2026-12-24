export function AppHeader({ familyName, userName, logout }: { familyName: string; userName: string; logout: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 px-5 py-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-slate-950">{familyName}</h1>
          <p className="truncate text-xs text-slate-500">Angemeldet als {userName}</p>
        </div>
        {logout}
      </div>
    </header>
  );
}
