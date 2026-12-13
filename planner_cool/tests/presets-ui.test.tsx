import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

import { getPackage } from "@/lib/presets/packages";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { PackageCard } from "@/components/presets/PackageCard";
import { CustomizeDrawer } from "@/components/presets/CustomizeDrawer";

describe("package card", () => {
  it("shows the price with an indicative label and both actions", () => {
    const france = getPackage("france")!;
    const html = renderToStaticMarkup(
      <PackageCard pkg={france} onCustomise={() => undefined} />,
    );

    expect(html).toContain("France");
    expect(html).toContain("Starting from");
    expect(html).toContain("Indicative");
    expect(html).toContain("9 days · 3 stops");
    expect(html).toContain("Customise");
    expect(html).toContain("Plan this trip");
  });
});

describe("customise drawer", () => {
  it("shows live indicative pricing and the disclaimer", () => {
    const southKorea = getPackage("south-korea")!;
    const html = renderToStaticMarkup(
      <AuthProvider>
        <CustomizeDrawer pkg={southKorea} onClose={() => undefined} />
      </AuthProvider>,
    );

    expect(html).toContain("Customise South Korea");
    expect(html).toContain("Indicative total");
    expect(html).toContain("per person");
    expect(html).toContain("Budget");
    expect(html).toContain("Balanced");
    expect(html).toContain("Premium");
    expect(html).toContain(
      "Indicative starting budgets per person. Real costs depend on dates, flights and choices.",
    );
    expect(html).toContain("Save this idea");
    expect(html).toContain("Plan this trip");
  });
});
