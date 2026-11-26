import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './layout/AppShell';
import VendorRegistrationPage from './pages/VendorRegistrationPage';
import AddVendorPage from './pages/AddVendorPage';
import PlaceholderPage from './pages/PlaceholderPage';

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/api-vendors" replace />} />
        <Route path="/api-vendors" element={<VendorRegistrationPage />} />
        <Route path="/api-vendors/new" element={<AddVendorPage />} />
        <Route path="/dashboard" element={<PlaceholderPage title="Dashboard" />} />
        <Route path="/live-map" element={<PlaceholderPage title="Live Map" />} />
        <Route path="/devices" element={<PlaceholderPage title="Devices" />} />
        <Route path="/reports" element={<PlaceholderPage title="Reports" />} />
        <Route path="/settings" element={<PlaceholderPage title="Settings" />} />
        <Route path="*" element={<Navigate to="/api-vendors" replace />} />
      </Route>
    </Routes>
  );
}
