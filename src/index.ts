import { join } from "path";
import { readFileSync, existsSync } from "fs";
import { mkdir, writeFile } from "fs/promises";
import {
  getAccessToken,
  fetchPublications,
  fetchAllProducts,
} from "./shopify";
import { transformProducts } from "./transform";
import { generateHTML } from "./template";
import { generatePDF } from "./pdf";
import type { Config } from "./types";

async function main() {
  const storeDomain = process.env.SHOPIFY_STORE_DOMAIN;
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const allowedChannelsRaw = process.env.SHOPIFY_ALLOWED_CHANNELS ?? "";

  if (!storeDomain || !clientId || !clientSecret) {
    console.error("Error: Missing required environment variables");
    console.error(
      "Please set SHOPIFY_STORE_DOMAIN, SHOPIFY_CLIENT_ID, and SHOPIFY_CLIENT_SECRET in .env"
    );
    process.exit(1);
  }

  const configPath = join(import.meta.dir, "..", "config.json");
  let config: Config = {
    catalogTitle: "Product Catalog",
    productTypeOrder: [],
    vendorOrder: [],
    excludeProductTypes: [],
  };

  if (existsSync(configPath)) {
    const configContent = readFileSync(configPath, "utf-8");
    config = JSON.parse(configContent) as Config;
    console.log("Loaded config.json");
  } else {
    console.log("No config.json found, using defaults");
  }

  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  console.log("\n--- Getting Access Token ---");
  const accessToken = await getAccessToken(
    storeDomain,
    clientId,
    clientSecret
  );

  let channelFilter: { publicationIds: string[]; publishedStatusQuery?: string } =
    { publicationIds: [] };
  const channelNames = allowedChannelsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (channelNames.length > 0) {
    console.log("\n--- Resolving Channel Names ---");
    channelFilter = await fetchPublications(
      storeDomain,
      accessToken,
      channelNames
    );
    if (
      channelFilter.publicationIds.length > 0 ||
      channelFilter.publishedStatusQuery
    ) {
      console.log("Filtering products by channel(s)");
    }
  }

  console.log("\n--- Fetching Products ---");
  const products = await fetchAllProducts(
    storeDomain,
    accessToken,
    channelFilter
  );

  if (products.length === 0) {
    console.error("Error: No products found");
    process.exit(1);
  }

  console.log("\n--- Transforming Data ---");
  const sections = transformProducts(products, config);
  console.log(`Created ${sections.length} vendor sections`);
  console.log(
    `Total rows: ${sections.reduce((sum, s) => sum + s.rows.length, 0)}`
  );

  console.log("\n--- Generating HTML ---");
  const html = generateHTML(
    sections,
    config.catalogTitle,
    generatedDate,
    config
  );

  const outputDir = join(import.meta.dir, "..", "output");
  const htmlPath = join(outputDir, "catalog.html");
  await mkdir(outputDir, { recursive: true });
  await writeFile(htmlPath, html);
  console.log(`Saved HTML to: ${htmlPath}`);

  console.log("\n--- Generating PDF ---");
  const pdfPath = join(outputDir, "catalog.pdf");
  await generatePDF(html, pdfPath, {
    catalogTitle: config.catalogTitle,
    generatedDate,
  });

  console.log("\nCatalog generation complete!");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
