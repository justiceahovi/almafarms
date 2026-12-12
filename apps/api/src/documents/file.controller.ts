import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/access.js';
import { DocumentService } from './document.service.js';

@Controller('files')
export class FileController {
  constructor(private readonly documents: DocumentService) {}

  /** The link is the permission. The app gets one for a PDF the person may see, for minutes. */
  @Public()
  @Get(':link')
  async open(
    @Param('link') link: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { content, document } = await this.documents.openOutside(link);
    response.set('Cache-Control', 'private, no-store');
    const name = document.kind === 'report_pdf' ? 'report' : 'agreement';
    return new StreamableFile(content, {
      type: document.contentType,
      length: content.length,
      disposition: `inline; filename="almafarms-${name}.pdf"`,
    });
  }
}
