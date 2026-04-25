/**
 * Format date to DD/MM/YYYY format
 */
export const formatDateDDMMYYYY = (date: Date | string): string => {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Format date to "Short Month Day" format (e.g., "Mar 15")
 */
export const formatDateShortMonthDay = (date: Date | string): string => {
  return new Date(date).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
};

/**
 * Format date range display (e.g., "15/03/2026 to 17/03/2026")
 */
export const formatDateRange = (startDate: Date | string, endDate: Date | string): string => {
  return `${formatDateDDMMYYYY(startDate)} to ${formatDateDDMMYYYY(endDate)}`;
};

/**
 * Ensure date is in ISO format (YYYY-MM-DD) for API calls
 */
export const ensureISODateFormat = (date: Date | string): string => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Format date and time in Indian Standard Time
 * Returns: "15 Mar 2026, 2:30 PM IST"
 */
export const formatDateTimeIST = (date: Date | string): string => {
  return new Date(date).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }) + ' IST';
};

/**
 * Format just the time in IST
 * Returns: "2:30 PM IST"
 */
export const formatTimeIST = (date: Date | string): string => {
  return new Date(date).toLocaleString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }) + ' IST';
};

/**
 * Format just the date in IST (DD/MM/YYYY)
 * Returns: "15/03/2026"
 */
export const formatDateIST = (date: Date | string): string => {
  return new Date(date).toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
};

/**
 * Format date for display (e.g., "Tuesday, 15 March 2026")
 */
export const formatFullDateIST = (date: Date | string): string => {
  return new Date(date).toLocaleString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
};

/**
 * Get relative time (e.g., "2 days from now", "3 hours ago")
 */
export const getRelativeTimeIST = (date: Date | string): string => {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
};

/**
 * Convert HH:MM (24-hour) to HH:MM AM/PM format
 * e.g., "14:30" -> "2:30 PM"
 */
export const convertTo12HourFormat = (time: string): string => {
  if (!time) return '';
  const [hours, minutes] = time.split(':');
  const hour = parseInt(hours, 10);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minutes} ${period}`;
};