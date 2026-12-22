import { create } from 'xmlbuilder2';
import { buildDealList } from './builders/deal-list.builder';
import { buildMessageHeader } from './builders/message-header.builder';
import { buildPartyList, collectParties } from './builders/party-list.builder';
import { buildReleaseList } from './builders/release-list.builder';
import { buildResourceList } from './builders/resource-list.builder';
import { ErnContext } from './interfaces/ern-context.interface';

export const ERN_NAMESPACE = 'http://ddex.net/xml/ern/43';
export const ERN_VERSION = '4.3';
/** The release profile every message is written to. */
export const ERN_RELEASE_PROFILE = 'Audio';

/**
 * Builds one ERN 4.3 NewReleaseMessage. A pure function of its context: the
 * same context gives the same text, byte for byte.
 */
export function buildErnMessage(ctx: ErnContext): string {
  const doc = create({ version: '1.0', encoding: 'UTF-8' });
  const root = doc.ele(ERN_NAMESPACE, 'ern:NewReleaseMessage', {
    'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
    'xsi:schemaLocation': `${ERN_NAMESPACE} http://ddex.net/xml/ern/43/release-notification.xsd`,
    ReleaseProfileVersionId: ERN_RELEASE_PROFILE,
    AvsVersionId: ctx.avsVersionId,
    LanguageAndScriptCode: ctx.release.metadataLanguage || ctx.release.primaryLanguage || 'en',
  });

  collectParties(ctx);
  buildMessageHeader(root, ctx);
  buildPartyList(root, ctx);
  buildResourceList(root, ctx);
  buildReleaseList(root, ctx);
  buildDealList(root, ctx);

  return doc.end({ prettyPrint: true });
}
