import { HorizontalSteps } from "@/components/motion/HorizontalSteps";

const steps = [
  {
    number: "01",
    title: "Tell us a little",
    text: "Pick a starting city, dates and a budget. Everything else is optional.",
  },
  {
    number: "02",
    title: "We find and plan",
    text: "WanderWise compares destinations and builds a day-by-day plan with costs and safety notes.",
  },
  {
    number: "03",
    title: "Book and go",
    text: "Review the plan, adjust what you like and book directly with the provider.",
  },
] as const;

/** Scene 6: pinned horizontal panels on desktop, vertical timeline elsewhere. */
export function HowItWorks() {
  return <HorizontalSteps steps={steps} />;
}
