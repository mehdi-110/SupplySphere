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
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import {
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  UserPlus,
} from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import Home from "./pages/Home";
import Catalogue from "./pages/Catalogue";
import Login from "./pages/Login";
import Register from "./pages/Register";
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

function Header() {
  const { user, isLoggedIn, logout } = useAuth();
  const { items } = useCart();
  const navigate = useNavigate();
  const cartCount = items.reduce((sum, line) => sum + line.qtyPacks, 0);

  function handleLogout() {
    logout();
    navigate("/");
  }

  return (
    <header className="site-header">
      <Link className="brand" to="/">
        <img src="/logo.svg" alt="SupplySphere logo" className="brand-logo" />
        <span>SupplySphere</span>
      </Link>
      <nav>
        <Link to="/catalogue">
          <ShoppingBag size={17} /> Catalogue
        </Link>
        {isLoggedIn && user.role === "supplier" && (
          <Link to="/supplier">
            <LayoutDashboard size={17} /> Supplier
          </Link>
        )}
        {isLoggedIn && user.role === "buyer" && (
          <Link to="/orders">
            <Package size={17} /> My orders
          </Link>
        )}
        {isLoggedIn && user.role === "buyer" && (
          <Link to="/invoices">
            <Receipt size={17} /> Invoices
          </Link>
        )}
        <Link to="/checkout">
          <ShoppingCart size={17} /> Cart{" "}
          {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
        </Link>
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
            <Link to="/login">
              <LogIn size={17} /> Log in
            </Link>
            <Link to="/register">
              <UserPlus size={17} /> Register
            </Link>
          </>
        )}
      </nav>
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
  return (
    <AuthProvider>
      <CartProvider>
        <Header />
        <main className="container">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/catalogue" element={<Catalogue />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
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
        <footer className="site-footer">
          <p>SupplySphere — Wholesale stationery, in bulk.</p>
        </footer>
      </CartProvider>
    </AuthProvider>
  );
}
