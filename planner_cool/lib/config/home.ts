export function homeCountry(): string {
  return (process.env.HOME_COUNTRY ?? "IN").trim().toUpperCase() || "IN";
}

export function homeCurrency(): string {
  return (process.env.HOME_CURRENCY ?? "INR").trim().toUpperCase() || "INR";
}
