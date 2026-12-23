import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class MfaCodeDto {
  /** Six digits from the app, or a recovery code where one is accepted. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;
}

export class StartMfaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  currentPassword!: string;
}

export class StopMfaDto extends MfaCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  currentPassword!: string;
}

export class MfaSignInDto extends MfaCodeDto {
  /** What the password step answered with. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  challenge!: string;
}
