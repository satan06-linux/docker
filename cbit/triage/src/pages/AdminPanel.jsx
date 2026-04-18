import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Users, AlertTriangle, Target, Search, RefreshCw, FileDown, Activity } from 'lucide-react';
import { api } from '../api';
import { mockData } from '../data/mockData';
import TrendChart from '../components/TrendChart';
import ThresholdPanel from '../components/ThresholdPanel';

export default function AdminPanel() {
  const [cases, setCases] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const pollRef = useRef(null);

  const fetchData = async () => {
    try {
      const [casesRes, statsRes] = await Promise.all([
        api.getCases(50),
        api.getStats(),
      ]);
      setCases(casesRes.cases || []);
      setStats(statsRes);
      setLastUpdated(new Date());
    } catch (e) {
      setCases(mockData.admin.map((c) => ({
        id: c.id, symptoms: 'N/A', age: c.age,
        severity: c.severity, urgency: 'N/A', timestamp: new Date().toISOString(),
        emergency_flag: c.severity === 'HIGH',
      })));
      setStats(mockData.stats);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll every 30s for real-time feel
    pollRef.current = setInterval(fetchData, 30000);
    return () => clearInterval(pollRef.current);
  }, []);

  const handleRefresh = () => { setRefreshing(true); fetchData(); };

  const filtered = cases.filter((c) =>
    !search ||
    c.id?.toLowerCase().includes(search.toLowerCase()) ||
    c.symptoms?.toLowerCase().includes(search.toLowerCase()) ||
    c.severity?.toLowerCase().includes(search.toLowerCase())
  );

  const displayStats = stats
    ? { totalCases: stats.total_cases, highRiskCount: stats.high_risk_cases, accuracy: stats.estimated_accuracy }
    : mockData.stats;

  const getSeverityBadge = (severity) => {
    const map = {
      HIGH: 'bg-highRisk/20 text-highRisk border-highRisk/30 shadow-[0_0_10px_rgba(239,68,68,0.3)]',
      MODERATE: 'bg-moderate/20 text-moderate border-moderate/30 shadow-[0_0_10px_rgba(249,115,22,0.3)]',
      LOW: 'bg-low/20 text-low border-low/30 shadow-[0_0_10px_rgba(34,197,94,0.3)]',
    };
    return (
      <span className={`px-3 py-1 border rounded-full text-xs font-bold tracking-wider ${map[severity] || 'bg-white/10 text-gray-400 border-white/10'}`}>
        {severity || 'N/A'}
      </span>
    );
  };

  const pageVariants = {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.5 } },
    exit: { opacity: 0, y: -20, transition: { duration: 0.3 } },
  };

  return (
    <motion.div
      variants={pageVariants} initial="initial" animate="animate" exit="exit"
      className="flex flex-col gap-8 h-full w-full py-4 pb-12"
    >
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Admin Panel</h1>
          <p className="text-gray-400">System Overview & Patient Queue</p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <Activity className="w-3 h-3 text-low animate-pulse" />
              Live · {lastUpdated.toLocaleTimeString()}
            </div>
          )}
          <motion.button
            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
            onClick={handleRefresh}
            className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-gray-300 hover:text-white hover:bg-white/10 transition-all text-sm"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </motion.button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { label: 'Total Cases', value: displayStats.totalCases, icon: Users, color: 'primary', glow: 'rgba(14,165,233,0.3)' },
          { label: 'High Risk Cases', value: displayStats.highRiskCount, icon: AlertTriangle, color: 'highRisk', glow: 'rgba(239,68,68,0.3)' },
          { label: 'AI Accuracy', value: `${displayStats.accuracy}%`, icon: Target, color: 'low', glow: 'rgba(34,197,94,0.2)' },
        ].map(({ label, value, icon: Icon, color, glow }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, rotateX: 30, y: 40 }}
            whileInView={{ opacity: 1, rotateX: 0, y: 0 }}
            viewport={{ once: true }}
            transition={{ type: 'spring', stiffness: 100, damping: 20, delay: i * 0.1 }}
            whileHover={{ scale: 1.05 }}
            className={`glass-card p-6 flex items-center justify-between hover:border-${color}/30 transition-all`}
          >
            <div>
              <p className="text-gray-400 font-medium mb-1">{label}</p>
              <h2 className={`text-4xl font-bold text-${color} drop-shadow-[0_0_10px_${glow}]`}>
                {loading ? '—' : value}
              </h2>
            </div>
            <div className={`p-4 bg-${color}/10 rounded-full border border-${color}/20`} style={{ boxShadow: `0 0 20px ${glow}` }}>
              <Icon className={`w-8 h-8 text-${color}`} />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Trend Chart */}
      <TrendChart cases={cases} />

      {/* Threshold Intelligence */}
      <ThresholdPanel />

      {/* Table */}
      <motion.div
        initial={{ opacity: 0, y: 60, scale: 0.95 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ type: 'spring', bounce: 0.4, duration: 1 }}
        className="glass-card overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
      >
        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 bg-white/5 relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
          <h3 className="text-xl font-bold text-white relative z-10">Active Patient Queue</h3>
          <div className="relative flex-1 sm:w-64 group z-10">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cases..."
              className="w-full bg-black/50 border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50 transition-all"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-black/30 text-gray-400 text-xs font-semibold uppercase tracking-wider">
                <th className="p-4 pl-6">Case ID</th>
                <th className="p-4">Symptoms</th>
                <th className="p-4">Age</th>
                <th className="p-4">Severity</th>
                <th className="p-4">Urgency</th>
                <th className="p-4">Emergency</th>
                <th className="p-4 pr-6">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr><td colSpan={7} className="p-8 text-center text-gray-500">Loading cases...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="p-8 text-center text-gray-500">No cases found. Submit a triage to get started.</td></tr>
              ) : (
                filtered.map((c, idx) => (
                  <motion.tr
                    key={c.id}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: (idx % 15) * 0.03 }}
                    className="hover:bg-white/5 transition-colors cursor-pointer group"
                  >
                    <td className="p-4 pl-6 text-gray-400 font-mono text-sm group-hover:text-primary transition-colors">{c.id}</td>
                    <td className="p-4 text-gray-300 text-sm max-w-[200px] truncate">{c.symptoms}</td>
                    <td className="p-4 text-gray-400">{c.age ?? '—'}</td>
                    <td className="p-4">{getSeverityBadge(c.severity)}</td>
                    <td className="p-4 text-gray-400 text-sm">{c.urgency || '—'}</td>
                    <td className="p-4">
                      {c.emergency_flag
                        ? <span className="text-highRisk text-xs font-bold">🚨 YES</span>
                        : <span className="text-gray-500 text-xs">No</span>}
                    </td>
                    <td className="p-4 pr-6">
                      <button
                        onClick={() => api.downloadReport(c.id)}
                        className="flex items-center gap-1 text-xs text-primary hover:text-white transition-colors"
                      >
                        <FileDown className="w-3.5 h-3.5" /> PDF
                      </button>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </motion.div>
  );
}
