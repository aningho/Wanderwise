import {
  Bookmark,
  Map,
  ShieldAlert,
  Utensils,
  Wallet,
} from "lucide-react";

const features = [
  {
    icon: Map,
    title: "Personalized Itinerary",
    text: "A plan shaped around your pace, interests and travel time.",
  },
  {
    icon: Wallet,
    title: "Smart Budgeting",
    text: "Clear cost estimates, a reserve and honest over-budget warnings.",
  },
  {
    icon: ShieldAlert,
    title: "Travel Safety Alerts",
    text: "Weather, advisories, local laws and emergency numbers in one place.",
  },
  {
    icon: Utensils,
    title: "Food Recommendations",
    text: "Local dishes with dietary flags and realistic meal costs.",
  },
  {
    icon: Bookmark,
    title: "Save & Share",
    text: "Keep trips on this device or sync them to your account, copy the plan or print it as a PDF.",
  },
];

export function FeatureStrip() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" aria-labelledby="features-heading">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Why WanderWise</p>
          <h2 id="features-heading" className="section-title mt-1">
            Less planning admin. More trip.
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted">
          We show assumptions and sources instead of pretending every number is certain.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="glass-soft p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-sm font-bold text-ink">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
