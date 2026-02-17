export interface ShopifyVariant {
  id: string;
  sku: string | null;
  title: string;
  price: string;
  selectedOptions: {
    name: string;
    value: string;
  }[];
}

export interface ShopifyProduct {
  id: string;
  title: string;
  vendor: string;
  productType: string;
  variants: ShopifyVariant[];
}

export interface CatalogRow {
  sku: string;
  productTitle: string;
  variantTitle: string;
  price: string;
  vendor: string;
  productType: string;
}

export interface VendorSection {
  vendorName: string;
  rows: CatalogRow[];
  isMiscSection?: boolean;
}

export interface MiscCategory {
  name: string;
  productTypes: string[];
}

export interface Config {
  catalogTitle: string;
  productTypeOrder: string[];
  vendorOrder: string[];
  excludeProductTypes?: string[];
  highlightedSKUS?: string[];
  miscCategories?: MiscCategory[];
}
