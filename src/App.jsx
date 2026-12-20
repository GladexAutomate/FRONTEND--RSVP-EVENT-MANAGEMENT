import { Routes, Route, Link } from 'react-router';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import EventPage from './pages/EventPage.jsx';
import ManagePage from './pages/ManagePage.jsx';
import CheckInPage from './pages/CheckInPage.jsx';
import RequireStaff from './components/RequireStaff.jsx';
import TeamPage from './pages/TeamPage.jsx';
import SetPasswordPage, { useEmailLinkRedirect } from './pages/SetPasswordPage.jsx';

export default function App() {
  useEmailLinkRedirect();
  return (
    <Routes>
      {/* Opened from the staff invitation or password reset email */}
      <Route path="set-password" element={<SetPasswordPage />} />
      {/* The guest invitation is a full-width landing page with its own navigation */}
      <Route path="event/:id" element={<EventPage />} />
      {/* Opened by scanning the QR code at the venue */}
      <Route path="event/:id/checkin" element={<CheckInPage />} />
      {/* Organizer pages: staff must sign in first */}
      <Route element={<RequireStaff><Layout /></RequireStaff>}>
        <Route index element={<Home />} />
        <Route path="manage/:id" element={<ManagePage />} />
        <Route path="team" element={<TeamPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function NotFound() {
  return (
    <div className="card">
      <h2>Page not found</h2>
      <p className="mb-4 text-muted">The page you requested does not exist. Please check the link and try again.</p>
      <Link className="btn" to="/">Return to the home page</Link>
    </div>
  );
}
