'use client';

import { useEffect, useMemo } from 'react';
import { BarChart3, TrendingUp, Filter, RefreshCw } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { DateRange } from '@/components/DateRangePicker';
import { TrafficSource, Campaign } from '@/lib/types';
import { useFilters } from '@/lib/filter-context';
import { useExecutiveSummary } from '@/lib/use-executive-summary';
import { buildDashboardView } from '@/lib/dashboard-snapshot';

interface MarketingData {
  trafficSources: TrafficSource[];
  topCampaigns: Campaign[];
  activeFilters?: {
    filteredOutCount: number;
  };
}

interface MarketingTabProps {
  dateRange: DateRange;
  refreshTrigger?: number;
  onDataStatus?: (isCached: boolean, lastFetchedAt: number | null, loading: boolean) => void;
}

export default function MarketingTab({ dateRange, refreshTrigger, onDataStatus }: MarketingTabProps) {
  const {
    excludedSources,
    excludeAgents,
    excludeNoSource,
    excludeWealthEngine,
    setAvailableSources,
  } = useFilters();

  const { data: payload, loading, error, isCached, lastFetchedAt, notFound } =
    useExecutiveSummary(refreshTrigger ?? 0);

  const data = useMemo(() => {
    if (!payload) return null;
    return buildDashboardView(
      payload,
      { start: dateRange.start, end: dateRange.end },
      { excludedSources, excludeAgents, excludeNoSource, excludeWealthEngine },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, dateRange.start.getTime(), dateRange.end.getTime(), excludedSources.join('|'), excludeAgents, excludeNoSource, excludeWealthEngine]);

  // Report data status to parent
  useEffect(() => {
    onDataStatus?.(isCached, lastFetchedAt, loading);
  }, [isCached, lastFetchedAt, loading, onDataStatus]);

  // Push available sources to filter panel
  useEffect(() => {
    if (data?.availableSources) setAvailableSources(data.availableSources);
  }, [data, setAvailableSources]);

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-12 text-center">
        <RefreshCw className="w-6 h-6 text-blue-600 mx-auto mb-3 animate-spin" />
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading snapshot…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-red-500">{error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-12 text-center">
        <p className="text-gray-500 dark:text-gray-400 text-lg">
          {notFound ? 'No snapshot deployed yet.' : 'No data loaded yet.'}
        </p>
        <p className="text-gray-400 dark:text-gray-500 text-sm mt-2">
          Run <code className="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-700 font-mono text-xs">npm run snapshot</code>{' '}
          locally and push, or wait for the next 6am ET cron.
        </p>
      </div>
    );
  }

  const marketingData: MarketingData = {
    trafficSources: data.trafficSources || [],
    topCampaigns: data.topCampaigns || [],
    activeFilters: data.activeFilters,
  };

  // Colors for the bar chart
  const COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#6366f1', '#ef4444', '#06b6d4'];

  return (
    <div className="space-y-6">
      {/* Traffic Sources Chart */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Traffic Sources</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">Leads by UTM source</p>
            </div>
          </div>
          {(marketingData.activeFilters?.filteredOutCount ?? 0) > 0 && (
            <div className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded">
              <Filter className="w-3 h-3" />
              <span>{marketingData.activeFilters!.filteredOutCount} contacts filtered</span>
            </div>
          )}
        </div>

        {marketingData.trafficSources.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <p>No UTM tracking data available yet.</p>
            <p className="text-sm mt-2">UTM parameters will appear here once contacts are captured with tracking codes.</p>
          </div>
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={marketingData.trafficSources} layout="horizontal">
                <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                <XAxis
                  dataKey="source"
                  className="text-xs fill-gray-500 dark:fill-gray-300"
                  angle={-45}
                  textAnchor="end"
                  height={100}
                />
                <YAxis className="text-xs fill-gray-500 dark:fill-gray-300" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }}
                />
                <Bar dataKey="leads" radius={[8, 8, 0, 0]}>
                  {marketingData.trafficSources.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Top Campaigns Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
            <TrendingUp className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Top Campaigns</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">Campaign performance by source and medium</p>
          </div>
        </div>

        {marketingData.topCampaigns.length === 0 ? (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <p>No campaign data available yet.</p>
            <p className="text-sm mt-2">Campaign tracking will appear here once UTM parameters are captured.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Campaign</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Source</th>
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Medium</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700 dark:text-gray-300">Leads</th>
                </tr>
              </thead>
              <tbody>
                {marketingData.topCampaigns.map((campaign, index) => (
                  <tr
                    key={index}
                    className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <td className="py-3 px-4 text-sm text-gray-900 dark:text-white font-medium">
                      {campaign.campaign}
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-400">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                        {campaign.source}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-gray-600 dark:text-gray-400">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200">
                        {campaign.medium}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-right font-semibold text-gray-900 dark:text-white">
                      {campaign.leads}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
