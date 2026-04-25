'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, AnalyticsData } from '@/services/bookingService';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';

function StatCard({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div className={`rounded-xl p-5 text-white ${color} shadow`}>
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="text-3xl font-bold mt-1">{value}</p>
      {sub && <p className="text-xs mt-1 opacity-70">{sub}</p>}
    </div>
  );
}

function HBar({
  label,
  value,
  max,
  color,
  sub,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  sub?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-gray-700 dark:text-gray-200 font-medium truncate max-w-[60%]">{label}</span>
        <span className="text-gray-500 dark:text-gray-400 ml-2 flex-shrink-0">{value}{sub ? ` (${sub})` : ''}</span>
      </div>
      <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl shadow p-5 border border-transparent dark:border-gray-800">
      <h2 className="text-base font-semibold text-gray-800 dark:text-white mb-4">{title}</h2>
      {children}
    </div>
  );
}

function today() {
  return new Date().toISOString().split('T')[0];
}
function firstOfYear() {
  return `${new Date().getFullYear()}-01-01`;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [startDate, setStartDate] = useState(firstOfYear());
  const [endDate, setEndDate] = useState(today());

  const roleName = typeof user?.role === 'string' ? user.role : (user?.role as { name?: string })?.name || '';

  const fetchAnalytics = async (start: string, end: string) => {
    try {
      setIsLoading(true);
      const result = await bookingService.getAnalytics({ start_date: start, end_date: end });
      setData(result);
    } catch {
      addToast('error', 'Failed to Load', 'Could not load analytics data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics(startDate, endDate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAnalytics(startDate, endDate);
  };

  const setPreset = (preset: 'ytd' | 'last30' | 'last90' | 'all') => {
    const end = today();
    let start = firstOfYear();
    if (preset === 'last30') {
      const d = new Date(); d.setDate(d.getDate() - 30);
      start = d.toISOString().split('T')[0];
    } else if (preset === 'last90') {
      const d = new Date(); d.setDate(d.getDate() - 90);
      start = d.toISOString().split('T')[0];
    } else if (preset === 'all') {
      start = '2020-01-01';
    }
    setStartDate(start);
    setEndDate(end);
    fetchAnalytics(start, end);
  };

  if (!['Admin', 'StudentWelfare', 'Administration'].includes(roleName)) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center">
          <div className="text-center p-8 bg-white dark:bg-gray-900 rounded-xl shadow border border-transparent dark:border-gray-800">
            <p className="text-gray-600 dark:text-gray-300 text-lg">You do not have permission to view analytics.</p>
            <Link href="/dashboard" className="mt-4 inline-block text-blue-600 hover:underline">Back to Dashboard</Link>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        {/* Header */}
        <header className="bg-white dark:bg-gray-900 shadow border-b border-transparent dark:border-gray-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
            <div className="flex flex-wrap justify-between items-center gap-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-800 dark:text-white">Analytics Dashboard</h1>
                <p className="text-gray-500 dark:text-gray-400 text-sm">Booking statistics and insights</p>
              </div>
              <Link href="/dashboard" className="px-4 py-2 bg-gray-600 dark:bg-gray-800 text-white rounded-lg hover:bg-gray-700 dark:hover:bg-gray-700 text-sm">
                Back to Dashboard
              </Link>
            </div>

            {/* Date Range Filter */}
            <form onSubmit={handleFilter} className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-3 py-1.5 border border-gray-300 dark:border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:bg-blue-400"
              >
                {isLoading ? 'Loading...' : 'Apply'}
              </button>
              {/* Presets */}
              <div className="flex gap-2 flex-wrap">
                {(['ytd', 'last30', 'last90', 'all'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreset(p)}
                    className="px-3 py-1.5 text-xs bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700"
                  >
                    {p === 'ytd' ? 'This Year' : p === 'last30' ? 'Last 30 Days' : p === 'last90' ? 'Last 90 Days' : 'All Time'}
                  </button>
                ))}
              </div>
            </form>
          </div>
        </header>

        {/* Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {isLoading && !data ? (
            <div className="flex items-center justify-center py-24">
              <div className="text-gray-500 dark:text-gray-400 animate-pulse">Loading analytics...</div>
            </div>
          ) : !data ? null : (
            <>
              {/* ── Summary Stats ─────────────────────────────────────── */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <StatCard label="Total Bookings" value={data.total_bookings} color="bg-blue-600" />
                {data.by_status.map((s) => {
                  const colors: Record<number, string> = {
                    0: 'bg-yellow-500',
                    1: 'bg-green-600',
                    2: 'bg-red-500',
                    3: 'bg-gray-500',
                  };
                  const pct = data.total_bookings > 0
                    ? ` ${Math.round((s.count / data.total_bookings) * 100)}%`
                    : '';
                  return (
                    <StatCard
                      key={s.status_code}
                      label={s.status}
                      value={s.count}
                      sub={pct}
                      color={colors[s.status_code] || 'bg-gray-600'}
                    />
                  );
                })}
              </div>

              {/* ── Quick Metrics Row ──────────────────────────────────── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-gray-900 rounded-xl shadow p-4 text-center border border-transparent dark:border-gray-800">
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium">Avg Attendees</p>
                  <p className="text-2xl font-bold text-gray-800 dark:text-white mt-1">{data.attendee_stats.avg}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">per booking</p>
                </div>
                <div className="bg-white dark:bg-gray-900 rounded-xl shadow p-4 text-center border border-transparent dark:border-gray-800">
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium">Total Attendees</p>
                  <p className="text-2xl font-bold text-gray-800 dark:text-white mt-1">{data.attendee_stats.total.toLocaleString()}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">across all bookings</p>
                </div>
                <div className="bg-white dark:bg-gray-900 rounded-xl shadow p-4 text-center border border-transparent dark:border-gray-800">
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium">Avg Approval Time</p>
                  <p className="text-2xl font-bold text-gray-800 dark:text-white mt-1">{data.approval_turnaround.avg_days}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">days</p>
                </div>
                <div className="bg-white dark:bg-gray-900 rounded-xl shadow p-4 text-center border border-transparent dark:border-gray-800">
                  <p className="text-xs text-gray-500 dark:text-gray-400 uppercase font-medium">Equipment Revisions</p>
                  <p className="text-2xl font-bold text-orange-600 dark:text-orange-300 mt-1">{data.equipment_revision_count}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">total requests</p>
                </div>
              </div>

              {/* ── Monthly Trend ──────────────────────────────────────── */}
              {data.by_month.length > 0 && (
                <SectionCard title="Monthly Booking Trend">
                  {(() => {
                    const maxVal = Math.max(...data.by_month.map((m) => m.total), 1);
                    return (
                      <div className="flex items-end gap-2 overflow-x-auto pb-2" style={{ minHeight: '160px' }}>
                        {data.by_month.map((m) => (
                          <div key={`${m.year}-${m.month}`} className="flex flex-col items-center flex-shrink-0" style={{ minWidth: '52px' }}>
                            <span className="text-xs text-gray-500 mb-1">{m.total}</span>
                            <div className="w-full flex flex-col gap-px" style={{ height: `${Math.max(Math.round((m.total / maxVal) * 120), 4)}px` }}>
                              {/* Stacked bar: approved (green), pending (yellow), rejected (red) */}
                              {m.approved > 0 && (
                                <div
                                  className="bg-green-500 rounded-t"
                                  style={{ flex: m.approved }}
                                  title={`Approved: ${m.approved}`}
                                />
                              )}
                              {m.pending > 0 && (
                                <div
                                  className="bg-yellow-400"
                                  style={{ flex: m.pending }}
                                  title={`Pending: ${m.pending}`}
                                />
                              )}
                              {(m.total - m.approved - m.pending) > 0 && (
                                <div
                                  className="bg-red-400 rounded-b"
                                  style={{ flex: m.total - m.approved - m.pending }}
                                  title={`Rejected/Cancelled: ${m.total - m.approved - m.pending}`}
                                />
                              )}
                            </div>
                            <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 text-center leading-tight">{m.month_label}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="flex gap-4 mt-3 text-xs text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-green-500 rounded-sm inline-block" /> Approved</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-yellow-400 rounded-sm inline-block" /> Pending</span>
                    <span className="flex items-center gap-1"><span className="w-3 h-3 bg-red-400 rounded-sm inline-block" /> Rejected / Cancelled</span>
                  </div>
                </SectionCard>
              )}

              {/* ── Venues & Clubs ─────────────────────────────────────── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.by_venue.length > 0 && (
                  <SectionCard title="Bookings by Venue">
                    <div className="space-y-3">
                      {data.by_venue.map((v) => (
                        <div key={v.venue_name} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-700 dark:text-gray-200 font-medium truncate max-w-[65%]">{v.venue_name}</span>
                            <span className="text-gray-500 dark:text-gray-400 text-xs">{v.approved}✓ {v.rejected}✗ {v.pending}…</span>
                          </div>
                          <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden flex">
                            {v.approved > 0 && (
                              <div
                                className="bg-green-500 h-full"
                                style={{ width: `${(v.approved / v.total) * 100}%` }}
                                title={`Approved: ${v.approved}`}
                              />
                            )}
                            {v.pending > 0 && (
                              <div
                                className="bg-yellow-400 h-full"
                                style={{ width: `${(v.pending / v.total) * 100}%` }}
                                title={`Pending: ${v.pending}`}
                              />
                            )}
                            {v.rejected > 0 && (
                              <div
                                className="bg-red-400 h-full"
                                style={{ width: `${(v.rejected / v.total) * 100}%` }}
                                title={`Rejected: ${v.rejected}`}
                              />
                            )}
                          </div>
                          <p className="text-xs text-gray-400 dark:text-gray-500">{v.total} total</p>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                )}

                {data.top_clubs.length > 0 && (
                  <SectionCard title="Top Clubs by Bookings">
                    <div className="space-y-3">
                      {(() => {
                        const maxClub = Math.max(...data.top_clubs.map((c) => c.total), 1);
                        return data.top_clubs.map((c, idx) => (
                          <div key={c.club_name} className="flex items-center gap-3">
                            <span className="text-xs text-gray-400 w-4 text-right flex-shrink-0">{idx + 1}</span>
                            <div className="flex-1 space-y-1">
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-700 dark:text-gray-200 font-medium truncate max-w-[60%]">{c.club_name}</span>
                                <span className="text-gray-500 dark:text-gray-400 text-xs">{c.approved} approved / {c.total} total</span>
                              </div>
                              <HBar
                                label=""
                                value={c.total}
                                max={maxClub}
                                color="bg-blue-500"
                              />
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </SectionCard>
                )}
              </div>

              {/* ── Requester Type & Event Type ────────────────────────── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.by_requester_type.length > 0 && (
                  <SectionCard title="Bookings by Requester Type">
                    <div className="space-y-3">
                      {(() => {
                        const maxRT = Math.max(...data.by_requester_type.map((r) => r.count), 1);
                        const colors = ['bg-purple-500', 'bg-indigo-500', 'bg-teal-500', 'bg-cyan-500', 'bg-sky-500', 'bg-violet-500'];
                        return data.by_requester_type.map((r, i) => (
                          <HBar
                            key={r.requester_type}
                            label={r.label}
                            value={r.count}
                            max={maxRT}
                            color={colors[i % colors.length]}
                          />
                        ));
                      })()}
                    </div>
                  </SectionCard>
                )}

                {data.by_event_type.length > 0 && (
                  <SectionCard title="Bookings by Event Type">
                    <div className="space-y-3">
                      {(() => {
                        const maxET = Math.max(...data.by_event_type.map((e) => e.count), 1);
                        const etColors: Record<number, string> = {
                          0: 'bg-emerald-500',
                          1: 'bg-amber-500',
                          2: 'bg-rose-500',
                          3: 'bg-sky-500',
                        };
                        return data.by_event_type.map((e) => (
                          <HBar
                            key={e.event_type}
                            label={e.label}
                            value={e.count}
                            max={maxET}
                            color={etColors[e.event_type] || 'bg-gray-400'}
                          />
                        ));
                      })()}
                    </div>

                    {/* Visual breakdown pills */}
                    {data.total_bookings > 0 && (
                      <div className="mt-4 flex rounded-lg overflow-hidden h-5">
                        {data.by_event_type.map((e) => {
                          const etColors: Record<number, string> = {
                            0: 'bg-emerald-500',
                            1: 'bg-amber-500',
                            2: 'bg-rose-500',
                            3: 'bg-sky-500',
                          };
                          const pct = (e.count / data.total_bookings) * 100;
                          return pct > 0 ? (
                            <div
                              key={e.event_type}
                              className={`${etColors[e.event_type] || 'bg-gray-400'} transition-all`}
                              style={{ width: `${pct}%` }}
                              title={`${e.label}: ${e.count}`}
                            />
                          ) : null;
                        })}
                      </div>
                    )}
                  </SectionCard>
                )}
              </div>

              {/* ── Equipment & Approval Stats ─────────────────────────── */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <SectionCard title="Equipment Demand (Approved Bookings)">
                  {Object.values(data.equipment_totals).every((v) => v === 0) ? (
                    <p className="text-sm text-gray-400 dark:text-gray-500">No equipment requirements recorded.</p>
                  ) : (
                    <div className="space-y-3">
                      {(() => {
                        const items = [
                          { label: 'Banners', value: data.equipment_totals.banners },
                          { label: 'Posters', value: data.equipment_totals.posters },
                          { label: 'Display Boards', value: data.equipment_totals.display_boards },
                          { label: 'Information Desk', value: data.equipment_totals.information_desk },
                          { label: 'Audio / Visual', value: data.equipment_totals.audio_visual },
                        ];
                        const maxEq = Math.max(...items.map((i) => i.value), 1);
                        return items.map((item) => (
                          <HBar
                            key={item.label}
                            label={item.label}
                            value={item.value}
                            max={maxEq}
                            color="bg-orange-500"
                          />
                        ));
                      })()}
                    </div>
                  )}
                </SectionCard>

                <SectionCard title="Approval Performance">
                  <div className="space-y-5">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="bg-blue-50 dark:bg-blue-950/40 rounded-lg p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Avg Time</p>
                        <p className="text-xl font-bold text-blue-700 dark:text-blue-200">{data.approval_turnaround.avg_days}d</p>
                      </div>
                      <div className="bg-green-50 dark:bg-green-950/40 rounded-lg p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Fastest</p>
                        <p className="text-xl font-bold text-green-700 dark:text-green-200">{data.approval_turnaround.min_days}d</p>
                      </div>
                      <div className="bg-red-50 dark:bg-red-950/40 rounded-lg p-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400">Slowest</p>
                        <p className="text-xl font-bold text-red-700 dark:text-red-200">{data.approval_turnaround.max_days}d</p>
                      </div>
                    </div>

                    {/* Approval rate */}
                    {data.total_bookings > 0 && (() => {
                      const approved = data.by_status.find((s) => s.status_code === 1)?.count || 0;
                      const rejected = data.by_status.find((s) => s.status_code === 2)?.count || 0;
                      const resolved = approved + rejected;
                      const rate = resolved > 0 ? Math.round((approved / resolved) * 100) : 0;
                      return (
                        <div>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600 dark:text-gray-300">Approval Rate</span>
                            <span className="font-semibold text-gray-800 dark:text-white">{rate}%</span>
                          </div>
                          <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-green-500 rounded-full"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{approved} approved out of {resolved} resolved</p>
                        </div>
                      );
                    })()}

                    {/* Attendee breakdown */}
                    <div className="border-t border-gray-100 dark:border-gray-800 pt-4 grid grid-cols-3 gap-3 text-center">
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Total Attendees</p>
                        <p className="text-lg font-bold text-gray-800 dark:text-white">{data.attendee_stats.total.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Avg / Booking</p>
                        <p className="text-lg font-bold text-gray-800 dark:text-white">{data.attendee_stats.avg}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">Largest Event</p>
                        <p className="text-lg font-bold text-gray-800 dark:text-white">{data.attendee_stats.max}</p>
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </div>

              {/* ── Footer note ──────────────────────────────────────── */}
              <p className="text-xs text-gray-400 dark:text-gray-500 text-center pb-4">
                Showing data from {data.date_range.start} to {data.date_range.end}
              </p>
            </>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
