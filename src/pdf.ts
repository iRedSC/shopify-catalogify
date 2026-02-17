import puppeteer from "puppeteer";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export interface PDFOptions {
  catalogTitle: string;
  generatedDate: string;
}

export async function generatePDF(
  html: string,
  outputPath: string,
  options: PDFOptions
): Promise<void> {
  const { catalogTitle, generatedDate } = options;
  const safeTitle = escapeHtml(catalogTitle);
  const safeDate = escapeHtml(generatedDate);

  console.log("Launching browser...");
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    await page.setContent(html, {
      waitUntil: "networkidle0",
    });

    console.log("Generating PDF...");
    const pdfBuffer = await page.pdf({
      format: "letter",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size: 10px; color: #666; width: 100%; text-align: center; padding: 0 40px;">${safeTitle}<br><span style="font-size: 9px;">eastcoastdrywall.com &nbsp; (800) 223-4854 &nbsp; info@eastcoastdrywall.com</span></div>`,
      footerTemplate: `<div style="font-size: 9px; color: #999; width: 100%; padding: 0 40px; display: flex; justify-content: space-between;"><span>Pricing from ${safeDate}. Pricing may change without notice. Please call for up-to-date pricing.</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      margin: {
        top: "0.5in",
        bottom: "0.5in",
        left: "0.5in",
        right: "0.5in",
      },
    });

    const outputDir = join(outputPath, "..");
    await mkdir(outputDir, { recursive: true });

    await writeFile(outputPath, pdfBuffer);
    console.log(`PDF saved to: ${outputPath}`);
  } finally {
    await browser.close();
  }
}
