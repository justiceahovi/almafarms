import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { formatGhs, formatRate, investmentNumber } from '@almafarms/shared';
import PDFDocument from 'pdfkit';

export interface Agreement {
  number: number;
  fullName: string;
  signedName: string;
  phone: string;
  depositReference: string;
  planName: string;
  planVersion: number;
  amountPesewas: number;
  cycleName: string;
  /** Null when returns are not shown to investors. */
  returnBasisPoints: number | null;
  terms: string;
  riskNotice: string;
  signedAt: Date;
}

// The fonts built into PDF readers have no ɛ or ɔ, which names in Ghana need.
const { resolve } = createRequire(import.meta.url);
const font = (name: string) =>
  readFile(resolve(`@expo-google-fonts/inter/${name}/Inter_${name}.ttf`));
const fonts = Promise.all([font('400Regular'), font('600SemiBold')]);

const MARGIN = 56;
const INK = '#111827';
const MUTED = '#6b7280';

/** For example "12 December 2026 at 14:05". Ghana is on UTC. */
const when = (date: Date): string => {
  const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  return `${day.format(date)} at ${date.toISOString().slice(11, 16)}, Ghana time`;
};

/** The signed agreement for one investment, which is also its receipt. */
export async function agreementPdf(agreement: Agreement): Promise<Buffer> {
  const [regular, strong] = await fonts;
  const number = investmentNumber(agreement.number);
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, right: MARGIN, bottom: MARGIN + 20, left: MARGIN },
    bufferPages: true,
    lang: 'en-GB',
    info: { Title: `Investment agreement ${number}`, Author: 'Almafarms' },
  });
  const parts: Buffer[] = [];
  const done = new Promise<Buffer>((finished, failed) => {
    doc.on('data', (part: Buffer) => parts.push(part));
    doc.on('end', () => {
      finished(Buffer.concat(parts));
    });
    doc.on('error', failed);
  });
  doc.registerFont('regular', regular).registerFont('strong', strong);

  const heading = (text: string) =>
    doc.moveDown(1.2).font('strong').fontSize(13).fillColor(INK).text(text).moveDown(0.4);
  const body = (text: string) =>
    doc
      .font('regular')
      .fontSize(10.5)
      .fillColor(INK)
      .text(text.replace(/\r\n?/g, '\n').replace(/\t/g, '    '), { lineGap: 3 });
  const facts = (rows: [string, string][]) => {
    for (const [name, value] of rows) {
      doc.font('regular').fontSize(9).fillColor(MUTED).text(name);
      doc.font('strong').fontSize(10.5).fillColor(INK).text(value).moveDown(0.45);
    }
  };

  doc.font('strong').fontSize(11).fillColor('#047857').text('Almafarms by AlmaCarmen');
  doc.moveDown(0.4).fontSize(21).fillColor(INK).text('Investment agreement');
  doc.font('regular').fontSize(11).fillColor(MUTED).text(number).moveDown(1);
  facts([
    ['Investor', agreement.fullName],
    ['Deposit reference', agreement.depositReference],
    ['Plan', agreement.planName],
    ['Amount invested', formatGhs(agreement.amountPesewas)],
    ['Paid from', 'The investor’s Almafarms balance, on the day of signing'],
    ['Cycle', agreement.cycleName],
    ...(agreement.returnBasisPoints === null
      ? []
      : ([['Return for the whole cycle', formatRate(agreement.returnBasisPoints)]] satisfies [
          string,
          string,
        ][])),
  ]);
  heading(`Terms of the ${agreement.planName} plan, version ${agreement.planVersion}`);
  body(agreement.terms);
  heading('Risk notice');
  body(agreement.riskNotice);
  heading('Signature');
  facts([
    ['Signed electronically by typing the name', agreement.signedName],
    ['Confirmed with a one-time code sent to', agreement.phone],
    ['Date and time', when(agreement.signedAt)],
  ]);

  const { count } = doc.bufferedPageRange();
  for (let page = 0; page < count; page++) {
    doc.switchToPage(page);
    // Text below the bottom margin would otherwise start a new page.
    doc.page.margins.bottom = 0;
    doc
      .font('regular')
      .fontSize(8.5)
      .fillColor(MUTED)
      .text(`${number}, page ${page + 1} of ${count}`, MARGIN, doc.page.height - 44, {
        lineBreak: false,
      });
  }
  doc.end();
  return done;
}
