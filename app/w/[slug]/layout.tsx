import Link from "next/link";
import { getWeekStartDate } from "@/lib/time";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const weekStart = getWeekStartDate();

  const navItems = [
    { href: `/w/${slug}/timer`, label: "Timer" },
    { href: `/w/${slug}/timesheet/${weekStart}`, label: "My Week" },
    { href: `/w/${slug}/approvals`, label: "Approvals" },
    { href: `/w/${slug}/reports`, label: "Reports" },
    { href: `/w/${slug}/projects`, label: "Projects" },
    { href: `/w/${slug}/admin/members`, label: "Members" },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900">
      <aside className="w-full md:w-56 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 p-4 flex flex-col gap-4">
        <div>
          <Link href="/" className="font-semibold text-sm tracking-tight">
            TimeTrack
          </Link>
          <div className="text-xs text-slate-500 mt-0.5 font-mono">{slug}</div>
        </div>
        <nav className="flex md:flex-col gap-1 overflow-x-auto whitespace-nowrap">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden md:block mt-auto pt-3 border-t border-slate-200 text-xs text-slate-500">
          Role filtering turns on after Auth.js setup.
        </div>
      </aside>
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
