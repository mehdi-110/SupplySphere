// Chat widget — custom support chat on the buyer site.
//
// A small button at the bottom right opens a chat panel. Messages go
// to POST /api/ai/chat (public, rate-limited); the reply comes with a
// source ("rule", "ollama" or "handover"). When the assistant hands
// over, a "Talk to a supplier" button appears. This is the custom
// chat widget first responder (see docs/AI.md). On human handover it
// opens the real Chatwoot widget (loaded in client/index.html), which
// is the live-chat channel to supplier staff:
// same chatbot brain, no paid plan needed.
import { useEffect, useState } from "react";
import { Bot, Headphones, MessageCircle, Send, X } from "lucide-react";
import api, { apiErrorMessage } from "../api/client";

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      from: "bot",
      text: "Hi! I am the SupplySphere assistant. Ask me about an order, price, stock or delivery.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [handover, setHandover] = useState(false);
  const [error, setError] = useState("");

  // The Chatwoot launcher bubble must stay hidden: the custom button is
  // the only chat button on the page. The SDK reads hideMessageBubble
  // from window.chatwootSettings (set in index.html before the SDK
  // loads); hide it again here as soon as the widget is ready, so the
  // bubble can never sit on top of this button on a phone.
  useEffect(() => {
    function hideBubble() {
      // Guarded: with hideMessageBubble set, the SDK may not render
      // a bubble element at all, and toggleBubbleVisibility then
      // throws "Cannot read properties of null (reading 'classList')"
      // inside the SDK. That throw used to reach the app error
      // boundary and replace the whole page with "Something went
      // wrong" on some loads. Hiding an already-hidden bubble is
      // optional, so never let it break the page.
      try {
        if (
          window.$chatwoot &&
          typeof window.$chatwoot.toggleBubbleVisibility === "function" &&
          document.querySelector(".woot-widget-bubble")
        ) {
          window.$chatwoot.toggleBubbleVisibility("hide");
        }
      } catch {
        // Bubble already hidden or SDK not ready: nothing to do.
      }
    }
    window.addEventListener("chatwoot:ready", hideBubble);
    hideBubble();
    return () => window.removeEventListener("chatwoot:ready", hideBubble);
  }, []);

  function openChatwoot() {
    if (window.$chatwoot) {
      try {
        if (
          typeof window.$chatwoot.toggleBubbleVisibility === "function" &&
          document.querySelector(".woot-widget-bubble")
        ) {
          window.$chatwoot.toggleBubbleVisibility("hide");
        }
      } catch {
        // See hideBubble above: never break the page for the bubble.
      }
      window.$chatwoot.toggle("open");
    } else {
      window.open("https://chat.labthrust.com", "_blank", "noopener");
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setError("");
    setMessages((prev) => [...prev, { from: "user", text }]);
    setBusy(true);
    try {
      const res = await api.post("/ai/chat", { message: text }, { timeout: 60000 });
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
            <span className="chat-bot-icon" aria-hidden="true">
              <Bot size={17} />
            </span>
            <img src="/logo.svg" alt="SupplySphere logo" className="chat-logo" />
            <strong>SupplySphere support</strong>
            <button type="button" className="button button-link" onClick={() => setOpen(false)} aria-label="Close chat">
              <X size={18} />
            </button>
          </div>
          <div className="chat-messages">
            {messages.map((msg, i) => (
              <p key={i} className={msg.from === "user" ? "chat-user" : "chat-bot"}>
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
            <p className="notice">
              <Headphones size={18} /> A supplier will follow up here.
              <button type="button" className="button" onClick={openChatwoot}>
                Talk to a supplier
              </button>
            </p>
          )}
          <form className="chat-form" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about an order, price or stock..."
              maxLength={1000}
            />
            <button className="button" type="submit" disabled={busy || !input.trim()}>
              <Send size={17} /> Send
            </button>
          </form>
        </div>
      )}
      <button
        type="button"
        className="chat-toggle"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
      >
        {open ? (
          <>
            <X size={18} /> <span className="chat-toggle-label">Close chat</span>
          </>
        ) : (
          <>
            <MessageCircle size={18} />
            <span className="chat-toggle-label">
              Need help?<span className="chat-toggle-extra"> Chat with us</span>
            </span>
          </>
        )}
      </button>
    </div>
  );
}
