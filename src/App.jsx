import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import NavigationTracker from '@/lib/NavigationTracker'
import { Suspense, useEffect } from 'react';
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { lazyPage, preloadPages } from '@/lib/lazyPage';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import { CelebrationProvider } from '@/components/celebration/CelebrationContext';
import AuthRecoveryScreen from '@/components/auth/AuthRecoveryScreen';
import ProtectedRoute from '@/components/ProtectedRoute';
import StartupScreen from '@/components/StartupScreen';
import Login from '@/pages/Login';
import { loginPathFor } from '@/lib/authReturnTo';

// Loaded on demand (Home and Log in stay in the startup code). See lazyPage.js.
const Profile = lazyPage(() => import('./pages/Profile'));
const Social = lazyPage(() => import('./pages/Social'));
const Treasury = lazyPage(() => import('./pages/Treasury'));
const FeatureTour = lazyPage(() => import('@/components/onboarding/FeatureTour'));
const ChallengePage = lazyPage(() => import('@/components/challenge/ChallengePage'));
const GroupDetail = lazyPage(() => import('./pages/GroupDetail'));
const UserDetail = lazyPage(() => import('./pages/UserDetail'));
const MyHighlights = lazyPage(() => import('./pages/MyHighlights'));
const YearRecap = lazyPage(() => import('./pages/YearRecap'));
const OnboardingFlow = lazyPage(() => import('./pages/OnboardingFlow'));
const ReadingTrackingIntro = lazyPage(() => import('./pages/ReadingTrackingIntro'));
const Register = lazyPage(() => import('@/pages/Register'));
const ForgotPassword = lazyPage(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazyPage(() => import('@/pages/ResetPassword'));

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

// While a page's file is still arriving (rare: they're preloaded), the nav bar
// stays and the page area is simply empty for that moment.
const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}><Suspense fallback={null}>{children}</Suspense></Layout>
  : <Suspense fallback={null}>{children}</Suspense>;

// Signed-out visitors (e.g. someone opening a group invite link) go to Log in,
// which brings them back to this page once they're in. A sign-in check that
// timed out is not a sign-out: offer Try Again instead of the Log in screen.
const RedirectToLogin = () => {
  const location = useLocation();
  const { authError, retryAuth, logout } = useAuth();
  if (authError?.type === 'timeout') {
    return <AuthRecoveryScreen errorType="timeout" onRetry={retryAuth} onLogout={() => logout(true)} />;
  }
  return <Navigate to={loginPathFor(location.pathname + location.search)} replace />;
};

const AppInner = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, user, logout, retryAuth } = useAuth();
  const ready = !isLoadingPublicSettings && !isLoadingAuth;

  // Once the app is up, fetch the other pages quietly so tabs open instantly.
  useEffect(() => {
    if (ready) preloadPages();
  }, [ready]);

  // Keep the branded startup screen up while checking app settings and sign-in
  if (isLoadingPublicSettings || isLoadingAuth) {
    return <StartupScreen status="Signing you in…" />;
  }

  // Check if user needs to complete onboarding (only for authenticated users)
  const needsOnboarding = user && !user.onboardingComplete;
  const needsReadingTrackingIntro = user && user.onboardingComplete && !user.hasSeenReadingTrackingFeature;
  // New users finish setup first, then land on the page they opened.
  const afterSetup = (element) => needsOnboarding ? <OnboardingFlow /> : element;

  return (
    <Suspense fallback={<StartupScreen status="Opening Bible Built…" />}>
    <Routes>
      {/* Public auth routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* All app routes — gated by ProtectedRoute */}
      <Route element={<ProtectedRoute unauthenticatedElement={<RedirectToLogin />} />}>
        <Route path="/onboarding" element={<OnboardingFlow />} />
        <Route path="/reading-tracking-intro" element={<ReadingTrackingIntro />} />

        <Route path="/" element={
          authError?.type === 'user_not_registered' ? <UserNotRegisteredError /> :
          authError ? <AuthRecoveryScreen errorType={authError.type} onRetry={retryAuth} onLogout={() => logout(true)} /> :
          needsOnboarding ? <OnboardingFlow /> :
          needsReadingTrackingIntro ? <ReadingTrackingIntro /> : (
            <LayoutWrapper currentPageName={mainPageKey}><MainPage /></LayoutWrapper>
          )
        } />

        {Object.entries(Pages).map(([path, Page]) => (
          <Route
            key={path}
            path={`/${path}`}
            element={
              needsOnboarding && path !== 'onboarding' ? <OnboardingFlow /> :
              needsReadingTrackingIntro && path !== 'reading-tracking-intro' ? <ReadingTrackingIntro /> : (
                <LayoutWrapper currentPageName={path}><Page /></LayoutWrapper>
              )
            }
          />
        ))}

        <Route path="/tour" element={<FeatureTour />} />
        <Route path="/challenge" element={afterSetup(<ChallengePage />)} />
        <Route path="/recap" element={afterSetup(<YearRecap />)} />
        <Route path="/social" element={afterSetup(<LayoutWrapper currentPageName="social"><Social /></LayoutWrapper>)} />
        <Route path="/treasury" element={afterSetup(<LayoutWrapper currentPageName="treasury"><Treasury /></LayoutWrapper>)} />
        <Route path="/profile" element={afterSetup(<LayoutWrapper currentPageName="profile"><Profile /></LayoutWrapper>)} />
        <Route path="/group-detail" element={afterSetup(<LayoutWrapper currentPageName="group-detail"><GroupDetail /></LayoutWrapper>)} />
        <Route path="/user-detail" element={afterSetup(<LayoutWrapper currentPageName="user-detail"><UserDetail /></LayoutWrapper>)} />
        <Route path="/highlights" element={afterSetup(<LayoutWrapper currentPageName="highlights"><MyHighlights /></LayoutWrapper>)} />
        <Route path="*" element={<PageNotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
};


function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <CelebrationProvider>
          {/* Navigations run as transitions, so the current page stays on screen
              until the next one is ready instead of flashing empty. */}
          <Router future={{ v7_startTransition: true }}>
            <NavigationTracker />
            <AppInner />
          </Router>
        </CelebrationProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}

export default App