'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import {
  importantMessageService,
  AdminImportantDashboardMessage,
} from '@/services/importantMessageService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';

function getRoleName(role: unknown): string {
  if (!role) return '';
  if (typeof role === 'string') return role;
  if (typeof role === 'object' && role !== null && 'name' in role) return (role as { name: string }).name;
  return '';
}

const PRIORITY_OPTIONS = [
  { value: 2, label: 'Critical' },
  { value: 1, label: 'High' },
];

export default function AdminImportantMessagesPage() {
  const { user: me } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();

  const [messages, setMessages] = useState<AdminImportantDashboardMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState(2);

  const roleName = getRoleName(me?.role);

  useEffect(() => {
    if (me && roleName !== 'Admin') {
      router.push('/dashboard');
      return;
    }
    if (!me) return;

    importantMessageService
      .getAdminMessages()
      .then(setMessages)
      .catch(() => addToast('error', 'Load Failed', 'Could not load important messages.'))
      .finally(() => setLoading(false));
  }, [me, roleName, router, addToast]);

  const handleCreate = async () => {
    if (!title.trim() || !message.trim()) {
      addToast('error', 'Missing Fields', 'Title and message are required.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await importantMessageService.createAdminMessage({
        title: title.trim(),
        message: message.trim(),
        priority,
        is_active: true,
      });
      setMessages(prev => [created, ...prev]);
      setTitle('');
      setMessage('');
      setPriority(2);
      addToast('success', 'Published', 'Important dashboard message published.');
    } catch {
      addToast('error', 'Publish Failed', 'Could not publish important message.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await importantMessageService.deleteAdminMessage(id);
      setMessages(prev => prev.filter(m => m.id !== id));
      addToast('success', 'Removed', 'Important dashboard message removed.');
    } catch {
      addToast('error', 'Delete Failed', 'Could not remove message.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <header className="bg-white dark:bg-gray-900 shadow">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Important Dashboard Messages</h1>
            <p className="text-gray-600 dark:text-gray-400">Publish high-priority announcements for club members.</p>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <section className="bg-white dark:bg-gray-900 rounded-xl shadow p-5 border border-gray-100 dark:border-gray-800">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Create Message</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Title *</label>
                <input
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Example: Mandatory Safety Briefing"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Message *</label>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Add the full important message for club members..."
                />
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={e => setPriority(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PRIORITY_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <button
                  onClick={handleCreate}
                  disabled={submitting}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-blue-400"
                >
                  {submitting ? 'Publishing...' : 'Publish Message'}
                </button>
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-gray-900 rounded-xl shadow border border-gray-100 dark:border-gray-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Published Messages</h2>
              <span className="text-sm text-gray-500 dark:text-gray-400">{messages.length} total</span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-gray-500 dark:text-gray-400">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="p-8 text-center text-gray-500 dark:text-gray-400">No important messages published yet.</div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {messages.map(item => (
                  <div key={item.id} className="p-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{item.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${item.priority === 2 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                          {item.priority_label}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{item.message}</p>
                      <p className="text-xs text-gray-400 mt-2">
                        {new Date(item.created_at).toLocaleString()} {item.created_by_username ? `· by ${item.created_by_username}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="self-start px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-60"
                    >
                      {deletingId === item.id ? 'Removing...' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </ProtectedRoute>
  );
}
