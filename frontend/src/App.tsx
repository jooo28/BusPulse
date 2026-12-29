import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { Shell } from './components/Shell';
import { FleetProvider } from './lib/fleet';
import Landing from './pages/Landing';

const Live = lazy(() => import('./pages/Live'));
const RouteList = lazy(() => import('./pages/RouteList'));
const RouteDetails = lazy(() => import('./pages/RouteDetails'));
const BusDetails = lazy(() => import('./pages/BusDetails'));
const Operations = lazy(() => import('./pages/Operations'));
const Admin = lazy(() => import('./pages/admin/Admin'));
const NotFound = lazy(() => import('./pages/NotFound'));

/** The original address was /track; keep shared links working here too. */
function TrackRedirect() {
  const [params] = useSearchParams();
  const bus = params.get('bus');
  return <Navigate to={bus ? `/bus/${encodeURIComponent(bus)}` : '/live'} replace />;
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would call as a cleanup.
    void window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <FleetProvider>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Landing />} />
          <Route path="live" element={<Live />} />
          <Route path="routes" element={<RouteList />} />
          <Route path="routes/:id" element={<RouteDetails />} />
          <Route path="bus/:id" element={<BusDetails />} />
          <Route path="dashboard" element={<Operations />} />
          <Route path="admin" element={<Admin />} />
          <Route path="track" element={<TrackRedirect />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </FleetProvider>
  );
}
