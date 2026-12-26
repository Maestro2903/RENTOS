import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { ReportTable } from "@/server/services/reports";

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 9, fontFamily: "Helvetica" },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginBottom: 12 },
  headRow: {
    flexDirection: "row",
    borderBottom: "1 solid #111",
    paddingBottom: 4,
    marginBottom: 2,
  },
  row: {
    flexDirection: "row",
    borderBottom: "0.5 solid #eee",
    paddingVertical: 3,
  },
  cell: { flex: 1, paddingRight: 4 },
  headCell: { flex: 1, paddingRight: 4, fontFamily: "Helvetica-Bold" },
  empty: { marginTop: 20, color: "#888", textAlign: "center" },
});

function ReportDoc({ table }: { table: ReportTable }) {
  return (
    <Document>
      <Page size="A4" style={styles.page} orientation="landscape">
        <Text style={styles.title}>{table.title}</Text>
        <View style={styles.headRow}>
          {table.headers.map((h, i) => (
            <Text key={i} style={styles.headCell}>
              {h}
            </Text>
          ))}
        </View>
        {table.rows.length === 0 ? (
          <Text style={styles.empty}>No data.</Text>
        ) : (
          table.rows.map((row, i) => (
            <View style={styles.row} key={i}>
              {row.map((c, j) => (
                <Text key={j} style={styles.cell}>
                  {c}
                </Text>
              ))}
            </View>
          ))
        )}
      </Page>
    </Document>
  );
}

export async function renderReportPdf(table: ReportTable): Promise<Buffer> {
  return renderToBuffer(<ReportDoc table={table} />);
}
