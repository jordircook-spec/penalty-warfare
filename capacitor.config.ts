import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native app wrapper (iOS / Android). appId must be unique and match the Bundle ID you register in
 * App Store Connect / Google Play Console: change it to your own reverse-domain before submitting.
 */
const config: CapacitorConfig = {
  appId: 'com.penaltykings.game',
  appName: 'Penalty Warfare',
  webDir: 'dist',
  backgroundColor: '#07090f',
  ios: { contentInset: 'never', allowsLinkPreview: false },
};

export default config;
