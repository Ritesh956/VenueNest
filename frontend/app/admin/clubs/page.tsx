'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { clubService, Club, CreateClubPayload } from '@/services/clubService';
import { adminService, User } from '@/services/adminService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const EMPTY_FORM: CreateClubPayload = { name: '', description: '', faculty_advisor_ids: [] };

export default function AdminClubsPage() {
  const { user: me } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [clubs, setClubs] = useState<Club[]>([]);
  const [facultyAdvisors, setFacultyAdvisors] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'banned'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState<Club | null>(null);
  const [form, setForm] = useState<CreateClubPayload>({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [banModal, setBanModal] = useState<{ id: number; name: string } | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banning, setBanning] = useState(false);

  const [uploadResults, setUploadResults] = useState<{ row: number; status: string; name?: string; errors?: string }[] | null>(null);
  const [uploading, setUploading] = useState(false);

  const roleName = getRoleName(me?.role);

  useEffect(() => {
    if (me && roleName !== 'Admin') { router.push('/dashboard'); return; }
    if (!me) return;
    Promise.all([
      clubService.getAllClubs(),
      adminService.getAllUsers(),
    ]).then(([c, users]) => {
      setClubs(c);
      setFacultyAdvisors(users.filter(u => getRoleName(u.role) === 'FacultyAdvisor'));
    }).catch(() => addToast('error', 'Load Failed', 'Could not load clubs.'))
      .finally(() => setLoading(false));
  }, [me, roleName, addToast, router]);

  const filtered = clubs.filter(c => {
    if (statusFilter === 'active' && c.is_banned) return false;
    if (statusFilter === 'banned' && !c.is_banned) return false;
    if (search) {
      const q = search.toLowerCase();
      return c.name.toLowerCase().includes(q) || (c.description?.toLowerCase().includes(q) ?? false) || (c.faculty_advisors?.some(fa => fa.name.toLowerCase().includes(q)) ?? false);
    }
    return true;
  });

  const openCreate = () => { setEditingClub(null); setForm({ ...EMPTY_FORM }); setModalOpen(true); };
  const openEdit = (c: Club) => {
    setEditingClub(c);
    setForm({ name: c.name, description: c.description || '', faculty_advisor_ids: (c.faculty_advisors || []).map(fa => fa.id) });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { addToast('error', 'Missing Fields', 'Club name is required.'); return; }
    setSubmitting(true);
    try {
      if (editingClub) {
        const updated = await clubService.updateClub(editingClub.id, form);
        setClubs(prev => prev.map(c => c.id === updated.id ? updated : c));
        addToast('success', 'Updated', `Club "${updated.name}" updated.`);
      } else {
        const created = await clubService.createClub(form);
        setClubs(prev => [created, ...prev]);
        addToast('success', 'Created', `Club "${created.name}" created.`);
      }
      setModalOpen(false);
    } catch (e) {
      addToast('error', 'Failed', (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not save club.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await clubService.deleteClub(deleteId);
      setClubs(prev => prev.filter(c => c.id !== deleteId));
      addToast('success', 'Deleted', 'Club deleted.');
      setDeleteId(null);
    } catch { addToast('error', 'Failed', 'Could not delete club.'); }
    finally { setDeleting(false); }
  };

  const handleBan = async () => {
    if (!banModal || !banReason.trim()) { addToast('error', 'Reason Required', 'Enter a ban reason.'); return; }
    setBanning(true);
    try {
      const updated = await clubService.banClub(banModal.id, banReason.trim());
      setClubs(prev => prev.map(c => c.id === updated.id ? updated : c));
      addToast('success', 'Banned', `"${updated.name}" has been banned.`);
      setBanModal(null); setBanReason('');
    } catch { addToast('error', 'Failed', 'Could not ban club.'); }
    finally { setBanning(false); }
  };

  const handleUnban = async (id: number) => {
    try {
      const updated = await clubService.unbanClub(id);
      setClubs(prev => prev.map(c => c.id === updated.id ? updated : c));
      addToast('success', 'Unbanned', `"${updated.name}" has been unbanned.`);
    } catch { addToast('error', 'Failed', 'Could not unban club.'); }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await clubService.bulkUpload(file);
      setUploadResults(res.results);
      const created = res.results.filter(r => r.status === 'created').length;
      addToast('success', 'Upload Done', `${created} club(s) created.`);
      const freshClubs = await clubService.getAllClubs();
      setClubs(freshClubs);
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
              <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Club Management</h1>
              <p className="text-gray-600 dark:text-gray-400">{clubs.length} total clubs</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => clubService.getCsvTemplate()} className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800">Download Template</button>
              <label className={`px-4 py-2 text-sm bg-gray-700 text-white rounded-lg hover:bg-gray-800 cursor-pointer ${uploading ? 'opacity-50' : ''}`}>
                {uploading ? 'Uploading...' : 'Upload CSV'}
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
              <button onClick={openCreate} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">+ New Club</button>
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex gap-3 flex-wrap">
          <input type="text" placeholder="Search by name, description, faculty advisor..." value={search} onChange={e => setSearch(e.target.value)}
            className="flex-1 min-w-64 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <div className="flex gap-2">
            {(['all', 'active', 'banned'] as const).map(s => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors capitalize ${statusFilter === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500'}`}>
                {s} ({s === 'all' ? clubs.length : clubs.filter(c => s === 'active' ? !c.is_banned : c.is_banned).length})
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
            <div className="text-center py-12 text-gray-600 dark:text-gray-400">Loading clubs...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-gray-900 rounded-lg shadow text-gray-600 dark:text-gray-400">No clubs found.</div>
          ) : (
            <div className="bg-white dark:bg-gray-900 rounded-lg shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Description</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Faculty Advisor</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Members</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Status</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filtered.map(c => (
                    <tr key={c.id} className={`hover:bg-gray-50 dark:hover:bg-gray-800 ${c.is_banned ? 'opacity-60' : ''}`}>
                      <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-100">{c.name}</td>
                      <td className="px-4 py-3 text-gray-500 dark:text-gray-400 max-w-xs truncate">{c.description || '—'}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{c.faculty_advisors?.length ? c.faculty_advisors.map(fa => fa.name || fa.username).join(', ') : '—'}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{c.member_count ?? '—'}</td>
                      <td className="px-4 py-3">
                        {c.is_banned
                          ? <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs">Banned</span>
                          : <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs">Active</span>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button onClick={() => openEdit(c)} className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-3">Edit</button>
                        {c.is_banned
                          ? <button onClick={() => handleUnban(c.id)} className="text-green-600 hover:text-green-800 text-xs font-medium mr-3">Unban</button>
                          : <button onClick={() => { setBanModal({ id: c.id, name: c.name }); setBanReason(''); }} className="text-orange-600 hover:text-orange-800 text-xs font-medium mr-3">Ban</button>}
                        <button onClick={() => setDeleteId(c.id)} className="text-red-600 hover:text-red-800 text-xs font-medium">Delete</button>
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
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-lg mx-4 p-6">
              <div className="flex justify-between items-center mb-5">
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">{editingClub ? 'Edit Club' : 'Create Club'}</h2>
                <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl leading-none">&times;</button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Club Name *</label>
                  <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Description</label>
                  <textarea value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Faculty Advisors</label>
                  <select
                    multiple
                    value={(form.faculty_advisor_ids || []).map(String)}
                    onChange={e => {
                      const selected = Array.from(e.target.selectedOptions).map(o => Number(o.value));
                      setForm(f => ({ ...f, faculty_advisor_ids: selected }));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]">
                    {facultyAdvisors.map(fa => <option key={fa.id} value={fa.id}>{fa.name} ({fa.username})</option>)}
                  </select>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Hold Ctrl / Cmd to select multiple advisors.</p>
                </div>
              </div>
              <div className="flex gap-3 mt-6 justify-end">
                <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleSubmit} disabled={submitting}
                  className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : editingClub ? 'Save Changes' : 'Create Club'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Modal */}
        {deleteId !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
              <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">Delete Club</h2>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">This will permanently delete the club and all related data.</p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleDelete} disabled={deleting} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                  {deleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Ban Modal */}
        {banModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
              <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">Ban &quot;{banModal.name}&quot;</h2>
              <textarea value={banReason} onChange={e => setBanReason(e.target.value)} rows={3}
                placeholder="Enter ban reason (required)..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 mt-2 mb-4" />
              <div className="flex gap-3 justify-end">
                <button onClick={() => setBanModal(null)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleBan} disabled={banning} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                  {banning ? 'Banning...' : 'Confirm Ban'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}

//test
