import { zipSync } from "fflate";
import { EXCEL_TYPE, excelFileName, excelParts, type TableBook } from "@catervas/core";

/*
 * Downloading a spreadsheet as an Excel file (.xlsx), in the browser. What goes into the file is built in core
 * (excel.ts), which the workspace export uses too; here it is zipped and handed to the browser.
 */

export { columnName, EXCEL_CELL_LIMIT, EXCEL_TYPE, excelDate, excelFileName, sheetNames } from "@catervas/core";

/** The spreadsheet as the bytes of an .xlsx file. The table with id `openOn` is the one Excel shows first. */
export function excelFile(book: TableBook, openOn?: string): Uint8Array {
  return zipSync(excelParts(book, openOn), { level: 6 });
}

/** Download the spreadsheet as an Excel file named after it. */
export function downloadExcel(book: TableBook, name: string, openOn?: string): void {
  const blob = new Blob([excelFile(book, openOn) as BlobPart], { type: EXCEL_TYPE });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = excelFileName(name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
