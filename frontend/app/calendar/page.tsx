'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { bookingService, VenueBooking } from '@/services/bookingService';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';

type ViewType = 'month' | 'week' | 'day';

export default function CalendarPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [viewType, setViewType] = useState<ViewType>('month');
  const [currentDate, setCurrentDate] = useState(new Date());

  useEffect(() => {
    bookingService.getAllBookings().then(setBookings).catch(() => addToast('error', 'Failed to Load', 'Could not load bookings.'));
  }, [user, addToast]);

  const formatDateString = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const getBookingsForDate = (date: Date) => bookings.filter((b) => b.date === formatDateString(date));

  // --- RENDERING VIEWS ---

  const renderMonthView = () => {
    const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
    const firstDay = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
    const days = Array.from({ length: firstDay }, (_, i) => <div key={`empty-${i}`} className='bg-neutral-50/50 dark:bg-neutral-900/30' />);
    
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
      const dayBookings = getBookingsForDate(date);
      const isToday = date.toDateString() === new Date().toDateString();

      days.push(
        <div key={day} className={`min-h-[120px] p-2 border-r border-b border-neutral-100 dark:border-neutral-800 transition-all ${isToday ? 'bg-blue-50/30 dark:bg-blue-950/30' : 'bg-white dark:bg-gray-900'}`}>
          <div className={`text-xs font-bold mb-2 ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-neutral-400 dark:text-neutral-500'}`}>{day}</div>
          <div className='space-y-1'>
            {dayBookings.map((b) => (
              <div key={b.id} className='text-[10px] bg-blue-500/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-200 p-1 rounded truncate font-medium'>{b.venue_name}</div>
            ))}
          </div>
        </div>
      );
    }
    return days;
  };

  const renderWeekView = () => {
    const startOfWeek = new Date(currentDate);
    startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
    return (
      <div className="grid grid-cols-7 border-l border-t border-neutral-100 dark:border-neutral-800">
        {Array.from({ length: 7 }).map((_, i) => {
          const date = new Date(startOfWeek);
          date.setDate(startOfWeek.getDate() + i);
          return (
            <div key={i} className="min-h-[500px] border-r border-b border-neutral-100 dark:border-neutral-800 p-3 bg-white dark:bg-gray-900">
              <div className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase mb-4">{date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</div>
              {getBookingsForDate(date).map(b => (
                <div key={b.id} className="text-[10px] p-2 mb-2 bg-blue-50 dark:bg-blue-950/30 border-l-2 border-blue-500 text-blue-800 dark:text-blue-200 rounded">{b.start_time} - {b.venue_name}</div>
              ))}
            </div>
          );
        })}
      </div>
    );
  };

  const renderDayView = () => (
    <div className="border border-neutral-100 dark:border-neutral-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
      {Array.from({ length: 24 }).map((_, hour) => (
        <div key={hour} className="flex border-b border-neutral-100 dark:border-neutral-800">
          <div className="w-16 p-4 text-[10px] font-bold text-neutral-400 dark:text-neutral-500 bg-neutral-50 dark:bg-gray-800 border-r border-neutral-100 dark:border-neutral-800">{hour}:00</div>
          <div className="flex-1 p-2 grid grid-cols-2 gap-2">
            {bookings.filter(b => parseInt(b.start_time) === hour).map(b => (
              <div key={b.id} className="text-xs p-3 bg-blue-500 text-white rounded-lg font-medium shadow-sm">{b.purpose} @ {b.venue_name}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Calendar" />
      <section className='relative overflow-hidden py-8 md:py-12 px-4 md:px-8 lg:px-12 bg-indigo-500'>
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
    <h1 className='text-3xl md:text-4xl text-white  tracking-tight'>
      Booking Calendar
    </h1>
    <h1 className='text-xl text-white'>
Check venue slots in real-time to find the perfect window for your event.
    </h1>
    
    
  </div>
</section>
      <div className='max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 space-y-6'>
        <div className='bg-white dark:bg-gray-900 rounded-3xl shadow-sm border border-neutral-100 dark:border-neutral-800 overflow-hidden'>
          {/* TOOLBAR */}
          <div className='flex flex-col sm:flex-row sm:flex-wrap items-center justify-between p-3 md:p-4 border-b border-neutral-100 dark:border-neutral-800 gap-3 md:gap-4'>
            <div className='flex bg-neutral-100 dark:bg-gray-800 p-1 rounded-xl'>
              {(['month', 'week', 'day'] as ViewType[]).map((view) => (
                <button key={view} onClick={() => setViewType(view)} className={`px-4 py-1.5 rounded-lg text-xs font-bold capitalize ${viewType === view ? 'bg-black text-white shadow-sm' : 'text-neutral-500 dark:text-neutral-300'}`}>
                  {view}
                </button>
              ))}
            </div>
            <div className='flex items-center gap-4'>
              <h2 className='text-xs md:text-sm font-bold text-neutral-800 dark:text-neutral-200'>{currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}</h2>
              <div className='flex gap-0.5 sm:gap-1'>
                <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() - 1)))} className='p-1.5 md:p-2 hover:bg-neutral-100 dark:hover:bg-gray-800 rounded-lg'><ChevronLeft size={16}/></button>
                <button onClick={() => setCurrentDate(new Date())} className='px-2 md:px-3 py-1.5 text-xs font-bold bg-neutral-900 text-white rounded-lg'>Today</button>
                <button onClick={() => setCurrentDate(new Date(currentDate.setMonth(currentDate.getMonth() + 1)))} className='p-1.5 md:p-2 hover:bg-neutral-100 dark:hover:bg-gray-800 rounded-lg'><ChevronRight size={16}/></button>
              </div>
            </div>
          </div>

          {/* VIEW RENDERER */}
          <div className='p-2 md:p-3 overflow-x-auto'>
            {viewType === 'month' && <div className='grid grid-cols-7 border-l border-t border-neutral-100 dark:border-neutral-800 rounded-xl overflow-hidden min-w-min'>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className='text-[10px] font-bold text-neutral-400 dark:text-neutral-500 uppercase p-2 md:p-4 border-r border-b border-neutral-100 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 w-12 md:w-auto'>{d}</div>)}{renderMonthView()}</div>}
            {viewType === 'week' && renderWeekView()}
            {viewType === 'day' && renderDayView()}
          </div>
        </div>
      </div>
    </>
  );
}