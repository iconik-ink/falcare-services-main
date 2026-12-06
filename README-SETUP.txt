FALCARE WORKERS COMMUNITY CHAT
==============================

WHAT IS INCLUDED
- worker-chat.html: private worker discussion area with channels, replies and reporting
- admin-chat.html: admin moderation dashboard (suspend/reinstate/remove access, resolve reports, delete messages)
- css/chat.css: responsive Falcare purple styling
- js/supabase.js: Supabase project configuration
- js/worker-chat.js and js/admin-chat.js: chat and moderation behavior
- supabase-schema.sql: database tables, triggers and Row Level Security policies

IMPORTANT ABOUT YOUR CURRENT auth.js
Your uploaded auth.js is a Google Identity Services gate that decodes the Google credential in the browser and stores an email/session object in localStorage. It does not create a server-verified Supabase session. A browser-stored email is not safe proof of identity and must not be used to authorize private multi-user chat or admin actions.

For this first working version, the chat pages use Supabase Auth's Google provider sign-in. This is separate from the existing auth.js login until the site's authentication is migrated. Do NOT add the existing auth.js script to these two chat pages. Your existing index/dashboard pages remain unchanged.

SETUP
1. Create a Supabase project at https://supabase.com.
2. In Supabase -> SQL Editor, run the complete supabase-schema.sql file.
3. In Supabase -> Authentication -> Providers, enable Google.
4. Configure the Google OAuth client in Google Cloud. Add the Supabase callback URL shown in Supabase's Google provider settings to the authorized redirect URIs in Google Cloud. Add your website origin to Supabase Auth URL Configuration / Redirect URLs.
5. Open js/supabase.js and replace:
   https://YOUR-PROJECT.supabase.co
   YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   with your project's Project URL and anon/publishable key. Never use a service_role key in frontend code.
6. Host the folder on the same website origin as your existing site. Keep css/ and js/ folders alongside the two HTML pages.
7. Sign in once at worker-chat.html using the Google account you intend to administer. The database trigger creates its profile.
8. In Supabase SQL Editor, promote your own account:
   update public.profiles set role='admin' where email='YOUR-ADMIN-EMAIL';
   Replace the email with your exact Google account email.
9. Reload admin-chat.html. Other people who sign in will be assigned the worker role by default.

ADDING LINKS TO YOUR EXISTING SITE
Add a link to worker-chat.html in the worker dashboard/navigation. Add a link to admin-chat.html only in your admin navigation. The database still checks the admin role, so hiding the link is not the security control.

CURRENT LIMITATIONS / NEXT BUILD STEP
- This is a functional starter chat with four channels, text messages, threaded replies, reports, live refresh, and moderation.
- The worker chat page is currently open to any Google account that can authenticate through the Supabase Google provider and is given a profile. If you need only approved/registered Falcare workers, add an approval/invitation workflow and set new profiles to pending by default before production.
- "Remove access" sets the profile status to removed; it does not delete the user's Google account.
- No image/file uploads, direct messages, reactions, message editing, or audit-log UI are included yet.
- Admin announcements are admin-only at database policy level.
- Supabase RLS is the security boundary. Keep it enabled; never expose service_role credentials.
