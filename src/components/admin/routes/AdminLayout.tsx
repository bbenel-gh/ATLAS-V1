import { Redirect } from 'expo-router';

/**
 * The dashboard is for Expo web only (runbook S34; D-72). On a phone /admin is
 * not there: this sends anyone who opens it to the app's start. The real
 * routes are the *.web.tsx files beside this one, which the Android bundle
 * never holds (npm run check:stripped proves it).
 */
export default function AdminLayout() {
  return <Redirect href="/" />;
}
