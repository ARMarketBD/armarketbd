# Encryption key

`APP_KEY` encrypts the credentials saved in the admin screens: SMS, email, courier (Paperfly) and calling (IVR). Phone numbers waiting for an SMS delivery report are encrypted too. No other key is used.

- Create one with `openssl rand -hex 32` and set it on the server before saving credentials. On Render, the Blueprint creates it.
- Never change or lose it. Without it the saved credentials cannot be read and must be entered again.
- In production, credentials cannot be saved while `APP_KEY` is not set. In local development without it, saved credentials are lost at each restart.

## Moving from APP_ENCRYPTION_KEY

Do this once if the server ever used `APP_ENCRYPTION_KEY`, or if a calling API key was saved by an old version. The app no longer reads either, so those integrations do not work between steps 3 and 5.

1. **Back up** the database and `platform_settings.json` in the data folder (`DATA_DIR`, by default `storage/data`).
2. **Stop the app.** A running app keeps settings in memory and could write an old value back.
3. Install the new version. Set `APP_KEY` to its permanent value and leave `APP_ENCRYPTION_KEY` as it is.
4. Run these on the server, with the app's environment. The first only reports; it exits with code 1 while there is something to migrate.

   ```bash
   npm run keys:check
   npm run keys:migrate
   ```

5. **Remove `APP_ENCRYPTION_KEY`** (and `PBX_ENCRYPTION_SECRET`, if set) from the server only after the migration reports `Failed: 0`. Then run `npm run keys:check` again. It must report `To migrate: 0` and `Failed: 0`.
6. Start the app. Use the connection test in the SMS, email and courier settings.

Keep the old key with the backup for as long as you keep the backup, because the backup needs it.

### What it does

- It changes everything or nothing. If one value cannot be read, it lists the place and changes nothing.
- It can be repeated. Values that `APP_KEY` can already read are left alone.
- It never prints a credential or a key.

### If a value fails

- `cannot be read with APP_KEY or APP_ENCRYPTION_KEY`: the value was encrypted with another key. Check that `APP_ENCRYPTION_KEY` is the one the server really used. If that key is lost, start the app, enter or clear the credential in the admin screen, stop the app and run the migration again.
- `sms_delivery_checks`: phone numbers that wait for a delivery report. The running app deletes them after 48 hours.

Unused one-time codes and password reset links stop working when the key changes. Customers can request new ones.
