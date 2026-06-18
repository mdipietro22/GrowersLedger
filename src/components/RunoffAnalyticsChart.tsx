'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface TelemetryPoint {
  id: string;
  loggedAt: Date; 
  runoff_ec: number;
  weight: number;
  cultivar: string;
}

export default function RunoffAnalyticsChart({ data }: { data: TelemetryPoint[] }) {
  // Format dates gracefully for the chart axis display
  const chartData = data.map(point => ({
    ...point,
    formattedTime: new Date(point.loggedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  })).reverse(); // Order from oldest to newest for left-to-right timeline reading

  return (
    <div className="w-full h-[400px] p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-sm">
      <div className="mb-4">
        <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">Runoff EC & Casing Weights</h3>
        <p className="text-xs text-zinc-500">Real-time salt accumulation tracking against dry-back rates</p>
      </div>

      <ResponsiveContainer width="100%" height="80%">
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-zinc-100 dark:stroke-zinc-800" />
          <XAxis dataKey="formattedTime" className="text-xs" stroke="#71717a" />
          <YAxis yAxisId="left" orientation="left" stroke="#16a34a" className="text-xs" name="EC" />
          <YAxis yAxisId="right" orientation="right" stroke="#2563eb" className="text-xs" name="Lbs" />
          <Tooltip 
            contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff' }}
          />
          <Legend />
          <Line 
            yAxisId="left" 
            type="monotone" 
            dataKey="runoff_ec" 
            stroke="#16a34a" 
            name="Runoff EC (mS/cm)" 
            strokeWidth={2} 
            dot={{ r: 4 }} 
          />
          <Line 
            yAxisId="right" 
            type="monotone" 
            dataKey="weight" 
            stroke="#2563eb" 
            name="Substrate Weight (lbs)" 
            strokeWidth={2} 
            dot={{ r: 4 }} 
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}