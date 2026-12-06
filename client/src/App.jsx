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
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  UserPlus,
  X,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import Home from "./pages/Home";
import Catalogue from "./pages/Catalogue";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import Checkout from "./pages/Checkout";
import Orders from "./pages/Orders";
import Invoices from "./pages/Invoices";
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
// Self-healing: a transient throw (bad cached data, a flaky render)
// retries once after ~1 second instead of leaving a dead screen, and
// the boundary resets whenever the route changes, so navigating away
// never keeps showing the error. The real error is stored on
// window.__ssLastError and shown in small text, so a user can report
// what actually failed instead of a bare "something went wrong".
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, retried: false };
    this.retryTimer = null;
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("SupplySphere failed to render:", error, info);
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
    if (!this.state.retried) {
      this.retryTimer = setTimeout(() => {
        this.setState({ hasError: false, error: null, retried: true });
      }, 1000);
    }
  }

  componentWillUnmount() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }

  render() {
    if (this.state.hasError) {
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
      to: "/orders",
      label: "My orders",
      icon: Package,
      show: isLoggedIn && user.role === "buyer",
    },
    {
      to: "/invoices",
      label: "Invoices",
      icon: Receipt,
      show: isLoggedIn && user.role === "buyer",
    },
  ].filter((link) => link.show);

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
          <Link
            className="header-cart-button"
            to="/checkout"
            aria-label={`Cart, ${cartCount} packs`}
          >
            <ShoppingCart size={20} />
            {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
          </Link>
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
          <NavLink to="/checkout" className={navLinkClass}>
            {cartLabel}
          </NavLink>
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
          <Link to="/checkout" onClick={() => setMenuOpen(false)}>
            {cartLabel}
          </Link>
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
            <Route path="/forgot-password" element={<ForgotPassword />} />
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
