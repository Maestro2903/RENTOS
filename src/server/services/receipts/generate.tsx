import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import {
  beds,
  charges,
  chargeAllocations,
  ledgerTransactions,
  orgCounters,
  orgs,
  properties,
  propertySettings,
  rooms,
  tenancies,
  tenants,
} from "@/server/db/schema";
import { formatPaise } from "@/lib/money";
import { formatDisplayDate } from "@/lib/dates";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", color: "#111" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    borderBottom: "2 solid #111",
    paddingBottom: 10,
  },
  orgName: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  muted: { color: "#666" },
  title: { fontSize: 14, fontFamily: "Helvetica-Bold", textAlign: "right" },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  section: { marginBottom: 16 },
  label: { fontFamily: "Helvetica-Bold", marginBottom: 4 },
  table: { marginTop: 8, border: "1 solid #ddd" },
  tableHead: {
    flexDirection: "row",
    backgroundColor: "#f4f4f5",
    borderBottom: "1 solid #ddd",
    padding: 6,
  },
  tableRow: {
    flexDirection: "row",
    borderBottom: "1 solid #eee",
    padding: 6,
  },
  cellDesc: { flex: 3 },
  cellAmt: { flex: 1, textAlign: "right" },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 8,
    borderTop: "2 solid #111",
  },
  totalLabel: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  footer: { marginTop: 30, fontSize: 8, color: "#888" },
});

export type ReceiptData = {
  receiptNo: string;
  orgName: string;
  gstin: string | null;
  propertyName: string;
  tenantName: string;
  roomBed: string;
  paymentMode: string;
  receivedAt: string;
  amountPaise: number;
  lines: { description: string; paise: number }[];
  recordedBy: string;
  receiptTerms: string | null;
};

function ReceiptDoc({ data }: { data: ReceiptData }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.orgName}>{data.propertyName}</Text>
            {data.gstin && <Text style={styles.muted}>GSTIN: {data.gstin}</Text>}
          </View>
          <View>
            <Text style={styles.title}>RENT RECEIPT</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>
              {data.receiptNo}
            </Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>
              {formatDisplayDate(data.receivedAt.slice(0, 10))}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.row}>
            <View>
              <Text style={styles.label}>Received from</Text>
              <Text>{data.tenantName}</Text>
              <Text style={styles.muted}>{data.roomBed}</Text>
            </View>
            <View>
              <Text style={styles.label}>Payment mode</Text>
              <Text style={{ textTransform: "capitalize" }}>
                {data.paymentMode.replace("_", " ")}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHead}>
            <Text style={[styles.cellDesc, { fontFamily: "Helvetica-Bold" }]}>
              Description
            </Text>
            <Text style={[styles.cellAmt, { fontFamily: "Helvetica-Bold" }]}>
              Amount
            </Text>
          </View>
          {data.lines.map((l, i) => (
            <View style={styles.tableRow} key={i}>
              <Text style={styles.cellDesc}>{l.description}</Text>
              <Text style={styles.cellAmt}>{formatPaise(l.paise)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.total}>
          <Text style={styles.totalLabel}>Total paid</Text>
          <Text style={styles.totalLabel}>{formatPaise(data.amountPaise)}</Text>
        </View>

        <View style={styles.footer}>
          {data.receiptTerms && <Text>{data.receiptTerms}</Text>}
          <Text>Recorded by {data.recordedBy}</Text>
          <Text>This is a computer-generated receipt.</Text>
        </View>
      </Page>
    </Document>
  );
}

/**
 * Return the transaction's receipt number, allocating a stable per-org
 * number the first time (so regenerating the PDF keeps the same number).
 */
async function getOrAllocateReceiptNo(
  orgId: string,
  txnId: string,
  existing: number | null,
): Promise<number> {
  if (existing != null) return existing;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(orgCounters)
      .values({ orgId, name: "receipt", value: 1 })
      .onConflictDoUpdate({
        target: [orgCounters.orgId, orgCounters.name],
        set: { value: sql`${orgCounters.value} + 1` },
      })
      .returning({ value: orgCounters.value });
    await tx
      .update(ledgerTransactions)
      .set({ receiptNo: row.value })
      .where(eq(ledgerTransactions.id, txnId));
    return row.value;
  });
}

export async function buildReceiptData(
  orgId: string,
  txnId: string,
): Promise<ReceiptData | null> {
  const [txn] = await db
    .select({
      id: ledgerTransactions.id,
      amountPaise: ledgerTransactions.amountPaise,
      paymentMode: ledgerTransactions.paymentMode,
      receivedAt: ledgerTransactions.receivedAt,
      receiptNo: ledgerTransactions.receiptNo,
      tenancyId: ledgerTransactions.tenancyId,
      tenantName: tenants.name,
      roomName: rooms.name,
      bedLabel: beds.label,
      propertyName: properties.name,
      propertyId: properties.id,
      orgName: orgs.name,
    })
    .from(ledgerTransactions)
    .innerJoin(tenants, eq(tenants.id, ledgerTransactions.tenantId))
    .innerJoin(tenancies, eq(tenancies.id, ledgerTransactions.tenancyId))
    .innerJoin(beds, eq(beds.id, tenancies.bedId))
    .innerJoin(rooms, eq(rooms.id, beds.roomId))
    .innerJoin(properties, eq(properties.id, tenancies.propertyId))
    .innerJoin(orgs, eq(orgs.id, ledgerTransactions.orgId))
    .where(
      and(
        eq(ledgerTransactions.id, txnId),
        eq(ledgerTransactions.orgId, orgId),
        eq(ledgerTransactions.txnType, "payment"),
        isNull(ledgerTransactions.voidedAt),
      ),
    );
  if (!txn) return null;

  const [settings] = await db
    .select({ gstin: propertySettings.gstin, terms: propertySettings.receiptTerms })
    .from(propertySettings)
    .where(eq(propertySettings.propertyId, txn.propertyId));

  // Lines = the charges this payment settled
  const allocs = await db
    .select({
      description: charges.description,
      paise: chargeAllocations.amountPaise,
    })
    .from(chargeAllocations)
    .innerJoin(charges, eq(charges.id, chargeAllocations.chargeId))
    .where(eq(chargeAllocations.txnId, txnId));

  const allocatedTotal = allocs.reduce((s, a) => s + a.paise, 0);
  const lines = allocs.map((a) => ({
    description: a.description,
    paise: a.paise,
  }));
  if (allocatedTotal < txn.amountPaise) {
    lines.push({
      description: "Advance / credit",
      paise: txn.amountPaise - allocatedTotal,
    });
  }

  const receiptNo = await getOrAllocateReceiptNo(
    orgId,
    txnId,
    txn.receiptNo,
  );

  return {
    receiptNo: `RCP-${String(receiptNo).padStart(5, "0")}`,
    orgName: txn.orgName,
    gstin: settings?.gstin ?? null,
    propertyName: txn.propertyName,
    tenantName: txn.tenantName,
    roomBed: `Room ${txn.roomName} · Bed ${txn.bedLabel}`,
    paymentMode: txn.paymentMode ?? "cash",
    receivedAt:
      txn.receivedAt instanceof Date
        ? txn.receivedAt.toISOString()
        : String(txn.receivedAt),
    amountPaise: txn.amountPaise,
    lines,
    recordedBy: "Owner",
    receiptTerms: settings?.terms ?? null,
  };
}

export async function generateReceiptPdf(
  orgId: string,
  txnId: string,
): Promise<Buffer | null> {
  const data = await buildReceiptData(orgId, txnId);
  if (!data) return null;
  return renderToBuffer(<ReceiptDoc data={data} />);
}
