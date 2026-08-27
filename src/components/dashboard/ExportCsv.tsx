"use client";

export function ExportCsv({
  csv,
  filename,
}: {
  csv: string;
  filename: string;
}) {
  function download() {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={download}
      className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm"
    >
      Download CSV
    </button>
  );
}
