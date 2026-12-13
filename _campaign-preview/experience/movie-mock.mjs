// Synthetic fixtures only. No TMDB lookup, copied metadata or identifiers.
export function mockResults(query) {
  const term = query.toLocaleLowerCase("es-MX");
  if (term === "error") throw new Error("Mock failure");
  const rows = [
    { id: 1, title: "Café de prueba", year: 1998 },
    { id: 2, title: "Café de prueba", originalTitle: "Mock Café", year: 2022 },
    { id: 3, title: "Lluvia de prueba", year: null },
  ];
  return { results: rows.filter(row => row.title.toLocaleLowerCase("es-MX").includes(term)) };
}
