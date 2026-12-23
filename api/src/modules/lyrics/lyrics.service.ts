import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Lyrics } from '../../entities/lyrics.entity';
import { CreateLyricsDto, UpdateLyricsDto } from './dto/lyrics.dto';
import { UUID } from '../../types/common.types';
import { getPagination, getPagingData, Pagination } from '../../helpers/pagination.helper';

@Injectable()
export class LyricsService {
  constructor(
    @InjectRepository(Lyrics)
    private readonly lyricsRepository: Repository<Lyrics>,
  ) {}

  // CREATE LYRICS
  async createLyrics(
    { trackId, content, language }: CreateLyricsDto,
    createdById: UUID,
  ): Promise<Lyrics> {
    return this.lyricsRepository.save(
      this.lyricsRepository.create({ trackId, content, language, createdById }),
    );
  }

  // FETCH LYRICS
  async fetchLyrics(
    condition: FindOptionsWhere<Lyrics> | FindOptionsWhere<Lyrics>[],
    size: number,
    page: number,
  ): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const lyrics = await this.lyricsRepository.findAndCount({
      where: condition,
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    return getPagingData({ data: lyrics, size, page });
  }

  // GET LYRICS BY ID
  async getLyricsById(id: UUID): Promise<Lyrics> {
    const lyrics = await this.lyricsRepository.findOneBy({ id });
    if (!lyrics) throw new NotFoundException('Lyrics not found');
    return lyrics;
  }

  // UPDATE LYRICS
  async updateLyrics(
    id: UUID,
    { content, language }: UpdateLyricsDto,
    lastUpdatedById: UUID,
  ): Promise<Lyrics> {
    const lyrics = await this.getLyricsById(id);
    if (content !== undefined) lyrics.content = content;
    if (language !== undefined) lyrics.language = language;
    lyrics.lastUpdatedById = lastUpdatedById;
    return this.lyricsRepository.save(lyrics);
  }

  // DELETE LYRICS
  async deleteLyrics(id: UUID): Promise<void> {
    const result = await this.lyricsRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Lyrics not found');
    }
  }
}

