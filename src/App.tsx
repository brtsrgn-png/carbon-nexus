import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Companies from './pages/Companies';
import DataEntry from './pages/DataEntry';
import ProductionEntry from './pages/ProductionEntry';
import Reports from './pages/Reports';
import SkdmReport from './pages/reports/SkdmReport';
import { Layout, ProtectedRoute } from './components/Layout';

function App() {
  return (
    <Router>
      <AuthProvider>
        <ThemeProvider>
          <Routes>
            <Route path="/login" element={<Login />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/companies" element={<Companies />} />
                <Route path="/entry" element={<DataEntry />} />
                <Route path="/entry/production" element={<ProductionEntry />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/reports/skdm" element={<SkdmReport />} />

                {/* Admin Routes */}
                <Route path="/admin" element={<div>Admin Panel (TODO)</div>} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ThemeProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
