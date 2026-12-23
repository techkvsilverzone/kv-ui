import { lazy, Suspense, useEffect } from "react";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { useLocation, useParams, BrowserRouter, Routes, Route } from "react-router-dom";
import { cn } from "@/lib/utils";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Marquee from "@/components/Marquee";
import Index from "./pages/Index";
import Shop from "./pages/Shop";
import SavingsScheme from "./pages/SavingsScheme";
import SavingsPlanDetails from "./pages/SavingsPlanDetails";
import { isSharedLink } from "@/lib/sharedLink";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import Cart from "./pages/Cart";
import Payment from "./pages/Payment";
import Profile from "./pages/Profile";
import ChangePassword from "./pages/ChangePassword";
import Wishlist from "./pages/Wishlist";
import ProductDetail from "./pages/ProductDetail";
import OrderTracking from "./pages/OrderTracking";
import SilverRatePage from "./pages/SilverRate";
import NotFound from "./pages/NotFound";
import OrderConfirmation from "./pages/OrderConfirmation";
import RecentlyViewed from "./pages/RecentlyViewed";
import Offers from "./pages/Offers";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import DeleteAccount from "./pages/DeleteAccount";
import TermsConditions from "./pages/TermsConditions";
import FAQ from "./pages/FAQ";
import CustomerDashboard from "./pages/CustomerDashboard";
import GiftVouchers from "./pages/GiftVouchers";
import Notifications from "./pages/Notifications";
import { storeConfigService } from "@/services/storeConfig";
import ScrollToTop from "@/components/ScrollToTop";
import RequireAuth from "@/components/RequireAuth";
import PushNotifications from "@/components/PushNotifications";
import ErrorBoundary from "@/components/ErrorBoundary";
import { trackPageview } from "@/lib/analytics";
import { IS_MOBILE_BUILD } from "@/lib/platform";

// Admin is web-only and large. Gating the dynamic import behind the
// compile-time IS_MOBILE_BUILD constant lets Rollup drop the Admin chunk
// entirely from the mobile (customer) build rather than shipping it as dead code.
const Admin = IS_MOBILE_BUILD ? null : lazy(() => import("./pages/Admin"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
  // No save may fail silently: any mutation without its own onError shows the server's reason.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      if (mutation.options.onError) return;
      toast({
        variant: 'destructive',
        title: "Couldn't save your changes",
        description: error instanceof Error && error.message ? error.message : 'Please try again.',
      });
    },
  }),
  queryCache: new QueryCache({
    onError: (error: unknown, query) => {
      const message = (query.meta?.errorMessage as string) ?? 'Something went wrong';
      console.error(`[API Error] ${message}:`, error);
    },
  }),
});

const colorThemeCssVars: Record<string, { primary: string; ring: string }> = {
  'ocean-teal': { primary: '195 50% 45%', ring: '195 50% 45%' },
  'rose-gold': { primary: '350 40% 50%', ring: '350 40% 50%' },
  'icy-silver': { primary: '210 25% 45%', ring: '210 25% 45%' },
  'deep-amethyst': { primary: '270 40% 45%', ring: '270 40% 45%' },
};

const applyTheme = (theme: string, isDark: boolean) => {
  document.documentElement.classList.toggle('dark', isDark);
  const vars = colorThemeCssVars[theme];
  if (vars) {
    document.documentElement.style.setProperty('--primary', vars.primary);
    document.documentElement.style.setProperty('--ring', vars.ring);
  }
};

/** A signed WhatsApp link opens the passbook without signing in; a plain number needs the owner's session. */
const PassbookRoute = () => {
  const { passbookNumber = '' } = useParams();
  return isSharedLink(passbookNumber) ? <SavingsPlanDetails /> : <RequireAuth><SavingsPlanDetails /></RequireAuth>;
};

const AppContent = () => {
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith('/admin');

  useEffect(() => {
    trackPageview(location.pathname + location.search);
  }, [location.pathname, location.search]);

  return (
    <div className="flex flex-col min-h-screen">
      <PushNotifications />
      <header className="fixed top-0 left-0 right-0 z-50">
        <Marquee />
        <Navbar />
      </header>
      <main className={cn("flex-1", isAdminPath ? "pt-[72px]" : "pt-[112px]")}>
        <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/savings-scheme" element={<SavingsScheme />} />
          <Route path="/savings-scheme/passbook/:passbookNumber" element={<PassbookRoute />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/payment" element={<RequireAuth><Payment /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/change-password" element={<RequireAuth><ChangePassword /></RequireAuth>} />
          <Route path="/wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
          <Route path="/dashboard" element={<RequireAuth><CustomerDashboard /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          {!IS_MOBILE_BUILD && Admin && (
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={null}>
                  <Admin />
                </Suspense>
              }
            />
          )}
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/order/:id" element={<OrderTracking />} />
          <Route path="/silver-rate" element={<SilverRatePage />} />
          <Route path="/order-confirmation/:id" element={<OrderConfirmation />} />
          <Route path="/recently-viewed" element={<RecentlyViewed />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/delete-account" element={<DeleteAccount />} />
          <Route path="/terms" element={<TermsConditions />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/gift-vouchers" element={<GiftVouchers />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </ErrorBoundary>
      </main>
      {!isAdminPath && <Footer />}
    </div>
  );
};

const App = () => {
  useEffect(() => {
    const loadTheme = async () => {
      try {
        const config = await storeConfigService.getPublicStoreConfig();
        applyTheme(config.theme, !!config.isDark);
        localStorage.setItem('kv-theme-config', JSON.stringify(config));
      } catch {
        try {
          const stored = localStorage.getItem('kv-theme-config');
          if (!stored) return;
          const { theme, isDark } = JSON.parse(stored) as { theme: string; isDark: boolean };
          applyTheme(theme, !!isDark);
        } catch {
          /* ignore malformed config */
        }
      }
    };

    loadTheme();
  }, []);

  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <CartProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <BrowserRouter>
                <ScrollToTop />
                <AppContent />
              </BrowserRouter>
            </TooltipProvider>
          </CartProvider>
        </AuthProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
};

export default App;
