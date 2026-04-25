'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { venueService, Venue } from '@/services/venueService';
import { PageHeader } from '@/components/ui/PageHeader';
import { Users, MapPin, ArrowRight, LayoutGrid, List } from 'lucide-react';

export default function VenuesPage() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewType, setViewType] = useState<'card' | 'list'>('card');

  useEffect(() => {
    venueService.getAllVenues().then((data) => {
      setVenues(data);
      setIsLoading(false);
    });
  }, []);

  const filteredVenues = venues.filter((venue) => {
    const query = searchQuery.toLowerCase();
    return (
      venue.name.toLowerCase().includes(query) ||
      venue.capacity.toString().includes(query)
    );
  });

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">

        <PageHeader
          title="Venues"
        />

        <section className='relative overflow-hidden py-12 md:py-16 px-4 md:px-8 bg-indigo-500 flex flex-col items-center justify-center'>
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
  <div className="relative z-10 w-full max-w-2xl text-center space-y-4 md:space-y-6 px-4">
    <h1 className='text-2xl md:text-4xl text-white tracking-tight'>
      Search your perfect venue.
    </h1>

    {/* Modern Search Bar */}
    <div className="relative group">
      <input
        type="text"
        placeholder="Search for halls, auditoriums, or meeting rooms..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        onKeyPress={(e) => e.key === 'Enter' && setSearchQuery(searchQuery)}
        className="w-full pl-4 md:pl-6 pr-12 md:pr-16 py-3 md:py-4 rounded-xl bg-white dark:bg-gray-900 backdrop-blur-md border border-white/20 dark:border-white/10 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all shadow-lg text-sm md:text-base"
      />
      <button 
        onClick={() => setSearchQuery(searchQuery)}
        className="absolute right-2 top-1/2 -translate-y-1/2 px-3 md:px-6 py-2 bg-[#282828] text-white font-semibold rounded-lg hover:bg-[#323232] transition-colors text-sm"
      >
        Search
      </button>
    </div>
    
  </div>
</section>

        <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-6 md:py-10">

          {/* Results Info and View Toggle */}
          {!isLoading && (
            <div className="mb-6 md:mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 md:gap-4">
              <div className="text-xs md:text-sm text-gray-600 dark:text-gray-300">
                {searchQuery ? (
                  <p>Found <span className="font-semibold text-gray-900 dark:text-white">{filteredVenues.length}</span> venue{filteredVenues.length !== 1 ? 's' : ''} matching &quot;{searchQuery}&quot;</p>
                ) : (
                  <p>Showing all <span className="font-semibold text-gray-900 dark:text-white">{venues.length}</span> venue{venues.length !== 1 ? 's' : ''}</p>
                )}
              </div>
              
              {/* View Toggle */}
              <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-900 rounded-lg p-1">
                <button
                  onClick={() => setViewType('card')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-md font-medium text-sm transition-all ${
                    viewType === 'card'
                      ? 'bg-gray-900 text-white shadow-sm dark:bg-gray-950 dark:text-white'
                      : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid size={16} />
                  Card
                </button>
                <button
                  onClick={() => setViewType('list')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-md font-medium text-sm transition-all ${
                    viewType === 'list'
                      ? 'bg-gray-900 text-white shadow-sm dark:bg-gray-950 dark:text-white'
                      : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                  }`}
                >
                  <List size={16} />
                  List
                </button>
              </div>
            </div>
          )}

          {/* Card View */}
          {viewType === 'card' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 md:gap-7">
              {isLoading
                ? [...Array(6)].map((_, i) => (
                    <div key={i} className="h-80 rounded-3xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 animate-pulse" />
                  ))
                : filteredVenues.length > 0
                ? filteredVenues.map((venue) => (
                    <div
                      key={venue.id}
                      className="group flex flex-col h-full bg-white dark:bg-gray-900 p-8 rounded-3xl border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                    >
                    <div className="mb-3 md:mb-4">
                        <span className="flex items-center gap-1 w-fit text-xs mb-2 md:mb-4 bg-blue-50 dark:bg-blue-950 px-2 py-1 rounded-full text-blue-500 dark:text-blue-200">
                          <Users size={12} />
                          {venue.capacity}
                        </span>
                        <h3 className="text-lg md:text-xl font-bold text-gray-900 dark:text-white leading-tight group-hover:text-gray-700 dark:group-hover:text-gray-200 transition">
                          {venue.name}
                        </h3>
                        <div className="items-center gap-4 mt-3 text-sm font-medium text-gray-900 dark:text-gray-200">
                          <span className="flex items-center gap-1 truncate">
                            <MapPin size={12} className="text-gray-900 dark:text-gray-300" />
                            {venue.address}
                          </span>
                        </div>
                      </div>

                      <div className="flex-grow mb-6 md:mb-8 mt-2">
                        <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-3">
                          {venue.description || "No specific details provided for this venue."}
                        </p>
                      </div>

                      <Link
                        href={`/bookings?venueId=${venue.id}&venueName=${encodeURIComponent(venue.name)}`}
                        className="relative overflow-hidden inline-flex items-center justify-between w-full py-3.5 px-4 bg-blue-500 text-white rounded-xl font-semibold text-sm transition-all duration-300 group/btn hover:bg-blue-500"
                      >
                        <span className="absolute inset-0 pointer-events-none opacity-0 group-hover/btn:opacity-10">
                          <span className="absolute -left-40 top-0 h-full w-40 bg-white skew-x-12 group-hover/btn:animate-[shine_1.1s_forwards]" />
                        </span>
                        Book Venue
                        <ArrowRight size={16} className="group-hover/btn:translate-x-1 transition-transform duration-300" />
                      </Link>
                    </div>
                  ))
                : (
                    <div className="col-span-full text-center py-16">
                      <p className="text-lg text-gray-600 dark:text-gray-300 mb-2">No venues found</p>
                      <p className="text-sm text-gray-400 dark:text-gray-500">Try adjusting your search terms</p>
                      <button
                        onClick={() => setSearchQuery('')}
                        className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-500 transition-colors"
                      >
                        Clear Search
                      </button>
                    </div>
                  )}
            </div>
          )}

          {/* List View */}
          {viewType === 'list' && (
            <div className="space-y-2 md:space-y-3">
              {isLoading
                ? [...Array(6)].map((_, i) => (
                    <div key={i} className="h-20 rounded-xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 animate-pulse" />
                  ))
                : filteredVenues.length > 0
                ? filteredVenues.map((venue) => (
                    <div
                      key={venue.id}
                      className="group flex items-center justify-between gap-6 bg-white dark:bg-gray-900 p-6 rounded-xl border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-gray-200 dark:hover:border-gray-700 transition-all duration-300"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-lg font-bold text-gray-900 dark:text-white group-hover:text-gray-700 dark:group-hover:text-gray-200 transition truncate">
                            {venue.name}
                          </h3>
                          <span className="flex items-center gap-1 text-xs bg-blue-50 dark:bg-blue-950 px-2.5 py-1 rounded-full text-blue-600 dark:text-blue-200 font-semibold whitespace-nowrap">
                            <Users size={12} />
                            {venue.capacity}
                          </span>
                        </div>
                        
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mb-2 text-sm text-gray-600 dark:text-gray-300">
                          <span className="flex items-center gap-1 truncate">
                            <MapPin size={14} className="text-gray-400 dark:text-gray-500 flex-shrink-0" />
                            {venue.address}
                          </span>
                        </div>
                        
                        {venue.description && (
                          <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-1">
                            {venue.description}
                          </p>
                        )}
                      </div>

                      <Link
                        href={`/bookings?venueId=${venue.id}&venueName=${encodeURIComponent(venue.name)}`}
                        className="flex items-center gap-2 px-5 py-2.5 bg-blue-500 text-white rounded-lg font-semibold text-sm hover:bg-blue-500 transition-all duration-300 whitespace-nowrap flex-shrink-0"
                      >
                        Book
                        <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform duration-300" />
                      </Link>
                    </div>
                  ))
                : (
                    <div className="text-center py-16">
                      <p className="text-lg text-gray-600 dark:text-gray-300 mb-2">No venues found</p>
                      <p className="text-sm text-gray-400 dark:text-gray-500">Try adjusting your search terms</p>
                      <button
                        onClick={() => setSearchQuery('')}
                        className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-500 transition-colors"
                      >
                        Clear Search
                      </button>
                    </div>
                  )}
            </div>
          )}
        </main>

        <style jsx global>{`
          @keyframes shine {
            100% {
              left: 200%;
            }
          }
        `}</style>

      </div>
    </ProtectedRoute>
  );
}
