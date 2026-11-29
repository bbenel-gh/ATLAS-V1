# Install ATLAS on an Android phone

For pilot and test phones. ATLAS is not on the Play Store. You install it from
a link that the build operator sends you. It takes about 5 minutes on Wi-Fi.

You need: the install link, the phone, and Wi-Fi (the file is large for mobile data).

1. On the phone, open the install link in Chrome. The page shows ATLAS and an **Install** button.
2. Tap **Install**. Chrome downloads a file ending in `.apk`. If Chrome warns that the file might be harmful, tap **Download anyway**. The file comes from our own build.
3. When the download finishes, tap **Open**.
4. If the phone says it cannot install unknown apps, tap **Settings**, turn on **Allow from this source** for Chrome, then press back.
5. Tap **Install**. If Play Protect asks to scan the app, tap **Scan app** or **Install anyway**.
6. Tap **Open**. You should see "Hello ATLAS" and the version number under it.
7. Check the version number matches the one in the message that came with the link.
8. To finish, go back to **Settings**, **Apps**, **Chrome**, **Install unknown apps**, and turn **Allow from this source** off again.

To update to a newer build, repeat the same steps with the new link. The app
updates in place. If the phone says the app is not installed because of a
conflict, tell the build operator before you uninstall anything.

Menu names differ slightly between phone makers. If a step looks different,
look for the closest match, or write what you saw in `ops/BUGS.md`.

## For Bright: AI spend (rule 13, S26)

The app limits AI calls to 120 per pupil per day, and to the global daily cap
in `app_settings.global_daily_ai_cap` (2000 by default) across all pupils.
Neither limit is a money limit. So:

1. In the Anthropic Console, open the spend limits page (under Settings or
   Billing; the menu name can change) and set a monthly spend limit for the
   ATLAS workspace before the Claude key is added to Supabase secrets.
2. Check spend there once a week (Monday). Compare with `ai_usage_daily` in the
   dashboard: calls per job per day, failures, and pupils at the cap.
3. If spend runs ahead of plan, lower the global daily cap rather than the
   per-pupil cap, and record the change in `ops/DECISIONS.md`.

## For Bright: safeguarding alert email (rule 14, S27)

Every safeguarding flag sends an email to the admin within a minute. The email
says "A safeguarding flag needs review in the ATLAS dashboard", the time and
the class. It never holds a pupil's name or words. Until the steps below are
done, alerts are kept and retried, then marked failed in the dashboard, but no
email can go.

1. Make a free account at resend.com with the address that should receive the
   alerts. Until you verify a sending domain, Resend only delivers to that
   account's own address, from `onboarding@resend.dev`. That is enough for
   the pilot.
2. In Resend, make an API key with "Sending access".
3. In your own terminal (never in a chat), for atlas-dev and later production:
   `npx supabase secrets set RESEND_API_KEY=<key> SAFEGUARDING_EMAIL=<address>`
4. Optional, after verifying a domain in Resend:
   `npx supabase secrets set ALERT_FROM="ATLAS <alerts@your-domain>"`
5. `npm run alert:setup` checks the cron job and lists which secrets are set.
6. Name who acts on alerts before the pilot (specs/prd.md section 10).
