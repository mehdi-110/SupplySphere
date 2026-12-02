// Live Order Tracking Timeline: the order status as a timeline.
// The flow is pending -> confirmed -> packed -> shipped -> delivered.
// A cancelled order shows that state instead of the timeline.
const STEPS = ["pending", "confirmed", "packed", "shipped", "delivered"];

const STEP_LABELS = {
  pending: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};

const STEP_EMOJIS = {
  pending: "📝",
  confirmed: "✅",
  packed: "📦",
  shipped: "🚚",
  delivered: "🎉",
};

export default function OrderTimeline({ status }) {
  if (status === "cancelled") {
    return (
      <div className="timeline">
        <p className="error">❌ This order was cancelled.</p>
      </div>
    );
  }

  const currentIndex = STEPS.indexOf(status);

  return (
    <ol className="timeline">
      {STEPS.map((step, index) => (
        <li
          key={step}
          className={
            index < currentIndex
              ? "timeline-step timeline-step-done"
              : index === currentIndex
                ? "timeline-step timeline-step-current"
                : "timeline-step"
          }
        >
          <span className="timeline-emoji" aria-hidden="true">
            {STEP_EMOJIS[step]}
          </span>
          <span>{STEP_LABELS[step]}</span>
        </li>
      ))}
    </ol>
  );
}
