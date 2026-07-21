import {
  BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Post,
  UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsString, MinLength } from 'class-validator';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { ContentService } from './content.service';
import { SAMPLE_MARKDOWN, SAMPLE_TITLE } from './sample-content';

class TextDto {
  @IsString() @MinLength(1) title: string;
  @IsString() @MinLength(20) text: string;
}

@UseGuards(AuthGuard)
@Controller('content')
export class ContentController {
  constructor(private content: ContentService) {}

  @Get()
  list(@CurrentUser() user: JwtUser) {
    return this.content.list(user.sub);
  }

  @Post('text')
  text(@CurrentUser() user: JwtUser, @Body() dto: TextDto) {
    return this.content.ingestText(user.sub, dto.title, dto.text, 'markdown');
  }

  @Post('sample')
  sample(@CurrentUser() user: JwtUser) {
    return this.content.ingestText(user.sub, SAMPLE_TITLE, SAMPLE_MARKDOWN, 'sample');
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  async upload(@CurrentUser() user: JwtUser, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach a file under the "file" field');
    const name = file.originalname || 'upload';
    const title = name.replace(/\.[^.]+$/, '');
    if (name.toLowerCase().endsWith('.pdf')) {
      return this.content.ingestPdf(user.sub, title, file.buffer);
    }
    if (/\.(md|txt|markdown)$/i.test(name)) {
      return this.content.ingestText(user.sub, title, file.buffer.toString('utf8'), 'markdown');
    }
    throw new BadRequestException('Supported formats: .pdf, .md, .txt');
  }

  @Get(':id')
  status(@CurrentUser() user: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.content.status(user.sub, id);
  }
}
