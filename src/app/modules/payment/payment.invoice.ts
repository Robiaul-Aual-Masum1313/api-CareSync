import PDFDocument from "pdfkit";
import { createRequire } from "node:module";
import type { ObjectId } from "mongodb";

const require = createRequire(import.meta.url);
export type InvoicePayment = {
  _id: ObjectId; patientId: ObjectId; appointmentId: ObjectId; transactionId: string;
  createdAt: Date; amount: number; currency: string; status: string;
};
export type InvoiceVisit = {
  doctorId: ObjectId; doctorName: string; doctorRegistration?: string; specialty: string;
  clinic: string; city: string; mode: string; start: Date; end: Date; demo?: boolean; patientId: ObjectId;
};

const date = (value: Date) => value.toLocaleString("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka",
});

export function invoice(payment: InvoicePayment, visit: InvoiceVisit, patient: string) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: "CareSync consultation invoice", Author: "CareSync" } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    const ink = "#102f39", teal = "#006d64", muted = "#49636b", mint = "#e4f6ef";
    const text = (value: string, x: number, y: number, size = 11, color = ink, bold = false) =>
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color).text(value, x, y, { lineBreak: false });
    const line = (y: number) => doc.moveTo(44, y).lineTo(551, y).lineWidth(0.7).strokeColor("#c8dcdb").stroke();
    const money = (value: number) => payment.currency + " " + value.toLocaleString("en-US", { minimumFractionDigits: 2 });
    doc.rect(0, 0, 596, 7).fill(teal);
    doc.roundedRect(44, 37, 26, 26, 7).fill(teal);
    doc.rect(55, 42, 4, 16).rect(49, 48, 16, 4).fill("white");
    text("CareSync", 79, 40, 20, teal, true);
    doc.roundedRect(458, 36, 93, 28, 14).fill(mint);
    text("PAID", 491, 45, 11, teal, true);
    text("Consultation invoice", 44, 89, 27, ink, true);
    text("Invoice  CS-" + payment._id, 45, 128, 10, muted);
    text("Paid  " + date(payment.createdAt) + " (Dhaka)", 378, 128, 10, muted);
    line(155);
    let y = 177;
    function row(label: string, value: string) {
      text(label, 44, y, 10, muted);
      const clean = value.replace(/\s+/g, " ").trim();
      const runs = clean.match(/[\u0980-\u09ff\u200c\u200d]+|[^\u0980-\u09ff\u200c\u200d]+/gu) || ["-"];
      const font = (part: string) => /[\u0980-\u09ff]/.test(part)
        ? require.resolve("@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff") : "Helvetica";
      doc.fillColor(ink).fontSize(11);
      const width = () => runs.reduce((sum, part) => sum + doc.font(font(part)).widthOfString(part), 0);
      for (let size = 10; width() > 700 && size >= 7; size--) doc.fontSize(size);
      doc.x = 180;
      doc.y = y;
      runs.forEach((part, i) => {
        doc.font(font(part)).text(part, { width: 370, lineGap: 2, continued: i < runs.length - 1 });
      });
      y = Math.max(y + 26, doc.y + 9);
    }
    row("Patient", patient);
    row("Appointment", String(payment.appointmentId));
    row("Consultation", date(visit.start) + " - " + visit.end.toLocaleTimeString("en-GB", { timeStyle: "short", timeZone: "Asia/Dhaka" }) + " (Dhaka)");
    row("Visit type", visit.mode === "online" ? "Video consultation" : "In person");
    row("Specialist", visit.doctorName);
    row("Registration no.", visit.demo ? "Demo profile - no registration" : visit.doctorRegistration || "Unavailable");
    row("Department", visit.specialty);
    row("Clinic", visit.clinic);
    row("City", visit.city);
    line(y);
    y += 24;
    text("FEE BREAKDOWN", 44, y, 10, teal, true);
    const amount = (label: string, value: number, offset: number, bold = false) => {
      text(label, 57, y + offset, 12, ink, bold);
      doc.text(money(value), 330, y + offset, { width: 205, align: "right" });
    };
    amount("Consultation fee", payment.amount, 31);
    amount("Additional charges", 0, 59);
    doc.roundedRect(44, y + 82, 507, 40, 7).fill(mint);
    amount("Total paid", payment.amount, 96, true);
    amount("Balance due", 0, 137);
    y += 177;
    line(y);
    text("Stripe payment confirmed", 44, y + 20, 12, teal, true);
    text("Transaction  " + payment.transactionId, 44, y + 43, 10, muted);
    text("Sandbox invoice  /  No real funds transferred", 44, 794, 10, muted);
    doc.end();
  });
}
