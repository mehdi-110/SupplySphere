// SupplySphere buyer frontend — routing and layout.
// Routes: / (home), /catalogue, /login, /register, /checkout,
// /orders, /orders/:id, /invoices. Checkout, orders and invoices need
// a logged-in user; checkout additionally needs an approved business
// account, because the server only accepts orders from approved buyers.
// The supplier dashboard is a later step and is not routed here yet.
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider, useCart } from "./context/CartContext";
import Home from "./pages/Home";
import Catalogue from "./pages/Catalogue";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Checkout from "./pages/Checkout";
import Orders from "./pages/Orders";
import Invoices from "./pages/Invoices";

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
        <Link to="/catalogue">Catalogue</Link>
        {isLoggedIn && <Link to="/orders">My orders</Link>}
        {isLoggedIn && <Link to="/invoices">Invoices</Link>}
        <Link to="/checkout">Cart ({cartCount} packs)</Link>
        {isLoggedIn ? (
          <>
            <span className="header-user">
              {user.businessName || user.name}
              {user.status === "pending" ? " (pending approval)" : ""}
            </span>
            <button className="button button-link" type="button" onClick={handleLogout}>
              Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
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
        <footer className="site-footer">
          <p>SupplySphere — Wholesale Stationery Ordering Portal</p>
        </footer>
      </CartProvider>
    </AuthProvider>
  );
}
