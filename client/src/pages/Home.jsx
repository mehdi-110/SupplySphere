// Home page — visual first, almost no text. Hero, photo category
// cards, icon features, 3-step how-it-works, AI banner. It does not
// call the API.
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Recommendations from "../components/Recommendations";
import { CATEGORIES, categoryEmoji, categoryImage, categoryLabel } from "../utils/money";

const FEATURES = [
  { emoji: "💰", title: "Bulk savings" },
  { emoji: "🚚", title: "Fast delivery" },
  { emoji: "📦", title: "Live tracking" },
  { emoji: "🔁", title: "Repeat orders" },
  { emoji: "🤖", title: "AI help" },
  { emoji: "🛡️", title: "Approved wholesale" },
];

const STEPS = [
  { num: 1, emoji: "📝", title: "Register" },
  { num: 2, emoji: "✅", title: "Get approved" },
  { num: 3, emoji: "🛒", title: "Order in bulk" },
];

export default function Home() {
  const { isLoggedIn, user } = useAuth();

  return (
    <div>
      <section className="hero">
        <div>
          <span className="hero-badge">✨ Premium wholesale</span>
          <h1>
            Stationery, in bulk. <span className="hero-emoji">📦</span>
          </h1>
          <p>Wholesale prices for schools, retailers &amp; offices.</p>
          <div className="hero-actions">
            <Link className="button" to="/catalogue">
              🛍️ Shop now
            </Link>
            {!isLoggedIn && (
              <Link className="button button-secondary" to="/register">
                🚀 Join free
              </Link>
            )}
          </div>
          <div className="trust-row">
            <span className="trust-pill">⭐⭐⭐⭐⭐ 4.9/5</span>
            <span className="trust-pill">🔒 Secure checkout</span>
            <span className="trust-pill">🚚 Fast delivery</span>
            <span className="trust-pill">💳 Easy payment</span>
          </div>
          {isLoggedIn && user && user.status === "pending" && (
            <p className="notice">⏳ Approval pending — prices unlock soon.</p>
          )}
        </div>
        <div className="hero-visual" aria-hidden="true">
          <img
            src="https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=900&q=80"
            alt=""
          />
          <span className="hero-float f1">📚</span>
          <span className="hero-float f2">✏️</span>
          <span className="hero-float f3">🎨</span>
        </div>
      </section>

      <div className="stat-strip">
        <div className="stat-strip-item stagger-1 fade-up">
          <span className="stat-emoji">📚</span>
          <strong>7</strong>
          <span>Categories</span>
        </div>
        <div className="stat-strip-item stagger-2 fade-up">
          <span className="stat-emoji">💰</span>
          <strong>10%</strong>
          <span>Off 100+ packs</span>
        </div>
        <div className="stat-strip-item stagger-3 fade-up">
          <span className="stat-emoji">🏫</span>
          <strong>Schools</strong>
          <span>Retailers &amp; offices</span>
        </div>
        <div className="stat-strip-item stagger-4 fade-up">
          <span className="stat-emoji">🤖</span>
          <strong>AI</strong>
          <span>Chat &amp; picks</span>
        </div>
      </div>

      <p className="eyebrow">✨ Premium wholesale</p>
      <h2 className="section-title">🛍️ Shop by category</h2>
      <div className="category-grid">
        {CATEGORIES.map((category, i) => (
          <Link
            key={category}
            className={`category-card stagger-${(i % 6) + 1}`}
            to={`/catalogue?category=${category}`}
          >
            <img src={categoryImage(category)} alt="" loading="lazy" />
            <span className="category-overlay">
              <span className="category-emoji">{categoryEmoji(category)}</span>
              <strong>{categoryLabel(category)}</strong>
            </span>
          </Link>
        ))}
      </div>

      <Recommendations />

      <p className="eyebrow">✨ Why us</p>
      <h2 className="section-title">✨ Why SupplySphere</h2>
      <section className="features-grid">
        {FEATURES.map((feature, i) => (
          <div key={feature.title} className={`feature-card stagger-${(i % 6) + 1}`}>
            <span className="feature-emoji">{feature.emoji}</span>
            <h3>{feature.title}</h3>
          </div>
        ))}
      </section>

      <h2 className="section-title">👉 How it works</h2>
      <section className="steps-grid">
        {STEPS.map((step, i) => (
          <div key={step.num} className={`step-card stagger-${i + 1}`}>
            <span className="step-num">{step.num}</span>
            <span className="step-emoji">{step.emoji}</span>
            <h3>{step.title}</h3>
          </div>
        ))}
      </section>

      <div className="ai-banner">
        <span className="ai-emoji">🤖</span>
        <div>
          <h3>Ask the AI assistant</h3>
          <p>Order status, prices, stock — tap 💬 bottom right.</p>
        </div>
      </div>
    </div>
  );
}
