# Launching Folio

Do the steps in order. Folio is useful after step 1; steps 2 and 3 are optional.

## 1. Put the site online (Cloudflare Pages, free)

    ./deploy.sh /path/to/dist-web your-project-name

The script opens Cloudflare sign-in the first time, then prints your `https://….pages.dev` address.
Then check, on each device:

1. Open the address, close it, and open it again. The second visit is the one that used to fail.
2. iPhone: Safari > Share > Add to Home Screen. Mac or Windows: the install icon in Chrome or Edge.
3. Offline & install > Download for offline use. Turn on airplane mode, reopen Folio, and merge two PDFs.
4. Scan & import: photograph a page with "Take a photo". Folio should find its edges, flatten it and remove shadows.
5. Extra tools > Office conversion, then convert one Word file. This is the heaviest test for an iPhone.

## 2. Accounts and private sharing (Supabase, free)

1. Create a project in a region near you. Free projects pause after a week with too little activity.
2. Apply all files in `supabase/migrations/` in name order (`supabase db push`, or the SQL editor).
3. Put the project URL and the **publishable or anon** key in `cloud-config.json` (see
   `cloud-config.example.json`) and build with `--cloud-config cloud-config.json`. Never use a secret or service-role key.
4. Sign-in with Google, which needs no mail service. In Google Cloud create a project, set the audience to External and
   publish the app, then create a Web application client with the redirect address
   `https://PROJECT-REF.supabase.co/auth/v1/callback`. In Supabase, turn on Google under Authentication > Sign In /
   Providers and paste the client ID and secret there. Under URL Configuration set the site URL to
   `https://YOUR-SITE/workspace/` and add the same address to the redirect URLs.
   Email sign-up is hidden unless `email_signup` is true in `cloud-config.json`. Turn that on only after adding your own
   mail service (SMTP) in Supabase: the built-in one only writes to members of your organization.
   For a small private group, add people under Authentication > Users instead and switch off new sign-ups.
5. `supabase functions deploy account --no-verify-jwt` lets people delete their own account. Before inviting others, fill in
   `operator` and `contact` in `cloud-config.json`: this adds the privacy page.
6. Choose usernames in Account & sync and send a harmless file each way.
7. Cleanup of expired files: `supabase functions deploy cleanup --no-verify-jwt`, then run
   `supabase/setup/cleanup_schedule.sql` with your project reference filled in. It runs every hour.
   Without this, transfer space fills up and sending stops.
   `supabase functions deploy link --no-verify-jwt` lets people open encrypted links without an account.

8. Reports and wishes that people send land in the table `folio_feedback`. Read them on the Reports page in
   Folio: add your account once in the SQL editor with `insert into public.folio_admins values('<your user id>');`
   (the id is under Authentication > Users). Nobody else sees the page.

To show your own address instead of `PROJECT-REF.supabase.co` on Google's sign-in page, add
`https://YOUR-SITE/workspace/` to the redirect addresses of the same Google client and put its public client ID into
`cloud-config.json` as `google_client_id`. The secret never goes there. Do this a day before people use a
new address: Google needs from 5 minutes to a few hours, and until then some sign-ins fail with `redirect_uri_mismatch`. To show your app's name and logo, Google has to
verify the brand (free): confirm the site in Search Console, for example with `google_verification` in
`cloud-config.json`, which adds Google's code to the welcome page.

## 3. Google Drive sync (optional)

1. Google Cloud: new project, enable the Drive API, set up the OAuth consent screen and publish the app.
   While it is in Testing, only listed test users can connect and Google ends each connection after 7 days.
2. Create a Web application OAuth client with the redirect address `https://PROJECT-REF.supabase.co/functions/v1/drive`.
3. In Supabase, add the Edge Function secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The same Google client can
   serve sign-in and Drive if it lists all redirect addresses. With `google_client_id` set, Drive also returns to
   `https://YOUR-SITE/workspace/`.
4. Put your site address in `SITES` in `supabase/functions/drive/index.ts`, run `supabase/setup/token_key.sql`, then
   `supabase functions deploy drive --no-verify-jwt`.
   Folio asks for `drive.file`: it sees only files it created itself.
5. Connect Drive once **on a computer**. Then sign in on the phone and turn on sync there.

### How sync behaves

- It runs when Folio opens, a few seconds after a change, and every minute while Folio is open and visible. Files over 50 MiB stay on the device.
- Edits, new names, moves and deletions go both ways. Deleted files go to the trash in Folio and in Drive.
- If a file was edited on two devices, both versions are kept. An edit wins over a deletion elsewhere.
- Folio asks first before a large number of deletions, and a cleared browser never counts as deleting.
- Each file or folder can be synced, only on this device, or only in Drive.
- Files are in the visible "Folio" folder of the user's Drive. Share links are in "Folio/Shared links".

## Updating

Build to a new folder, run the tests, then deploy. Engines already downloaded on devices are kept unless they changed.

## Tests

See [BUILD.md](BUILD.md).
