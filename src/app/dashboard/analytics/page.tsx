import { prisma } from '@/lib/prisma';
import RunoffAnalyticsChart from '@/components/RunoffAnalyticsChart';

export const revalidate = 0;

async function getTelemetryLogs() {
  const packets = await prisma.telemetryPacket.findMany({
    orderBy: { recordedAt: 'desc' },
    take: 24,
  });

  return packets.map((packet) => ({
    id: packet.id,
    cultivar: packet.source,
    runoff_ec: packet.runoffEc ? Number(packet.runoffEc) : 0,
    weight: packet.mediaWeightLbs ? Number(packet.mediaWeightLbs) : 0,
    temperature: Number(packet.temperatureCelsius) * 9 / 5 + 32,
    humidity: Number(packet.relativeHumidity),
    vpd: Number(packet.calculatedVpd),
    loggedAt: packet.recordedAt,
  }));
}

export default async function AnalyticsPage() {
  const cleanLogs = await getTelemetryLogs();

  return (
    <div className="min-h-screen bg-[#0B0F19] p-4 text-zinc-100 md:p-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Crop Intelligence</h1>
            <p className="text-sm text-zinc-400">Live environmental and irrigation runoff telemetry.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6">
          <RunoffAnalyticsChart data={cleanLogs} />
        </div>
      </div>
    </div>
  );
}
