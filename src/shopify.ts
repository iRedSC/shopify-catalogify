import type { ShopifyProduct } from "./types";

const SHOPIFY_GRAPHQL_ENDPOINT = "/admin/api/2025-01/graphql.json";

interface TokenResponse {
  access_token: string;
  expires_in: number;
  scope?: string;
}

export async function getAccessToken(
  storeDomain: string,
  clientId: string,
  clientSecret: string
): Promise<string> {
  const url = `https://${storeDomain}/admin/oauth/access_token`;
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to get access token (${response.status}): ${errorText}. ` +
        "Ensure the app is installed in the store and credentials are correct."
    );
  }

  const data = (await response.json()) as TokenResponse;
  return data.access_token;
}

interface ChannelNode {
  id: string;
  name: string;
  app?: { id: string };
}

interface ChannelsResponse {
  data: {
    channels?: {
      nodes: ChannelNode[];
    };
  };
}

/** Extract numeric ID from GID (e.g. "gid://shopify/App/580111" -> "580111") */
function extractNumericId(gid: string): string {
  const match = gid.match(/\/(\d+)$/);
  return match ? match[1] : gid;
}

export interface ChannelFilterResult {
  publicationIds: string[];
  publishedStatusQuery?: string;
}

/**
 * Resolve channel names (or publication GIDs) for product filtering.
 * - Direct publication GIDs (gid://shopify/Publication/123): use resourcePublicationsV2 filter.
 * - Channel names: use channels query (name + app.id), build published_status query for products.
 */
export async function fetchPublicationIdsForChannels(
  storeDomain: string,
  accessToken: string,
  channelNames: string[]
): Promise<ChannelFilterResult> {
  if (channelNames.length === 0) {
    return { publicationIds: [] };
  }

  const normalizedNames = new Set(
    channelNames.map((n) => n.trim()).filter(Boolean)
  );
  if (normalizedNames.size === 0) return { publicationIds: [] };

  const publicationIds: string[] = [];

  // Direct publication GIDs
  const gidPrefix = "gid://shopify/publication/";
  for (const name of normalizedNames) {
    const lower = name.toLowerCase();
    if (lower.startsWith(gidPrefix)) {
      publicationIds.push(name);
    }
  }

  const nameBased = [...normalizedNames].filter(
    (n) => !n.toLowerCase().startsWith(gidPrefix)
  );
  if (nameBased.length === 0) return { publicationIds };

  const normalizedNameSet = new Set(
    nameBased.map((n) => n.trim().toLowerCase())
  );

  // Channels: name + app.id. Use published_status:APP_ID-published for product filter.
  try {
    const channelsQuery = `
      query GetChannels {
        channels(first: 100) {
          nodes {
            id
            name
            app {
              id
            }
          }
        }
      }
    `;

    const channelsRes = await graphqlRequest<ChannelsResponse>(
      storeDomain,
      accessToken,
      channelsQuery
    );

    if (channelsRes.data?.channels?.nodes) {
      const matchedAppIds: string[] = [];
      for (const channel of channelsRes.data.channels.nodes) {
        const channelName = (channel.name ?? "").trim().toLowerCase();
        if (normalizedNameSet.has(channelName) && channel.app?.id) {
          matchedAppIds.push(extractNumericId(channel.app.id));
        }
      }
      if (matchedAppIds.length > 0) {
        const queryParts = matchedAppIds.map(
          (id) => `published_status:${id}-published`
        );
        return {
          publicationIds: [],
          publishedStatusQuery: queryParts.join(" OR "),
        };
      }
    }
  } catch (err) {
    console.warn(
      "Could not resolve channel names (read_channels scope may be required):",
      err instanceof Error ? err.message : err
    );
  }

  console.log(
    "No channels matched SHOPIFY_ALLOWED_CHANNELS; including all products."
  );
  return { publicationIds: [] };
}

/** Alias for fetchPublicationIdsForChannels (per plan: fetchPublications) */
export { fetchPublicationIdsForChannels as fetchPublications };

async function graphqlRequest<T>(
  storeDomain: string,
  accessToken: string,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const response = await fetch(`https://${storeDomain}${SHOPIFY_GRAPHQL_ENDPOINT}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": accessToken,
    },
    body: JSON.stringify({ query, variables }),
  });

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

interface ProductNode {
  id: string;
  title: string;
  vendor: string;
  productType: string;
  variants: {
    edges: Array<{
      node: {
        id: string;
        sku: string | null;
        title: string;
        price: string;
        selectedOptions: Array<{ name: string; value: string }>;
      };
    }>;
  };
  resourcePublicationsV2?: {
    nodes: Array<{ publication: { id: string }; isPublished: boolean }>;
  };
}

interface ProductsResponse {
  data: {
    products: {
      edges: Array<{ node: ProductNode }>;
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string | null;
      };
    };
  };
}

function mapProductNode(node: ProductNode): ShopifyProduct {
  return {
    id: node.id,
    title: node.title,
    vendor: node.vendor,
    productType: node.productType,
    variants: node.variants.edges.map((v) => ({
      id: v.node.id,
      sku: v.node.sku,
      title: v.node.title,
      price: v.node.price,
      selectedOptions: v.node.selectedOptions,
    })),
  };
}

function productMatchesAllowedPublications(
  node: ProductNode,
  allowedPublicationIds: Set<string>
): boolean {
  if (allowedPublicationIds.size === 0) return true;

  const pubs = node.resourcePublicationsV2?.nodes ?? [];
  for (const p of pubs) {
    if (p.isPublished && allowedPublicationIds.has(p.publication.id)) {
      return true;
    }
  }
  return false;
}

const PRODUCTS_QUERY = `
  query GetProducts($cursor: String, $query: String) {
    products(first: 250, after: $cursor, query: $query) {
      edges {
        node {
          id
          title
          vendor
          productType
          variants(first: 100) {
            edges {
              node {
                id
                sku
                title
                price
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
          resourcePublicationsV2(first: 50) {
            nodes {
              publication {
                id
              }
              isPublished
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export async function fetchAllProducts(
  storeDomain: string,
  accessToken: string,
  filter: ChannelFilterResult = { publicationIds: [] }
): Promise<ShopifyProduct[]> {
  const { publicationIds, publishedStatusQuery } = filter;
  const allowedSet = new Set(publicationIds);
  const allProducts: ShopifyProduct[] = [];
  let cursor: string | null = null;
  let hasNextPage = true;

  const variables: { cursor: string | null; query?: string } = { cursor };
  if (publishedStatusQuery) {
    variables.query = publishedStatusQuery;
  }

  while (hasNextPage) {
    console.log(`Fetching products... (total: ${allProducts.length})`);

    const res = await graphqlRequest<ProductsResponse>(
      storeDomain,
      accessToken,
      PRODUCTS_QUERY,
      variables
    );

    const edges = res.data.products.edges;
    const pageInfo = res.data.products.pageInfo;

    for (const { node } of edges) {
      if (
        publishedStatusQuery ||
        productMatchesAllowedPublications(node, allowedSet)
      ) {
        allProducts.push(mapProductNode(node));
      }
    }

    hasNextPage = pageInfo.hasNextPage;
    cursor = pageInfo.endCursor;
    variables.cursor = cursor;
  }

  console.log(`Fetched ${allProducts.length} products total`);
  return allProducts;
}
