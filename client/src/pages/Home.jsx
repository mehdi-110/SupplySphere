// Home page — visual first, almost no text. Hero, photo category
// cards, icon features, 3-step how-it-works, AI banner. It does not
// call the API.
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  Bot,
  Building,
  Clock,
  CreditCard,
  Layers,
  PackageSearch,
  Percent,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Truck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Recommendations from "../components/Recommendations";
import { useCategories } from "../utils/categories";
import {
  categoryColor,
  categoryIcon,
  categoryImage,
  categoryLabel,
} from "../utils/money";

const FEATURES = [
  { icon: Percent, title: "Bulk savings" },
  { icon: Truck, title: "Fast delivery" },
  { icon: PackageSearch, title: "Live tracking" },
  { icon: RotateCcw, title: "Repeat orders" },
  { icon: Bot, title: "AI help" },
  { icon: ShieldCheck, title: "Approved wholesale" },
];

const STEPS = [
  { num: 1, icon: UserPlus, title: "Register" },
  { num: 2, icon: BadgeCheck, title: "Get approved" },
  { num: 3, icon: ShoppingCart, title: "Order in bulk" },
];

const STATS = [
  { icon: Layers, color: "#1d4ed8", value: "7", label: "Categories" },
  { icon: Percent, color: "#0d9488", value: "10%", label: "Off 100+ packs" },
  { icon: Building, color: "#6d28d9", value: "Schools", label: "Retailers & offices" },
  { icon: Bot, color: "#be185d", value: "AI", label: "Chat & picks" },
];

export default function Home() {
  const categories = useCategories();
  const { isLoggedIn, user } = useAuth();

  return (
    <div>
      <section className="hero">
        <div>
          <span className="hero-badge">
            <Sparkles size={14} /> Premium wholesale
          </span>
          <h1>
            Stationery, in bulk. <span className="hero-accent">Wholesale prices.</span>
          </h1>
          <p>Wholesale prices for schools, retailers &amp; offices.</p>
          <div className="hero-actions">
            <Link className="button" to="/catalogue">
              <ShoppingBag size={18} /> Shop now
            </Link>
            {!isLoggedIn && (
              <Link className="button button-secondary" to="/register">
                <UserPlus size={18} /> Join free
              </Link>
            )}
          </div>
          <div className="trust-row">
            <span className="trust-pill">
              <Star size={15} fill="currentColor" /> 4.9/5
            </span>
            <span className="trust-pill">
              <ShieldCheck size={15} /> Secure checkout
            </span>
            <span className="trust-pill">
              <Truck size={15} /> Fast delivery
            </span>
            <span className="trust-pill">
              <CreditCard size={15} /> Easy payment
            </span>
          </div>
          {isLoggedIn && user && user.status === "pending" && (
            <p className="notice">
              <Clock size={18} /> Approval pending — prices unlock soon.
            </p>
          )}
        </div>
        <div className="hero-visual">
          <img
            src="https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=1200&q=80"
            alt="Notebooks and stationery"
          />
        </div>
      </section>

      <div className="stat-strip">
        {STATS.map((stat, i) => (
          <div className="stat-strip-item stagger-1 fade-up" key={stat.label}>
            <span
              className="stat-icon"
              style={{ backgroundColor: `${stat.color}14`, color: stat.color }}
            >
              <stat.icon size={22} />
            </span>
            <strong>{stat.value}</strong>
            <span className="stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      <p className="eyebrow">Premium wholesale</p>
      <h2 className="section-title">
        <ShoppingBag size={24} /> Shop by category
      </h2>
      <div className="category-grid">
        {categories.map((category, i) => {
          const Icon = categoryIcon(category);
          const color = categoryColor(category);
          return (
            <Link
              key={category}
              className={`category-card stagger-${(i % 6) + 1}`}
              to={`/catalogue?category=${category}`}
            >
              <img src={categoryImage(category)} alt="" loading="lazy" />
              <span className="category-overlay">
                <span className="category-icon" style={{ color }}>
                  <Icon size={20} />
                </span>
                <strong>{categoryLabel(category)}</strong>
              </span>
            </Link>
          );
        })}
      </div>

      <Recommendations />

      <p className="eyebrow">Why us</p>
      <h2 className="section-title">
        <ShieldCheck size={24} /> Why SupplySphere
      </h2>
      <section className="features-grid">
        {FEATURES.map((feature, i) => (
          <div key={feature.title} className={`feature-card stagger-${(i % 6) + 1}`}>
            <span className="feature-icon">
              <feature.icon size={24} />
            </span>
            <h3>{feature.title}</h3>
          </div>
        ))}
      </section>

      <h2 className="section-title">
        <BadgeCheck size={24} /> How it works
      </h2>
      <section className="steps-grid">
        {STEPS.map((step, i) => (
          <div key={step.num} className={`step-card stagger-${i + 1}`}>
            <span className="step-num">{step.num}</span>
            <br />
            <span className="step-icon">
              <step.icon size={22} />
            </span>
            <h3>{step.title}</h3>
          </div>
        ))}
      </section>

      <div className="ai-banner">
        <span className="ai-icon">
          <Bot size={26} />
        </span>
        <div>
          <h3>Ask the AI assistant</h3>
          <p>Order status, prices, stock — tap the chat button at the bottom right.</p>
        </div>
      </div>
    </div>
  );
}
