import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { TrendingUp } from 'lucide-react';

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-black/80 border border-white/10 rounded-xl p-3 text-xs backdrop-blur-md">
      <p className="text-gray-400 mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.fill }} className="font-semibold">
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
};

export default function TrendChart({ cases }) {
  const chartData = useMemo(() => {
    if (!cases || cases.length === 0) {
      // Seed with realistic demo data
      return [
        { time: '08:00', HIGH: 3, MODERATE: 5, LOW: 8 },
        { time: '10:00', HIGH: 5, MODERATE: 7, LOW: 6 },
        { time: '12:00', HIGH: 8, MODERATE: 9, LOW: 4 },
        { time: '14:00', HIGH: 4, MODERATE: 6, LOW: 10 },
        { time: '16:00', HIGH: 6, MODERATE: 8, LOW: 7 },
        { time: '18:00', HIGH: 9, MODERATE: 5, LOW: 3 },
        { time: '20:00', HIGH: 7, MODERATE: 4, LOW: 5 },
      ];
    }

    // Group real cases by hour
    const buckets = {};
    cases.forEach((c) => {
      const d = new Date(c.timestamp);
      const hour = `${String(d.getHours()).padStart(2, '0')}:00`;
      if (!buckets[hour]) buckets[hour] = { time: hour, HIGH: 0, MODERATE: 0, LOW: 0 };
      if (c.severity in buckets[hour]) buckets[hour][c.severity]++;
    });

    return Object.values(buckets).sort((a, b) => a.time.localeCompare(b.time)).slice(-8);
  }, [cases]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="glass-card p-6"
    >
      <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-4">
        <TrendingUp className="w-6 h-6 text-primary" />
        <h3 className="text-xl font-semibold text-white">Severity Trend (Today)</h3>
        <div className="ml-auto flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-highRisk inline-block" />HIGH</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-moderate inline-block" />MODERATE</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-low inline-block" />LOW</span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={chartData} barGap={2} barCategoryGap="25%">
          <XAxis dataKey="time" tick={{ fill: '#6b7280', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#6b7280', fontSize: 11 }} axisLine={false} tickLine={false} width={24} />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="HIGH" fill="#ef4444" radius={[4, 4, 0, 0]} />
          <Bar dataKey="MODERATE" fill="#f97316" radius={[4, 4, 0, 0]} />
          <Bar dataKey="LOW" fill="#22c55e" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </motion.div>
  );
}
