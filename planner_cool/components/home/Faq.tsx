import Link from "next/link";
import { Plus } from "lucide-react";

const FAQS = [
  {
    question: "Do I need a destination?",
    answer:
      "No. WanderWise compares three places first, then builds the one you pick.",
  },
  {
    question: "How much do I need to fill in?",
    answer: "As little as you like. One field is enough.",
  },
  {
    question: "Does WanderWise book or take payment?",
    answer: "No. It only provides search links and stores no payment details.",
  },
  {
    question: "Are the prices exact?",
    answer: "Costs are marked verified or estimate. Check before booking.",
  },
  {
    question: "What happens to my data?",
    answer:
      "Guest trips stay on your device. Signed-in trips are saved to your account. We never ask for a passport number, exact date of birth, sex or marital status.",
  },
];

/** Scene 8: static accessible accordion, facts taken from the About page. */
export function Faq() {
  return (
    <section
      aria-labelledby="faq-heading"
      className="section-shell grid gap-8 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 sm:py-28"
    >
      <div className="lg:sticky lg:top-28 lg:self-start">
        <p className="eyebrow">The small print</p>
        <h2 id="faq-heading" className="display display-h2 mt-3 text-ink">
          Things you might ask
        </h2>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
          Straight answers, in the same spirit as the planner: no surprises, no invented certainty.
        </p>
        <Link href="/about" className="btn-secondary mt-5 text-xs">
          More about WanderWise
        </Link>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, index) => (
          <details
            key={item.question}
            className="group rounded-2xl border-2 border-ink bg-card shadow-[4px_4px_0_var(--ink)] open:bg-paper"
          >
            <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 text-left sm:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex items-baseline gap-3">
                <span aria-hidden="true" className="text-[10px] font-bold tabular-nums text-muted">
                  0{index + 1}
                </span>
                <span className="text-base font-extrabold text-ink sm:text-lg">{item.question}</span>
              </span>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun transition-transform duration-200 group-open:rotate-45">
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              </span>
            </summary>
            <div className="px-4 pb-5 pl-[3.1rem] sm:px-5 sm:pl-[3.5rem]">
              <p className="max-w-2xl text-sm leading-relaxed text-muted">{item.answer}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
