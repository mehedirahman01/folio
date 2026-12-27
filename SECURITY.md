# Security

**Please do not report a security problem in a public issue.** Use "Report a vulnerability" under this repository's Security tab.
If that button is missing, use the contact on the site's [privacy page](https://foliospace.pages.dev/privacy.html).
Only the latest version is maintained.

## What to know

- Documents are stored unencrypted in the browser's storage. Anyone who can use your unlocked browser profile can open them.
- Transfers between users and Folio's links are end-to-end encrypted (age format, keys on the devices), but nobody independent has checked how Folio uses it. Whoever can change the site's code can read files before they are encrypted.
- Files in Google Drive, synced or shared by link, are not end-to-end encrypted.
- A temporary public link can be opened by anyone who has it. Do not use one for sensitive documents without a password.
- "Validate signature" is a guide: the signature library in the engine has published flaws. Do not rely on it as proof.
- There has been no independent security audit.

## For operators

- `cloud-config.json` is public once published. It may contain only the project address and the publishable or anon key, and
  `build_pwa.py` refuses known privileged keys.
- Google client secrets and other keys belong in the Supabase dashboard, never in this repository.
- Access rules are in `supabase/migrations` and tested by `tests/db/run.sh`. Run it after every change to them.
