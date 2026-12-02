// Home page: a short introduction to SupplySphere and links into the
// catalogue, registration and login. It does not call the API.
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Recommendations from "../components/Recommendations";

export default function Home() {
  const { isLoggedIn, user } = useAuth();

  return (
    <div>
      <section className="hero">
        <h1>Wholesale stationery, ordered in bulk.</h1>
        <p>
          SupplySphere is the ordering portal for one stationery wholesaler
          selling in bulk to retailers, schools and offices. Register a
          business account, get approved, and order schoolbooks, exercise
          books, notebooks, writing materials, paper, filing supplies and
          art materials by the pack.
        </p>
        <div className="hero-actions">
          <Link className="button" to="/catalogue">
            Browse the catalogue
          </Link>
          {!isLoggedIn && (
            <Link className="button button-secondary" to="/register">
              Register a business account
            </Link>
          )}
        </div>
        {isLoggedIn && user && user.status === "pending" && (
          <p className="notice">
            Your business account is pending approval. Wholesale prices and
            ordering unlock once the supplier approves it.
          </p>
        )}
      </section>

      <Recommendations />

      <section className="features-grid">
        <div className="feature-card">
          <h3>Bulk ordering</h3>
          <p>
            Combine several products in one order, with pack sizes, stock
            and minimum order quantities shown on every listing.
          </p>
        </div>
        <div className="feature-card">
          <h3>Bulk savings</h3>
          <p>
            Orders of 50 packs or more get 5% off, and 100 packs or more
            get 10% off. The savings are shown live as you build the order.
          </p>
        </div>
        <div className="feature-card">
          <h3>Order tracking</h3>
          <p>
            Follow every order from pending to delivered, view its invoice
            and check its payment status.
          </p>
        </div>
        <div className="feature-card">
          <h3>Repeat orders</h3>
          <p>
            Copy last term&apos;s order, adjust the quantities and confirm
            it at current prices.
          </p>
        </div>
      </section>
    </div>
  );
}
