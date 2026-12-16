// SupplySphere footer — premium, deep navy with a gold top border.
// Brand, quick links, categories, contact, newsletter, trust strip
// and a bottom bar. Lucide icons only, no emojis, minimal text.
// Social, privacy, terms and help links are placeholders (href="#")
// until the real pages and accounts exist. Contact details are
// placeholders too — replace them with the real business details.
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  Clock,
  CreditCard,
  Headphones,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { categoryLabel } from "../utils/money";
import { useCategories } from "../utils/categories";

const SOCIALS = ["Facebook", "Instagram", "LinkedIn", "YouTube"];

const TRUST_ITEMS = [
  { icon: ShieldCheck, label: "Secure checkout" },
  { icon: Truck, label: "Fast delivery" },
  { icon: CreditCard, label: "Easy payment" },
  { icon: Headphones, label: "Support, 7 days a week" },
];

export default function Footer() {
  const categories = useCategories();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  function handleSubscribe(event) {
    event.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
  }

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-newsletter">
          <div>
            <h2>Bulk deals, in your inbox.</h2>
            <p>New stock and wholesale offers, once a week.</p>
          </div>
          {subscribed ? (
            <p className="footer-subscribed">
              <Check size={18} /> Thanks — you are on the list.
            </p>
          ) : (
            <form className="footer-newsletter-form" onSubmit={handleSubscribe}>
              <label className="visually-hidden" htmlFor="footer-email">
                Email address
              </label>
              <input
                id="footer-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Your business email"
              />
              <button className="button button-gold" type="submit">
                Subscribe
              </button>
            </form>
          )}
        </div>

        <div className="footer-trust">
          {TRUST_ITEMS.map((item) => (
            <span key={item.label} className="footer-trust-item">
              <item.icon size={18} /> {item.label}
            </span>
          ))}
        </div>

        <div className="footer-grid">
          <div className="footer-col footer-brand">
            <Link className="footer-brand-link" to="/">
              <img src="/logo.svg" alt="SupplySphere logo" className="brand-logo" />
              <span>SupplySphere</span>
            </Link>
            <p>Wholesale stationery, in bulk.</p>
            <div className="footer-socials">
              {SOCIALS.map((label) => (
                <a key={label} href="#" aria-label={label}>
                  {label}
                  <ArrowUpRight size={13} />
                </a>
              ))}
            </div>
          </div>

          <div className="footer-col">
            <h3>Shop</h3>
            <Link to="/">Home</Link>
            <Link to="/catalogue">Catalogue</Link>
            <Link to="/orders">My orders</Link>
            <Link to="/invoices">Invoices</Link>
            <Link to="/login">Log in</Link>
            <Link to="/login?tab=supplier">Supplier login</Link>
            <Link to="/login?tab=admin">Admin login</Link>
            <Link to="/register">Register</Link>
          </div>

          <div className="footer-col">
            <h3>Categories</h3>
            {categories.map((slug) => (
              <Link key={slug} to={`/catalogue?category=${slug}`}>
                {categoryLabel(slug)}
              </Link>
            ))}
          </div>

          <div className="footer-col">
            <h3>Contact</h3>
            <p>
              <MapPin size={16} /> Lahore, Pakistan
            </p>
            <p>
              <Phone size={16} /> +92 300 0000000
            </p>
            <p>
              <Mail size={16} /> support@supplysphere.com
            </p>
            <p>
              <Clock size={16} /> Mon–Sat, 9:00 AM – 6:00 PM
            </p>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="footer-bottom-inner">
          <span>© 2026 SupplySphere. All rights reserved.</span>
          <span className="footer-legal">
            <a href="#">Privacy</a>
            <a href="#">Terms</a>
            <a href="#">Help</a>
          </span>
        </div>
      </div>
    </footer>
  );
}
