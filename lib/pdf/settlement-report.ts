import type {
  Expense,
  MemberBalance,
  SimplifiedTransaction,
  Trip,
} from "@/types/tripsplit";
import { formatDateShort } from "@/lib/utils";

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === "₹") return "INR ";
      if (ch === "€") return "EUR ";
      if (ch === "£") return "GBP ";
      if (ch === "→") return "->";
      return " ";
    })
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatPlainCurrency(amount: number, currency: string): string {
  return `${currency.toUpperCase()} ${amount.toFixed(2)}`;
}

/**
 * Pure TypeScript PDF 1.4 Generator producing a crisp Settlement Report without
 * external PDF packages.
 */
export function buildSettlementReportPdf(params: {
  trip: Trip;
  balances: MemberBalance[];
  transactions: SimplifiedTransaction[];
  expenses: Expense[];
}): Blob {
  const { trip, balances, transactions, expenses } = params;
  const totalSpend = expenses.reduce((sum, e) => sum + e.amount, 0);

  const lines: Array<{ text: string; size: number; bold?: boolean }> = [
    { text: `TRIPSPLIT - SETTLEMENT REPORT`, size: 18, bold: true },
    { text: `${trip.name} (${trip.origin} -> ${trip.destination})`, size: 12, bold: true },
    {
      text: `Dates: ${formatDateShort(trip.startDate)} - ${formatDateShort(
        trip.endDate
      )}   |   Status: ${trip.status.toUpperCase()}   |   Code: ${trip.joinCode}`,
      size: 9,
    },
    {
      text: `Total Group Spend: ${formatPlainCurrency(totalSpend, trip.baseCurrency)}   |   Expenses Logged: ${expenses.length}`,
      size: 10,
      bold: true,
    },
    { text: "--------------------------------------------------------------------------------", size: 9 },
    { text: "MEMBER BALANCES", size: 12, bold: true },
  ];

  for (const b of balances) {
    const label = b.netBalance > 0.005 ? "RECEIVES" : b.netBalance < -0.005 ? "OWES" : "SETTLED";
    lines.push({
      text: `${b.name} (${b.role}) | Paid: ${formatPlainCurrency(
        b.amountPaid,
        trip.baseCurrency
      )} | Consumed: ${formatPlainCurrency(
        b.amountConsumed,
        trip.baseCurrency
      )} | Net: ${b.netBalance >= 0 ? "+" : ""}${formatPlainCurrency(
        b.netBalance,
        trip.baseCurrency
      )} [${label}]`,
      size: 9,
    });
  }

  lines.push({
    text: "--------------------------------------------------------------------------------",
    size: 9,
  });
  lines.push({ text: "OPTIMIZED SIMPLIFIED TRANSACTIONS (MIN CASH FLOW)", size: 12, bold: true });

  if (transactions.length === 0) {
    lines.push({ text: "All group balances are settled. Zero transfers required.", size: 10 });
  } else {
    transactions.forEach((tx, idx) => {
      lines.push({
        text: `${idx + 1}. ${tx.fromName} -> ${tx.toName}: ${formatPlainCurrency(
          tx.amount,
          trip.baseCurrency
        )}  [${tx.status}]`,
        size: 10,
      });
    });
  }

  lines.push({
    text: "--------------------------------------------------------------------------------",
    size: 9,
  });
  lines.push({ text: "EXPENSE LEDGER SUMMARY", size: 12, bold: true });

  expenses.slice(0, 24).forEach((exp) => {
    lines.push({
      text: `- ${formatDateShort(exp.date)} | ${exp.title} (${exp.category}) | ${formatPlainCurrency(
        exp.amount,
        trip.baseCurrency
      )}`,
      size: 9,
    });
  });

  // Build PDF page streams (supports automatic page wrapping)
  const pages: string[] = [];
  let y = 760;
  let stream = "";

  const pushLine = (line: { text: string; size: number; bold?: boolean }) => {
    if (y < 55) {
      pages.push(stream);
      stream = "";
      y = 760;
    }
    const font = line.bold ? "/F2" : "/F1";
    stream += `BT ${font} ${line.size} Tf 44 ${y} Td (${escapePdfText(line.text)}) Tj ET\n`;
    y -= line.size + 6;
  };

  for (const l of lines) {
    pushLine(l);
  }
  if (stream) pages.push(stream);

  // Assemble PDF objects
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const pagesPlaceholderIdx = addObj("");
  const pageIds: number[] = [];

  for (const content of pages) {
    const contentId = addObj(
      `<< /Length ${content.length} >>\nstream\n${content}endstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesPlaceholderIdx} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesPlaceholderIdx - 1] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pageIds.length} >>`;

  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesPlaceholderIdx} 0 R >>`);

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}
