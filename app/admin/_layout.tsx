/**
 * Web dashboard route (runbook S34; D-72). The body is AdminLayout: the .web.tsx file
 * on the web, and a stub on a phone, so the Android bundle never holds the dashboard
 * (npm run check:stripped proves it).
 */
export { default } from '@/components/admin/routes/AdminLayout';
