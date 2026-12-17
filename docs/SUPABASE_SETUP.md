# Connect the Supabase backend

**Status:** connected. Project `sfradakcsjxlevlbrwyl` (eu-west-1) has the schema, the catalog,
the 58 books in storage and the `reading-helper` function. Production builds use `.env.production`.
Still to do by hand: the `ANTHROPIC_API_KEY` Edge Function secret, and the sign-in providers (step 5).
The steps below are for setting up another project or redeploying.

About 15 minutes. You never paste a key into the app's code or into chat: keys live in GitHub's
encrypted secrets, and the **Deploy backend** workflow does the rest.

## 1. Create the project (supabase.com)

1. Sign in at supabase.com and choose **New project**. Name it `house-of-wisdom`, pick the region
   closest to your readers, and save the database password in a password manager.
2. When it is ready, open **Project Settings > General** and copy the **Reference ID**
   (a short code like `abcdefghijklmnopqrst`).
3. Open **supabase.com/dashboard/account/tokens**, choose **Generate new token**, name it
   `house-of-wisdom deploy`, and copy it.

## 2. Add the settings to GitHub

In the repository, open **Settings > Secrets and variables > Actions**:

| Tab | Name | Value |
|---|---|---|
| Variables | `SUPABASE_PROJECT_REF` | the Reference ID |
| Secrets | `SUPABASE_ACCESS_TOKEN` | the token from step 1.3 |
| Secrets | `SUPABASE_DB_PASSWORD` | the database password |
| Secrets | `ANTHROPIC_API_KEY` | optional: a key from console.anthropic.com, to switch on the reading helper |

## 3. Run the workflow

**Actions > Deploy backend > Run workflow.** It:

1. creates the tables, security rules and the private `books` storage bucket, and loads the
   catalog (58 books, 15 wings);
2. stores the Claude key for the reading helper, if you added it;
3. deploys the `reading-helper` function;
4. uploads the 58 book texts to storage;
5. prints `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the run's summary.

Run it again whenever the database migrations, the catalog or the helper change. It is safe to
re-run: migrations already applied are skipped and books are overwritten in place.

## 4. Point the app at the backend

Create `.env` in the project (it is git-ignored) with the two lines from the run summary, then
`npm run build`. Those two values are public by design: Supabase's security rules decide what
each signed-in reader can read and write.

## 5. Sign-in providers (Supabase dashboard > Authentication)

- **URL Configuration:** set the Site URL to where the app is hosted, and add it to Redirect URLs.
  For the mobile app also add `app.houseofwisdom.shelf://`.
- **Providers > Email:** on by default. Keep "Confirm email" on.
- **Providers > Google:** needs an OAuth client from Google Cloud Console (APIs & Services >
  Credentials). Paste its client ID and secret.
- **Providers > Apple:** needs an Apple Developer account (Services ID and key). Required for the
  iOS app if Google or Facebook sign-in is offered there.
- **Providers > Facebook:** needs an app from developers.facebook.com (Facebook Login).

Each provider page in Supabase shows the callback URL to paste into that provider's console.

## Check it worked

- Table Editor shows `books` with 58 rows and `wings` with 15.
- Storage > `books` holds 58 `.txt` files.
- Edge Functions lists `reading-helper`.
- In the app, create an account, download a book and ask the helper something.
