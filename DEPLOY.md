# Deploy APAC Scrims on Vercel and Supabase

Use the Node.js 24 project at the repository root. Vercel builds the browser files in `dist/` and runs `api/scrims.mjs` in Singapore. The cloud board starts empty. Local accounts and matches stay in `apac.sqlite`. Each captain creates a new Supabase account.

## 1. Prepare Supabase

1. Create a Free project at https://supabase.com/dashboard. Choose Singapore for a nearby database and Vercel function.
2. In SQL Editor, run the entire file `supabase/schema.sql`. It creates the board, restricts direct database access and installs the admin grant function. Running it again preserves records.
3. In Authentication, enable Email and Password. Leave anonymous sign-ins disabled. Use the Supabase project owner's email for initial testing. The default mail sender delivers only to project team members. For verified community signups, configure custom SMTP. For a free private test with other captains, turning off Confirm email allows immediate sign-in with unverified addresses.
4. Copy the Project URL from Connect, and the publishable and secret keys from Settings → API Keys. Use the current sb_publishable_ and sb_secret_ keys.

## 2. Deploy

1. Extract the deployment ZIP. Upload the extracted files and folders to the root of a private GitHub repository. Keep `api/`, `supabase/`, `package.json` and `vercel.json` at that level. Keep all real keys out of Git.
2. Open https://vercel.com/new and import the repository. Use the Hobby plan for personal, non-commercial use. Select the Other framework preset. The committed configuration sets the build command to `node build-cloud.js` and the output directory to `dist`.
3. Add the three environment variables below in Vercel for Production. Mark the secret key Sensitive. Keep previews disconnected from the production database.
4. Deploy. Copy the stable HTTPS production URL. In Supabase Authentication → URL Configuration, set Site URL to that origin, for example `https://your-project.vercel.app`. Use this URL for account registration and confirmation.
5. If you change Vercel environment variables later, redeploy to apply them.

| Vercel variable | Value |
| --- | --- |
| SUPABASE_URL | https://YOUR_PROJECT_REF.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | sb_publishable_… |
| SUPABASE_SECRET_KEY | sb_secret_… |

## 3. Grant the first admin

1. Register your own account on the deployed site, confirm the email if enabled, and sign in once to create your captain profile.
2. In Supabase Authentication → Users, copy your own user UUID. In SQL Editor, replace the placeholder below and run the statement.

```sql
select scrims_private.grant_admin('YOUR-AUTH-USER-UUID'::uuid);
```

3. Open `/#admin` on the deployed site or refresh your existing tab. The panel should say Registered site. Use Accounts for later role changes.
4. Test with a second browser profile. Submit a team in each profile, approve both under Applications, post a listing, request it, and confirm both schedules after acceptance.

## Operating the community board

The function checks Supabase Auth and enforces permissions on the server. Admin registration pauses block creation of new captain profiles. Existing sign-ins keep working. Use Supabase Authentication settings to pause Auth signups at the provider level.

Postgres stores this small community board as a single JSONB record. Each update checks the revision before saving and retries conflicts. As the board grows, each read and write transfers more data. Watch Supabase egress and Vercel usage. Free Supabase projects can pause after inactivity. Paid or commercial use requires checking the hosting plan terms.

Run `node build-cloud.js` to build the site, `node --test cloud.test.mjs` for simulated cloud tests, and `node test.js` for the local backend. The standalone HTML and Windows launcher are local editions.

## Provider references

- [Vercel Node functions](https://vercel.com/docs/functions/runtimes/node-js)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase email delivery](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase Free plan](https://supabase.com/pricing)
