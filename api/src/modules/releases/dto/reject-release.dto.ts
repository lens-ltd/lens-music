import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { REVIEW_REASON_CODES, ReviewReasonCode } from '../../../constants/release-review.constants';

export class RejectReleaseDto {
  @IsIn(REVIEW_REASON_CODES, { message: 'Choose a reason from the list' })
  reasonCode!: ReviewReasonCode;

  @IsString()
  @IsNotEmpty({ message: 'Review feedback is required when rejecting a release' })
  @MaxLength(2000)
  reviewNotes!: string;
}
