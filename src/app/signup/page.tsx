'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import { trackFunnelEvent } from '../../../lib/funnelTracking';
import { readSignupPrefill } from '../../../lib/mcp/signupLink';

export default function SignupPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState('');
  const [adminFirstName, setAdminFirstName] = useState('');
  const [adminLastName, setAdminLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [startedTracked, setStartedTracked] = useState(false);
  // Set when the person arrived from a link prepared by an AI assistant
  // (see lib/mcp/signupLink.ts): company and first name are pre-filled,
  // everything else - email and password included - is typed here.
  const [fromAssistant, setFromAssistant] = useState(false);

  useEffect(() => {
    const prefill = readSignupPrefill(new URLSearchParams(window.location.search));
    if (prefill.companyName) setCompanyName(prefill.companyName);
    if (prefill.firstName) setAdminFirstName(prefill.firstName);
    setFromAssistant(prefill.fromAssistant);
  }, []);

  const funnelMetadata = fromAssistant ? { via: 'ai_assistant' } : undefined;

  const handleFieldFocus = () => {
    if (startedTracked) return;
    setStartedTracked(true);
    trackFunnelEvent('signup_started', { source: 'marketing_site', metadata: funnelMetadata });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName, adminFirstName, adminLastName, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Something went wrong. Please try again.');
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        throw new Error('Account created, but automatic sign-in failed. Please log in manually.');
      }

      trackFunnelEvent('signup_completed', { source: 'marketing_site', metadata: funnelMetadata });
      // Straight into the setup wizard; it has a "Skip for now" link back
      // to the dashboard for admins who only want to recruit on Free.
      router.push(`/jobs/${data.slug}/onboarding`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-100 p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-1">Create your HRInno account</h1>
        <p className="text-slate-500 text-sm mb-6">
          Start posting jobs and using the Job Assistant right away, free.
        </p>

        {fromAssistant && (
          <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-3 mb-4 text-sm">
            Your assistant filled in some details for you. Check them, then add your work email and choose a
            password. Nothing is created until you click Create account.
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" onFocus={handleFieldFocus}>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Company name</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Your first name</label>
              <input
                type="text"
                required
                value={adminFirstName}
                onChange={(e) => setAdminFirstName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Your last name</label>
              <input
                type="text"
                required
                value={adminLastName}
                onChange={(e) => setAdminLastName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Work email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <p className="text-xs text-slate-400 mt-1">At least 8 characters.</p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-brand-600 hover:bg-brand-700 text-white px-6 py-3 rounded-lg font-medium transition-colors disabled:opacity-50"
          >
            {submitting ? 'Creating your account…' : 'Create account'}
          </button>
        </form>

        <p className="text-xs text-slate-400 mt-6 text-center">
          Time &amp; attendance, absences, performance management, and the AI wellbeing chatbot unlock
          as soon as you finish the short in-app setup and choose a plan. No call needed.
        </p>
      </div>
    </div>
  );
}
