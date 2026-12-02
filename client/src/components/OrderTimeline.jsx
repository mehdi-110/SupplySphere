// Live Order Tracking Timeline: the order status as a timeline.
// The flow is pending -> confirmed -> packed -> shipped -> delivered.
// A cancelled order shows that state instead of the timeline.
import {
  BadgeCheck,
  CircleCheck,
  ClipboardList,
  Package,
  Truck,
  CircleX,
} from "lucide-react";

const STEPS = ["pending", "confirmed", "packed", "shipped", "delivered"];

const STEP_LABELS = {
  pending: "Order placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
};

const STEP_ICONS = {
  pending: ClipboardList,
  confirmed: CircleCheck,
  packed: Package,
  shipped: Truck,
  delivered: BadgeCheck,
};

export default function OrderTimeline({ status }) {
  if (status === "cancelled") {
    return (
      <div className="timeline">
        <p className="error">
          <CircleX size={18} /> This order was cancelled.
        </p>
      </div>
    );
  }

  const currentIndex = STEPS.indexOf(status);

  return (
    <ol className="timeline">
      {STEPS.map((step, index) => {
        const Icon = STEP_ICONS[step];
        return (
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
            <span className="timeline-icon" aria-hidden="true">
              <Icon size={17} />
            </span>
            <span>{STEP_LABELS[step]}</span>
          </li>
        );
      })}
    </ol>
  );
}
