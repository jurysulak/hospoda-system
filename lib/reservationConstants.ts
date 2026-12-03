// Konstanty rezervací – bez databáze, aby šly použít i v prohlížeči
export const AREAS = ["Hlavní sál", "Soukromý salonek", "Letní zahrádka"] as const;
export const STATUSES = { NEW: "Nová", CONFIRMED: "Potvrzená", CANCELLED: "Zrušená" } as const;
