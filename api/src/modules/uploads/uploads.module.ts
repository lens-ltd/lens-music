import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AudioFile } from '../../entities/audio-file.entity';
import { PendingUpload } from '../../entities/pending-upload.entity';
import { PendingUploadsService } from './pending-uploads.service';
import { CloudinaryImageUploaderService } from './cloudinary-image-uploader.service';
import { PrivateFilesService } from './private-files.service';
import { CloudinaryAudioUploaderService } from './cloudinary-audio-uploader.service';

@Module({
  imports: [TypeOrmModule.forFeature([PendingUpload, AudioFile])],
  providers: [CloudinaryImageUploaderService, CloudinaryAudioUploaderService, PendingUploadsService, PrivateFilesService],
  exports: [CloudinaryImageUploaderService, CloudinaryAudioUploaderService, PendingUploadsService, PrivateFilesService],
})
export class UploadsModule {}
