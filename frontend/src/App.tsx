import { Link, Navigate, Route, Routes } from "react-router";
import { LoginPage } from "./features/auth/pages/login-page";
import { DesignSystemPage } from "@/features/design-system/pages/design-system-page";
import { AppLayout } from "@/layouts/app-layout";
import { AuthLayout } from "@/layouts/auth-layout";
import { DashboardPage } from "@/features/dashboard/dashboard-page";
import { ContactsPage } from "@/features/contacts/contacts-page";
import { GroupsPage } from "@/features/groups/groups-page";

import { lazy, Suspense, type ReactNode } from "react";
import { useAuth } from "@/hooks/use-auth";
import { RegisterPage } from "@/features/auth/pages/registration-page";
import { EmailVerificationPage } from "@/features/auth/pages/verify-email-page";
import { ForgotPasswordPage } from "./features/auth/pages/forgot-password-page";
import { ResetPasswordPage } from "./features/auth/pages/reset-password-page";
import { ProfilePage } from "@/features/users/pages/profile-page";
const GroupDetailPage = lazy(() => import("@/features/groups/group-detail-page").then(module => ({ default: module.GroupDetailPage })));

function AuthLoadingScreen() {
  return (
    <main
      className="flex min-h-svh items-center justify-center"
      role="status"
    >
      Checking your session...
    </main>
  );
}
function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
function NotFoundPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-16 text-foreground">
      <h1 className="text-3xl font-semibold tracking-tight">
        Page not found
      </h1>

      <p className="text-muted-foreground">
        The page you requested does not exist.
      </p>

      <Link
        to="/"
        className="inline-flex rounded-md text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      >
        Return to dashboard
      </Link>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to="/dashboard" replace />}
      />

      <Route
        path="/design-system"
        element={<DesignSystemPage />}
      />

      {/* Public authentication routes share one layout. */}
      <Route element={<AuthLayout />}>
        <Route
          path="login"
          element={
            <GuestOnlyRoute>
              <LoginPage />
            </GuestOnlyRoute>
          }
        />

        <Route
          path="register"
          element={
            <GuestOnlyRoute>
              <RegisterPage />
            </GuestOnlyRoute>
          }
        />

        <Route
          path="verify-email"
          element={

            <EmailVerificationPage />

          }
        />

        <Route
          path="forgot-password"
          element={<ForgotPasswordPage />}
        />

        <Route
          path="reset-password"
          element={
            <ResetPasswordPage />
          }
        />
      </Route>

      {/* Protected application routes */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="groups" element={<GroupsPage />} />
        <Route path="groups/:groupId" element={<Suspense fallback={<p role="status">Loading group…</p>}><GroupDetailPage /></Suspense>} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}