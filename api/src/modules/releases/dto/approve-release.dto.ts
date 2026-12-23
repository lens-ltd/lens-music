import { ArrayContains, IsArray } from 'class-validator';
import { REVIEW_CHECKLIST } from '../../../constants/release-review.constants';

export class ApproveReleaseDto {
  /** Every item of the review checklist, confirmed by the reviewer. */
  @IsArray()
  @ArrayContains([...REVIEW_CHECKLIST], {
    message: 'Go through the whole review checklist before approving this release',
  })
  checklist!: string[];
}
