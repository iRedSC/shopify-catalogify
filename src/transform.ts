import { Glob } from "bun";
import type { ShopifyProduct, CatalogRow, VendorSection, Config } from "./types";

function isProductTypeExcluded(
  productType: string,
  excludePatterns: string[]
): boolean {
  if (excludePatterns.length === 0) return false;
  for (const pattern of excludePatterns) {
    const glob = new Glob(pattern);
    if (glob.match(productType)) return true;
  }
  return false;
}

export function transformProducts(
  products: ShopifyProduct[],
  config: Config
): VendorSection[] {
  const rows: CatalogRow[] = [];
  const excludeProductTypes = config.excludeProductTypes ?? [];

  for (const product of products) {
    if (isProductTypeExcluded(product.productType, excludeProductTypes)) continue;
    for (const variant of product.variants) {
      rows.push({
        sku: variant.sku ?? "",
        productTitle: product.title,
        variantTitle: variant.title !== "Default Title" ? variant.title : "",
        price: variant.price,
        vendor: product.vendor,
        productType: product.productType,
      });
    }
  }

  const vendorMap = new Map<string, CatalogRow[]>();
  for (const row of rows) {
    const existing = vendorMap.get(row.vendor) ?? [];
    existing.push(row);
    vendorMap.set(row.vendor, existing);
  }

  function getSortIndex(value: string, order: string[]): number {
    const index = order.indexOf(value);
    return index === -1 ? order.length : index;
  }

  let vendorNames = Array.from(vendorMap.keys());
  if (config.vendorOrder.length > 0) {
    vendorNames.sort((a, b) => {
      const aIndex = getSortIndex(a, config.vendorOrder);
      const bIndex = getSortIndex(b, config.vendorOrder);
      if (aIndex !== bIndex) return aIndex - bIndex;
      return a.localeCompare(b);
    });
  } else {
    vendorNames.sort();
  }

  const productTypeOrder = config.productTypeOrder ?? [];
  const miscIndex = productTypeOrder.includes("Misc")
    ? productTypeOrder.indexOf("Misc")
    : productTypeOrder.length;

  for (const [, vendorRows] of vendorMap) {
    vendorRows.sort((a, b) => {
      const aInList = productTypeOrder.includes(a.productType) && a.productType;
      const bInList = productTypeOrder.includes(b.productType) && b.productType;
      const aTypeIndex = aInList
        ? productTypeOrder.indexOf(a.productType)
        : miscIndex;
      const bTypeIndex = bInList
        ? productTypeOrder.indexOf(b.productType)
        : miscIndex;
      if (aTypeIndex !== bTypeIndex) return aTypeIndex - bTypeIndex;
      return a.productTitle.localeCompare(b.productTitle);
    });
  }

  const vendorOrder = config.vendorOrder ?? [];
  const orderedVendors = vendorNames.filter((v) =>
    vendorOrder.some((o) => o.toLowerCase() === v.toLowerCase())
  );
  const miscVendors = vendorNames.filter(
    (v) => !vendorOrder.some((o) => o.toLowerCase() === v.toLowerCase())
  );

  const sections: VendorSection[] = [];

  for (const vendorName of orderedVendors) {
    sections.push({
      vendorName,
      rows: vendorMap.get(vendorName) ?? [],
      isMiscSection: false,
    });
  }

  if (miscVendors.length > 0) {
    const miscRows: CatalogRow[] = [];
    for (const vendorName of miscVendors.sort()) {
      miscRows.push(...(vendorMap.get(vendorName) ?? []));
    }

    const miscCategories = config.miscCategories ?? [];
    if (miscCategories.length > 0) {
      const productTypeSetByCategory = miscCategories.map((cat) => ({
        name: cat.name,
        productTypes: new Set(cat.productTypes.map((t) => t.toLowerCase())),
      }));

      const usedRowKeys = new Set<string>();
      function rowKey(row: CatalogRow): string {
        return `${row.vendor}|${row.productTitle}|${row.sku}|${row.variantTitle}`;
      }

      for (const { name, productTypes } of productTypeSetByCategory) {
        const categoryRows: CatalogRow[] = [];
        for (const row of miscRows) {
          if (usedRowKeys.has(rowKey(row))) continue;
          if (productTypes.has(row.productType.toLowerCase())) {
            categoryRows.push(row);
            usedRowKeys.add(rowKey(row));
          }
        }
        if (categoryRows.length > 0) {
          categoryRows.sort((a, b) => {
            const aInList =
              productTypeOrder.includes(a.productType) && a.productType;
            const bInList =
              productTypeOrder.includes(b.productType) && b.productType;
            const aTypeIndex = aInList
              ? productTypeOrder.indexOf(a.productType)
              : miscIndex;
            const bTypeIndex = bInList
              ? productTypeOrder.indexOf(b.productType)
              : miscIndex;
            if (aTypeIndex !== bTypeIndex) return aTypeIndex - bTypeIndex;
            return a.productTitle.localeCompare(b.productTitle);
          });
          sections.push({
            vendorName: name,
            rows: categoryRows,
            isMiscSection: false,
          });
        }
      }

      const remainingRows = miscRows.filter((row) => !usedRowKeys.has(rowKey(row)));
      if (remainingRows.length > 0) {
        sections.push({
          vendorName: "Misc",
          rows: remainingRows,
          isMiscSection: true,
        });
      }
    } else {
      sections.push({
        vendorName: "Misc",
        rows: miscRows,
        isMiscSection: true,
      });
    }
  }

  return sections;
}
