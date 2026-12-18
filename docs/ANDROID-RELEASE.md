# Android release and signing

The repository has two distinct Android build paths:

- **Android Preview APK** is a smoke-test artifact. It is built on GitHub-hosted runners without a persistent release key. Do not distribute it as the stable app and do not rely on it for in-place updates.
- **Signed Android APK** is the distribution path. It requires one persistent upload keystore stored only in GitHub Actions secrets. Every future signed APK must use the same keystore, alias, and Android application ID.

## 1. Create the release keystore once

Run this on a trusted computer or in Termux. Choose a strong store password and key password, and keep them in a password manager.

```bash
keytool -genkeypair -v \
  -keystore honoraires-upload-key.jks \
  -alias honoraires-upload \
  -keyalg RSA -keysize 4096 -validity 10000
```

Back up `honoraires-upload-key.jks` to at least two secure locations that are not the Git repository. Losing this file or its passwords prevents Android from accepting future updates signed as the same app.

## 2. Add GitHub Actions repository secrets

Open the repository's **Settings → Secrets and variables → Actions → New repository secret** and create:

| Secret name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded bytes of the JKS file |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | `honoraires-upload` (or the alias you chose) |
| `ANDROID_KEY_PASSWORD` | Key password |

Generate the Base64 value without adding line breaks:

- Linux / Termux: `base64 -w 0 honoraires-upload-key.jks`
- macOS: `base64 < honoraires-upload-key.jks | tr -d '\n'`
- PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("honoraires-upload-key.jks"))`

Paste the output directly into the `ANDROID_KEYSTORE_BASE64` secret. Never commit the JKS file or passwords to Git.

## 3. Build a signed APK

After all four secrets are saved:

1. Open **Actions → Signed Android APK**.
2. Choose **Run workflow**.
3. Download the artifact named `honoraires-notarial-signed-apk-…`.

The workflow checks that the APK contains the embedded JavaScript bundle, that Android accepts its signature, and that the APK certificate fingerprint matches the supplied keystore. Its Android `versionCode` increases with each run.

The first signed installation may require uninstalling an earlier preview APK because the preview build does not use this persistent signing identity. Back up any data before uninstalling; this calculator currently stores no user records.

## 4. Rules for future releases

- Never replace or regenerate the keystore for an already distributed app.
- Keep `android.package` in `app.json` unchanged: `dz.younestech.honorairesnotarial`.
- Do not reset the signed workflow's run history; the workflow derives a higher `versionCode` from its run number.
- Keep the keystore backup and credentials separate from the source code.
- Test each signed APK on a real Android device before distributing it.

## 5. Current product verification limits

The tariff file contains 79 numbered items and 92 variants. Its own review metadata classifies 39 variants as verified and 53 as ambiguous; six variants are intentionally blocked from automatic calculation. Ambiguous bracket methods require an explicit user choice and remain labelled as conditional. They must not be silently converted into final results.

VAT is currently calculated at 19% on notary fees only. The DGI's general VAT guidance describes taxable turnover as including the price of services and associated costs, duties and taxes, excluding VAT itself. The precise treatment of amounts collected by a notary on behalf of the Treasury or third parties must be validated against the applicable rules for notarial invoices and documented disbursements before changing the calculator's tax base. See the [DGI VAT guidance](https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-reel/la-taxe-sur-la-valeur-ajoutee).

Article 353-12 of the Algerian Registration Code provides that the value used as the base for the land publicity tax may not, where applicable, be lower than the value used to liquidate registration duties. The current UI enforces this floor when a registration base exists; special cases and exemptions still require professional review.

A successful automated build is not a substitute for a manual installation and calculation test on supported devices.

## EAS build commands

The legacy `build:android:apk` and `build:android:aab` npm scripts remain in `package.json` for development convenience. They are not the canonical distribution path in this repository. Do not distribute an EAS-built binary as an update to the GitHub-signed APK until the EAS credentials use the exact same keystore and the versionCode sequence has been explicitly synchronized. The documented `Signed Android APK` workflow is the only release path configured and certificate-verified here.
