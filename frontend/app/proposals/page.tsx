'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Proposal, proposalService } from '@/services/proposalService';
import { useToast } from '@/hooks/useToast';
import { PageHeader } from '@/components/ui/PageHeader';
import { FileText, CalendarDays } from 'lucide-react';

function getStatusClasses(status: number): string {
  switch (status) {
    case 1:
      return 'bg-green-100 text-green-800 border-green-300';
    case 2:
      return 'bg-red-100 text-red-800 border-red-300';
    default:
      return 'bg-yellow-100 text-yellow-800 border-yellow-300';
  }
}

export default function ProposalsPage() {
  const { addToast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [requestedTime, setRequestedTime] = useState('10:00');
  const [durationInMinutes, setDurationInMinutes] = useState('120');
  const [attendees, setAttendees] = useState('50');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [myProposals, setMyProposals] = useState<Proposal[]>([]);
  const [isLoadingMyProposals, setIsLoadingMyProposals] = useState(true);

  const fetchMyProposals = useCallback(async () => {
    try {
      setIsLoadingMyProposals(true);
      const data = await proposalService.getMyProposals();
      setMyProposals(data);
    } catch {
      addToast('error', 'Failed to Load', 'Could not load your submitted proposals.');
    } finally {
      setIsLoadingMyProposals(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchMyProposals();
  }, [fetchMyProposals]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const dateTime = new Date(`${requestedDate}T${requestedTime}`).toISOString();
      await proposalService.createProposal({
        name,
        description,
        requested_date: dateTime,
        duration_in_minutes: parseInt(durationInMinutes),
        attendees: parseInt(attendees),
        attachment,
      });

      addToast('success', 'Proposal Created', 'Your proposal has been submitted successfully');
      setName(''); setDescription(''); setRequestedDate(''); setRequestedTime('10:00'); setDurationInMinutes('120'); setAttendees('50'); setAttachment(null);
      fetchMyProposals();
    } catch (err: unknown) {
      addToast('error', 'Submission Failed', (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || 'Failed to create proposal.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageHeader title="Submit Proposal" />

        <section className='relative overflow-hidden py-8 md:py-12 px-4 md:px-8 lg:px-12 bg-emerald-600'>
  {/* Abstract SVG Background Layer */}
  <div 
    className="absolute inset-0 opacity-20 pointer-events-none"
    style={{
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 400'%3E%3Cpath fill='%23ffffff' d='M0 400C200 400 300 0 500 0C700 0 800 400 800 400H0Z'/%3E%3C/svg%3E")`,
      backgroundSize: 'cover',
      backgroundPosition: 'bottom'
    }}
  />

  {/* Content Layer */}
  <div className="relative z-10 w-full max-w-2xl space-y-4">
    <h1 className='text-2xl md:text-3xl lg:text-4xl text-white tracking-tight'>
      Submit Your Proposal
    </h1>
    <h1 className='text-base md:text-lg text-white'>
Get your event concept reviewed and approved.
    </h1>
    
    
  </div>
</section>

        <main className="max-w-6xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-10">
          <div className="grid md:grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 md:gap-8 lg:gap-10 items-start">
            
            {/* Form Section */}
            <div className="space-y-6">
            <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl shadow-sm p-8">
              <form onSubmit={handleSubmit} className="space-y-8">
                
                {/* Proposal Info */}
                <div className="space-y-4">
                  <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
                    <FileText size={20}  />
                    Proposal Details
                  </h2>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Proposal Name *</label>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Annual Tech Summit" className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500" required disabled={isLoading} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Description *</label>
                    <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your event in detail..." rows={4} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500" required disabled={isLoading} />
                  </div>
                </div>

                {/* Logistics */}
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
                    <CalendarDays size={20}  />
                    Event Logistics
                  </h2>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Date *</label><input type="date" value={requestedDate} onChange={(e) => setRequestedDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" required disabled={isLoading} /></div>
                    <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Time *</label><input type="time" value={requestedTime} onChange={(e) => setRequestedTime(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" required disabled={isLoading} /></div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Duration (min) *</label><input type="number" value={durationInMinutes} onChange={(e) => setDurationInMinutes(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" required disabled={isLoading} /></div>
                    <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Attendees *</label><input type="number" value={attendees} onChange={(e) => setAttendees(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" required disabled={isLoading} /></div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2">Supporting Document</h2>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Proposal PDF (optional)</label>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}
                      className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100"
                      disabled={isLoading}
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400">Only PDF files are allowed.</p>
                    {attachment && <p className="text-xs text-gray-700 dark:text-gray-200">Selected: {attachment.name}</p>}
                  </div>
                </div>

                <button type="submit" disabled={isLoading} className="w-full bg-blue-500 text-white py-3.5 rounded-xl font-bold hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20">
                  {isLoading ? 'Submitting...' : 'Submit Proposal'}
                </button>
              </form>
            </div>

            <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-3xl shadow-sm p-8">
              <div className="flex items-center justify-between gap-3 mb-5 border-b border-gray-100 dark:border-gray-800 pb-3">
                <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <FileText size={20} />
                  My Submitted Proposals
                </h2>
              </div>

              {isLoadingMyProposals ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Loading your proposals...</p>
              ) : myProposals.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">No proposals submitted yet.</p>
              ) : (
                <div className="space-y-3">
                  {myProposals.map((proposal) => (
                    <div key={proposal.id} className="border border-gray-100 dark:border-gray-800 rounded-xl p-4 bg-gray-50 dark:bg-gray-950">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{proposal.name}</h3>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            Requested for {new Date(proposal.requested_date).toLocaleString()}
                          </p>
                        </div>
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${getStatusClasses(proposal.status)}`}>
                          {proposal.status_display}
                        </span>
                      </div>
                      {proposal.description && (
                        <p className="text-sm text-gray-700 dark:text-gray-200 line-clamp-2 mb-2">{proposal.description}</p>
                      )}
                      {proposal.status === 2 && proposal.rejection_reason && (
                        <p className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                          Rejection reason: {proposal.rejection_reason}
                        </p>
                      )}
                      {proposal.attachment_url && (
                        <div className="mt-2">
                          <a
                            href={proposal.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline"
                          >
                            View uploaded PDF
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>

            {/* Sticky Sidebar */}
            <aside className="space-y-4 lg:sticky lg:top-24">
  <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm p-6">
    <h3 className="font-bold text-gray-900 dark:text-white mb-6">Proposal Roadmap</h3>
    
    <div className="space-y-8">
      {/* Step 1: Submission */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-md">1</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Submission</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Fill out the proposal form with all required details about your event.</p>
      </div>

      {/* Step 2: Review */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">2</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Review</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Our Student Welfare team assesses your proposal for feasibility.</p>
      </div>

      {/* Step 3: Approval */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">3</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Approval</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Once verified, your proposal status will be updated to &quot;Approved&quot;.</p>
      </div>

      {/* Step 4: Booking Access */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">4</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Booking Access</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">You can now head to the Venues page and secure your preferred spot.</p>
      </div>
    </div>
  </div>


</aside>
          </div>
        </main>
      </div>
    </ProtectedRoute>
  );
}