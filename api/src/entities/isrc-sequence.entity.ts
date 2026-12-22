import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * The last ISRC designation handed out for a registrant in a year (ID-2).
 * The row is locked while a number is taken, so two submissions cannot
 * receive the same code.
 */
@Entity("isrc_sequences")
export class IsrcSequence {
  @PrimaryColumn({ name: "country", type: "char", length: 2 })
  country!: string;

  @PrimaryColumn({ name: "registrant", type: "char", length: 3 })
  registrant!: string;

  /** Two-digit year of reference. */
  @PrimaryColumn({ name: "year", type: "smallint" })
  year!: number;

  @Column({ name: "last_value", type: "integer", nullable: false, default: 0 })
  lastValue!: number;
}
