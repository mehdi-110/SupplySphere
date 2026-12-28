// SupplySphere frontend — routing and layout.
// Buyer routes: / (home), /catalogue, /login, /register, /checkout,
// /orders, /orders/:id, /invoices. Checkout, orders and invoices need
// a logged-in user; checkout additionally needs an approved business
// account, because the server only accepts orders from approved buyers.
// Supplier routes: /supplier, /supplier/buyers, /supplier/products,
// /supplier/orders, /supplier/orders/:id, /supplier/invoices,
// /supplier/analytics, /supplier/scan. All supplier routes need a
// logged-in supplier; the server enforces the same rule on every
// /api/admin route.
import { Component, useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  Briefcase,
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import Home from "./pages/Home";
import Catalogue from "./pages/Catalogue";
import Login from "./pages/Login";
import Register from "./pages/Register";
import RegisterSupplier from "./pages/RegisterSupplier";
import ForgotPassword from "./pages/ForgotPassword";
import Checkout from "./pages/Checkout";
import Orders from "./pages/Orders";
import Invoices from "./pages/Invoices";
import Profile from "./pages/Profile";
import AdminDashboard from "./pages/admin/AdminDashboard";
import SupplierDashboard from "./pages/supplier/Dashboard";
import Buyers from "./pages/supplier/Buyers";
import ProductsAdmin from "./pages/supplier/ProductsAdmin";
import OrdersAdmin from "./pages/supplier/OrdersAdmin";
import InvoicesAdmin from "./pages/supplier/InvoicesAdmin";
import Analytics from "./pages/supplier/Analytics";
import Scan from "./pages/supplier/Scan";
import ChatWidget from "./components/ChatWidget";
import Footer from "./components/Footer";

// Error boundary: if any component throws while rendering, React would
// otherwise unmount the whole tree and leave a blank white page.
// SILENT self-healing: a transient throw retries after 400ms WITHOUT
// ever showing the error screen first. The old code rendered
// "Something went wrong" immediately and only cleared it on retry a
// full second later, so any single transient throw flashed a scary
// error page that vanished by itself — exactly the trust-destroying
// flash reported 2026-12-06. While retrying, the boundary renders an
// invisible blank (same background as the site). The real error screen
// appears only if the retry ALSO fails, or if the error is still up
// after 2s. The boundary resets whenever the route changes, so
// navigating away never keeps showing an error. The real error is
// stored on window.__ssLastError and shown in small text, so a user
// can report what actually failed instead of a bare "something went
// wrong".
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      retried: false,
      showFallback: false,
    };
    this.retryTimer = null;
    this.showTimer = null;
    this.healthyTimer = null;
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidMount() {
    // A clean mount for 10s means the bundle is healthy, so a future
    // stale-bundle crash may auto-reload again.
    this.healthyTimer = setTimeout(() => {
      try {
        sessionStorage.removeItem("ss-auto-reloaded");
      } catch {
        // Ignore storage errors.
      }
    }, 10000);
  }

  componentDidCatch(error, info) {
    console.error("SupplySphere failed to render:", error, info);
    // Self-heal stale-bundle / DOM-mutation crashes: after a deploy,
    // a browser holding the old JS bundle (or an extension mutating
    // the DOM, e.g. translators) can throw errors like "Cannot read
    // properties of null (reading 'classList')" that a fresh load
    // never hits. Reload once automatically instead of showing the
    // error screen; sessionStorage stops a reload loop if the error
    // is real and persists on the fresh bundle too.
    try {
      const msg = error && error.message ? error.message : "";
      const stale =
        msg.includes("classList") ||
        msg.includes("ChunkLoadError") ||
        msg.includes("Loading chunk") ||
        msg.includes("removeChild") ||
        msg.includes("insertBefore");
      if (stale && !sessionStorage.getItem("ss-auto-reloaded")) {
        sessionStorage.setItem("ss-auto-reloaded", "1");
        window.location.reload();
        return;
      }
    } catch {
      // Never let self-healing throw.
    }
    try {
      window.__ssLastError = {
        message: error && error.message ? error.message : String(error),
        stack: error && error.stack ? error.stack : "",
        when: new Date().toISOString(),
      };
    } catch {
      // Never let error reporting throw.
    }
    // Retry once, in case the throw was transient. Only the first
    // failure retries; a second failure shows the fallback screen.
    // The retry is SILENT: nothing scary is rendered while it runs.
    if (!this.state.retried) {
      this.retryTimer = setTimeout(() => {
        this.setState({ hasError: false, error: null, retried: true });
        // If the retry holds for 10s, the app is healthy again and a
        // later, unrelated transient throw earns its own silent retry.
        this.healthyTimer = setTimeout(() => {
          if (!this.state.hasError) this.setState({ retried: false });
          try {
            sessionStorage.removeItem("ss-auto-reloaded");
          } catch {
            // Ignore storage errors.
          }
        }, 10000);
      }, 400);
      // Safety net: if the error is somehow still up after 2s (retry
      // did not clear it), show the real error screen then.
      this.showTimer = setTimeout(() => {
        this.setState((state) =>
          state.hasError ? { showFallback: true } : null
        );
      }, 2000);
    } else {
      this.setState({ showFallback: true });
    }
  }

  componentWillUnmount() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.showTimer) clearTimeout(this.showTimer);
    if (this.healthyTimer) clearTimeout(this.healthyTimer);
  }

  render() {
    if (this.state.hasError) {
      // Still inside the silent-retry window: render nothing visible
      // at all — a blank in the site's own background colour, never
      // an error page that flashes and vanishes by itself.
      if (!this.state.showFallback) {
        return <div style={{ minHeight: "100vh", background: "#f7f8fa" }} />;
      }
      const message =
        this.state.error && this.state.error.message
          ? this.state.error.message
          : "Unknown error";
      return (
        <div
          className="container"
          style={{ padding: "3rem 1rem", textAlign: "center" }}
        >
          <h1>Something went wrong</h1>
          <p>SupplySphere could not load this page. Please try again.</p>
          <p style={{ fontSize: "0.85rem", color: "#666", wordBreak: "break-word" }}>
            {message}
          </p>
          <button
            className="button"
            type="button"
            onClick={() => window.location.reload()}
          >
            Reload the page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Wraps the app in the boundary keyed by route, so the boundary
// resets (and any stuck error clears) whenever the route changes.
function BoundaryWithRouteReset({ children }) {
  const location = useLocation();
  return <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>;
}

function Header() {
  const { user, isLoggedIn, logout } = useAuth();
  const { items } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef(null);
  const cartCount = items.reduce(
    (sum, line) => sum + (Number(line && line.qtyPacks) || 0),
    0
  );

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Close the mobile menu on Escape, or on a tap outside the header,
  // so the panel can never stay stuck open on a phone.
  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    function onPointerDown(event) {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  function handleLogout() {
    setMenuOpen(false);
    logout();
    navigate("/");
  }

  // One link list drives both the desktop nav and the mobile menu,
  // so they can never drift apart.
  const links = [
    { to: "/catalogue", label: "Catalogue", icon: ShoppingBag, show: true },
    {
      to: "/supplier",
      label: "Supplier",
      icon: LayoutDashboard,
      show: isLoggedIn && user.role === "supplier",
    },
    {
      to: "/admin",
      label: "Admin",
      icon: ShieldCheck,
      show: isLoggedIn && user.role === "admin",
    },
    {
      to: "/orders",
      label: "My orders",
      icon: Package,
      show: isLoggedIn && user.role === "buyer",
    },
    {
      to: "/profile",
      label: "Profile",
      icon: UserRound,
      show: isLoggedIn,
    },
    {
      to: "/invoices",
      label: "Invoices",
      icon: Receipt,
      show: isLoggedIn && user.role === "buyer",
    },
  ].filter((link) => link.show);

  const showCart = !isLoggedIn || user.role === "buyer";
  const cartLabel = (
    <>
      <ShoppingCart size={17} /> Cart{" "}
      {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
    </>
  );

  const navLinkClass = ({ isActive }) =>
    isActive ? "nav-link nav-active" : "nav-link";

  return (
    <header className="site-header" ref={headerRef}>
      <div className="header-bar">
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
          <img src="/logo.svg" alt="SupplySphere logo" className="brand-logo" />
          <span className="brand-name">SupplySphere</span>
        </Link>
        <div className="header-mobile-actions">
          {showCart && (
          <Link
            className="header-cart-button"
            to="/checkout"
            aria-label={`Cart, ${cartCount} packs`}
          >
            <ShoppingCart size={20} />
            {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
          </Link>
          )}
          <button
            className="header-menu-button"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        <nav className="header-nav" aria-label="Main navigation">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} className={navLinkClass}>
              <link.icon size={17} /> {link.label}
            </NavLink>
          ))}
          {showCart && (
            <NavLink to="/checkout" className={navLinkClass}>
              {cartLabel}
            </NavLink>
          )}
          {isLoggedIn ? (
            <>
              <span className="header-user">
                {user.businessName || user.name}
                {user.status === "pending" && (
                  <span className="header-pending">
                    <Clock size={13} /> Pending approval
                  </span>
                )}
              </span>
              <button className="button button-link" type="button" onClick={handleLogout}>
                <LogOut size={16} /> Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={navLinkClass}>
                <LogIn size={17} /> Log in
              </NavLink>
              <NavLink to="/register" className={navLinkClass}>
                <UserPlus size={17} /> Register
              </NavLink>
            </>
          )}
        </nav>
      </div>
      {menuOpen && (
        <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation">
          {links.map((link) => (
            <Link key={link.to} to={link.to} onClick={() => setMenuOpen(false)}>
              <link.icon size={18} /> {link.label}
            </Link>
          ))}
          {showCart && (
            <Link to="/checkout" onClick={() => setMenuOpen(false)}>
              {cartLabel}
            </Link>
          )}
          {isLoggedIn ? (
            <>
              <span className="mobile-nav-user">
                {user.businessName || user.name}
                {user.status === "pending" && (
                  <span className="header-pending">
                    <Clock size={13} /> Pending approval
                  </span>
                )}
              </span>
              <button
                className="button button-link mobile-nav-logout"
                type="button"
                onClick={handleLogout}
              >
                <LogOut size={16} /> Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" onClick={() => setMenuOpen(false)}>
                <LogIn size={18} /> Log in
              </Link>
              <Link to="/register" onClick={() => setMenuOpen(false)}>
                <UserPlus size={18} /> Register
              </Link>
            </>
          )}
        </nav>
      )}
    </header>
  );
}

function RequireLogin({ children }) {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  return children;
}

function RequireSupplier({ children }) {
  const { isSupplier, loading, user } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!isSupplier) {
    return (
      <div>
        <h1 className="page-title">
          <Package size={26} /> Supplier area
        </h1>
        <p>Suppliers only — buyers shop in the catalogue.</p>
        <Link className="button" to="/catalogue">
          Back to the catalogue
        </Link>
      </div>
    );
  }
  // A supplier who only applied (status "pending") can log in, but
  // sees this message instead of the dashboard — the server blocks
  // every supplier route until the admin approves the account.
  if (user.status !== "approved") {
    return (
      <div>
        <h1 className="page-title">
          <Briefcase size={26} /> Supplier application pending
        </h1>
        <p>
          Your supplier application is {user.status}. Supplier tools
          unlock once the admin approves it.
        </p>
        <Link className="button" to="/catalogue">
          Back to the catalogue
        </Link>
      </div>
    );
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAdmin, loading, user } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!user) return <Navigate to="/login?tab=admin" replace />;
  if (!isAdmin) {
    return (
      <div>
        <h1 className="page-title">
          <ShieldCheck size={26} /> Admin area
        </h1>
        <p>Admins only — suppliers manage their store in the supplier area.</p>
        <Link className="button" to="/">
          Back to the home page
        </Link>
      </div>
    );
  }
  return children;
}

function RequireApprovedBuyer({ children }) {
  const { isApprovedBuyer, loading, user } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!isApprovedBuyer) {
    return (
      <div>
        <h1>Checkout is locked</h1>
        <p>
          Your business account is {user.status}. Wholesale prices and
          ordering unlock once the supplier approves it.
        </p>
        <Link className="button" to="/catalogue">
          Back to the catalogue
        </Link>
      </div>
    );
  }
  return children;
}

export default function App() {
  // Confirm the tree mounted, so the boot watchdog in index.html
  // never shows its "still loading" message for a mounted app.
  useEffect(() => {
    window.__ssMounted = true;
  }, []);

  return (
    <BoundaryWithRouteReset>
      <AuthProvider>
        <CartProvider>
          <Header />
        <main className="container">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/catalogue" element={<Catalogue />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/register-supplier" element={<RegisterSupplier />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route
              path="/admin"
              element={
                <RequireLogin>
                  <RequireAdmin>
                    <AdminDashboard />
                  </RequireAdmin>
                </RequireLogin>
              }
            />
            <Route
              path="/checkout"
              element={
                <RequireLogin>
                  <RequireApprovedBuyer>
                    <Checkout />
                  </RequireApprovedBuyer>
                </RequireLogin>
              }
            />
            <Route
              path="/orders"
              element={
                <RequireLogin>
                  <Orders />
                </RequireLogin>
              }
            />
            <Route
              path="/orders/:id"
              element={
                <RequireLogin>
                  <Orders />
                </RequireLogin>
              }
            />
            <Route
              path="/invoices"
              element={
                <RequireLogin>
                  <Invoices />
                </RequireLogin>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireLogin>
                  <Profile />
                </RequireLogin>
              }
            />
            <Route
              path="/supplier"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <SupplierDashboard />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/buyers"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <Buyers />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/products"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <ProductsAdmin />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/orders"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <OrdersAdmin />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/orders/:id"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <OrdersAdmin />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/invoices"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <InvoicesAdmin />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/analytics"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <Analytics />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="/supplier/scan"
              element={
                <RequireLogin>
                  <RequireSupplier>
                    <Scan />
                  </RequireSupplier>
                </RequireLogin>
              }
            />
            <Route
              path="*"
              element={
                <div>
                  <h1>Page not found</h1>
                  <Link to="/">Back to the home page</Link>
                </div>
              }
            />
          </Routes>
        </main>
        <ChatWidget />
        <Footer />
      </CartProvider>
    </AuthProvider>
    </BoundaryWithRouteReset>
  );
}
