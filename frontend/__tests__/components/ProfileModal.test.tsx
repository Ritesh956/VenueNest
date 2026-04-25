import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import { ProfileModal } from '@/components/ProfileModal';
import { axiosInstance } from '@/lib/axios';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

jest.mock('@/lib/avatarUtils', () => ({
  generateAvatarUrl: () => 'https://example.com/avatar.svg',
}));

jest.mock('@/lib/axios', () => ({
  axiosInstance: { post: jest.fn() },
}));

const mockAxiosPost = axiosInstance.post as jest.Mock;
const mockPush = jest.fn();

// ── Fixtures ──────────────────────────────────────────────────────────────────

const baseUser = {
  id: 1,
  username: 'johndoe',
  email: 'john@example.com',
  first_name: 'John',
  last_name: 'Doe',
  role: { id: 2, name: 'ClubMember' },
  registration_id: 'REG123',
  is_active: true,
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Open the change-password section and fill all three fields. */
async function openAndFillPasswordForm(
  current = 'current123',
  newPw = 'newpass123',
  confirm = 'newpass123',
) {
  await userEvent.click(screen.getByRole('button', { name: /change password/i }));
  await userEvent.type(screen.getByPlaceholderText('Enter current password'), current);
  await userEvent.type(screen.getByPlaceholderText('Min. 6 characters'), newPw);
  await userEvent.type(screen.getByPlaceholderText('Repeat new password'), confirm);
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  (useRouter as jest.Mock).mockReturnValue({ push: mockPush });
});

// ── Test suites ───────────────────────────────────────────────────────────────

describe('ProfileModal — rendering', () => {
  it('displays full name, username, email, role, registration ID and active status', () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('@johndoe')).toBeInTheDocument();
    expect(screen.getByText('john@example.com')).toBeInTheDocument();
    expect(screen.getByText('ClubMember')).toBeInTheDocument();
    expect(screen.getByText('REG123')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('shows Inactive when is_active is false', () => {
    render(<ProfileModal user={{ ...baseUser, is_active: false }} onClose={jest.fn()} />);
    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });

  it('hides Registration ID row when field is absent', () => {
    const user = { ...baseUser, registration_id: undefined };
    render(<ProfileModal user={user} onClose={jest.fn()} />);
    expect(screen.queryByText('Registration ID')).not.toBeInTheDocument();
  });

  it('handles a plain string role', () => {
    render(<ProfileModal user={{ ...baseUser, role: 'Admin' }} onClose={jest.fn()} />);
    expect(screen.getByText('Admin')).toBeInTheDocument();
  });

  it('shows a fallback dash when email is empty', () => {
    render(<ProfileModal user={{ ...baseUser, email: '' }} onClose={jest.fn()} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — close behaviour', () => {
  it('calls onClose when the X button is clicked', async () => {
    const onClose = jest.fn();
    render(<ProfileModal user={baseUser} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the backdrop is clicked', async () => {
    const onClose = jest.fn();
    const { container } = render(<ProfileModal user={baseUser} onClose={onClose} />);
    const backdrop = container.querySelector('.absolute.inset-0') as HTMLElement;
    await userEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — change password toggle', () => {
  it('hides the password form by default', () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    expect(screen.queryByPlaceholderText('Enter current password')).not.toBeInTheDocument();
  });

  it('reveals all three inputs when the toggle is clicked', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /change password/i }));
    expect(screen.getByPlaceholderText('Enter current password')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Min. 6 characters')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Repeat new password')).toBeInTheDocument();
  });

  it('collapses the form and clears state when toggled closed', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    const toggle = screen.getByRole('button', { name: /change password/i });

    // Open, trigger a validation error, then close
    await userEvent.click(toggle);
    await userEvent.type(screen.getByPlaceholderText('Min. 6 characters'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(screen.getByText('New password must be at least 6 characters.')).toBeInTheDocument();

    await userEvent.click(toggle); // close
    expect(screen.queryByPlaceholderText('Enter current password')).not.toBeInTheDocument();

    await userEvent.click(toggle); // reopen — error should be gone
    expect(screen.queryByText('New password must be at least 6 characters.')).not.toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — client-side validation', () => {
  it('rejects a new password shorter than 6 characters without calling the API', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm('current123', 'abc', 'abc');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(screen.getByText('New password must be at least 6 characters.')).toBeInTheDocument();
    expect(mockAxiosPost).not.toHaveBeenCalled();
  });

  it('rejects mismatched passwords without calling the API', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm('current123', 'newpass123', 'different123');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(screen.getByText('New passwords do not match.')).toBeInTheDocument();
    expect(mockAxiosPost).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — successful password change', () => {
  it('sends correct payload to the API', async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: { message: 'Password changed. Please log in again.' } });
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => expect(mockAxiosPost).toHaveBeenCalledTimes(1));
    expect(mockAxiosPost).toHaveBeenCalledWith('/auth/change-password/', {
      current_password: 'current123',
      new_password: 'newpass123',
    });
  });

  it('shows the success banner after the API resolves', async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: {} });
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByText(/password changed/i)).toBeInTheDocument()
    );
  });

  it('calls onClose and navigates to /login after the 1500 ms delay', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const onClose = jest.fn();
    mockAxiosPost.mockResolvedValueOnce({ data: {} });

    render(<ProfileModal user={baseUser} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: /change password/i }));
    await user.type(screen.getByPlaceholderText('Enter current password'), 'current123');
    await user.type(screen.getByPlaceholderText('Min. 6 characters'), 'newpass123');
    await user.type(screen.getByPlaceholderText('Repeat new password'), 'newpass123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByText(/password changed/i)).toBeInTheDocument()
    );

    // No redirect before the timer fires
    expect(mockPush).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(1500));
    expect(onClose).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/login');

    jest.useRealTimers();
  });

  it('disables the submit button after success so it cannot be double-submitted', async () => {
    mockAxiosPost.mockResolvedValueOnce({ data: {} });
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /update password/i })).toBeDisabled()
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — API error handling', () => {
  it('displays the server error message when current password is wrong', async () => {
    mockAxiosPost.mockRejectedValueOnce({
      response: { data: { error: 'Current password is incorrect.' } },
    });
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByText('Current password is incorrect.')).toBeInTheDocument()
    );
  });

  it('shows a fallback error when the server returns no message', async () => {
    mockAxiosPost.mockRejectedValueOnce({});
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByText('Failed to change password.')).toBeInTheDocument()
    );
  });

  it('re-enables the submit button after an error so the user can retry', async () => {
    mockAxiosPost.mockRejectedValueOnce({ response: { data: { error: 'Wrong.' } } });
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /update password/i })).not.toBeDisabled()
    );
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — loading state', () => {
  it('shows "Updating…" and disables the button while the API call is in flight', async () => {
    let resolvePost!: (val: unknown) => void;
    mockAxiosPost.mockReturnValueOnce(new Promise(r => { resolvePost = r; }));

    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openAndFillPasswordForm();
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /updating/i })).toBeDisabled()
    );

    // Resolve to prevent dangling state
    await act(async () => { resolvePost({ data: {} }); });
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ProfileModal — show/hide password toggles', () => {
  async function openForm() {
    await userEvent.click(screen.getByRole('button', { name: /change password/i }));
  }

  it('toggles current password field type', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openForm();
    const input = screen.getByPlaceholderText('Enter current password');
    expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: /toggle current password visibility/i }));
    expect(input).toHaveAttribute('type', 'text');

    await userEvent.click(screen.getByRole('button', { name: /toggle current password visibility/i }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('toggles new password field type', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openForm();
    const input = screen.getByPlaceholderText('Min. 6 characters');
    expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: /toggle new password visibility/i }));
    expect(input).toHaveAttribute('type', 'text');
  });

  it('toggles confirm password field type', async () => {
    render(<ProfileModal user={baseUser} onClose={jest.fn()} />);
    await openForm();
    const input = screen.getByPlaceholderText('Repeat new password');
    expect(input).toHaveAttribute('type', 'password');

    await userEvent.click(screen.getByRole('button', { name: /toggle confirm password visibility/i }));
    expect(input).toHaveAttribute('type', 'text');
  });
});
