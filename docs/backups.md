# Self-hosted backups

Voxa on Vercel runs entirely in the browser. This separate service is for a self-hosted installation. To enable opt-in server copies, serve the built app with the included Node service on an existing computer. It uses PostgreSQL for accounts, sessions, metadata and queued jobs. Audio objects are kept on local disk under data/objects with opaque IDs. This is a single-host implementation. Protect and back up both the database and audio directory. No commercial object-store account is required.

Use an empty PostgreSQL database belonging to a dedicated unprivileged database user. Install FFmpeg and Python 3.11–3.13 for the optional background worker. From the app folder, set DATABASE_URL and a private, randomly generated VOXA_INVITE of at least 16 characters through your secret manager, then run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
export VOXA_PYTHON="$PWD/.venv/bin/python"
npm run serve
```

Open http://127.0.0.1:4174 and go to Settings → Private server. The invitation is required when creating an account. To serve a trusted group, put HTTPS in front of the loopback service and set ORIGIN to the exact HTTPS origin. The service creates its tables at startup. VOXA_MODEL defaults to base.en and may point at a locally downloaded Faster Whisper directory. Background transcription runs on explicit request for audio-only backups. Restore creates a new local copy. Deleting a server copy leaves local copies intact, and vice versa.

The optional service has scrypt password hashes, expiring HTTP-only sessions, same-origin checks and user-scoped objects. It has no automatic sync, end-to-end encryption, password recovery, or production administration console. Use a trusted network, disk encryption and private credentials. Keep it off the public internet until security review, resource limits, retention policy and operational monitoring are in place.
