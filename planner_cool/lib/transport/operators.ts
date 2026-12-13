const OPERATOR_HOMEPAGES: Record<string, string[]> = {
  FR: ["https://www.sncf-connect.com/"],
  DE: ["https://www.bahn.de/"],
  IT: ["https://www.trenitalia.com/"],
  ES: ["https://www.renfe.com/"],
  CH: ["https://www.sbb.ch/"],
  GB: ["https://www.nationalrail.co.uk/"],
  NL: ["https://www.ns.nl/"],
  BE: ["https://www.belgiantrain.be/"],
  AT: ["https://www.oebb.at/"],
  JP: ["https://www.jreast.co.jp/e/"],
  KR: ["https://www.letskorail.com/"],
  IN: ["https://www.irctc.co.in/"],
  TH: ["https://www.railway.co.th/"],
  VN: ["https://dsvn.vn/"],
  TR: ["https://www.tcdd.gov.tr/"],
  EU: ["https://www.eurostar.com/"],
  BUS: ["https://www.flixbus.com/"],
};

export const GENERIC_OPERATOR_LINKS = ["https://www.flixbus.com/"];

export function operatorLinks(
  fromCountryIso2?: string | null,
  toCountryIso2?: string | null,
): string[] {
  const links = new Set<string>();
  for (const iso2 of [fromCountryIso2, toCountryIso2]) {
    if (!iso2) continue;
    for (const link of OPERATOR_HOMEPAGES[iso2.toUpperCase()] ?? []) links.add(link);
    if (iso2.toUpperCase() === "GB" || iso2.toUpperCase() === "FR") links.add("https://www.eurostar.com/");
  }
  if (!links.size) {
    for (const link of GENERIC_OPERATOR_LINKS) links.add(link);
  }
  return Array.from(links).slice(0, 2);
}
