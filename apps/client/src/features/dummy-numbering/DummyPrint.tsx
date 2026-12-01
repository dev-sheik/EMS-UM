import { coverRanges, sessionLabel, type DummyPaper, type DummySetup } from '@ems/shared';
import { Barcode } from '../exam-applications/Barcode';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

const COLUMNS = 4;
const ROWS = 12;

/**
 * A4 sheets of dummy number stickers, 12 rows of 4: the paper's Q.P. code above a box with the barcode of the dummy number
 * (its digits are printed under the bars). Never a name or register number.
 */
export function StickerSheets({ numbers, qpCode }: Readonly<{ numbers: number[]; qpCode: string }>) {
  const perSheet = COLUMNS * ROWS;
  const sheets: number[][] = [];
  for (let i = 0; i < numbers.length; i += perSheet) sheets.push(numbers.slice(i, i + perSheet));
  return (
    <>
      {sheets.map((sheet) => (
        <article key={sheet[0]} className="application-sheet mx-auto box-border h-[274mm] w-[190mm] overflow-hidden bg-white p-[6mm] text-black">
          <div className="grid h-full grid-cols-4 content-start gap-x-4" style={{ gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))` }}>
            {sheet.map((n) => (
              <div key={n} className="flex min-w-0 flex-col justify-center">
                <div className="text-[11px] leading-tight">{qpCode}</div>
                <div className="inline-flex w-fit border border-black px-1.5 py-0.5">
                  <Barcode value={String(n)} />
                </div>
              </div>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}

/* ---------- book reference (B.R.No. slips) ---------- */

/*
 * Drawn in millimetres on A4 landscape (297 x 210), two slips to a page, to the layout of the college's reference PDF:
 * the table runs from x=15 to x=280 and each slip is 102 mm tall. Everything is placed by coordinates, so the print
 * is the same whatever the browser or the printer does with margins.
 */
const PT = 25.4 / 72; // one point in millimetres
const SLIP_HEIGHT = 102;
const FONT = 'Arial, Helvetica, sans-serif';

/** A font size in millimetres: the wanted size in points, made smaller when the text would not fit in `maxMm`. */
function fit(text: string, pt: number, maxMm: number, bold = true): number {
  const size = pt * PT;
  const width = text.length * size * (bold ? 0.62 : 0.55);
  return width > maxMm ? (maxMm / width) * size : size;
}

const CELLS: readonly (readonly [number, number, number, number])[] = [
  // header row
  [15, 33, 25, 10], [40, 33, 45, 10], [85, 33, 30, 10], [115, 33, 140, 10], [255, 33, 25, 10],
  // course / Q.P. code and programme (tall), exam date, val. date, and the blank under it
  [15, 43, 25, 44], [40, 43, 45, 44], [85, 43, 30, 22], [85, 65, 30, 10], [85, 75, 30, 12],
  // course name, B.R.No., dummy number from / to (labels and values)
  [115, 43, 140, 10], [115, 53, 140, 12], [115, 65, 70, 10], [185, 65, 70, 10], [115, 75, 70, 12], [185, 75, 70, 12],
  // scripts
  [255, 43, 25, 44],
  // the examiner's boxes
  [15, 87, 88, 15], [103, 87, 88, 15], [191, 87, 89, 15],
];

function Slip({
  setup,
  paper,
  bundleRefNo,
  part,
  parts,
  fromNo,
  toNo,
  count,
  top,
}: Readonly<{ setup: DummySetup; paper: DummyPaper; bundleRefNo: string; part: number; parts: number; fromNo: number; toNo: number; count: number; top: number }>) {
  const { institution: inst } = setup;
  const codes = [paper.subjectCode, ...paper.alsoFor].join(', ');
  const codeLine = `${codes} /`;
  const detail = [inst.approval, inst.affiliation].filter(Boolean).join(', ');
  const brf = `BRF. No. : ${bundleRefNo || '—'} - ${part}/${parts}`;
  const course = paper.subjectName.toUpperCase();
  const text = { fontFamily: FONT, textAnchor: 'middle' } as const;
  const bold = { ...text, fontWeight: 700 } as const;

  return (
    <g transform={`translate(0 ${top})`}>
      {inst.logoLeft && <image href={inst.logoLeft.src} x={10} y={5} width={20} height={10} preserveAspectRatio="xMidYMid meet" />}
      {inst.logoRight && <image href={inst.logoRight.src} x={267} y={5} width={20} height={10} preserveAspectRatio="xMidYMid meet" />}
      <text x={148.5} y={9.9} fontSize={fit(inst.name, 14, 230)} style={bold}>{inst.name}</text>
      {detail && <text x={148.5} y={15.1} fontSize={fit(detail, 12, 230, false)} style={text}>{detail}</text>}
      <text x={148.5} y={24.2} fontSize={12 * PT} style={bold}>OFFICE OF THE CONTROLLER OF EXAMINATIONS</text>
      <text x={148.5} y={29.2} fontSize={fit(setup.examName, 12, 230)} style={bold}>{setup.examName.toUpperCase()}</text>

      <g fill="none" stroke="#000" strokeWidth={0.1}>
        {CELLS.map(([x, y, w, h]) => <rect key={`${x}-${y}-${w}`} x={x} y={y} width={w} height={h} />)}
      </g>

      {/* header row */}
      <text x={27.5} y={36.9} fontSize={11.3 * PT} style={text}>COURSE /</text>
      <text x={27.5} y={41.9} fontSize={11.3 * PT} style={text}>Q.P.CODE</text>
      <text x={62.5} y={39.5} fontSize={12 * PT} style={text}>PROGRAMME(S)</text>
      <text x={100} y={39.5} fontSize={12 * PT} style={text}>EXAM DATE</text>
      <text x={185} y={39.5} fontSize={12 * PT} style={text}>NAME OF THE COURSE</text>
      <text x={267.5} y={39.5} fontSize={12 * PT} style={text}>SCRIPTS</text>

      {/* course / Q.P. code and programme, read from the bottom up */}
      <text transform="translate(26 65) rotate(-90)" fontSize={fit(codeLine, 16, 40)} style={bold}>{codeLine}</text>
      <text transform="translate(33.1 65) rotate(-90)" fontSize={fit(paper.qpCode, 16, 40)} style={bold}>{paper.qpCode}</text>
      <text transform="translate(64.3 65) rotate(-90)" fontSize={fit(paper.programmes, 14, 40)} style={bold}>{paper.programmes}</text>

      {/* exam date, val. date */}
      <text x={100} y={54.2} fontSize={14 * PT} style={bold}>{dmy(paper.examDate)}</text>
      {paper.session && <text x={100} y={60.4} fontSize={14 * PT} style={bold}>{sessionLabel(paper.session)}</text>}
      <text x={100} y={71.8} fontSize={14 * PT} style={bold}>VAL. DATE</text>

      {/* course name, B.R.No., dummy number range, scripts */}
      <text x={185} y={49.8} fontSize={fit(course, 14, 134)} style={bold}>{course}</text>
      <text x={185} y={61.3} fontSize={fit(brf, 18, 134)} style={bold}>{brf}</text>
      <text x={150} y={71.8} fontSize={14 * PT} style={bold}>DUMMY No. FROM</text>
      <text x={220} y={71.8} fontSize={14 * PT} style={bold}>DUMMY No. TO</text>
      <text x={150} y={83.3} fontSize={18 * PT} style={bold}>{fromNo}</text>
      <text x={220} y={83.3} fontSize={18 * PT} style={bold}>{toNo}</text>
      <text x={267.5} y={67.3} fontSize={18 * PT} style={bold}>{count}</text>

      {/* examiner's boxes */}
      <text x={59} y={89.8} fontSize={8 * PT} style={bold}>NAME OF THE EXAMINER WITH DESIGNATION AND</text>
      <text x={59} y={93.3} fontSize={8 * PT} style={bold}>INSTITUTION NAME</text>
      <text x={147} y={89.8} fontSize={8 * PT} style={bold}>SIGNATURE OF THE EXAMINER WITH DATE</text>
      <text x={235.5} y={89.8} fontSize={8 * PT} style={bold}>NAME AND SIGNATURE OF THE CHIEF EXAMINER</text>
    </g>
  );
}

/**
 * The book reference: one slip for each bundle of the paper, two to an A4 landscape page. A bundle holds up to `coverSize`
 * scripts; a bigger paper is split into several bundles that share the B.R.No. and carry their part (1/3, 2/3, 3/3).
 * The header (logos, name, approval and affiliation) comes from the institution settings.
 */
export function BookReference({
  setup,
  paper,
  bundleRefNo,
  numbers,
  coverSize,
}: Readonly<{ setup: DummySetup; paper: DummyPaper; bundleRefNo: string; numbers: number[]; coverSize: number }>) {
  const covers = coverRanges(numbers, coverSize);
  const pages: (typeof covers)[] = [];
  for (let i = 0; i < covers.length; i += 2) pages.push(covers.slice(i, i + 2));
  return (
    <>
      {pages.map((page) => (
        <article key={page[0]?.cover} className="application-sheet box-border h-[209mm] w-[297mm] overflow-hidden bg-white">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 297 209" width="297mm" height="209mm" role="img" aria-label={`Book reference ${paper.qpCode}`}>
            {page.map((c, i) => (
              <Slip key={c.cover} setup={setup} paper={paper} bundleRefNo={bundleRefNo} part={c.cover} parts={covers.length} fromNo={c.fromNo} toNo={c.toNo} count={c.count} top={i * SLIP_HEIGHT} />
            ))}
          </svg>
        </article>
      ))}
    </>
  );
}
