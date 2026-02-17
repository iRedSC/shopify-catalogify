/**
 * Fetches all product types from a Shopify store and writes them to a file.
 * Run with: bun run scripts/get-product-types.ts
 *
 * Requires .env with SHOPIFY_STORE_DOMAIN, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET
 */

import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { getAccessToken } from "../src/shopify";

const SHOPIFY_GRAPHQL_ENDPOINT = "/admin/api/2025-01/graphql.json";

async function graphqlRequest<T>(
  storeDomain: string,
  accessToken: string,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const response = await fetch(
    `https://${storeDomain}${SHOPIFY_GRAPHQL_ENDPOINT}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": accessToken,
      },
      body: JSON.stringify({ query, variables }),
    }
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Shopify API error: ${response.status} - ${errorText}`);
  }

  const json = (await response.json()) as T & { errors?: unknown[] };
  if (json.errors && Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(
      `Shopify GraphQL errors: ${JSON.stringify(json.errors)}`
    );
  }

  return json;
}

const PRODUCT_TYPES_QUERY = `
  query GetProductTypes($first: Int!, $after: String) {
    productTypes(first: $first, after: $after) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes
    }
  }
`;

interface ProductTypesResponse {
  data: {
    productTypes: {
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
      nodes: string[];
    };
  };
}

async function fetchAllProductTypes(
  storeDomain: string,
  accessToken: string
): Promise<string[]> {
  const allTypes: string[] = [];
  let cursor: string | null = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const res = await graphqlRequest<ProductTypesResponse>(
      storeDomain,
      accessToken,
      PRODUCT_TYPES_QUERY,
      { first: 1000, after: cursor }
    );

    const { pageInfo, nodes } = res.data.productTypes;
    allTypes.push(...nodes);

    hasNextPage = pageInfo.hasNextPage;
    cursor = pageInfo.endCursor;
  }

  return allTypes.sort();
}

async function main() {
  const storeDomain = process.env.SHOPIFY_STORE_DOMAIN;
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;

  if (!storeDomain || !clientId || !clientSecret) {
    console.error("Error: Missing required environment variables");
    console.error(
      "Please set SHOPIFY_STORE_DOMAIN, SHOPIFY_CLIENT_ID, and SHOPIFY_CLIENT_SECRET in .env"
    );
    process.exit(1);
  }

  console.log("Fetching product types from Shopify...");
  const accessToken = await getAccessToken(
    storeDomain,
    clientId,
    clientSecret
  );

  const productTypes = await fetchAllProductTypes(storeDomain, accessToken);

  const outputDir = join(import.meta.dir, "..", "output");
  await mkdir(outputDir, { recursive: true });

  const outputPath = join(outputDir, "product-types.txt");
  const content = productTypes.join("\n");
  await writeFile(outputPath, content, "utf-8");

  console.log(`Found ${productTypes.length} product types`);
  console.log(`Written to ${outputPath}`);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
