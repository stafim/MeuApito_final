import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { useAuth } from "@/hooks/useAuth";
import NotFound from "@/pages/not-found";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Home from "@/pages/Home";
import Courts from "@/pages/Courts";
import CourtReplays from "@/pages/CourtReplays";
import ReplayPlayer from "@/pages/ReplayPlayer";
import Profile from "@/pages/Profile";
import Library from "@/pages/Library";
import CheckoutSuccess from "@/pages/CheckoutSuccess";
import CheckoutCancel from "@/pages/CheckoutCancel";
import SubscriptionSuccess from "@/pages/SubscriptionSuccess";
import SubscriptionCancel from "@/pages/SubscriptionCancel";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminCourts from "@/pages/admin/AdminCourts";
import AdminUsers from "@/pages/admin/AdminUsers";
import AdminPlans from "@/pages/admin/AdminPlans";
import AdminSales from "@/pages/admin/AdminSales";
import AdminUploadTest from "@/pages/admin/AdminUploadTest";
import AdminSettings from "@/pages/admin/AdminSettings";
import AdminVideos from "@/pages/admin/AdminVideos";
import AdminAdvertisements from "@/pages/admin/AdminAdvertisements";
import AdminActivityReport from "@/pages/admin/AdminActivityReport";
import AdminCoupons from "@/pages/admin/AdminCoupons";
import ForgotPassword from "@/pages/ForgotPassword";

function Router() {
  const { isAuthenticated, isLoading, isAdmin } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <Switch>
      {!isAuthenticated ? (
        <>
          <Route path="/" component={Login} />
          <Route path="/login" component={Login} />
          <Route path="/register" component={Register} />
          <Route path="/forgot-password" component={ForgotPassword} />
        </>
      ) : (
        <>
          <Route path="/" component={Home} />
          <Route path="/courts" component={Courts} />
          <Route path="/courts/:id" component={CourtReplays} />
          <Route path="/replay/:id" component={ReplayPlayer} />
          <Route path="/profile" component={Profile} />
          <Route path="/library" component={Library} />
          <Route path="/checkout/success" component={CheckoutSuccess} />
          <Route path="/checkout/cancel" component={CheckoutCancel} />
          <Route path="/subscription/success" component={SubscriptionSuccess} />
          <Route path="/subscription/cancel" component={SubscriptionCancel} />
          
          {isAdmin && (
            <>
              <Route path="/admin" component={AdminDashboard} />
              <Route path="/admin/courts" component={AdminCourts} />
              <Route path="/admin/users" component={AdminUsers} />
              <Route path="/admin/plans" component={AdminPlans} />
              <Route path="/admin/sales" component={AdminSales} />
              <Route path="/admin/videos" component={AdminVideos} />
              <Route path="/admin/advertisements" component={AdminAdvertisements} />
              <Route path="/admin/activity-report" component={AdminActivityReport} />
              <Route path="/admin/coupons" component={AdminCoupons} />
              <Route path="/admin/settings" component={AdminSettings} />
              <Route path="/admin/upload-test" component={AdminUploadTest} />
            </>
          )}
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
