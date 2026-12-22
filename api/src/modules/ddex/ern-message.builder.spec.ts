import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { DeliveryType } from '../../constants/delivery.constants';
import { DdexValidatorService } from './ddex-validator.service';
import { buildErnMessage } from './ern-message.builder';
import { buildErnFixture, GOLDEN_FIXTURES } from './testing/ern-fixtures';

const GOLDEN_DIRECTORY = join(__dirname, 'testing', 'golden');

/**
 * Golden files (DDEX-7). Each message is built, checked against the vendored
 * ERN 4.3 schema, and compared with the stored file. After a deliberate change
 * to a builder, run `UPDATE_GOLDEN=1 npx jest ern-message` and review the diff.
 */
describe('ERN 4.3 messages', () => {
  const validator = new DdexValidatorService();

  describe.each(Object.keys(GOLDEN_FIXTURES))('%s', (name) => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES[name]));
    const path = join(GOLDEN_DIRECTORY, `${name}.xml`);

    it('passes the schema', async () => {
      const result = await validator.validate(xml);
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('matches the golden file', () => {
      if (process.env.UPDATE_GOLDEN) writeFileSync(path, xml);
      expect(xml).toBe(readFileSync(path, 'utf8'));
    });

    it('is the same text when built twice', () => {
      expect(buildErnMessage(buildErnFixture(GOLDEN_FIXTURES[name]))).toBe(xml);
    });
  });

  it('writes ERN 4 structures, not ERN 3 ones', () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES['album-two-discs']));
    expect(xml).toContain('<TrackRelease>');
    expect(xml).not.toContain('DetailsByTerritory');
    expect(xml).not.toContain('UpdateIndicator');
    expect(xml).not.toContain('<Usage>');
    // Two discs, four tracks on each.
    expect(xml.match(/<ResourceGroup ResourceGroupType="Component">/g)).toHaveLength(2);
    expect(xml.match(/<TrackRelease>/g)).toHaveLength(8);
  });

  it('marks a message for a sandbox partner as a test', () => {
    const fixture = buildErnFixture(GOLDEN_FIXTURES.single);
    expect(buildErnMessage(fixture)).toContain('<MessageControlType>TestMessage</MessageControlType>');
    const live = buildErnFixture(GOLDEN_FIXTURES.single);
    live.isTest = false;
    expect(buildErnMessage(live)).toContain('<MessageControlType>LiveMessage</MessageControlType>');
  });

  it('names Lens as the sender, never the artist', () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES.single));
    const sender = xml.slice(xml.indexOf('<MessageSender>'), xml.indexOf('</MessageSender>'));
    expect(sender).toContain('Lens Music Test Sender');
    expect(sender).not.toContain('Aline');
  });

  it('lists a featured artist after the main artist', () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES['featured-artist']));
    expect(xml).toContain('<DisplayArtistName>Aline U feat. Kivu Sound</DisplayArtistName>');
    expect(xml).toContain('<DisplayArtistRole>FeaturedArtist</DisplayArtistRole>');
  });

  it('excludes territories on every deal of a territory-excluded release', () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES['territory-excluded']));
    expect(xml).not.toContain('<TerritoryCode>');
    expect(xml.match(/<ExcludedTerritoryCode>US<\/ExcludedTerritoryCode>/g)).toHaveLength(6);
    expect(xml).toContain('<DisplayTitleText ApplicableTerritoryCode="FR">Dehors</DisplayTitleText>');
  });

  it('ends every deal on the takedown date and sends no files', () => {
    const fixture = buildErnFixture(GOLDEN_FIXTURES.takedown);
    expect(fixture.type).toBe(DeliveryType.TAKEDOWN);
    const xml = buildErnMessage(fixture);
    expect(xml.match(/<EndDate>2027-06-30<\/EndDate>/g)).toHaveLength(6);
    expect(xml).not.toContain('<File>');
  });

  it('opens a pre-order with a download deal and a visibility date', () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES['ep-six-tracks']));
    expect(xml).toContain('<IsPreOrderDeal>true</IsPreOrderDeal>');
    expect(xml).toContain(
      '<ReleaseDisplayStartDateTime>2027-01-01T00:00:00Z</ReleaseDisplayStartDateTime>',
    );
  });

  it('rejects a message the schema does not allow', async () => {
    const xml = buildErnMessage(buildErnFixture(GOLDEN_FIXTURES.single)).replace(
      '<MessageControlType>TestMessage',
      '<MessageControlType>Sandbox',
    );
    const result = await validator.validate(xml);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toMatch(/^line \d+: .*MessageControlType/);
  });
});
