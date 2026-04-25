'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { venueService, Venue, CreateVenuePayload } from '@/services/venueService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const EMPTY_FORM: CreateVenuePayload = { name: '', address: '', capacity: 50, description: '', is_outdoor: false, allow_multiple_bookings: false, max_concurrent_bookings: null };

export default function AdminVenuesPage() {
  const { user: me } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [outdoorFilter, setOutdoorFilter] = useState<'all' | 'indoor' | 'outdoor'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<Venue | null>(null);
  const [form, setForm] = useState<CreateVenuePayload>({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [uploadResults, setUploadResults] = useState<{ row: number; status: string; name?: string; errors?: string }[] | null>(null);
  const [uploading, setUploading] = useState(false);

  const roleName = getRoleName(me?.role);

  useEffect(() => {
    if (me && roleName !== 'Admin') { router.push('/dashboard'); return; }
    if (!me) return;
    venueService.getAllVenues()
      .then(v => setVenues(v))
      .catch(() => addToast('error', 'Load Failed', 'Could not load venues.'))
      .finally(() => setLoading(false));
  }, [me, roleName, addToast, router]);

  const filtered = venues.filter(v => {
    if (outdoorFilter === 'indoor' && v.is_outdoor) return false;
    if (outdoorFilter === 'outdoor' && !v.is_outdoor) return false;
    if (search) {
      const q = search.toLowerCase();
      return v.name.toLowerCase().includes(q) || v.address.toLowerCase().includes(q) || (v.description?.toLowerCase().includes(q) ?? false);
    }
    return true;
  });

  const openCreate = () => { setEditingVenue(null); setForm({ ...EMPTY_FORM }); setModalOpen(true); };
  const openEdit = (v: Venue) => {
    setEditingVenue(v);
    setForm({ name: v.name, address: v.address, capacity: v.capacity, description: v.description || '', is_outdoor: v.is_outdoor, allow_multiple_bookings: v.allow_multiple_bookings, max_concurrent_bookings: v.max_concurrent_bookings });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.address.trim() || !form.capacity) {
      addToast('error', 'Missing Fields', 'Name, address, and capacity are required.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingVenue) {
        const updated = await venueService.updateVenue(editingVenue.id, form);
        setVenues(prev => prev.map(v => v.id === updated.id ? updated : v));
        addToast('success', 'Updated', `Venue "${updated.name}" updated.`);
      } else {
        const created = await venueService.createVenue(form);
        setVenues(prev => [created, ...prev]);
        addToast('success', 'Created', `Venue "${created.name}" created.`);
      }
      setModalOpen(false);
    } catch (e) {
      addToast('error', 'Failed', (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not save venue.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await venueService.deleteVenue(deleteId);
      setVenues(prev => prev.filter(v => v.id !== deleteId));
      addToast('success', 'Deleted', 'Venue deleted.');
      setDeleteId(null);
    } catch { addToast('error', 'Failed', 'Could not delete venue.'); }
    finally { setDeleting(false); }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await venueService.bulkUpload(file);
      setUploadResults(res.results);
      const created = res.results.filter(r => r.status === 'created').length;
      addToast('success', 'Upload Done', `${created} venue(s) created.`);
      const freshVenues = await venueService.getAllVenues();
      setVenues(freshVenues);
    } catch (e) {
      addToast('error', 'Upload Failed', (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <header className="bg-white dark:bg-gray-900 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Venue Management</h1>
              <p className="text-gray-600 dark:text-gray-400">{venues.length} total venues</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => venueService.getCsvTemplate()} className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800">Download Template</button>
              <label className={`px-4 py-2 text-sm bg-gray-700 text-white rounded-lg hover:bg-gray-800 cursor-pointer ${uploading ? 'opacity-50' : ''}`}>
                {uploading ? 'Uploading...' : 'Upload CSV'}
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
              <button onClick={openCreate} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">+ New Venue</button>
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex gap-3 flex-wrap">
          <input type="text" placeholder="Search by name, address, description..." value={search} onChange={e => setSearch(e.target.value)}
            className="flex-1 min-w-64 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <div className="flex gap-2">
            {(['all', 'indoor', 'outdoor'] as const).map(s => (
              <button key={s} onClick={() => setOutdoorFilter(s)}
                className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors capitalize ${outdoorFilter === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500'}`}>
                {s} ({s === 'all' ? venues.length : venues.filter(v => s === 'indoor' ? !v.is_outdoor : v.is_outdoor).length})
              </button>
            ))}
          </div>
        </div>

        {uploadResults && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex justify-between items-center mb-2">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">Upload Results ({uploadResults.length} rows)</p>
                <button onClick={() => setUploadResults(null)} className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">Dismiss</button>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {uploadResults.map(r => (
                  <div key={r.row} className={`text-xs px-2 py-1 rounded ${r.status === 'created' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    Row {r.row}: {r.status === 'created' ? `✓ Created ${r.name}` : `✗ ${r.errors}`}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {loading ? (
            <div className="text-center py-12 text-gray-600 dark:text-gray-400">Loading venues...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-gray-900 rounded-lg shadow text-gray-600 dark:text-gray-400">No venues found.</div>
          ) : (
            <div className="bg-white dark:bg-gray-900 rounded-lg shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Address</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Capacity</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Type</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Booking Mode</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filtered.map(v => (
                    <tr key={v.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                      <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-100">{v.name}</td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400 max-w-xs truncate">{v.address}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{v.capacity}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${v.is_outdoor ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                          {v.is_outdoor ? 'Outdoor' : 'Indoor'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {v.max_concurrent_bookings != null ? (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-purple-100 text-purple-700">
                            Up to {v.max_concurrent_bookings}
                          </span>
                        ) : v.allow_multiple_bookings ? (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700">Unlimited</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500">Exclusive</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openEdit(v)} className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-3">Edit</button>
                        <button onClick={() => setDeleteId(v.id)} className="text-red-600 hover:text-red-800 text-xs font-medium">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>

        {/* Create/Edit Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-lg mx-4 p-6 max-h-screen overflow-y-auto">
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">{editingVenue ? 'Edit Venue' : 'Create Venue'}</h2>
                <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl leading-none">&times;</button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Venue Name *</label>
                  <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Address *</label>
                  <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Capacity *</label>
                  <input type="number" min="1" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Description</label>
                  <textarea value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
                </div>
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                    <input type="checkbox" checked={form.is_outdoor ?? false} onChange={e => setForm(f => ({ ...f, is_outdoor: e.target.checked }))} className="rounded" />
                    Outdoor venue
                  </label>
                  <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allow_multiple_bookings ?? false}
                      onChange={e => setForm(f => ({ ...f, allow_multiple_bookings: e.target.checked, max_concurrent_bookings: e.target.checked ? f.max_concurrent_bookings : null }))}
                      className="rounded"
                    />
                    Allow multiple bookings
                  </label>
                </div>
                {form.allow_multiple_bookings && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      Max Concurrent Bookings
                    </label>
                    <input
                      type="number"
                      min="2"
                      value={form.max_concurrent_bookings ?? ''}
                      onChange={e => setForm(f => ({ ...f, max_concurrent_bookings: e.target.value ? Number(e.target.value) : null }))}
                      placeholder="Leave blank for unlimited"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                      Leave blank for unlimited. Set a number (≥ 2) to cap simultaneous bookings.
                    </p>
                  </div>
                )}
              </div>
              <div className="flex gap-3 mt-6 justify-end">
                <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleSubmit} disabled={submitting}
                  className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : editingVenue ? 'Save Changes' : 'Create Venue'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Modal */}
        {deleteId !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
              <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">Delete Venue</h2>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">This will permanently delete the venue. Existing bookings may be affected.</p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleDelete} disabled={deleting} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
