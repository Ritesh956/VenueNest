'use client';
// hello
import { formatFullDateIST, formatTimeIST, getRelativeTimeIST } from '@/lib/dateUtils';
import React from 'react';
import { Calendar, Clock, Sparkles } from 'lucide-react';

interface DateCardProps {
  date: Date | string;
  showTime?: boolean;
  variant?: 'compact' | 'expanded';
  icon?: 'calendar' | 'clock' | 'sparkle';
  className?: string;
}

export const DateCard: React.FC<DateCardProps> = ({
  date,
  showTime = true,
  variant = 'compact',
  icon = 'calendar',
  className = '',
}) => {
  const fullDate = formatFullDateIST(date);
  const timeIST = formatTimeIST(date);
  const relativeTime = getRelativeTimeIST(date);

  const iconComponent = () => {
    switch (icon) {
      case 'clock':
        return <Clock className="w-4 h-4" />;
      case 'sparkle':
        return <Sparkles className="w-4 h-4" />;
      default:
        return <Calendar className="w-4 h-4" />;
    }
  };

  if (variant === 'expanded') {
    return (
      <div className={`bg-white dark:bg-gray-900 rounded-lg p-4 border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow ${className}`}>
        <div className="flex items-start gap-3">
          <div className="mt-1 text-gray-600 dark:text-gray-400 flex-shrink-0">
            {iconComponent()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-gray-900 dark:text-white">{fullDate}</div>
            {showTime && (
              <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {timeIST}
              </div>
            )}
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-2 italic">
              {relativeTime}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Compact variant
  return (
    <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-gray-900 rounded-full border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:shadow-md transition-shadow ${className}`}>
      <span className="text-gray-500 dark:text-gray-400">{iconComponent()}</span>
      <span className="whitespace-nowrap">{fullDate}</span>
      {showTime && (
        <>
          <span className="text-gray-300 dark:text-gray-600">•</span>
          <span className="whitespace-nowrap">{timeIST}</span>
        </>
      )}
    </div>
  );
};

/**
 * Cute time badge component
 */
interface TimeHighlightProps {
  date: Date | string;
  className?: string;
  showDate?: boolean;
}

export const TimeHighlight: React.FC<TimeHighlightProps> = ({
  date,
  className = '',
  showDate = true,
}) => {
  const fullDate = formatFullDateIST(date);
  const timeIST = formatTimeIST(date);

  return (
    <div className={`bg-white dark:bg-gray-900 rounded-xl p-4 border-2 border-gray-200 dark:border-gray-700 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          {showDate && (
            <div className="text-sm font-bold text-gray-700 dark:text-gray-200 mb-1 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              {fullDate}
            </div>
          )}
          <div className="text-2xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
            <Clock className="w-6 h-6 text-blue-600" />
            {timeIST}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Timeline event component
 */
interface TimelineEventProps {
  date: Date | string;
  title: string;
  description?: string;
  status?: 'pending' | 'completed' | 'upcoming';
}

export const TimelineEvent: React.FC<TimelineEventProps> = ({
  date,
  title,
  description,
  status = 'upcoming',
}) => {
  const timeIST = formatTimeIST(date);
  const fullDate = formatFullDateIST(date);

  const statusColors = {
    pending: 'bg-yellow-50 border-yellow-300 text-yellow-700 dark:bg-yellow-950/30 dark:border-yellow-700 dark:text-yellow-200',
    completed: 'bg-green-50 border-green-300 text-green-700 dark:bg-green-950/30 dark:border-green-700 dark:text-green-200',
    upcoming: 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/30 dark:border-blue-700 dark:text-blue-200',
  };

  const statusIcons = {
    pending: '⏳',
    completed: '✓',
    upcoming: '→',
  };

  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div className={`w-10 h-10 rounded-full border-2 ${statusColors[status]} flex items-center justify-center font-bold text-sm`}>
          {statusIcons[status]}
        </div>
        <div className="w-0.5 h-12 bg-gray-300 dark:bg-gray-700 mt-2"></div>
      </div>
      <div className="pb-6">
        <h4 className="font-semibold text-gray-800 dark:text-gray-100">{title}</h4>
        <p className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1 mt-1">
          <Calendar className="w-3 h-3" />
          {fullDate}
        </p>
        <p className="text-sm font-medium text-blue-600 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {timeIST}
        </p>
        {description && <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{description}</p>}
      </div>
    </div>
  );
};
