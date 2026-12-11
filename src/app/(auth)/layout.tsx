import { Layers } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-slate-900 p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-2 text-lg font-semibold">
          <Layers className="text-brand-500" /> ClientOS
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Clients, projects, tasks and invoices in one calm place.</h2>
          <p className="mt-4 text-slate-300">Your team works in the admin panel. Your clients follow their projects, approve deliveries, pay invoices and open tickets in their own portal.</p>
        </div>
        <p className="relative text-xs text-slate-400">© {new Date().getFullYear()} ClientOS</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
