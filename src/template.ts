import type { VendorSection } from "./types";
import type { Config } from "./types";

export function generateHTML(
  sections: VendorSection[],
  catalogTitle: string,
  generatedDate: string,
  config: Config
): string {
  const sectionsHTML = sections
    .map((section, index) => generateVendorSection(section, index, config))
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(catalogTitle)}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 8pt;
      line-height: 1.25;
      color: #1f2937;
      background: #ffffff;
    }

    .vendor-section {
      page-break-before: always;
    }

    .vendor-section.vendor-section-no-break {
      page-break-before: auto;
    }

    .vendor-section:first-of-type {
      page-break-before: avoid;
    }

    .vendor-header {
      font-size: 12pt;
      font-weight: 500;
      padding: 6px 0 8px 0;
      border-bottom: 2px solid #111827;
      margin-bottom: 8px;
      letter-spacing: 0.2px;
      page-break-after: avoid;
      page-break-inside: avoid;
    }

    .vendor-header-row td {
      font-size: 12pt;
      font-weight: 500;
      padding: 6px 8px 8px 8px;
      border: none;
      border-bottom: 2px solid #111827;
      letter-spacing: 0.2px;
      vertical-align: bottom;
      background: transparent;
    }

    .vendor-subheader-row td {
      font-size: 10pt;
      font-weight: 500;
      padding: 6px 8px 4px 8px;
      border: none;
      border-bottom: 1px solid #cbd5e1;
      vertical-align: bottom;
      color: #334155;
      background: #cbd5e1;
    }

    .vendor-subheader-row {
      page-break-after: avoid;
    }

    .product-type-header-row td {
      font-size: 9pt;
      font-weight: 500;
      padding: 5px 8px 4px 8px;
      border: none;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      vertical-align: bottom;
      color: #334155;
      background: #cbd5e1;
    }

    .product-type-header-row {
      page-break-after: avoid;
    }

    .product-type-header {
      font-size: 9pt;
      font-weight: 500;
      padding: 5px 8px 4px 8px;
      margin-top: 8px;
      color: #334155;
      background: #cbd5e1;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      text-align: left;
      page-break-before: avoid;
    }

    .vendor-subheader {
      font-size: 10pt;
      font-weight: 500;
      padding: 6px 0 4px 0;
      margin-top: 10px;
      color: #475569;
      border-bottom: 1px solid #e2e8f0;
      page-break-after: avoid;
    }

    .vendor-subheader:first-of-type {
      margin-top: 0;
    }

    .misc-vendor-block {
      margin-top: 10px;
    }

    .misc-vendor-block:first-child {
      margin-top: 0;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    thead {
      display: table-header-group;
    }

    th {
      text-align: left;
      font-weight: 500;
      padding: 4px 8px;
      background-color: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
      font-size: 7.5pt;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #475569;
    }

    td {
      padding: 3px 8px;
      border-bottom: 1px solid #e5e7eb;
      vertical-align: top;
    }

    .col-sku { width: 18%; }
    .col-title { width: 52%; }
    .col-price { width: 30%; text-align: right; }

    tr {
      page-break-inside: avoid;
    }

    .product-row {
      page-break-inside: avoid;
      page-break-after: avoid;
    }

    .product-row td {
      padding: 4px 8px;
      font-weight: 400;
      color: #111827;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }

    .product-row .col-title {
      border-left: 3px solid #94a3b8;
    }

    .product-row-highlighted td {
      font-weight: 800;
      background: #f1f5f9;
    }

    .product-row-highlighted .col-title {
      border-left-color: #111827;
    }

    .variant-row td {
      color: #475569;
      padding: 2px 8px 2px 18px;
      border-bottom: 1px solid #f1f5f9;
      font-size: 7.5pt;
    }

    .variant-row .col-title {
      color: #64748b;
    }

    .variant-row-last td {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 4px;
    }

    .variant-row-highlighted td {
      font-weight: 700;
    }

    .price {
      font-variant-numeric: tabular-nums;
      color: #111827;
      font-weight: 400;
    }
  </style>
</head>
<body>
  ${sectionsHTML}
</body>
</html>`;
}

function generateVendorSection(
  section: VendorSection,
  index: number,
  config: Config
): string {
  const rows = section.rows;
  const productTypeOrder = config.productTypeOrder ?? [];
  const vendorOrder = config.vendorOrder ?? [];
  const isMiscSection = section.isMiscSection === true;
  const hasOwnPage = !isMiscSection && vendorOrder.some(
    (v) => v.toLowerCase() === section.vendorName.toLowerCase()
  );
  const sectionClass = `vendor-section${hasOwnPage ? "" : " vendor-section-no-break"}`;

  const highlightedSkus = new Set(config.highlightedSKUS ?? []);
  let tableRows = "";
  let productTypeBlocks: { type: string; products: { titleRow: string; bodyRows: string }[] }[] = [];
  let currentBlockProducts: { titleRow: string; bodyRows: string }[] = [];
  let currentType: string | null = null;
  let currentVendor: string | null = null;
  let currentProduct: string | null = null;
  let currentProductRows: {
    sku: string;
    productTitle: string;
    variantTitle: string;
    price: string;
    vendor?: string;
  }[] = [];

  function flushProductRows(appendTo: "table" | "block"): void {
    if (currentProductRows.length === 0) return;
    const firstRow = currentProductRows[0];
    if (!firstRow) return;

    let titleRow = "";
    let bodyRows = "";
    if (currentProductRows.length === 1) {
      const isHighlighted = highlightedSkus.has(firstRow.sku);
      titleRow = generateProductRow(firstRow, isHighlighted, false);
    } else {
      const isHighlighted = currentProductRows.some((row) =>
        highlightedSkus.has(row.sku)
      );
      titleRow = generateProductRow(firstRow, isHighlighted, true);
      for (const [idx, productRow] of currentProductRows.entries()) {
        const isLast = idx === currentProductRows.length - 1;
        const isVariantHighlighted = highlightedSkus.has(productRow.sku);
        bodyRows += generateVariantRow(productRow, isLast, isVariantHighlighted);
      }
    }
    currentProductRows = [];
    if (appendTo === "block") {
      currentBlockProducts.push({ titleRow, bodyRows });
    } else {
      tableRows += titleRow + bodyRows;
    }
  }

  for (const row of rows) {
    if (isMiscSection) {
      if (row.vendor !== currentVendor) {
        flushProductRows("table");
        if (currentVendor !== null) {
          tableRows += `    </tbody>\n  </table>\n  </div>\n`;
        }
        currentVendor = row.vendor;
        tableRows += `  <div class="misc-vendor-block">
  <table>
    <tbody>
      <tr class="vendor-subheader-row">
        <td class="col-sku"></td>
        <td class="col-title vendor-subheader">${escapeHtml(row.vendor)}</td>
        <td class="col-price"></td>
      </tr>
`;
      }
    } else {
      const rowType =
        productTypeOrder.includes(row.productType) && row.productType
          ? row.productType
          : "Misc";
      if (rowType !== currentType) {
        flushProductRows("block");
        if (currentType !== null) {
          productTypeBlocks.push({ type: currentType, products: [...currentBlockProducts] });
          currentBlockProducts = [];
        }
        currentType = rowType;
        currentProduct = null;
      }
    }

    if (row.productTitle !== currentProduct) {
      if (isMiscSection) {
        flushProductRows("table");
      } else {
        flushProductRows("block");
      }
      currentProduct = row.productTitle;
    }
    currentProductRows.push(row);
  }
  flushProductRows(isMiscSection ? "table" : "block");

  if (isMiscSection && currentVendor !== null) {
    tableRows += `    </tbody>\n  </table>\n  </div>\n`;
  }

  if (!isMiscSection && currentType !== null) {
    productTypeBlocks.push({ type: currentType, products: [...currentBlockProducts] });
  }

  const bodyContent = isMiscSection
    ? tableRows
    : productTypeBlocks
        .map((block, i) => {
          const vendorHeaderRow =
            i === 0
              ? `      <tr class="vendor-header-row">
        <td class="col-sku"></td>
        <td class="col-title vendor-header">${escapeHtml(section.vendorName)}</td>
        <td class="col-price"></td>
      </tr>
`
              : "";
          const headerTable = `  <table>
    <tbody>
${vendorHeaderRow}      <tr class="product-type-header-row">
        <td class="col-sku"></td>
        <td class="col-title product-type-header">${escapeHtml(block.type)}</td>
        <td class="col-price"></td>
      </tr>
    </tbody>
  </table>
`;
          const productTables = block.products
            .map(
              (p) => `  <table class="product-table">
    <thead>
${p.titleRow}    </thead>
    <tbody>
${p.bodyRows}    </tbody>
  </table>
`
            )
            .join("");
          return `  <div class="product-type-block">
${headerTable}${productTables}</div>
`;
        })
        .join("");

  return `
<div class="${sectionClass}">
  ${isMiscSection ? `<div class="vendor-header">${escapeHtml(section.vendorName)}</div>\n` : ""}
${bodyContent}
</div>`;
}

function generateProductRow(
  row: { sku: string; productTitle: string; price: string },
  isHighlighted: boolean,
  headerOnly: boolean
): string {
  const rowClass = isHighlighted
    ? "product-row product-row-highlighted"
    : "product-row";

  if (headerOnly) {
    return `      <tr class="${rowClass}">
        <td class="col-sku"></td>
        <td class="col-title">${escapeHtml(row.productTitle)}</td>
        <td class="col-price"></td>
      </tr>`;
  }

  const price = parseFloat(row.price);
  const formattedPrice = isNaN(price) ? row.price : `$${price.toFixed(2)}`;
  return `      <tr class="${rowClass}">
        <td class="col-sku">${escapeHtml(row.sku)}</td>
        <td class="col-title">${escapeHtml(row.productTitle)}</td>
        <td class="col-price price">${formattedPrice}</td>
      </tr>`;
}

function generateVariantRow(row: {
  sku: string;
  productTitle: string;
  variantTitle: string;
  price: string;
}, isLastVariant: boolean, isHighlighted: boolean): string {
  const price = parseFloat(row.price);
  const formattedPrice = isNaN(price) ? row.price : `$${price.toFixed(2)}`;
  let variantClass = isLastVariant ? "variant-row variant-row-last" : "variant-row";
  if (isHighlighted) variantClass += " variant-row-highlighted";

  const displayTitle = row.variantTitle || "—";
  return `      <tr class="${variantClass}">
        <td class="col-sku">${escapeHtml(row.sku)}</td>
        <td class="col-title">${escapeHtml(displayTitle)}</td>
        <td class="col-price price">${formattedPrice}</td>
      </tr>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
