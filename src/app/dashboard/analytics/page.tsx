// src/app/dashboard/analytics/page.tsx
import { prisma } from '@/lib/prisma';
import RunoffAnalyticsChart from '@/components/RunoffAnalyticsChart';

// Force Next.js to bypass static caching so hardware data updates dynamically
export const revalidate = 0; 

async function getTelemetryLogs() {
  const logs = await prisma.$queryRawUnsafe(`
    SELECT 
      id, 
      stage, 
      runoff_ec, 
      temperature, 
      humidity, 
      vpd,
      created_at as "loggedAt"
    FROM public.history_logs
    ORDER BY created_at DESC
    LIMIT 24;
  `) as any[];

  // ⚡ FIXED: Sanitize Prisma Decimal objects into regular plain JavaScript numbers
  return logs.map(log => ({
    ...log,
    runoff_ec: log.runoff_ec ? Number(log.runoff_ec) : 0,
    temperature: log.temperature ? Number(log.temperature) : null,
    humidity: log.humidity ? Number(log.humidity) : null,
    vpd: log.vpd ? Number(log.vpd) : null,
  }));
}

export default async function AnalyticsPage() {
  const cleanLogs = await getTelemetryLogs();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 bg-zinc-50 dark:bg-zinc-950 min-h-screen">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Crop Intelligence</h1>
          <p className="text-sm text-zinc-500">Live environmental and irrigation runoff logs.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {/* Pass down the clean, plain object data to the chart component */}
        <RunoffAnalyticsChart data={cleanLogs} />
      </div>
    </div>
  );
}