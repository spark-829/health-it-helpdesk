import { lazy, Suspense, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router";
import { AuthProvider, useAuth } from "./lib/auth";
import Layout from "./components/Layout";

const Login = lazy(() => import("./pages/Login"));
const Home = lazy(() => import("./pages/Home"));
const Tickets = lazy(() => import("./pages/Tickets"));
const NewTicket = lazy(() => import("./pages/NewTicket"));
const TicketPage = lazy(() => import("./pages/TicketPage"));
const Visits = lazy(() => import("./pages/Visits"));
const Accounts = lazy(() => import("./pages/Accounts"));
const Endorsement = lazy(() => import("./pages/Endorsement"));
const Efhsis = lazy(() => import("./pages/Efhsis"));
const Faq = lazy(() => import("./pages/Faq"));
const Reports = lazy(() => import("./pages/Reports"));
const Facilities = lazy(() => import("./pages/Facilities"));
const FacilityPage = lazy(() => import("./pages/FacilityPage"));

function StaffOnly({ children }: { children: ReactNode }) {
  const { isStaff } = useAuth();
  return isStaff ? <>{children}</> : <Navigate to="/" replace />;
}

function Routed() {
  const { session, loading } = useAuth();
  if (loading) return <p className="p-6">Loading...</p>;
  if (!session) return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="tickets" element={<Tickets />} />
        <Route path="tickets/new" element={<NewTicket />} />
        <Route path="tickets/:id" element={<TicketPage />} />
        <Route path="visits" element={<StaffOnly><Visits /></StaffOnly>} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="accounts/endorsement" element={<StaffOnly><Endorsement /></StaffOnly>} />
        <Route path="efhsis" element={<Efhsis />} />
        <Route path="faq" element={<Faq />} />
        <Route path="reports" element={<StaffOnly><Reports /></StaffOnly>} />
        <Route path="facilities" element={<StaffOnly><Facilities /></StaffOnly>} />
        <Route path="facilities/:id" element={<StaffOnly><FacilityPage /></StaffOnly>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Suspense fallback={<p className="p-6">Loading...</p>}>
          <Routed />
        </Suspense>
      </AuthProvider>
    </HashRouter>
  );
}
