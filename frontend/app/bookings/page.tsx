'use client';

import { FormEvent, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { bookingService, BookingEventType, EVENT_TYPE_LABELS } from '@/services/bookingService';
import { venueService, Venue } from '@/services/venueService';
import { proposalService, Proposal } from '@/services/proposalService';
import { useToast } from '@/hooks/useToast';
import { PageHeader } from '@/components/ui/PageHeader';
import { CalendarDays, ClipboardList, MessageSquareText, Package } from 'lucide-react';
import { ensureISODateFormat } from '@/lib/dateUtils';

function CreateBookingForm() {
  const { addToast } = useToast();
  const searchParams = useSearchParams();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [myProposals, setMyProposals] = useState<Proposal[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [venueId, setVenueId] = useState('');
  const [eventType, setEventType] = useState<BookingEventType>(BookingEventType.PRACTICE);
  const [purpose, setPurpose] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [attendees, setAttendees] = useState('50');
  const [proposalId, setProposalId] = useState('');

  // Equipment requirements
  const [bannersRequired, setBannersRequired] = useState(0);
  const [postersRequired, setPostersRequired] = useState(0);
  const [displayBoardsRequired, setDisplayBoardsRequired] = useState(0);
  const [informationDeskRequired, setInformationDeskRequired] = useState(0);
  const [audioVisualRequired, setAudioVisualRequired] = useState(0);
  const [otherEquipment, setOtherEquipment] = useState('');

  const selectedVenue = venues.find((v) => String(v.id) === venueId);
  const isSelectedVenueOutdoor = selectedVenue?.is_outdoor === true;

  useEffect(() => {
    const loadData = async () => {
      try {
        const [venuesData, proposalsData] = await Promise.all([
          venueService.getAllVenues(),
          proposalService.getMyProposals(),
        ]);
        setVenues(venuesData);
        setMyProposals(proposalsData);

        // Pre-fill venue if venueId is in query params
        const venueIdParam = searchParams.get('venueId');
        if (venueIdParam) {
          setVenueId(venueIdParam);
        }
      } catch {
        addToast('error', 'Error', 'Failed to load form data.');
      } finally {
        setIsLoadingData(false);
      }
    };
    loadData();
  }, [addToast, searchParams]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!venueId || !date || !endDate || !startTime || !endTime) {
      addToast('error', 'Missing Fields', 'Please fill all required fields.');
      return;
    }

    if (eventType === BookingEventType.EVENT && !proposalId) {
      addToast('error', 'Proposal Required', 'Events require an approved proposal.');
      return;
    }

    if (new Date(endDate) < new Date(date)) {
      addToast('error', 'Invalid Date', 'End date must be after start date.');
      return;
    }

    setIsSubmitting(true);

    try {
      await bookingService.createBooking({
        venue: parseInt(venueId),
        event_type: eventType,
        purpose,
        description,
        date: ensureISODateFormat(date),
        end_date: ensureISODateFormat(endDate),
        start_time: startTime,
        end_time: endTime,
        attendees: parseInt(attendees),
        proposal: eventType === BookingEventType.EVENT ? parseInt(proposalId) : null,
        banners_required: bannersRequired,
        posters_required: postersRequired,
        display_boards_required: displayBoardsRequired,
        information_desk_required: informationDeskRequired,
        audio_visual_required: audioVisualRequired,
        other_equipment: otherEquipment,
      });

      addToast('success', 'Booking Created', 'Your booking has been submitted');

      // Reset form
      setVenueId(''); setPurpose(''); setDate(''); setEndDate(''); setProposalId('');
      setBannersRequired(0); setPostersRequired(0); setDisplayBoardsRequired(0);
      setInformationDeskRequired(0); setAudioVisualRequired(0); setOtherEquipment('');
      
      // Scroll to top
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const data = (err as { response?: { data?: unknown } })?.response?.data;
      let errorMsg = 'Failed to create booking.';
      if (data && typeof data === 'object') {
        const d = data as Record<string, unknown>;
        if (typeof d.error === 'string') {
          errorMsg = d.error;
        } else if (typeof d.detail === 'string') {
          errorMsg = d.detail;
        } else if (Array.isArray(d.non_field_errors)) {
          errorMsg = (d.non_field_errors as string[]).join(' ');
        } else {
          const fieldErrors = Object.entries(d)
            .filter(([, v]) => Array.isArray(v))
            .map(([k, v]) => `${k}: ${(v as string[]).join(', ')}`)
            .join('; ');
          if (fieldErrors) errorMsg = fieldErrors;
        }
      }
      addToast('error', 'Booking Failed', errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingData) {
    return (
      <div className="flex items-center justify-center min-h-screen text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-950">
        Loading form data...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <PageHeader title="Create Booking" />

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
      Book Your Venue
    </h1>
    <h1 className='text-base md:text-lg text-white'>
      Get your event space secured in just a few simple steps.
    </h1>
    
    
  </div>
</section>



        <main className="max-w-6xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-10">

  <div className="grid md:grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 md:gap-8 lg:gap-10 items-start">
  <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl md:rounded-3xl shadow-sm p-4 md:p-6 lg:p-8">
      <form onSubmit={handleSubmit} className="space-y-6 md:space-y-8">
        
        {/* Section: Event Details */}
        <div className="space-y-4">
          <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
              <ClipboardList size={20} />
              Event Information
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Venue *</label>
              <select value={venueId} onChange={(e) => setVenueId(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 transition-all outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting}>
                <option value="">Select venue</option>
                {venues.map((v) => <option key={v.id} value={v.id}>{v.name} • Capacity {v.capacity}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Event Type *</label>
              <select value={eventType} onChange={(e) => setEventType(parseInt(e.target.value))} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 transition-all outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting}>
                {Object.entries(EVENT_TYPE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          </div>

          {/* Conditional Proposal Field */}
          {eventType === BookingEventType.EVENT && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Proposal *</label>
              <select value={proposalId} onChange={(e) => setProposalId(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 transition-all outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting}>
                <option value="">Select proposal</option>
                {myProposals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {myProposals.length === 0 && <p className="text-xs text-red-500">No proposals found. <Link href="/proposals" className="underline">Create one</Link></p>}
            </div>
          )}
          
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Purpose *</label>
            <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-blue-500 transition-all outline-none text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500" placeholder="Tech Fest Opening Ceremony" disabled={isSubmitting} />
          </div>
        </div>

        {/* Section: Timing */}
        <div className="space-y-4">
          <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
            <CalendarDays size={20} />
            Date & Time
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Start Date *</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
            <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">End Date *</label><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Start Time *</label><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
            <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">End Time *</label><input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
          </div>
        </div>

        {/* Section: Additional Information */}
        <div className="space-y-4">
      <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
            <MessageSquareText size={20} />
            Extra Details
          </h2>
          <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Expected Attendees</label><input type="number" value={attendees} onChange={(e) => setAttendees(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
          <div className="space-y-1.5"><label className="text-sm font-medium text-gray-700 dark:text-gray-200">Additional Details</label><textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none resize-none text-gray-900 dark:text-gray-100" disabled={isSubmitting} /></div>
        </div>

        {/* Section: Equipment Requirements */}
        <div className="space-y-4">
          <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-2 flex items-center gap-2">
            <Package size={20} />
            Equipment Requirements
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            All fields default to 0. This information is reviewed by Administration{isSelectedVenueOutdoor ? ' and Security Head' : ''}.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
            {[
              { label: 'Banners', value: bannersRequired, setter: setBannersRequired },
              { label: 'Posters', value: postersRequired, setter: setPostersRequired },
              { label: 'Display Boards', value: displayBoardsRequired, setter: setDisplayBoardsRequired },
              { label: 'Information Desk', value: informationDeskRequired, setter: setInformationDeskRequired },
              { label: 'Audio / Visual', value: audioVisualRequired, setter: setAudioVisualRequired },
            ].map(({ label, value, setter }) => (
              <div key={label} className="space-y-1.5">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-200">{label}</label>
                <input
                  type="number"
                  min={0}
                  value={value}
                  onChange={(e) => setter(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100"
                  disabled={isSubmitting}
                />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Other Equipment</label>
            <textarea
              rows={2}
              value={otherEquipment}
              onChange={(e) => setOtherEquipment(e.target.value)}
              placeholder="Describe any other equipment or setup needs..."
              className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-xl outline-none resize-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500"
              disabled={isSubmitting}
            />
          </div>
        </div>

        <button type="submit" disabled={isSubmitting} className="w-full bg-blue-500 text-white py-3.5 rounded-xl font-bold hover:bg-blue-600 transition-all shadow-lg shadow-blue-500/20">
          {isSubmitting ? 'Creating Booking...' : 'Create Booking'}
        </button>
      </form>
    </div>

    {/* Sidebar */}
    <aside className="space-y-4 md:space-y-6 lg:sticky lg:top-24">
  <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-sm p-6">
    <h3 className="font-bold text-gray-900 dark:text-white mb-4 md:mb-6">Approval Roadmap</h3>
    <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
      {isSelectedVenueOutdoor
        ? 'Outdoor venues include a final Security Head review.'
        : 'Indoor venues are approved after Administration.'}
    </p>
    
    <div className="space-y-8">
      {/* Step 1: Faculty Advisor */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-md">1</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Faculty Advisor</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Initial verification of your booking request.</p>
      </div>

      {/* Step 2: Student Council */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">2</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Student Council</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Coordination check for venue scheduling.</p>
      </div>

      {/* Step 3: Student Welfare */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">3</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Student Welfare</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Final policy compliance and event approval.</p>
      </div>

      {/* Step 4: Administration */}
      <div className="relative pl-10">
        <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">4</div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Administration</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Administrative clearance and compliance checks.</p>
      </div>

      {isSelectedVenueOutdoor && (
        <div className="relative pl-10">
          <div className="absolute left-0 top-0 w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-200 font-bold flex items-center justify-center text-sm">5</div>
          <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Security Head</h4>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Clearance for event safety and access.</p>
        </div>
      )}
    </div>
  </div>

</aside>
  </div>
</main>

        <style jsx global>{`
          .input { width: 100%; padding: 0.65rem 0.9rem; border-radius: 0.75rem; border: 1px solid #e5e7eb; transition: all 0.2s ease; }
          .input:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.15); }
          .form-label { font-size: 0.85rem; font-weight: 600; color: #374151; }
          .step { width: 22px; height: 22px; font-size: 12px; font-weight: 600; border-radius: 999px; background: #eff6ff; color: #2563eb; display: flex; align-items: center; justify-content: center; }
        `}</style>
    </div>
  );
}

export default function CreateBookingPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-950">
          Loading...
        </div>
      }>
        <CreateBookingForm />
      </Suspense>
    </ProtectedRoute>
  );
}