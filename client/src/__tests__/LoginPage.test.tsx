import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '../components/LoginPage';

// Mock the Supabase client module
const { mockSignInWithPassword, mockSignUp } = vi.hoisted(() => ({
    mockSignInWithPassword: vi.fn(),
    mockSignUp: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            signInWithPassword: mockSignInWithPassword,
            signUp: mockSignUp,
            resetPasswordForEmail: vi.fn(),
            signInWithOAuth: vi.fn(),
        },
    },
}));

describe('LoginPage — Password Creation and Use', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('enforces all password criteria during sign-up before enabling the submit button', async () => {
        const user = userEvent.setup();
        mockSignUp.mockResolvedValue({ data: { session: null }, error: null });

        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        // Switch to Sign Up mode
        await user.click(screen.getByRole('button', { name: /sign up/i }));

        const emailInput = screen.getByPlaceholderText(/enter your email/i);
        const passwordInput = screen.getByPlaceholderText('••••••••');
        const submitBtn = screen.getByRole('button', { name: /^sign up$/i });

        await user.type(emailInput, 'crafter@example.com');

        // Weak password: too short, no uppercase, no number, no special char
        await user.type(passwordInput, 'abc');
        expect(screen.getByText('Weak')).toBeInTheDocument();
        expect(submitBtn).toBeDisabled();

        // Partial password: >= 8 chars + uppercase, but missing number and special char
        await user.clear(passwordInput);
        await user.type(passwordInput, 'Minecraft');
        expect(screen.queryByText('Strong')).not.toBeInTheDocument();
        expect(submitBtn).toBeDisabled();

        // Strong password: meets all 4 criteria
        await user.clear(passwordInput);
        await user.type(passwordInput, 'Craft3r!2026');
        expect(screen.getByText('Strong')).toBeInTheDocument();
        expect(submitBtn).toBeEnabled();

        await user.click(submitBtn);

        await waitFor(() => {
            expect(mockSignUp).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: 'crafter@example.com',
                    password: 'Craft3r!2026',
                })
            );
        });

        expect(
            await screen.findByText(/registration successful! please check your email/i)
        ).toBeInTheDocument();
    });

    it('signs in with email and password and toggles password visibility', async () => {
        const user = userEvent.setup();
        mockSignInWithPassword.mockResolvedValue({
            data: {
                user: { id: 'user-1', email: 'player@example.com' },
                session: { access_token: 'tok' },
            },
            error: null,
        });

        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        const passwordInput = screen.getByPlaceholderText('••••••••');
        expect(passwordInput).toHaveAttribute('type', 'password');

        // Verify password visibility toggle works
        await user.click(screen.getByTitle(/show password/i));
        expect(passwordInput).toHaveAttribute('type', 'text');

        await user.type(screen.getByPlaceholderText(/enter your email/i), 'player@example.com');
        await user.type(passwordInput, 'Craft3r!2026');
        await user.click(screen.getByRole('button', { name: /^sign in$/i }));

        await waitFor(() => {
            expect(mockSignInWithPassword).toHaveBeenCalledWith({
                email: 'player@example.com',
                password: 'Craft3r!2026',
            });
        });

        expect(screen.queryByText(/invalid login credentials/i)).not.toBeInTheDocument();
    });

    it('displays an error banner when sign-in credentials are invalid', async () => {
        const user = userEvent.setup();
        mockSignInWithPassword.mockResolvedValue({
            data: { session: null },
            error: { message: 'Invalid login credentials' },
        });

        render(
            <MemoryRouter>
                <LoginPage />
            </MemoryRouter>
        );

        await user.type(screen.getByPlaceholderText(/enter your email/i), 'wrong@example.com');
        await user.type(screen.getByPlaceholderText('••••••••'), 'WrongPass1!');
        await user.click(screen.getByRole('button', { name: /^sign in$/i }));

        expect(await screen.findByText('Invalid login credentials')).toBeInTheDocument();
    });
});