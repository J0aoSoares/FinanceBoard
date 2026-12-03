import {
  ArgumentsHost,
  Catch,
  Controller,
  ExceptionFilter,
  HttpCode,
  HttpStatus,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { MAX_NFE_FILE_BYTES } from './nfe-xml.parser';
import { NfeImportService, UploadedNfeFile } from './nfe-import.service';

@Catch(PayloadTooLargeException)
class FileTooLargeFilter implements ExceptionFilter {
  catch(_exception: PayloadTooLargeException, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.PAYLOAD_TOO_LARGE)
      .json({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Arquivo maior que 2 MB',
        error: 'Payload Too Large',
      });
  }
}

@Controller('bills/import')
export class NfeImportController {
  constructor(private readonly nfeImportService: NfeImportService) {}

  @Post('nfe')
  @HttpCode(HttpStatus.OK)
  @UseFilters(FileTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_NFE_FILE_BYTES, files: 1 },
    }),
  )
  importNfe(@UploadedFile() file?: UploadedNfeFile) {
    return this.nfeImportService.propose(file);
  }
}
