'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { adminService, User, Role, CreateUserPayload } from '@/services/adminService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const EMPTY_FORM = { username: '', name: '', email: '', password: '', role_id: 0, registration_id: '', is_active: true };

function getUserSaveErrorMessage(error: unknown): string {
  const data = (error as { response?: { data?: unknown } })?.response?.data;
  if (!data || typeof data !== 'object') {
    return 'Could not save user. Please verify username, email, role, and registration ID.';
  }

  const payload = data as Record<string, unknown>;
  const directError = payload.error;
  if (typeof directError === 'string' && directError.trim()) {
    return directError;
  }

  const candidateKeys = ['username', 'email', 'registration_id', 'password', 'role_id', 'name'];
  for (const key of candidateKeys) {
    const value = payload[key];
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string') {
      return `${key.replace('_', ' ')}: ${value[0]}`;
    }
    if (typeof value === 'string' && value.trim()) {
      return `${key.replace('_', ' ')}: ${value}`;
    }
  }

  return 'Could not save user. Please verify username, email, role, and registration ID.';
}

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [submitting, setSubmitting] = useState(false);

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [uploadResults, setUploadResults] = useState<{ row: number; status: string; username?: string; errors?: string }[] | null>(null);
  const [uploading, setUploading] = useState(false);

  const roleName = getRoleName(me?.role);

  useEffect(() => {
    if (me && roleName !== 'Admin') { router.push('/dashboard'); return; }
    if (!me) return;
    Promise.all([adminService.getAllUsers(), adminService.getAllRoles()])
      .then(([u, r]) => { setUsers(u); setRoles(r); })
      .catch(() => addToast('error', 'Load Failed', 'Could not load users.'))
      .finally(() => setLoading(false));
  }, [me, roleName, addToast, router]);

  const filtered = users.filter(u => {
    const rn = getRoleName(u.role);
    if (roleFilter && rn !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return u.username.toLowerCase().includes(q) || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || rn.toLowerCase().includes(q);
    }
    return true;
  });

  const openCreate = () => { setEditingUser(null); setForm({ ...EMPTY_FORM }); setModalOpen(true); };
  const openEdit = (u: User) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      name: u.name,
      email: u.email,
      password: '',
      role_id: typeof u.role === 'object' && u.role ? (u.role as Role).id : 0,
      registration_id: u.registration_id || '',
      is_active: u.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.username || !form.name || !form.email || (!editingUser && !form.password) || !form.role_id) {
      addToast('error', 'Missing Fields', 'Please fill in all required fields.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingUser) {
        const payload: { username: string; name: string; email: string; role_id: number; is_active: boolean; registration_id?: string } = { username: form.username, name: form.name, email: form.email, role_id: form.role_id, is_active: form.is_active };
        if (form.registration_id) payload.registration_id = form.registration_id;
        const updated = await adminService.updateUser(editingUser.id, payload);
        setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
        addToast('success', 'Updated', `User "${updated.username}" updated.`);
      } else {
        const payload: CreateUserPayload = { username: form.username, name: form.name, email: form.email, password: form.password, role_id: form.role_id };
        if (form.registration_id) payload.registration_id = form.registration_id;
        const created = await adminService.createUser(payload);
        setUsers(prev => [created, ...prev]);
        addToast('success', 'Created', `User "${created.username}" created.`);
      }
      setModalOpen(false);
    } catch (e) {
      addToast('error', 'Failed', getUserSaveErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await adminService.deleteUser(deleteId);
      setUsers(prev => prev.filter(u => u.id !== deleteId));
      addToast('success', 'Deleted', 'User deleted.');
      setDeleteId(null);
    } catch {
      addToast('error', 'Failed', 'Could not delete user.');
    } finally {
      setDeleting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminService.bulkUploadUsers(file);
      setUploadResults(res.results);
      const created = res.results.filter(r => r.status === 'created').length;
      addToast('success', 'Upload Done', `${created} user(s) created.`);
      const freshUsers = await adminService.getAllUsers();
      setUsers(freshUsers);
    } catch (e) {
      addToast('error', 'Upload Failed', (e as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const uniqueRoles = Array.from(new Set(users.map(u => getRoleName(u.role)).filter(Boolean)));

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <header className="bg-white dark:bg-gray-900 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 dark:text-white">User Management</h1>
              <p className="text-gray-600 dark:text-gray-400">{users.length} total users</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => adminService.getCsvTemplate()} className="px-4 py-2 text-sm border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800">Download Template</button>
              <label className={`px-4 py-2 text-sm bg-gray-700 text-white rounded-lg hover:bg-gray-800 cursor-pointer ${uploading ? 'opacity-50' : ''}`}>
                {uploading ? 'Uploading...' : 'Upload CSV'}
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
              <button onClick={openCreate} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">+ New User</button>
            </div>
          </div>
        </header>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex gap-3 flex-wrap">
          <input type="text" placeholder="Search by username, name, email, role..." value={search} onChange={e => setSearch(e.target.value)}
            className="flex-1 min-w-64 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="">All roles</option>
            {uniqueRoles.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        {/* Upload results */}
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
                    Row {r.row}: {r.status === 'created' ? `✓ Created ${r.username}` : `✗ ${r.errors}`}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {loading ? (
            <div className="text-center py-12 text-gray-600 dark:text-gray-400">Loading users...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-gray-900 rounded-lg shadow text-gray-600 dark:text-gray-400">No users found.</div>
          ) : (
            <div className="bg-white dark:bg-gray-900 rounded-lg shadow overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Username</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Email</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Role</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Status</th>
                    <th className="text-right px-4 py-3 font-medium text-gray-600 dark:text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filtered.map(u => (
                    <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                      <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-100">{u.username}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{u.name}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">{getRoleName(u.role)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openEdit(u)} className="text-blue-600 hover:text-blue-800 text-xs font-medium mr-3">Edit</button>
                        <button onClick={() => setDeleteId(u.id)} className="text-red-600 hover:text-red-800 text-xs font-medium">Delete</button>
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
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">{editingUser ? 'Edit User' : 'Create User'}</h2>
                <button onClick={() => setModalOpen(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl leading-none">&times;</button>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Username *</label>
                    <input value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Full Name *</label>
                    <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Email *</label>
                  <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                {!editingUser && (
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Password *</label>
                    <input type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Role *</label>
                    <select value={form.role_id} onChange={e => setForm(f => ({ ...f, role_id: Number(e.target.value) }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value={0}>Select role...</option>
                      {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Reg. ID</label>
                    <input value={form.registration_id} onChange={e => setForm(f => ({ ...f, registration_id: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                {editingUser && (
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="is_active" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="rounded" />
                    <label htmlFor="is_active" className="text-sm text-gray-700 dark:text-gray-200">Active</label>
                  </div>
                )}
              </div>
              <div className="flex gap-3 mt-6 justify-end">
                <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300">Cancel</button>
                <button onClick={handleSubmit} disabled={submitting}
                  className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirm Modal */}
        {deleteId !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6">
              <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">Delete User</h2>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">This action cannot be undone. All data linked to this user may be affected.</p>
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
