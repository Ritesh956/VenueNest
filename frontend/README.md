# VenueNest Frontend - Venue Booking System

A modern React/Next.js frontend for managing venue bookings, proposals, and approval workflows.

## 📋 Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Design System](#design-system)
- [Project Structure](#project-structure)
- [Key Features](#key-features)
- [Authentication Flow](#authentication-flow)
- [User Workflows](#user-workflows)
- [API Integration](#api-integration)
- [Components & Hooks](#components--hooks)
- [State Management](#state-management)
- [Development Guide](#development-guide)
- [Troubleshooting](#troubleshooting)

## 🎯 Overview

VenueNest is a comprehensive venue booking platform that allows users to:
- Browse available venues
- Submit event proposals for approval
- Create bookings for events, practices, or GBMs
- Track booking approvals through multiple stages
- Receive notifications on booking status changes

The system supports role-based workflows with different approval stages depending on user roles (faculty advisor, council head, student welfare team, etc.).

## 📦 Prerequisites

- **Node.js**: 18+ (check with `node --version`)
- **pnpm**: 8+ (install with `npm install -g pnpm`)
- **Backend**: Running Django backend on `http://localhost:8000`
- **Modern Browser**: Chrome, Safari, Firefox, or Edge

## 🚀 Installation

### 1. Clone and Navigate

```bash
cd rooombooking/frontend
```

### 2. Install Dependencies

```bash
pnpm install
```

This installs all packages specified in `package.json`:
- **Next.js 16**: React framework with App Router
- **React 19**: UI library
- **Tailwind CSS 4**: Utility-first styling
- **Axios 1.13**: HTTP client
- **TypeScript 5**: Type safety

### 3. Start Development Server

```bash
pnpm dev
```

The frontend will be available at `http://localhost:3000`

### 4. Build for Production

```bash
pnpm build
pnpm start
```

## 🎨 Design System

VenueNest features a **modern, accessible design system** supporting both Light and Dark modes. The system prioritizes clarity, hierarchy, and micro-interactions.

### Key Design Principles

✨ **Theme-Aware**: Full Light/Dark mode support with WCAG AA contrast compliance (4.5:1)
🎯 **Hierarchy**: Intentional use of color, typography, and spacing
⚡ **Motion**: Subtle animations that feel natural and responsive
♿ **Accessible**: High contrast palettes and semantic color usage

### Design System Documentation

For complete details on colors, typography, spacing, components, and theme implementation, see [**DESIGN_SYSTEM.md**](DESIGN_SYSTEM.md).

**Quick Reference:**
- **Theme Toggle**: Use the moon/sun icon in the navbar to switch themes
- **Colors**: Semantic naming system (Primary, Success, Warning, Error, Info)
- **Typography**: 7-level scale from 12px (xs) to 30px (3xl)
- **Spacing**: 4px base unit with consistent scale (xs, sm, md, lg, xl, 2xl, 3xl, 4xl)
- **Components**: Cards, buttons, inputs, badges all support both themes

### Enabling Dark Mode

Dark mode is enabled by default and uses the system preference. Users can manually toggle via the theme button in the navbar:

```tsx
import { ThemeToggle } from '@/components/ThemeToggle';

// Add to navbar
<ThemeToggle />
```

## 📁 Project Structure

```
frontend/
├── app/                           # Next.js App Router pages
│   ├── layout.tsx                # Root layout with providers
│   ├── page.tsx                  # Home page (redirects to dashboard/login)
│   ├── login/page.tsx            # Login page
│   ├── dashboard/page.tsx        # Main dashboard with quick actions
│   ├── venues/page.tsx           # Browse all venues
│   ├── proposals/page.tsx        # Create/submit proposals
│   ├── bookings/page.tsx         # Create bookings
│   ├── my-bookings/page.tsx      # View personal bookings
│   ├── approvals/page.tsx        # Approval dashboard (for approvers)
│   └── globals.css               # Global styles and animations
│
├── components/                    # Reusable React components
│   ├── ProtectedRoute.tsx        # Auth-gated route wrapper
│   ├── Navbar.tsx                # Global navigation bar
│   ├── NotificationBell.tsx      # Notification dropdown
│   ├── ToastContainer.tsx        # Toast notification display
│
├── context/                       # React Context for global state
│   ├── AuthContext.tsx           # Authentication state management
│   ├── ToastContext.tsx          # Toast notification management
│
├── hooks/                         # Custom React hooks
│   ├── useAuth.ts                # Access auth context
│   ├── useToast.ts               # Access toast context
│
├── services/                      # API integration layer
│   ├── bookingService.ts         # Booking CRUD operations
│   ├── proposalService.ts        # Proposal CRUD operations
│   ├── venueService.ts           # Venue queries
│   ├── notificationService.ts    # Notification queries
│
├── lib/                          # Utility functions
│   └── axios.ts                  # Axios instance with CSRF handling
│
├── package.json                  # Dependencies and scripts
├── tsconfig.json                 # TypeScript configuration
├── tailwind.config.js            # Tailwind CSS config
├── next.config.ts                # Next.js config
└── README.md                     # This file
```

## ✨ Key Features

### 🔐 Session-Based Authentication
- CSRF token protection for secure requests
- Automatic session persistence via browser cookies
- Auto-logout on token expiration
- Protected routes that redirect unauthenticated users to login

### 📍 Venue Management
- Browse all available venues with capacity info
- Filter by booking policies (single/multiple bookings allowed)
- Real-time availability display

### 📝 Proposal System
- Submit event proposals with date, time, and attendees
- Track proposal status (pending/approved)
- Conditional booking: Event-type bookings require approved proposals
- Notifications when proposals are reviewed

### 📅 Booking Workflows
- **Practice Bookings**: No proposal required
- **GBM Bookings**: No proposal required
- **Event Bookings**: Requires approved proposal
- Multi-stage approval flows based on user roles
- Approval history with comments
- Cancel bookings anytime

### ✅ Approval Dashboard
- View pending bookings requiring approval
- Expandable cards showing booking details
- Stage-based workflow progression
- Optional approval comments
- Real-time approval history

### 🔔 Notifications
- Real-time notification bell with unread count badge
- 10-second polling for new notifications
- Mark notifications as read
- Toast feedback for all user actions
- Auto-dismissing success/error messages

## 🔐 Authentication Flow

```
┌─────────────────────────────────────────────────────────────┐
│ 1. User visits http://localhost:3000                        │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. App Router calls root layout (app/layout.tsx)            │
│    - Wraps with AuthProvider                                │
│    - Renders Navbar and ToastContainer                      │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. AuthContext.useEffect triggers on mount                  │
│    - Calls lib/axios initCSRFToken()                        │
│    - Fetches GET /api/v1/auth/csrf/                         │
│    - Sets csrftoken cookie from response header             │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. AuthContext calls fetchMe()                              │
│    - Sends GET /api/v1/auth/me/ (with CSRF token)           │
│    - Session cookies sent automatically                     │
└─────────────────────────────────────────────────────────────┘
                              ↓
                     ┌────────┴────────┐
                     ↓                 ↓
        ┌──────────────────┐   ┌──────────────────┐
        │ Session Active   │   │ Session Expired  │
        │ (200 response)   │   │ (401 response)   │
        └──────────────────┘   └──────────────────┘
                 ↓                       ↓
        Redirect to /dashboard    Redirect to /login
               │                          │
               ├─→ show ProtectedRoute ───┤
                   allows access
```

### Login Process

```
User enters credentials (username, password)
                   ↓
        POST /api/v1/auth/login/
        + X-CSRFToken header (from cookie)
        + Content-Type: application/json
                   ↓
        Backend validates credentials
                   ↓
    ┌──────────────┴───────────────┐
    ↓                              ↓
 Success (200)                 Failure (400/401)
    │                              │
    ├─→ Session cookie set    └─→ Toast error shown
    ├─→ AuthContext updates       User stays on login
    └─→ Redirect to /dashboard
```

## 🔄 User Workflows

### Workflow 1: Create a Booking (Event Type)

```
┌─ Login with credentials (admin / VenueNest@2026)
│
├─ Click "Create Booking" card on dashboard
│
├─ Select venue from dropdown
│
├─ Choose Event Type: "Event"
│
├─ Proposal selector appears
│   └─ Select from pending or approved proposals
│
├─ Fill in: date range, time range, attendees, description
│
├─ Click "Create Booking"
│   └─ POST /api/v1/booking/create/
│   └─ Success: Toast "Booking Created"
│
├─ Booking enters approval workflow
│   ├─ Stage 1: Faculty Advisor approval
│   ├─ Stage 2: Council Head approval (if configured)
│   └─ Stage 3: Final approval by Student Welfare
│
└─ View in "My Bookings" with approval history
```

### Workflow 2: Submit Proposal and Get Approved

```
┌─ Click "Submit Proposal" on dashboard
│
├─ Fill form:
│   ├─ Proposal Name
│   ├─ Description
│   ├─ Date & Time
│   ├─ Duration (in minutes)
│   └─ Expected Attendees
│
├─ Click "Submit Proposal"
│   └─ POST /api/v1/proposals/create/
│   └─ Success: Toast "Proposal Created"
│       Form resets
│
├─ Proposal Status: Pending
│   └─ Waiting for Student Welfare review
│
├─ You receive notification when reviewed
│   └─ Click notification bell to see update
│
└─ Proposal Status: Approved
    └─ Now eligible for event bookings
```

### Workflow 3: Approve Pending Bookings (Admin)

```
┌─ Login as faculty_ad or council_head
│
├─ Click "Approvals" on navbar
│   └─ GET /api/v1/booking-approval/pending/
│       Shows all bookings at current user's stage
│
├─ For each booking:
│   ├─ View summary (requester, venue, dates, attendees)
│   ├─ Click "Show Details & Approve" to expand
│   ├─ See full description and approval history
│   ├─ Add optional comment
│   ├─ Click "Approve" or "Reject"
│   │   └─ POST /api/v1/booking-approval/approve/ (or reject)
│   └─ Success: Toast "Booking Approved"
│
├─ Booking moves to next approval stage
│   └─ Next approver sees it in their pending list
│
└─ Final approval → Booking status: APPROVED
```

### Workflow 4: Receive Notifications

```
┌─ Notification bell shows in navbar (top-right)
│
├─ Every 10 seconds:
│   └─ GET /api/v1/notifications/
│      Fetches unread notifications
│
├─ Unread count badge shows on bell
│   Example: 🔔 (2) = 2 unread
│
├─ Click bell to open dropdown
│   └─ Shows up to 10 most recent notifications
│   └─ Each notification shows:
│       ├─ Message title
│       ├─ Timestamp
│       └─ Read/Unread indicator (blue dot)
│
├─ Click notification to mark as read
│   └─ PUT /api/v1/notifications/{id}/mark-as-read/
│   └─ Blue dot disappears
│
└─ Click outside dropdown to close
```

## 🔌 API Integration

### Backend Base URL
- Development: `http://localhost:8000/api/v1`
- All requests include `withCredentials: true` for session cookies
- CSRF token automatically injected from cookies

### Authentication Endpoints
```
POST   /api/v1/auth/login/              # Login with credentials
POST   /api/v1/auth/logout/             # Logout (destroy session)
GET    /api/v1/auth/me/                 # Get current user
GET    /api/v1/auth/csrf/               # Initialize CSRF token
```

### Booking Endpoints
```
POST   /api/v1/booking/create/          # Create new booking
GET    /api/v1/booking/my-bookings/     # Get user's bookings
GET    /api/v1/booking-approval/pending/ # Get pending approvals
POST   /api/v1/booking-approval/approve/  # Approve booking
POST   /api/v1/booking-approval/reject/   # Reject booking
POST   /api/v1/booking/cancel/          # Cancel booking
```

### Proposal Endpoints
```
POST   /api/v1/proposals/create/        # Create proposal
GET    /api/v1/proposals/my-proposals/  # Get user's proposals
```

### Venue Endpoints
```
GET    /api/v1/venue/                   # List all venues
GET    /api/v1/venue/{id}/              # Get venue details
```

### Notification Endpoints
```
GET    /api/v1/notifications/           # Get user notifications
PUT    /api/v1/notifications/{id}/mark-as-read/  # Mark as read
```

## 🧩 Components & Hooks

### Components

#### `ProtectedRoute` (components/ProtectedRoute.tsx)
Wraps pages to ensure only authenticated users can access them.
```typescript
<ProtectedRoute>
  <Dashboard />
</ProtectedRoute>
```
- Checks `useAuth().isAuthenticated`
- Redirects to `/login` if not authenticated
- Shows loading spinner while checking auth state

#### `Navbar` (components/Navbar.tsx)
Global navigation displayed on all pages (fixed at top).
- Logo/Brand (links to dashboard)
- Navigation links: Venues, Bookings, My Bookings, Approvals
- NotificationBell component
- User menu dropdown (shows name, avatar, logout)

#### `NotificationBell` (components/NotificationBell.tsx)
Notification bell with dropdown menu (in navbar).
- Badge shows unread count
- Polls backend every 10 seconds
- Dropdown shows last 10 notifications
- Click to mark as read
- Click outside to close

#### `ToastContainer` (components/ToastContainer.tsx)
Displays toast notifications in fixed position (top-right).
- Supports 4 types: success (green), error (red), warning (orange), info (blue)
- Auto-dismisses after 4 seconds
- Shows close button for manual dismiss
- Smooth fade and slide animations

### Hooks

#### `useAuth()` (hooks/useAuth.ts)
Access authentication context from any component.
```typescript
const { user, isAuthenticated, isLoading, login, logout } = useAuth();
```
- `user`: Current user object (`{ username, name, email, role, ... }`)
- `isAuthenticated`: Boolean flag
- `isLoading`: Loading state during auth check
- `login(username, password)`: Login function
- `logout()`: Logout function

#### `useToast()` (hooks/useToast.ts)
Show toast notifications from any component.
```typescript
const { addToast } = useToast();
addToast('success', 'Title', 'Message');
```
- `addToast(type, title, message)` - type: 'success' | 'error' | 'warning' | 'info'

## 🎯 State Management

### AuthContext
**File**: `context/AuthContext.tsx`

Manages authentication state globally.

```typescript
// State
const [user, setUser] = useState<User | null>(null);
const [isAuthenticated, setIsAuthenticated] = useState(false);
const [isLoading, setIsLoading] = useState(true);

// On Mount: Restore session from cookies
useEffect(() => {
  initCSRFToken();  // Get CSRF token
  fetchMe();        // Check if session is valid
}, []);

// Login
async login(username, password) {
  POST /api/v1/auth/login/ with credentials
  Set user in state
  Redirect to /dashboard
}

// Logout
async logout() {
  POST /api/v1/auth/logout/
  Clear user state
  Redirect to /login
}
```

### ToastContext
**File**: `context/ToastContext.tsx`

Manages toast notifications globally.

```typescript
// State
const [toasts, setToasts] = useState<Toast[]>([]);

// Add Toast
addToast(type, title, message) {
  Create new Toast object with unique ID
  Add to toasts array
  Auto-remove after 4 seconds
}

// Remove Toast
removeToast(id) {
  Filter out toast from array
}
```

## 📚 Development Guide

### Adding a New Page

1. Create file: `app/new-feature/page.tsx`
2. Wrap with `ProtectedRoute` if auth required
3. Import `useToast` for user feedback
4. Use service layer for API calls
5. Add navigation link to Navbar

Example:
```typescript
'use client';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';

export default function NewFeaturePage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const handleAction = async () => {
    try {
      // Do something
      addToast('success', 'Done', 'Action completed!');
    } catch (err) {
      addToast('error', 'Error', 'Something went wrong');
    }
  };

  return (
    <ProtectedRoute>
      {/* Your content */}
    </ProtectedRoute>
  );
}
```

### Making API Calls

Use the service layer (not direct axios calls):

```typescript
// ✅ Correct: Use service
import { bookingService } from '@/services/bookingService';
const bookings = await bookingService.getMyBookings();

// ❌ Avoid: Direct axios
import axios from 'axios';
const { data } = await axios.get('/api/v1/booking/my-bookings/');
```

### Adding Toast Notifications

```typescript
import { useToast } from '@/hooks/useToast';

const { addToast } = useToast();

// Success (green)
addToast('success', 'Saved', 'Your changes have been saved');

// Error (red)
addToast('error', 'Error', 'Failed to save. Please try again.');

// Warning (orange)
addToast('warning', 'Warning', 'This action cannot be undone');

// Info (blue)
addToast('info', 'Info', 'Here is some information');
```

### Debugging

1. **Check Browser DevTools Console** for errors
2. **React DevTools** to inspect component state
3. **Network tab** to see API requests/responses
4. **Application tab** to check cookies and session storage

### Environment Variables

Create `.env.local` (if needed for future config):
```
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
```

## 🐛 Troubleshooting

### Session Not Persisting
**Problem**: User logs in but gets redirected to login on page refresh
**Solution**: 
- Check backend is running on `http://localhost:8000`
- Check browser cookies are enabled
- Clear cookies and try logging in again
- Check Network tab to see if CSRF token is being set

### 401 Unauthorized Errors
**Problem**: API calls returning 401
**Solution**:
- Session may have expired - login again
- Check if X-CSRFToken header is being sent (Network tab)
- Verify backend session is valid: `GET /api/v1/auth/me/`

### Toasts Not Showing
**Problem**: No notification feedback when actions complete
**Solution**:
- Check `app/layout.tsx` includes `<ToastProvider>`
- Check page imports `useToast` hook correctly
- Check console for errors calling `addToast()`

### Notifications Not Updating
**Problem**: Notification bell doesn't show new notifications
**Solution**:
- Check backend is running and accessible
- Check notification endpoint: `GET /api/v1/notifications/`
- Try force refresh `Cmd+Shift+R` to clear cache

### Build Errors
```bash
# Install missing dependencies
pnpm install

# Clean build cache
rm -rf .next

# Try building again
pnpm build
```

### Types Not Working
```bash
# Regenerate type definitions
pnpm dev

# If issues persist, check tsconfig.json
cat tsconfig.json
```

## 📱 Browser Support

- ✅ Chrome 90+
- ✅ Safari 14+
- ✅ Firefox 88+
- ✅ Edge 90+

## 📖 Additional Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [Tailwind CSS Docs](https://tailwindcss.com)
- [Axios Documentation](https://axios-http.com)

## 🤝 Contributing

When making changes:
1. Keep components small and focused
2. Use TypeScript for type safety
3. Add error handling with toast notifications
4. Test in multiple browsers
5. Check that all pages work with session persistence

## 📄 License

This project is part of VenueNest venue booking system.

---

**Last Updated**: March 2026
**Frontend Stack**: Next.js 16, React 19, Tailwind CSS 4, Axios
