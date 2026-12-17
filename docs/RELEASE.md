# Releasing House of Wisdom

## Web app (GitHub Pages)

One-time: in the repository, **Settings > Pages > Build and deployment > Source: GitHub Actions**.
After that, every push to `main` runs the **Web app** workflow (tests, build, publish), and the app
is at **https://shaaz27.github.io/house-of-wisdom/**.

Then tell Supabase where the app lives, or sign-up confirmation emails will link to the wrong place:
**Supabase dashboard > Authentication > URL Configuration**
- Site URL: `https://shaaz27.github.io/house-of-wisdom/`
- Redirect URLs: add `https://shaaz27.github.io/house-of-wisdom/**` and, for local testing,
  `http://localhost:5173/**`

## Android app

Every push to `main` runs the **Android app** workflow and attaches an APK to the run
(Actions > Android app > the run > Artifacts > `house-of-wisdom-android`). To publish a version, raise
`"version"` in `package.json` (for example to `0.2.0`) and push to `main`: the workflow creates the
tag `v0.2.0` and a GitHub Release with `house-of-wisdom-0.2.0.apk` attached. (Pushing a `v*` tag
yourself also works.) To install it, open the
release on an Android phone, download the APK and allow installing from your browser when asked.

These builds are signed with a debug key: fine for testing and sharing, not for the Play Store.

### Play Store (later)

1. Create an upload key: `keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
2. Store the keystore (base64) and its passwords as repository secrets, and switch the workflow to
   `./gradlew bundleRelease` with signing config read from those secrets.
3. Create the app in Google Play Console (one-time $25 developer fee), upload the `.aab`, fill in the
   store listing, content rating and privacy policy, and start with an internal test track.

## iOS app (later)

Needs a Mac with Xcode and an Apple Developer account ($99/year): `npx cap add ios`, then build and
upload from Xcode. Apple requires Sign in with Apple when Google or Facebook sign-in is offered.
