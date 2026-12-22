export function exportCsv(filename: string, rows: (string | number)[][]) {
  // Neutralise spreadsheet formulas before exporting identifiers or user text.
  const escape = (v: string | number) =>
    `"${String(v)
      .replace(/^(?:\s*[=+@-]|[\t\r\n])/, "'$&")
      .replaceAll('"', '""')}"`;
  const blob = new Blob(
    ["\uFEFF", rows.map((row) => row.map(escape).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
