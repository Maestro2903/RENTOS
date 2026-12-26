"use client";

import { ImportButton } from "@/components/import/import-dialog";
import { importTenantsAction } from "@/server/actions/import";

export function TenantsImport({ propertyId }: { propertyId: string }) {
  return (
    <ImportButton
      kind="tenants"
      label="Import"
      runImport={async (csv) => {
        const res = await importTenantsAction({ propertyId, csv });
        return res?.data ?? null;
      }}
    />
  );
}
