// Chat widget — custom support chat on the buyer site.
//
// A small button at the bottom right opens a chat panel. Messages go
// to POST /api/ai/chat (public, rate-limited); the reply comes with a
// source ("rule", "ollama" or "handover"). When the assistant hands
// over, a "Talk to a supplier" button appears. This is the custom
// chat widget alternative to the Chatwoot widget (see docs/AI.md):
// same chatbot brain, no paid plan needed.
import { useState } from "react";
import api, { apiErrorMessage } from "../api/client";

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      from: "bot",
      text: "👋 Hi! I am the SupplySphere assistant. Ask me about an order, price, stock or delivery.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [handover, setHandover] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setError("");
    setMessages((prev) => [...prev, { from: "user", text }]);
    setBusy(true);
    try {
      const res = await api.post("/ai/chat", { message: text });
      setMessages((prev) => [...prev, { from: "bot", text: res.data.reply }]);
      if (res.data.handover) setHandover(true);
    } catch (err) {
      setError(apiErrorMessage(err, "Chat is not available right now."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-widget">
      {open && (
        <div className="chat-panel">
          <div className="chat-header">
            <span aria-hidden="true">🤖</span>
            <img src="/logo.svg" alt="SupplySphere logo" className="chat-logo" />
            <strong>SupplySphere support</strong>
            <button type="button" className="button button-link" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <p key={i} className={msg.from === "user" ? "chat-user" : "chat-bot"}>
                {msg.from === "bot" ? "🤖 " : ""}
                {msg.text}
              </p>
            ))}
            {busy && (
              <p className="chat-bot typing-dots" aria-label="Typing">
                <span />
                <span />
                <span />
              </p>
            )}
            {error && <p className="error">{error}</p>}
          </div>
          {handover && (
            <p className="notice">🙋 A supplier will follow up here.</p>
          )}
          <form className="chat-form" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about an order, price or stock..."
              maxLength={1000}
            />
            <button className="button" type="submit" disabled={busy || !input.trim()}>
              📤 Send
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        className="chat-toggle"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        {open ? "✕ Close chat" : "💬 Need help? Chat with us"}
      </button>
    </div>
  );
}
