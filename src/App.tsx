import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import AppLayout from '@/layouts/AppLayout';
import SignIn from '@/pages/auth/SignIn';
import SignUp from '@/pages/auth/SignUp';
import Dashboard from '@/pages/Dashboard';
import OrganisationsPage from '@/pages/organisations/OrganisationsPage';
import OrganisationDetail from '@/pages/organisations/OrganisationDetail';
import NewConference from '@/pages/conferences/NewConference';
import ConferenceLayout from '@/pages/conferences/ConferenceLayout';
import ConferenceOverview from '@/pages/conferences/ConferenceOverview';
import ConferenceSettingsPage from '@/pages/conferences/ConferenceSettings';
import CommitteesPage from '@/pages/conferences/CommitteesPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/sign-up" element={<SignUp />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/organisations" element={<OrganisationsPage />} />
            <Route path="/organisations/:orgId" element={<OrganisationDetail />} />
            <Route path="/conferences/new" element={<NewConference />} />
            <Route path="/conferences/:confId" element={<ConferenceLayout />}>
              <Route index element={<ConferenceOverview />} />
              <Route path="committees" element={<CommitteesPage />} />
              <Route path="settings" element={<ConferenceSettingsPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
