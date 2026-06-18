// src/app/dashboard/analytics/page.tsx
import { prisma } from '@/lib/prisma';
import superjson from 'superjson';
import RunoffAnalyticsChart from '@/components/RunoffAnalyticsChart';

// Force Next.js to bypass static caching so hardware data updates dynamically
export const revalidate = 0; 

async function getTelemetryLogs() {
  // Using Prisma's raw query fallback as per our previous structure
  const logs = await prisma.$queryRawUnsafe(`
    SELECT id, stage, runoff_ec, created_at as "loggedAt"
    FROM public.history_logs
    ORDER BY logged_at DESC
    LIMIT 24;
  `) as any[];

  return logs;
}

export default async function AnalyticsPage() {
  const rawLogs = await getTelemetryLogs();

  // SuperJSON matches the original database types and stringifies decimals safely,
  // bypassing the "Objects are not valid as a React child" exception.
  const { json: serializedLogs } = superjson.serialize(rawLogs);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 bg-zinc-50 dark:bg-zinc-950 min-h-screen">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Crop Intelligence</h1>
          <p className="text-sm text-zinc-500">Live environmental and irrigation runoff logs.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Pass down clean data to the component created in Step 2 */}
        <RunoffAnalyticsChart data={serializedLogs as any} />
      </div>
    </div>
  );
}