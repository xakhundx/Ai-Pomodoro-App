/**
 * Central configuration for Focus Arena — AI Pomodoro Workspace by Ammar Akhund.
 */
export const APP_CONFIG = {
  // Creator & Owner Branding
  OWNER_NAME: 'Ammar Akhund',
  OWNER_HANDLE: '@xakhundx',
  OWNER_EMAIL: 'ammar.akhund2017@gmail.com',
  OWNER_LINKEDIN_URL: 'https://linkedin.com/in/ammar-akhund-145b17245/',
  OWNER_GITHUB_URL: 'https://github.com/xakhundx',

  // Email Relay Options for Static Hosting (GitHub Pages):
  // 1) FormSubmit (default, zero key needed — requires clicking the one-time "Activate Form" email on first send).
  //    Optionally replace with the random FormSubmit token string after activation to keep OWNER_EMAIL private.
  FORMSUBMIT_ENDPOINT: '',
  // 2) Optional Web3Forms public access key (free at https://web3forms.com — works across all domains with no per-origin activation).
  WEB3FORMS_ACCESS_KEY: '',

  // Google Form URL for external feedback (can also be set in-app by Owner)
  GOOGLE_FEEDBACK_FORM_URL: '',

  // Optional Google Apps Script Web App URL for anonymous/user activity & feedback logging
  USER_TRACKING_WEBHOOK_URL: '',

  // Privacy-First Anonymous Product Analytics (PostHog — tracks active users without requiring email)
  POSTHOG_KEY: '',
  POSTHOG_HOST: 'https://us.i.posthog.com',

  // Real-Time Online Active Users & Cross-Device Cloud Sync (Supabase Free Tier — NO email required!)
  // Create a free project at https://supabase.com, run supabase_schema.sql, and paste URL + Anon Key:
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  // Real Spotify External App Sync (Spotify OAuth 2.0 PKCE — No client secret needed!)
  // Create a free app at https://developer.spotify.com/dashboard, add your site URL as Redirect URI, and paste Client ID:
  SPOTIFY_CLIENT_ID: '',

  // Optional Serverless Backend Origin (e.g. https://your-app.vercel.app when frontend is static-hosted on GitHub Pages)
  // Powers both `/api/coach` (Gemini 2.5 Flash) AND `/api/create-checkout-session` / `/api/stripe-webhook`!
  API_BASE_URL: '',

  // Optional override specifically for the AI Coach endpoint (defaults to `${API_BASE_URL}/api/coach`)
  COACH_API_URL: '',

  // Stripe Checkout & Billing Portal Configuration
  PRO_CHECKOUT_URL: '',
  PRO_ANNUAL_CHECKOUT_URL: '',
  STRIPE_BILLING_PORTAL_URL: '',
  PRO_PRICE_DISPLAY: '$1.99 / month',
  PRO_ANNUAL_PRICE_DISPLAY: '$14.99 / year',

  // Starting Power Level & Task Reward Constants
  INITIAL_POWER_LEVEL: 0,
  POWER_PER_TASK: 1000,
  POWER_PER_POMODORO: 1000,
  OVER_9000_THRESHOLD: 9000,
};
