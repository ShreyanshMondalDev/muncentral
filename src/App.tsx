import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import AppLayout from '@/layouts/AppLayout';
import Landing from '@/pages/Landing';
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
import DelegationsPage from '@/pages/conferences/DelegationsPage';
import SchedulePage from '@/pages/conferences/SchedulePage';
import DelegateWorkspace from '@/pages/conferences/DelegateWorkspace';
import ResolutionsPage from '@/pages/conferences/ResolutionsPage';
import ProceedingsPage from '@/pages/conferences/ProceedingsPage';
import AnnouncementsPage from '@/pages/conferences/AnnouncementsPage';
import SecretariatPage from '@/pages/conferences/SecretariatPage';
import DelegateVotePage from '@/pages/conferences/DelegateVotePage';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/sign-up" element={<SignUp />} />
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/organisations" element={<OrganisationsPage />} />
            <Route path="/organisations/:orgId" element={<OrganisationDetail />} />
            <Route path="/conferences/new" element={<NewConference />} />
            <Route path="/conferences/:confId" element={<ConferenceLayout />}>
              <Route index element={<ConferenceOverview />} />
              <Route path="committees" element={<CommitteesPage />} />
              <Route path="delegations" element={<DelegationsPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="delegate" element={<DelegateWorkspace />} />
              <Route path="vote" element={<DelegateVotePage />} />
              <Route path="resolutions" element={<ResolutionsPage />} />
              <Route path="proceedings" element={<ProceedingsPage />} />
              <Route path="announcements" element={<AnnouncementsPage />} />
              <Route path="secretariat" element={<SecretariatPage />} />
              <Route path="settings" element={<ConferenceSettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
