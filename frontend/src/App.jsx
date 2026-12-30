import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LandingPage from './pages/LandingPage.jsx';
import GuestEventPage from './pages/GuestEventPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import PhotographerDashboard from './pages/PhotographerDashboard.jsx';
import EventManagePage from './pages/EventManagePage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/event/:eventToken" element={<GuestEventPage />} />
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <PhotographerDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/events/:eventId"
        element={
          <ProtectedRoute>
            <EventManagePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute requireAdmin>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
