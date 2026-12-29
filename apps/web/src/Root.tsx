import { Outlet, Route, Routes } from 'react-router';
import App from './App';
import { AdminLayout } from './admin/AdminLayout';
import { AuthProvider } from './admin/auth';
import { RequireAdmin } from './admin/RequireAdmin';
import { ChangePasswordPage } from './admin/pages/ChangePasswordPage';
import { EventFormPage } from './admin/pages/EventFormPage';
import { EventsAdminPage } from './admin/pages/EventsAdminPage';
import { ImportPage } from './admin/pages/ImportPage';
import { LoginPage } from './admin/pages/LoginPage';
import { PrivacyPage, TermsPage } from './pages/LegalPages';
import { NotFound } from './pages/NotFound';
import { SubmitEventPage } from './pages/SubmitEventPage';

/**
 * The public site never touches sign-in. Only the /admin pages start the
 * session check, so ordinary visitors make no extra requests.
 */
export function Root() {
  return (
    <Routes>
      <Route path="/" element={<App />} />
      <Route path="/submit" element={<SubmitEventPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route
        path="/admin"
        element={
          <AuthProvider>
            <Outlet />
          </AuthProvider>
        }
      >
        <Route path="login" element={<LoginPage />} />
        <Route
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<EventsAdminPage />} />
          <Route path="events/new" element={<EventFormPage />} />
          <Route path="events/:id" element={<EventFormPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="password" element={<ChangePasswordPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}