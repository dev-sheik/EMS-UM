import { Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { filterScheduleRows, scheduleAbstract, type ScheduleFilter } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExamScheduleService } from './exam-schedule.service.js';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const SESSION = { FORENOON: 'FN', AFTERNOON: 'AN' } as const;
const dayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });

/** The timetable as an Excel workbook: one sheet of papers in date order, and one sheet that summarises each session. */
@Injectable()
export class ExamScheduleExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schedule: ExamScheduleService,
  ) {}

  async build(cycleId: number, filter: ScheduleFilter): Promise<Buffer> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const { rows: all } = await this.schedule.data(cycleId);
    const rows = filterScheduleRows(all, filter).filter((r) => r.examDate !== '' || r.qpCode !== '');
    rows.sort((a, b) => (a.examDate || '9999').localeCompare(b.examDate || '9999') || (a.session ?? '').localeCompare(b.session ?? '') || a.qpCode.localeCompare(b.qpCode) || a.code.localeCompare(b.code));

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Timetable');
    sheet.addRow([`Examination timetable: ${cycle.year} ${SEMESTER[cycle.semester]}, ${TERM[cycle.term]}`]).font = { bold: true, size: 13 };
    sheet.addRow([]);
    sheet.addRow(['Date', 'Day', 'Session', 'Q.P. code', 'Branch', 'Sem', 'Subject code', 'Subject', 'Regular', 'Arrear']).font = { bold: true };
    for (const r of rows) {
      sheet.addRow([r.examDate, r.examDate ? dayName(r.examDate) : '', r.session ? SESSION[r.session] : '', r.qpCode, r.branch, r.semesterNo, r.code, r.name, r.regular, r.arrear]);
    }
    [12, 12, 9, 12, 28, 6, 14, 36, 9, 9].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    sheet.views = [{ state: 'frozen', ySplit: 3 }];

    const abstract = workbook.addWorksheet('Abstract');
    abstract.addRow(['Date', 'Day', 'Session', 'Papers', 'Students']).font = { bold: true };
    for (const line of scheduleAbstract(rows)) abstract.addRow([line.date, dayName(line.date), SESSION[line.session], line.papers, line.students]);
    [12, 12, 9, 9, 10].forEach((w, i) => (abstract.getColumn(i + 1).width = w));

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
