#!/usr/bin/env python3
import unittest

from configure_android_signing import configure_gradle


FIXTURE = '''android {
    defaultConfig {
        applicationId "dz.younestech.honorairesnotarial"
        versionCode 1
        versionName "1.0.0"
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled true
        }
    }
}
'''


class ConfigureAndroidSigningTests(unittest.TestCase):
    def test_uses_persistent_release_key_and_bumps_version_code(self):
        result = configure_gradle(FIXTURE, 137)
        self.assertIn("versionCode 137", result)
        self.assertIn('storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))', result)
        self.assertIn("signingConfig signingConfigs.release", result)
        self.assertIn("signingConfig signingConfigs.debug", result)

    def test_is_idempotent(self):
        once = configure_gradle(FIXTURE, 137)
        twice = configure_gradle(once, 138)
        self.assertEqual(twice.count("release {"), 2)
        self.assertIn("versionCode 138", twice)

    def test_rejects_invalid_version_code(self):
        with self.assertRaises(ValueError):
            configure_gradle(FIXTURE, 1)


if __name__ == "__main__":
    unittest.main()
