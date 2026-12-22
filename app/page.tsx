import Link from "next/link";
import { getWeekStartDate } from "@/lib/time";

const demoLinks = [
  { href: "/sign-in", label: "1. Sign In", route: "/sign-in" },
  { href: "/w/acme/timer", label: "2. Today / Live Timer", route: "/w/acme/timer" },
  {
    href: `/w/acme/timesheet/${getWeekStartDate()}`,
    label: "3. My Week",
    route: "/w/acme/timesheet/[weekStart]",
  },
  { href: "/w/acme/approvals", label: "4. Approvals", route: "/w/acme/approvals" },
  { href: "/w/acme/reports", label: "5. Reports & CSV", route: "/w/acme/reports" },
  { href: "/w/acme/projects", label: "6. Projects & Tasks", route: "/w/acme/projects" },
  { href: "/w/acme/admin/members", label: "7. Admin Members", route: "/w/acme/admin/members" },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Developer Timesheet (Starter)</h1>
          <p className="text-sm text-slate-600 mt-1">
            Basic folder structure &amp; packages are ready. PostgreSQL and Auth.js setup will be wired next.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {demoLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-lg border border-slate-200 p-3 hover:bg-slate-50 transition"
            >
              <div className="text-sm font-medium">{item.label}</div>
              <div className="text-xs font-mono text-slate-500 mt-0.5">{item.route}</div>
            </Link>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>API health check:</span>
          <Link href="/api/health" className="font-mono underline hover:text-slate-900">
            /api/health
          </Link>
        </div>
      </div>
    </main>
  );
}
