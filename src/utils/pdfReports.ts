import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { sumByScope } from './emissionAggregations';
import {
    SCOPE_LABELS, SKDM_DRAFT_NOTE, describeRange, entryName, entryPeriod, entryUnit, formatNumber,
    formatPeriodLabel, formatQuantity, listFactorSources, type ReportEntry,
} from './reportData';

// The built-in PDF fonts have no ş, ğ, ı or İ, so Inter is embedded.
export interface PdfFonts { regular: string; bold: string }

const GREEN: [number, number, number] = [45, 90, 39];
const MARGIN = 14;

const createDoc = (fonts: PdfFonts) => {
    const doc = new jsPDF();
    doc.addFileToVFS('Inter-Regular.ttf', fonts.regular);
    doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
    doc.addFileToVFS('Inter-Bold.ttf', fonts.bold);
    doc.addFont('Inter-Bold.ttf', 'Inter', 'bold');
    doc.setFont('Inter', 'normal');
    return doc;
};

const tableStyles = {
    styles: { font: 'Inter', fontSize: 8.5, cellPadding: 2 },
    headStyles: { font: 'Inter', fontStyle: 'bold' as const, fillColor: GREEN },
    margin: { left: MARGIN, right: MARGIN, bottom: 20 },
};

const lastTableEnd = (doc: jsPDF) =>
    (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

const addHeader = (doc: jsPDF, title: string, lines: string[]) => {
    doc.setFont('Inter', 'bold').setFontSize(18).setTextColor(...GREEN);
    doc.text(title, MARGIN, 20);
    doc.setFont('Inter', 'normal').setFontSize(10).setTextColor(80);
    let y = 29;
    lines.forEach((line) => {
        const wrapped: string[] = doc.splitTextToSize(line, 182);
        doc.text(wrapped, MARGIN, y);
        y += wrapped.length * 5.5;
    });
    doc.setTextColor(0);
    return y + 3;
};

const addHeading = (doc: jsPDF, text: string, y: number) => {
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFont('Inter', 'bold').setFontSize(12).setTextColor(0);
    doc.text(text, MARGIN, y);
    return y + 4;
};

const addFooters = (doc: jsPDF) => {
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        doc.setFont('Inter', 'normal').setFontSize(8).setTextColor(130);
        doc.text('Bu rapor CarbonNexus tarafından oluşturulmuştur.', MARGIN, 287);
        doc.text(`${page} / ${pages}`, 196, 287, { align: 'right' });
    }
};

export interface EmissionReportInput {
    company: { name: string; sector?: string };
    entries: ReportEntry[];
    from: string;
    to: string;
    date: Date;
}

export const buildEmissionReport = ({ company, entries, from, to, date }: EmissionReportInput, fonts: PdfFonts) => {
    const doc = createDoc(fonts);
    const scopes = sumByScope(entries);
    const total = scopes.scope1 + scopes.scope2 + scopes.scope3;

    let y = addHeader(doc, 'Emisyon Raporu', [
        `Şirket: ${company.name}`,
        ...(company.sector ? [`Sektör: ${company.sector}`] : []),
        `Dönem: ${describeRange(from, to)}`,
        `Rapor tarihi: ${date.toLocaleDateString('tr-TR')}`,
    ]);

    y = addHeading(doc, 'Kapsam toplamları', y + 4);
    autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Kapsam', 'tCO2e', 'Pay']],
        body: (Object.keys(SCOPE_LABELS) as (keyof typeof SCOPE_LABELS)[]).map((scope) => [
            SCOPE_LABELS[scope], formatNumber(scopes[scope], 4), `%${formatNumber(total ? scopes[scope] / total * 100 : 0, 1)}`,
        ]),
        foot: [['Toplam', formatNumber(total, 4), '']],
        footStyles: { font: 'Inter', fontStyle: 'bold', fillColor: [235, 240, 235], textColor: 0 },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
        didParseCell: ({ section, column, cell }) => {
            if (section !== 'body' && column.index > 0) cell.styles.halign = 'right';
        },
    });

    y = addHeading(doc, 'Ayrıntılı döküm', lastTableEnd(doc) + 10);
    const sorted = [...entries].sort((a, b) => entryPeriod(a).localeCompare(entryPeriod(b)) || a.scope_type.localeCompare(b.scope_type));
    autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Dönem', 'Kaynak', 'Kapsam', 'Miktar', 'tCO2e']],
        body: sorted.map((entry) => [
            formatPeriodLabel(entryPeriod(entry)),
            entryName(entry),
            SCOPE_LABELS[entry.scope_type],
            `${formatQuantity(entry.quantity)} ${entryUnit(entry)}`,
            formatNumber(entry.calculated_co2e, 4),
        ]),
        columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' } },
        didParseCell: ({ section, column, cell }) => {
            if (section === 'head' && column.index > 2) cell.styles.halign = 'right';
        },
    });

    y = addHeading(doc, 'Faktör kaynakları', lastTableEnd(doc) + 10);
    autoTable(doc, {
        ...tableStyles,
        startY: y,
        head: [['Kaynak', 'Faktör', 'Yayın ve yıl']],
        body: listFactorSources(entries).map((row) => [
            row.name, row.factor, row.url ? `${row.source}\n${row.url}` : row.source,
        ]),
        styles: { ...tableStyles.styles, fontSize: 7.5, overflow: 'linebreak' },
        columnStyles: { 0: { cellWidth: 48 }, 1: { cellWidth: 38 } },
    });

    addFooters(doc);
    return doc;
};

export interface SkdmRow {
    period_start: string;
    period_end: string;
    product_name: string;
    cn_code: string | null;
    production_quantity: number;
    total_emissions: number;
    embedded_emissions: number;
}

export const buildSkdmReport = (companyName: string, rows: SkdmRow[], date: Date, fonts: PdfFonts) => {
    const doc = createDoc(fonts);
    const day = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('tr-TR');
    const y = addHeader(doc, 'SKDM (CBAM) Emisyon Raporu - Taslak', [
        `Şirket: ${companyName}`,
        `Rapor tarihi: ${date.toLocaleDateString('tr-TR')}`,
        SKDM_DRAFT_NOTE,
    ]);
    autoTable(doc, {
        ...tableStyles,
        startY: y + 2,
        head: [['Ürün', 'GTİP', 'Dönem', 'Üretim (ton)', 'Toplam (tCO2e)', 'Gömülü (tCO2e/ton)']],
        body: rows.map((row) => [
            row.product_name, row.cn_code ?? '-', `${day(row.period_start)} - ${day(row.period_end)}`,
            formatNumber(row.production_quantity), formatNumber(row.total_emissions), formatNumber(row.embedded_emissions, 4),
        ]),
    });
    addFooters(doc);
    return doc;
};
