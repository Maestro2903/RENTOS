"use client";

import { ImportButton } from "@/components/import/import-dialog";
import { importRoomsAction } from "@/server/actions/import";

export function RoomsImport({ propertyId }: { propertyId: string }) {
  return (
    <ImportButton
      kind="rooms"
      label="Import"
      runImport={async (csv) => {
        const res = await importRoomsAction({ propertyId, csv });
        return res?.data ?? null;
      }}
    />
  );
}
